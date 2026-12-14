#!/usr/bin/env node
/**
 * Car-Ops Cross-Platform Installer for Claude Code & Gemini CLI (macOS & Windows)
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initWorkspace, parseArgs } from "./skills/car-ops/scripts/car-ops.mjs";

const __filename = fileURLToPath(import.meta.url);
const SRC = path.join(path.dirname(__filename), "skills", "car-ops");

export function runInstaller({ target = "all", scope = "global", symlink = false, uninstall = false, dryRun = false, noInit = false, homeDir = os.homedir(), projectDir = process.cwd() } = {}) {
  if (!fs.existsSync(path.join(SRC, "SKILL.md"))) throw new Error(`Skill bundle not found at ${SRC}`);
  const base = path.resolve(scope === "project" ? projectDir : homeDir);
  const map = { claude: ".claude", gemini: ".gemini", agents: ".agents" };
  const keys = target === "all" ? Object.keys(map) : String(target).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const actions = [];

  for (const k of keys) {
    if (!map[k]) throw new Error(`Unknown target '${k}'. Valid: all, claude, gemini, agents`);
    const dst = path.join(base, map[k], "skills", "car-ops");
    if (uninstall) {
      if (!dryRun && fs.existsSync(dst)) fs.rmSync(dst, { recursive: true, force: true });
      actions.push({ target: k, path: dst, action: dryRun ? "would-remove" : "removed" });
    } else if (dryRun) {
      actions.push({ target: k, path: dst, action: symlink ? "would-symlink" : "would-copy" });
    } else if (symlink) {
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      if (fs.existsSync(dst)) fs.rmSync(dst, { recursive: true, force: true });
      fs.symlinkSync(SRC, dst, process.platform === "win32" ? "junction" : "dir");
      actions.push({ target: k, path: dst, action: "symlinked" });
    } else {
      const customPath = path.join(dst, "modes", "_custom.md");
      const saved = fs.existsSync(customPath) ? fs.readFileSync(customPath, "utf8") : null;
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      if (fs.existsSync(dst)) fs.rmSync(dst, { recursive: true, force: true });
      fs.cpSync(SRC, dst, { recursive: true, filter: (p) => !p.includes(`${path.sep}tests`) });
      if (saved !== null) fs.writeFileSync(customPath, saved, "utf8");
      actions.push({ target: k, path: dst, action: saved !== null ? "updated (preserved modes/_custom.md)" : "installed" });
    }
  }

  let dataInit = null;
  if (!uninstall && !noInit) {
    const dataDir = path.join(base, scope === "project" ? "car-ops-data" : ".car-ops");
    dataInit = dryRun ? { dataDir, action: "would-init" } : initWorkspace(dataDir);
  }
  return { platform: process.platform, scope, actions, dataInit };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  const { flags } = parseArgs(process.argv.slice(2));
  if (flags.help || flags.h) {
    console.log("Usage: node install.mjs [--target all|claude|gemini|agents] [--scope global|project] [--symlink] [--uninstall] [--no-init] [--dry-run]");
  } else {
    const res = runInstaller({ target: flags.target || "all", scope: flags.scope || "global", symlink: Boolean(flags.symlink), uninstall: Boolean(flags.uninstall), dryRun: Boolean(flags["dry-run"]), noInit: Boolean(flags["no-init"]), homeDir: flags.home, projectDir: flags["project-dir"] });
    console.log(`=== Car-Ops Installer (${res.platform}, scope=${res.scope}) ===`);
    for (const a of res.actions) console.log(`  [${a.target.padEnd(6)}] ${a.action}: ${a.path}`);
    if (res.dataInit) console.log(`Data workspace: ${res.dataInit.dataDir}`);
  }
}
