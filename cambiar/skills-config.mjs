#!/usr/bin/env node
/**
 * skills-config.mjs
 *
 * Motor compartido (Windows/Linux) para activar y desactivar skills de OpenCode
 * editando de forma segura el bloque "permissions" de opencode.jsonc.
 *
 * Uso:
 *   node cambiar/skills-config.mjs                     # menu interactivo
 *   node cambiar/skills-config.mjs status
 *   node cambiar/skills-config.mjs list
 *   node cambiar/skills-config.mjs apply dev
 *   node cambiar/skills-config.mjs apply dev+web    # combina perfiles
 *   node cambiar/skills-config.mjs apply dev+web --dry-run
 *   node cambiar/skills-config.mjs --profile dev --profile web
 *
 * Opciones:
 *   --config <ruta>     Ruta de opencode.jsonc (por defecto ~/.config/opencode)
 *   --profiles <ruta>   Ruta de skills.profile.json
 *   --dry-run           Muestra el resultado sin escribir nada
 *   --yes               No hace preguntas (aplicar siempre es no interactivo)
 *   --help              Ayuda
 */

import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PROFILES = path.resolve(__dirname, "..", "skills.profile.json");
const NEW_CONFIG = `{\n  "$schema": "https://opencode.ai/config.json"\n}\n`;

/* ------------------------------------------------------------------ */
/* Utilidades de archivos                                             */
/* ------------------------------------------------------------------ */

function stripBom(text) {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

function expandHome(p) {
  if (!p) return p;
  if (p === "~") return os.homedir();
  if (p.startsWith("~/") || p.startsWith("~\\")) {
    return path.join(os.homedir(), p.slice(2));
  }
  return p;
}

/* ------------------------------------------------------------------ */
/* Mini parser JSONC (posiciones, comentarios y comas finales)        */
/* ------------------------------------------------------------------ */

function skipLineComment(text, i) {
  while (i < text.length && text[i] !== "\n") i++;
  return i;
}

function skipBlockComment(text, i) {
  i += 2;
  while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++;
  return Math.min(i + 2, text.length);
}

function skipWhitespaceAndComments(text, i) {
  for (;;) {
    while (i < text.length && /\s/.test(text[i])) i++;
    if (text[i] === "/" && text[i + 1] === "/") {
      i = skipLineComment(text, i + 2);
      continue;
    }
    if (text[i] === "/" && text[i + 1] === "*") {
      i = skipBlockComment(text, i);
      continue;
    }
    return i;
  }
}

function scanString(text, start) {
  let i = start + 1;
  while (i < text.length) {
    if (text[i] === "\\") {
      i += 2;
      continue;
    }
    if (text[i] === '"') return i + 1;
    i++;
  }
  throw new Error(`Cadena sin cerrar en la posicion ${start}.`);
}

function parseValueSpan(text, start) {
  const c = text[start];
  if (c === '"') return scanString(text, start);
  if (c === "{" || c === "[") {
    let depth = 0;
    let i = start;
    while (i < text.length) {
      if (text[i] === '"') {
        i = scanString(text, i);
        continue;
      }
      if (text[i] === "/" && text[i + 1] === "/") {
        i = skipLineComment(text, i + 2);
        continue;
      }
      if (text[i] === "/" && text[i + 1] === "*") {
        i = skipBlockComment(text, i);
        continue;
      }
      if (text[i] === "{" || text[i] === "[") depth++;
      else if (text[i] === "}" || text[i] === "]") {
        depth--;
        if (depth === 0) return i + 1;
      }
      i++;
    }
    throw new Error(`Valor sin cerrar en la posicion ${start}.`);
  }
  // literal: true, false, null, numero
  let i = start;
  while (
    i < text.length &&
    !/[\s,}\]]/.test(text[i]) &&
    !(text[i] === "/" && (text[i + 1] === "/" || text[i + 1] === "*"))
  ) {
    i++;
  }
  return i;
}

function parseRoot(text) {
  let i = skipWhitespaceAndComments(text, 0);
  if (text[i] !== "{") {
    throw new Error("El archivo de configuracion no empieza con un objeto JSON.");
  }
  const openIndex = i;
  i++;
  const members = [];
  let lastValueEnd = openIndex + 1;

  for (;;) {
    i = skipWhitespaceAndComments(text, i);
    if (i >= text.length) {
      throw new Error("El objeto raiz no esta cerrado.");
    }
    if (text[i] === "}") {
      return { members, openIndex, closeIndex: i, lastValueEnd };
    }
    if (text[i] !== '"') {
      throw new Error(`Se esperaba una clave entre comillas en la posicion ${i}.`);
    }
    const keyStart = i;
    const keyEnd = scanString(text, i);
    const key = JSON.parse(text.slice(keyStart, keyEnd));
    i = skipWhitespaceAndComments(text, keyEnd);
    if (text[i] !== ":") {
      throw new Error(`Falta ":" despues de la clave "${key}".`);
    }
    i = skipWhitespaceAndComments(text, i + 1);
    const valueStart = i;
    const valueEnd = parseValueSpan(text, i);
    members.push({ key, keyStart, keyEnd, valueStart, valueEnd });
    lastValueEnd = valueEnd;
    i = skipWhitespaceAndComments(text, valueEnd);
    if (text[i] === ",") {
      i++;
      continue;
    }
    if (text[i] === "}") {
      return { members, openIndex, closeIndex: i, lastValueEnd };
    }
    throw new Error(`Se esperaba "," o "}" en la posicion ${i}.`);
  }
}

function stripComments(text) {
  let out = "";
  let i = 0;
  while (i < text.length) {
    if (text[i] === '"') {
      const end = scanString(text, i);
      out += text.slice(i, end);
      i = end;
      continue;
    }
    if (text[i] === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") {
        out += " ";
        i++;
      }
      continue;
    }
    if (text[i] === "/" && text[i + 1] === "*") {
      const end = skipBlockComment(text, i);
      for (let j = i; j < end; j++) out += text[j] === "\n" ? "\n" : " ";
      i = end;
      continue;
    }
    out += text[i];
    i++;
  }
  return out;
}

function removeTrailingCommas(text) {
  let out = "";
  let i = 0;
  while (i < text.length) {
    if (text[i] === '"') {
      const end = scanString(text, i);
      out += text.slice(i, end);
      i = end;
      continue;
    }
    if (text[i] === ",") {
      let j = i + 1;
      while (j < text.length && /\s/.test(text[j])) j++;
      if (text[j] === "}" || text[j] === "]") {
        i++;
        continue;
      }
    }
    out += text[i];
    i++;
  }
  return out;
}

function parseConfig(text) {
  const clean = removeTrailingCommas(stripComments(stripBom(text)));
  if (!clean.trim()) return {};
  return JSON.parse(clean);
}

/* ------------------------------------------------------------------ */
/* Formato y edicion del archivo                                     */
/* ------------------------------------------------------------------ */

function detectIndentUnit(text) {
  const matches = [...text.matchAll(/\r?\n([ \t]+)"/g)].map((m) => m[1]);
  if (!matches.length) return "  ";
  const shortest = matches.sort((a, b) => a.length - b.length)[0];
  return shortest.length <= 8 ? shortest : "  ";
}

function lineIndentAt(text, index, fallback) {
  const start = text.lastIndexOf("\n", index - 1) + 1;
  const prefix = text.slice(start, index);
  return /^[ \t]*$/.test(prefix) ? prefix : fallback;
}

function formatValue(value, keyIndent, indentUnit) {
  return JSON.stringify(value, null, indentUnit)
    .split("\n")
    .map((line, i) => (i === 0 ? line : keyIndent + line))
    .join("\n");
}

function removeTopLevelMember(text, key) {
  const { members, openIndex, closeIndex } = parseRoot(text);
  const member = members.find((m) => m.key === key);
  if (!member) return text;

  let start = member.keyStart;
  let end = member.valueEnd;

  let before = start - 1;
  while (before > openIndex && /\s/.test(text[before])) before--;
  if (text[before] === ",") {
    start = before;
  } else {
    let after = end;
    while (after < closeIndex && /\s/.test(text[after])) after++;
    if (text[after] === ",") end = after + 1;
  }
  return text.slice(0, start) + text.slice(end);
}

function setTopLevelPermissions(text, rules) {
  const { members, openIndex, closeIndex, lastValueEnd } = parseRoot(text);
  const indentUnit = detectIndentUnit(text);
  const defaultIndent = indentUnit;
  const keyIndent = members.length
    ? lineIndentAt(text, members[0].keyStart, defaultIndent)
    : defaultIndent;
  const formatted = formatValue(rules, keyIndent, indentUnit);
  const existing = members.find((m) => m.key === "permissions");

  if (existing) {
    return (
      text.slice(0, existing.valueStart) +
      formatted +
      text.slice(existing.valueEnd)
    );
  }

  if (members.length === 0) {
    const body = `\n${keyIndent}"permissions": ${formatted}\n`;
    return text.slice(0, openIndex + 1) + body + text.slice(closeIndex);
  }

  const afterLast = skipWhitespaceAndComments(text, lastValueEnd);
  if (text[afterLast] === ",") {
    const insertPos = afterLast + 1;
    return (
      text.slice(0, insertPos) +
      `\n${keyIndent}"permissions": ${formatted}` +
      text.slice(insertPos)
    );
  }

  return (
    text.slice(0, lastValueEnd) +
    `,\n${keyIndent}"permissions": ${formatted}` +
    text.slice(lastValueEnd)
  );
}

/* ------------------------------------------------------------------ */
/* Perfiles y descubrimiento de skills                               */
/* ------------------------------------------------------------------ */

async function loadProfiles(profilesPath) {
  const raw = stripBom(await fs.readFile(profilesPath, "utf8"));
  const data = JSON.parse(raw);
  if (!data.profiles || typeof data.profiles !== "object") {
    throw new Error(`El archivo de perfiles no tiene "profiles": ${profilesPath}`);
  }
  return data;
}

function defaultConfigPath() {
  const base = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config");
  const dir = path.join(base, "opencode");
  return { jsonc: path.join(dir, "opencode.jsonc"), json: path.join(dir, "opencode.json") };
}

async function resolveConfigPath(explicit) {
  if (explicit) return path.resolve(expandHome(explicit));
  const { jsonc, json } = defaultConfigPath();
  if (await exists(jsonc)) return jsonc;
  if (await exists(json)) return json;
  return jsonc;
}

async function findSkillDir(dir, depth) {
  if (depth > 6) return null;
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return null;
  }
  if (entries.some((e) => e.isFile() && e.name === "SKILL.md")) return dir;
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const found = await findSkillDir(path.join(dir, entry.name), depth + 1);
    if (found) return found;
  }
  return null;
}

function configSkillSources(parsed) {
  const list = Array.isArray(parsed && parsed.skills) ? parsed.skills : [];
  return list
    .filter((item) => typeof item === "string")
    .filter((item) => !/^https?:\/\//i.test(item))
    .map((item) => path.resolve(process.cwd(), expandHome(item)));
}

async function discoverSkills(extraSources) {
  const home = os.homedir();
  const sources = [
    path.join(home, ".config", "opencode", "skills"),
    path.join(home, ".claude", "skills"),
    path.join(home, ".agents", "skills"),
    path.join(process.cwd(), ".opencode", "skills"),
    path.join(process.cwd(), ".claude", "skills"),
    path.join(process.cwd(), ".agents", "skills"),
    ...extraSources,
  ];

  const ids = new Set();
  for (const source of sources) {
    let entries;
    try {
      entries = await fs.readdir(source, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
      if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
        ids.add(entry.name.slice(0, -3));
      } else if (entry.isDirectory()) {
        const skillDir = await findSkillDir(path.join(source, entry.name), 1);
        if (skillDir) ids.add(path.basename(skillDir));
      }
    }
  }
  return [...ids].sort();
}

async function allKnownSkills(profileData, parsedConfig) {
  const profileIds = new Set();
  for (const profile of Object.values(profileData.profiles)) {
    for (const id of [...(profile.include || []), ...(profile.exclude || [])]) {
      if (typeof id === "string" && !id.includes("*") && !id.includes("?")) {
        profileIds.add(id);
      }
    }
  }
  const discovered = await discoverSkills(configSkillSources(parsedConfig));
  const ids = new Set(profileIds);
  for (const id of discovered) ids.add(id);
  return {
    known: [...ids].sort(),
    discovered,
    profileKnown: [...profileIds].sort(),
  };
}

function wildcardToRegExp(pattern) {
  let out = "^";
  for (const ch of pattern) {
    if (ch === "*") out += ".*";
    else if (ch === "?") out += ".";
    else out += ch.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  out += "$";
  return new RegExp(out, process.platform === "win32" ? "i" : "");
}

function matchesRule(rule, skillId) {
  if (!rule || rule.action !== "skill" || typeof rule.resource !== "string") {
    return false;
  }
  return wildcardToRegExp(rule.resource).test(skillId);
}

function effectiveEffect(rules, skillId) {
  let effect = "ask";
  for (const rule of rules) {
    if (matchesRule(rule, skillId)) effect = rule.effect;
  }
  return effect;
}

const ALLOW_ALL = [{ action: "skill", resource: "*", effect: "allow" }];
const DENY_ALL = [{ action: "skill", resource: "*", effect: "deny" }];

function parseProfileNames(raw) {
  const text = Array.isArray(raw) ? raw.join("+") : String(raw || "");
  const seen = new Set();
  const names = [];
  for (const part of text.split(/[+,]/)) {
    const name = part.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names;
}

function mergeProfiles(names, profileData) {
  const selected = [];
  const missing = [];
  for (const name of names) {
    const profile = profileData.profiles[name];
    if (profile) selected.push({ name, profile });
    else missing.push(name);
  }
  if (missing.length) {
    throw new Error(
      `Perfil no encontrado: ${missing.map((n) => `"${n}"`).join(", ")}. ` +
        `Disponibles: ${Object.keys(profileData.profiles).join(", ")}`,
    );
  }
  if (!selected.length) throw new Error("Falta el nombre del perfil.");

  const include = new Set();
  const exclude = new Set();
  const includeSources = new Map();
  const excludeSources = new Map();
  for (const { name, profile } of selected) {
    for (const id of profile.include || []) {
      include.add(id);
      if (!includeSources.has(id)) includeSources.set(id, []);
      includeSources.get(id).push(name);
    }
    for (const id of profile.exclude || []) {
      exclude.add(id);
      if (!excludeSources.has(id)) excludeSources.set(id, []);
      excludeSources.get(id).push(name);
    }
  }
  return {
    name: selected.map((item) => item.name).join("+"),
    profile: { include: [...include], exclude: [...exclude] },
    conflicts: [...include].filter((id) => exclude.has(id)),
    includeSources,
    excludeSources,
  };
}

function buildSkillRules(profile, known, profileKnown) {
  const include = new Set(profile.include || []);
  const exclude = new Set(profile.exclude || []);
  const included = known.filter((id) => include.has(id) && !exclude.has(id));
  const universe = profileKnown.length ? profileKnown : known;
  const allIncluded = universe.length > 0 && universe.every((id) => include.has(id));
  const allExcluded =
    exclude.has("*") || (universe.length > 0 && universe.every((id) => exclude.has(id)));

  // "off" (excluye todo) manda incluso si otro perfil incluye todo.
  if (allExcluded) {
    return [...DENY_ALL];
  }
  // Incluye todo: base allow; si otro perfil excluye algo, se deniega.
  if (include.has("*") || (include.size > 0 && allIncluded)) {
    if (exclude.size === 0) return [...ALLOW_ALL];
    return [
      ...ALLOW_ALL,
      ...known
        .filter((id) => exclude.has(id))
        .map((id) => ({ action: "skill", resource: id, effect: "deny" })),
    ];
  }
  if (include.size > 0) {
    return [
      ...DENY_ALL,
      ...included.map((id) => ({ action: "skill", resource: id, effect: "allow" })),
    ];
  }
  if (exclude.size > 0) {
    return [
      ...ALLOW_ALL,
      ...known
        .filter((id) => exclude.has(id))
        .map((id) => ({ action: "skill", resource: id, effect: "deny" })),
    ];
  }
  return [...DENY_ALL];
}

function profileCombinations(names, size) {
  const out = [];
  const pick = (start, prefix) => {
    if (prefix.length === size) {
      out.push([...prefix]);
      return;
    }
    for (let i = start; i < names.length; i++) {
      prefix.push(names[i]);
      pick(i + 1, prefix);
      prefix.pop();
    }
  };
  pick(0, []);
  return out;
}

function profileMatches(profile, rules, known, profileKnown) {
  const expected = buildSkillRules(profile, known, profileKnown);
  for (const id of known) {
    if (effectiveEffect(rules, id) !== effectiveEffect(expected, id)) return false;
  }
  const probe = "__opencode_unknown_skill_probe__";
  return effectiveEffect(rules, probe) === effectiveEffect(expected, probe);
}

/* ------------------------------------------------------------------ */
/* Comandos                                                          */
/* ------------------------------------------------------------------ */

async function readConfigFile(configPath) {
  try {
    return { text: stripBom(await fs.readFile(configPath, "utf8")), existed: true };
  } catch (err) {
    if (err.code === "ENOENT") return { text: "", existed: false };
    throw err;
  }
}

async function detectActiveProfile(profileData, configPath, known, profileKnown) {
  const { text, existed } = await readConfigFile(configPath);
  if (!existed) return "(ninguno)";
  let parsed;
  try {
    parsed = parseConfig(text);
  } catch {
    return "(config invalida)";
  }
  const rules = Array.isArray(parsed.permissions) ? parsed.permissions : [];
  const skillRules = rules.filter((rule) => rule && rule.action === "skill");

  // Primero un perfil solo: si una combinacion equivale a uno, mostramos el mas corto.
  for (const [name, profile] of Object.entries(profileData.profiles)) {
    const expected = buildSkillRules(profile, known, profileKnown);
    if (JSON.stringify(expected) === JSON.stringify(skillRules)) return name;
  }
  for (const [name, profile] of Object.entries(profileData.profiles)) {
    if (profileMatches(profile, rules, known, profileKnown)) return name;
  }

  // Luego combinaciones de 2 y de 3 perfiles.
  const names = Object.keys(profileData.profiles);
  const target = JSON.stringify(skillRules);
  for (const size of [2, 3]) {
    for (const combo of profileCombinations(names, size)) {
      const merged = mergeProfiles(combo, profileData);
      const expected = buildSkillRules(merged.profile, known, profileKnown);
      if (JSON.stringify(expected) === target) {
        return merged.name;
      }
    }
  }
  return "(personalizado)";
}

async function applyProfile(rawName, opts, profileData) {
  const merged = mergeProfiles(parseProfileNames(rawName), profileData);
  const name = merged.name;

  const configPath = await resolveConfigPath(opts.config);
  const { text, existed } = await readConfigFile(configPath);
  const initialText = existed ? text : NEW_CONFIG;
  let parsedBefore;
  try {
    parsedBefore = parseConfig(initialText);
  } catch (err) {
    throw new Error(
      `No se pudo leer ${configPath}: ${err.message}\n` +
        "Corrige el JSONC (o restaura el .bak) antes de aplicar un perfil.",
    );
  }

  const { known, profileKnown } = await allKnownSkills(profileData, parsedBefore);
  const skillRules = buildSkillRules(merged.profile, known, profileKnown);
  const oldRules = Array.isArray(parsedBefore.permissions)
    ? parsedBefore.permissions
    : [];
  const nonSkillRules = oldRules.filter(
    (rule) => !(rule && rule.action === "skill"),
  );
  const nextRules = [...nonSkillRules, ...skillRules];

  let next = initialText;
  if (parsedBefore.permission !== undefined) {
    // Formato V1: lo eliminamos para no mezclar "permission" con "permissions".
    next = removeTopLevelMember(next, "permission");
  }
  next = setTopLevelPermissions(next, nextRules);

  // Validacion estricta antes de escribir.
  const parsedAfter = parseConfig(next);
  if (!Array.isArray(parsedAfter.permissions)) {
    throw new Error("La edicion no genero un array 'permissions' valido.");
  }
  const beforeKeys = Object.keys(parsedBefore)
    .filter((key) => key !== "permission" && key !== "permissions")
    .sort();
  const afterKeys = Object.keys(parsedAfter)
    .filter((key) => key !== "permissions")
    .sort();
  if (JSON.stringify(beforeKeys) !== JSON.stringify(afterKeys)) {
    throw new Error(
      "La edicion habria perdido claves del config; se cancelo sin escribir.",
    );
  }
  const afterNonSkill = parsedAfter.permissions.filter(
    (rule) => !(rule && rule.action === "skill"),
  );
  if (JSON.stringify(afterNonSkill) !== JSON.stringify(nonSkillRules)) {
    throw new Error(
      "La edicion habria alterado permisos que no son de skills; se cancelo.",
    );
  }
  const afterSkill = parsedAfter.permissions.filter(
    (rule) => rule && rule.action === "skill",
  );
  if (JSON.stringify(afterSkill) !== JSON.stringify(skillRules)) {
    throw new Error("Las reglas de skills generadas no son las esperadas.");
  }

  const allowed = skillRules.filter((r) => r.effect === "allow").length;
  const deniedBase = skillRules.some(
    (r) => r.resource === "*" && r.effect === "deny",
  );

  if (merged.conflicts.length) {
    const maxShown = 5;
    for (const id of merged.conflicts.slice(0, maxShown)) {
      const inc = merged.includeSources.get(id) || [];
      const exc = merged.excludeSources.get(id) || [];
      console.log(
        `Aviso: conflicto en "${id}": incluida por ${inc.join(", ")} y ` +
          `excluida por ${exc.join(", ")}. Gana exclude.`,
      );
    }
    const rest = merged.conflicts.length - maxShown;
    if (rest > 0) {
      console.log(
        `Aviso: ${rest} skill(s) mas en conflicto entre perfiles. En todos gana exclude.`,
      );
    }
  }

  if (opts.dryRun) {
    console.log(`[dry-run] Perfil: ${name} (${configPath})`);
    console.log(next);
    console.log("[dry-run] No se escribio ningun archivo.");
    return;
  }

  await fs.mkdir(path.dirname(configPath), { recursive: true });
  if (existed) {
    await fs.copyFile(configPath, configPath + ".bak");
  }
  const tmp = `${configPath}.tmp-${process.pid}`;
  await fs.writeFile(tmp, next, "utf8");
  try {
    await fs.rename(tmp, configPath);
  } catch (err) {
    if (["EEXIST", "EPERM", "EACCES"].includes(err.code)) {
      await fs.rm(configPath, { force: true });
      await fs.rename(tmp, configPath);
    } else {
      await fs.rm(tmp, { force: true });
      throw err;
    }
  }

  console.log(`Perfil aplicado: ${name}`);
  console.log(`Config: ${configPath}`);
  console.log(
    deniedBase
      ? `Reglas: * deny + ${allowed} skill(s) en allow`
      : `Reglas: * ${allowed ? "allow" : "deny"}`,
  );
  if (existed) console.log(`Backup: ${configPath}.bak`);
  console.log("OpenCode recarga solo; usa /reload si no ves el cambio.");
}

async function commandStatus(opts, profileData) {
  const configPath = await resolveConfigPath(opts.config);
  const { text } = await readConfigFile(configPath);
  let parsed = {};
  try {
    parsed = parseConfig(text);
  } catch {
    parsed = {};
  }
  const { known, discovered, profileKnown } = await allKnownSkills(profileData, parsed);
  const active = await detectActiveProfile(profileData, configPath, known, profileKnown);
  console.log(active);
  console.error(`config: ${configPath}`);
  console.error(`skills detectadas: ${discovered.length}`);
}

async function commandList(opts, profileData) {
  const configPath = await resolveConfigPath(opts.config);
  const { text, existed } = await readConfigFile(configPath);
  let parsed = {};
  if (existed) {
    try {
      parsed = parseConfig(text);
    } catch (err) {
      console.error(`Aviso: no se pudo leer ${configPath}: ${err.message}`);
    }
  }
  const rules = Array.isArray(parsed.permissions) ? parsed.permissions : [];
  const { known, discovered, profileKnown } = await allKnownSkills(profileData, parsed);
  const active = await detectActiveProfile(profileData, configPath, known, profileKnown);

  console.log(`Perfil activo: ${active}`);
  console.log(`Config: ${configPath}`);
  console.log(`Perfiles: ${opts.profiles}`);
  console.log("");
  if (!known.length) {
    console.log("No se encontraron skills. Ejecuta primero la instalacion.");
    return;
  }
  console.log(`Skills conocidas (${known.length}), efecto actual:`);
  for (const id of known) {
    const effect = effectiveEffect(rules, id);
    const mark = discovered.includes(id) ? "" : "  [no instalada]";
    console.log(`  ${effect.padEnd(5)} ${id}${mark}`);
  }
}

async function commandMenu(opts, profileData) {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  rl.on("SIGINT", () => {
    rl.close();
    process.exit(130);
  });

  const names = Object.keys(profileData.profiles);
  for (;;) {
    const configPath = await resolveConfigPath(opts.config);
    const { text } = await readConfigFile(configPath);
    let parsed = {};
    try {
      parsed = parseConfig(text);
    } catch {
      parsed = {};
    }
    const { known, discovered, profileKnown } = await allKnownSkills(profileData, parsed);
    const active = await detectActiveProfile(profileData, configPath, known, profileKnown);

    console.log("");
    console.log("==================================================");
    console.log(` Perfil activo : ${active}`);
    console.log(` Config        : ${configPath}`);
    console.log(` Skills        : ${discovered.length} detectadas`);
    console.log("==================================================");
    names.forEach((name, index) => {
      const description = profileData.profiles[name].description || "";
      console.log(`  ${String(index + 1).padStart(2)}) ${name} - ${description}`);
    });
    console.log("   0) Salir");

    const answer = (
      await rl.question("\nElige un numero (o combina: 1+4 / dev+web): ")
    ).trim();
    if (answer === "0" || answer.toLowerCase() === "q") break;

    const tokens = parseProfileNames(answer.replace(/\s+/g, ""));
    if (!tokens.length) {
      console.log("Opcion invalida.");
      continue;
    }
    const chosen = [];
    let invalid = null;
    for (const token of tokens) {
      if (/^\d+$/.test(token)) {
        const choice = Number(token);
        if (!Number.isInteger(choice) || choice < 1 || choice > names.length) {
          invalid = token;
          break;
        }
        chosen.push(names[choice - 1]);
      } else if (profileData.profiles[token]) {
        chosen.push(token);
      } else {
        invalid = token;
        break;
      }
    }
    if (invalid) {
      console.log(`Opcion invalida: ${invalid}`);
      continue;
    }
    try {
      await applyProfile(chosen.join("+"), opts, profileData);
    } catch (err) {
      console.error(`Error: ${err.message}`);
    }
  }
  rl.close();
}

/* ------------------------------------------------------------------ */
/* Entrada                                                           */
/* ------------------------------------------------------------------ */

function parseArgs(argv) {
  const opts = {
    profiles: DEFAULT_PROFILES,
    config: undefined,
    dryRun: false,
    yes: false,
    help: false,
    profile: [],
  };
  const positional = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--config" || arg === "-c") {
      opts.config = argv[++i];
    } else if (arg === "--profiles" || arg === "-p") {
      opts.profiles = argv[++i];
    } else if (arg === "--profile") {
      const value = argv[++i];
      if (value) opts.profile.push(value);
    } else if (arg === "--dry-run" || arg === "-n") {
      opts.dryRun = true;
    } else if (arg === "--yes" || arg === "-y") {
      opts.yes = true;
    } else if (arg === "--help" || arg === "-h") {
      opts.help = true;
    } else if (arg === "--status") {
      positional.push("status");
    } else if (arg === "--list") {
      positional.push("list");
    } else if (arg.startsWith("-")) {
      throw new Error(`Opcion desconocida: ${arg}`);
    } else {
      positional.push(arg);
    }
  }
  return { opts, positional };
}

function printHelp() {
  console.log(`Uso: node cambiar/skills-config.mjs [comando] [opciones]

Comandos:
  (sin comando)        Menu interactivo
  status               Muestra el perfil activo
  list                 Lista skills y su efecto actual
  apply <perfil>       Aplica un perfil
  apply <a>+<b>        Combina perfiles (si hay conflicto, gana exclude)

Opciones:
  --config <ruta>      Ruta de opencode.jsonc
  --profiles <ruta>    Ruta de skills.profile.json
  --profile <nombre>   Alias de "apply"; se puede repetir o usar a+b
  --dry-run            Muestra el resultado sin escribir
  --yes                No pregunta (aplicar ya es automatico)
  --help               Esta ayuda`);
}

async function main() {
  const { opts, positional } = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const profileData = await loadProfiles(opts.profiles);
  let command = positional[0];
  let profileName = positional.slice(1).join("+") || undefined;

  if (opts.profile.length) {
    command = command || "apply";
    profileName = profileName || opts.profile.join("+");
  }
  if (!command) command = "menu";
  if (profileData.profiles[command] && !profileName) {
    profileName = command;
    command = "apply";
  }

  switch (command) {
    case "menu":
      await commandMenu(opts, profileData);
      break;
    case "status":
      await commandStatus(opts, profileData);
      break;
    case "list":
      await commandList(opts, profileData);
      break;
    case "apply":
      if (!profileName) throw new Error("Falta el nombre del perfil.");
      await applyProfile(profileName, opts, profileData);
      break;
    default:
      throw new Error(`Comando desconocido: ${command}`);
  }
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
