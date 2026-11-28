/** Verify new tags against every saved VN helper without changing stored cards. */
import {readFileSync} from 'node:fs';import{createRequire}from'node:module';import{isDeepStrictEqual}from'node:util';
import{bundleAndCompile}from'../packages/app/src/features/studio/lib/tsx-bundler';
import{readVnSpriteConfig,addVnSpriteOption,assignVnSprite}from'../packages/engine/src/world/vn-assets';
const require=createRequire(new URL('../packages/server/package.json',import.meta.url)),{parse}=require('dotenv'),{Client}=require('pg');
const db=new Client({connectionString:parse(readFileSync(new URL('../.env',import.meta.url))).DATABASE_URL});
try{await db.connect();const worlds=(await db.query('SELECT id,name,schema FROM worlds ORDER BY id')).rows;let verified=0;
for(const w of worlds)for(const[label,root]of [['active',w.schema.rootComponent],...Object.entries(w.schema.interfaceDrafts??{})]as any){
 if(!root?.files?.['sprites.ts']||!root.files['passages.ts'])continue;
 let source=root.files['sprites.ts'];const config=readVnSpriteConfig(source);
 if(!config.types['qa-battle'])source=addVnSpriteOption(source,'types','QA Battle');
 if(!config.emotions.curious)source=addVnSpriteOption(source,'emotions','Curious');
 source=assignVnSprite(source,'SpriteProbe','normal','normal','@asset:probe-normal');
 source=assignVnSprite(source,'SpriteProbe','qa-battle','curious','@asset:probe-custom');
 const api={entries:[{name:'SpriteProbe',role:'character'}],variables:{},resolveAssetUrl:(ref:string)=>ref};
 const result=bundleAndCompile({files:{...root.files,'sprites.ts':source,'probe.tsx':`import {passages} from './passages';import {spriteFor} from './sprites';export default function Probe(){const api=useYumina();const line=passages(api.entries,'[SPEAKER:SpriteProbe:curious:qa-battle] "Hello."')[0];const old=passages(api.entries,'[SPEAKER:SpriteProbe:happy] "Old."')[0];const npc=passages(api.entries,'[SPEAKER:NPC:happy:male:merchant] "Welcome."')[0];return {emotion:line.emotion,type:line.spriteType,ref:spriteFor(api,line),oldRef:spriteFor(api,old),gender:npc.npcGender,npcId:npc.npcId};}`},entryFile:'probe.tsx'},()=>api);
 if(result.error||!result.Component)throw Error(w.name+': '+result.error);
 const output=(result.Component as any)();
 if(!isDeepStrictEqual(output,{emotion:'curious',type:'qa-battle',ref:'@asset:probe-custom',oldRef:'@asset:probe-normal',gender:'male',npcId:'merchant'}))throw Error(w.name+': saved runtime probe failed '+JSON.stringify(output));
 console.log(JSON.stringify({card:w.name,interface:label,newTags:true,oldTags:true,npcTags:true,customAlias:true}));verified++;
}
console.log(JSON.stringify({savedVnInterfacesVerified:verified,writes:0}));}finally{await db.end();}
