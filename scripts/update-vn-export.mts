/** Narrow, backed-up update of the Export handler and themed log Turn picker. */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { bundleTSX } from "../packages/app/src/features/studio/lib/tsx-bundler";
import { hashRootFiles, COMPILED_FORMAT_VERSION } from "../packages/app/src/features/studio/lib/compiled-format";
import { upgradeVnArchiveFiles } from "../packages/app/src/features/chat/vn-archive-upgrade";

const apply = process.argv.includes("--apply");
const base = process.env.YUMINA_API_BASE || "http://[::1]:3000";
let cookie = process.env.YUMINA_AUTH_COOKIE_FILE ? readFileSync(process.env.YUMINA_AUTH_COOKIE_FILE, "utf8").trim() : "";
if (!cookie) {
  const signIn = await fetch(base + "/api/local-auth/sign-in", { method: "POST", headers: { Origin: base, "Content-Type": "application/json" }, body: "{}" });
  if (!signIn.ok) throw new Error("Supply an existing account cookie file for this installation's auth mode.");
  cookie = signIn.headers.getSetCookie().map(value => value.split(";")[0]).join("; ");
}
async function request(path: string, options: RequestInit = {}) {
  const response = await fetch(base + path, { ...options, headers: { Cookie: cookie, Origin: base, ...options.headers } });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response;
}
const picker = readFileSync(new URL("../interfaces/vn/turn-picker.tsx", import.meta.url), "utf8");
const account = (await (await request("/api/users/me")).json()).data;
const listing = (await (await request("/api/worlds")).json()).data;
const ids = process.argv.slice(2).filter(arg => !arg.startsWith("--"));
const targets = (Array.isArray(listing) ? listing : []).filter(world => world.creatorId === account.id && (!ids.length || ids.includes(world.id)));
const folder = process.env.YUMINA_VN_BACKUP_DIR || fileURLToPath(new URL("../../.yumina-deploy-backups/20261013-export-turn-picker/", import.meta.url));
if (apply) mkdirSync(folder, { recursive: true, mode: 0o700 });
const results = [];
for (const target of targets) {
  const world = (await (await request(`/api/worlds/${target.id}?forEdit=1`)).json()).data;
  if (world.creatorId !== account.id) throw new Error("Refusing to change another account's card");
  const schema = structuredClone(world.schema), changed: string[] = [];
  const upgrade = (root: any, name: string) => {
    if (!root?.files) return root;
    const files = upgradeVnArchiveFiles(root.files, picker);
    if (files === root.files) return root;
    const bundle = bundleTSX({ files, entryFile: root.entryFile });
    if (bundle.error || !bundle.code) throw new Error(`${world.id} ${name}: ${bundle.error || "Empty bundle"}`);
    changed.push(name);
    return { ...root, files, updatedAt: new Date().toISOString(), compiled: { code: bundle.code, filesHash: hashRootFiles(root.entryFile, files), compilerVersion: COMPILED_FORMAT_VERSION } };
  };
  if (schema.rootComponent) schema.rootComponent = upgrade(schema.rootComponent, "active interface");
  for (const [key, root] of Object.entries(schema.interfaceDrafts ?? {})) schema.interfaceDrafts[key] = upgrade(root, `saved ${key}`);
  if (!changed.length) continue;
  if (!apply) { results.push({ id: world.id, name: world.name, planned: changed, locked: !!world.editingLocked }); continue; }
  const backup = join(folder, `${world.id}-${Date.now()}.json`);
  writeFileSync(backup, JSON.stringify(world), { mode: 0o600 });
  try {
    if (world.editingLocked) await request(`/api/worlds/${world.id}/editing-lock`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ locked: false }) });
    await request(`/api/worlds/${world.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ schema, baseUpdatedAt: world.updatedAt }) });
    const saved = (await (await request(`/api/worlds/${world.id}?forEdit=1`)).json()).data;
    if (!isDeepStrictEqual(saved.schema, schema)) throw new Error("Saved card does not match the intended update.");
    const before = structuredClone(world.schema), after = structuredClone(saved.schema);
    delete before.rootComponent; delete before.interfaceDrafts; delete after.rootComponent; delete after.interfaceDrafts;
    if (!isDeepStrictEqual(before, after)) throw new Error("Unexpected story/schema change.");
    results.push({ id: world.id, name: world.name, changed, verified: true, backup, locked: !!world.editingLocked });
  } finally {
    if (world.editingLocked) await request(`/api/worlds/${world.id}/editing-lock`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ locked: true }) });
  }
}
if (apply) writeFileSync(join(folder, "results.json"), JSON.stringify(results, null, 2), { mode: 0o600 });
console.log(JSON.stringify({ apply, matched: targets.length, updated: results.length, cards: results }, null, 2));
