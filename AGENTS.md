# Car-Ops Agent Instructions

This repository contains the **Car-Ops** cross-platform used car deal search engine skill for **Claude Code**, **Gemini CLI**, and other Agent Skills-compatible coding agents (macOS & Windows).

When working inside this workspace or helping the user search for, evaluate, audit, compare, or negotiate a used car:

1. Read and follow [skills/car-ops/SKILL.md](./skills/car-ops/SKILL.md).
2. Load only the specific mode file in `skills/car-ops/modes/` needed for the user's request.
3. Run the deterministic helper CLI via `node "skills/car-ops/scripts/car-ops.mjs" ...` for all VIN decoding, NHTSA recall lookups, OTD/TCO calculations, A–F deal scoring, search URL generation, and pipeline tracking.
4. Keep user data (profiles, VINs, reports, dealer outreach) inside the gitignored data directory (`car-ops-data/` or `~/.car-ops`).
