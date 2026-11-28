/** Narrow owned-card upgrade; defaults to a compiled dry run with no writes. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import pg from 'pg';
import { bundleTSX } from '../packages/app/src/features/studio/lib/tsx-bundler';
import { hashRootFiles, COMPILED_FORMAT_VERSION } from '../packages/app/src/features/studio/lib/compiled-format';
import { preserveVnAssetConfiguration, readVnAssetMap } from '../packages/engine/src/world/vn-assets';

const { config } = createRequire(new URL('../packages/server/package.json', import.meta.url))('dotenv');
config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });
const args = process.argv.slice(2), apply = args.includes('--apply');
const owner = args.find(arg => arg.startsWith('--owner='))?.slice(8);
const ids = args.filter(arg => !arg.startsWith('--'));
if (!owner || !ids.length || ids.some(id => !/^[\da-f-]{36}$/i.test(id))) throw new Error('Pass --owner=ACCOUNT_ID and explicit owned world UUIDs');
const folder = new URL('../interfaces/vn/', import.meta.url);
const template = readFileSync(new URL('index.tsx', folder), 'utf8');
const helperNames = ['persona-control.tsx', 'persona-choice-assistance.ts'];
const helpers = Object.fromEntries(helperNames.map(name => [name, readFileSync(new URL(name, folder), 'utf8')]));
function section(start: string, end: string) {
  const a = template.indexOf(start), b = template.indexOf(end, a + start.length);
  if (a < 0 || b < 0) throw new Error('Source VN section was not recognized');
  return template.slice(a, b);
}
const choose = section('  function choose(', '  function submitChoice(');
const pendingEffect = section('  React.useEffect(() => {\n    const request = playerSpriteRequest.current;', '\n\n  React.useEffect(');
const assistance = section('  async function assistChoice()', '  React.useEffect(');
const newLines = section('  const pendingPlayerLine =', '  const line = lines[index];');
const pendingHooks = section('  const [pendingPlayerSprite,', '  const [operationError,');
const draftHooks = section('  const [draftingChoice,', '  const [textSize,');

function upgrade(root: any) {
  if (!root?.files) return root;
  const entry = root.files['__user-root.tsx']?.includes('className="vn"') ? '__user-root.tsx' : root.entryFile;
  let source = root.files[entry];
  if (!source?.includes('className="vn"')) return root;
  if (!source.includes('function Menu({ api, onClose, setPanel, settings, onSetting, busy, run })')) throw new Error('Custom VN menu requires an explicit source review');
  if (!source.includes('usePersonaControl(api)')) {
    source = "import { usePersonaControl, PersonaControlSetting } from './persona-control';\nimport { draftPersonaChoice } from './persona-choice-assistance';\n" + source;
    source = source.replace('  const api = useYumina();', '  const api = useYumina();\n  const personaControl = usePersonaControl(api);');
    source = source.replace('            <label className="vn-setting">Music', '            <PersonaControlSetting api={api} control={settings.personaControl} busy={busy} />\n            <label className="vn-setting">Music');
    source = source.replace('settings={{ panel, textSize, autoDelay }}', 'settings={{ panel, textSize, autoDelay, personaControl }}');
    if (!source.includes('const [pendingPlayerSprite,')) source = source.replace('  const [operationError,', pendingHooks + '  const [operationError,');
    source = source.replace('  const [textSize,', draftHooks + '  const [textSize,');
    source = source.replace(/  const lines = segments.length[^\n]*\n  const index =[^\n]*\n/, newLines);
    if (!source.includes('pendingPlayerLine')) throw new Error('The VN passage selection was not recognized');
    source = source.replace(/(  const choiceReady =[^\n]*?)&& !loading/, '$1&& !pendingPlayerLine && !loading');
    source = source.replace(/(  const choices =[^\n]*?)&& !loading/, '$1&& !pendingPlayerLine && !loading');
    const pendingStart = source.indexOf('  React.useEffect(() => {\n    const request = playerSpriteRequest.current;');
    if (pendingStart >= 0) {
      const end = source.indexOf('\n\n  React.useEffect(', pendingStart);
      if (end < 0) throw new Error('The legacy player-sprite lifecycle was not recognized');
      source = source.slice(0, pendingStart) + pendingEffect + source.slice(end);
    } else source = source.replace('  React.useEffect(() => {\n    if (previousLatest.current', pendingEffect + '\n\n  React.useEffect(() => {\n    if (previousLatest.current');
    const a = source.indexOf('  function choose('), b = source.indexOf('  function submitChoice(', a);
    if (a < 0 || b < 0) throw new Error('The legacy choice submission was not recognized');
    source = source.slice(0, a) + choose + source.slice(b);
    source = source.replace('if (!draft.trim() || loading || api.readOnly) return;', 'if (!draft.trim() || loading || api.readOnly || draftingChoice || !personaControl.ready || personaControl.saving) return;');
    source = source.replace('setDraft(""); choose(text);', 'setDraft(""); choose(text, true);');
    const nextEffect = source.indexOf('  React.useEffect(', source.indexOf('  function submitChoice('));
    source = source.slice(0, nextEffect) + assistance + source.slice(nextEffect);
    source = source.replace(/(  const \[cast, finishSpriteExit\][^\n]*\n)/, '$1  draftContext.current = `${api.sessionId}:${panel}:${personaControl.mode}`;\n  React.useEffect(() => { ++draftRequest.current; setDraftingChoice(false); setDraftError(""); }, [api.sessionId, panel, personaControl.mode]);\n');
    const move = source.indexOf('  function movePage(direction)');
    const afterGuard = source.indexOf('    setAuto(false);', move) + '    setAuto(false);'.length;
    source = source.slice(0, afterGuard) + '\n    if (pendingPlayerLine) {\n      if (direction > 0 && lastMessage?.role === "assistant" && lastMessage.id !== playerSpriteRequest.current?.baseMessageId) {\n        playerSpriteRequest.current = null; setPendingPlayerSprite(null); setCursor({ turn: latestTurn, index: 0 });\n      }\n      return;\n    }' + source.slice(afterGuard);
    source = source.replace('(!end || !viewingLatest) && !loading && !error', '(!end || !viewingLatest || pendingPlayerLine) && !loading && !error');
    source = source.replace('disabled={api.readOnly} onClick={() => choose(choice)}', 'disabled={api.readOnly || !personaControl.ready || personaControl.saving} onClick={() => choose(choice)}');
    source = source.replace('disabled={api.readOnly || generatingChoices} onClick={() => setPanel("composer")}', 'disabled={api.readOnly || generatingChoices || !personaControl.ready || personaControl.saving} onClick={() => setPanel("composer")}');
    source = source.replace('<textarea id="vn-custom-response"', '<textarea disabled={draftingChoice} id="vn-custom-response"');
    source = source.replace('        <div className="vn-composer-actions"><button type="button" onClick={() => setPanel("")}>Cancel</button>', '        {personaControl.mode === "assisted" && <><p className="vn-assistance-note">Describe your intent or edit your response. Review the draft before sending.</p><button type="button" className="vn-draft-choice" onClick={assistChoice} disabled={!draft.trim() || draftingChoice || loading || api.readOnly}>{draftingChoice ? "Drafting…" : "Draft with AI"}</button></>}\n        {draftError && <p className="vn-choice-error" role="alert">{draftError}</p>}\n        <div className="vn-composer-actions"><button type="button" onClick={() => setPanel("")}>Cancel</button>');
    source = source.replace('disabled={!draft.trim() || loading || api.readOnly}>Send choice', 'disabled={!draft.trim() || loading || api.readOnly || draftingChoice || !personaControl.ready || personaControl.saving}>Send choice');
  }
  const files = { ...root.files, ...helpers, [entry]: source };
  if (!files['sprites.ts']?.includes('api.user?.sprites')) {
    const before = readVnAssetMap(files['sprites.ts'], 'sprites');
    files['sprites.ts'] = preserveVnAssetConfiguration(files['sprites.ts'], readFileSync(new URL('sprites.ts', folder), 'utf8'), 'sprites');
    if (!isDeepStrictEqual(before, readVnAssetMap(files['sprites.ts'], 'sprites'))) throw new Error('The sprite map changed unexpectedly');
    for (const name of ['expressions.ts', 'text-normalization.ts']) if (!files[name]) files[name] = readFileSync(new URL(name, folder), 'utf8');
  }
  if (isDeepStrictEqual(files, root.files)) return root;
  const built = bundleTSX({ files, entryFile: root.entryFile });
  if (built.error || !built.code) throw new Error(built.error || 'Empty compiled VN');
  return { ...root, files, updatedAt: new Date().toISOString(), compiled: { code: built.code, filesHash: hashRootFiles(root.entryFile, files), compilerVersion: COMPILED_FORMAT_VERSION } };
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  const rows = (await client.query('SELECT id,name,schema,creator_id,updated_at,updated_at::text AS revision,editing_locked FROM worlds WHERE id=ANY($1) AND creator_id=$2', [ids, owner])).rows;
  if (rows.length !== ids.length) throw new Error('One or more examples are missing or belong to a different account');
  for (const world of rows) {
    const schema = structuredClone(world.schema), changed: string[] = [];
    const active = upgrade(schema.rootComponent); if (active !== schema.rootComponent) { schema.rootComponent = active; changed.push('active VN'); }
    for (const [key, root] of Object.entries(schema.interfaceDrafts ?? {})) { const updated = upgrade(root); if (updated !== root) { schema.interfaceDrafts[key] = updated; changed.push(`saved ${key}`); } }
    if (!changed.length) { console.log(JSON.stringify({ id: world.id, unchanged: true })); continue; }
    const outside = (value: any) => { const copy = structuredClone(value); delete copy.rootComponent; delete copy.interfaceDrafts; return copy; };
    if (!isDeepStrictEqual(outside(schema), outside(world.schema))) throw new Error('Unexpected non-presentation change');
    if (!apply) { console.log(JSON.stringify({ id: world.id, name: world.name, planned: changed, compiled: true, locksPreserved: true })); continue; }
    if (world.editing_locked && !args.includes('--include-locked')) throw new Error('Explicitly include locked examples for this narrow upgrade');
    const backups = '/tmp/yumina-persona-control-card-backups'; mkdirSync(backups, { recursive: true, mode: 0o700 });
    const backup = join(backups, `${world.id}-${Date.now()}.json`); writeFileSync(backup, JSON.stringify(world), { mode: 0o600 });
    const result = await client.query('UPDATE worlds SET schema=$1,updated_at=now() WHERE id=$2 AND creator_id=$3 AND updated_at::text=$4 RETURNING schema,editing_locked', [schema, world.id, owner, world.revision]);
    if (result.rowCount !== 1) throw new Error('The example changed while compiling; retry from its latest source');
    if (!isDeepStrictEqual(result.rows[0].schema, schema) || result.rows[0].editing_locked !== world.editing_locked) throw new Error('Saved example verification failed');
    console.log(JSON.stringify({ id: world.id, name: world.name, changed, verified: true, locksPreserved: true, backup }));
  }
} finally { await client.end(); }
