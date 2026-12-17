#!/usr/bin/env bash
# Installs Playwright's browsers and the system packages they need on a CI runner, and survives a bad apt mirror.
# Usage: .github/scripts/playwright-install.sh <browser>...   (chromium, firefox, webkit)
#
# Two failures cost whole runs:
# - packages.microsoft.com answered 403 Forbidden, so `apt-get update` failed and Playwright stopped with code 100.
#   Nothing here installs from that source, so it is removed before the update.
# - The Ubuntu mirror stalled and every download waited apt's default 120 seconds, so one step ran until the job's
#   15 minute limit. apt now gives up on a silent connection after 20 seconds and tries a file 3 times.
# A try that still fails or hangs is stopped after 90 seconds and run again, up to 3 times (apt keeps the packages it
# already downloaded, so a later try has less to fetch). The CI step's own timeout is the last stop.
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
limit=${PLAYWRIGHT_INSTALL_TRY_SECONDS:-90}
pause=${PLAYWRIGHT_INSTALL_PAUSE_SECONDS:-10}
for try in $(seq 1 "$tries"); do
  echo "Installing Playwright browsers: $* (try $try of $tries)"
  if timeout --kill-after=10 "$limit" npx playwright install --with-deps "$@"; then
    exit 0
  fi
  echo "Try $try of $tries failed or timed out" >&2
  if [ "$try" -lt "$tries" ]; then
    # A try stopped halfway can leave dpkg unfinished.
    sudo dpkg --configure -a || true
    sleep $((try * pause))
  fi
done
echo "Playwright browsers did not install after $tries tries" >&2
exit 1
