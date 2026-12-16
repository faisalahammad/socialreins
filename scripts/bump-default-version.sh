#!/bin/sh
# Moves the default image tag of the compose install to a release: SOCIALREINS_VERSION:-vX.Y.Z in
# docker-compose.yml (brain and web), the SOCIALREINS_VERSION line in .env.example and the release the
# Operate guide says it describes (lib/release.ts, when the file is there).
#
#   sh scripts/bump-default-version.sh 0.4.2
#
# scripts/release.sh runs it on a branch after it tags a release. Safe to run twice.
set -eu

version=${1:-}
case $version in
  v[0-9]*.[0-9]*.[0-9]*) ;;
  [0-9]*.[0-9]*.[0-9]*) version=v$version ;;
  *) echo "usage: sh scripts/bump-default-version.sh X.Y.Z" >&2; exit 1 ;;
esac
case $version in
  *[!v0-9.]* | *..* | *.) echo "bump: '$version' is not a release number (X.Y.Z)" >&2; exit 1 ;;
esac
# Exactly three numbers.
rest=${version#v}
[ "$(printf '%s' "$rest" | awk -F. '{print NF}')" = 3 ] || { echo "bump: '$version' is not a release number (X.Y.Z)" >&2; exit 1; }

here=$(cd "$(dirname "$0")/.." && pwd)
compose="$here/docker-compose.yml"
example="$here/.env.example"
# shellcheck disable=SC2015 # the || branch only exits, so A && B || C is safe here
[ -f "$compose" ] && [ -f "$example" ] || { echo "bump: docker-compose.yml or .env.example not found" >&2; exit 1; }

# sed -i differs between GNU and BSD, so write beside the file and move it into place.
edit() {
  file=$1
  expr=$2
  tmp=$(mktemp "$file.XXXXXX")
  sed -e "$expr" "$file" > "$tmp"
  cat "$tmp" > "$file"
  rm -f "$tmp"
}
edit "$compose" "s/SOCIALREINS_VERSION:-[^}]*}/SOCIALREINS_VERSION:-$version}/g"
edit "$example" "s/^# SOCIALREINS_VERSION=.*/# SOCIALREINS_VERSION=$version/"
release_ts="$here/lib/release.ts"
[ ! -f "$release_ts" ] || edit "$release_ts" "s/^export const RELEASE = \"[^\"]*\";/export const RELEASE = \"$version\";/"

grep -q "SOCIALREINS_VERSION:-$version}" "$compose" || { echo "bump: no default tag found in docker-compose.yml" >&2; exit 1; }
grep -q "^# SOCIALREINS_VERSION=$version\$" "$example" || { echo "bump: no SOCIALREINS_VERSION line found in .env.example" >&2; exit 1; }
[ ! -f "$release_ts" ] || grep -q "^export const RELEASE = \"$version\";\$" "$release_ts" || { echo "bump: no RELEASE line found in lib/release.ts" >&2; exit 1; }
echo "default image tag is now $version"
