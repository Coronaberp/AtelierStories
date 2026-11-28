/** Narrow in-place VN sprite upgrade. Default: compile/verify only; --apply commits
 * all changed cards and named V1_System versions in one local DB transaction. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID, createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { bundleTSX } from '../packages/app/src/features/studio/lib/tsx-bundler';
import { hashRootFiles, COMPILED_FORMAT_VERSION } from '../packages/app/src/features/studio/lib/compiled-format';
import { upgradeVnSpriteFiles } from '../packages/engine/src/world/vn-sprite-runtime-upgrade';
import { readVnSpriteConfig, writeVnSpriteConfig, readVnSpriteSets, readVnNpcSpritePools, readVnNpcDefaultSpritePools, readVnNpcDefaults } from '../packages/engine/src/world/vn-assets';
const require=createRequire(new URL('../packages/server/package.json',import.meta.url));
const {parse}=require('dotenv'), {Client}=require('pg');
const apply=process.argv.includes('--apply');
const backupDir=process.argv.find(x=>x.startsWith('--backup-dir='))?.slice(13);
if(!backupDir?.startsWith('/'))throw new Error('Pass --backup-dir=ABSOLUTE_PRIVATE_DIRECTORY containing database-before.json and v1-manifest.json');
const baseline=JSON.parse(readFileSync(backupDir+'/database-before.json','utf8'));
const v1=JSON.parse(readFileSync(backupDir+'/v1-manifest.json','utf8'));
const client=new Client({connectionString:parse(readFileSync(new URL('../.env',import.meta.url))).DATABASE_URL});
const reports:any[]=[];
const allowed=new Set(['sprites.ts','expressions.ts','passages.ts','presentation-markup.ts','character-viewer.tsx']);
function outsideRoots(schema:any){const copy=structuredClone(schema);delete copy.rootComponent;delete copy.interfaceDrafts;return copy;}
function upgrade(root:any,label:string,changes:any[]){
 if(!root?.files?.['sprites.ts'] || !root.files['passages.ts'])return root;
 const before=root.files as Record<string,string>;
 let files=upgradeVnSpriteFiles(before);
 files={...files,'sprites.ts':writeVnSpriteConfig(files['sprites.ts']!,readVnSpriteConfig(files['sprites.ts']!))};
 for(const name of Object.keys(before))if(!(name in files))throw new Error(`Source removed: ${name}`);
 for(const name of new Set([...Object.keys(before),...Object.keys(files)]))if(before[name]!==files[name]&&!allowed.has(name))throw new Error(`Unexpected helper change: ${name}`);
 if(!isDeepStrictEqual(readVnSpriteSets(before['sprites.ts']!),readVnSpriteSets(files['sprites.ts']!)))throw new Error('An existing sprite assignment changed');
 for(const read of [readVnNpcSpritePools,readVnNpcDefaults,(s:string)=>readVnNpcDefaultSpritePools(s,'a'),(s:string)=>readVnNpcDefaultSpritePools(s,'b')])if(!isDeepStrictEqual(read(before['sprites.ts']!),read(files['sprites.ts']!)))throw new Error('An NPC configuration changed');
 if(isDeepStrictEqual(before,files))return root;
 const again=upgradeVnSpriteFiles(files); if(!isDeepStrictEqual(again,files))throw new Error('Upgrade is not idempotent');
 const result=bundleTSX({files,entryFile:root.entryFile});
 if(result.error||!result.code)throw new Error(`Cannot compile ${label}: ${result.error}`);
 changes.push({interface:label,files:Object.keys(files).filter(k=>files[k]!==before[k]),assignmentsPreserved:true,unrelatedFilesPreserved:true,compiled:true});
 return {...root,files,updatedAt:new Date().toISOString(),compiled:{code:result.code,filesHash:hashRootFiles(root.entryFile,files),compilerVersion:COMPILED_FORMAT_VERSION}};
}
try{
 await client.connect();
 const worlds=(await client.query('SELECT *,updated_at::text AS revision FROM worlds ORDER BY id')).rows;
 if(worlds.length!==v1.length||worlds.some((w:any)=>!v1.some((v:any)=>v.worldId===w.id)))throw new Error('Card inventory changed since V1; create a baseline for new cards first.');
 const checkpoints=(await client.query("SELECT * FROM world_versions WHERE name='V1' ORDER BY created_at")).rows;
 for(const w of baseline.worlds){const version=checkpoints.find((v:any)=>v.id===v1.find((x:any)=>x.worldId===w.id)?.versionId);if(!version||!isDeepStrictEqual(version.schema,{...w.schema,name:w.name}))throw new Error('V1 baseline verification failed');}
 const pending=(await client.query('SELECT * FROM world_pending_edits')).rows;
 if(pending.length)throw new Error('Pending drafts appeared since baseline; review draft materials before applying.');
 const alreadyVersioned=!!(await client.query("SELECT id FROM world_versions WHERE name='V1_System' LIMIT 1")).rowCount;
 const proposed=worlds.map((w:any)=>{
  const schema=structuredClone(w.schema),changes:any[]=[];
  schema.rootComponent=upgrade(schema.rootComponent,'active',changes);
  if(schema.rootComponent===undefined)delete schema.rootComponent;
  for(const[key,r]of Object.entries(schema.interfaceDrafts??{}))schema.interfaceDrafts[key]=upgrade(r,`saved ${key}`,changes);
  if(!isDeepStrictEqual(outsideRoots(schema),outsideRoots(w.schema)))throw new Error('Authored story/settings changed');
  for(const[key,r]of Object.entries(w.schema.interfaceDrafts??{}))if(!isDeepStrictEqual(r,schema.interfaceDrafts[key])&&!changes.some(x=>x.interface===`saved ${key}`))throw new Error('Unrelated saved interface changed');
  const report={worldId:w.id,name:w.name,interfaces:changes,customStoryAndSettingsPreserved:true,lockPreserved:true};reports.push(report);
  return {...w,nextSchema:schema,changed:!isDeepStrictEqual(schema,w.schema)};
 });
 mkdirSync(backupDir+'/migration',{recursive:true,mode:0o700});
 writeFileSync(backupDir+'/migration/preview.json',JSON.stringify(reports,null,2),{mode:0o600});
 if(alreadyVersioned && proposed.some((w:any)=>w.changed))throw new Error("V1_System exists but migration would make new changes; review before versioning again.");
 if(!apply || alreadyVersioned){console.log(JSON.stringify({dryRun:!apply,alreadyVersioned,noOp:proposed.every((w:any)=>!w.changed),cards:reports}));}
 else{
  writeFileSync(backupDir+`/migration/before-apply-${Date.now()}.json`,JSON.stringify(worlds),{mode:0o600,flag:'wx'});
  await client.query('BEGIN');
  for(const w of proposed){
   const fresh=(await client.query('SELECT *,updated_at::text AS revision FROM worlds WHERE id=$1 FOR UPDATE',[w.id])).rows[0];
   if(!fresh||fresh.revision!==w.revision||!isDeepStrictEqual(fresh.schema,w.schema))throw new Error('A card changed while compiling. No cards were updated; retry from fresh state.');
   if(w.changed)await client.query('UPDATE worlds SET schema=$1,updated_at=now() WHERE id=$2',[w.nextSchema,w.id]);
   await client.query('INSERT INTO world_versions(id,world_id,created_by,name,note,schema,source,thumbnail_url,age_rating) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[randomUUID(),w.id,w.creator_id,'V1_System','Sprite system update. Same card; custom story, UI, settings and image assignments preserved.',{...w.nextSchema,name:w.name},'manual',w.thumbnail_url,w.age_rating??'all']);
   const saved=(await client.query('SELECT * FROM worlds WHERE id=$1',[w.id])).rows[0];
   const expectedLoc=Object.values(w.nextSchema.rootComponent?.files??{}).reduce((sum:number,value:any)=>sum+String(value).split("\n").length,0);
   if(w.changed && saved.custom_ui_loc!==expectedLoc)throw new Error("Derived source line count does not match the updated source.");
   const comparable=(v:any)=>{const c={...v};delete c.schema;delete c.updated_at;delete c.custom_ui_loc;delete c.revision;delete c.nextSchema;delete c.changed;return c;};
   if(!isDeepStrictEqual(saved.schema,w.nextSchema)||!isDeepStrictEqual(comparable(saved),comparable(w)))throw new Error('Saved preservation check failed: '+JSON.stringify({schemaMatches:isDeepStrictEqual(saved.schema,w.nextSchema),metadataKeys:Object.keys(comparable(saved)).filter(k=>!isDeepStrictEqual(comparable(saved)[k],comparable(w)[k]))}));
  }
  if((await client.query("SELECT count(*)::int AS n FROM world_versions WHERE name='V1_System'")).rows[0].n!==proposed.length)throw new Error('Final checkpoint count failed');
  await client.query('COMMIT');
  writeFileSync(backupDir+'/migration/applied.json',JSON.stringify({at:new Date().toISOString(),cards:reports},null,2),{mode:0o600});
  console.log(JSON.stringify({applied:true,version:'V1_System',cards:reports}));
 }
}catch(error){try{await client.query('ROLLBACK');}catch{} console.error(error instanceof Error?error.message:'Migration failed');process.exitCode=1;}finally{await client.end();}
