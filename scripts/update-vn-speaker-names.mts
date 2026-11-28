/** Narrow owned-card fix: full stage names, existing abbreviated log names. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isDeepStrictEqual } from 'node:util';
import pg from 'pg';
import { bundleTSX } from '../packages/app/src/features/studio/lib/tsx-bundler';
import { hashRootFiles, COMPILED_FORMAT_VERSION } from '../packages/app/src/features/studio/lib/compiled-format';

createRequire(new URL('../packages/server/package.json', import.meta.url))('dotenv').config({path:new URL('../.env',import.meta.url).pathname,quiet:true});
const args=process.argv.slice(2), apply=args.includes('--apply'), owner=args.find(a=>a.startsWith('--owner='))?.slice(8), ids=args.filter(a=>!a.startsWith('--'));
if(!owner||!ids.length||ids.some(id=>!/^\w{8}-[\da-f-]{27}$/i.test(id)))throw Error('Pass an explicit owner and world UUIDs');
const helper=readFileSync(new URL('../interfaces/vn/speaker-name.tsx',import.meta.url),'utf8');
function fix(root:any) {
  if(!root?.files?.['speaker-name.tsx'])return root;
  const files={...root.files};
  for(const [name,source]of Object.entries<string>(files))if(source.includes('<SpeakerName')&&source.includes('className="vn-name"'))files[name]=source.replace('className="vn-name" />','className="vn-name" truncate={false} />');
  files['speaker-name.tsx']=helper;
  if(isDeepStrictEqual(files,root.files))return root;
  const result=bundleTSX({files,entryFile:root.entryFile});if(result.error||!result.code)throw Error(result.error||'Empty compiled card');
  return {...root,files,updatedAt:new Date().toISOString(),compiled:{code:result.code,filesHash:hashRootFiles(root.entryFile,files),compilerVersion:COMPILED_FORMAT_VERSION}};
}
const client=new pg.Client({connectionString:process.env.DATABASE_URL});await client.connect();
try {
  const rows=(await client.query('SELECT id,name,schema,creator_id,editing_locked,updated_at::text AS revision FROM worlds WHERE id=ANY($1) AND creator_id=$2',[ids,owner])).rows;
  if(rows.length!==ids.length)throw Error('Worlds missing or not owned by requested account');
  for(const row of rows) {
    const schema=structuredClone(row.schema), changed=[];
    const active=fix(schema.rootComponent);if(active!==schema.rootComponent){schema.rootComponent=active;changed.push('active');}
    for(const [key,root]of Object.entries(schema.interfaceDrafts||{})){const next=fix(root);if(next!==root){schema.interfaceDrafts[key]=next;changed.push(key);}}
    if(!changed.length){console.log(JSON.stringify({id:row.id,unchanged:true}));continue;}
    if(!apply){console.log(JSON.stringify({id:row.id,planned:changed,compiled:true}));continue;}
    if(row.editing_locked&&!args.includes('--include-locked'))throw Error('Explicitly include locked examples');
    const backup=`/tmp/yumina-speaker-name-card-backups/${row.id}-${Date.now()}.json`;mkdirSync('/tmp/yumina-speaker-name-card-backups',{recursive:true,mode:0o700});writeFileSync(backup,JSON.stringify(row),{mode:0o600});
    const saved=await client.query('UPDATE worlds SET schema=$1,updated_at=now() WHERE id=$2 AND creator_id=$3 AND updated_at::text=$4 RETURNING schema,editing_locked',[schema,row.id,owner,row.revision]);
    if(saved.rowCount!==1)throw Error('Card changed during compile; retry');
    if(!isDeepStrictEqual(saved.rows[0].schema,schema)||saved.rows[0].editing_locked!==row.editing_locked)throw Error('Saved card verification failed');
    console.log(JSON.stringify({id:row.id,changed,verified:true,locksPreserved:true,backup}));
  }
}finally{await client.end();}
