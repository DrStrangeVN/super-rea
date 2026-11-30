# super-rea

Unified reverse-engineering meta-skill router and auto-synced engine hub. One `/super-rea` entry point picks the fastest, lowest-cost, highest-precision engine for your target, auto-escalates when deeper state/runtime analysis is needed, and chains engines on hybrid targets.

## Architecture

```text
super-rea/
├── sources.json                        # Upstream manifest (git repos + npm rea-agents)
├── sources.lock.json                   # Deterministic locked commits & versions
├── skills/super-rea/
│   ├── SKILL.md                        # Thin router (< 8 KB): auto-routing + escalation + hybrid chaining
│   ├── overrides/preferences.md        # User-owned rules (never overwritten by sync)
│   └── engines/                        # Read-only vendored upstream snapshots (auto-synced)
│       ├── leanrea/                    # Lane 1A: CLI fast-path (binaries, ASAR, Go, Rust, APK, SQLite)
│       ├── rea/                        # Lane 1B: Deep stateful MCP/Ghidra/Frida/ADB/Evidence ledger
│       ├── reanimate/                  # Lane 2: Frame-by-frame UI motion, Canvas, WebGL/3D shaders
│       ├── rea-video/                  # Lane 3: Shot-by-shot video forensics & remake plans
│       ├── replica/                    # Lane 4: 11-stage full SaaS/app clean-room clone pipeline
│       └── rea-games/                  # Lane 5: Deterministic game mechanics -> GAME.md -> verified port
├── scripts/
│   ├── sync.mjs                        # Syncs engines/ from upstream & validates repo integrity
│   ├── install.sh                      # Installs shared skill symlink + archives duplicate skills
│   ├── update.sh                       # Pulls repo, upgrades external runtimes, runs doctor
│   └── doctor.sh                       # Verifies links, engines, and local CLI/MCP runtimes
└── .github/workflows/
    ├── validate.yml                    # Validates core router + all 6 engines on push/PR
    └── upstream-sync.yml               # Daily scheduled upstream sync -> PR
```

## Included Engines

| Lane | Engine | Upstream | Role |
|---|---|---|---|
| **1A** | `leanrea` | [aicodeking/leanrea](https://github.com/aicodeking/leanrea) | Default fast-path for binaries, Electron/ASAR, Go/Rust/.NET/WASM, APK, SQLite, web bundles via pure CLI |
| **1B** | `rea` | [morluto/rea](https://github.com/morluto/rea) (`rea-agents` npm) | Escalation lane for stateful Ghidra/Rizin/GDB/Frida, ADB/browser capture, IL2CPP/Dart AOT, Evidence ledgers |
| **2** | `reanimate` | [NiazMorshed2007/reanimate](https://github.com/NiazMorshed2007/reanimate) | Frame-by-frame animation & WebGL/Three.js shader capture + pixel/easing verification |
| **3** | `rea-video` | [JuneYaooo/rea-video](https://github.com/JuneYaooo/rea-video) | Shot-by-shot video forensics (filmed vs AI vs 3D vs code), audio stems, remake plans |
| **4** | `replica` | [Jakeschincariol/replica-skill](https://github.com/Jakeschincariol/replica-skill) | 11-stage product clone & competitor-improvement pipeline |
| **5** | `rea-games` | [erkamyaman/rea-games](https://github.com/erkamyaman/rea-games) | Deterministic game trace recording, `GAME.md` spec, and verified multi-engine porting |

## Installation (macOS / Shared Agents)

```bash
git clone https://github.com/DrStrangeVN/super-rea.git
cd super-rea
./scripts/install.sh
```

What `install.sh` does:
1. Symlinks `skills/super-rea` into `~/.agents/skills/super-rea`, `~/.gemini/config/skills/super-rea`, `~/.claude/skills/super-rea`, and `~/.codex/skills/super-rea` (if present).
2. Archives conflicting top-level REA skills (`leanrea`, `reverse-engineer-anything`, `rea-video`, `reanimate`, `rea-games`, `replica-*`) into `~/.agents/.skills-backup-super-rea-<timestamp>/` so agents route cleanly through `/super-rea` only.
3. Bootstraps `reanimate`'s Bun dependencies (`Playwright`, `ffmpeg-static`, `pixelmatch`) if `bun` is installed.
4. Installs helper CLI wrappers in `~/.local/bin/`: `super-rea-doctor`, `super-rea-update`, `super-rea-sync`.

## Daily Usage & Maintenance

Invoke `/super-rea <target and goal>` in any agent. You do not need to remember which sub-tool to call.

```bash
super-rea-doctor            # Check shared links, locked engines, and local runtimes
super-rea-update            # Pull latest super-rea + upgrade rea-agents / rea-video runtimes
super-rea-update --sync     # Also re-sync vendored engines locally from upstream
super-rea-sync --validate   # Offline integrity check
```

## Upstream Sync Design

- **Git engines** (`leanrea`, `reanimate`, `rea-video`, `replica`, `rea-games`) sync directly from upstream `main` into `skills/super-rea/engines/<name>/`.
- **`rea`** syncs from the latest published `rea-agents` npm tarball rather than `morluto/rea` `main`, guaranteeing the vendored `SKILL.md` matches the actual MCP server tools installed via npm.
- Customizations belong exclusively in `skills/super-rea/SKILL.md` and `skills/super-rea/overrides/preferences.md`, so upstream syncs never cause merge conflicts.
