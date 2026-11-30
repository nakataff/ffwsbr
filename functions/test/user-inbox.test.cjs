const {test}=require('node:test'),assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const I=require('../user-inbox'),E=require('../economy');
const admin={uid:'admin',email:'admin@centralfreefire.com.br'},user={uid:'alice',provider:'google.com'},other={uid:'bob',provider:'google.com'},at=Date.parse('2026-10-19T21:00:00Z');
function setup(){const sqlite=new DatabaseSync(':memory:'),queries=[],reads=[],writes=[];const sql={exec(q,...args){queries.push({q,args});let result=[];for(const text of q.split(';').map(x=>x.trim()).filter(Boolean)){const stmt=sqlite.prepare(text);result=stmt.columns().length?stmt.all(...args):(stmt.run(...args),[]);}return result;}};E.initEconomy(sql);const data={'communityUsernames/alice':'alice','communityUsernames/bob':'bob','userAccounts/alice/profile':{username:'alice',name:'Alice',gender:'feminino'},'userAccounts/bob/profile':{username:'bob',name:'Bob',gender:'masculino'},'communityProfileCatalog/ruby':{kind:'frame',title:'Rubi',enabled:true,accessRule:'manual'}};const db={get:async p=>{reads.push(p);return structuredClone(data[p]??null);},update:async changes=>{writes.push(structuredClone(changes));Object.assign(data,changes);},transact:async(p,fn)=>{data[p]=fn(structuredClone(data[p]??null));return data[p];}};let time=at;const transaction=fn=>{sqlite.exec('BEGIN');try{const value=fn();sqlite.exec('COMMIT');return value;}catch(e){sqlite.exec('ROLLBACK');throw e;}};const core=I.create({sql,transaction,db,now:()=>time}),economy=E.createEconomy({sql,transaction,db,now:()=>time,random:()=>.995});queries.length=0;return {core,economy,sql,sqlite,db,data,queries,reads,writes,setTime:t=>time=t};}
const message=(extra={})=>({operation:'inboxSend',nonce:crypto.randomUUID(),audience:'all',title:'Novidade',body:'Mensagem da Central',...extra});
test('a broadcast creates one message, performs no account lookup and shares its cached page between users',async()=>{
 const s=setup();await s.core.manage(admin,message());assert.equal(s.reads.length,0);assert.equal(s.sql.exec('SELECT COUNT(*) AS n FROM user_inbox_messages')[0].n,1);assert.equal(s.sql.exec('SELECT COUNT(*) AS n FROM user_inbox_marks')[0].n,0);
 assert(s.core.summary('alice').hasNew);s.queries.length=0;const first=await s.core.handle(user,{operation:'inboxList'});assert.equal(first.entries.length,1);assert(!first.summary.hasNew);assert.equal(first.entries[0].read,false);const initial=s.queries.filter(x=>x.q.includes('WHERE audience=? AND seq<?')).length;
 const second=await s.core.handle(other,{operation:'inboxList'});assert.equal(second.entries[0].title,'Novidade');assert.equal(s.queries.filter(x=>x.q.includes('WHERE audience=? AND seq<?')).length-initial,1);assert.equal(s.sql.exec('SELECT COUNT(*) AS n FROM user_inbox_messages')[0].n,1);
});
test('a personal batch validates all handles before delivery and retries do not duplicate or change recipients',async()=>{
 const s=setup(),bad=message({audience:'selected',usernames:['alice','missing']});await assert.rejects(s.core.manage(admin,bad),{status:404});assert.equal(s.sql.exec('SELECT COUNT(*) AS n FROM user_inbox_messages')[0].n,0);
 const body=message({audience:'selected',usernames:['@ALICE','bob','alice']});await s.core.manage(admin,body);assert.equal(s.sql.exec('SELECT COUNT(*) AS n FROM user_inbox_messages')[0].n,2);assert((await s.core.manage(admin,body)).duplicate);await assert.rejects(s.core.manage(admin,{...body,body:'Alterada'}),{status:409});assert.equal((await s.core.handle({uid:'third'},{operation:'inboxList'})).entries.length,0);
});
test('permissions and message ownership cannot be bypassed by client uid, ids or admin operation names',async()=>{
 const s=setup();await s.core.manage(admin,message({audience:'selected',usernames:['alice']}));const id=s.sql.exec('SELECT seq FROM user_inbox_messages')[0].seq;
 for(const operation of ['inboxRead','inboxArchive'])await assert.rejects(s.core.handle(other,{operation,id,archived:true,targetUid:'alice'}),{status:404});
 await assert.rejects(s.core.manage(user,message()),{status:403});await assert.rejects(s.core.handle({}, {operation:'inboxList'}),{status:401});await assert.rejects(s.economy.handle(user,message()),{status:400});assert.equal((await s.core.handle(other,{operation:'inboxList',targetUid:'alice'})).entries.length,0);
});
test('keyset pagination merges at most twenty messages per page without leaks, duplicates or offset scans',async()=>{
 const s=setup();for(let i=0;i<55;i++)s.core.reward({id:'msg'+i,uid:i%2?'*':'alice',title:'Mensagem '+i});for(let i=0;i<200;i++)s.core.reward({id:'noise'+i,uid:'bob',title:'Privada'});
 const seen=[];let before;do{const page=await s.core.handle(user,{operation:'inboxList',before});assert(page.entries.length<=20);seen.push(...page.entries.map(m=>m.id));before=page.nextCursor;}while(before);
 assert.equal(seen.length,55);assert.equal(new Set(seen).size,55);assert(seen.every(id=>id<=55));assert(!s.queries.some(x=>/OFFSET|COUNT\(\*\).*user_inbox_messages/i.test(x.q)));
 const plan=s.sql.exec("EXPLAIN QUERY PLAN SELECT * FROM user_inbox_messages WHERE audience=? AND seq<? ORDER BY seq DESC LIMIT 21",'alice',1000);assert(plan.some(r=>r.detail.includes('user_inbox_audience')));
});
test('header summaries read primary-key metadata without scanning messages, creating wallets or consulting Firebase',async()=>{
 const s=setup();s.core.reward({id:'one',uid:'alice',title:'Vale'});s.queries.length=0;s.reads.length=0;const r=await s.economy.handle(user,{operation:'wallet',includeInbox:true,targetUid:'bob'});assert(r.inbox.hasNew);assert.equal(s.queries.length,2);assert(!s.queries.some(x=>/user_inbox_messages|INSERT|COUNT\(/.test(x.q)));assert.equal(s.reads.length,0);
});
test('individual reads, archive/restore and mark-all keep per-user state and preserve newer arrivals',async()=>{
 const s=setup();s.core.reward({id:'one',uid:'*',title:'Primeira'});const page=await s.core.handle(user,{operation:'inboxList'}),id=page.entries[0].id;await s.core.handle(user,{operation:'inboxArchive',id,archived:true});assert.equal((await s.core.handle(user,{operation:'inboxList'})).entries.length,0);assert.equal((await s.core.handle(user,{operation:'inboxList',archived:true})).entries.length,1);assert.equal((await s.core.handle(other,{operation:'inboxList'})).entries[0].read,false);
 await s.core.handle(user,{operation:'inboxArchive',id,archived:false});s.core.reward({id:'two',uid:'*',title:'Segunda'});await s.core.handle(user,{operation:'inboxReadAll',through:page.snapshot});const next=await s.core.handle(user,{operation:'inboxList'});assert.equal(next.entries[0].read,false);assert.equal(next.entries[1].read,true);assert.equal(s.sql.exec('SELECT COUNT(*) AS n FROM user_inbox_marks WHERE uid=?','alice')[0].n,1);
});
test('edits and revocation invalidate the shared cache while retaining read state; expiration hides messages',async()=>{
 const s=setup(),body=message({expiresAt:at+10000});const send=await s.core.manage(admin,body);const before=await s.core.handle(user,{operation:'inboxList'});await s.core.handle(user,{operation:'inboxRead',id:before.entries[0].id});await s.core.manage(admin,{...body,operation:'inboxEdit',id:send.id,title:'Atualizado'});const after=await s.core.handle(user,{operation:'inboxList'});assert.equal(after.entries[0].title,'Atualizado');assert(after.entries[0].read);s.setTime(at+20000);assert.equal((await s.core.handle(other,{operation:'inboxList'})).entries.length,0);assert((await s.core.manage(admin,body)).duplicate);await s.core.manage(admin,{operation:'inboxRevoke',id:send.id});assert((await s.core.manage(admin,{operation:'inboxHistory'})).entries[0].revoked);await assert.rejects(s.core.manage(admin,{...body,operation:'inboxEdit',id:send.id}),{status:409});
});
test('input validation rejects unsafe links, oversized batches and invalid cursors without delivering anything',async()=>{
 const s=setup();for(const fields of [{url:'javascript:alert(1)',button:'Abrir'},{url:'https://a.test',button:''},{url:'https://user:secret@a.test',button:'Abrir'},{body:'x'.repeat(1601)},{expiresAt:at-1},{audience:'selected',usernames:Array.from({length:21},(_,i)=>'user'+i)}])await assert.rejects(s.core.manage(admin,message(fields)),{status:400});for(const before of [-1,1.5,'2'])await assert.rejects(s.core.handle(user,{operation:'inboxList',before}),{status:400});assert.equal(s.sql.exec('SELECT COUNT(*) AS n FROM user_inbox_messages')[0].n,0);
});
test('voucher notices are created atomically with the grant and never duplicated by a retry',async()=>{
 const s=setup(),b={operation:'grantVoucher',nonce:crypto.randomUUID(),targetUid:'alice',expectedUsername:'alice',expiresAt:at+86400000,message:'Campeã!'};await s.economy.adminHandle(admin,b);await s.economy.adminHandle(admin,b);const inbox=await s.core.handle(user,{operation:'inboxList'});assert.equal(inbox.entries.length,1);assert.match(inbox.entries[0].title,/Vale Codiguinho/);assert.equal(inbox.entries[0].expiresAt,b.expiresAt);
 const exec=s.sql.exec;s.sql.exec=(q,...args)=>{if(q.startsWith('INSERT OR IGNORE INTO user_inbox_messages'))throw Error('disk error');return exec(q,...args);};await assert.rejects(s.economy.adminHandle(admin,{...b,nonce:crypto.randomUUID()}));s.sql.exec=exec;assert.equal(s.sql.exec('SELECT COUNT(*) AS n FROM eco_vouchers')[0].n,1);
});
test('a roulette voucher adds one private notice without reserving or exposing any code',async()=>{
 const s=setup();await s.economy.adminHandle(admin,{operation:'addStock',code:'SECRET123456',title:'Diamantes',bucket:'both'});await s.economy.handle(user,{operation:'spin'});await s.economy.handle(user,{operation:'spin'});const list=await s.core.handle(user,{operation:'inboxList'});assert.equal(list.entries.length,1);assert.match(list.entries[0].url,/shopSection=vouchers/);assert.match(list.entries[0].title,/Vale Codiguinho na roleta/);assert(!JSON.stringify(list).includes('SECRET123456'));assert.equal((await s.core.handle(other,{operation:'inboxList'})).entries.length,0);
});
test('profile reward delivery keeps a frozen receipt, retries external writes safely and announces only delivered items',async()=>{
 const s=setup(),b={operation:'inboxGrantReward',nonce:crypto.randomUUID(),targetUid:'alice',expectedUsername:'alice',assetId:'ruby',message:'Valeu!',week:'',gift:true};const update=s.db.update;s.db.update=async()=>{throw Error('offline');};await assert.rejects(s.core.manage(admin,b));assert.equal((await s.core.handle(user,{operation:'inboxList'})).entries.length,0);s.db.update=update;await s.core.manage(admin,b);assert((await s.core.manage(admin,b)).duplicate);assert.equal(s.writes.length,1);assert.equal(Object.keys(s.writes[0]).length,2);const page=await s.core.handle(user,{operation:'inboxList'});assert.equal(page.entries.length,1);assert.match(page.entries[0].title,/moldura/);assert(s.data['communityGifts/alice/gift-'+b.nonce]);await assert.rejects(s.core.manage(admin,{...b,message:'Outra'}),{status:409});
});
test('archived filters paginate independently and announcements never disclose recipient handles to other users',async()=>{
 const s=setup();await s.core.manage(admin,message({audience:'selected',usernames:['alice','bob']}));const page=await s.core.handle(user,{operation:'inboxList'});assert(!JSON.stringify(page).includes('bob'));const id=page.entries[0].id;await s.core.handle(user,{operation:'inboxArchive',id,archived:true});assert.equal((await s.core.handle(user,{operation:'inboxList',archived:true,category:'notice'})).entries.length,1);assert.equal((await s.core.handle(user,{operation:'inboxList',archived:true,category:'reward'})).entries.length,0);
});

test('floating preview reads only six candidates per audience and never expands into a full-history scan',async()=>{
 const s=setup();for(let i=0;i<60;i++)s.core.reward({id:'preview-'+i,uid:i%2?'alice':'*',title:'Recado '+i});for(let i=0;i<100;i++)s.core.reward({id:'other-'+i,uid:'bob',title:'Privada de Bob'});
 s.queries.length=0;s.reads.length=0;const result=await s.economy.handle(user,{operation:'inboxPreview',targetUid:'bob',before:1,archived:true});
 assert.equal(result.entries.length,6);assert.deepEqual(result.entries.map(m=>m.id),[60,59,58,57,56,55]);assert(result.hasMore);assert(!result.summary.hasNew);assert(result.entries.every(m=>!m.read));assert.equal(s.reads.length,0);
 const candidates=s.queries.filter(x=>x.q.includes('WHERE audience=? AND seq<?'));assert.equal(candidates.length,2);assert(candidates.every(x=>x.args.at(-1)===7));assert.equal(s.queries.filter(x=>x.q.startsWith('SELECT isRead,archived')).length,6);assert(!s.queries.some(x=>/OFFSET|COUNT\(/.test(x.q)));
 assert.equal((await s.core.handle(user,{operation:'inboxList'})).entries.length,20,'preview cache never truncates the full inbox');assert.equal(s.sql.exec('SELECT COUNT(*) n FROM user_inbox_marks')[0].n,0);
 await assert.rejects(s.core.handle({}, {operation:'inboxPreview'}),{status:401});
});
test('preview omits archived, revoked and expired entries without scanning to fill six slots',async()=>{
 const s=setup();for(let i=0;i<8;i++)s.core.reward({id:'bounded-'+i,uid:'alice',title:'Recado '+i,expiresAt:i===7?at+1:0});const page=await s.core.handle(user,{operation:'inboxPreview'});await s.core.handle(user,{operation:'inboxArchive',id:page.entries[1].id,archived:true});s.setTime(at+2);s.queries.length=0;
 const next=await s.core.handle(user,{operation:'inboxPreview'});assert.equal(next.entries.length,4);assert(next.hasMore);assert(!next.entries.some(m=>m.id===8||m.id===7));assert.equal(s.queries.filter(x=>x.q.includes('WHERE audience=? AND seq<?')).length,1,'shared broadcast candidates use the bounded cache');
});

test('the pause announcement is shared, delivered once and can be withdrawn',async()=>{
 const {core}=setup();
 core.publishInstagramPause();
 core.publishInstagramPause();
 for(const member of [user,other]){
  assert(core.summary(member.uid).hasNew);
  const {entries}=await core.handle(member,{operation:'inboxList'});
  assert.equal(entries.length,1);
  assert.equal(entries[0].scope,'all');
  assert.match(entries[0].body,/check-in diário/);
 }
 const {entries}=await core.manage(admin,{operation:'inboxHistory'});
 assert.equal(entries.length,1);
 await core.manage(admin,{operation:'inboxRevoke',id:entries[0].id});
 core.publishInstagramPause();
 assert.equal((await core.handle(user,{operation:'inboxList'})).entries.length,0);
});
