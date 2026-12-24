#!/usr/bin/env bash
# The weekly quality run on the box (t3, ROADMAP G10). Started by
# carta-evals.timer; by hand:
#   bash /home/carta/carta/infra/hetzner/cax11/evals_weekly.sh
#
# 1. waits for a pipeline run that is still going (the same lock), so no eval
#    reads a file that is half written
# 2. runs every offline eval and the golden sets on the code and data as they are
# 3. alert.mjs compares with the weeks before
# 4. results to R2 (r2:carta/status/evals/), and a ping to
#    CARTA_EVAL_HEARTBEAT_URL: plain when all is well, /fail with the text when not
# 5. reported questions whose traveller ticked the box become draft test cases in
#    ~/report-inbox (t6, once migration 090 is applied). They hold what a
#    traveller typed, so they are never copied to R2, and go after 60 days.
#
# Results live outside the clone (~/eval-out): weekly.sh resets the clone.
# Exit: 0 fine, 1 something got worse, 2 the run itself broke, 75 lock still held.
set -uo pipefail

main() {
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../../.." && pwd)"
HOME_DIR="${CARTA_HOME:-/home/carta}"
export CARTA_ENV_FILE="${CARTA_ENV_FILE:-$HOME_DIR/.config/carta/env}"
# Blank lines of the file must mean "not set" (why: load-env.sh).
. "$HERE/load-env.sh"

export CARTA_EVAL_OUT="${CARTA_EVAL_OUT:-$HOME_DIR/eval-out}"
[ -x "$HOME_DIR/venv/bin/python" ] && export CARTA_PYTHON="${CARTA_PYTHON:-$HOME_DIR/venv/bin/python}"
LOG_DIR="$HOME_DIR/logs"
mkdir -p "$LOG_DIR" "$CARTA_EVAL_OUT" "$REPO/logs"
say() { printf '%s evals: %s\n' "$(date -Is)" "$*" | tee -a "$LOG_DIR/evals.log"; }

ping_monitor() {  # path after the URL, text
  [ -n "${CARTA_EVAL_HEARTBEAT_URL:-}" ] || return 0
  printf '%s' "$2" | curl -fsS -m 10 --retry 2 -o /dev/null --data-binary @- "${CARTA_EVAL_HEARTBEAT_URL%/}$1" 2>/dev/null \
    || say "the ping could not be sent"
}

exec 9>"$REPO/logs/carta-run.lock"
if ! flock -w "${CARTA_LOCK_WAIT:-43200}" 9; then
  say "not started: a pipeline run still holds the lock"
  exit 75
fi

# The first run on the box starts from the history in git, so it has weeks to compare with.
[ -s "$CARTA_EVAL_OUT/history.jsonl" ] || cp "$REPO/data/reports/evals/history.jsonl" "$CARTA_EVAL_OUT/history.jsonl" 2>/dev/null || true

cd "$REPO/continent-app" || exit 2
since="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
say "start on $(git -C "$REPO" rev-parse --short HEAD 2>/dev/null || echo '?')"
# run.mjs leaves with 1 when a gate is red: whether that is news is for alert.mjs to say.
node scripts/eval/run.mjs all golden-ask golden-prices golden-ranking golden-ratings golden-booking golden-replay \
  --write --check >> "$LOG_DIR/evals.log" 2>&1
ran=$?
text="$(node scripts/eval/alert.mjs --since "$since" 2>&1)"
rc=$?
printf '%s\n' "$text" | tee "$CARTA_EVAL_OUT/alert.txt" >> "$LOG_DIR/evals.log"
say "run.mjs exit $ran, alert.mjs exit $rc"

if command -v rclone >/dev/null 2>&1; then
  rclone copy "$CARTA_EVAL_OUT" "${CARTA_EVAL_REMOTE:-r2:carta/status/evals}" --s3-no-check-bucket >> "$LOG_DIR/evals.log" 2>&1 \
    || say "copy to R2 failed; the results stay in $CARTA_EVAL_OUT"
fi

if [ -n "${CARTA_SUPABASE_SERVICE_KEY:-}" ]; then
  inbox="$HOME_DIR/report-inbox"
  mkdir -p "$inbox" && chmod 700 "$inbox"
  find "$inbox" -name 'reports-*.json' -mtime +60 -delete
  # Its own trouble only: a missing migration must not ring for the numbers.
  say "reports: $(node scripts/eval/golden/export-reports.mjs --out "$inbox" 2>&1 | tail -n 1)"
fi

if [ "$rc" -eq 0 ]; then ping_monitor "" "$text"; else ping_monitor "/fail" "$text"; fi
exit "$rc"
}

main "$@"; exit $?
