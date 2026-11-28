/** Update only the known default Route button, retaining every other card byte. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isDeepStrictEqual } from 'node:util';
import { bundleTSX } from '../packages/app/src/features/studio/lib/tsx-bundler';
import { hashRootFiles, COMPILED_FORMAT_VERSION } from '../packages/app/src/features/studio/lib/compiled-format';
const require = createRequire(new URL('../packages/server/package.json', import.meta.url));
require('dotenv').config({ path: new URL('../.env', import.meta.url).pathname, quiet: true });
const apply = process.argv.includes('--apply');
const old = '{!!routes.length && <Control name="Route" onClick={() => { setAuto(false); setPanel("routes"); }} />}';
const source = readFileSync(new URL('../interfaces/vn/index.tsx', import.meta.url), 'utf8');
const replacement = source.split('\n').find(line => line.includes('<Control name="Route"'))?.trim();
if (!replacement?.includes('api.openStoryRoutes')) throw new Error('Canonical shared route button is missing');
const client = new (require('pg').Client)({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  const rows = (await client.query("SELECT id,creator_id,schema,editing_locked,updated_at::text AS revision FROM worlds WHERE schema->'rootComponent'->'files'->>'index.tsx' LIKE '%<Control name=\"Route\"%'")).rows;
  const results = [];
  for (const row of rows) {
    const schema = structuredClone(row.schema), root = schema.rootComponent, text = root.files['index.tsx'];
    if (!text.includes(old)) { results.push({ id: row.id, skipped: 'custom-or-current' }); continue; }
    if (text.split(old).length !== 2) throw new Error(`Ambiguous default Route button: ${row.id}`);
    const files = { ...root.files, 'index.tsx': text.replace(old, replacement) };
    const compiled = bundleTSX({ files, entryFile: root.entryFile });
    if (compiled.error || !compiled.code) throw new Error(`Route button compile failed: ${row.id}`);
    schema.rootComponent = { ...root, files, updatedAt: new Date().toISOString(), compiled: { code: compiled.code, filesHash: hashRootFiles(root.entryFile, files), compilerVersion: COMPILED_FORMAT_VERSION } };
    const { rootComponent: beforeRoot, ...before } = row.schema;
    const { rootComponent: afterRoot, ...after } = schema;
    if (!isDeepStrictEqual(before, after) || text !== files['index.tsx'].replace(replacement, old)) throw new Error('Unexpected card modification');
    if (apply) {
      const directory = new URL('../output/vn-routes-picker-deployment/', import.meta.url).pathname;
      mkdirSync(directory, { recursive: true, mode: 0o700 });
      writeFileSync(`${directory}${row.id}-${Date.now()}.json`, JSON.stringify(row), { mode: 0o600, flag: 'wx' });
      const saved = await client.query('UPDATE worlds SET schema=$1,updated_at=now() WHERE id=$2 AND creator_id=$3 AND updated_at::text=$4 RETURNING schema,editing_locked', [schema, row.id, row.creator_id, row.revision]);
      if (saved.rowCount !== 1 || !isDeepStrictEqual(saved.rows[0].schema, schema) || saved.rows[0].editing_locked !== row.editing_locked) throw new Error('Concurrent card change or saved mismatch');
    }
    results.push({ id: row.id, applied: apply, compiled: true, otherSourceAndDataPreserved: true });
  }
  console.log(JSON.stringify({ apply, results }, null, 2));
} finally { await client.end(); }
