#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

if command -v python3 >/dev/null 2>&1; then
  REAL_HOME="$(python3 -c 'import pwd,os; print(pwd.getpwuid(os.getuid()).pw_dir)')"
else
  REAL_HOME="$HOME"
fi

ERRORS=0

check_link() {
  local label="$1"
  local p="$2"
  if [ -L "$p" ] && [ -f "$p/SKILL.md" ]; then
    echo "[OK]      $label: $p -> $(readlink "$p")"
  else
    echo "[MISSING] $label: $p"
    ERRORS=$((ERRORS + 1))
  fi
}

echo "=== super-rea Skill Links ==="
check_link "Universal (.agents)" "$REAL_HOME/.agents/skills/super-rea"
check_link "Antigravity/Gemini" "$REAL_HOME/.gemini/config/skills/super-rea"
check_link "Claude Code" "$REAL_HOME/.claude/skills/super-rea"
if [ -d "$REAL_HOME/.codex" ]; then
  check_link "Codex" "$REAL_HOME/.codex/skills/super-rea"
fi
if [ "$HOME" != "$REAL_HOME" ]; then
  check_link "Active profile" "$HOME/.gemini/config/skills/super-rea"
fi

DUPES=0
for dir in "$REAL_HOME/.agents/skills" "$REAL_HOME/.gemini/config/skills" "$REAL_HOME/.claude/skills" "$REAL_HOME/.codex/skills"; do
  [ -d "$dir" ] || continue
  for old in leanrea reverse-engineer-anything rea-video reanimate rea-games; do
    if [ -e "$dir/$old" ] || [ -L "$dir/$old" ]; then
      echo "[WARN]    Duplicate top-level skill still present: $dir/$old"
      DUPES=$((DUPES + 1))
    fi
  done
done
if [ "$DUPES" -eq 0 ]; then
  echo "[OK]      No conflicting top-level REA skills found"
fi

echo ""
echo "=== Vendored Engines (sources.lock.json) ==="
if [ -f "$REPO_DIR/sources.lock.json" ]; then
  node -e '
    const fs = require("fs");
    const path = require("path");
    const root = process.argv[1];
    const lock = JSON.parse(fs.readFileSync(path.join(root, "sources.lock.json"), "utf8"));
    for (const [name, info] of Object.entries(lock.engines || {})) {
      const entry = path.join(root, "skills/super-rea/engines", name, info.entrySkill);
      const ok = fs.existsSync(entry);
      const rev = info.sha ? info.sha.slice(0, 10) : (info.version || "?");
      console.log(`${ok ? "[OK]     " : "[MISSING]"} ${name.padEnd(11)} rev=${rev} files=${info.fileCount}`);
      if (!ok) process.exitCode = 1;
    }
  ' "$REPO_DIR" || ERRORS=$((ERRORS + 1))
else
  echo "[MISSING] sources.lock.json"
  ERRORS=$((ERRORS + 1))
fi

echo ""
echo "=== Runtimes & CLI Tools ==="
check_cmd() {
  local level="$1"
  local cmd="$2"
  local note="$3"
  if command -v "$cmd" >/dev/null 2>&1; then
    echo "[OK]      $cmd ($(command -v "$cmd"))"
  else
    echo "[$level] $cmd missing ($note)"
  fi
}

check_cmd "WARN   " rg "ripgrep for leanrea"
check_cmd "WARN   " otool "macOS Xcode CLT"
check_cmd "WARN   " go "Go buildinfo"
check_cmd "WARN   " sqlite3 "SQLite inspection"
check_cmd "WARN   " bun "reanimate scripts"
check_cmd "WARN   " node "rea-games & sync"
check_cmd "WARN   " python3 "replica & rea-video"
check_cmd "WARN   " rea "rea MCP server"
check_cmd "WARN   " rea-video "video forensics CLI"
check_cmd "INFO   " analyzeHeadless "Ghidra headless (optional)"
check_cmd "INFO   " jadx "Android APK decompiler (optional)"
check_cmd "INFO   " apktool "Android APK resources (optional)"
check_cmd "INFO   " r2 "radare2 (optional)"
check_cmd "INFO   " tshark "pcap inspection (optional)"
check_cmd "INFO   " binwalk "firmware extraction (optional)"

if [ -d "$REPO_DIR/skills/super-rea/engines/reanimate/scripts/node_modules/playwright" ]; then
  echo "[OK]      reanimate Playwright/ffmpeg deps installed"
else
  echo "[WARN]    reanimate node_modules missing (run engines/reanimate/scripts/setup.sh)"
fi

if [ "$ERRORS" -gt 0 ]; then
  echo ""
  echo "Doctor finished with $ERRORS error(s)."
  exit 1
fi
node "$REPO_DIR/scripts/recommend.mjs" --self-test || ERRORS=$((ERRORS + 1))
if [ "$ERRORS" -gt 0 ]; then exit 1; fi
echo ""
echo "Doctor finished cleanly."
