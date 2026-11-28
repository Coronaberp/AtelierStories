/** Compare live cards and native checkpoints with the private pre-upgrade backup. */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isDeepStrictEqual } from 'node:util';
import { upgradeVnSpriteFiles } from '../packages/engine/src/world/vn-sprite-runtime-upgrade';
import { readVnSpriteConfig, writeVnSpriteConfig } from '../packages/engine/src/world/vn-assets';
import { hashRootFiles } from '../packages/app/src/features/studio/lib/compiled-format';

const backupDir = process.argv.find(value => value.startsWith('--backup-dir='))?.slice(13);
if (!backupDir?.startsWith('/')) throw Error('Pass --backup-dir=ABSOLUTE_PRIVATE_DIRECTORY');
const baseline = JSON.parse(readFileSync(`${backupDir}/database-before.json`, 'utf8'));
const manifest = JSON.parse(readFileSync(`${backupDir}/v1-manifest.json`, 'utf8'));
const require = createRequire(new URL('../packages/server/package.json', import.meta.url));
const { parse } = require('dotenv'), { Client } = require('pg');
const db = new Client({ connectionString: parse(readFileSync(new URL('../.env', import.meta.url))).DATABASE_URL });
const json = (value: any) => JSON.parse(JSON.stringify(value));
const equal = (actual: any, expected: any, label: string) => {
  if (!isDeepStrictEqual(json(actual), json(expected))) throw Error(label);
};
const without = (value: any, keys: string[]) => Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));

try {
  await db.connect();
  const current = (await db.query('SELECT * FROM worlds ORDER BY id')).rows;
  const versions = (await db.query('SELECT * FROM world_versions')).rows;
  equal(current.map((world: any) => world.id).sort(), baseline.worlds.map((world: any) => world.id).sort(), 'Card IDs changed');
  const cards = [];
  let interfaces = 0;
  for (const before of baseline.worlds) {
    const after = current.find((world: any) => world.id === before.id);
    equal(without(after, ['schema', 'updated_at', 'custom_ui_loc']), without(before, ['schema', 'updated_at', 'custom_ui_loc']), 'Card metadata changed: ' + before.name);
    equal(without(after.schema, ['rootComponent', 'interfaceDrafts']), without(before.schema, ['rootComponent', 'interfaceDrafts']), 'Authored story/settings changed: ' + before.name);
    equal(Object.keys(after.schema.interfaceDrafts ?? {}).sort(), Object.keys(before.schema.interfaceDrafts ?? {}).sort(), 'Saved interface keys changed');
    const roots = [['active', before.schema.rootComponent, after.schema.rootComponent], ...Object.keys(before.schema.interfaceDrafts ?? {}).map(key => [key, before.schema.interfaceDrafts[key], after.schema.interfaceDrafts[key]])];
    for (const [label, oldRoot, newRoot] of roots) {
      if (!oldRoot?.files?.['sprites.ts'] || !oldRoot.files['passages.ts']) {
        equal(newRoot, oldRoot, 'Unrelated interface changed: ' + label);
        continue;
      }
      let expected = upgradeVnSpriteFiles(oldRoot.files);
      expected = { ...expected, 'sprites.ts': writeVnSpriteConfig(expected['sprites.ts'], readVnSpriteConfig(expected['sprites.ts'])) };
      equal(newRoot.files, expected, 'Unexpected source edit: ' + before.name + ' / ' + label);
      equal(without(newRoot, ['files', 'compiled', 'updatedAt']), without(oldRoot, ['files', 'compiled', 'updatedAt']), 'Authored interface properties changed');
      equal(newRoot.compiled.filesHash, hashRootFiles(newRoot.entryFile, newRoot.files), 'Saved bundle is stale');
      interfaces++;
    }
    const v1 = versions.find((version: any) => version.id === manifest.find((entry: any) => entry.worldId === before.id)?.versionId);
    if (!v1 || v1.name !== 'V1' || v1.world_id !== before.id) throw Error('Missing V1 checkpoint');
    equal(v1.schema, { ...before.schema, name: before.name }, 'V1 differs from original card');
    const updated = versions.filter((version: any) => version.world_id === before.id && version.name === 'V1_System');
    if (updated.length !== 1) throw Error('Expected one V1_System checkpoint per card');
    equal(updated[0].schema, { ...after.schema, name: after.name }, 'V1_System differs from current card');
    cards.push({ id: after.id, name: after.name, sameCard: true, customContentPreserved: true, metadataAndLockPreserved: true, originalV1Matches: true, updatedV1SystemMatches: true });
  }
  for (const old of baseline.versions) equal(versions.find((version: any) => version.id === old.id), old, 'Existing version history changed');
  equal((await db.query('SELECT * FROM world_pending_edits')).rows, baseline.pending, 'Pending drafts changed');
  equal((await db.query('SELECT * FROM user_custom_ui_presets')).rows, baseline.presets, 'Saved UI presets changed');
  const qaSessions = (await db.query("SELECT count(*)::int AS count FROM session WHERE user_agent='Yumina sprite UI verification'")).rows[0].count;
  if (qaSessions) throw Error('Temporary browser sessions remain');
  const report = { at: new Date().toISOString(), cards, vnInterfaces: interfaces, oldHistoryPreserved: true, pendingDraftsPreserved: true, uiPresetsPreserved: true, temporaryBrowserSessions: 0, databaseWrites: 0 };
  writeFileSync(`${backupDir}/migration/preservation-verified.json`, JSON.stringify(report, null, 2), { mode: 0o600 });
  console.log(JSON.stringify(report));
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Preservation verification failed');
  process.exitCode = 1;
} finally {
  await db.end();
}
