#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

DO_SYNC=0
SKIP_RUNTIMES=0

for arg in "$@"; do
  case "$arg" in
    --sync) DO_SYNC=1 ;;
    --skip-runtimes) SKIP_RUNTIMES=1 ;;
    -h|--help)
      echo "Usage: super-rea-update [--sync] [--skip-runtimes]"
      exit 0
      ;;
    *)
      echo "Unknown flag: $arg" >&2
      exit 1
      ;;
  esac
done

if [ -d "$REPO_DIR/.git" ]; then
  if [ -z "$(git -C "$REPO_DIR" status --porcelain)" ]; then
    if git -C "$REPO_DIR" remote get-url origin >/dev/null 2>&1; then
      echo "Pulling latest super-rea..."
      git -C "$REPO_DIR" pull --ff-only
    fi
  else
    echo "WARN: $REPO_DIR has local changes; skipping git pull"
  fi
fi

if [ "$DO_SYNC" -eq 1 ]; then
  echo "Syncing upstream engines..."
  node "$REPO_DIR/scripts/sync.mjs"
fi

if [ "$SKIP_RUNTIMES" -eq 0 ]; then
  if command -v npm >/dev/null 2>&1; then
    INSTALLED_REA="$(node -e 'try{const fs=require("fs");const cp=require("child_process");const r=cp.execSync("npm root -g",{encoding:"utf8"}).trim();console.log(JSON.parse(fs.readFileSync(r+"/rea-agents/package.json","utf8")).version)}catch{}')"
    LATEST_REA="$(npm view rea-agents@latest version 2>/dev/null || true)"
    if [ -n "$LATEST_REA" ] && [ "$INSTALLED_REA" != "$LATEST_REA" ]; then
      echo "Upgrading rea-agents ($INSTALLED_REA -> $LATEST_REA)..."
      npm i -g rea-agents@latest
    else
      echo "rea-agents up to date (${INSTALLED_REA:-not-installed})"
    fi
  fi

  if command -v uv >/dev/null 2>&1 && command -v rea-video >/dev/null 2>&1; then
    echo "Checking rea-video upgrade via uv..."
    uv tool upgrade rea-video || true
  fi

  REANIMATE_SETUP="$REPO_DIR/skills/super-rea/engines/reanimate/scripts/setup.sh"
  if [ -f "$REANIMATE_SETUP" ] && command -v bun >/dev/null 2>&1; then
    bash "$REANIMATE_SETUP"
  fi
fi

bash "$REPO_DIR/scripts/doctor.sh"
