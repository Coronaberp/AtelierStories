/** Move the agent's authored status design into Visualizations while preserving card state. */
import { readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { installStatusLayoutFiles, upgradeStatusFiles, type RootComponent, type WorldDefinition } from "@yumina/engine";
import { bundleTSX } from "../packages/app/src/features/studio/lib/tsx-bundler";
import { COMPILED_FORMAT_VERSION, hashRootFiles } from "../packages/app/src/features/studio/lib/compiled-format";

const ids = process.argv.slice(2);
if (!ids.length || ids.some(id => !/^[\da-f-]{36}$/i.test(id))) throw new Error("Pass owned local card UUIDs.");
const base = "http://127.0.0.1:3000";
const login = await fetch(base + "/api/local-auth/sign-in", { method: "POST", headers: { Origin: base, "Content-Type": "application/json" }, body: "{}" });
if (!login.ok) throw new Error("Local sign-in failed.");
const cookie = login.headers.getSetCookie().map(value => value.split(";")[0]).join("; ");
async function request(path: string, options: RequestInit = {}) {
  const response = await fetch(base + path, { ...options, headers: { Cookie: cookie, Origin: base, ...options.headers } });
  if (!response.ok) throw new Error(`Local request failed: ${response.status} ${path}`);
  return response;
}
const folder = new URL("../interfaces/vn/", import.meta.url);
const templates = Object.fromEntries(["status-data.ts", "status-view.tsx", "status-sheet.tsx", "status-layout.tsx", "status-gauge.tsx", "status-widgets.tsx"].map(name => [name, readFileSync(new URL(name, folder), "utf8")]));
for (const id of ids) {
  const world = (await (await request(`/api/worlds/${id}?forEdit=1`)).json()).data;
  const schema: WorldDefinition = structuredClone(world.schema);
  const changed: string[] = [];
  function repair(root: RootComponent, label: string): RootComponent {
    if (!root.files["passages.ts"] || !root.files["sprites.ts"] || !root.files["status-sheet.tsx"]) return root;
    let files = { ...root.files };
    const view = files["status-view.tsx"]!;
    if (view.includes("function RelationshipPips(") && view.includes("export function StatusView(")) {
      // Keep the authored signed relationship display, in the place the creator can edit it.
      if (files["status-layout.tsx"] && files["status-layout.tsx"] !== templates["status-layout.tsx"] && files["status-layout.tsx"] !== view.replace("export function StatusView(", "export default function StatusLayout(")) {
        throw new Error("The card already has a different authored layout; refusing to overwrite it.");
      }
      files["status-layout.tsx"] = view.replace("export function StatusView(", "export default function StatusLayout(");
      files["status-view.tsx"] = templates["status-view.tsx"]!;
    }
    files = installStatusLayoutFiles(upgradeStatusFiles(files, templates), templates);
    if (!files["status-sheet.tsx"]?.includes('from "./status-layout"') || !files["status-layout.tsx"]) throw new Error("Status layout is not connected.");
    if (isDeepStrictEqual(files, root.files)) return root;
    const result = bundleTSX({ files, entryFile: root.entryFile });
    if (result.error || !result.code) throw new Error(result.error || "Empty VN bundle.");
    changed.push(label);
    return { ...root, files, updatedAt: new Date().toISOString(), compiled: { code: result.code, filesHash: hashRootFiles(root.entryFile, files), compilerVersion: COMPILED_FORMAT_VERSION } };
  }
  if (schema.rootComponent) schema.rootComponent = repair(schema.rootComponent, "active VN");
  for (const [key, root] of Object.entries(schema.interfaceDrafts ?? {})) schema.interfaceDrafts![key] = repair(root, `saved ${key}`);
  const story = (value: WorldDefinition) => { const result = structuredClone(value); delete result.rootComponent; delete result.interfaceDrafts; return result; };
  if (!isDeepStrictEqual(story(world.schema), story(schema))) throw new Error("Unexpected gameplay change.");
  if (!changed.length) { console.log(JSON.stringify({ id, unchanged: true })); continue; }
  const backup = `/tmp/yumina-status-layout-backup-${id}-${Date.now()}.json`;
  writeFileSync(backup, JSON.stringify(world), { mode: 0o600 });
  await request(`/api/worlds/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ schema, baseUpdatedAt: world.updatedAt }) });
  const saved = (await (await request(`/api/worlds/${id}?forEdit=1`)).json()).data.schema;
  if (!isDeepStrictEqual(story(saved), story(world.schema)) || !isDeepStrictEqual(saved.rootComponent, schema.rootComponent) || !isDeepStrictEqual(saved.interfaceDrafts, schema.interfaceDrafts)) throw new Error("Saved repair differs from the intended card.");
  console.log(JSON.stringify({ id, changed, gameplayPreserved: true, backup }));
}
