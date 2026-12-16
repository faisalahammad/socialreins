#!/usr/bin/env bash
# One release for both repos: brain (the API) and web (this repo) get the same tag, and the `brain`
# submodule of this repo is pinned to the exact brain commit the brain tag points at.
#
#   scripts/release.sh 0.4.2 notes-brain.md notes-web.md          # checks only
#   scripts/release.sh 0.4.2 notes-brain.md notes-web.md --publish # tags brain, then web
#
# Run it on a clean, up-to-date `main` of this repo, after the submodule bump has been merged
# (`git submodule update --remote brain`, commit, pull request). Brain is tagged first because
# image.yml refuses a web tag whose pinned brain commit is not the commit of the brain tag.
#
# After it tags, it moves the compose install's default image tag (SOCIALREINS_VERSION in
# docker-compose.yml and .env.example, and the release named in lib/release.ts) to the new release, on a branch with a pull request
# (scripts/bump-default-version.sh). Merge that pull request once the image workflows have published
# both images, or `docker compose up` on main would ask for tags that do not exist yet.
set -euo pipefail

version="${1:?usage: scripts/release.sh X.Y.Z brain-notes.md web-notes.md [--publish]}"
brain_notes="${2:?brain release notes file}"
web_notes="${3:?web release notes file}"
publish="${4:-}"
tag="v${version#v}"
brain_repo="socialreins/brain"
web_repo="socialreins/socialreins"

fail() { echo "release: $*" >&2; exit 1; }

[ -z "$(git status --porcelain)" ] || fail "working tree is not clean"
git fetch -q origin main
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || fail "not on an up-to-date main"
# shellcheck disable=SC2015 # fail exits, so A && B || C is safe here
[ -f "$brain_notes" ] && [ -f "$web_notes" ] || fail "notes files not found"
! grep -q $'\xe2\x80\x94' "$brain_notes" "$web_notes" || fail "notes contain an em dash"
gh release view "$tag" --repo "$brain_repo" >/dev/null 2>&1 && fail "$tag already exists on brain"
gh release view "$tag" --repo "$web_repo" >/dev/null 2>&1 && fail "$tag already exists on web"

pinned="$(git ls-tree HEAD brain | awk '{print $3}')"
brain_main="$(gh api "repos/$brain_repo/commits/main" -q .sha)"
[ "$pinned" = "$brain_main" ] || fail "the pinned brain commit ${pinned:0:7} is not brain main ${brain_main:0:7}: bump the submodule first"

state="$(gh api "repos/$brain_repo/commits/$pinned/check-runs" -q '[.check_runs[] | select(.status != "completed" or .conclusion != "success")] | length')"
[ "$state" = "0" ] || fail "brain ${pinned:0:7} has $state checks that are not green"

live="$(curl -fsS https://brain.socialreins.com/version | sed -E 's/.*"commit":"([0-9a-f]+)".*/\1/')"
[ "$live" = "$pinned" ] || echo "release: warning, production brain is ${live:0:7}, not ${pinned:0:7}" >&2

bump_branch="release-default-$tag"
echo "release $tag: brain ${pinned:0:7} (pinned here), web $(git rev-parse --short HEAD)"
[ "$publish" = "--publish" ] || {
  echo "checks pass; add --publish to tag both"
  echo "it would then bump the compose default image tag to $tag on branch $bump_branch and open a pull request"
  exit 0
}

gh release create "$tag" --repo "$brain_repo" --target "$pinned" --title "$tag" --notes-file "$brain_notes"
gh release create "$tag" --repo "$web_repo" --target "$(git rev-parse HEAD)" --title "$tag" --notes-file "$web_notes"
echo "tagged $tag on both. Wait for the image workflows, then bump the Railway template to $tag."

git switch -c "$bump_branch"
sh scripts/bump-default-version.sh "$tag"
git add -- docker-compose.yml .env.example
[ ! -f lib/release.ts ] || git add -- lib/release.ts
git commit -q -m "Compose installs default to $tag"
git push -u origin "$bump_branch"
gh pr create --repo "$web_repo" --base main --head "$bump_branch" --title "Compose installs default to $tag" \
  --body "The default image tag of docker-compose.yml and .env.example, moved to $tag by scripts/release.sh. Merge it after the image workflows have published ghcr.io/socialreins/brain:$tag and ghcr.io/socialreins/web:$tag."
echo "opened the pull request that moves the compose default to $tag: merge it once both images exist."
