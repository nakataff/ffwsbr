#!/usr/bin/env node
// Gera data/planejador-elencos.json: pessoas, números por competição, times e elencos usados por /planejador-de-elencos.html
//   node scripts/build-planejador.mjs             refaz com as fontes do repositório (mantém os elencos já salvos)
//   node scripts/build-planejador.mjs --elencos   também busca os elencos atuais no cadastro de carreiras (rede)
//   node scripts/build-planejador.mjs --check     só confere
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url),root=path.join(path.dirname(fileURLToPath(import.meta.url)),'..'),OUT='data/planejador-elencos.json';
const has=p=>fs.existsSync(path.join(root,p)),json=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const API='https://cff-camp-notifications.nakataffb4.workers.dev/careers/team';

/* FFWS Brasil 2027: os 12 primeiros da WB 2026 S2 e os 2 da LAFF 2026 S2 que subiram (LOOPS e PHOENIX HAWK).
   Times que já começam no planejamento e a cor do cabeçalho de cada um. */
const START=['LOUD SNICKERS','FLUXO W7M','LOS','INFLUENCE RAGE','TEAM SOLID','ALPHA7','INTZ','RUSH GAMING','RISE GAMING','LOOPS','PHOENIX HAWK','CPT VOX','AFROGAMES','SX TET'];
// Lista inicial anterior: plano salvo que ainda tem só ela passa para a nova.
const START_OLD=['LOUD SNICKERS','FLUXO W7M','LOS','INFLUENCE RAGE','TEAM SOLID','ALPHA7','INTZ','RUSH GAMING','RISE GAMING','LOOPS','CIVIS','CPT VOX','AFROGAMES','VASCO ESPORTS'];
// Movimentações do Mercado da Bala contam a partir do fim da WB 2026 S2.
const SINCE='2026-10-12';
const EXTRA=['CIVIS','VASCO ESPORTS','E1 SPORTS','ANGELS OUTPLAY','VIRTUS PRO','AXS FUSION','TL RISE','KABUM! FDS','ANTISOCIAL TEAM','DUX INVICTUS','TEAM APEX GAMING'];
const COLORS={'LOUD SNICKERS':'#3f7d2c',LOUD:'#3f7d2c','FLUXO W7M':'#2a2a2e',LOS:'#2c1a12','INFLUENCE RAGE':'#7b3fa0','TEAM SOLID':'#c9971c',ALPHA7:'#3b5323',INTZ:'#35363b','RUSH GAMING':'#2b2527','RISE GAMING':'#d3a007',LOOPS:'#1f5f8f',CIVIS:'#2f4f8f','CPT VOX':'#5a3a86',AFROGAMES:'#1f6b4f','SX TET':'#7a2340','VASCO ESPORTS':'#33343a','E1 SPORTS':'#2f62b0','ANGELS OUTPLAY':'#a01f63','VIRTUS PRO':'#c75a12','PHOENIX HAWK':'#243a63','PAIN GAMING':'#8c1f2b'};
// Siglas soltas e nomes repetidos do catálogo de escudos.
const SKIP=new Set(['AG','ARG','AUR','AVD','BRU','FL','FLCN','HV','SE','TM','MQ','WAG','KBM! FDS','TEAM ANTISOCIAL','LOUD','RS TET','TET','FLAMENGO B4','GOW ADVANCED7','BTR'].map(norm));

const COMPS=[['LBFF 1',2020],['LBFF 3',2020],['LBFF 4',2021],['LBFF 5',2021],['LBFF 6',2021],['LBFF 7',2022],['LBFF 8',2022],['LBFF 9',2023],['WB 2024 F1',2024],['WB 2024 F2',2024],['WB 2025 S1',2025],['WB 2025 S2',2025],['WB 2026 S1',2026,'s1'],['Copa FF 2026',2026,'copa'],['LAFF 2026 S1',2026],['EWC 2026',2026,'ewc'],['WB 2026 S2',2026,'s2'],['FFWS Global Finals 2026',2026,'world'],['LAFF 2026 S2',2026]]
 .map(([name,year,rx])=>({id:norm(name),name,year,rx}));
const byRx=new Map(COMPS.filter(c=>c.rx).map(c=>[c.rx,c.id]));
// Ordem das colunas: abates, quedas, dano, quedas com dano, assistências, quedas com assistências, abates do time e próprios nas mesmas quedas.
const row=(k,q,d=0,dq=0,a=0,aq=0,st=0,sk=0)=>[k,q,d,dq,a,aq,st,sk];
const trim=r=>{const out=r.slice();while(out.length>2&&!out.at(-1))out.pop();return out;};

const people=new Map,lookup=new Map;
const photoSet=new Map(json('data/career-photo-catalog.json').photos.filter(p=>p.kind!=='coach').map(p=>[norm(p.name),p.path]));
const coachPhoto=new Map(json('data/career-photo-catalog.json').photos.filter(p=>p.kind==='coach').map(p=>[norm(p.name),p.path]));
// Silhueta preta salva como se fosse foto de alguns jogadores: melhor mostrar o nome.
const blank=createHash('md5').update(fs.readFileSync(path.join(root,'home-assets/players/seven7zk.webp'))).digest('hex');
const real=p=>p.startsWith('/')&&createHash('md5').update(fs.readFileSync(path.join(root,decodeURI(p)))).digest('hex')===blank?'':p;
const photo=value=>real(findPhoto(value));
function findPhoto(value){
 const raw=String(value||'').split('#')[0].replace(/^\//,'');
 if(!raw||/^(silhueta|escudo)\.webp/i.test(raw))return '';
 if(/^https:/i.test(raw)){const focus=String(value).match(/#circulo=([\d.]+)_([\d.]+)/);return raw+(focus?'#'+focus[1]+'_'+focus[2]:'');}
 const file=raw.split('/').pop();
 for(const thumb of raw.startsWith('player-photos/s2/')?['player-photos/thumbs/'+file]:raw.includes('/')?[]:['player-photos/thumbs/raiz/'+file])if(has(thumb))return '/'+thumb;
 return has(decodeURI(raw))?'/'+raw:'';
}
const ROLE={RUSH:'RUSH',RUSHER:'RUSH','3º HOMEM':'RUSH',GRAN:'BOMBA',GRANADEIRO:'BOMBA',GRANADER:'BOMBA',BOMBER:'BOMBA',SUP:'SUP',SUPORTE:'SUP',SUPPORT:'SUP',SNIPER:'SUP'};
const role=v=>ROLE[String(v||'').trim().toUpperCase()]||'';
function person(id,data={}){
 let p=people.get(id);if(!p)people.set(id,p={id,name:data.name||id,aliases:new Set,photo:'',role:'',country:'',team:'',kind:'player',stats:{}});
 for(const a of data.aliases||[])if(norm(a)&&norm(a)!==norm(p.name))p.aliases.add(a);
 p.photo||=photo(data.photo);p.role||=role(data.role);p.country||=data.country||'';p.team||=data.team||'';
 return p;
}
function stat(p,comp,phase,r){
 if(!comp||!r[1])return;
 const s=p.stats[comp]??=[row(0,0),row(0,0)],add=i=>{s[i]=s[i].map((v,j)=>v+(r[j]||0));};
 add(0);if(phase==='final')add(1);
}
// Perfis brasileiros: LBFF e WB até 2025 só têm abates e quedas.
const past=new Set(COMPS.filter(c=>c.year<2026).map(c=>c.name));
const files=['player-data/historical.json',...fs.readdirSync(path.join(root,'player-data/s2')).sort().map(f=>'player-data/s2/'+f)];
const profiles=files.flatMap(f=>Object.values(json(f).players));
// O perfil da WB S2 é mais completo que o histórico quando os dois existem.
const unique=new Map;for(const p of profiles){const old=unique.get(p.id);if(!old||(p.editions||[]).length>=(old.editions||[]).length)unique.set(p.id,p);}
for(const src of unique.values()){
 const p=person(src.id,{name:src.name,aliases:src.aliases,photo:src.photo,role:src.role,country:src.country,team:src.currentTeam||src.lastTeam});
 for(const e of src.editions||[])if(past.has(e.edition))stat(p,norm(e.edition),'',row(e.kills,e.matches));
}
// 2026: mesmos números do comparador do Raio-X.
const rx=json('player-rx-data/2026/comparador.json'),countries=json('player-rx-data/2026/nationalities.json').countries,F=Object.fromEntries(rx.fields.map((f,i)=>[f,i]));
for(const src of json('player-rx-data/2026/index.json').players){
 const p=person(src.id,{name:src.name,photo:src.photo,country:countries[src.id],role:rx.players[src.id]?.r,team:src.teams.at(-1)?.name});
 if(rx.players[src.id]?.r)p.role=role(rx.players[src.id].r);
 for(const [key,rows] of Object.entries(rx.scopes)){const r=rows[src.id];if(!r)continue;const [event,phase]=key.split('|');
  stat(p,byRx.get(event),phase,row(r[F.k],r[F.q],r[F.d],r[F.dq],r[F.a],r[F.aq],r[F.shareTotal],r[F.share]));}
}
// LAFF: os vínculos entre nicks e perfis já conferidos pelo site.
const laff=require('./build-search-laff.cjs').current(),laff2=json('laff-2026-s2/data.json'),firstRoles=new Map(json('dados laff/jogadores.json').map(p=>[norm(p.jogador),p.role]));
const s1=json('dados laff/abates.json').fases,firstId=new Map;
for(const [id,e] of laff.firstById)for(const n of [e.old?.jogador,e.p?.name].filter(Boolean))firstId.set(norm(n),id);
for(const e of laff.entries)person(e.id,{name:e.p.name,aliases:[e.old?.jogador].filter(Boolean),team:e.t.name,role:firstRoles.get(norm(e.old?.jogador)),country:'br'});
const alias=new Map;for(const a of json('player-data/aliases.json').players)for(const n of new Set([a.name,...a.aliases].map(norm)))alias.set(n,alias.has(n)?null:a.id);
const missed=[];
for(const [phase,rows] of Object.entries(s1))for(const r of rows){
 const key=norm(r.jogador),id=laff.entries.find(e=>e.old&&norm(e.old.jogador)===key)?.id||firstId.get(key)||alias.get(key);
 if(!id){missed.push(r.jogador);continue;}
 stat(person(id,{name:r.jogador,role:firstRoles.get(key),team:r.equipe,country:'br'}),'laff2026s1',phase,row(r.abates,r.quedas));
}
const byUid=new Map(laff.entries.map(e=>[String(e.p.uid),e.id]));
for(const e of laff.entries)stat(people.get(e.id),'laff2026s2','classificatoria',row(e.p.kills,e.p.matches,e.p.damage,e.p.matches,e.p.assists,e.p.matches));
for(const phase of ['repescagem','final'])for(const r of laff2.stages[phase].players||[]){const id=byUid.get(String(r.uid));if(id)stat(people.get(id),'laff2026s2',phase,row(r.kills,r.matches));else missed.push(r.name);}

/* Times e escudos */
const teams=new Map;
for(const l of json('data/team-logo-catalog.json').logos){
 const k=norm(l.name);if(SKIP.has(k))continue;const old=teams.get(k);
 if(old&&(old.logo.startsWith('/')||!l.path.startsWith('/')))continue;
 teams.set(k,{name:l.name,logo:l.path,aliases:l.aliases});
}
for(const n of [...START,...EXTRA])if(!teams.has(norm(n)))throw Error('Time sem escudo no catálogo: '+n);

/* Elencos do cadastro de carreiras */
const old=has(OUT)?json(OUT):{rosters:{},rosterAt:''};let rosters=old.rosters,rosterAt=old.rosterAt;
if(process.argv.includes('--elencos')){
 rosters={};
 for(const name of [...START,...EXTRA]){
  const r=await fetch(API+'?'+new URLSearchParams({id:name,view:'roster-v1',scope:'current'})),data=await r.json();
  if(!r.ok)throw Error(name+': '+(data.error||r.status));if(data.hasMore)throw Error(name+': elenco com mais de uma página');
  const seen=new Set;
  rosters[name]=data.entries.filter(e=>e.isCurrent&&!seen.has(e.personId)&&seen.add(e.personId)).map(e=>[e.personId,e.name.replace(/\s*\((?:coach|analista|manager)\)$/i,''),e.role,e.status==='active'?'':e.status,photo(e.photo)]);
 }
 rosterAt=new Date().toISOString().slice(0,10);
}
/* Correções confirmadas pelo RYDER em 02/01/2027: o elenco da LOOPS é o que jogou a LAFF 2026 S2 e o coach é o Ninja; quatro da CIVIS saíram antes da LAFF.
   `out` vira saída confirmada, `drop` nunca foi do time e `add` entra. Também vale para planos já salvos (uma vez só). */
const FIXES=[{id:'loops-20270102',team:'LOOPS',out:[['draxx7','Draxx7'],['iguinmvp','IguiNmvp']],drop:['staff-s2-vt'],add:[['ninja','Ninja','head_coach']]},
 {id:'civis-20270102',team:'CIVIS',out:[['soares','SOARES'],['hugo7','Hugo7'],['destroi7','Destroi7'],['lukasz','LukaSZ']],drop:[],add:[]}];
for(const f of FIXES){
 const skip=new Set([...f.drop,...f.out.map(e=>e[0]),...f.add.map(e=>e[0])]),keep=(rosters[f.team]||[]).filter(e=>!skip.has(e[0]));
 rosters[f.team]=[...keep,...f.add.map(([id,n,r])=>[id,n,r,'','']),...f.out.map(([id,n])=>[id,n,'player','left',''])];
 for(const id of f.drop){const p=people.get(id);if(p?.team===f.team)p.team='';}
}
// O cadastro tem gente repetida com o mesmo nick no mesmo time: fica o registro que tem números.
for(const team of Object.keys(rosters)){const best=new Map;for(const e of rosters[team]){const k=norm(e[1]),n=id=>Object.keys(people.get(id)?.stats||{}).length,old=best.get(k);if(!old||n(e[0])>n(old[0]))best.set(k,e);}rosters[team]=[...best.values()];}
for(const e of Object.values(rosters).flat())if(e[4]&&!real(e[4].split('#')[0]))e[4]='';
const STAFF={head_coach:'COACH',coach:'COACH',assistant_coach:'COACH',analyst:'ANALISTA',manager:'MANAGER'};
for(const [team,list] of Object.entries(rosters))for(const [id,name,r,,ph] of list){
 const nick=name.replace(/\s*\((?:coach|analista|manager)\)$/i,''),p=person(id,{name:nick});p.name=nick;p.team=team;if(ph)p.photo=ph;if(r!=='player'){p.kind='staff';p.role=STAFF[r]||'COACH';}
}
for(const p of people.values())p.photo||=photo((p.kind==='staff'?coachPhoto:photoSet).get(norm(p.name))||'');

// O Mercado da Bala escreve este nick de outro jeito.
for(const [id,nick] of [['neyawp','NEYAWP']])people.get(id).aliases.add(nick);

const list=[...people.values()].filter(p=>p.kind==='staff'||Object.keys(p.stats).length||Object.values(rosters).some(l=>l.some(e=>e[0]===p.id))).filter(p=>norm(p.name)&&!/^#/.test(p.name)).sort((a,b)=>a.id.localeCompare(b.id)).map(p=>{
 const o={i:p.id,n:p.name};const al=[...p.aliases].filter(a=>norm(a)!==norm(p.name));if(al.length)o.a=al;
 if(p.photo)o.p=p.photo;if(p.role)o.r=p.role;if(p.country&&p.country!=='br')o.c=p.country;if(p.team)o.t=p.team;if(p.kind==='staff')o.k=1;
 const s={};for(const [c,[all,final]] of Object.entries(p.stats))s[c]=final[1]?[trim(all),trim(final)]:[trim(all)];if(Object.keys(s).length)o.s=s;return o;
});
// Quem ficou sem time sai dos elencos do cadastro, mas continua aparecendo em Saídas.
const listed=new Set(list.map(p=>p.i));list.push(...(old.people||[]).filter(p=>!listed.has(p.i)));list.sort((a,b)=>a.i.localeCompare(b.i));
const out={schema:1,rosterAt,comps:COMPS.map(({id,name,year})=>({id,name,year,final:list.some(p=>p.s?.[id]?.[1])})),start:START,startOld:START_OLD,since:SINCE,
 teams:[...teams.values()].sort((a,b)=>a.name.localeCompare(b.name)).map(t=>({n:t.name,l:t.logo,...(t.aliases.length?{a:t.aliases}:{}),...(COLORS[t.name]?{c:COLORS[t.name]}:{})})),rosters,fixes:FIXES,people:list};
const text=JSON.stringify(out)+'\n';
if(process.argv.includes('--check')){if(!has(OUT)||fs.readFileSync(path.join(root,OUT),'utf8')!==text){console.error(OUT+' desatualizado: rode node scripts/build-planejador.mjs');process.exit(1);}console.log('planejador em dia');}
else{fs.writeFileSync(path.join(root,OUT),text);console.log(list.length+' pessoas, '+teams.size+' times, '+Math.round(text.length/1024)+' KB; sem vínculo: '+([...new Set(missed)].join(', ')||'nenhum'));}
