/* Split 2 supplies the same data contract as Split 1, without modifying the original data. */
(()=>{
'use strict';
const aliases={'CIVIS SPORTS':'CIVIS','TEAM ANTISOCIAL':'ANTISOCIAL TEAM','VASCO E-SPORTS':'VASCO ESPORTS','MAZE GG':'MAZE','KBM! FDS':'KABUM! FDS'};
// Edition-specific crests supplied by the tournament editor. Never change S1's map.
const editionLogos=Object.freeze({
  "KBM! FDS": "/laff-2026-s2/logos%20laff%20s2/kabum.webp",
  "KABUM! FDS": "/laff-2026-s2/logos%20laff%20s2/kabum.webp",
  "FURY UNITED": "/laff-2026-s2/logos%20laff%20s2/fury%20united.webp",
  "ALT F4": "/laff-2026-s2/logos%20laff%20s2/alt%20f4.webp",
  "BELLIGOL": "/laff-2026-s2/logos%20laff%20s2/belligol.webp",
  "CPT VOX ACADEMY": "/laff-2026-s2/logos%20laff%20s2/cpt%20vox%20academy.webp",
  "DUX INVICTUS": "/laff-2026-s2/logos%20laff%20s2/dux.webp",
  "FUTURY E-SPORTS": "/laff-2026-s2/logos%20laff%20s2/futury.webp",
  "K9 E-SPORTS": "/laff-2026-s2/logos%20laff%20s2/k9.webp",
  "LEOPARDOS RUSH AC": "/laff-2026-s2/logos%20laff%20s2/leopardos.webp",
  "OUTPLAY": "/laff-2026-s2/logos%20laff%20s2/outplay.webp",
  "PHOENIX HAWK": "/laff-2026-s2/logos%20laff%20s2/phoenix%20hawk.webp",
  "REAL SD6": "/laff-2026-s2/logos%20laff%20s2/real%20sd6.webp",
  "RS GAMING": "/laff-2026-s2/logos%20laff%20s2/rs%20gaming.webp",
  "SANA ESPORTES": "/laff-2026-s2/logos%20laff%20s2/sana.webp",
  "TET": "/laff-2026-s2/logos%20laff%20s2/tet%20rosa.webp",
  "TL RISE": "/laff-2026-s2/logos%20laff%20s2/tl%20rise.webp",
  "VISION STCZ": "/laff-2026-s2/logos%20laff%20s2/vision%20stcz.webp"
});
const logoKey=name=>String(name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const localLogos=new Map(Object.entries(editionLogos).map(([name,url])=>[logoKey(name),url]));
const knownAliases=new Map(Object.entries(aliases).map(([name,target])=>[logoKey(name),target]));
const original=window.cffResolveTeamLogo;
window.cffResolveTeamLogo=(name,...args)=>localLogos.get(logoKey(name))||snapshot?.teams?.find(t=>logoKey(t.name)===logoKey(name))?.logo||original?.(knownAliases.get(logoKey(name))||name,...args)||'escudo.webp';
let pending,snapshot;
const load=()=>pending||(pending=fetch('/laff-2026-s2/data.json?v=20261212-local-logos').then(r=>{if(!r.ok)throw Error('LAFF S2 indisponível');return r.json()}).then(d=>(snapshot=d)).catch(e=>{pending=null;throw e}));
const cache=new Map;
async function read(path){
 const file=String(path).split('?')[0].split('/').pop();
 if(cache.has(file))return cache.get(file);
 const d=await load(),names=new Map(d.teams.map(t=>[t.id,t.name]));
 let result;
 if(file==='times.json')result=d.teams.map(t=>({time:t.name,equipe:t.name,grupo:t.group,origem:t.qualification==='qualified'?'qualificatorio':'convidada'}));
 else if(file==='jogadores.json')result=d.players.map(p=>({jogador:p.name,time:names.get(p.teamId),uid:p.uid}));
 else if(file==='classificacao.json')result={laffStandings:d.teams.map((t,i)=>({rank:i+1,team:t.name,equipe:t.name,grupo:t.group,pontos:t.points,kills:t.kills,booyah:t.booyahs,quedas:t.matches,dano:t.damage??null,assistencias:t.assists??null}))};
 else if(file==='abates.json'){const rows=d.players.map((p,i)=>({rank:i+1,jogador:p.name,equipe:names.get(p.teamId),abates:p.kills,quedas:p.matches,media:p.kills/p.matches,dano:p.damage??null,assistencias:p.assists??null,fase:'classificatoria',uid:p.uid}));result={fases:{classificatoria:rows,repescagem:[],final:[]},geral:rows,rows};}
 else if(file==='repescagem.json'||file==='final.json')result={rows:[]};
 else throw Error('Arquivo LAFF não reconhecido: '+file);
 const value=JSON.stringify(result);cache.set(file,value);return value;
}
function mapStats(d,map){
 const teams=new Map(d.teams.map(t=>[t.id,t])),rows=new Map,coverage=[];
 for(const day of d.days||[]){const order=day.maps||d.mapSchedule?.find(x=>x.day===day.day)?.maps;if(!Array.isArray(order))continue;for(let i=0;i<order.length;i++){if(map!=="all"&&order[i]!==map)continue;const validRows=day.rows.filter(r=>Array.isArray(r.drops?.[i])&&r.drops[i].length>=2&&r.drops[i].slice(0,2).every(Number.isFinite)&&teams.has(r.teamId));if(!validRows.length)continue;coverage.push({day:day.day,drop:i+1,map:order[i]});for(const r of validRows){const t=teams.get(r.teamId),[placement,k]=r.drops[i],a=rows.get(t.id)||{team:t.name,equipe:t.name,logo:t.logo,quedas:0,kills:0,pontos:0,booyah:0,dano:null,assistencias:null};a.quedas++;a.kills+=k;a.pontos+=placement+k;a.booyah+=Number(placement===12);rows.set(t.id,a)}}}
 const ranked=[...rows.values()].sort((a,b)=>b.pontos-a.pontos||b.booyah-a.booyah||b.kills-a.kills||a.team.localeCompare(b.team,'pt-BR')).map((r,i)=>({...r,rank:i+1}));return {rows:ranked,coverage};
}
window.CFF_LAFF_EDITION={split:2,read,load,mapStats};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=v=>v.split('-').reverse().join('/');
let chosen=0,drop=0;
function qualifier(teams){
 const d=snapshot;if(!d)return window.renderLaffQualifier(teams,{openTeam:true});
 const aggregate=(d.aggregateDays||[]).find(x=>x.day===chosen),day=d.days.find(x=>x.day===chosen)||aggregate;
 if(!day){chosen=0;drop=0}
 const opts=(values,selected)=>values.map(([v,l])=>'<option value="'+v+'"'+(v===selected?' selected':'')+'>'+esc(l)+'</option>').join('');
 const max=day&&!aggregate?Math.max(0,...day.rows.map(r=>r.drops.length)):0;
 if(drop>max)drop=0;
 const names=new Map(d.teams.map(t=>[t.id,t]));
 const rows=aggregate?aggregate.rows.map(r=>({...r,name:names.get(r.teamId).name,group:names.get(r.teamId).group,logo:window.cffResolveTeamLogo(names.get(r.teamId).name)})).sort((a,b)=>b.points-a.points||b.booyahs-a.booyahs||b.kills-a.kills):day?day.rows.map(r=>{const t=names.get(r.teamId),drops=drop?r.drops.slice(drop-1,drop):r.drops;return {name:t.name,group:t.group,logo:window.cffResolveTeamLogo(t.name),matches:drops.length,points:drops.reduce((a,b)=>a+b[0]+b[1],0),kills:drops.reduce((a,b)=>a+b[1],0),booyahs:drops.filter(x=>x[0]===12).length}}).filter(r=>r.matches).sort((a,b)=>b.points-a.points||b.booyahs-a.booyahs||b.kills-a.kills):teams.map(t=>({...t,damage:names.get(t.id)?.damage??d.teams.find(x=>x.name===t.name)?.damage,assists:names.get(t.id)?.assists??d.teams.find(x=>x.name===t.name)?.assists}));
 const label=day?'Dia '+day.day+(drop?' · Queda '+drop+(day.maps?.[drop-1]?' · '+day.maps[drop-1]:''):' · Todas as quedas'):'';
 return '<div data-laff-period><div class="laff-period-filters"><label for="laff-day-filter">Dia<select id="laff-day-filter">'+opts([[0,'Todos os dias'],...[...d.days,...(d.aggregateDays||[])].map(x=>[x.day,'Dia '+x.day+' · '+date(x.date)])],chosen)+'</select></label><label for="laff-drop-filter">Queda<select id="laff-drop-filter"'+(!day||aggregate?' disabled':'')+'>'+opts([[0,'Todas as quedas'],...Array.from({length:max},(_,i)=>[i+1,'Queda '+(i+1)+(day?.maps?.[i]?' · '+day.maps[i]:'')])],drop)+'</select></label>'+(day?'<button type="button" class="btn-mini" data-laff-period-reset>Limpar filtros</button>':'')+'</div>'+window.renderLaffQualifier(rows,{openTeam:true,periodLabel:label})+(aggregate?'<p class="laff-view-note">Dia 4: resultado agregado calculado pela diferença entre os acumulados publicados. Sem detalhamento por queda.</p>':'')+(drop?'<p class="laff-view-note">A ordem considera a pontuação da queda; não representa necessariamente a colocação de sobrevivência.</p>':'')+'</div>';
}
window.CFF_LAFF_EDITION.qualifier=qualifier;
function redraw(){const current=document.querySelector('[data-laff-period]');if(!current||!snapshot)return;const teams=snapshot.teams.map(t=>({...t,logo:window.cffResolveTeamLogo(t.name)}));current.outerHTML=qualifier(teams)}
document.addEventListener('change',e=>{if(e.target.id==='laff-day-filter'){chosen=Number(e.target.value);drop=0;redraw()}else if(e.target.id==='laff-drop-filter'){drop=Number(e.target.value);redraw()}});
document.addEventListener('click',e=>{if(e.target.closest('[data-laff-period-reset]')){chosen=0;drop=0;redraw()}});
let historyPromise;const loadHistory=()=>historyPromise||(historyPromise=Promise.all(['/laff-2026-s2/player-identities.json','/dados%20laff/abates.json'].map(url=>fetch(url,{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error(url);return r.json()}))).catch(e=>{historyPromise=null;throw e}));
window.CFF_LAFF_EDITION.player=async(name,team)=>{
 const d=await load(),t=d.teams.find(t=>t.name===team),p=d.players.find(p=>p.name===name&&p.teamId===t?.id);if(!p)return;
 window.navigate('laff-player-profile');
 const root=document.getElementById('laff-player-profile-content');if(!root)return;
 const photo=window.CFF_LAFF_VIEWS?.photo(name,team)||'silhueta.webp';
 root.innerHTML='<section class="laff-profile-hero"><img class="laff-profile-logo" src="'+esc(photo)+'" alt=""><div><div class="laff-kicker">LAFF 2026 Split 2</div><h1>'+esc(name)+'</h1><p>'+esc(team)+'</p></div></section><section class="laff-panel laff-profile-section"><h2>Desempenho · LAFF S2</h2><div class="grid-cards laff-stats-grid">'+[['Abates',p.kills],['Quedas',p.matches],['Média',(p.kills/p.matches).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})],['Dano',p.damage?.toLocaleString('pt-BR')??'—'],['Assistências',p.assists?.toLocaleString('pt-BR')??'—'],['Dano/Q',p.damage==null?'—':(p.damage/p.matches).toLocaleString('pt-BR',{maximumFractionDigits:2})],['Assist./Q',p.assists==null?'—':(p.assists/p.matches).toLocaleString('pt-BR',{maximumFractionDigits:2})]].map(([label,v])=>'<div class="card laff-stat-card"><h3>'+label+'</h3><div class="value">'+v+'</div></div>').join('')+'</div><p class="laff-view-note">ID: '+esc(p.uid??'não informado')+' · Dados acumulados da classificatória; sem dano e assistências por queda ou mapa.</p><button class="btn-mini" data-qual-team="'+esc(team)+'">Ver equipe</button></section><div data-laff-career-history></div>';
 const target=root.querySelector('[data-laff-career-history]');try{const [registry,first]=await loadHistory();if(!target?.isConnected)return;const link=registry.links.find(l=>l.s2.uid?String(l.s2.uid)===String(p.uid):logoKey(l.s2.name)===logoKey(p.name)&&logoKey(l.s2.team)===logoKey(team));if(!link)return;const old=first.geral.find(r=>logoKey(r.jogador)===logoKey(link.s1.name)&&logoKey(r.equipe)===logoKey(link.s1.team));if(!old)return;const total=old.abates+p.kills,q=old.quedas+p.matches,avg=(k,n)=>n?(k/n).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';target.innerHTML='<section class="laff-panel laff-profile-section"><h2>Histórico na LAFF · 2026</h2><div class="table-container"><table class="laff-table"><thead><tr><th>Split</th><th>Nick</th><th>Equipe</th><th>Abates</th><th>Quedas</th><th>K/Q</th><th>Dano</th><th>Assist.</th></tr></thead><tbody><tr><td>S1</td><td>'+esc(old.jogador)+'</td><td>'+esc(old.equipe)+'</td><td>'+old.abates+'</td><td>'+old.quedas+'</td><td>'+avg(old.abates,old.quedas)+'</td><td>—</td><td>—</td></tr><tr><td>S2</td><td>'+esc(p.name)+'</td><td>'+esc(team)+'</td><td>'+p.kills+'</td><td>'+p.matches+'</td><td>'+avg(p.kills,p.matches)+'</td><td>'+(p.damage?.toLocaleString('pt-BR')??'—')+'</td><td>'+(p.assists?.toLocaleString('pt-BR')??'—')+'</td></tr><tr><td colspan="3"><strong>Total LAFF 2026</strong></td><td>'+total+'</td><td>'+q+'</td><td>'+avg(total,q)+'</td><td>—</td><td>—</td></tr></tbody></table></div><p class="laff-view-note">Dano e assistências: cobertura apenas do Split 2. Não são calculados totais ou médias dos dois splits para essas métricas.</p></section>'}catch{/* histórico opcional; preservar perfil S2 */}
};
})();