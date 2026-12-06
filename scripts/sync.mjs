#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SOURCES_PATH = path.join(ROOT, "sources.json");

function run(cmd, args, cwd = ROOT) {
  return execFileSync(cmd, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function shouldSkip(name) {
  return (
    name === ".git" ||
    name === "node_modules" ||
    name === "__pycache__" ||
    name === ".DS_Store" ||
    name.endsWith(".pyc")
  );
}

function copyFiltered(src, dest) {
  const stat = fs.lstatSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      if (shouldSkip(entry)) continue;
      copyFiltered(path.join(src, entry), path.join(dest, entry));
    }
  } else if (stat.isFile()) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
    const mode = stat.mode & 0o777;
    if (mode & 0o111) fs.chmodSync(dest, mode);
  }
}

function countFiles(dir) {
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (shouldSkip(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) count += countFiles(full);
    else if (entry.isFile()) count += 1;
  }
  return count;
}

function parseFrontmatter(mdText) {
  const match = mdText.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return {};
  const data = {};
  const lines = match[1].split(/\r?\n/);
  let activeKey = null;
  let blockLines = [];

  const flushBlock = () => {
    if (activeKey) {
      data[activeKey] = blockLines.join(" ").trim();
      activeKey = null;
      blockLines = [];
    }
  };

  for (const line of lines) {
    if (activeKey && (/^\s+/.test(line) || line.trim() === "")) {
      if (line.trim() !== "") blockLines.push(line.trim());
      continue;
    }
    flushBlock();
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1];
    const val = kv[2].trim();
    if (/^[>|][+-]?$/.test(val)) {
      activeKey = key;
      blockLines = [];
    } else {
      data[key] = val.replace(/^['"]|['"]$/g, "").trim();
    }
  }
  flushBlock();
  return data;
}

function generateReplicaIndex(destDir) {
  const subdirs = fs
    .readdirSync(destDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name.startsWith("replica-"))
    .map((d) => d.name)
    .sort();

  const rows = [];
  for (const dir of subdirs) {
    const skillPath = path.join(destDir, dir, "SKILL.md");
    if (!fs.existsSync(skillPath)) continue;
    const fm = parseFrontmatter(fs.readFileSync(skillPath, "utf8"));
    const desc = (fm.description || "").replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
    const extras = fs
      .readdirSync(path.join(destDir, dir))
      .filter((f) => f !== "SKILL.md" && !shouldSkip(f))
      .sort()
      .map((f) => `\`${f}\``)
      .join(", ");
    rows.push(`| \`${dir}\` | [SKILL.md](${dir}/SKILL.md) | ${desc} | ${extras || "—"} |`);
  }

  const content = [
    "# Replica Skill Index (Lane 4)",
    "",
    "Read **only** the stage `SKILL.md` needed for the active phase of cloning/rebuilding a product:",
    "",
    "| Stage | Entry | Purpose | Companion Files |",
    "|---|---|---|---|",
    ...rows,
    "",
  ].join("\n");

  fs.writeFileSync(path.join(destDir, "INDEX.md"), content, "utf8");
}

function syncEngine(name, spec, enginesRoot, tmpRoot, opts) {
  const srcTmp = path.join(tmpRoot, `src-${name}`);
  fs.mkdirSync(srcTmp, { recursive: true });

  let sourceRoot = srcTmp;
  const lockEntry = {
    type: spec.type,
    repo: spec.repo,
    license: spec.license,
    entrySkill: spec.entrySkill,
  };

  if (spec.type === "git") {
    const branch = spec.branch || "main";
    run("git", ["clone", "--depth", "1", "--branch", branch, spec.repo, srcTmp]);
    lockEntry.branch = branch;
    lockEntry.sha = run("git", ["rev-parse", "HEAD"], srcTmp);
    lockEntry.commitDate = run("git", ["show", "-s", "--format=%cI", "HEAD"], srcTmp);
  } else if (spec.type === "npm") {
    lockEntry.package = spec.package;
    if (opts.localRea) {
      const globalRoot = run("npm", ["root", "-g"]);
      const pkgDir = path.join(globalRoot, spec.package);
      if (!fs.existsSync(pkgDir)) {
        throw new Error(`Local npm package not found: ${pkgDir}`);
      }
      const pkgJson = JSON.parse(fs.readFileSync(path.join(pkgDir, "package.json"), "utf8"));
      lockEntry.version = pkgJson.version;
      sourceRoot = pkgDir;
    } else {
      const versionRaw = run("npm", ["view", `${spec.package}@latest`, "version", "--json"]);
      const version = JSON.parse(versionRaw);
      const tgzName = run("npm", ["pack", `${spec.package}@${version}`, "--silent"], srcTmp)
        .split(/\r?\n/)
        .pop()
        .trim();
      const unpackDir = path.join(srcTmp, "unpacked");
      fs.mkdirSync(unpackDir, { recursive: true });
      run("tar", ["-xzf", path.join(srcTmp, tgzName), "-C", unpackDir]);
      lockEntry.version = version;
      sourceRoot = path.join(unpackDir, "package");
    }
  } else {
    throw new Error(`Unsupported engine type "${spec.type}" for ${name}`);
  }

  const destDir = path.join(enginesRoot, name);
  const preserveBackup = [];
  if (Array.isArray(spec.preserve) && fs.existsSync(destDir)) {
    for (const rel of spec.preserve) {
      const target = path.join(destDir, rel);
      if (fs.existsSync(target)) {
        const stash = path.join(tmpRoot, `preserve-${name}-${preserveBackup.length}`);
        fs.mkdirSync(path.dirname(stash), { recursive: true });
        fs.renameSync(target, stash);
        preserveBackup.push({ rel, stash });
      }
    }
  }

  fs.rmSync(destDir, { recursive: true, force: true });
  fs.mkdirSync(destDir, { recursive: true });

  for (const rule of spec.copies) {
    if (rule.glob) {
      const prefix = rule.glob.replace(/\*$/, "");
      const matches = fs
        .readdirSync(sourceRoot, { withFileTypes: true })
        .filter((d) => d.name.startsWith(prefix) && !shouldSkip(d.name))
        .map((d) => d.name)
        .sort();
      if (matches.length === 0) {
        throw new Error(`No matches for glob "${rule.glob}" in ${name}`);
      }
      for (const m of matches) {
        const targetSub = rule.to === "." ? m : path.join(rule.to, m);
        copyFiltered(path.join(sourceRoot, m), path.join(destDir, targetSub));
      }
    } else {
      const srcPath = path.join(sourceRoot, rule.from);
      if (!fs.existsSync(srcPath)) {
        throw new Error(`Missing upstream path "${rule.from}" in ${name}`);
      }
      const destPath = rule.to === "." ? destDir : path.join(destDir, rule.to);
      copyFiltered(srcPath, destPath);
    }
  }

  if (spec.generateReplicaIndex) {
    generateReplicaIndex(destDir);
  }

  for (const item of preserveBackup) {
    const restoreTarget = path.join(destDir, item.rel);
    fs.mkdirSync(path.dirname(restoreTarget), { recursive: true });
    fs.rmSync(restoreTarget, { recursive: true, force: true });
    fs.renameSync(item.stash, restoreTarget);
  }

  const entryFile = path.join(destDir, spec.entrySkill);
  if (!fs.existsSync(entryFile)) {
    throw new Error(`Entry skill missing after sync for ${name}: ${entryFile}`);
  }

  lockEntry.fileCount = countFiles(destDir);
  return lockEntry;
}

function validateRepo(manifest) {
  const errors = [];
  const coreSkill = path.join(ROOT, "skills/super-rea/SKILL.md");
  if (!fs.existsSync(coreSkill)) {
    errors.push("Missing core skills/super-rea/SKILL.md");
  } else {
    const stat = fs.statSync(coreSkill);
    if (stat.size > 8192) {
      errors.push(`Core SKILL.md exceeds 8192 bytes (${stat.size} bytes)`);
    }
    const fm = parseFrontmatter(fs.readFileSync(coreSkill, "utf8"));
    if (fm.name !== "super-rea") {
      errors.push(`Core SKILL.md frontmatter name must be "super-rea", got "${fm.name || ""}"`);
    }
    if (!fm.description || fm.description.length < 40) {
      errors.push("Core SKILL.md frontmatter description missing or too short");
    }
  }

  const lockPath = path.join(ROOT, manifest.lockFile);
  if (!fs.existsSync(lockPath)) {
    errors.push(`Missing lock file: ${manifest.lockFile}`);
  } else {
    const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    const enginesRoot = path.join(ROOT, manifest.enginesDir);
    for (const [name, spec] of Object.entries(manifest.engines)) {
      if (!lock.engines || !lock.engines[name]) {
        errors.push(`Engine "${name}" missing from ${manifest.lockFile}`);
        continue;
      }
      const entry = path.join(enginesRoot, name, spec.entrySkill);
      if (!fs.existsSync(entry)) {
        errors.push(`Missing entrySkill for "${name}": ${path.relative(ROOT, entry)}`);
      }
    }
  }

  const reanimateScripts = [
    "capture.ts",
    "compare.ts",
    "easing.ts",
    "frames.ts",
    "gl.ts",
    "sheet.ts",
    "setup.sh",
  ];
  for (const f of reanimateScripts) {
    const p = path.join(ROOT, manifest.enginesDir, "reanimate/scripts", f);
    if (!fs.existsSync(p)) errors.push(`Missing reanimate script: ${f}`);
  }

  const reaGamesBin = path.join(ROOT, manifest.enginesDir, "rea-games/bin/rea-games.mjs");
  if (!fs.existsSync(reaGamesBin)) {
    errors.push("Missing rea-games bin/rea-games.mjs");
  } else {
    try {
      run("node", ["--check", reaGamesBin]);
    } catch (err) {
      errors.push(`Syntax check failed for rea-games.mjs: ${err.message}`);
    }
  }

  const replicaRecon = path.join(ROOT, manifest.enginesDir, "replica/replica-recon/SKILL.md");
  if (!fs.existsSync(replicaRecon)) {
    errors.push("Missing replica-recon/SKILL.md");
  }

  if (errors.length > 0) {
    console.error("Validation failed:");
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log("Validation passed: core SKILL.md, lockfile, and all 6 engines verified.");
}

function main() {
  const args = process.argv.slice(2);
  const manifest = JSON.parse(fs.readFileSync(SOURCES_PATH, "utf8"));

  if (args.includes("--validate")) {
    validateRepo(manifest);
    return;
  }

  const localRea = args.includes("--local-rea");
  let onlyEngine = null;
  const engIdx = args.indexOf("--engine");
  if (engIdx !== -1) {
    onlyEngine = args[engIdx + 1];
    if (!onlyEngine || !manifest.engines[onlyEngine]) {
      console.error(`Unknown or missing engine name after --engine`);
      process.exit(1);
    }
  }

  const enginesRoot = path.join(ROOT, manifest.enginesDir);
  const lockPath = path.join(ROOT, manifest.lockFile);
  let existingLock = { schemaVersion: 1, engines: {} };
  if (fs.existsSync(lockPath)) {
    try {
      existingLock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    } catch {
      existingLock = { schemaVersion: 1, engines: {} };
    }
  }

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "super-rea-sync-"));
  try {
    const nextEngines = { ...(existingLock.engines || {}) };
    const names = onlyEngine ? [onlyEngine] : Object.keys(manifest.engines).sort();
    for (const name of names) {
      console.log(`Syncing ${name}...`);
      const result = syncEngine(name, manifest.engines[name], enginesRoot, tmpRoot, { localRea });
      nextEngines[name] = result;
      const rev = result.sha ? result.sha.slice(0, 12) : result.version;
      console.log(`  ok (${rev}, ${result.fileCount} files)`);
    }

    const sortedEngines = {};
    for (const k of Object.keys(nextEngines).sort()) {
      sortedEngines[k] = nextEngines[k];
    }
    const unchanged =
      !onlyEngine &&
      Boolean(existingLock.updatedAt) &&
      JSON.stringify(sortedEngines) === JSON.stringify(existingLock.engines || {});
    if (unchanged) {
      console.log(`All engines unchanged; keeping existing ${path.relative(ROOT, lockPath)}.`);
      return;
    }
    const lockPayload = {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      engines: sortedEngines,
    };
    fs.writeFileSync(lockPath, JSON.stringify(lockPayload, null, 2) + "\n", "utf8");
    console.log(`Wrote ${path.relative(ROOT, lockPath)}`);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

main();
