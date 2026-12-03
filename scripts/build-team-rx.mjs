// Regenerate the static 2026 team data: node scripts/build-team-rx.mjs
import fs from 'node:fs';
import path from 'node:path';
const root=new URL('../',import.meta.url);
const paths={"s1":"ffws-br-2026-s1/stats-static.json","dates":"ffws-br-2026-s1/dates.json","stages":"ffws-br-2026-s1/stages.json","s2":"ffws-br-s2/stats/raio-x/resumo.json","world":"ffws-global-2026/stats/raio-x/resumo.json","copa":"novos-torneios/copa-ff-2026.json","ewc":"ewc 2026/abates.json","groups":"ewc 2026/classificacao.json","survival":"ewc 2026/repescagem.json","final":"ewc 2026/final.json","teams":"team-data/historical-index.json","aliases":"player-aliases.json","players":"player-data/aliases.json"};
function build(d){
 const norm=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
 const slug=s=>String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
 const known=new Map(),out=new Map(),pa=new Map(),byPlayer=new Map();
 for(const t of d.teams.teams)for(const n of [t.name,...t.aliases,t.slug]){const k=norm(n);if(!known.has(k)||t.isCurrentS2)known.set(k,t)}
 for(const [a,b] of Object.entries({"fluxo":"fluxow7m","fx":"fluxow7m","loud":"loudsnickers","buriramunitedesports":"buriramunited"})){if(known.has(b))known.set(a,known.get(b))}
 for(const p of d.players.players){byPlayer.set(p.id,p);for(const a of [p.name,...p.aliases,p.id]){const k=norm(a);if(!pa.has(k))pa.set(k,new Set());pa.get(k).add(p.id)}}
 for(const [n,as] of Object.entries(d.aliases)){const id=pa.get(norm(n));if(id?.size===1)for(const a of as){if(!pa.has(norm(a)))pa.set(norm(a),id)}}
 const explicit={"mibrlos":["los","LOS"],"los":["los","LOS"],"loud":["loud-snickers","LOUD"],"loudsnickers":["loud-snickers","LOUD"],"allgamersglobal":["all-gamers-global","All Gamers Global"],"ag":["all-gamers-global","All Gamers Global"],"agal":["all-gamers-global","All Gamers Global"],"agglobal":["all-gamers-global","All Gamers Global"],"aur":["aurora-gaming","Aurora Gaming"],"auroragaming":["aurora-gaming","Aurora Gaming"],"evos":["evos-divine","EVOS Divine"],"evosdivine":["evos-divine","EVOS Divine"],"teamflash":["team-flash","Team Flash"],"fl":["team-flash","Team Flash"],"teamfalcons":["team-falcons","Team Falcons"],"flcn":["team-falcons","Team Falcons"],"twistedminds":["twisted-minds","Twisted Minds"],"tm":["twisted-minds","Twisted Minds"],"bigetronbyvitality":["btr","Bigetron by Vitality"],"teamvitality":["btr","Bigetron by Vitality"],"btr":["btr","Bigetron by Vitality"]};
 const team=(name,logo)=>{const legacy=known.get(norm(name)),override=explicit[norm(name)];const t=override?{...legacy,slug:override[0],name:override[1],currentRoute:override[0]==="los"||override[0]==="loud-snickers"?"/equipe/"+override[0]:undefined}:legacy;const id=t?.slug||slug(name);if(!out.has(id))out.set(id,{id,name:t?.name||name,logo:t?.logo&&t.logo!=="escudo.webp"?t.logo:logo||t?.logo||"escudo.webp",href:t?.currentRoute||"/equipe-historica.html?time="+encodeURIComponent(t?.name||name),players:{},games:[],aggregates:[]});const o=out.get(id);if(logo&&o.logo==="escudo.webp")o.logo=logo;return o};
 const person=(t,n,meta={})=>{let ids=pa.get(norm(n));let id=meta.href?.startsWith("/jogador/")?meta.href.split("/").pop():ids?.size===1?[...ids][0]:null;if(!id&&ids?.size>1){const matched=[...ids].filter(i=>norm(byPlayer.get(i)?.team)===norm(t.name));if(matched.length===1)id=matched[0]}const k=id||norm(n);if(!t.players[k])t.players[k]={name:byPlayer.get(id)?.name||n,href:id?"/jogador/"+id:null,photo:meta.photo||null};else if(meta.photo&&!t.players[k].photo)t.players[k].photo=meta.photo;return k};
 const num=v=>v===null||v===undefined||v===""||!Number.isFinite(Number(v))?null:Number(v);
 const mapName=m=>({"Purgatory":"Purgatório","Nexterra":"Nova Terra","NexTerra":"Nova Terra"})[m]||m||null;
 const line=(t,p,k,dm,a,meta)=>[person(t,p,meta),num(k),num(dm),num(a)];
 for(const [phase,days] of Object.entries({classificatoria:d.s1.classificatoria,final:d.s1.final}))days.forEach((day,di)=>day.forEach(([mi,tr,pr],qi)=>{for(const [ti,k,pos,w] of tr){const t=team(d.s1.teams[ti]);const ps=pr.filter(p=>p[1]===ti).map(([pi,_,pk,dm,a])=>line(t,d.s1.players[pi],pk,dm,a));const date=d.dates.rounds.find(r=>r.stage===phase&&r.day===di+1)?.date||null;t.games.push(["s1",phase,date,di+1,qi+1,mapName(d.s1.maps[mi]),k,k+d.stages.pointSystem[pos],pos,w,ps])}}));
 for(const [event,data] of [["s2",d.s2],["world",d.world]])for(const [phase,p] of Object.entries(data.phases))for(const r of p.rounds){const pl=new Map();for(const [id,rows] of Object.entries(r.players)){const m=data.players[id];if(!m)continue;for(const [q,k,dm,a] of rows){const key=m.teamId+"|"+q;if(!pl.has(key))pl.set(key,[]);pl.get(key).push([m,k,dm,a])}}for(const [id,rows] of Object.entries(r.teams)){const m=data.teams[id],t=team(m.name,m.logo);for(const [q,pts,k,w,pos] of rows){const ps=(pl.get(id+"|"+q)||[]).map(([p,k,dm,a])=>line(t,p.name,k,dm,a,p));t.games.push([event,phase,r.date,r.day,q,mapName(r.drops[q]),num(k),num(pts),num(pos),num(w),ps])}}}
 const ewcRows=new Map();for(const e of d.ewc.entries){if(!e.drop||e.matches!==1)continue;const key=[e.stage,norm(e.team),e.drop].join("|");if(!ewcRows.has(key))ewcRows.set(key,[]);ewcRows.get(key).push(e)}
 for(const [phase,rows] of [["groups",Object.values(d.groups.groups).flatMap(g=>g.teams)],["survival",d.survival.teams],["final",d.final.teams]])for(const r of rows){const t=team(r.team);for(const m of r.matches){const ps=(ewcRows.get([phase,norm(r.team),m.number].join("|"))||[]).map(e=>line(t,e.name,e.kills,e.damage,e.assists));t.games.push(["ewc",phase,m.date,m.day,m.number,mapName(m.map),num(m.kills),num(m.points),num(m.placement),m.booyah?1:0,ps])}}
 // Player totals for EWC are sourced from the official stage aggregate. Do not sum again with game rows.
 for(const p of d.ewc.players){const t=team(p.team);for(const [phase,s] of Object.entries(p.stages||{})){if(!s.matches)continue;t.aggregates.push(["ewc",phase,person(t,p.name),num(s.matches),num(s.kills),num(s.damage),num(s.assists)])}}
 for(const [phase,rank] of Object.entries(d.copa.playerRankings)){if(phase==="geral")continue;for(const r of rank.rows){const [_,name,tn,k,q,avg,dm,a]=r;if(!q)continue;const t=team(tn),n=d.copa.playerLinks?.[name]||name;t.aggregates.push(["copa",phase,person(t,n),num(q),num(k),num(dm),num(a)])}}
 const order={s1:0,copa:1,ewc:2,s2:3,world:4};const index=[];
 for(const t of out.values()){t.games.sort((a,b)=>order[a[0]]-order[b[0]]||String(a[2]).localeCompare(String(b[2]))||a[3]-b[3]||a[4]-b[4]);const events=[...new Set([...t.games.map(r=>r[0]),...t.aggregates.map(r=>r[0])])].sort((a,b)=>order[a]-order[b]);index.push({id:t.id,name:t.name,logo:t.logo,href:t.href,events});}
 index.sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
 const files={"team-rx-data/2026/index.json":JSON.stringify({schema:1,year:2026,teams:index})};
 for(const [id,t] of out)files["team-rx-data/2026/"+id+".json"]=JSON.stringify(t);
 return {files,out,index};
}
const data=Object.fromEntries(Object.entries(paths).map(([k,p])=>[k,JSON.parse(fs.readFileSync(new URL(p,root),'utf8'))]));
const {files}=build(data);
for(const [p,content] of Object.entries(files)){const target=new URL(p,root);fs.mkdirSync(path.dirname(target.pathname),{recursive:true});fs.writeFileSync(target,content+'\n');}
console.log('Generated '+Object.keys(files).length+' team data files');


