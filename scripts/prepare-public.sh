#!/bin/sh
# Makes a separate copy of this repository that is safe to publish.
# Usage, from the project root: sh scripts/prepare-public.sh <new folder>
# It drops the supplied artworks and the review captures from all commits. The app's own pictures are published from the version
# that explains them in assets/ABOUT.md, and dropped from the commits before it. It uses a private email address,
# removes co-author lines and shortens local paths. The same commits always give the same result, so later updates push normally.
# Never push this repository itself: its history contains the artwork.
set -e
[ -n "$1" ] && [ ! -e "$1" ] || { echo "Give the path of a folder that does not exist yet."; exit 1; }
git clone --quiet --no-local --single-branch . "$1"
cd "$1"
git remote remove origin
export FILTER_BRANCH_SQUELCH_WARNING=1
git filter-branch --prune-empty --env-filter '
  export GIT_AUTHOR_NAME=mallaz-adam GIT_COMMITTER_NAME=mallaz-adam
  export GIT_AUTHOR_EMAIL=219468393+mallaz-adam@users.noreply.github.com
  export GIT_COMMITTER_EMAIL=$GIT_AUTHOR_EMAIL
' --msg-filter 'sed "/^Co-Authored-By:/d" | git stripspace' --tree-filter '
  H="Polaris - Start Here"
  A=src/renderer/writing/canvas/assets
  [ -f $A/ABOUT.md ] || rm -rf $A
  rm -rf "$H/Living Canvas/artworks" "$H/Review Files/"*"Autumn Reverie"*
  rm -rf "$H/Autumn Reverie Review" "$H/Valley of Water Review" "$H/Silent Winter Review" "$H/Eternal Night Review" "$H/The Forgotten City Review" "$H/Typewriter Flow Review"
  for f in PROGRESS.md "$H/Full Progress.md"; do
    [ ! -f "$f" ] || sed -i -E "s#C:/Users/[^/]+/\.codex/visualizations/[0-9/]+/[0-9a-f-]+/#local-recordings/#g" "$f"
  done
' -- HEAD
git for-each-ref --format='%(refname)' refs/original | while read -r ref; do git update-ref -d "$ref"; done
git branch -M main
