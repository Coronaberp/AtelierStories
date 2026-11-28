/** Upgrade owned local cards and saved VN snapshots without replacing their UI. */
import { readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import type { RootComponent, WorldDefinition } from "@yumina/engine";
import { initialStatusConfig, installStatusVisualization, readStatusConfig, STATUS_CONFIG_FILE } from "../packages/app/src/features/editor/lib/status-visualizations";
import { bundleTSX } from "../packages/app/src/features/studio/lib/tsx-bundler";
import { COMPILED_FORMAT_VERSION, hashRootFiles } from "../packages/app/src/features/studio/lib/compiled-format";

const ids = process.argv.slice(2);
if (!ids.length || ids.some(id => !/^[\da-f-]{36}$/i.test(id))) throw new Error("Pass owned local world UUIDs.");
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
const templates = Object.fromEntries(["status-data.ts", "status-view.tsx", "status-sheet.tsx"].map(name => [name, readFileSync(new URL(name, folder), "utf8")]));
const isVn = (root?: RootComponent) => !!root?.files["passages.ts"] && !!root.files["sprites.ts"];
for (const id of ids) {
  const world = (await (await request(`/api/worlds/${id}?forEdit=1`)).json()).data;
  const schema: WorldDefinition = structuredClone(world.schema);
  const upgraded: string[] = [];
  const upgrade = (root: RootComponent, label: string): RootComponent => {
    if (!isVn(root)) return root;
    const config = root.files[STATUS_CONFIG_FILE] ? readStatusConfig(root.files[STATUS_CONFIG_FILE]) : initialStatusConfig(schema.variables);
    const files = installStatusVisualization(root, config, templates);
    if (isDeepStrictEqual(files, root.files)) return root;
    const entry = root.files["__user-root.tsx"] ? "__user-root.tsx" : root.entryFile;
    for (const [name, source] of Object.entries(root.files)) if (name !== entry && name !== STATUS_CONFIG_FILE && name !== "styles.ts" && files[name] !== source) throw new Error(`Unexpected change to ${name}`);
    const result = bundleTSX({ files, entryFile: root.entryFile });
    if (result.error || !result.code) throw new Error(result.error || "Empty VN bundle");
    upgraded.push(label);
    return { ...root, files, updatedAt: new Date().toISOString(), compiled: { code: result.code, filesHash: hashRootFiles(root.entryFile, files), compilerVersion: COMPILED_FORMAT_VERSION } };
  };
  if (schema.rootComponent) schema.rootComponent = upgrade(schema.rootComponent, "active VN");
  for (const [key, root] of Object.entries(schema.interfaceDrafts ?? {})) schema.interfaceDrafts![key] = upgrade(root, `saved ${key}`);
  if (!upgraded.length) { console.log(JSON.stringify({ id, unchanged: true })); continue; }
  const before = structuredClone(world.schema), after = structuredClone(schema);
  delete before.rootComponent; delete before.interfaceDrafts; delete after.rootComponent; delete after.interfaceDrafts;
  if (!isDeepStrictEqual(before, after)) throw new Error("Unexpected story change");
  const backup = `/tmp/yumina-status-backup-${id}-${Date.now()}.json`;
  writeFileSync(backup, JSON.stringify(world), { mode: 0o600 });
  await request(`/api/worlds/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ schema, baseUpdatedAt: world.updatedAt }) });
  const verified = (await (await request(`/api/worlds/${id}?forEdit=1`)).json()).data.schema;
  if (!isDeepStrictEqual(verified.rootComponent, schema.rootComponent) || !isDeepStrictEqual(verified.interfaceDrafts, schema.interfaceDrafts)) throw new Error("Saved VN differs from upgrade");
  const verifiedStory = structuredClone(verified); delete verifiedStory.rootComponent; delete verifiedStory.interfaceDrafts;
  if (!isDeepStrictEqual(before, verifiedStory)) throw new Error("Saved story changed");
  console.log(JSON.stringify({ id, name: world.name, upgraded, storyUnchanged: true, backup }));
}
