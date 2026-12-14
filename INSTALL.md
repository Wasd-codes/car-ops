# Car-Ops Full Installation & Setup Guide (macOS & Windows)

This guide covers installing **Car-Ops** for **Claude Code**, **Gemini CLI**, and any **Agent Skills**-compatible CLI on both **macOS** and **Windows**, plus optional live inventory API keys and saved-search alert email workflows.

---

## 1. Prerequisites

- **Node.js 18+** (zero external npm packages required — uses Node built-in modules only)
  - **macOS**: `brew install node` or download from [nodejs.org](https://nodejs.org)
  - **Windows**: `winget install OpenJS.NodeJS.LTS` or download from [nodejs.org](https://nodejs.org)
- **Claude Code**, **Gemini CLI**, or another Agent Skills-compatible CLI
- Verify Node.js:
  ```bash
  node --version
  ```

---

## 2. Clone the Repository

### macOS / Linux (`zsh` / `bash`)
```bash
git clone https://github.com/Wasd-codes/car-ops.git
cd car-ops
```

### Windows (PowerShell)
```powershell
git clone https://github.com/Wasd-codes/car-ops.git
cd car-ops
```

---

## 3. Install the Skill

### macOS / Linux
```bash
chmod +x install.sh
./install.sh
```
*(Or run directly with Node: `node install.mjs`)*

### Windows (PowerShell)
```powershell
.\install.ps1
```
*(If PowerShell blocks script execution, either run `powershell -ExecutionPolicy Bypass -File .\install.ps1` or run `node install.mjs` directly.)*

### What the Installer Does (Default Global Install)
1. Installs the self-contained skill bundle (`SKILL.md`, `modes/`, `references/`, `templates/`, `scripts/`) to:
   - **Claude Code**: `~/.claude/skills/car-ops` (`C:\Users\<You>\.claude\skills\car-ops` on Windows)
   - **Gemini CLI**: `~/.gemini/skills/car-ops` (`C:\Users\<You>\.gemini\skills\car-ops` on Windows)
   - **Shared Agent Skills**: `~/.agents/skills/car-ops` (`C:\Users\<You>\.agents\skills\car-ops` on Windows)
2. Creates your private, local-only data directory at `~/.car-ops` (`C:\Users\<You>\.car-ops` on Windows):
   ```text
   ~/.car-ops/
   ├── buyer-profile.yml     # Your budget, ZIP, state, targets & dealbreakers
   ├── sources.yml           # Portal toggles, Craigslist region & dealer watchlists
   ├── data/
   │   ├── deals.tsv         # Atomic vehicle pipeline ledger
   │   └── price-history.tsv # Price-drop delta log
   ├── reports/              # Generated Markdown Deal Dossiers
   ├── outreach/             # Saved OTD, counter-offer, cross-shop & PPI scripts
   └── dashboard.html        # Generated offline interactive HTML+SVG dashboard
   ```
3. On future upgrades, your custom rules in `modes/_custom.md` and all data in `~/.car-ops` are **automatically preserved**.

### Installer Options

| Command | Effect |
| :--- | :--- |
| `node install.mjs --target claude` | Install only for Claude Code |
| `node install.mjs --target gemini` | Install only for Gemini CLI |
| `node install.mjs --target claude,gemini` | Install for Claude Code and Gemini CLI |
| `node install.mjs --scope project` | Install into `./.claude`, `./.gemini`, `./.agents` in the current project |
| `node install.mjs --symlink` | Symlink (directory junction on Windows — no admin required) for live edits |
| `node install.mjs --dry-run` | Preview target paths without writing files |
| `node install.mjs --uninstall` | Remove installed skill folders (keeps your private `~/.car-ops` data) |

---

## 4. Verify Your Installation

Run the built-in environment doctor (works identically on macOS and Windows):

```bash
node ~/.claude/skills/car-ops/scripts/car-ops.mjs doctor --online
```

Expected output confirms:
- OS & Node.js version
- Live NHTSA API reachability (`NHTSA: OK`)
- Installed `[OK]` status for Claude Code, Gemini CLI, and Shared Agent Skills
- Live API key status (`Marketcheck`, `Auto.dev`)

Run the automated test suite from the repository root:
```bash
node --test skills/car-ops/scripts/tests/car-ops.test.mjs
```

---

## 5. Personalize Your Buyer Profile

1. Restart **Claude Code** or **Gemini CLI** so it discovers the newly installed `car-ops` skill.
2. Start a conversation and say:
   > *"Set up car-ops: I'm in ZIP 78701 (TX), $22,000 max out-the-door, looking for a 2020+ Honda Civic, Toyota Corolla Hybrid, or Mazda3 under 65k miles."*
3. Or edit `~/.car-ops/buyer-profile.yml` and `~/.car-ops/sources.yml` directly in any editor.
4. Set `buyer.country` to `US`, `CA`, `UK`, `EU`, or `AU` for regional portal support.
5. Add personal non-negotiable rules in `~/.claude/skills/car-ops/modes/_custom.md` (or `~/.gemini/skills/car-ops/modes/_custom.md`) — these persist across upgrades.

---

## 6. Optional: Enable Live Inventory APIs (`~/.car-ops/.env`)

Major car marketplaces enforce anti-bot walls against direct scraping. To unlock live structured JSON inventory scanning via `scan-live`, create `~/.car-ops/.env` (never committed to git) with either free-tier key:

```env
# Option A: Marketcheck (dealer inventory, DOM, VINs, price history)
MARKETCHECK_API_KEY=your_key_here

# Option B: Auto.dev (live listings JSON)
AUTO_DEV_API_KEY=your_key_here
```

Then run:
```bash
node ~/.claude/skills/car-ops/scripts/car-ops.mjs scan-live --save
```

---

## 7. Zero-API-Key Automated Discovery (Alert Email Batch Ingest)

Don't want to register API keys? Set up free daily saved-search alert emails on **CarGurus**, **AutoTempest**, **Autotrader**, or **Cars.com**, save the `.eml` email(s) into a folder (e.g. `~/Downloads/car-alerts/`), and run:

```bash
node ~/.claude/skills/car-ops/scripts/car-ops.mjs ingest-alerts ~/Downloads/car-alerts --min-grade B --save
```

Car-Ops decodes quoted-printable `.eml`/HTML emails, splits out every listing, deduplicates by VIN/URL, auto-estimates Fair Market Value, runs reliability & red-flag checks, scores every car `A+`–`F`, and saves the top deals to your pipeline.

---

## 8. Troubleshooting

- **Windows PowerShell `ExecutionPolicy` error on `.\install.ps1`**:
  Run `node install.mjs` directly (no PowerShell policy change needed) or `powershell -ExecutionPolicy Bypass -File .\install.ps1`.
- **Prices showing as `$0` when passing `--text` in bash/zsh/PowerShell**:
  Always wrap ad text in **single quotes** (`'...'`) or pipe via **`--stdin`** so the shell does not expand `$18,900` as a variable:
  ```powershell
  '2021 Mazda CX-5 Touring $18,400 41,000 miles Austin, TX' | node skills/car-ops/scripts/car-ops.mjs ingest --stdin --save
  ```
- **Custom Data Directory**:
  Set `CAR_OPS_HOME` (macOS: `export CAR_OPS_HOME=~/car-search`, Windows PowerShell: `$env:CAR_OPS_HOME = "D:\car-search"`) or pass `--dir <path>` on any command.
- **Offline / Restricted Network**:
  Pass `--offline` to `vin` or `ingest` to run local ISO 3779 VIN check-digit validation, reliability DB, OTD/TCO, and scoring without external API calls.
