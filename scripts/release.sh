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

echo "release $tag: brain ${pinned:0:7} (pinned here), web $(git rev-parse --short HEAD)"
[ "$publish" = "--publish" ] || { echo "checks pass; add --publish to tag both"; exit 0; }

gh release create "$tag" --repo "$brain_repo" --target "$pinned" --title "$tag" --notes-file "$brain_notes"
gh release create "$tag" --repo "$web_repo" --target "$(git rev-parse HEAD)" --title "$tag" --notes-file "$web_notes"
echo "tagged $tag on both. Wait for the image workflows, then bump the Railway template to $tag."
