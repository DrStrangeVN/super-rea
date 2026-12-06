#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
SKILL_SRC="$REPO_DIR/skills/super-rea"

if command -v python3 >/dev/null 2>&1; then
  REAL_HOME="$(python3 -c 'import pwd,os; print(pwd.getpwuid(os.getuid()).pw_dir)')"
else
  REAL_HOME="$HOME"
fi

STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_DIR="$REAL_HOME/.agents/.skills-backup-super-rea-$STAMP"
BACKUP_CREATED=0

ensure_backup_dir() {
  if [ "$BACKUP_CREATED" -eq 0 ]; then
    mkdir -p "$BACKUP_DIR"
    BACKUP_CREATED=1
  fi
}

archive_or_unlink_old() {
  local dir="$1"
  local tag="$2"
  [ -d "$dir" ] || return 0

  local names=(
    "leanrea"
    "reverse-engineer-anything"
    "rea-video"
    "reanimate"
    "rea-games"
  )

  for name in "${names[@]}"; do
    local p="$dir/$name"
    if [ -L "$p" ]; then
      echo "Removing stale symlink: $p -> $(readlink "$p")"
      rm -f "$p"
    elif [ -e "$p" ]; then
      ensure_backup_dir
      echo "Archiving existing skill: $p -> $BACKUP_DIR/${tag}__${name}"
      mv "$p" "$BACKUP_DIR/${tag}__${name}"
    fi
  done

  shopt -s nullglob
  for p in "$dir"/replica-*; do
    local base
    base="$(basename "$p")"
    if [ -L "$p" ]; then
      echo "Removing stale symlink: $p"
      rm -f "$p"
    elif [ -e "$p" ]; then
      ensure_backup_dir
      echo "Archiving existing skill: $p -> $BACKUP_DIR/${tag}__${base}"
      mv "$p" "$BACKUP_DIR/${tag}__${base}"
    fi
  done
  shopt -u nullglob
}

link_skill() {
  local target_dir="$1"
  local source_path="$2"
  mkdir -p "$target_dir"
  local link_path="$target_dir/super-rea"
  if [ -e "$link_path" ] && [ ! -L "$link_path" ]; then
    ensure_backup_dir
    mv "$link_path" "$BACKUP_DIR/existing__super-rea"
  fi
  ln -sfn "$source_path" "$link_path"
  echo "Linked $link_path -> $source_path"
}

echo "REAL_HOME=$REAL_HOME"
echo "REPO_DIR=$REPO_DIR"

if [ ! -f "$SKILL_SRC/SKILL.md" ]; then
  echo "Missing $SKILL_SRC/SKILL.md" >&2
  exit 1
fi

# Archive old standalone REA skills so agents only route through super-rea
archive_or_unlink_old "$REAL_HOME/.agents/skills" "agents"
archive_or_unlink_old "$REAL_HOME/.gemini/config/skills" "gemini"
archive_or_unlink_old "$REAL_HOME/.claude/skills" "claude"
archive_or_unlink_old "$REAL_HOME/.codex/skills" "codex"
if [ "$HOME" != "$REAL_HOME" ] && [ -d "$HOME/.agents/skills" ]; then
  if [ "$(cd "$HOME/.agents/skills" && pwd -P)" != "$(cd "$REAL_HOME/.agents/skills" && pwd -P)" ]; then
    archive_or_unlink_old "$HOME/.agents/skills" "profile_agents"
  fi
fi

# Link single shared super-rea skill
UNIVERSAL_LINK="$REAL_HOME/.agents/skills/super-rea"
link_skill "$REAL_HOME/.agents/skills" "$SKILL_SRC"
link_skill "$REAL_HOME/.gemini/config/skills" "$UNIVERSAL_LINK"
link_skill "$REAL_HOME/.claude/skills" "$UNIVERSAL_LINK"
if [ -d "$REAL_HOME/.codex" ]; then
  link_skill "$REAL_HOME/.codex/skills" "$UNIVERSAL_LINK"
fi
if [ "$HOME" != "$REAL_HOME" ] && [ -d "$HOME/.agents/skills" ]; then
  if [ "$(cd "$HOME/.agents/skills" && pwd -P)" != "$(cd "$REAL_HOME/.agents/skills" && pwd -P)" ]; then
    link_skill "$HOME/.agents/skills" "$UNIVERSAL_LINK"
  fi
fi

# Restore cached reanimate node_modules if lockfile matches, otherwise run setup.sh
REANIMATE_SCRIPTS="$SKILL_SRC/engines/reanimate/scripts"
if [ -d "$REANIMATE_SCRIPTS" ] && [ ! -d "$REANIMATE_SCRIPTS/node_modules" ]; then
  CACHED_NM="$BACKUP_DIR/agents__reanimate/scripts/node_modules"
  CACHED_LOCK="$BACKUP_DIR/agents__reanimate/scripts/bun.lock"
  if [ -d "$CACHED_NM" ] && [ -f "$CACHED_LOCK" ] && cmp -s "$CACHED_LOCK" "$REANIMATE_SCRIPTS/bun.lock"; then
    echo "Copying cached reanimate node_modules (bun.lock unchanged)..."
    cp -R "$CACHED_NM" "$REANIMATE_SCRIPTS/node_modules"
  fi
  if command -v bun >/dev/null 2>&1; then
    echo "Verifying reanimate Bun dependencies..."
    bash "$REANIMATE_SCRIPTS/setup.sh"
  else
    echo "WARN: bun not found; skipping reanimate setup.sh"
  fi
fi

# Install helper CLI wrappers into REAL_HOME/.local/bin
BIN_DIR="$REAL_HOME/.local/bin"
mkdir -p "$BIN_DIR"
rm -f "$BIN_DIR/super-rea-doctor" "$BIN_DIR/super-rea-update" "$BIN_DIR/super-rea-sync" "$BIN_DIR/super-rea-recommend"

cat > "$BIN_DIR/super-rea-doctor" <<EOF
#!/usr/bin/env bash
exec bash "$REPO_DIR/scripts/doctor.sh" "\$@"
EOF

cat > "$BIN_DIR/super-rea-update" <<EOF
#!/usr/bin/env bash
exec bash "$REPO_DIR/scripts/update.sh" "\$@"
EOF

cat > "$BIN_DIR/super-rea-sync" <<EOF
#!/usr/bin/env bash
exec node "$REPO_DIR/scripts/sync.mjs" "\$@"
EOF

cat > "$BIN_DIR/super-rea-recommend" <<EOF
#!/usr/bin/env bash
exec node "$REPO_DIR/scripts/recommend.mjs" "\$@"
EOF

chmod +x "$BIN_DIR/super-rea-doctor" "$BIN_DIR/super-rea-update" "$BIN_DIR/super-rea-sync" "$BIN_DIR/super-rea-recommend"

if [ "$HOME" != "$REAL_HOME" ] && [ -d "$HOME/.local/bin" ]; then
  if [ "$(cd "$HOME/.local/bin" && pwd -P)" != "$(cd "$BIN_DIR" && pwd -P)" ]; then
    ln -sfn "$BIN_DIR/super-rea-doctor" "$HOME/.local/bin/super-rea-doctor"
    ln -sfn "$BIN_DIR/super-rea-update" "$HOME/.local/bin/super-rea-update"
    ln -sfn "$BIN_DIR/super-rea-sync" "$HOME/.local/bin/super-rea-sync"
    ln -sfn "$BIN_DIR/super-rea-recommend" "$HOME/.local/bin/super-rea-recommend"
  fi
fi

echo ""
if [ "$BACKUP_CREATED" -eq 1 ]; then
  echo "Old duplicate skills archived in: $BACKUP_DIR"
fi
bash "$REPO_DIR/scripts/doctor.sh"
