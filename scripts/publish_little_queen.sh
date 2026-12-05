#!/usr/bin/env bash
# Run from a timer with a dedicated detached worktree.
set -euo pipefail

workspace=$1
source_dir=$2
repo=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
git_remote() {
    git -C "$workspace" -c credential.helper= -c 'credential.helper=!gh auth git-credential' "$@"
}

if [[ ! -e "$workspace/.git" ]]; then
    mkdir -p -- "$(dirname -- "$workspace")"
    git -C "$repo" worktree add --detach "$workspace" origin/main
fi
git_remote fetch --quiet origin main
git -C "$workspace" switch --quiet --detach FETCH_HEAD
python3 "$workspace/scripts/sync_little_queen.py" --source "$source_dir"
git -C "$workspace" add -- site/little-queen/media site/little-queen/videos.json
if git -C "$workspace" diff --cached --quiet; then
    exit 0
fi
git -C "$workspace" -c user.name="Maze Trail" -c user.email="16262262+amazingfly@users.noreply.github.com" \
    commit -m "Sync verified Little Queen videos" -- site/little-queen/media site/little-queen/videos.json
git_remote push origin HEAD:main
