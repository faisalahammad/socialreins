#!/bin/sh
# One command for developing the web app: Postgres and brain (the API) in Docker on a throwaway database,
# then web with hot reload on this machine.
#
#   sh scripts/dev.sh            same as `up`: start everything, then `npm run dev` on http://localhost:3000
#   sh scripts/dev.sh backend    only Postgres and brain (run web yourself, or work on brain with `cargo run`)
#   sh scripts/dev.sh link       print the newest sign-in link (mail is written to brain's log, not sent)
#   sh scripts/dev.sh logs       follow brain's log
#   sh scripts/dev.sh status     what is running
#   sh scripts/dev.sh down       stop everything and DELETE the dev database (every `down` is a fresh start)
#   sh scripts/dev.sh reset      `down`, then `backend`: an empty database, brain running
#
# Port 3000 busy? `WEB_PORT=3100 sh scripts/dev.sh`. Brain's port 8080 is fixed.
#
# brain runs from its published image: the one for the brain commit this checkout pins (so web and brain
# match), or `main` when that image does not exist yet. Set BRAIN_IMAGE_TAG to use another, for example
# `BRAIN_IMAGE_TAG=v0.4.1`. Needs Docker with Compose, Node 24 and curl. POSIX sh.
#
# Nothing here is for production: the database password is a known default and every port is on 127.0.0.1.
set -eu

here=$(cd "$(dirname "$0")/.." && pwd)
cd "$here"
dev_dir="$here/.dev"
env_file="$dev_dir/env"
file="$here/docker-compose.dev.yml"

fail() { echo "dev: $*" >&2; exit 1; }
say() { echo "dev: $*" >&2; }

web_port=${WEB_PORT:-3000}
case $web_port in
  '' | *[!0-9]*) fail "WEB_PORT must be a number" ;;
esac
export WEB_PORT="$web_port"

compose() {
  docker compose --env-file "$env_file" -f "$file" "$@"
}

# Whether something already listens on a local port (needs nc; without it, assume not and let the server say).
busy() {
  command -v nc >/dev/null 2>&1 || return 1
  nc -z 127.0.0.1 "$1" >/dev/null 2>&1 || nc -z ::1 "$1" >/dev/null 2>&1
}

need() {
  command -v "$1" >/dev/null 2>&1 || fail "$1 is not installed: $2"
}

# .dev/env holds the one value that must survive a restart: brain's ENCRYPTION_KEY. It is made once, private.
prepare() {
  need docker "install Docker (https://docs.docker.com/get-docker/), with Compose"
  docker compose version >/dev/null 2>&1 || fail "docker compose is not available: install Docker Compose v2"
  docker info >/dev/null 2>&1 || fail "Docker is not running"
  mkdir -p "$dev_dir"
  if [ ! -f "$env_file" ]; then
    umask 077
    if command -v openssl >/dev/null 2>&1; then
      key=$(openssl rand -base64 32)
    else
      key=$(head -c 32 /dev/urandom | base64 | tr -d '\n')
    fi
    [ "${#key}" -eq 44 ] || fail "could not make an encryption key (is /dev/urandom readable?)"
    printf 'ENCRYPTION_KEY=%s\n' "$key" > "$env_file"
  fi
}

# The brain commit this checkout pins has an image tagged with its full commit hash.
pick_tag() {
  if [ -z "${BRAIN_IMAGE_TAG:-}" ]; then
    pin=$(git ls-tree HEAD brain 2>/dev/null | awk '{print $3}')
    BRAIN_IMAGE_TAG=main
    if [ -n "$pin" ] && docker manifest inspect "ghcr.io/socialreins/brain:$pin" >/dev/null 2>&1; then
      BRAIN_IMAGE_TAG=$pin
    else
      say "no brain image for the pinned commit yet, using the newest (main)"
    fi
  fi
  export BRAIN_IMAGE_TAG
}

start_backend() {
  prepare
  pick_tag
  say "starting Postgres and brain (image tag ${BRAIN_IMAGE_TAG})"
  compose up -d || fail "docker compose could not start"
  need curl "needed to wait for brain"
  i=0
  until curl -fs http://127.0.0.1:8080/health >/dev/null 2>&1; do
    i=$((i + 1))
    if [ "$i" -gt 60 ]; then
      compose logs --tail 40 brain >&2
      fail "brain did not answer on http://localhost:8080/health within 2 minutes (log above)"
    fi
    sleep 2
  done
  say "brain is up on http://localhost:8080"
}

banner() {
  cat >&2 <<DONE

  web    http://localhost:${web_port}   (hot reload)
  brain  http://localhost:8080   (API; /health, /openapi.json)

  1. Open http://localhost:${web_port}, choose Sign up and use dev@example.com: that account is the admin.
  2. No mail is sent. The sign-in link is in brain's log:   sh scripts/dev.sh link
     Open it and press the sign-in button.
  3. Stop and wipe the database:                             sh scripts/dev.sh down

DONE
}

cmd=${1:-up}
case $cmd in
  up | web)
    need node "install Node 24"
    ! busy "$web_port" || fail "port $web_port is in use: stop what uses it, or pick another with WEB_PORT=3100 sh scripts/dev.sh"
    start_backend
    banner
    [ -d node_modules ] || { say "npm ci"; npm ci; }
    BRAIN_URL=http://localhost:8080 exec npm run dev -- --port "$web_port"
    ;;
  backend)
    start_backend
    banner
    say "web is not started: run BRAIN_URL=http://localhost:8080 npm run dev"
    [ "$web_port" = 3000 ] || say "(npm run dev -- --port $web_port, the port brain was told to expect)"
    pg=$(compose port postgres 5432 2>/dev/null | sed 's/.*://' || true)
    say "for brain work, Postgres is on postgres://socialreins:socialreins@localhost:${pg:-?}/socialreins"
    ;;
  link)
    prepare
    # brain writes the message at info level; the link is the last https?://.../auth/magic/<token> in the log.
    line=$(compose logs --no-color brain 2>/dev/null | grep 'auth/magic/' | tail -n 1 || true)
    [ -n "$line" ] || fail "no sign-in link in brain's log yet: ask for one on http://localhost:3000 first"
    echo "$line" | grep -o 'https\{0,1\}://[^[:space:]"\\]*auth/magic/[A-Za-z0-9_-]*' | tail -n 1
    ;;
  logs)
    prepare
    exec docker compose --env-file "$env_file" -f "$file" logs -f brain
    ;;
  status)
    prepare
    compose ps
    ;;
  down | reset)
    prepare
    compose down -v --remove-orphans
    say "stopped, and the dev database is gone"
    if [ "$cmd" = reset ]; then start_backend; fi
    ;;
  -h | --help | help)
    sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'
    ;;
  *)
    fail "unknown command '$cmd' (up, backend, link, logs, status, down, reset, help)"
    ;;
esac
