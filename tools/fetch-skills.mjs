#!/usr/bin/env node
// Descarga skills directamente desde GitHub usando la API de arboles + raw.
// Sirve como respaldo cuando `npx skills add` falla por red (clonado lento,
// timeouts de codeload, etc.) en Windows o Linux.
//
// Uso:
//   node tools/fetch-skills.mjs
//   node tools/fetch-skills.mjs --dest "C:\Users\Yo\.config\opencode\skills"
//   node tools/fetch-skills.mjs --repos "obra/superpowers:main:skills"
//   node tools/fetch-skills.mjs --dry-run
//   node tools/fetch-skills.mjs --force
//   node tools/fetch-skills.mjs --no-progress
//   node tools/fetch-skills.mjs --progress   (forzar barra aunque no haya TTY)
//
// Formato de --repos: "owner/repo:branch:subdir" separados por comas.
// Si se omite subdir se usa "skills". Si se omite branch se detecta la rama
// por defecto del repositorio.

import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";

const DEFAULT_REPOS = [
  "juliusbrussee/caveman:main:skills",
  "affaan-m/ecc:main:skills",
  "MemPalace/mempalace:develop:skills",
];

function expandHome(p) {
  if (!p) return p;
  if (p === "~") return os.homedir();
  if (p.startsWith("~/") || p.startsWith("~\\")) return path.join(os.homedir(), p.slice(2));
  return p;
}

function getArg(name, fallback) {
  const i = process.argv.indexOf(name);
  if (i === -1) return fallback;
  const v = process.argv[i + 1];
  return v && !v.startsWith("--") ? v : fallback;
}

const dryRun = process.argv.includes("--dry-run");
const force = process.argv.includes("--force");
const noProgress = process.argv.includes("--no-progress")
  || (!process.stdout.isTTY && !process.argv.includes("--progress"));
const dest = path.resolve(expandHome(getArg("--dest", path.join(os.homedir(), ".config", "opencode", "skills"))));
const reposArg = getArg("--repos", "");
const repos = (reposArg ? reposArg.split(",") : DEFAULT_REPOS).map((raw) => {
  const parts = raw.trim().split(":");
  const repo = parts[0];
  const branch = parts[1] || "";
  const subdir = (parts[2] || "skills").replace(/^\/+|\/+$/g, "");
  return { repo, branch, subdir };
});

const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
const headers = { "User-Agent": "opencode-skills-installer", Accept: "application/vnd.github+json" };
if (token) headers.Authorization = `Bearer ${token}`;

async function fetchJson(url) {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText} en ${url}`);
  return res.json();
}

const branchCache = new Map();
async function resolveBranch(repo) {
  if (branchCache.has(repo)) return branchCache.get(repo);
  let branch = "main";
  try {
    const info = await fetchJson(`https://api.github.com/repos/${repo}`);
    if (info.default_branch) branch = info.default_branch;
  } catch {
    // Si falla la deteccion, main es el valor habitual.
  }
  branchCache.set(repo, branch);
  return branch;
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function encodePath(p) {
  return p.split("/").map(encodeURIComponent).join("/");
}

async function downloadFile(repo, branch, blobPath, outPath, attempts = 3) {
  const url = `https://raw.githubusercontent.com/${repo}/${branch}/${encodePath(blobPath)}`;
  let lastErr;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": "opencode-skills-installer" } });
      if (!res.ok) throw new Error(`HTTP ${res.status} en ${blobPath}`);
      const buf = Buffer.from(await res.arrayBuffer());
      await fs.mkdir(path.dirname(outPath), { recursive: true });
      await fs.writeFile(outPath, buf);
      return buf.length;
    } catch (err) {
      lastErr = err;
      if (attempt < attempts) await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
  throw lastErr;
}

async function exists(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

// --- Barra de progreso (ASCII, segura en cualquier consola) --------------
const BAR_WIDTH = 24;
const LINE_WIDTH = 90;
let lastDraw = 0;

function drawBar(processed, total, label, force = false) {
  if (noProgress || total <= 0) return;
  const now = Date.now();
  if (!force && processed < total && now - lastDraw < 80) return;
  lastDraw = now;
  const ratio = Math.min(1, processed / total);
  const filled = Math.round(BAR_WIDTH * ratio);
  const bar = "#".repeat(filled) + "-".repeat(BAR_WIDTH - filled);
  const pct = String(Math.floor(ratio * 100)).padStart(3, " ");
  const text = `  [${bar}] ${processed}/${total} (${pct}%) ${String(label || "").slice(0, 28)}`;
  process.stdout.write("\r" + text.padEnd(LINE_WIDTH));
}

function endBar(total) {
  if (noProgress || total <= 0) return;
  const bar = "#".repeat(BAR_WIDTH);
  const text = `  [${bar}] ${total}/${total} (100%)`;
  process.stdout.write("\r" + text.padEnd(LINE_WIDTH) + "\n");
}

function clearLine() {
  if (noProgress) return;
  process.stdout.write("\r" + " ".repeat(LINE_WIDTH) + "\r");
}

let totalDownloaded = 0;
let totalSkipped = 0;
let totalFailed = 0;

for (let repoIndex = 0; repoIndex < repos.length; repoIndex++) {
  const spec = repos[repoIndex];
  const { repo, subdir } = spec;
  const branch = spec.branch || (await resolveBranch(repo));
  console.log(`\n=== [${repoIndex + 1}/${repos.length}] ${repo} (${branch}/${subdir}) ===`);
  let tree;
  try {
    tree = await fetchJson(`https://api.github.com/repos/${repo}/git/trees/${branch}?recursive=1`);
  } catch (err) {
    console.error(`  ERROR al leer el arbol: ${err.message}`);
    totalFailed++;
    continue;
  }
  if (tree.truncated) console.warn("  Aviso: el arbol vino truncado por GitHub; faltaran archivos.");

  const blobs = tree.tree.filter((t) => t.type === "blob");
  const prefix = subdir ? subdir + "/" : "";
  const skillDirs = [];
  for (const blob of blobs) {
    if (!blob.path.startsWith(prefix)) continue;
    const rest = blob.path.slice(prefix.length);
    const parts = rest.split("/");
    if (parts.length === 2 && parts[1].toLowerCase() === "skill.md") {
      skillDirs.push({ id: parts[0], dir: `${prefix}${parts[0]}` });
    }
  }
  skillDirs.sort((a, b) => a.id.localeCompare(b.id));
  console.log(`  Skills encontradas: ${skillDirs.length}`);

  if (dryRun) {
    for (const s of skillDirs) console.log(`    - ${s.id}`);
    continue;
  }

  let downloaded = 0;
  let skipped = 0;
  let processed = 0;
  for (const { id, dir } of skillDirs) {
    const targetDir = path.join(dest, id);
    if (!force && (await exists(path.join(targetDir, "SKILL.md")))) {
      skipped++;
    } else {
      const files = blobs.filter((b) => b.path.startsWith(dir + "/"));
      try {
        await mapLimit(files, 8, (b) =>
          downloadFile(repo, branch, b.path, path.join(targetDir, b.path.slice(dir.length + 1)))
        );
        downloaded++;
      } catch (err) {
        clearLine();
        console.error(`  ERROR en ${id}: ${err.message}`);
        totalFailed++;
      }
    }
    processed++;
    if (processed < skillDirs.length) drawBar(processed, skillDirs.length, id);
  }
  endBar(skillDirs.length);
  totalDownloaded += downloaded;
  totalSkipped += skipped;
  console.log(`  Instaladas: ${downloaded}  Ya existian: ${skipped}`);
}

console.log(`\nDestino: ${dest}`);
console.log(`Resumen: ${totalDownloaded} instaladas, ${totalSkipped} omitidas, ${totalFailed} con error.`);
if (totalFailed > 0) process.exitCode = 1;
