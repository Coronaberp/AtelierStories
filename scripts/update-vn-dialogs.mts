/** Refresh only the shared VN dialog theme in owned cards and their saved VN drafts. */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { bundleTSX } from "../packages/app/src/features/studio/lib/tsx-bundler";
import { hashRootFiles, COMPILED_FORMAT_VERSION } from "../packages/app/src/features/studio/lib/compiled-format";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const includeLocked = args.includes("--include-locked");
const ids = args.filter(arg => !arg.startsWith("--"));
if (!ids.length || ids.some(id => !/^[\da-f-]{36}$/i.test(id))) throw new Error("Pass owned card UUIDs; use --apply to save.");
const base = process.env.YUMINA_API_BASE || "http://localhost:3000";
let cookie = process.env.YUMINA_AUTH_COOKIE_FILE ? readFileSync(process.env.YUMINA_AUTH_COOKIE_FILE, "utf8").trim() : "";
if (!cookie) {
  const response = await fetch(base + "/api/local-auth/sign-in", { method: "POST", headers: { Origin: base, "Content-Type": "application/json" }, body: "{}" });
  if (!response.ok) throw new Error("Supply an existing account cookie file for this installation's auth mode.");
  cookie = response.headers.getSetCookie().map(value => value.split(";")[0]).join("; ");
}
async function request(path: string, options: RequestInit = {}) {
  const response = await fetch(base + path, { ...options, headers: { Cookie: cookie, Origin: base, ...options.headers } });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response;
}
const theme = readFileSync(new URL("../interfaces/vn/dialog-theme.ts", import.meta.url), "utf8");
for (const id of ids) {
  const world = (await (await request(`/api/worlds/${id}?forEdit=1`)).json()).data;
  const schema = structuredClone(world.schema);
  const changed: string[] = [];
  function upgrade(root: any, label: string) {
    if (!root) return root;
    const entry = root.files["__user-root.tsx"]?.includes('className="vn"') ? "__user-root.tsx" : root.entryFile;
    let source: string = root.files[entry] ?? "";
    if (!source.includes('className="vn"')) return root;
    if (!source.includes('from "./dialog-theme"')) source = 'import { vnDialogTheme } from "./dialog-theme";\n' + source;
    if (!source.includes('data-yumina-dialog-theme="vn"')) source = source.replace('className="vn"', 'className="vn" data-yumina-dialog-theme="vn"');
    if (!source.includes("+ vnDialogTheme}")) {
      const current = "+ characterViewerStyles}</style>";
      const legacy = 'styles.replace("__FONT_URL__", fontRef ? api.resolveAssetUrl(fontRef) : "")}</style>';
      if (source.includes(current)) source = source.replace(current, "+ characterViewerStyles + vnDialogTheme}</style>");
      else if (source.includes(legacy)) source = source.replace(legacy, legacy.replace("}</style>", " + vnDialogTheme}</style>"));
      else throw new Error(`${id} ${label}: custom style expression needs review; refusing to replace it.`);
    }
    const files = { ...root.files, [entry]: source, "dialog-theme.ts": theme };
    if (isDeepStrictEqual(files, root.files)) return root;
    const result = bundleTSX({ files, entryFile: root.entryFile });
    if (result.error || !result.code) throw new Error(`${id}: ${result.error || "Empty VN bundle"}`);
    changed.push(label);
    return { ...root, files, updatedAt: new Date().toISOString(), compiled: { code: result.code, filesHash: hashRootFiles(root.entryFile, files), compilerVersion: COMPILED_FORMAT_VERSION } };
  }
  schema.rootComponent = upgrade(schema.rootComponent, "active VN");
  for (const [key, root] of Object.entries(schema.interfaceDrafts ?? {})) schema.interfaceDrafts[key] = upgrade(root, `saved ${key}`);
  if (!changed.length) { console.log(JSON.stringify({ id, unchanged: true })); continue; }
  if (!apply) { console.log(JSON.stringify({ id, planned: changed, locked: world.editingLocked })); continue; }
  if (world.editingLocked && !includeLocked) throw new Error(`${id}: locked; explicitly include locked cards to update and restore their locks.`);
  const folder = process.env.YUMINA_VN_BACKUP_DIR || "/tmp";
  mkdirSync(folder, { recursive: true });
  const backup = join(folder, `vn-dialogs-${id}-${Date.now()}.json`);
  writeFileSync(backup, JSON.stringify(world), { mode: 0o600 });
  try {
    if (world.editingLocked) await request(`/api/worlds/${id}/editing-lock`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ locked: false }) });
    await request(`/api/worlds/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ schema, baseUpdatedAt: world.updatedAt }) });
    const saved = (await (await request(`/api/worlds/${id}?forEdit=1`)).json()).data;
    if (!isDeepStrictEqual(saved.schema, schema)) throw new Error(`${id}: saved schema differs from the intended presentation update.`);
    console.log(JSON.stringify({ id, changed, verified: true, backup }));
  } finally {
    if (world.editingLocked) await request(`/api/worlds/${id}/editing-lock`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ locked: true }) });
  }
}
