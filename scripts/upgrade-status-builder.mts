/** Preserve authored designs/config while syncing known VN helpers and signed scales. */
import { writeFileSync } from "node:fs";
import { repairRelationshipLayout } from "./status-layout-repair.mjs";
import { isDeepStrictEqual } from "node:util";
import { upgradeStatusFiles, type RootComponent, type WorldDefinition } from "@yumina/engine";
import { bundleTSX } from "../packages/app/src/features/studio/lib/tsx-bundler";
import { COMPILED_FORMAT_VERSION, hashRootFiles } from "../packages/app/src/features/studio/lib/compiled-format";

const base = "http://127.0.0.1:3000";
const ids = process.argv.slice(2);
if (!ids.length || ids.some(id => !/^[\da-f-]{36}$/i.test(id))) throw new Error("Pass owned local card UUIDs.");
const login = await fetch(base + "/api/local-auth/sign-in", { method: "POST", headers: { Origin: base, "Content-Type": "application/json" }, body: "{}" });
if (!login.ok) throw new Error("Local sign-in failed.");
const cookie = login.headers.getSetCookie().map(value => value.split(";")[0]).join("; ");
async function request(path: string, init: RequestInit = {}) {
  const response = await fetch(base + path, { ...init, headers: { Cookie: cookie, Origin: base, ...init.headers } });
  if (!response.ok) throw new Error(`Local request failed: ${response.status}`);
  return response;
}

for (const id of ids) {
  const run = (await (await request(`/api/studio/${id}/agent/status`)).json()).data;
  if (run && ["running", "awaiting_approval", "awaiting_image"].includes(run.status)) throw new Error("The card agent is still active; retry after it finishes.");
  const world = (await (await request(`/api/worlds/${id}?forEdit=1`)).json()).data;
  const schema: WorldDefinition = structuredClone(world.schema);
  const changed: string[] = [];
  function update(root: RootComponent, label: string): RootComponent {
    if (!root.files["passages.ts"] || !root.files["status-sheet.tsx"]) return root;
    const files = { ...upgradeStatusFiles(root.files) };
    if (files["status-layout.tsx"]) files["status-layout.tsx"] = repairRelationshipLayout(files["status-layout.tsx"]);
    const result = bundleTSX({ entryFile: root.entryFile, files });
    if (result.error || !result.code) throw new Error(result.error ?? "Empty layout bundle.");
    changed.push(label);
    return { ...root, files, updatedAt: new Date().toISOString(), compiled: { code: result.code, filesHash: hashRootFiles(root.entryFile, files), compilerVersion: COMPILED_FORMAT_VERSION } };
  }
  if (schema.rootComponent) schema.rootComponent = update(schema.rootComponent, "active VN");
  for (const [key, root] of Object.entries(schema.interfaceDrafts ?? {})) schema.interfaceDrafts![key] = update(root, `saved ${key}`);
  if (!changed.length) continue;
  const story = (value: WorldDefinition) => { const copy = structuredClone(value); delete copy.rootComponent; delete copy.interfaceDrafts; return copy; };
  if (!isDeepStrictEqual(story(schema), story(world.schema))) throw new Error("Unexpected gameplay change.");
  const backup = `/tmp/yumina-status-builder-backup-${id}-${Date.now()}.json`;
  writeFileSync(backup, JSON.stringify(world), { mode: 0o600 });
  await request(`/api/worlds/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ schema, baseUpdatedAt: world.updatedAt }) });
  const saved = (await (await request(`/api/worlds/${id}?forEdit=1`)).json()).data.schema;
  if (!isDeepStrictEqual(saved, schema)) throw new Error("The saved card differs from its intended upgrade.");
  console.log(JSON.stringify({ id, changed, gameplayPreserved: true, backup }));
}
