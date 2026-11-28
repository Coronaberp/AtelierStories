/** Replace only the recognized default log; preserve custom code and card data. */
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {bundleTSX} from '../packages/app/src/features/studio/lib/tsx-bundler';
import {hashRootFiles,COMPILED_FORMAT_VERSION} from '../packages/app/src/features/studio/lib/compiled-format';
const require=createRequire(new URL('../packages/server/package.json',import.meta.url));require('dotenv').config({path:new URL('../.env',import.meta.url).pathname,quiet:true});
const apply=process.argv.includes('--apply'),id=process.argv.find(arg=>/^[\da-f-]{36}$/i.test(arg));
if(!id)throw new Error('Pass the exact world UUID and optional --apply');
const source=readFileSync(new URL('../interfaces/vn/index.tsx',import.meta.url),'utf8');
const extract=(value:string)=>{const a=value.indexOf('function DialogueLog('),b=value.indexOf('\nfunction Menu(',a);return a>=0&&b>a?{a,b,text:value.slice(a,b).trimEnd()}:null;};
const replacement=extract(source);if(!replacement)throw new Error('Canonical log not found');
const client=new(require('pg').Client)({connectionString:process.env.DATABASE_URL});await client.connect();
try{
 const row=(await client.query('SELECT id,creator_id,schema,editing_locked,updated_at::text AS revision FROM worlds WHERE id=$1',[id])).rows[0];
 if(!row)throw new Error('Card not found');
 const schema=structuredClone(row.schema),root=schema.rootComponent;
 const old=extract(root?.files?.['index.tsx']||'');if(!old)throw new Error('No recognized VN log');
 if(old.text===replacement.text){console.log(JSON.stringify({id,unchanged:true}));process.exit();}
 if(createHash('sha256').update(old.text).digest('hex')!=='a52e50c84b169d046cabc92a9cdb33518667de6346ea6e8f9c467337bb0c4163')throw new Error('Custom log preserved; default replacement does not match');
 const files={...root.files,'index.tsx':root.files['index.tsx'].slice(0,old.a)+replacement.text+'\n'+root.files['index.tsx'].slice(old.b)};
 const compiled=bundleTSX({files,entryFile:root.entryFile});if(compiled.error||!compiled.code)throw new Error(compiled.error||'Empty compiled log');
 schema.rootComponent={...root,files,updatedAt:new Date().toISOString(),compiled:{code:compiled.code,filesHash:hashRootFiles(root.entryFile,files),compilerVersion:COMPILED_FORMAT_VERSION}};
 const before={...row.schema},after={...schema};delete before.rootComponent;delete after.rootComponent;
 if(!isDeepStrictEqual(before,after))throw new Error('Unexpected card data change');
 if(!apply){console.log(JSON.stringify({id,compiled:true,customCodePreserved:true}));process.exit();}
 const directory=new URL('../output/vn-lazy-log-deployment/',import.meta.url).pathname;mkdirSync(directory,{recursive:true,mode:0o700});const backup=directory+id+'-'+Date.now()+'.json';writeFileSync(backup,JSON.stringify(row),{mode:0o600});
 const saved=await client.query('UPDATE worlds SET schema=$1,updated_at=now() WHERE id=$2 AND creator_id=$3 AND updated_at::text=$4 RETURNING schema,editing_locked',[schema,id,row.creator_id,row.revision]);
 if(saved.rowCount!==1||!isDeepStrictEqual(saved.rows[0].schema,schema)||saved.rows[0].editing_locked!==row.editing_locked)throw new Error('Concurrent change or saved card mismatch');
 console.log(JSON.stringify({id,deployed:true,customCodePreserved:true,locksPreserved:true,backup}));
}finally{await client.end();}
