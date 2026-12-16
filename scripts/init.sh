#!/bin/sh
# Writes .env from .env.example for a docker compose install: a generated database password and
# encryption key, and the three values only you can choose (your email and the two public addresses).
#
#   sh scripts/init.sh
#
# Or give the answers up front, for a script: OWNER_EMAIL=you@example.com WEB_URL=https://app.example.com \
#   BRAIN_URL=https://api.example.com sh scripts/init.sh
#
# It never overwrites an existing .env and never prints a secret. POSIX sh; needs openssl, or head,
# od and base64 (every Linux and macOS has them).
set -eu
umask 077

here=$(cd "$(dirname "$0")/.." && pwd)
example="$here/.env.example"
target="$here/.env"

fail() { echo "init: $*" >&2; exit 1; }

[ -f "$example" ] || fail "$example not found: run this from a checkout of the repo"
[ ! -e "$target" ] || fail ".env already exists, so nothing was changed. Move it aside to start again."

# 24 random bytes as 48 hex characters: safe to put in DATABASE_URL.
random_hex() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex 24
  else
    head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n'
  fi
}

# 32 random bytes as standard base64 (44 characters, one "=" of padding): what brain decodes.
random_key() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -base64 32
  else
    head -c 32 /dev/urandom | base64 | tr -d '\n'
  fi
}

OWNER_EMAIL=${OWNER_EMAIL:-}
WEB_URL=${WEB_URL:-}
BRAIN_URL=${BRAIN_URL:-}

if [ -z "$OWNER_EMAIL" ]; then
  printf 'Your email, the admin of this server: ' >&2
  read -r OWNER_EMAIL || OWNER_EMAIL=
fi
if [ -z "$WEB_URL" ]; then
  printf 'Address people open the app at [http://localhost:3000]: ' >&2
  read -r WEB_URL || WEB_URL=
  WEB_URL=${WEB_URL:-http://localhost:3000}
fi
if [ -z "$BRAIN_URL" ]; then
  printf 'Address of the API, brain [http://localhost:8080] (the same as the app with docker-compose.single-address.yml): ' >&2
  read -r BRAIN_URL || BRAIN_URL=
  BRAIN_URL=${BRAIN_URL:-http://localhost:8080}
fi

# Only characters that are safe in a .env file read by compose (no spaces, quotes, $ or #).
case $OWNER_EMAIL in
  *[!A-Za-z0-9._%+@-]* | *@*@*) valid=no ;;
  ?*@?*.?*) valid=yes ;;
  *) valid=no ;;
esac
[ "$valid" = yes ] || fail "OWNER_EMAIL needs an email address, such as you@example.com"

clean_url() {
  name=$1
  value=$2
  case $value in
    *[!A-Za-z0-9._~:/?\&=%+@,-]*) fail "$name has a character a .env file cannot hold: use a plain address such as https://app.example.com" ;;
    http://?* | https://?*) ;;
    *) fail "$name must start with http:// or https://" ;;
  esac
  while [ "${value%/}" != "$value" ]; do value=${value%/}; done
  printf '%s' "$value"
}
WEB_URL=$(clean_url WEB_URL "$WEB_URL")
BRAIN_URL=$(clean_url BRAIN_URL "$BRAIN_URL")

POSTGRES_PASSWORD=$(random_hex)
ENCRYPTION_KEY=$(random_key)
[ "${#POSTGRES_PASSWORD}" -eq 48 ] || fail "could not make a random password (is /dev/urandom readable?)"
[ "${#ENCRYPTION_KEY}" -eq 44 ] || fail "could not make a random encryption key (is /dev/urandom readable?)"

tmp=$(mktemp "$here/.env.XXXXXX")
trap 'rm -f "$tmp"' EXIT HUP INT TERM
# The values go to awk in its environment, not its arguments, so no process list shows them.
POSTGRES_PASSWORD=$POSTGRES_PASSWORD ENCRYPTION_KEY=$ENCRYPTION_KEY OWNER_EMAIL=$OWNER_EMAIL WEB_URL=$WEB_URL BRAIN_URL=$BRAIN_URL \
  awk '
    BEGIN { n = split("POSTGRES_PASSWORD ENCRYPTION_KEY OWNER_EMAIL WEB_URL BRAIN_URL", names, " "); for (i = 1; i <= n; i++) want[names[i]] = 1 }
    {
      eq = index($0, "=")
      key = eq > 1 ? substr($0, 1, eq - 1) : ""
      if (key in want) { print key "=" ENVIRON[key]; seen[key] = 1 } else print
    }
    END { for (key in want) if (!(key in seen)) { print "init: " key " is missing from .env.example" > "/dev/stderr"; exit 1 } }
  ' "$example" > "$tmp" || fail "could not write .env"
chmod 600 "$tmp"
[ ! -e "$target" ] || fail ".env appeared while this ran, so nothing was changed"
mv "$tmp" "$target"
trap - EXIT HUP INT TERM

cat <<DONE
Wrote $target (readable by you only) with a generated database password and encryption key.

Next:
  1. Back up .env somewhere safe, and keep a copy of ENCRYPTION_KEY in a password manager. It encrypts
     your connected accounts' tokens and must never change: lose it and you reconnect every account.
  2. docker compose up -d      (add -f docker-compose.single-address.yml for one public address)
  3. Open $WEB_URL and sign up with $OWNER_EMAIL.
     Sign-in links go to brain's log until you set up email: docker compose logs brain | grep -o 'http[^ "\]*auth/magic/[A-Za-z0-9_-]*' | tail -n 1
DONE
