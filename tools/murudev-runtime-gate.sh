#!/bin/bash
set -euo pipefail

PROJECT="$(
  cd "$(dirname "$0")/.."
  pwd
)"

PM="http://127.0.0.1:4793"

WAS_RUNNING=0
RESTORING=0


listener_pid() {
  local PORT="$1"

  lsof \
    -tiTCP:"$PORT" \
    -sTCP:LISTEN \
    2>/dev/null |
  head -1 || true
}


project_cwd() {
  local PID="$1"

  lsof \
    -a \
    -p "$PID" \
    -d cwd \
    -Fn \
    2>/dev/null |
  sed -n 's/^n//p' |
  head -1 || true
}


restore_runtime() {

  local ORIGINAL_RC="$1"

  if [ "$RESTORING" -eq 1 ]; then
    return "$ORIGINAL_RC"
  fi

  RESTORING=1

  if [ "$WAS_RUNNING" -ne 1 ]; then
    return "$ORIGINAL_RC"
  fi

  echo
  echo "=== MURUDEV: RESTORE DEVELOPMENT RUNTIME ==="

  curl -sS \
    -X POST \
    "$PM/project-api/projects/RPOS/preview/start" \
    >/tmp/murudev-runtime-restore.json \
    2>/dev/null || true

  cat \
    /tmp/murudev-runtime-restore.json \
    2>/dev/null || true

  echo

  for I in $(seq 1 40)
  do
    if curl -fsS \
      http://127.0.0.1:3000/api/health \
      >/tmp/murudev-runtime-health.json \
      2>/dev/null
    then
      echo "[PASS] RPOS development runtime restored."
      cat /tmp/murudev-runtime-health.json
      echo

      return "$ORIGINAL_RC"
    fi

    sleep 1
  done

  echo "[WARN] RPOS restart requested but health did not recover."

  return "$ORIGINAL_RC"
}


on_exit() {

  local RC=$?

  trap - EXIT

  set +e
  restore_runtime "$RC"
  set -e

  exit "$RC"
}


trap on_exit EXIT


echo
echo "=== MURUDEV: QUALITY RUNTIME GATE ==="


PID="$(listener_pid 3000)"

if [ -n "$PID" ]; then

  CWD="$(project_cwd "$PID")"

  case "$CWD" in

    "$PROJECT"|"$PROJECT"/*)

      WAS_RUNNING=1

      echo "[INFO] Pausing verified RPOS development runtime."

      curl -fsS \
        -X POST \
        "$PM/project-api/projects/RPOS/preview/stop" \
        >/tmp/murudev-runtime-stop.json

      cat /tmp/murudev-runtime-stop.json
      echo
      ;;

    *)

      echo "[FAIL] Port 3000 belongs to another process."
      echo "PID: $PID"
      echo "CWD: $CWD"

      exit 1
      ;;
  esac

else

  echo "[INFO] Development runtime already stopped."

fi


echo
echo "=== MURUDEV: VERIFY PORT 3000 CLEAR ==="

for I in $(seq 1 20)
do
  PID="$(listener_pid 3000)"

  if [ -z "$PID" ]; then
    break
  fi

  sleep 1
done

PID="$(listener_pid 3000)"

if [ -n "$PID" ]; then
  echo "[FAIL] Development runtime did not stop."
  exit 1
fi

echo "[PASS] Port 3000 clear."


echo
echo "=== MURUDEV: CLEAR GENERATED STATE ==="

rm -rf \
  "$PROJECT/.next" \
  "$PROJECT/test-results" \
  "$PROJECT/playwright-report"

echo "[PASS] Generated runtime state cleared."


echo
echo "=== MURUDEV: CLEAN PLAYWRIGHT PORT ==="

PWPID="$(listener_pid 31877)"

if [ -z "$PWPID" ]; then

  echo "[PASS] Port 31877 clear."

else

  PWCWD="$(project_cwd "$PWPID")"

  case "$PWCWD" in

    "$PROJECT"|"$PROJECT"/*)

      echo "[INFO] Stopping stale project Playwright server $PWPID"

      kill -TERM "$PWPID" \
        2>/dev/null || true

      sleep 2

      if kill -0 "$PWPID" \
        2>/dev/null
      then
        kill -KILL "$PWPID" \
          2>/dev/null || true
      fi
      ;;

    *)

      echo "[FAIL] Port 31877 belongs to unrelated application."
      echo "PID: $PWPID"
      echo "CWD: $PWCWD"

      exit 1
      ;;
  esac
fi


echo
echo "=== MURUDEV: EXECUTE QUALITY COMMAND ==="

printf 'Command:'
printf ' %q' "$@"
echo
echo

set +e

"$@"

RC=$?

set -e

echo

if [ "$RC" -eq 0 ]; then
  echo "[PASS] Quality operation completed."
else
  echo "[FAIL] Quality operation exited with status $RC."
fi

exit "$RC"
