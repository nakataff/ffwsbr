const adminTestToken='test.'+Buffer.from(JSON.stringify({sub:'admin-test'})).toString('base64url')+'.signature';
import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {readFileSync} from 'node:fs';
import {queueStory,reviewStory,autoApproveStory,instagramPost,storyImage,STORY_REVIEW_SCHEMA} from '../story-reviews.js';
function fixture(){const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));const queries=[];return{sqlite,queries,prepare(sql){queries.push(sql);const wrap=params=>({bind(...values){return wrap(values)},async first(){return sqlite.prepare(sql).get(...params)||null},async all(){return{results:sqlite.prepare(sql).all(...params)}},async run(){const r=sqlite.prepare(sql).run(...params);return{meta:{changes:Number(r.changes)}}}});return wrap([])},async batch(items){sqlite.exec('BEGIN');try{const r=[];for(const item of items)r.push(await item.run());sqlite.exec('COMMIT');return r}catch(e){sqlite.exec('ROLLBACK');throw e}}}}
const eventAt=Date.parse('2026-10-13T12:00:00-03:00'),publishedAt=Date.parse('2026-10-13T10:00:00-03:00');
const mention=(id,user='ig_alice',day='2026-10-13')=>({key:`story:${user}:${id}`,userKey:user,identity:user.slice(3),username:user.slice(3),storyId:id,messageId:'mid-'+id,mediaUrl:'https://lookaside.fbsbx.com/story.jpg?signature=abc',timestamp:Date.parse(day+'T12:00:00-03:00'),dayKey:day,weekKey:'2026-10-12'});
const post=(key='AbC123',stamp=publishedAt)=>({key,url:`https://www.instagram.com/p/${key}/`,publishedAt:stamp,verification:'manual'});
const count=(db,table)=>db.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
const approve=(db,id,p=post())=>reviewStory(db,'story:ig_alice:'+id,'approved',p,'admin@centralfreefire.com.br');
test('pending stories and duplicate deliveries do not affect points, activity, limits or missions',async()=>{const db=fixture(),row=mention('s1');await queueStory(db,row);await queueStory(db,row);assert.equal(count(db,'story_reviews'),1);for(const table of ['awards','users','monthly_users','story_daily','active_days'])assert.equal(count(db,table),0,table);assert.equal((await reviewStory(db,row.key,'rejected',null,'admin','post antigo')).status,200);assert.equal(count(db,'awards'),0);assert.equal((await approve(db,'s1')).status,409)});
test('approval atomically credits ledger, lifetime/monthly scores and original activity once',async()=>{const db=fixture();await queueStory(db,mention('s1'));assert.equal((await approve(db,'s1')).status,200);assert.equal((await approve(db,'s1')).alreadyReviewed,true);const a=db.sqlite.prepare('SELECT * FROM awards').get();assert.equal(a.points,5);assert.equal(a.day_key,'2026-10-13');assert.equal(a.created_at,eventAt);assert.equal(a.source_id,'AbC123');const u=db.sqlite.prepare('SELECT * FROM users').get();assert.equal(u.points_all,5);assert.equal(u.story_mentions_all,1);assert.equal(u.active_days_all,1);assert.equal(u.last_interaction_at,eventAt);const m=db.sqlite.prepare('SELECT * FROM monthly_users').get();assert.equal(m.points,5);assert.equal(m.story_mentions,1);assert.equal(m.active_days,1);assert.equal(count(db,'active_days'),1);assert.equal(db.sqlite.prepare('SELECT count FROM story_daily').get().count,1)});
test('previous-week, missing and future posts cannot get partial credit; BRT Monday boundary is valid',async()=>{for(const p of [post('old',Date.parse('2026-10-11T23:59:00-03:00')),post('future',eventAt+600000),post('missing',0)]){const db=fixture();await queueStory(db,mention('s'));const r=await approve(db,'s',p);assert([400,409].includes(r.status));assert.equal(count(db,'awards'),0);assert.equal(db.sqlite.prepare('SELECT status FROM story_reviews').get().status,'pending')}const db=fixture();await queueStory(db,mention('s'));assert.equal((await approve(db,'s',post('monday',Date.parse('2026-10-12T00:00:00-03:00')))).status,200)});
test('simultaneous repeated-content approvals award only once per person',async()=>{const db=fixture();await queueStory(db,mention('s1'));await queueStory(db,mention('s2'));const r=await Promise.all([approve(db,'s1'),approve(db,'s2')]);assert.deepEqual(r.map(x=>x.status).sort(),[200,409]);assert.equal(count(db,'awards'),1);assert.equal(db.sqlite.prepare('SELECT points_all FROM users').get().points_all,5);await queueStory(db,mention('s3','ig_bob'));assert.equal((await reviewStory(db,'story:ig_bob:s3','approved',post(),'admin')).status,200);assert.equal(count(db,'awards'),2)});
test('daily cap survives concurrency and includes legacy awarded stories',async()=>{const db=fixture();for(let i=0;i<5;i++)await queueStory(db,mention('s'+i));const out=await Promise.all(Array.from({length:5},(_,i)=>approve(db,'s'+i,post('post'+i))));assert.equal(out.filter(r=>r.status===200).length,3);assert.equal(count(db,'awards'),3);assert.equal(db.sqlite.prepare('SELECT points_all FROM users').get().points_all,15);assert.equal(db.sqlite.prepare('SELECT active_days_all FROM users').get().active_days_all,1);const legacy=fixture();for(let i=0;i<3;i++)legacy.sqlite.prepare("INSERT INTO awards VALUES(?, 'ig_alice','alice','story',?,5,'2026-10-13','2026-10',?)").run('legacy'+i,'legacy'+i,eventAt);await queueStory(legacy,mention('new'));assert.equal((await approve(legacy,'new')).status,409);assert.equal(count(legacy,'awards'),3)});
test('failed credit writes roll back review, ledger and every counter, then allow retry',async()=>{const db=fixture();db.sqlite.exec("CREATE TRIGGER simulate_month_failure BEFORE INSERT ON monthly_users BEGIN SELECT RAISE(ABORT,'simulated outage'); END;");await queueStory(db,mention('s'));await assert.rejects(approve(db,'s'),/simulated outage/);for(const table of ['awards','users','monthly_users','story_daily','active_days'])assert.equal(count(db,table),0);assert.equal(db.sqlite.prepare('SELECT status FROM story_reviews').get().status,'pending');db.sqlite.exec('DROP TRIGGER simulate_month_failure');assert.equal((await approve(db,'s')).status,200)});
test('legacy webhook retries are not queued again; migrations are repeatable without deleting awards',async()=>{const db=fixture(),row=mention('old');db.sqlite.prepare("INSERT INTO awards VALUES(?, 'ig_alice','alice','story','old',5,'2026-10-13','2026-10',?)").run(row.key,eventAt);await queueStory(db,row);assert.equal(count(db,'story_reviews'),0);for(const sql of STORY_REVIEW_SCHEMA)db.sqlite.exec(sql);assert.equal(count(db,'awards'),1)});
test('permalinks identify the same post through different URL forms and reject arbitrary image hosts',()=>{assert.equal(instagramPost('https://www.instagram.com/reel/AbC123/?igsh=x').key,instagramPost('https://instagram.com/p/AbC123/').key);for(const url of ['javascript:alert(1)','https://instagram.com.evil.test/p/AbC/','https://evil.test/p/AbC/','https://name:pass@instagram.com/p/AbC/','http://instagram.com/p/AbC/'])assert.equal(instagramPost(url),null);assert(storyImage('https://lookaside.fbsbx.com/test.jpg'));assert.equal(storyImage('https://arbitrary.test/private'),'')});
let source=readFileSync(new URL('../worker.js',import.meta.url),'utf8').replace("from './bala-de-ouro.js'",`from '${new URL('../bala-de-ouro.js',import.meta.url).href}'`).replace("from './optimizations.js'",`from '${new URL('../optimizations.js',import.meta.url).href}'`).replace("from './profile-insights.js'",`from '${new URL('../profile-insights.js',import.meta.url).href}'`).replace("from './story-reviews.js'",`from '${new URL('../story-reviews.js',import.meta.url).href}'`).replace("from './story-previews.js'",`from '${new URL('../story-previews.js',import.meta.url).href}'`).replace('async function evaluateWeeklyBonuses(env, base) {','async function evaluateWeeklyBonuses(env, base) { return;');source=source.replace("from './global-prediction-identity.js'",`from '${new URL('../global-prediction-identity.js',import.meta.url).href}'`);source=source.replace("from './global-prediction-service.js'",`from '${new URL('../global-prediction-service.js',import.meta.url).href}'`);source=source.replace("from './tier-shares.js'",`from '${new URL('../tier-shares.js',import.meta.url).href}'`);source=source.replace("from './ranking-penalties.js'",`from '${new URL('../ranking-penalties.js',import.meta.url).href}'`);source=source.replace("from './interaction-age-policy.js'",`from '${new URL('../interaction-age-policy.js',import.meta.url).href}'`);source+='\nexport {processStoryMention,findStoryMention,getAdminStories,getAdminStoryPosts,reviewAdminStory,reviewAdminStoryBatch,getRanking,receiveWebhook,recoverCurrentWeekStories};';const w=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
test('webhook automatically awards a signed mention and keeps preview source',async()=>{const db=fixture();const event={sender:{id:'alice',username:'alice'},timestamp:Date.now(),message:{mid:'m',attachments:[{type:'story_mention',payload:{id:'s',url:'https://lookaside.fbsbx.com/story.jpg'}}]}};await w.processStoryMention({CFF_ADMIN_UID:'admin-test',DB:db},event,w.findStoryMention(event));assert.equal(count(db,'story_reviews'),1);assert.equal(count(db,'awards'),1);assert.equal(db.sqlite.prepare('SELECT status FROM story_reviews').get().status,'approved');assert.equal(db.sqlite.prepare('SELECT media_url FROM story_reviews').get().media_url,'https://lookaside.fbsbx.com/story.jpg');assert.equal(w.findStoryMention({referral:{source:'STORY_MENTION',story:{id:'ref',url:'https://lookaside.fbsbx.com/ref.jpg'}}}).mediaUrl,'https://lookaside.fbsbx.com/ref.jpg')});
test('admin endpoints enforce auth and check manual dates before affecting the public ranking',async t=>{const db=fixture();await queueStory(db,mention('s'));const unauth=new Request('https://test/api/admin/stories');assert.equal((await w.getAdminStories(unauth,{CFF_ADMIN_UID:'admin-test',DB:db},new URL(unauth.url))).status,401);const bad=new Request('https://test/api/admin/stories/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:'story:ig_alice:s',decision:'approve'})});assert.equal((await w.reviewAdminStory(bad,{CFF_ADMIN_UID:'admin-test',DB:db})).status,401);assert.equal(count(db,'awards'),0);const original=globalThis.fetch;globalThis.fetch=async req=>new Response('{}',{status:String(req).includes('auth='+adminTestToken)?200:403});t.after(()=>globalThis.fetch=original);const make=extra=>new Request('https://test/api/admin/stories/review',{method:'POST',headers:{Authorization:'Bearer '+adminTestToken,'Content-Type':'application/json'},body:JSON.stringify({key:'story:ig_alice:s',decision:'approve',postUrl:post().url,publishedAt:'2026-10-13T10:00:00-03:00',confirmDate:true,confirmSamePost:true,...extra})});assert.equal((await w.reviewAdminStory(make({confirmSamePost:false}),{CFF_ADMIN_UID:'admin-test',DB:db})).status,400);assert.equal((await w.reviewAdminStory(make({publishedAt:'2026-10-11T23:59:00-03:00'}),{CFF_ADMIN_UID:'admin-test',DB:db})).status,409);assert.equal(count(db,'awards'),0);const approved=await w.reviewAdminStory(make({}),{CFF_ADMIN_UID:'admin-test',DB:db});assert.equal(approved.status,200);assert.equal((await approved.json()).points,5);const rank=await (await w.getRanking(new Request('https://test/api/ranking'),{CFF_ADMIN_UID:'admin-test',DB:db},new URL('https://test/api/ranking?period=week&week=2026-10-12'))).json();assert.equal(rank.users.ig_alice.points,5)});
test('authoritative Meta publication dates override manual dates, including old posts',async t=>{
 const db=fixture();await queueStory(db,{...mention('s'),accountId:'account'});const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);
 globalThis.fetch=async url=>String(url).includes('adminDrafts.json')?new Response('{}'):new Response(JSON.stringify({media:{data:[{id:'123',permalink:post().url,timestamp:'2026-10-11T23:59:00-03:00',caption:'Old post'}]}}));
 const req=new Request('https://test/api/admin/stories/review',{method:'POST',headers:{Authorization:'Bearer '+adminTestToken,'Content-Type':'application/json'},body:JSON.stringify({key:'story:ig_alice:s',decision:'approve',postUrl:post().url,publishedAt:'2026-10-12T10:00:00-03:00',confirmSamePost:true,confirmDate:true})});
 assert.equal((await w.reviewAdminStory(req,{CFF_ADMIN_UID:'admin-test',DB:db,INSTAGRAM_ACCESS_TOKEN:'test-token'})).status,409);assert.equal(count(db,'awards'),0);
});

test('signed webhook failures remain retryable, while valid replay queues only once',async()=>{
 const db=fixture(),stamp=Date.now(),body=JSON.stringify({object:'instagram',entry:[{id:'account',messaging:[{sender:{id:'alice',username:'alice'},recipient:{id:'account'},timestamp:stamp,message:{mid:'m',attachments:[{type:'story_mention',payload:{id:'s',url:'https://lookaside.fbsbx.com/s.jpg'}}]}}]}]});
 const secret='test-webhook-secret',key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);const sig=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(body));
 const signature='sha256='+Buffer.from(sig).toString('hex'),make=()=>new Request('https://test/webhook',{method:'POST',headers:{'x-hub-signature-256':signature},body});
 const failing={...db,prepare(sql){if(sql.includes('FROM story_reviews'))throw Error('temporary queue outage');return db.prepare(sql)}};const oldLog=console.error;console.error=()=>{};try{assert.equal((await w.receiveWebhook(make(),{DB:failing,META_APP_SECRET:secret})).status,503)}finally{console.error=oldLog}
 assert.equal((await w.receiveWebhook(make(),{CFF_ADMIN_UID:'admin-test',DB:db,META_APP_SECRET:secret})).status,200);assert.equal((await w.receiveWebhook(make(),{CFF_ADMIN_UID:'admin-test',DB:db,META_APP_SECRET:secret})).status,200);assert.equal(count(db,'story_reviews'),1);assert.equal(count(db,'awards'),1);
});

const batchRequest=body=>new Request('https://test/api/admin/stories/review-batch',{method:'POST',headers:{Authorization:'Bearer '+adminTestToken,'Content-Type':'application/json'},body:JSON.stringify(body)});
const batchBody=keys=>({keys,decision:'approve',postUrl:post().url,publishedAt:'2026-10-13T10:00:00-03:00',confirmDate:true,confirmSamePost:true});
function adminFetch(t,metadata){const original=globalThis.fetch,calls=[];t.after(()=>globalThis.fetch=original);globalThis.fetch=async url=>{calls.push(String(url));return new Response(JSON.stringify(String(url).includes('adminDrafts.json')?{}:metadata||{}));};return calls;}
test('bulk endpoint authenticates once, bounds selection and rejects malformed or unconfirmed batches without writes',async t=>{
 const db=fixture();await queueStory(db,mention('s'));const key='story:ig_alice:s';
 assert.equal((await w.reviewAdminStoryBatch(new Request('https://test/api/admin/stories/review-batch',{method:'POST'}),{CFF_ADMIN_UID:'admin-test',DB:db})).status,401);
 const calls=adminFetch(t);
 for(const body of [batchBody([]),batchBody(Array.from({length:21},(_,i)=>'key'+i)),batchBody([key,key]),{...batchBody([key]),confirmSamePost:false},{...batchBody([key]),postUrl:'https://evil.test/p/AbC123/'}])assert.equal((await w.reviewAdminStoryBatch(batchRequest(body),{CFF_ADMIN_UID:'admin-test',DB:db})).status,400);
 assert.equal(count(db,'awards'),0);assert.equal(calls.length,5);assert.equal(db.sqlite.prepare('SELECT status FROM story_reviews').get().status,'pending');
});
test('bulk approval keeps valid stories, reports duplicates and wrong weeks individually, and retries without double credit',async t=>{
 const db=fixture();adminFetch(t);
 for(const row of [mention('s1'),mention('s2'),mention('s3','ig_bob'),{...mention('old','ig_charlie','2026-10-06'),weekKey:'2026-10-05'}])await queueStory(db,row);
 const keys=['story:ig_alice:s1','story:ig_alice:s2','story:ig_bob:s3','story:ig_charlie:old','missing'];
 const out=await (await w.reviewAdminStoryBatch(batchRequest(batchBody(keys)),{CFF_ADMIN_UID:'admin-test',DB:db})).json();
 assert.deepEqual(out.results.map(r=>r.ok),[true,false,true,false,false]);assert.match(out.results[1].error,/já pontuou/);assert.match(out.results[3].error,/outra semana/);
 assert.equal(count(db,'awards'),2);assert.equal(db.sqlite.prepare('SELECT SUM(points_all) AS total FROM users').get().total,10);
 assert.equal(db.queries.filter(sql=>sql.startsWith('DELETE FROM community_response_cache WHERE cache_key LIKE')).length,1);
 const retry=await (await w.reviewAdminStoryBatch(batchRequest(batchBody(keys)),{CFF_ADMIN_UID:'admin-test',DB:db})).json();
 assert(retry.results[0].alreadyReviewed);assert(retry.results[2].alreadyReviewed);assert.equal(count(db,'awards'),2);
 assert.equal(db.queries.filter(sql=>sql.includes('mention_key IN (SELECT value FROM json_each')).length,2);
});
test('bulk approvals and post selectors reuse bounded Meta metadata but still verify each story timestamp',async t=>{
 const db=fixture();for(const row of [mention('one'),mention('two','ig_bob'),{...mention('old','ig_charlie','2026-10-06'),weekKey:'2026-10-05'}])await queueStory(db,{...row,accountId:'account'});
 const calls=adminFetch(t,{media:{data:[{id:'post1',permalink:post().url,timestamp:'2026-10-13T10:00:00-03:00',caption:'Publicação da Central'}]}}),env={CFF_ADMIN_UID:'admin-test',DB:db,INSTAGRAM_ACCESS_TOKEN:'test'};
 const url=new URL('https://test/api/admin/story-posts?key=story%3Aig_alice%3Aone'),req=new Request(url,{headers:{Authorization:'Bearer '+adminTestToken}});
 const catalog=await (await w.getAdminStoryPosts(req,env,url)).json();assert.equal(catalog.weekPosts.length,1);
 const out=await (await w.reviewAdminStoryBatch(batchRequest({...batchBody(['story:ig_alice:one','story:ig_bob:two','story:ig_charlie:old']),publishedAt:'2026-10-05T10:00:00-03:00'}),env)).json();
 assert.deepEqual(out.results.map(r=>r.ok),[true,true,false]);assert.equal(out.results[0].story.verification,'meta');assert.equal(out.results[0].story.publishedAt,publishedAt);
 assert.equal(calls.filter(url=>url.includes('graph.instagram.com')).length,1);assert.equal(calls.filter(url=>url.includes('adminDrafts.json')).length,2);
});
test('bulk keeps the daily cap and a failed credit leaves only its own story pending and retryable',async t=>{
 const db=fixture();adminFetch(t);for(let i=0;i<3;i++){await queueStory(db,mention('previous'+i));await approve(db,'previous'+i,post('previous'+i));}
 for(const row of [mention('capped'),mention('failed','ig_fail'),mention('good','ig_bob')])await queueStory(db,row);
 db.sqlite.exec("CREATE TRIGGER fail_one_review BEFORE INSERT ON monthly_users WHEN NEW.user_key='ig_fail' BEGIN SELECT RAISE(ABORT,'simulated credit failure'); END;");
 const oldLog=console.error;console.error=()=>{};let out;try{out=await (await w.reviewAdminStoryBatch(batchRequest(batchBody(['story:ig_alice:capped','story:ig_fail:failed','story:ig_bob:good'])),{CFF_ADMIN_UID:'admin-test',DB:db})).json();}finally{console.error=oldLog;}
 assert.deepEqual(out.results.map(r=>r.ok),[false,false,true]);assert.match(out.results[0].error,/3 stories/);assert.equal(out.results[1].status,503);assert.equal(count(db,'awards'),4);
 assert.equal(db.sqlite.prepare("SELECT status FROM story_reviews WHERE user_key='ig_fail'").get().status,'pending');assert.equal(db.sqlite.prepare("SELECT COUNT(*) n FROM users WHERE user_key='ig_fail'").get().n,0);
 db.sqlite.exec('DROP TRIGGER fail_one_review');const retry=await (await w.reviewAdminStoryBatch(batchRequest(batchBody(['story:ig_fail:failed'])),{CFF_ADMIN_UID:'admin-test',DB:db})).json();assert(retry.results[0].ok);assert.equal(count(db,'awards'),5);
});
test('bulk rejection reverses approved credit without fetching posts',async t=>{
 const db=fixture();for(const row of [mention('approved'),mention('pending','ig_bob')])await queueStory(db,row);await approve(db,'approved');const calls=adminFetch(t);
 const out=await (await w.reviewAdminStoryBatch(batchRequest({keys:['story:ig_alice:approved','story:ig_bob:pending'],decision:'reject',note:'Publicação repetida'}),{CFF_ADMIN_UID:'admin-test',DB:db,INSTAGRAM_ACCESS_TOKEN:'test'})).json();
 assert.deepEqual(out.results.map(r=>r.ok),[true,true]);assert(out.results[0].reversed);assert.equal(out.results[1].story.note,'Publicação repetida');assert.equal(count(db,'awards'),0);assert.equal(calls.length,1);
});
test('automatic Story credits obey the daily cap and rejected mentions stay rejected on replay',async()=>{
 const db=fixture();for(let i=0;i<5;i++)await queueStory(db,mention('auto'+i));
 const wrong=await reviewStory(db,'story:ig_alice:auto0','approved',{key:'incorrect',url:'',publishedAt:eventAt,verification:'auto'},'system:auto');
 assert.equal(wrong.status,409);
 const results=await Promise.all(Array.from({length:5},(_,i)=>autoApproveStory(db,'story:ig_alice:auto'+i)));
 assert.equal(results.filter(r=>r.row?.status==='approved').length,3);
 assert.equal(count(db,'awards'),3);
 const credited=results.find(r=>r.row?.status==='approved').row;
 const rejected=await reviewStory(db,credited.mention_key,'rejected',null,'admin','Não mostra a publicação da Central');
 assert(rejected.reversed);
 assert.equal((await autoApproveStory(db,credited.mention_key)).row.status,'rejected');
 assert.equal(count(db,'awards'),2);
});

test('recovery credits eligible mentions from the current week once, using their original days',async()=>{
 const db=fixture(),old={...mention('old','ig_alice','2026-10-06'),weekKey:'2026-10-05'};
 await queueStory(db,old);
 for(let i=0;i<5;i++)await queueStory(db,mention('current'+i));
 db.sqlite.prepare("INSERT INTO awards VALUES('comments','ig_alice','alice','comment','post',18,'2026-10-13','2026-10',?)").run(eventAt);
 await w.recoverCurrentWeekStories({DB:db},eventAt+3000);
 await w.recoverCurrentWeekStories({DB:db},eventAt+3000);
 assert.deepEqual(db.sqlite.prepare("SELECT source_id,points,day_key FROM awards WHERE type='story'").all().map(r=>({...r})),[{source_id:'auto:current0',points:5,day_key:'2026-10-13'}]);
 assert.equal(db.sqlite.prepare('SELECT status FROM story_reviews WHERE mention_key=?').get(old.key).status,'pending');
});
test('rejection preserves legacy totals and other activity, and rolls back all writes on failure',async()=>{
 const db=fixture();await queueStory(db,mention('s'));await approve(db,'s');
 db.sqlite.exec("UPDATE users SET points_all=points_all+100;UPDATE monthly_users SET points=points+100;INSERT INTO awards VALUES('comment','ig_alice','alice','comment','post',2,'2026-10-13','2026-10',1);UPDATE users SET points_all=points_all+2;UPDATE monthly_users SET points=points+2;");
 db.sqlite.exec("CREATE TRIGGER fail_reversal BEFORE DELETE ON awards BEGIN SELECT RAISE(ABORT,'reversal outage'); END;");
 await assert.rejects(reviewStory(db,'story:ig_alice:s','rejected',null,'admin'),/reversal outage/);assert.equal(db.sqlite.prepare('SELECT status FROM story_reviews').get().status,'approved');assert.equal(count(db,'awards'),2);assert.equal(count(db,'story_rejection_context'),0);
 db.sqlite.exec('DROP TRIGGER fail_reversal');await reviewStory(db,'story:ig_alice:s','rejected',null,'admin');
 const u=db.sqlite.prepare('SELECT * FROM users').get(),m=db.sqlite.prepare('SELECT * FROM monthly_users').get();assert.equal(u.points_all,102);assert.equal(m.points,102);assert.equal(u.story_mentions_all,0);assert.equal(u.active_days_all,1);assert.equal(m.active_days,1);assert.equal(count(db,'active_days'),1);assert.equal(count(db,'story_daily'),0);assert.equal(count(db,'awards'),1);
});
test('rejection removes dependent bonuses from their original month and preserves unrelated awards',async()=>{
 const db=fixture(),r={...mention('s','ig_alice','2026-11-01'),weekKey:'2026-10-26'};await queueStory(db,r);await reviewStory(db,r.key,'approved',post('nov1',Date.parse('2026-11-01T10:00:00-03:00')),'admin');
 db.sqlite.exec("INSERT INTO active_days VALUES('ig_alice','2026-10-26'),('ig_alice','2026-10-27');UPDATE users SET active_days_all=3,points_all=65;INSERT INTO monthly_users VALUES('2026-10','ig_alice','alice',60,0,0,2,1);INSERT INTO awards VALUES('mix','ig_alice','alice','bonus_mix','week',10,'2026-10-30','2026-10',1),('mission','ig_alice','alice','bonus_mission','week',20,'2026-10-30','2026-10',1),('streak','ig_alice','alice','bonus_streak_3','week',10,'2026-10-30','2026-10',1),('unrelated','ig_alice','alice','bonus_posts_5','week',20,'2026-10-30','2026-10',1);");
 await reviewStory(db,r.key,'rejected',null,'admin');assert.equal(db.sqlite.prepare('SELECT points_all FROM users').get().points_all,20);assert.equal(db.sqlite.prepare("SELECT points FROM monthly_users WHERE month_key='2026-10'").get().points,20);assert.equal(db.sqlite.prepare("SELECT points FROM monthly_users WHERE month_key='2026-11'").get().points,0);assert.equal(db.sqlite.prepare('SELECT active_days_all FROM users').get().active_days_all,2);assert.equal(count(db,'awards'),1);assert.equal(db.sqlite.prepare('SELECT award_key FROM awards').get().award_key,'unrelated');
});
test('unverified bulk approval is rejected; verified matching posts can be approved in bulk',async t=>{
 const db=fixture();
 await queueStory(db,mention('a'));
 await queueStory(db,mention('b','ig_bob'));
 const calls=adminFetch(t);
 const auto={keys:['story:ig_alice:a','story:ig_bob:b'],decision:'approve',auto:true,confirmSamePost:true};
 assert.equal((await w.reviewAdminStoryBatch(batchRequest(auto),{CFF_ADMIN_UID:'admin-test',DB:db})).status,400);
 assert.equal(count(db,'awards'),0);
 const out=await(await w.reviewAdminStoryBatch(batchRequest(batchBody(auto.keys)),{CFF_ADMIN_UID:'admin-test',DB:db,INSTAGRAM_ACCESS_TOKEN:'test'})).json();
 assert(out.results.every(r=>r.ok));
 assert.equal(out.results.filter(r=>r.story.status==='approved').length,2);
 assert.equal(count(db,'awards'),2);
 assert.equal(calls.filter(url=>url.includes('graph.')).length,0);
});
test('administrator email cannot bypass a different pinned UID or a missing identity policy',async t=>{
 const original=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;return new Response('{}')};t.after(()=>globalThis.fetch=original);
 const db=fixture(),url=new URL('https://test/api/admin/stories');
 for(const env of [{DB:db},{DB:db,CFF_ADMIN_UID:'another-user'}]){
  const req=new Request(url,{headers:{Authorization:'Bearer '+adminTestToken}});
  assert.equal((await w.getAdminStories(req,env,url)).status,401);
 }
 assert.equal(calls,0,'unmatched UID is rejected before any database or Auth lookup');
});

test('the private owner check-in credits its existing ranking identity only once per Brasília day',async()=>{
 const db=fixture();
 db.sqlite.prepare("INSERT INTO users(user_key,instagram_id,username) VALUES('ig_owner','owner','nakataff')").run();
 const first=await w.recordOwnerCheckin({DB:db});
 const second=await w.recordOwnerCheckin({DB:db});
 assert.equal(first.points,1);
 assert.equal(second.alreadyCheckedIn,true);
 assert.equal(first.dayKey,second.dayKey);
 assert.equal(db.sqlite.prepare("SELECT SUM(points) AS points FROM awards WHERE user_key='ig_owner' AND type='checkin'").get().points,1);
 const publicRequest=new Request('https://test/api/owner-checkin',{method:'POST'});
 assert.equal((await w.default.fetch(publicRequest,{DB:db},{})).status,404);
});

test('pause acknowledges signed Instagram activity without awarding points or recovering pending stories',async()=>{
 const db=fixture(), env={DB:db,META_APP_SECRET:'pause-test',PAUSE_INSTAGRAM_REWARDS:'true'};
 const story=mention('pending');
 await queueStory(db,story);
 const comment={id:'c',from:{id:'alice',username:'alice'},media:{id:'p',timestamp:new Date().toISOString()}};
 const body=JSON.stringify({object:'instagram',entry:[{time:Date.now(),field:'comments',value:comment,changes:[{field:'comments',value:comment}],messaging:[{sender:{id:'alice'},timestamp:Date.now(),message:{attachments:[{type:'story_mention',payload:{id:'new'}}]}}]}]});
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.META_APP_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const sig=Buffer.from(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(body))).toString('hex');
 const req=new Request('https://test/webhook',{method:'POST',headers:{'x-hub-signature-256':'sha256='+sig},body});
 assert.equal((await w.receiveWebhook(req,env)).status,200);
 await w.recoverCurrentWeekStories(env,story.timestamp);
 assert.equal(count(db,'awards'),0);assert.equal(count(db,'story_reviews'),1);
 assert.equal(db.sqlite.prepare('SELECT status FROM story_reviews').get().status,'pending');
});
