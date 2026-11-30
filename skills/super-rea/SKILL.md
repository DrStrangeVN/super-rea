---
name: super-rea
description: Unified reverse-engineering router and orchestrator. Automatically picks the fastest, lowest-cost, highest-precision lane for any target: shipped software, binaries, Electron/JS/ASAR, APKs, WASM, SQLite, firmware, UI animations/WebGL/3D shaders, videos, SaaS/app clones, or games. Handles auto-escalation (CLI fast-path to stateful MCP/Ghidra/Frida) and multi-lane hybrid rebuilds.
---

# super-rea

One entry point for all reverse-engineering and faithful reconstruction tasks. Never guess, never load every engine at once, and never edit files inside `engines/` (they are auto-synced from upstream).

`<super-rea-dir>` is the directory containing this `SKILL.md`. Resolve engine paths relative to it.

## Rule 0 — Progressive Disclosure & Overrides

1. Read `overrides/preferences.md` (if present) first.
2. Match the request to a lane in the table below.
3. Read **only** the selected engine's entry file before running commands or tools. Only read a second engine if escalating or executing a hybrid chain.

## Auto-Routing Table

| Lane | Target / Intent | Entry File to Read | Runtime / Notes |
|---|---|---|---|
| **1A: Fast Software** *(default for software/code/binaries)* | Mach-O, ELF, PE, Go, Rust, .NET, Electron/ASAR, minified JS/web bundles, Hermes, APK quick recon, Flutter hash, WASM, SQLite, plist, pcap/HAR, firmware, runtime CLI | `engines/leanrea/SKILL.md` | Pure CLI (`otool`, `nm`, `rg -uu`, `go version -m`, `asar`, `jadx`, `apktool`, `sqlite3`). Aim for 2–4 batched tool calls. |
| **1B: Deep Software / Stateful** *(auto-escalate from 1A only when needed)* | Stateful Ghidra/Rizin/GDB/Frida/JEB/Cutter sessions, symbol renaming/xrefs, automated Browser/Electron/Native UI/ADB capture, WebMCP, IL2CPP/Dart AOT/HarmonyOS/GPU/ML artifacts, AgentEnv bundles, multi-version diffing, formal `Evidence` ledger | `engines/rea/SKILL.md` | Uses `rea` MCP tools (`rea-agents` npm) or `rea` CLI. |
| **2: UI Motion & WebGL** | Clone or match any UI animation, hero, scroll/hover/click transition, Canvas, WebGL, WebGPU, Three.js scene/shader, GIF, Lottie/Rive, or screen recording frame-by-frame | `engines/reanimate/SKILL.md` | `<skill>` in that guide = `<super-rea-dir>/engines/reanimate`. Run `bun <super-rea-dir>/engines/reanimate/scripts/<name>.ts`. |
| **3: Video Forensics & Remake** | Dissect a complete video (MP4/MOV/ad/MV/reel): shot-by-shot origin (filmed vs AI vs 3D vs 2D vs code), audio/BGM/SFX stems, subtitles/overlays, lighting, and remake plan (`VIDEO.md`) | `engines/rea-video/SKILL.md` | Run `rea-video` CLI; read layered `out/<name>/VIDEO.md` first, never raw `breakdown.json`. |
| **4: Full App / SaaS Clone** | Clone & improve an entire app or product (recon, architecture, design system, frontend, backend, testing, parity diff, competitor review mining, branding, launch, deploy) | `engines/replica/INDEX.md` | Read `INDEX.md`, then load **only** the specific `engines/replica/replica-<stage>/SKILL.md` needed for the active phase. |
| **5: Game Reverse Engineering** | Reverse-engineer a game's deterministic rules, physics, RNG tape, and quirks into `GAME.md` and port to Web/Godot/Bevy/Unity with frame-by-frame trace verification | `engines/rea-games/skills/rea-games/SKILL.md` | CLI entry: `node <super-rea-dir>/engines/rea-games/bin/rea-games.mjs`. Read `engines/rea-games/docs/game-md.md` when writing `GAME.md`. |

## Auto-Escalation Rules (1A → 1B)

Always start software/binary targets on **Lane 1A (`leanrea`)** to avoid unnecessary MCP schema/turn overhead. Escalate to **Lane 1B (`rea`)** only when:
- One-shot disassembly (`otool`/`objdump`/`analyzeHeadless`) is insufficient and you need persistent decompiler state (rename symbols, trace callers/callees, annotate, inspect xrefs, attach Frida/GDB/Rizin interactively).
- You need live automated UI/scenario capture (ADB device, Electron/Browser network+DOM scenario, WebMCP discovery) or specialized analyzers (`inspect_il2cpp_metadata`, `inspect_dart_aot`, `project_harmony_application_graph`, `inspect_model_artifact`).
- The task explicitly requires REA's formal `Evidence` bundle, obligation ledger, or static-vs-runtime correlation across versions.

## Hybrid Chaining (Multi-Lane Tasks)

When a target spans domains, run lanes sequentially and pass structured findings forward:
- **App / Website with custom motion or 3D shaders:** Lane 1A (or 1B) to extract bundle, endpoints, IPC, or assets → Lane 2 (`reanimate`) to capture motion/shaders on virtual clock and verify pixel/easing parity.
- **Video containing coded UI / motion graphics to rebuild:** Lane 3 (`rea-video`) for shot breakdown and timestamps → Lane 2 (`reanimate`) to inspect and clone the motion frames into code.
- **Product clone of a complex shipped app:** Lane 1A/1B to map internals and APIs → Lane 4 (`replica`) stages (`architect` → `design` → `build` → `test` → `diff`).
- **Game with native/wasm binary engine:** Lane 1A (`leanrea`) to unpack/inspect WASM or native libs → Lane 5 (`rea-games`) to record deterministic traces and verify the port.

## Unified Evidence & Workspace Contract

- **Work on copies:** Put extracted software artifacts in `$TMPDIR/re/<name>`, animation traces in `.reanimate/<name>/`, video outputs in `out/<name>/`. Clean up temporary scratch if outside project deliverables.
- **Evidence discipline:** Separate every claim into **Observed** (cite exact `file:line`, offset, symbol, frame, or trace path), **Inferred**, and **Unknown**. Never fabricate unverified behavior or relax verification thresholds to force green.
- **Local maintenance commands** (if installed on PATH): `super-rea-doctor` (health check), `super-rea-update` (pull repo + upgrade runtimes), `super-rea-sync` (re-sync `engines/` from `sources.json`).
