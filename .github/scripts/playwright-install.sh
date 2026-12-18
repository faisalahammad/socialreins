#!/usr/bin/env bash
# Installs Playwright's browsers and the system packages they need on a CI runner, and survives a bad apt mirror.
# Usage: .github/scripts/playwright-install.sh <browser>...   (chromium, firefox, webkit)
#
# Two failures cost whole runs:
# - packages.microsoft.com answered 403 Forbidden, so `apt-get update` failed and Playwright stopped with code 100.
#   Nothing here installs from that source, so it is removed before the update.
# - The Ubuntu mirror stalled and every download waited apt's default 120 seconds, so one step ran until the job's
#   15 minute limit. apt now gives up on a silent connection after 20 seconds and tries a file 3 times.
# A try that still fails or hangs is stopped after 4 minutes and run again, up to 3 times. A timed-out try can leave
# the root apt-get or dpkg it started still running and holding the dpkg frontend lock (sudo may run it in its own
# process group), so before retrying this waits briefly for that work to finish and then stops what is left and
# finishes any interrupted dpkg step. The CI step's own timeout is the last stop.
set -uo pipefail

if [ "$#" -eq 0 ]; then
  echo "usage: $0 <browser>..." >&2
  exit 2
fi

while IFS= read -r source; do
  echo "Removing the apt source $source (not needed here, and it can answer 403)"
  sudo rm -f "$source"
done < <(grep -rl "packages.microsoft.com" /etc/apt/sources.list.d 2>/dev/null || true)
printf 'Acquire::http::Timeout "20";\nAcquire::https::Timeout "20";\nAcquire::Retries "3";\n' | sudo tee /etc/apt/apt.conf.d/99ci-timeouts > /dev/null

# The limits are variables only so the retry logic can be tried with a fast fake `npx`.
tries=3
limit=${PLAYWRIGHT_INSTALL_TRY_SECONDS:-240}
pause=${PLAYWRIGHT_INSTALL_PAUSE_SECONDS:-10}
# A timed-out installer can leave root apt-get/dpkg holding the lock; clear that before the next try takes it.
stop_leftover_apt() {
  for _ in $(seq 1 20); do
    if ! pgrep -x apt-get >/dev/null 2>&1 && ! pgrep -x dpkg >/dev/null 2>&1; then
      break
    fi
    sleep 1
  done
  sudo pkill -TERM -x apt-get 2>/dev/null || true
  sudo pkill -TERM -x dpkg 2>/dev/null || true
  sleep 1
  sudo pkill -KILL -x apt-get 2>/dev/null || true
  sudo pkill -KILL -x dpkg 2>/dev/null || true
  sudo rm -f /var/lib/dpkg/lock-frontend /var/lib/dpkg/lock /var/cache/apt/archives/lock /var/lib/apt/lists/lock 2>/dev/null || true
  sudo dpkg --configure -a || true
}
for try in $(seq 1 "$tries"); do
  echo "Installing Playwright browsers: $* (try $try of $tries)"
  if timeout --kill-after=10 "$limit" npx playwright install --with-deps "$@"; then
    exit 0
  fi
  echo "Try $try of $tries failed or timed out" >&2
  if [ "$try" -lt "$tries" ]; then
    stop_leftover_apt
    sleep $((try * pause))
  fi
done
echo "Playwright browsers did not install after $tries tries" >&2
exit 1
