/** Recover silently skipped extraction batches without changing story/card data.
 * Run while the service is stopped. Existing memory is backed up before replay. */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const root=new URL('../',import.meta.url),require=createRequire(new URL('../packages/server/package.json',import.meta.url));
require('dotenv').config({path:new URL('../.env',import.meta.url).pathname,quiet:true});
const sid=process.argv[2];
if(!/^[\da-f-]{36}$/i.test(sid||'')||!process.argv.includes('--apply'))throw new Error('Usage: repair-memory-extraction.mts SESSION_UUID --apply (service must be stopped)');
const {sql}=await import('../packages/server/node_modules/drizzle-orm/index.js');
const {db,ensureStoryhavenMemoryTables}=await import('../packages/server/src/db/index.js');
const {getMemoryRuntime,closeMemoryRuntime}=await import('../packages/server/src/memory/runtime.js');
const adapter=await import('../packages/server/src/memory/yumina-adapter.js');
const {captureSessionSnapshot,saveSessionSnapshot}=await import('../packages/server/src/memory/snapshots.js');
const {CANONICAL_TABLES}=await import('../packages/server/src/memory/profile-reindex.js');
const {quoteSchema}=await import('../packages/server/src/memory/schema.js');
const {createMemoryRepositories}=await import('../packages/server/src/memory/repositories/index.js');
const {resolveSavedProfileProvider}=await import('../packages/server/src/lib/saved-profile-provider.js');
const {decryptMemoryText,encryptMemoryText}=await import('../packages/server/src/memory/crypto.js');
await ensureStoryhavenMemoryTables();
const ownerRow=(await db.execute(sql`SELECT user_id FROM play_sessions WHERE id=${sid}`)).rows[0];
if(!ownerRow)throw new Error('Session not found');
const owner=String(ownerRow.user_id),runtime=await getMemoryRuntime(),profile=await runtime.profiles.getActive(owner);
if(!profile||profile.status!=='ready')throw new Error('Selected embedding profile is not ready');
const input={ownerUserId:owner,actingUserId:owner,sessionId:sid},ctx=await adapter.loadStoryhavenTurnContext(input);
const canonical=await captureSessionSnapshot(runtime.database,profile,sid);
const appRow=(await db.execute(sql`SELECT * FROM storyhaven_memory_sessions WHERE session_id=${sid}`)).rows[0];
const snapshots=(await runtime.database.query('SELECT * FROM memory_snapshots WHERE profile_id=$1 AND session_id=$2',[profile.id,sid])).rows;
const forgotten=(await runtime.database.query('SELECT * FROM memory_forget_ledger WHERE profile_id=$1 AND session_id=$2',[profile.id,sid])).rows;
const directory=resolve(new URL('../output/memory-extraction-repair/',import.meta.url).pathname);mkdirSync(directory,{recursive:true,mode:0o700});
const backup=resolve(directory,`${sid}-${Date.now()}.json`);
writeFileSync(backup,JSON.stringify({profileId:profile.id,appRow,canonical,snapshots,forgotten}),{mode:0o600});
const baseline=Object.fromEntries(CANONICAL_TABLES.map(table=>[table,[]])) as typeof canonical;
const recoveryPath=process.argv[process.argv.indexOf('--recover-from')+1];
const recovery=process.argv.includes('--recover-from')?JSON.parse(readFileSync(recoveryPath,'utf8')):{canonical,snapshots,appRow};
if(recovery.appRow.session_id!==sid||recovery.profileId&&recovery.profileId!==profile.id)throw new Error('Recovery backup scope mismatch');
// The live tables can contain an earlier partial replay. Preserve manual/pinned
// state from the latest accepted checkpoint rather than that transient prefix.
let preserved=recovery.canonical as typeof canonical;
for(const snapshot of [...recovery.snapshots].sort((a,b)=>Number(b.epoch)-Number(a.epoch)||b.pair_count-a.pair_count)){
  if(Number(snapshot.epoch)<Number(recovery.appRow.reset_epoch??0))continue;
  const payload=JSON.parse(decryptMemoryText(snapshot.payload,runtime.key));
  if(payload.worldHash!==ctx.worldHash)continue;
  preserved=payload.data;break;
}
baseline.sessions=preserved.sessions.map(row=>({...row,char_doing:null,char_location:null,known_names:encryptMemoryText('[]',runtime.key)}));
baseline.memory_facts=preserved.memory_facts.filter(row=>row.pinned||row.batch_id==null).map(row=>({...row,batch_id:null,superseded_by:null}));
const ids=new Set(baseline.memory_facts.map(row=>row.id));
baseline.session_lore_state=preserved.session_lore_state.filter(row=>ids.has(row.override_fact_id)||row.batch_id==null).map(row=>({...row,batch_id:null,prior_override_content:null,prior_override_fact_id:null}));
baseline.session_secret_reveals=preserved.session_secret_reveals.filter(row=>ids.has(row.fact_id)||row.batch_id==null).map(row=>({...row,batch_id:null}));
// memory_vectors contains independent semantic memories; preserve them in full.
baseline.memory_vectors=preserved.memory_vectors;
let storyProfileId=ctx.modelProfileId;
if(!storyProfileId){
  const preferences=(await db.execute(sql`SELECT preferences FROM "user" WHERE id=${owner}`)).rows[0]?.preferences as {nsfwApiKeyId?:string;activeApiKeyId?:string}|undefined;
  for(const id of [preferences?.nsfwApiKeyId,preferences?.activeApiKeyId]){
    const selected=await resolveSavedProfileProvider(owner,id);
    if(selected?.model===ctx.model){storyProfileId=selected.profileId;break;}
  }
}
if(!storyProfileId)throw new Error('Cannot establish exact story endpoint; backup retained, replay not started');
await db.transaction(async appTx=>{
  const current=(await appTx.execute(sql`SELECT epoch FROM storyhaven_memory_sessions WHERE session_id=${sid} FOR UPDATE`)).rows[0];
  if(Number(current?.epoch)!==ctx.epoch||!(await adapter.ensureStoryhavenSnapshotCurrent(ctx)))throw new Error('Story changed during repair');
  const epoch=ctx.epoch+1;
  await runtime.database.transaction(async tx=>{
    await adapter.restoreDerived(tx,profile,adapter.scopeFor(profile,ctx),baseline);
    await createMemoryRepositories(tx,adapter.scopeFor(profile,ctx),runtime.key).facts.setCursor(0);
    await tx.query('DELETE FROM memory_snapshots WHERE profile_id=$1 AND session_id=$2',[profile.id,sid]);
    await saveSessionSnapshot(tx,profile,sid,0,ctx.messages,runtime.key,{worldHash:ctx.worldHash,group:ctx.mode==='group',epoch});
  });
  await appTx.execute(sql`UPDATE storyhaven_memory_sessions SET epoch=${epoch},reset_epoch=${epoch},frontier=0,status='pending',error_code=NULL,source_hash=${ctx.sourceHash},story_model=${ctx.model},story_profile_id=${storyProfileId},updated_at=NOW() WHERE session_id=${sid}`);
  await runtime.jobs.syncEpoch(profile.id,sid,epoch);
  await appTx.execute(sql`INSERT INTO storyhaven_memory_outbox(owner_user_id,session_id,kind,epoch) VALUES(${owner},${sid},'repair',${epoch})`);
});
const final=await runtime.profiles.getActive(owner);
if(final?.id!==profile.id||final.model!==profile.model)throw new Error('Embedding selection changed');
console.log(JSON.stringify({prepared:true,sessionId:sid,model:ctx.model,embeddingModel:profile.model,retainedFacts:baseline.memory_facts.length,retainedOverrides:baseline.session_lore_state.length,backup}));
await closeMemoryRuntime();process.exit();
