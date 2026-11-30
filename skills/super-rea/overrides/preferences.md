# User Overrides (`super-rea`)

This file is user-owned and never overwritten by `scripts/sync.mjs`.

- **Language:** Mirror the language of the user's request in reports and summaries (keep CLI commands, symbols, and file paths verbatim).
- **Default cost discipline:** Prefer Lane 1A (`leanrea`) before escalating to Lane 1B (`rea` MCP) unless stateful analysis, ADB/browser scenario capture, or formal Evidence ledgers are clearly required.
- **Read-only vendored engines:** Never edit files inside `engines/`. Put custom rules or project-specific tweaks here.
