#!/usr/bin/env bash
# The weekly job of the Carta orchestrator (T046 placeholder, made real by T048).
# Task reports: T046 and
# T048.
#
# Run by carta-weekly.service, which carta-weekly.timer starts every Monday at
# 09:00 Europe/Brussels, the slot of the laptop's Windows Scheduled Task
# TravelAppFareRefresh. It does two things:
#
#   1. appends one "cron fired" line to /home/carta/logs/weekly.log, with a
#      count of the secrets that are set and never their values. verify.sh
#      (T046) counts these lines to prove the timer fires, so the line stays;
#   2. runs the pipeline through run_pipeline.sh, but only when the service
#      that started it sets CARTA_PIPELINE_ENABLED=1.
#
# Why the gate in 2. The units cloud-init installs at first boot are T046's:
# they fire this script ten minutes after every boot and do not set the
# variable. A box provisioned from a branch that contains this file would
# otherwise start a 30-hour fare harvest ten minutes after its first boot,
# before its secrets file is filled and before any task has been verified on
# arm64. The real units in infra/hetzner/cron/ (installed by
# infra/hetzner/cron/install.sh, the last owner step) set the variable, drop
# the boot-time firing and add the timeout. Until then this script behaves
# exactly like T046's placeholder.
#
# By hand: CARTA_PIPELINE_ENABLED=1 bash infra/hetzner/cax11/weekly.sh
# (arguments are passed on to run_pipeline.sh, e.g. --dry-run).
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOG_DIR="${CARTA_LOG_DIR:-$HOME/logs}"
mkdir -p "$LOG_DIR"

# Everything runs inside main(), called on the last line: bash has then read
# the whole body before the code update below rewrites this file (T994).
main() {

# shellcheck source=load-env.sh
. "$HERE/load-env.sh"

# Count configured secrets without ever printing a value.
set_count=0
total=0
if [ -r "${CARTA_ENV_FILE}" ]; then
  for k in $(grep -oE '^[[:space:]]*[A-Za-z_][A-Za-z0-9_]*=' "$CARTA_ENV_FILE" | tr -d ' =' ); do
    total=$((total + 1))
    if [ -n "${!k:-}" ]; then set_count=$((set_count + 1)); fi
  done
fi

if [ "${CARTA_PIPELINE_ENABLED:-0}" != "1" ]; then
  printf '%s cron fired on %s (pipeline not enabled: infra/hetzner/cron/install.sh not run yet; %d of %d env variables set)\n' \
    "$(date -Is)" "$(hostname)" "$set_count" "$total" >> "$LOG_DIR/weekly.log"
  exit 0
fi

printf '%s cron fired on %s (%s run starting; %d of %d env variables set)\n' \
  "$(date -Is)" "$(hostname)" "${CARTA_TIER:-${CARTA_MAX_CADENCE:-weekly}}" "$set_count" "$total" >> "$LOG_DIR/weekly.log"

# T1107 (H9): three timers (weekly, monthly, quarterly) now start this script,
# so one can fire while another run is still going. Take logs/carta-run.lock
# HERE, before the code update below: new code under a running pipeline
# would rewrite its files mid-run. CARTA_LOCK_WAIT (seconds, set by each unit)
# is how long to wait for the other run; then this run is given up (exit 75)
# and its tasks stay due for the next slot. run_pipeline.sh sees
# CARTA_RUN_LOCKED=1 and uses this lock (fd 9) instead of taking its own.
local repo_dir lock_wait
repo_dir="$(cd "$HERE/../../.." && pwd)"
mkdir -p "$repo_dir/logs"
lock_wait="${CARTA_LOCK_WAIT:-0}"
exec 9>"$repo_dir/logs/carta-run.lock"
if ! flock -w "$lock_wait" 9; then
  printf '%s %s run NOT started: logs/carta-run.lock still held after %s s (another run is going); its tasks stay due (exit 75)\n' \
    "$(date -Is)" "${CARTA_TIER:-weekly}" "$lock_wait" >> "$LOG_DIR/weekly.log"
  exit 75
fi
export CARTA_RUN_LOCKED=1

# T994: bring the clone to the newest main before the run. The box never
# pulled by itself, so a fix on main reached it only by hand; run 2
# (2026-11-02) ran a checkout two days behind main. CARTA_AUTO_UPDATE=0 keeps
# the checkout as it is (a branch put there by hand).
# D7: update_code.py, not `git reset --hard`. A weekly run writes only a part of
# the wire files again, so the reset put git's older version of everything a
# monthly task had made (2026-12-25: 3,867 place pages) back before the publish.
# It writes its own lines in weekly.log. After a failed fetch the run goes on
# with the code as it is; only an update that stopped halfway (3, killed, or its
# mark refs/carta/updating still there) starts no run, because the code is then
# part old, part new. The mark counts whatever the updater says: on a full disk
# the updater itself can be one of the broken files.
local updated=0 rc=0 repo
repo="$(cd "$HERE/../../.." && pwd)"
if [ "${CARTA_AUTO_UPDATE:-1}" = "1" ]; then
  local branch
  branch="${CARTA_REPO_BRANCH:-main}"
  python3 "$HERE/update_code.py" --repo "$repo" --branch "$branch" >> "$LOG_DIR/weekly.log" 2>&1 || updated=$?
  # Each shallow fetch leaves the replaced commits' objects behind, and the
  # repo tracks about 48,000 wire files: .git reached 2.5 GB on the 38 GB disk
  # by 2026-11-13 (1.3 GB after a prune). The box never needs history, so
  # prune once .git passes 2 GB. Under the run lock, before the run.
  local git_kb
  git_kb="$(du -sk "$repo/.git" 2>/dev/null | cut -f1)"
  if [ "${git_kb:-0}" -gt 2097152 ]; then
    if git -C "$repo" reflog expire --expire=now --all && git -C "$repo" gc --prune=now --quiet; then
      printf '%s git prune: .git %s KB -> %s KB\n' "$(date -Is)" "$git_kb" \
        "$(du -sk "$repo/.git" 2>/dev/null | cut -f1)" >> "$LOG_DIR/weekly.log"
    else
      printf '%s git prune FAILED; .git stays at %s KB\n' "$(date -Is)" "$git_kb" >> "$LOG_DIR/weekly.log"
    fi
  fi
fi

if [ "$updated" -eq 3 ] || [ "$updated" -gt 128 ] \
   || git -C "$repo" rev-parse -q --verify refs/carta/updating >/dev/null 2>&1; then
  rc=2
  printf '%s %s run NOT started: the code update stopped halfway, or an earlier one did (update_code.py ended as %d); its tasks stay due\n' \
    "$(date -Is)" "${CARTA_TIER:-weekly}" "$updated" >> "$LOG_DIR/weekly.log"
else
  bash "$HERE/run_pipeline.sh" "$@"
  rc=$?
fi
printf '%s pipeline run finished on %s with exit %d (0 ok, 1 task failed, 2 refused, 3 archive step failed, 6 only a known quality state is red or a writer kept its old files, 75 already running)\n' \
  "$(date -Is)" "$(hostname)" "$rc" >> "$LOG_DIR/weekly.log"

# T218-c: run_pipeline.py pings the heartbeat itself (success or /fail) before
# run_pipeline.sh's archive and publish steps run, so an exit 3 (pipeline ok,
# R2 step failed) or any other non-zero exit after that point would leave the
# monitor green. Ping /fail here on every non-zero exit. A ping failure is
# logged and never changes the exit code. No CARTA_HEARTBEAT_URL, no ping.
if [ "$rc" -ne 0 ] && [ -n "${CARTA_HEARTBEAT_URL:-}" ]; then
  if command -v curl >/dev/null 2>&1 \
     && curl -fsS -m 10 --retry 2 -o /dev/null "${CARTA_HEARTBEAT_URL%/}/fail" 2>/dev/null; then
    printf '%s heartbeat /fail sent (exit %d)\n' "$(date -Is)" "$rc" >> "$LOG_DIR/weekly.log"
  else
    printf '%s heartbeat /fail could not be sent (exit %d; curl missing or the ping failed)\n' "$(date -Is)" "$rc" >> "$LOG_DIR/weekly.log"
  fi
fi
exit $rc
}

main "$@"; exit $?
