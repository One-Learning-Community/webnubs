#!/usr/bin/env bash
# A parallel burst against a running grout-host, for one learner session.
#
# PHPUnit runs requests one at a time in one process, so it cannot see what a real browser
# does: webnubs-estimate's Check fires three telemetry POSTs and a state PUT at once, and PHP-FPM
# serves them in parallel against one SQLite file. This script reproduces that.
#
# Usage, from apps/php-host (the app serving BASE must be this checkout, because the row
# count is read through `php artisan`):
#
#   tests/concurrency/burst.sh [BASE]          # BASE defaults to https://grout-host.test
#   EVENTS=24 PUTS=8 tests/concurrency/burst.sh
#
# Passes (exit 0) when every request answers 2xx, every PUT answers {"ok":true}, the DB holds
# exactly EVENTS rows carrying this run's verb, and laravel.log gained no "database is
# locked" line during the run.

set -euo pipefail

BASE="${1:-https://grout-host.test}"
EVENTS="${EVENTS:-12}"
PUTS="${PUTS:-4}"
APP="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

JAR="$WORK/jar"
LOG="$APP/storage/logs/laravel.log"
MARK="burst.$(date +%s).$$"

curl -sS -c "$JAR" -b "$JAR" -o "$WORK/page.html" "$BASE/content/estimation-demo"
TOKEN="$(php -r '
  preg_match("/<script type=\"application\/json\" data-grout-data>(.*?)<\/script>/s", file_get_contents($argv[1]), $m);
  echo json_decode($m[1] ?? "null", true)["persistence"]["token"] ?? "";
' "$WORK/page.html")"
if [ -z "$TOKEN" ]; then
  echo "FAIL: no bearer token in the page's data block" >&2
  exit 1
fi

LOG_BEFORE=0
[ -f "$LOG" ] && LOG_BEFORE="$(wc -c < "$LOG" | tr -d ' ')"

{
  for i in $(seq 1 "$EVENTS"); do echo "event $i"; done
  for i in $(seq 1 "$PUTS"); do echo "put $i"; done
} > "$WORK/jobs"

# The jar is only READ during the burst: concurrent curls writing one jar would race.
export BASE JAR TOKEN MARK WORK
xargs -P "$((EVENTS + PUTS))" -L 1 bash -c '
  kind="$1"; i="$2"
  if [ "$kind" = event ]; then
    url="$BASE/grout/events"; method=POST
    body="{\"contentInstanceId\":\"estimation-demo\",\"widgetId\":\"estimation-earth-circumference\",\"event\":{\"verb\":\"$MARK\",\"payload\":{\"i\":$i}}}"
  else
    if [ $((i % 2)) -eq 0 ]; then widget=estimation-earth-circumference; else widget=estimation-seconds-per-day; fi
    url="$BASE/grout/state/estimation-demo/$widget"; method=PUT
    body="{\"value\":{\"burst\":\"$MARK\",\"i\":$i}}"
  fi
  response="$(curl -sS -X "$method" \
    -H "Content-Type: application/json" -H "Accept: application/json" -H "Authorization: Bearer $TOKEN" \
    --data "$body" -w "\n%{http_code}" "$url")"
  status="$(printf "%s" "$response" | tail -n 1)"
  answer="$(printf "%s" "$response" | sed "\$d" | tr -s "\n " " " | head -c 120)"
  printf "%s %s %s %s\n" "$kind" "$i" "$status" "$answer" > "$WORK/out.$kind.$i"
' _ < "$WORK/jobs"

cat "$WORK"/out.* | sort -k1,1 -k2,2n
echo

failed=0
bad_status="$(cat "$WORK"/out.* | awk '$3 !~ /^2/' | wc -l | tr -d ' ')"
bad_put="$(grep -h '^put ' "$WORK"/out.* | grep -vc '{"ok":true}' || true)"
stored="$(cd "$APP" && php artisan tinker --execute="echo WebNubs\Laravel\Delivery\Models\LearningEvent::where('verb', '$MARK')->count();")"
locked=0
[ -f "$LOG" ] && locked="$(tail -c +"$((LOG_BEFORE + 1))" "$LOG" | grep -c 'database is locked' || true)"

echo "requests:              $((EVENTS + PUTS)) ($EVENTS event POSTs, $PUTS state PUTs), all in parallel"
echo "non-2xx responses:     $bad_status"
echo "PUTs not {\"ok\":true}: $bad_put"
echo "events stored:         $stored of $EVENTS (verb $MARK)"
echo "'database is locked':  $locked new log line(s)"

[ "$bad_status" -eq 0 ] || failed=1
[ "$bad_put" -eq 0 ] || failed=1
[ "$stored" = "$EVENTS" ] || failed=1
[ "$locked" -eq 0 ] || failed=1

if [ "$failed" -eq 0 ]; then echo "PASS"; else echo "FAIL"; exit 1; fi
