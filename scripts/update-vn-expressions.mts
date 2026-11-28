/** Install only the shared six-expression mapping in an owned local VN card.
 * Keeps its authored art and other UI files, and backs up the previous world. */
import { readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { bundleTSX } from "../packages/app/src/features/studio/lib/tsx-bundler";
import { hashRootFiles, COMPILED_FORMAT_VERSION } from "../packages/app/src/features/studio/lib/compiled-format";

const worldId = process.argv[2];
if (!/^[\da-f-]{36}$/i.test(worldId || "")) throw new Error("Pass the target local world UUID");
const base = "http://127.0.0.1:3000";
const login = await fetch(base + "/api/local-auth/sign-in", { method: "POST", headers: { "Content-Type": "application/json", Origin: base }, body: "{}" });
if (!login.ok) throw new Error(`Local sign-in failed: ${login.status}`);
const cookie = login.headers.getSetCookie().map(value => value.split(";")[0]).join("; ");
async function request(path: string, options: RequestInit = {}) {
  const response = await fetch(base + path, { ...options, headers: { Cookie: cookie, Origin: base, ...options.headers } });
  if (!response.ok) throw new Error(`Local request ${path} failed: ${response.status}`);
  return response;
}
function replaceOnce(source: string, before: string, after: string): string {
  if (source.includes(after)) return source;
  if (source.split(before).length !== 2) throw new Error("Unrecognized VN loader; refusing to replace custom code");
  return source.replace(before, after);
}
const world = (await (await request(`/api/worlds/${worldId}?forEdit=1`)).json()).data;
const root = world.schema.rootComponent;
if (root?.interfaceId !== "vn" || !root.files?.["sprites.ts"] || !root.files?.["passages.ts"]) throw new Error("Expected an authored VN interface");
const files = { ...root.files };
const expressionSource = readFileSync(new URL("../interfaces/vn/expressions.ts", import.meta.url), "utf8");
if (files["expressions.ts"] && files["expressions.ts"] !== expressionSource) throw new Error("Existing custom expressions.ts; refusing to overwrite it");
files["expressions.ts"] = expressionSource;
const dependency = 'import { normalizeSpriteExpression } from "./expressions";\n';
for (const name of ["sprites.ts", "passages.ts"]) {
  if (!files[name].includes(dependency.trim())) files[name] = dependency + files[name];
}
files["sprites.ts"] = replaceOnce(files["sprites.ts"],
  'const emotion = line.emotion || api.variables?.[`${line.name.toLowerCase()}-emotion`] || "normal";',
  'const emotion = normalizeSpriteExpression(line.emotion || api.variables?.[`${line.name.toLowerCase()}-emotion`]);');
files["sprites.ts"] = replaceOnce(files["sprites.ts"],
  '{ ...character, src: spriteFor(api, character) }',
  '{ ...character, emotion: normalizeSpriteExpression(character.emotion || api.variables?.[`${character.name.toLowerCase()}-emotion`]), src: spriteFor(api, character) }');
if (files["passages.ts"].includes('emotion = match[3].trim().toLowerCase();')) {
  files["passages.ts"] = replaceOnce(files["passages.ts"], 'emotion = match[3].trim().toLowerCase();', 'emotion = normalizeSpriteExpression(match[3].trim());');
} else if (!files["passages.ts"].includes('emotion = normalizeSpriteExpression(match[3].trim());')) {
  files["passages.ts"] = replaceOnce(files["passages.ts"], 'emotion = fields[0].toLowerCase() || "normal";', 'emotion = normalizeSpriteExpression(fields[0]);');
}
files["passages.ts"] = replaceOnce(files["passages.ts"], 'segment.emotion || "normal"', 'normalizeSpriteExpression(segment.emotion)');
const result = bundleTSX({ files, entryFile: root.entryFile });
if (result.error || !result.code) throw new Error(result.error || "Empty VN bundle");
if (isDeepStrictEqual(files, root.files)) { console.log(JSON.stringify({ applied: false, reason: "Already current", worldId })); process.exit(0); }
const backup = `/tmp/yumina-vn-expressions-backup-${worldId}-${Date.now()}.json`;
writeFileSync(backup, JSON.stringify(world), { mode: 0o600 });
const schema = structuredClone(world.schema);
schema.rootComponent = { ...root, files, updatedAt: new Date().toISOString(), compiled: { code: result.code, filesHash: hashRootFiles(root.entryFile, files), compilerVersion: COMPILED_FORMAT_VERSION } };
await request(`/api/worlds/${worldId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ schema, baseUpdatedAt: world.updatedAt }) });
const verified = (await (await request(`/api/worlds/${worldId}?forEdit=1`)).json()).data;
if (!isDeepStrictEqual(verified.schema.rootComponent.files, files)) throw new Error("Saved VN files differ from the intended update; inspect backup");
const before = structuredClone(world.schema); delete before.rootComponent;
const after = structuredClone(verified.schema); delete after.rootComponent;
if (!isDeepStrictEqual(before, after)) throw new Error("Unexpected change outside the presentation; inspect backup");
console.log(JSON.stringify({ applied: true, worldId, changedFiles: ["expressions.ts", "sprites.ts", "passages.ts"], backup, otherSchemaPreserved: true }));
