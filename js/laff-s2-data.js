/* Split 2 supplies the same data contract as Split 1, without modifying the original data. */
(()=>{
'use strict';
const aliases={'CIVIS SPORTS':'CIVIS','TEAM ANTISOCIAL':'ANTISOCIAL TEAM','VASCO E-SPORTS':'VASCO ESPORTS','MAZE GG':'MAZE','KBM! FDS':'KABUM! FDS'};
const original=window.cffResolveTeamLogo;
window.cffResolveTeamLogo=(name,...args)=>original?.(aliases[name]||name,...args)||'escudo.webp';
let pending;
const load=()=>pending||(pending=fetch('/laff-2026-s2/data.json?v=20261206-day3').then(r=>{if(!r.ok)throw Error('LAFF S2 indisponível');return r.json()}).catch(e=>{pending=null;throw e}));
const cache=new Map;
async function read(path){
 const file=String(path).split('?')[0].split('/').pop();
 if(cache.has(file))return cache.get(file);
 const d=await load(),names=new Map(d.teams.map(t=>[t.id,t.name]));
 let result;
 if(file==='times.json')result=d.teams.map(t=>({time:t.name,equipe:t.name,grupo:t.group}));
 else if(file==='jogadores.json')result=d.players.map(p=>({jogador:p.name,time:names.get(p.teamId),uid:p.uid}));
 else if(file==='classificacao.json')result={laffStandings:d.teams.map((t,i)=>({rank:i+1,team:t.name,equipe:t.name,grupo:t.group,pontos:t.points,kills:t.kills,booyah:t.booyahs,quedas:t.matches}))};
 else if(file==='abates.json'){const rows=d.players.map((p,i)=>({rank:i+1,jogador:p.name,equipe:names.get(p.teamId),abates:p.kills,quedas:p.matches,media:p.kills/p.matches,fase:'classificatoria',uid:p.uid}));result={fases:{classificatoria:rows,repescagem:[],final:[]},geral:rows,rows};}
 else if(file==='repescagem.json'||file==='final.json')result={rows:[]};
 else throw Error('Arquivo LAFF não reconhecido: '+file);
 const value=JSON.stringify(result);cache.set(file,value);return value;
}
window.CFF_LAFF_EDITION={split:2,read,load};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=v=>v.split('-').reverse().join('/');
let chosen=1,drop=0;
async function daily(){
 const root=document.getElementById('laff-diarias-content');if(!root)return;
 try{const d=await load();const day=d.days.find(x=>x.day===chosen)||d.days[0],names=new Map(d.teams.map(t=>[t.id,t.name]));const rows=day.rows.map(r=>{const drops=drop?[r.drops[drop-1]]:r.drops;return {name:names.get(r.teamId),drops,k:drops.reduce((a,b)=>a+b[1],0),p:drops.reduce((a,b)=>a+b[0],0),b:drops.filter(x=>x[0]===12).length}}).sort((a,b)=>b.k+b.p-a.k-a.p||b.b-a.b||b.k-a.k);
 root.innerHTML='<section class="laff-panel"><div class="laff-section-head"><h2>Tabelas diárias</h2></div><div class="laff-phase-tabs">'+d.days.map(x=>'<button type="button" class="laff-phase-tab '+(x.day===chosen?'is-active':'')+'" data-day="'+x.day+'">Dia '+x.day+' · '+date(x.date)+'</button>').join('')+'</div><div class="laff-rk-field"><label for="laff-day-drop">Queda:</label><select id="laff-day-drop" class="laff-rk-select">'+[0,1,2,3,4,5,6].map(x=>'<option value="'+x+'" '+(x===drop?'selected':'')+'>'+(x?'Queda '+x:'Todas')+'</option>').join('')+'</select></div><div class="table-container"><table class="laff-table qual-table"><thead><tr>'+['#','Equipe',...(drop?[]:[1,2,3,4,5,6].map(x=>'Q'+x+' P/K')),'B!','K','PTS'].map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map((r,i)=>'<tr><td>'+(i+1)+'</td><td class="laff-table-team"><button class="qual-team" type="button" data-qual-team="'+esc(r.name)+'"><img width="26" height="26" src="'+esc(window.cffResolveTeamLogo(r.name))+'" alt=""><span>'+esc(r.name)+'</span></button></td>'+ (drop?'':r.drops.map(x=>'<td>'+x.join('/')+'</td>').join(''))+'<td>'+r.b+'</td><td>'+r.k+'</td><td>'+(r.k+r.p)+'</td></tr>').join('')+'</tbody></table></div><p class="laff-view-note">P/K = pontos de colocação / abates.</p></section>';
 root.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>{chosen=Number(b.dataset.day);drop=0;daily()});root.querySelector('select').onchange=e=>{drop=Number(e.target.value);daily()};
 }catch(e){root.textContent='Não foi possível carregar os resultados diários.'}
}
window.CFF_LAFF_EDITION.daily=daily;
window.CFF_LAFF_EDITION.player=async(name,team)=>{
 const d=await load(),t=d.teams.find(t=>t.name===team),p=d.players.find(p=>p.name===name&&p.teamId===t?.id);if(!p)return;
 window.navigate('laff-player-profile');
 const root=document.getElementById('laff-player-profile-content');if(!root)return;
 const photo=window.CFF_LAFF_VIEWS?.photo(name,team)||'silhueta.webp';
 root.innerHTML='<section class="laff-profile-hero"><img class="laff-profile-logo" src="'+esc(photo)+'" alt=""><div><div class="laff-kicker">LAFF 2026 Split 2</div><h1>'+esc(name)+'</h1><p>'+esc(team)+'</p></div></section><section class="laff-panel laff-profile-section"><h2>Desempenho na LAFF</h2><div class="grid-cards laff-stats-grid">'+[['Abates',p.kills],['Quedas',p.matches],['Média',(p.kills/p.matches).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})]].map(([label,v])=>'<div class="card laff-stat-card"><h3>'+label+'</h3><div class="value">'+v+'</div></div>').join('')+'</div><p class="laff-view-note">ID: '+esc(p.uid)+' · Função, dano e assistências não informados na fonte.</p><button class="btn-mini" data-qual-team="'+esc(team)+'">Ver equipe</button></section>';
};
})();