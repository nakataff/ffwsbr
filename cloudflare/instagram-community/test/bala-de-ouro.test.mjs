import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {BALA_PLAYERS} from '../bala-players.js';
import {BALA_SCHEMA,IP_NEW_VOTERS_PER_DAY,cleanConfig,computeResults,createBalaService,defaultConfig,network} from '../bala-de-ouro.js';

const T0=Date.parse('2027-01-10T15:00:00Z'),HOUR=3_600_000;
function fixture(){
 const sqlite=new DatabaseSync(':memory:');for(const sql of BALA_SCHEMA)sqlite.exec(sql);
 const DB={prepare(q){const s=sqlite.prepare(q);return{bind:(...p)=>({first:async()=>s.get(...p)||null,all:async()=>({results:s.all(...p)}),run:async()=>({meta:{changes:Number(s.run(...p).changes)}})})};},
  async batch(list){sqlite.exec('BEGIN');try{const out=[];for(const x of list)out.push(await x.run());sqlite.exec('COMMIT');return out;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
 const clock={at:T0};
 const handle=createBalaService({now:()=>clock.at,
  json:(data,status)=>new Response(JSON.stringify(data),{status}),
  verifyAdmin:async r=>r.headers.get('Authorization')==='Bearer admin',
  verify:async token=>{const [provider,email,uid='u']=token.split('|');if(!email)throw Object.assign(Error('Sessão expirada.'),{status:401});return{uid,provider,email,email_verified:true};}});
 async function call(path,{body,token,ip='1.1.1.1'}={}){
  const request=new Request('https://api.test'+path,{method:body?'POST':'GET',headers:{...(token?{Authorization:'Bearer '+token}:{}),'CF-Connecting-IP':ip},...(body?{body:JSON.stringify(body)}:{})});
  const r=await handle(request,{DB},new URL(request.url));return{status:r.status,...await r.json()};
 }
 const admin=body=>call('/api/admin/bala-de-ouro',{token:'admin',body});
 const vote=(email,votes,extra={})=>call('/api/bala-de-ouro/vote',{token:'google.com|'+email+'|'+(extra.uid||'u'),body:{votes},...extra});
 return{clock,call,admin,vote,sqlite};
}
function config(){
 return {...defaultConfig(),visible:true,opensAt:T0+HOUR,closesAt:T0+5*HOUR,categories:[
  {id:'equipe',name:'Melhor Equipe',publicOnly:false,nominees:[{id:'a',name:'A'},{id:'b',name:'B'}]},
  {id:'craque',name:'Craque da Tropa',publicOnly:true,nominees:[{id:'x',name:'X'},{id:'y',name:'Y'}]}]};
}
async function ready(){const f=fixture();const r=await f.admin({operation:'save',revision:0,config:config()});assert.equal(r.status,200,r.error);f.clock.at=T0+2*HOUR;return f;}

test('os indicados iniciais aparecem antes da abertura e o admin pode ocultar',async()=>{
 const f=fixture();f.clock.at=Date.parse('2026-12-27T23:59:00-03:00');assert.equal(defaultConfig().categories.length,9);assert.equal(defaultConfig().juryWeight,70);
 const early=await f.call('/api/bala-de-ouro');assert.equal(early.phase,'scheduled');assert.equal(early.categories.length,9);
 assert.equal((await f.vote('a@gmail.com',{'melhor-equipe':'los'})).status,409);
 for(const [date,phase] of [['2026-12-28T00:00:00-03:00','open'],['2027-01-11T23:58:59-03:00','open'],['2027-01-11T23:59:00-03:00','closed']]){f.clock.at=Date.parse(date);assert.equal((await f.call('/api/bala-de-ouro')).phase,phase,date);}
 assert.equal((await f.admin({operation:'save',revision:0,config:{...defaultConfig(),visible:false}})).status,200);
 assert.deepEqual(await f.call('/api/bala-de-ouro'),{status:200,ok:true,phase:'hidden',edition:'2026'});
 const draft=defaultConfig();assert(draft.categories.every(c=>c.nominees.length===(c.open?0:5)));assert.deepEqual(draft.categories.filter(c=>c.open).map(c=>c.id),['craque-da-tropa']);assert.deepEqual(draft.categories.filter(c=>c.publicOnly).map(c=>c.id),['craque-da-tropa']);
 assert.deepEqual(cleanConfig(draft),draft);for(const n of draft.categories.flatMap(c=>c.nominees))assert(existsSync(new URL('../../../'+n.image,import.meta.url)),n.image);
 draft.categories[1].nominees.length=1;assert.throws(()=>cleanConfig({...draft,visible:true,opensAt:1,closesAt:2}),/2 indicados em Melhor Rush/);
 assert.throws(()=>cleanConfig({...config(),categories:[{id:'z',name:'Z',nominees:[{id:'n',name:'N',image:'javascript:alert(1)'}]}]}),/imagem/);
 assert.equal(cleanConfig({...config(),categories:[{id:'z',name:'Z',nominees:[{id:'n',name:'N',image:'A7 2.webp'},{id:'m',name:'M',image:'https://x.com/a.png'}]}]}).categories[0].nominees[0].image,'A7%202.webp');
});
test('links de Raio-X apontam para atletas e times que existem',async()=>{
 const {readFileSync}=await import('node:fs'),read=path=>JSON.parse(readFileSync(new URL('../../../'+path,import.meta.url),'utf8'));
 const known=new Set([...read('player-rx-data/2026/index.json').players.map(p=>'jogador:'+p.id),...read('team-rx-data/2026/index.json').teams.map(t=>'time:'+t.id)]);
 for(const n of [...defaultConfig().categories.flatMap(c=>c.nominees),...BALA_PLAYERS.filter(p=>p.rx)])assert(known.has(n.rx),n.id+' '+n.rx);
 const c=config();c.categories[0].nominees[0].rx='javascript:alert(1)';assert.throws(()=>cleanConfig(c),/Raio-X/);
});
test('categoria aberta aceita qualquer jogador da lista, sem indicados cadastrados',async()=>{
 const f=fixture(),c=config();c.categories[1]={...c.categories[1],open:true,nominees:[]};
 assert.equal((await f.admin({operation:'save',revision:0,config:c})).status,200);f.clock.at=T0+2*HOUR;
 const shown=await f.call('/api/bala-de-ouro');assert.equal(shown.categories[1].nominees.length,BALA_PLAYERS.length);
 assert.deepEqual(await f.call('/api/bala-de-ouro?resumo=1'),{status:200,ok:true,phase:'open',opensAt:c.opensAt,closesAt:c.closesAt});
 const last=BALA_PLAYERS.at(-1).id;
 assert.equal((await f.vote('a@gmail.com',{craque:last,equipe:'a'})).status,200);assert.equal((await f.vote('b@gmail.com',{craque:'inventado'})).status,409);
 let view=await f.admin();assert.equal(view.results[1].nominees[0].id,last);assert.equal(view.results[1].nominees.length,10);
 const closed=structuredClone(view.config);closed.categories[1].open=false;closed.categories[1].nominees=[{id:'x',name:'X'},{id:'y',name:'Y'}];
 assert.match((await f.admin({operation:'save',revision:view.revision,config:closed})).error,/já recebeu votos/);
 f.clock.at=T0+6*HOUR;view=await f.admin({operation:'publish'});assert.equal(view.status,200,view.error);
 const done=await f.call('/api/bala-de-ouro');assert.equal(done.results[1].winner,last);assert.equal(done.categories[1].nominees.length,5);assert(done.categories[1].nominees.some(n=>n.id===last));
});
test('só vota com Google e dentro do prazo',async()=>{
 const f=await ready(),votes={equipe:'a'};
 assert.equal((await f.call('/api/bala-de-ouro/vote',{body:{votes}})).status,401);
 assert.equal((await f.call('/api/bala-de-ouro/vote',{token:'password|a@x.com',body:{votes}})).status,401);
 f.clock.at=T0;assert.equal((await f.vote('a@gmail.com',votes)).status,409);
 f.clock.at=T0+5*HOUR;assert.equal((await f.vote('a@gmail.com',votes)).status,409);
 f.clock.at=T0+2*HOUR;assert.equal((await f.vote('a@gmail.com',votes)).status,200);
 assert.equal((await f.vote('a@gmail.com',{equipe:'x'})).status,409);
});
test('a mesma conta Google troca o voto, mas nunca soma outro, mesmo recriando a conta no site',async()=>{
 const f=await ready();
 await Promise.all(Array.from({length:8},()=>f.vote('a@gmail.com',{equipe:'a'})));
 const r=await f.vote('A@gmail.com',{equipe:'b'},{uid:'nova-conta',ip:'9.9.9.9'});assert.deepEqual(r.votes,{equipe:'b'});
 const view=await f.admin(),team=view.results[0];
 assert.equal(team.publicTotal,1);assert.equal(team.nominees.find(n=>n.id==='b').publicVotes,1);assert.equal(view.totals.voters,1);
 assert.equal(view.voters[0].label.toLowerCase(),'a***@gmail.com');
 assert(!JSON.stringify(f.sqlite.prepare('SELECT * FROM bala_voters').all()).includes('1.1.1.1'));
});
test('limite folgado por rede bloqueia contas novas sem travar quem já votou',async()=>{
 const f=await ready();
 for(let i=0;i<IP_NEW_VOTERS_PER_DAY;i++)assert.equal((await f.vote('u'+i+'@gmail.com',{equipe:'a'})).status,200);
 assert.equal((await f.vote('extra@gmail.com',{equipe:'a'})).status,429);
 assert.equal((await f.vote('u3@gmail.com',{equipe:'b'})).status,200);
 assert.equal((await f.vote('extra@gmail.com',{equipe:'a'},{ip:'2.2.2.2'})).status,200);
 const {networks}=await f.admin();assert.equal(networks[0].voters,40);
 const voided=await f.admin({operation:'void',scope:'network',id:networks[0].id,voided:true});
 assert.equal(voided.results[0].publicTotal,1);assert.equal(voided.totals.voided,40);
 assert.equal((await f.admin({operation:'void',scope:'network',id:networks[0].id,voided:false})).results[0].publicTotal,41);
 assert.equal(network('2804:14d:1::5'),network('2804:14d:1:0:abcd::9'));assert.notEqual(network('2804:14d:1:1::5'),network('2804:14d:1::5'));
});
test('jurado precisa do link e do código, tem uma cédula e não vota em categoria só popular',async()=>{
 const f=await ready(),juror=(await f.admin({operation:'jurorAdd',name:'Jurado 1'})).jurors[0];
 const jury=(body)=>f.call('/api/bala-de-ouro/jury',{body:{token:juror.token,code:juror.code,...body}});
 assert.equal((await jury({token:'f'.repeat(32)})).status,403);
 const open=await jury({code:' '+juror.code.slice(0,4).toLowerCase()+'-'+juror.code.slice(4)});assert.equal(open.juror,'Jurado 1');assert.deepEqual(open.categories.map(c=>c.id),['equipe']);
 assert.equal((await jury({votes:{craque:'x'}})).status,409);
 await jury({votes:{equipe:'a'}});assert.deepEqual((await jury({votes:{equipe:'b'}})).votes,{equipe:'b'});
 let view=await f.admin();assert.equal(view.results[0].juryTotal,1);
 view=await f.admin({operation:'jurorRenew',id:juror.id});assert.equal((await jury({})).status,403);assert.equal(view.results[0].juryTotal,1);
 assert.equal((await f.admin({operation:'jurorActive',id:juror.id,active:false})).results[0].juryTotal,0);
});
test('código errado repetido bloqueia o link por 15 minutos',async()=>{
 const f=await ready(),juror=(await f.admin({operation:'jurorAdd',name:'J'})).jurors[0];
 const enter=code=>f.call('/api/bala-de-ouro/jury',{body:{token:juror.token,code}});
 for(let i=0;i<6;i++)assert.equal((await enter('ERRADO')).status,403);
 assert.equal((await enter(juror.code)).status,429);f.clock.at+=16*60_000;assert.equal((await enter(juror.code)).status,200);
});
test('júri 70 e público 30: o peso decide e o desempate total não é automático',()=>{
 const c={...config(),juryWeight:70};
 const [team,craque]=computeResults(c,{jury:{equipe:{a:3,b:1},craque:{y:9}},public:{equipe:{a:10,b:90},craque:{x:2,y:1}}});
 assert.equal(team.winner,'a');assert.equal(team.nominees[0].score,55.5);assert.equal(team.nominees[1].score,44.5);
 assert.equal(craque.winner,'x');assert.equal(craque.juryTotal,0);
 const [tied]=computeResults(c,{jury:{equipe:{a:1,b:1}},public:{equipe:{a:4,b:4}}});assert(tied.tie);assert.equal(tied.winner,'');
});
test('parcial não aparece ao público; divulgação só após encerrar e fica congelada',async()=>{
 const f=await ready();await f.vote('a@gmail.com',{equipe:'a'});
 assert.equal((await f.call('/api/bala-de-ouro')).results,undefined);
 assert.equal((await f.admin({operation:'publish'})).status,409);
 f.clock.at=T0+6*HOUR;const closed=await f.call('/api/bala-de-ouro');assert.equal(closed.phase,'closed');assert.equal(closed.results,undefined);
 assert.equal((await f.admin({operation:'publish'})).status,409,'categoria sem votos exige escolha');
 const done=await f.admin({operation:'publish',winners:{craque:'y'}});assert.equal(done.status,200,done.error);
 const shown=await f.call('/api/bala-de-ouro');assert.equal(shown.phase,'published');assert.deepEqual(shown.results.map(r=>r.winner),['a','y']);
 assert(!/Votes|Total/.test(JSON.stringify(shown)));
 assert.equal((await f.admin({operation:'save',revision:done.revision,config:config()})).status,409);
});
test('admin exige sessão, detecta janelas concorrentes e protege indicado com votos',async()=>{
 const f=await ready();
 assert.equal((await f.call('/api/admin/bala-de-ouro')).status,401);
 assert.equal((await f.call('/api/admin/bala-de-ouro',{token:'google.com|x@gmail.com',body:{operation:'publish'}})).status,401);
 assert.equal((await f.admin({operation:'save',revision:0,config:config()})).status,409);
 assert.equal((await f.admin({operation:'constructor'})).status,400);
 await f.vote('a@gmail.com',{equipe:'a'});
 const c=config();c.categories[0].nominees=[{id:'b',name:'B'},{id:'c',name:'C'}];
 assert.match((await f.admin({operation:'save',revision:1,config:c})).error,/já recebeu votos/);
});
