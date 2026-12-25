#!/usr/bin/env bash
# The Linux successor of run_pipeline.bat (T048). One scheduled pipeline run on
# the Carta orchestrator, the Hetzner CAX11 of infra/hetzner/cax11.
# Task report: T048.
#
# weekly.sh calls this from the systemd timer; the owner can run it by hand.
# What it does, in order, and why each step sits here rather than in
# run_pipeline.py:
#
#   1. takes logs/carta-run.lock with flock, so a timer run, a hand run and a
#      verify_tasks.sh run never overlap (run_pipeline.py's own lock only
#      covers master writers, and nothing covers the archive steps);
#   2. loads the secrets file through load-env.sh and activates the venv;
#   3. re-syncs the venv when requirements.txt or constraints.txt changed, so
#      the box keeps resolving the laptop's pinned versions (T046-h);
#   4. installs continent-app's node_modules if they are missing or
#      package-lock.json changed since the last install (T993), because the
#      ship step runs `npm run build`; then deletes the older dated folders
#      under data/raw, keeping the newest per source (T992, again after 8);
#   5. pulls from R2 whatever the weekly cadence needs and the box does not
#      have yet: the master (app_data/app_data.json, gitignored), the fare
#      history and model (data/history, data/models) and the orchestrator's
#      state (logs/pipeline_state.json, T048-k: without it a rebuilt box runs
#      every task as if it had never run). Only when missing: once the box is
#      running, its copy is the newest one, and a pull would overwrite it with
#      last week's if a push had failed;
#   6. runs run_pipeline.py with the cadence ceiling in CARTA_MAX_CADENCE;
#   7. makes the weekly database dumps (Supabase; trailslab only when the lab
#      is reachable, which on this box it is not);
#   8. packs and pushes what the run changed: the fare history layer, the
#      master and the state file (together, and only after a good run), the
#      master's pre-write snapshots and the new raw ingestion files;
#   9. publishes the app data (T054-e): after a good run whose build was split
#      for the data host (VITE_DATA_BASE set), uploads the staged tree with
#      `push-data.mjs --live`, phase 1, which adds and replaces and deletes
#      nothing. That is how the box's output reaches production without a
#      deploy key (T048-j). The boot index and the app shell stay as the last
#      app deploy left them, and phase 2 (--prune) waits for that deploy;
#  10. with CARTA_DEPLOY=1, deploys the app shell to Cloudflare Pages and then
#      runs phase 2 (T995), but only when the build's entry script is the one
#      the live site serves, so a weekly deploy changes data and never code.
#
# Steps 5, 7 and 8 are the archive wiring of register row T045-g. They live
# here and not as run_pipeline.py tasks because they are not data tasks: they
# must run on every scheduled run whatever is due, the pull must happen before
# run_pipeline.py reads the master, the push must happen after the ship and
# after run_pipeline.py has released its lock, a snapshot push must still
# happen when the pipeline failed, and none of it should appear in `--list` or
# the state file. The pull and push are skipped with a message when the R2
# credentials are absent, the same way `--if-configured` works for web_sweep.
#
# Usage:
#   bash infra/hetzner/cax11/run_pipeline.sh                 the scheduled run
#   bash infra/hetzner/cax11/run_pipeline.sh --dry-run       plan only; archive commands printed
#   bash infra/hetzner/cax11/run_pipeline.sh --pull-only     steps 1 to 5, then stop
#   bash infra/hetzner/cax11/run_pipeline.sh --no-archive    skip steps 5, 7, 8 and 9
#   bash infra/hetzner/cax11/run_pipeline.sh -- --only fares --max-origins 5
#                                                            anything after -- goes to run_pipeline.py
#
# Environment (all optional; the secrets file may set them):
#   CARTA_TIER         weekly, monthly or quarterly: set by the unit that started
#                      the run (T1107; infra/hetzner/cron/schedule.py) and passed
#                      as --max-cadence. Wins over CARTA_MAX_CADENCE.
#   CARTA_MAX_CADENCE  weekly (default), monthly, quarterly, or all, for a hand
#                      run without CARTA_TIER.
#   CARTA_VENV         default /home/carta/venv ($HOME/venv)
#   CARTA_BOX_ML       ask (default), all or none: the ML extras (T1161, below)
#   CARTA_GUIDED_VENV  the guided search venv for CARTA_BOX_ML=all, default $HOME/venv-guided
#   CARTA_ARCHIVE_OUT  pack.py's tarball and dump directory, default $HOME/archive-out
#   CARTA_SHIP         build (default), data or none; passed as --ship
#   CARTA_EXTRA_TASKS  comma list passed as --also (T640): these tasks run when
#                      due above the ceiling, and their cache classes are pulled
#                      and pushed (see the T640 block below)
#   CARTA_MAX_HOURS    passed as --max-hours when CARTA_EXTRA_TASKS is set
#                      (blank = 16, 0 = no limit)
#   VITE_DATA_BASE     the data host, https://data.carta-europetravel.com/data.
#                      Unset (the default), the build is same-origin and stays
#                      on the box. Set it only after the production cutover
#                      (T054-c): the split build refuses to run until the data
#                      host is in the CSP (T053-b), which fails the ship.
#   CARTA_DEPLOY       1 turns on step 10; needs CLOUDFLARE_API_TOKEN (Account,
#                      Cloudflare Pages, Edit) and CLOUDFLARE_ACCOUNT_ID
#   CARTA_APP_URL      the live site the guard reads (default the www host)
#   CARTA_WRANGLER_VERSION  pinned wrangler for the deploy (default 4.156.1)
#
# Exit codes: the pipeline's own (0 ok, 1 a task failed, 2 refused to start),
# 3 the pipeline succeeded but an archive, publish or deploy step failed, 4 the venv could not be
# synced, 5 the environment is broken (no venv, no repo), 6 the pipeline ran and
# only a quality fault named in scripts/quality/rules.yaml known_states is red
# (live already, with an end date), 75 another run holds the lock.
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="${CARTA_REPO:-$(cd "$HERE/../../.." && pwd)}"
VENV="${CARTA_VENV:-$HOME/venv}"
LOG_DIR="$REPO/logs"
RUN_LOG="$LOG_DIR/pipeline_run.log"

# Classes of pipeline/archive/manifest.yml the weekly cadence reads (pulled
# when missing) and writes (pushed after the run). Deliberately a short list:
# pack.py would otherwise tar whatever part of another layer happens to exist
# on this box, and push.py would overwrite the laptop's full tarball with it.
PULL_CLASSES=(master-current pipeline-state fare-estimation-history)
PACK_CLASSES=(fare-estimation-history)
PUSH_CLASSES=(master-snapshots master-current pipeline-state fare-estimation-history raw-mirrors)
# CARTA_EXTRA_TASKS (T640) adds the classes its tasks read and write; see
# the T640 block below, which runs after load-env.sh has read the secrets file.

DRY_RUN=0
PULL_ONLY=0
ARCHIVE=1
PASS=()
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY_RUN=1 ;;
    --pull-only) PULL_ONLY=1 ;;
    --no-archive) ARCHIVE=0 ;;
    --) shift; PASS=("$@"); break ;;
    -h|--help) sed -n '2,60p' "${BASH_SOURCE[0]}"; exit 0 ;;
    *) echo "run_pipeline.sh: unknown argument $1 (arguments for run_pipeline.py go after --)" >&2; exit 2 ;;
  esac
  shift
done

[ -f "$REPO/run_pipeline.py" ] || { echo "run_pipeline.sh: no run_pipeline.py under $REPO" >&2; exit 5; }
cd "$REPO" || exit 5
mkdir -p "$LOG_DIR"

# T1107: weekly.sh takes the lock itself (before its code update) and says so
# with CARTA_RUN_LOCKED=1, passing the locked descriptor on as fd 9.
if [ "${CARTA_RUN_LOCKED:-0}" = "1" ] && { true >&9; } 2>/dev/null; then
  :
else
  exec 9>"$LOG_DIR/carta-run.lock"
  if ! flock -n 9; then
    echo "run_pipeline.sh: another run holds $LOG_DIR/carta-run.lock (timer, hand run or verify_tasks.sh); not starting" >&2
    exit 75
  fi
fi

# Everything below goes to the journal (stdout) and to logs/pipeline_run.log,
# the file run_pipeline.bat appends to on the laptop.
exec > >(tee -a "$RUN_LOG") 2>&1

say() { printf '%s run_pipeline.sh: %s\n' "$(date -Is)" "$*"; }
ARCHIVE_FAILED=0
archive_fail() { say "ARCHIVE STEP FAILED: $*"; ARCHIVE_FAILED=1; }

echo
echo "============================================================"
say "started on $(hostname) ($(uname -m)), repo $REPO at $(git -C "$REPO" rev-parse --short HEAD 2>/dev/null || echo '?')"
echo "============================================================"

# shellcheck source=load-env.sh
. "$HERE/load-env.sh"
# Defaults after load-env.sh, never before: env.example ships these names blank,
# and load-env.sh unsets every blank, which would erase a default set earlier.
export CARTA_ARCHIVE_OUT="${CARTA_ARCHIVE_OUT:-$HOME/archive-out}"
# CARTA_DUMP_DIR puts the encrypted dumps on another disk: a trailslab dump is
# about 5 GB, and the box's root disk is 38 GB (the lab volume has room).
DUMP_DIR="${CARTA_DUMP_DIR:-$CARTA_ARCHIVE_OUT/dumps}"

# --- T640: extra tasks above the ceiling and the caches they need ------------
# CARTA_EXTRA_TASKS is passed to run_pipeline.py as --also. Each task names the
# archive classes it reads (pulled when the box does not hold them yet) and the
# ones it changes (packed and pushed after a good run). Pull-only classes are
# never pushed from here: regions-cache is not changed by these tasks, and
# lakes-json is a member-filtered copy that push.py and pack.py refuse anyway.
EXTRA_TASKS="${CARTA_EXTRA_TASKS:-}"
EXTRA_TASKS="${EXTRA_TASKS// /}"
add_class() {  # array name, class: append once
  local -n arr="$1"
  local c
  for c in "${arr[@]}"; do [ "$c" = "$2" ] && return 0; done
  arr+=("$2")
}
if [ -n "$EXTRA_TASKS" ]; then
  IFS=',' read -r -a _extra <<< "$EXTRA_TASKS"
  for t in "${_extra[@]}"; do
    case "$t" in
      beach_context) add_class PULL_CLASSES beaches-cache; add_class PULL_CLASSES regions-cache
                     add_class PACK_CLASSES beaches-cache; add_class PUSH_CLASSES beaches-cache ;;
      peak_context)  add_class PULL_CLASSES mountains-cache
                     add_class PACK_CLASSES mountains-cache; add_class PUSH_CLASSES mountains-cache ;;
      lake_detail)   add_class PULL_CLASSES lakes-json; add_class PULL_CLASSES regions-cache ;;
    esac
  done
  # Every explore data fill task reads or writes an overlay cache.
  add_class PULL_CLASSES explore-overlays
  add_class PACK_CLASSES explore-overlays
  add_class PUSH_CLASSES explore-overlays
fi
# --- T1107 (H9): the tier this run is, and the caches its tasks need --------
# CARTA_TIER is set by the unit that started the run (carta-weekly, -monthly,
# -quarterly) and wins over CARTA_MAX_CADENCE from the secrets file. A
# quarterly run runs the explore fill and the nature context tasks
# (beach_context, peak_context, lake_detail, sea_temp, climate_daily,
# dest_overlays), so it pulls and pushes the classes the T640 block above names
# for them. A monthly run builds the dossiers, which read the overlays.
TIER="${CARTA_TIER:-}"
case "$TIER" in
  ""|weekly) ;;
  monthly) add_class PULL_CLASSES explore-overlays ;;
  quarterly)
    for c in beaches-cache mountains-cache explore-overlays; do
      add_class PULL_CLASSES "$c"; add_class PACK_CLASSES "$c"; add_class PUSH_CLASSES "$c"
    done
    add_class PULL_CLASSES regions-cache; add_class PULL_CLASSES lakes-json ;;
  *) say "CARTA_TIER=$TIER is not weekly, monthly or quarterly"; exit 2 ;;
esac
MAX_HOURS="${CARTA_MAX_HOURS:-}"
if [ -z "$MAX_HOURS" ] && [ -n "$EXTRA_TASKS" ]; then MAX_HOURS=16; fi

# Python children print place names; the systemd environment has no locale.
export LANG="${LANG:-C.UTF-8}" PYTHONUTF8=1 PYTHONIOENCODING=utf-8

# --- housekeeping: dated logs ------------------------------------------------
# run_pipeline.py writes logs/pipeline_<date>.log per day; logrotate handles
# the two fixed-name logs (infra/hetzner/cron/carta-logrotate), these are dated
# so a find is simpler than a rotation rule.
if [ $DRY_RUN -eq 0 ]; then
  find "$LOG_DIR" -maxdepth 1 -name 'pipeline_20*.log' -mtime +7 -exec gzip -q {} \; 2>/dev/null
  find "$LOG_DIR" -maxdepth 1 -name 'pipeline_20*.log.gz' -mtime +90 -delete 2>/dev/null
fi

# --- venv ---------------------------------------------------------------------
if [ ! -x "$VENV/bin/python" ]; then
  say "no venv at $VENV (run: sudo carta-bootstrap)"; exit 5
fi
# shellcheck disable=SC1091
. "$VENV/bin/activate"
PY="$VENV/bin/python"

want="$(cat requirements.txt constraints.txt 2>/dev/null | sha256sum | cut -c1-16)"
have="$(cat "$VENV/.carta-requirements" 2>/dev/null || true)"
if [ "$want" != "$have" ]; then
  if [ $DRY_RUN -eq 1 ]; then
    say "venv would be re-synced to requirements.txt + constraints.txt (stamp ${have:-none} -> $want)"
  else
    say "re-syncing the venv to requirements.txt + constraints.txt (stamp ${have:-none} -> $want)"
    if "$PY" -m pip install --quiet --only-binary=:all: -r requirements.txt -c constraints.txt; then
      echo "$want" > "$VENV/.carta-requirements"
    else
      say "pip could not sync the venv; not running the pipeline on unpinned versions"; exit 4
    fi
  fi
fi
# --- T1161 (H10): the ML extras, so no pipeline step needs the laptop -------
# requirements-ml.txt is not part of the venv sync above, and it cannot be one
# pip call: model2vec 0.10.0 needs huggingface-hub 2.x, sentence-transformers
# 3.3.1 (through transformers 4.x) needs it below 1.0 (T1161, checked with pip
# on Python 3.12). So the two halves live apart. CARTA_BOX_ML picks:
#   ask   (default) model2vec into this venv, for ask_index (no torch; nothing
#         in requirements.txt reads huggingface-hub)
#   all   ask, plus a second venv (CARTA_GUIDED_VENV, default ~/venv-guided)
#         with CPU-only torch and the rest of requirements-ml.txt, for
#         guided_search; run_pipeline.py runs that task with CARTA_GUIDED_PY
#   none  nothing; both tasks skip on their guards as before T1161
# Stamped like the venv, so pip runs only when a file or the mode changes. A
# failure is logged and the run goes on: both tasks are soft and skip.
BOX_ML="${CARTA_BOX_ML:-ask}"
ML_REQ="requirements-ml.txt"
TORCH_REQ="infra/hetzner/jobs/requirements-torch-cpu.txt"
GVENV="${CARTA_GUIDED_VENV:-$HOME/venv-guided}"
ml_sync() {  # label, stamp file, then the pip arguments after "install"
  local label="$1" stamp="$2" want have; shift 2
  want="$(printf '%s\n' "$label" | cat - "$ML_REQ" "$TORCH_REQ" constraints.txt 2>/dev/null | sha256sum | cut -c1-16)"
  have="$(cat "$stamp" 2>/dev/null || true)"
  [ "$want" = "$have" ] && return 0
  if [ $DRY_RUN -eq 1 ]; then
    say "ML extras ($label) would be installed (stamp ${have:-none} -> $want)"; return 0
  fi
  say "installing the ML extras ($label) (stamp ${have:-none} -> $want)"
  if "$@"; then echo "$want" > "$stamp"; return 0; fi
  say "WARNING: the ML extras ($label) did not install; its task will skip"; return 1
}
ml_ask() {
  local req; req="$(mktemp)"
  grep -E '^model2vec==' "$ML_REQ" > "$req"
  "$PY" -m pip install --quiet --only-binary=:all: -r "$req" -c constraints.txt; local rc=$?
  rm -f "$req"; return $rc
}
ml_guided() {
  local req; req="$(mktemp)"
  [ -x "$GVENV/bin/python" ] || "$PY" -m venv "$GVENV" || { rm -f "$req"; return 1; }
  # CPU torch first, from its own index (PyPI's Linux wheels pull the CUDA
  # runtime, several GB, for a box with no GPU); torchvision is the photo
  # jobs' and is left out. pip then keeps that torch for sentence-transformers.
  grep -E '^(--index-url|torch==)' "$TORCH_REQ" > "$req"
  "$GVENV/bin/python" -m pip install --quiet --only-binary=:all: -r "$req" || { rm -f "$req"; return 1; }
  grep -vE '^[[:space:]]*(#|$)|^model2vec' "$ML_REQ" > "$req"
  "$GVENV/bin/python" -m pip install --quiet --only-binary=:all: -r "$req" -c constraints.txt; local rc=$?
  rm -f "$req"; return $rc
}
case "$BOX_ML" in
  none) ;;
  ask|all)
    ml_sync ask "$VENV/.carta-ml" ml_ask
    if [ "$BOX_ML" = "all" ]; then
      ml_sync guided "$GVENV/.carta-ml" ml_guided
      [ -x "$GVENV/bin/python" ] && export CARTA_GUIDED_PY="$GVENV/bin/python"
    fi ;;
  *) say "CARTA_BOX_ML=$BOX_ML is not ask, all or none; installing no ML extras" ;;
esac

if "$PY" -c "import anthropic" 2>/dev/null; then
  say "WARNING: the anthropic SDK is in the venv; CLAUDE.md forbids it (pip uninstall anthropic)"
fi

# --- node_modules for the ship step --------------------------------------------
# T993: also when package-lock.json changed since the last npm ci, stamped the
# way the venv is. On 2026-10-23 the ship failed on "minisearch", a package the
# app gained after the box's first npm ci; nothing reinstalled it.
SHIP="${CARTA_SHIP:-build}"
LOCK_STAMP="continent-app/node_modules/.carta-lock"
lock_want="$(sha256sum continent-app/package-lock.json 2>/dev/null | cut -c1-16)"
lock_have="$(cat "$LOCK_STAMP" 2>/dev/null || true)"
if [ "$SHIP" != "none" ] && { [ ! -d continent-app/node_modules ] || [ "$lock_want" != "$lock_have" ]; }; then
  if [ ! -d continent-app/node_modules ]; then why="missing"; else why="package-lock.json changed (stamp ${lock_have:-none} -> $lock_want)"; fi
  if [ $DRY_RUN -eq 1 ]; then
    say "continent-app/node_modules $why; a real run would run npm ci first"
  else
    say "continent-app/node_modules $why; running npm ci"
    (cd continent-app && npm ci --no-audit --no-fund) || { say "npm ci failed; the ship step would fail too"; exit 5; }
    echo "$lock_want" > "$LOCK_STAMP"
  fi
fi

# --- raw mirror retention (T992) -----------------------------------------------
# src/ingestion writes every run's download under data/raw/<source>/<date>/ and
# nothing removed the older ones: the three big transit sources add about 12 GB
# a run, and on 2026-11-02 the 38 GB disk was 98% full mid-run. Per source, keep
# the newest dated folder and delete the older ones. When the newest looks like
# a download that stopped halfway, keep the one before it too: fewer than half
# its distinct files, or under half its bytes per copy. Per copy, because a
# day with two runs holds every file twice (RawStore stamps a same-day rerun
# with _HHMMSS), as 2026-10-22 did. The raw-mirrors push copies to R2 and never
# deletes, so R2 keeps what earlier runs pushed. Runs before the pipeline, to
# make room for this run's download, and again after the push.
raw_stats() {  # dir -> "distinct copies kilobytes"
  local distinct copies
  distinct=$(find "$1" -type f ! -name manifest.jsonl | sed -E 's/_[0-9]{6}(\.[^./]*)?$/\1/' | sort -u | wc -l)
  copies=$(find "$1" -type f ! -name manifest.jsonl | wc -l)
  echo "$distinct $copies $(du -sk "$1" | cut -f1)"
}
prune_raw() {  # label
  local src keep n d before after nd nc nk pd pc pk
  local -a dirs
  before=$(df -Pk . | awk 'NR==2 {print $4}')
  for src in data/raw/*/; do
    [ -d "$src" ] || continue
    mapfile -t dirs < <(find "$src" -mindepth 1 -maxdepth 1 -type d -regextype posix-extended \
      -regex '.*/[0-9]{4}-[0-9]{2}-[0-9]{2}' | sort)
    n=${#dirs[@]}
    [ "$n" -lt 2 ] && continue
    keep=1
    read -r nd nc nk <<< "$(raw_stats "${dirs[n-1]}")"
    read -r pd pc pk <<< "$(raw_stats "${dirs[n-2]}")"
    # bytes per copy compared as nk/nc < (pk/pc)/2, multiplied out: 2*nk*pc < pk*nc
    if [ "$nc" -eq 0 ] || [ $((nd * 2)) -lt "$pd" ] || [ $((2 * nk * pc)) -lt $((pk * nc)) ]; then
      keep=2
      say "raw retention ($1): ${dirs[n-1]#data/raw/} looks incomplete ($nd files, $nk KB against $pd files, $pk KB); keeping ${dirs[n-2]#data/raw/} too"
    fi
    for d in "${dirs[@]:0:n-keep}"; do
      if [ $DRY_RUN -eq 1 ]; then
        say "raw retention ($1): would delete ${d#data/raw/}"
      else
        rm -rf -- "$d" && say "raw retention ($1): deleted ${d#data/raw/}"
      fi
    done
  done
  after=$(df -Pk . | awk 'NR==2 {print $4}')
  say "raw retention ($1): $(( (after - before) / 1048576 )) GB freed, $(( after / 1048576 )) GB free"
}
prune_raw "before the run"

# --- R2 ------------------------------------------------------------------------
r2_configured() {
  command -v rclone >/dev/null 2>&1 \
    && [ -n "${RCLONE_CONFIG_R2_ENDPOINT:-}" ] \
    && [ -n "${RCLONE_CONFIG_R2_ACCESS_KEY_ID:-}" ] \
    && [ -n "${RCLONE_CONFIG_R2_SECRET_ACCESS_KEY:-}" ]
}
ARCHIVE_DRY=()
[ $DRY_RUN -eq 1 ] && ARCHIVE_DRY=(--dry-run)

local_present() {  # class -> 0 when the box already holds it
  case "$1" in
    master-current) [ -f app_data/app_data.json ] ;;
    pipeline-state) [ -f logs/pipeline_state.json ] ;;
    fare-estimation-history) [ -d data/history ] || [ -d data/models ] ;;
    # T640: a layer cache counts as present once its per-country files are.
    beaches-cache) compgen -G 'cache/beaches/rich_*.json' >/dev/null ;;
    mountains-cache) compgen -G 'cache/mountains/rich_*.json' >/dev/null ;;
    lakes-json) compgen -G 'cache/lakes/rich_*.json' >/dev/null ;;
    regions-cache) [ -f cache/regions/regions.gpkg ] ;;
    explore-overlays) [ -f cache/climate_power_daily.json ] || [ -d cache/sea_temp ] ;;
    *) return 1 ;;
  esac
}

if [ $ARCHIVE -eq 1 ]; then
  if r2_configured || [ $DRY_RUN -eq 1 ]; then
    r2_configured || say "R2 not configured; printing the pull commands anyway (dry run)"
    for c in "${PULL_CLASSES[@]}"; do
      if local_present "$c"; then
        say "pull $c: present on this box, not pulled (the box's copy is the newest)"
      else
        say "pull $c: missing locally, pulling from R2"
        "$PY" pipeline/archive/push.py --pull --only "$c" "${ARCHIVE_DRY[@]}" || archive_fail "pull $c"
      fi
    done
  else
    say "R2 not configured (rclone or RCLONE_CONFIG_R2_* missing): pull skipped"
  fi
fi
[ -f app_data/app_data.json ] || say "WARNING: no app_data/app_data.json. It is gitignored, so a fresh box has none until the R2 pull (or an scp from the laptop) provides it; every fare task will fail without it"
# D10 (wave 1): the master's bed state at the start of every run, so a drift
# like the 2026-11 one (3,544 pre-T1021 blocks) shows in the run log. A read
# error prints and never stops the run.
if [ -f app_data/app_data.json ]; then
  say "beds in the master: $("$PY" -c 'import json,sys; sys.path.insert(0,"pipeline/stays"); from bed_rules import bed_stats; print(bed_stats(json.load(open("app_data/app_data.json",encoding="utf-8"))["destinations"]))' 2>&1 | tail -1)"
fi

if [ $PULL_ONLY -eq 1 ]; then
  say "--pull-only: stopping before the pipeline"
  [ $ARCHIVE_FAILED -eq 0 ] && exit 0 || exit 3
fi

# --- the pipeline ----------------------------------------------------------------
CADENCE="${TIER:-${CARTA_MAX_CADENCE:-weekly}}"
ARGS=(--ship "$SHIP")
case "$CADENCE" in
  weekly|monthly|quarterly) ARGS+=(--max-cadence "$CADENCE") ;;
  all) ;;
  *) say "CARTA_MAX_CADENCE=$CADENCE is not weekly, monthly, quarterly or all"; exit 2 ;;
esac
if [ -n "$EXTRA_TASKS" ]; then
  ARGS+=(--also "$EXTRA_TASKS")
  case "$MAX_HOURS" in
    0|"") ;;
    *) ARGS+=(--max-hours "$MAX_HOURS") ;;
  esac
fi
[ $DRY_RUN -eq 1 ] && ARGS+=(--dry-run)
ARGS+=("${PASS[@]}")

say "python run_pipeline.py ${ARGS[*]}"
RUN_MARK="$LOG_DIR/.carta-run-start"
touch "$RUN_MARK"
t0=$(date +%s)
"$PY" run_pipeline.py "${ARGS[@]}"
rc=$?
say "run_pipeline.py exited $rc after $(( $(date +%s) - t0 )) s"

if [ $ARCHIVE -eq 0 ]; then
  say "--no-archive: dumps, pack, push and publish skipped"
  exit $rc
fi

# D10: exit 6 is a run that did all its work, where all that is red is a known
# quality state, or a writer that refused and left its old files whole (D7,
# pipeline/trails/export_gate.py). The archive and the publish go on as after a good
# run, and the publish guard below judges the wire by the same list. The run
# still ends as 6, so the heartbeat and the admin panel stay red.
KNOWN_QUALITY=0
if [ $rc -eq 6 ]; then
  KNOWN_QUALITY=1; rc=0
  say "all that is red is a known quality state (rules.yaml known_states) or a writer that kept its old files; archive and publish go on, the run still ends as 6"
fi

# --- weekly database dumps (T045, section "Database dump commands") --------------
# Both dumps are encrypted to a public key; the box never holds the secret
# half. pg_dump must be 17 or newer for Supabase's Postgres 17, and Ubuntu
# 24.04's own client is 16, which refuses a newer server, so the PGDG client
# has to be installed (register row T048-g).
DUMPS_MADE=()
pg_dump_ok() {
  command -v pg_dump >/dev/null 2>&1 || { say "dump $1 skipped: no pg_dump on PATH"; return 1; }
  local major
  major="$(pg_dump --version | grep -oE '[0-9]+' | head -1)"
  [ "${major:-0}" -ge 17 ] || { say "dump $1 skipped: pg_dump $major is older than the server (needs 17 or newer)"; return 1; }
  command -v gpg >/dev/null 2>&1 || { say "dump $1 skipped: no gpg"; return 1; }
  [ -n "${CARTA_BACKUP_KEY:-}" ] || { say "dump $1 skipped: CARTA_BACKUP_KEY not set"; return 1; }
  gpg --batch --list-keys "$CARTA_BACKUP_KEY" >/dev/null 2>&1 || { say "dump $1 skipped: public key '$CARTA_BACKUP_KEY' not in this keyring (gpg --import carta-backups.pub.asc)"; return 1; }
}
dump_to() {  # name, then the pg_dump arguments
  local name="$1"; shift
  local out
  out="$DUMP_DIR/$name-$(date +%F).dump.gpg"
  if [ $DRY_RUN -eq 1 ]; then
    say "dump $name: would run pg_dump ... | gpg --encrypt -> $out"; return 0
  fi
  mkdir -p "$DUMP_DIR"
  if pg_dump "$@" -Fc -Z 6 \
      | gpg --batch --yes --trust-model always --encrypt --recipient "$CARTA_BACKUP_KEY" -o "$out.partial" \
      && mv "$out.partial" "$out"; then
    say "dump $name -> $out ($(du -h "$out" | cut -f1))"
    DUMPS_MADE+=("$name")
  else
    rm -f "$out.partial"; archive_fail "dump $name"
  fi
}

if [ -n "${SUPABASE_DB_URL:-}" ]; then
  if pg_dump_ok supabase; then
    dump_to supabase "$SUPABASE_DB_URL" --no-owner --no-privileges
  fi
else
  say "dump supabase skipped: SUPABASE_DB_URL not set"
fi

# The trailslab lab lives on the laptop, not on this box. Its dump runs here
# only when TRAILSLAB_HOST is set, resolves, and answers on the port.
if [ -n "${TRAILSLAB_HOST:-}" ] && getent hosts "$TRAILSLAB_HOST" >/dev/null 2>&1 \
   && timeout 4 bash -c "exec 3<>/dev/tcp/$TRAILSLAB_HOST/${TRAILSLAB_PORT:-5433}" 2>/dev/null; then
  if pg_dump_ok trailslab; then
    PGPASSWORD="${TRAILSLAB_PASSWORD:-trailslab}" dump_to trailslab \
      -h "$TRAILSLAB_HOST" -p "${TRAILSLAB_PORT:-5433}" -U "${TRAILSLAB_USER:-trailslab}" -d "${TRAILSLAB_DB:-trailslab}"
  fi
else
  say "dump trailslab skipped: the lab is not reachable from this box (TRAILSLAB_HOST ${TRAILSLAB_HOST:-unset})"
fi

# --- pack and push ------------------------------------------------------------------
if r2_configured || [ $DRY_RUN -eq 1 ]; then
  r2_configured || say "R2 not configured; printing the pack and push commands anyway (dry run)"
  if [ $rc -eq 0 ]; then
    for c in "${PACK_CLASSES[@]}"; do
      "$PY" pipeline/archive/pack.py --only "$c" "${ARCHIVE_DRY[@]}" || archive_fail "pack $c"
    done
    classes=("${PUSH_CLASSES[@]}")
  else
    # A failed run may have left the master half-refreshed. Push only the
    # snapshots (the pre-write backups run_pipeline.py took) so the last good
    # state is off the box, and keep R2's master at the last good run. The
    # state file stays with it: pushing it alone would tell a rebuilt box that
    # tasks ran whose output the R2 master does not hold.
    say "pipeline failed (exit $rc): pushing master-snapshots only, not the master, the state file or the fare history"
    classes=(master-snapshots)
  fi
  for c in "${classes[@]}"; do
    "$PY" pipeline/archive/push.py --only "$c" "${ARCHIVE_DRY[@]}" || archive_fail "push $c"
  done
  for d in "${DUMPS_MADE[@]}"; do
    if "$PY" pipeline/archive/push.py --only "$d-dump" --dump-dir "$DUMP_DIR" "${ARCHIVE_DRY[@]}"; then
      # push.py has just copied every local $d dump to R2 (it stops at the
      # first failed copy), and R2 keeps archive/db/ for 30 days, so the local
      # copies only cost disk. Eight days of them (two 5 GB trailslab dumps)
      # filled the root disk on 2026-11-13 and stopped the app build.
      if [ $DRY_RUN -eq 1 ]; then
        say "dump $d: pushed; a real run would delete the local copies"
      else
        find "$DUMP_DIR" -maxdepth 1 -name "$d-*.dump.gpg" -delete 2>/dev/null
        say "dump $d: pushed; local copies deleted (R2 keeps 30 days)"
      fi
    else
      archive_fail "push $d-dump"
    fi
  done
else
  say "R2 not configured: pack and push skipped; nothing this run produced has left the box"
  [ ${#DUMPS_MADE[@]} -gt 0 ] && say "the dumps stay in $DUMP_DIR until R2 is configured"
fi

# --- publish the app data (T054-e) ----------------------------------------------------
# After the archive, so the master is safe in R2 before anything goes live.
# Only a split build made by THIS run is uploaded: dist-data/ survives between
# runs, and a week in which nothing was due ships nothing, so an older staged
# tree must never be sent again as if it were new.
STAGE="continent-app/dist-data/_stage.json"
PUBLISH_FAILED=0
# D1, D2, D10 (wave 1 item 0.3): the contract, the D2 rules and the bed checks
# on what is about to go live (public/ and the staged dist-data/ tree). A
# refusal holds the push; CARTA_PUBLISH_OVERRIDE="reason" publishes anyway and
# the reason lands in this run's log.
publish_guard() {
  local over=()
  [ -n "${CARTA_PUBLISH_OVERRIDE:-}" ] && over=(--override "$CARTA_PUBLISH_OVERRIDE")
  "$PY" -I scripts/quality/publish_guard.py --public continent-app/public --staged continent-app/dist-data ${over[@]+"${over[@]}"}
}
if [ -z "${VITE_DATA_BASE:-}" ]; then
  say "publish skipped: VITE_DATA_BASE not set, so the build is same-origin and reaches production only through an app deploy"
elif [ "$SHIP" != "build" ]; then
  say "publish skipped: CARTA_SHIP=$SHIP makes no split build"
elif [ $rc -ne 0 ]; then
  say "publish skipped: the pipeline failed, production keeps last week's data"
elif [ $DRY_RUN -eq 1 ]; then
  if publish_guard; then
    say "publish guard: pass (dry run)"
  else
    say "publish guard: a real run would be REFUSED (dry run, see above)"
  fi
  say "publish: a real run would upload a new $STAGE tree with: (cd continent-app && node scripts/r2/push-data.mjs --live)"
elif [ ! -f "$STAGE" ] || [ ! "$STAGE" -nt "$RUN_MARK" ]; then
  say "publish skipped: this run made no new split build (nothing shipped, or the build was not split)"
elif ! r2_configured; then
  say "publish skipped: R2 not configured; the staged tree stays in continent-app/dist-data"
else
  staged_base="$("$PY" -c 'import json,sys; print(json.load(open(sys.argv[1]))["data_base"])' "$STAGE" 2>/dev/null || true)"
  if [ "$staged_base" != "$VITE_DATA_BASE" ]; then
    say "PUBLISH FAILED: $STAGE was staged for '${staged_base:-?}', not VITE_DATA_BASE '$VITE_DATA_BASE'; not uploading"
    PUBLISH_FAILED=1
  elif ! publish_guard; then
    say "PUBLISH REFUSED: the publish guard failed (see above); production keeps last week's data. CARTA_PUBLISH_OVERRIDE=\"reason\" publishes anyway"
    PUBLISH_FAILED=1
  else
    say "publish: phase 1 upload of the staged data to R2 (adds and replaces, deletes nothing)"
    if (cd continent-app && node scripts/r2/push-data.mjs --live); then
      PUBLISHED=1
      say "publish: done. The boot index and app shell change with the next app deploy; run push-data.mjs --live --prune after it"
    else
      say "PUBLISH FAILED: push-data.mjs exited non-zero; production may hold part of this week's data"
      PUBLISH_FAILED=1
    fi
  fi
fi

# --- deploy the app shell, then prune (T995, owner decision D3, 2026-11-02) ----
# The step a person did on the laptop after every run (register row T262-a):
# the boot index and the other shell data files change only with a Pages
# deploy, and phase 2 of push-data (--prune) must wait for that deploy.
#
# The guard. The box builds the app from the root repo's continent-app mirror,
# while sessions deploy from continent-app itself, sometimes before their work
# reaches main. A box deploy must never roll that code back. The pipeline
# writes data only (public/, the split tree), never code or config/, so the
# hashed entry script assets/index-<hash>.js changes with the code alone. The
# box deploys only when its entry script is the one the live site serves:
# then the deploy changes data and nothing else. Otherwise it logs both names
# and leaves the deploy to a person; phase 1 data is already live either way.
#
# Opt-in with CARTA_DEPLOY=1, and needs CLOUDFLARE_API_TOKEN (Account,
# Cloudflare Pages, Edit) and CLOUDFLARE_ACCOUNT_ID in the secrets file.
PUBLISHED="${PUBLISHED:-0}"
DEPLOY_FAILED=0
APP_URL="${CARTA_APP_URL:-https://www.carta-europetravel.com}"
WRANGLER="wrangler@${CARTA_WRANGLER_VERSION:-4.156.1}"
if [ "${CARTA_DEPLOY:-0}" != "1" ]; then
  say "deploy skipped: CARTA_DEPLOY is not 1 (deploy the app shell by hand, then push-data.mjs --live --prune)"
elif [ $DRY_RUN -eq 1 ]; then
  say "deploy: a real run would compare the entry script with $APP_URL, then: npx $WRANGLER pages deploy dist --project-name carta-app --branch main, then push-data.mjs --live --prune"
elif [ "$PUBLISHED" != "1" ]; then
  say "deploy skipped: this run published no new data"
elif [ -z "${CLOUDFLARE_API_TOKEN:-}" ] || [ -z "${CLOUDFLARE_ACCOUNT_ID:-}" ]; then
  say "deploy skipped: CLOUDFLARE_API_TOKEN or CLOUDFLARE_ACCOUNT_ID is not set"
else
  box_entry="$(grep -oE '/assets/index-[A-Za-z0-9_-]+\.js' continent-app/dist/index.html 2>/dev/null | head -n 1)"
  live_entry="$(curl -fsS -m 30 "$APP_URL/" 2>/dev/null | grep -oE '/assets/index-[A-Za-z0-9_-]+\.js' | head -n 1)"
  if [ -z "$box_entry" ] || [ -z "$live_entry" ]; then
    say "deploy skipped: could not read the entry script (box '${box_entry:-?}', live '${live_entry:-?}')"
  elif [ "$box_entry" != "$live_entry" ]; then
    say "deploy skipped: the live app runs other code (live $live_entry, this build $box_entry). A session deployed code that is not on main, or main holds code not deployed yet. Deploy by hand once the two agree; this week's data is live through phase 1"
  else
    say "deploy: entry script $box_entry matches the live site; deploying the app shell"
    cp continent-app/dist/index.html continent-app/dist/404.html
    if ! (cd continent-app && node scripts/check-pages-limits.mjs dist); then
      say "DEPLOY FAILED: dist/ breaks the Pages limits; nothing deployed"
      DEPLOY_FAILED=1
    elif ! (cd continent-app && npx --yes "$WRANGLER" pages deploy dist --project-name carta-app --branch main --commit-dirty=true); then
      say "DEPLOY FAILED: wrangler pages deploy exited non-zero; production keeps the last shell"
      DEPLOY_FAILED=1
    else
      say "deploy: done; pruning the data host (push-data.mjs --live --prune)"
      if ! (cd continent-app && node scripts/r2/push-data.mjs --live --prune); then
        say "DEPLOY FAILED: the prune exited non-zero; old objects stay on the data host, nothing is broken"
        DEPLOY_FAILED=1
      fi
    fi
  fi
fi

# --- status to R2 after every run (T1107, ROADMAP H9) ---------------------------
# Whatever the exit: the state file, the freshness reports and a last_run
# record go to status/ in the archive bucket. That prefix is read by people and
# the admin panel and never pulled by a box, so a failed run can report itself
# without R2's archive/state claiming work the R2 master does not hold.
if r2_configured || [ $DRY_RUN -eq 1 ]; then
  STATUS_RC=$rc
  if [ $rc -eq 0 ] && { [ $ARCHIVE_FAILED -ne 0 ] || [ $PUBLISH_FAILED -ne 0 ] || [ $DEPLOY_FAILED -ne 0 ]; }; then
    STATUS_RC=3
  elif [ $rc -eq 0 ] && [ $KNOWN_QUALITY -eq 1 ]; then
    STATUS_RC=6
  fi
  "$PY" infra/hetzner/cax11/push_status.py --tier "$CADENCE" --rc "$STATUS_RC" --started "$t0" "${ARCHIVE_DRY[@]}" \
    || archive_fail "push status"
else
  say "status push skipped: R2 not configured (the freshness report stays in data/derived)"
fi

if [ $ARCHIVE -eq 1 ] && [ "$PULL_ONLY" -eq 0 ]; then
  prune_raw "after the push"
fi

if [ $rc -ne 0 ]; then
  say "pipeline FAILED (exit $rc); see the log above"
  exit $rc
fi
if [ $ARCHIVE_FAILED -ne 0 ] || [ $PUBLISH_FAILED -ne 0 ] || [ $DEPLOY_FAILED -ne 0 ]; then
  say "pipeline ok, but an archive, publish or deploy step failed (exit 3)"
  exit 3
fi
if [ $KNOWN_QUALITY -eq 1 ]; then
  say "done, but red (exit 6): a known quality state (the owner step in scripts/quality/rules.yaml) or a writer that kept its old files (REFUSED in the log above)"
  exit 6
fi
say "done"
exit 0
