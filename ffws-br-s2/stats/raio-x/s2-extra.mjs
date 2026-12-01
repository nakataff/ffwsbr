// S2-specific additions to the Mundial interface.
const nf=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}), df=new Intl.NumberFormat('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const n=x=>nf.format(x),avg=x=>df.format(x),esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sum=xs=>xs.reduce((a,b)=>a+b,0),name=(d,t,id)=>d[t][id]?.name||id;
const badge=(d,t,id)=>{const team=d.teams[t==='teams'?id:d.players[id]?.teamId];return team?.logo?'<span class="rx-shield"><img src="/'+esc(team.logo)+'" alt=""></span>':'';};
const pick=(d,t,id,stage,metric,view='media')=>'<button class="rx-s2-pick" type="button" data-rx-pick="'+esc(id)+'" data-rx-type="'+t+'" data-rx-phase="'+stage+'" data-rx-metric="'+metric+'" data-rx-view="'+view+'">'+badge(d,t,id)+esc(name(d,t,id))+'</button>';
const table=(headers,rows)=>'<div class="rx-s2-table"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
function performances(d,stage,type,col,id=null){
 const drops=[],days=[];
 for(const round of d.phases[stage].rounds)for(const [key,rows] of Object.entries(round[type])){
  if(id!==null&&id!==key)continue;
  const valid=rows.filter(r=>Number.isFinite(r[col]));if(!valid.length)continue;
  for(const r of valid)drops.push({id:key,phaseName:round.phaseName,value:r[col],day:round.day,drop:r[0],map:round.drops[r[0]],row:r});
  days.push({id:key,phaseName:round.phaseName,value:sum(valid.map(r=>r[col])),day:round.day,count:valid.length});
 }
 const sort=(a,b)=>b.value-a.value||a.day-b.day||(a.drop||0)-(b.drop||0)||a.id.localeCompare(b.id);
 return {drops:drops.sort(sort),days:days.sort(sort)};
}
const ties=(rows,limit=1)=>rows.length?rows.filter(r=>r.value>=rows[Math.min(rows.length,limit)-1].value):[];
const context=r=>(r.phaseName?r.phaseName+' · ':'')+'Dia '+r.day+(r.drop?' · Q'+r.drop+' · '+esc(r.map):' · '+r.count+' quedas · '+avg(r.value/r.count)+'/Q');
const card=(title,value,detail)=>'<section class="rx-s2-card"><h3>'+title+'</h3><strong class="rx-s2-number">'+value+'</strong><p>'+detail+'</p></section>';
function peak(title,rows,metric){const best=rows[0];if(!best)return '';return '<section class="rx-s2-card"><h3>'+title+'</h3><strong class="rx-s2-number">'+n(best.value)+'</strong><p>'+esc(metric.unit)+' · '+context(best)+'</p>'+(ties(rows).length>1?'<details><summary>'+ties(rows).length+' marcas empatadas</summary>'+ties(rows).map(r=>'<p>'+context(r)+'</p>').join('')+'</details>':'')+'</section>';}
export function extraCampaign(d,s,metrics){
 const metric=metrics[s.tipo][s.metrica],p=performances(d,s.fase,s.tipo,metric.column,s.id),rows=d.phases[s.fase].rounds.flatMap(r=>(r[s.tipo][s.id]||[]).map(x=>({x,map:r.drops[x[0]]})));
 if(!rows.length)return '';
 const maps=new Map();for(const {x,map} of rows){if(!maps.has(map))maps.set(map,[]);maps.get(map).push(x);}
 const keys=Object.values(metrics[s.tipo]),mapRows=[...maps].sort((a,b)=>sum(b[1].map(r=>r[metric.column]))/b[1].length-sum(a[1].map(r=>r[metric.column]))/a[1].length).map(([map,rs])=>[esc(map),rs.length,...keys.map(k=>avg(sum(rs.map(r=>r[k.column]))/rs.length))]);
 let regular='';
 if(s.tipo==='players'){let streak=0,best=0;for(const {x} of rows){streak=x[1]>0?streak+1:0;best=Math.max(best,streak);}const k=sum(rows.map(r=>r.x[1])),tk=sum(rows.map(r=>r.x[4]));
 regular=card('Regularidade',rows.filter(r=>r.x[1]>=3).length+'/'+rows.length,'Quedas com 3+ abates · '+best+' quedas jogadas seguidas com abate')+card('Participação nos abates',tk?n(100*k/tk)+'%':'—',n(k)+' de '+n(tk)+' abates da equipe nas quedas em que jogou');}
 else regular=card('Taxa de Booyah',n(100*sum(rows.map(r=>r.x[3]))/rows.length)+'%',sum(rows.map(r=>r.x[3]))+' vitórias em '+rows.length+' quedas')+card('Top 3',n(100*rows.filter(r=>r.x[4]<=3).length/rows.length)+'%',rows.filter(r=>r.x[4]<=3).length+' quedas no Top 3');
 return '<section class="rx-s2-extra"><h2>Melhores atuações e regularidade</h2><p>'+esc(metric.label)+' · '+esc(d.phases[s.fase].name)+'</p><div class="rx-s2-grid">'+peak('Melhor queda',p.drops,metric)+peak('Melhor dia',p.days,metric)+regular+'</div><h2>Desempenho por mapa</h2><p>Médias por queda · quantidade de partidas em cada mapa</p>'+table(['Mapa','Quedas',...keys.map(k=>esc(k.shortLabel||k.label)+'/Q')],mapRows)+'</section>';
}
export function extraRecords(d,s,metrics){
 const m=metrics[s.tipo][s.metrica],p=performances(d,s.fase,s.tipo,m.column);
 function ranking(rows){let rank=0;return ties(rows,10).map((r,i)=>{if(!i||r.value!==rows[i-1].value)rank=i+1;return [rank+'º',pick(d,s.tipo,r.id,s.fase,s.metrica),n(r.value),context(r)];});}
 return '<section class="rx-s2-extra"><h2>Recordes da fase</h2><p>Inclui todas as quedas e dias disputados, mesmo com substituições. Dias de durações diferentes não são equivalentes.</p><div class="rx-s2-grid rx-s2-two"><section><h3>Maiores marcas em uma queda</h3>'+table(['#','Nome',esc(m.shortLabel||m.label),'Queda'],ranking(p.drops))+'</section><section><h3>Maiores marcas em um dia</h3>'+table(['#','Nome',esc(m.shortLabel||m.label),'Dia e média'],ranking(p.days))+'</section></div></section>';
}
export function renderBetween(el,d,s,metrics){
 const type=s.tipo,m=metrics[type][s.metrica],phases=Object.keys(d.phases).filter(k=>k!=='geral'),ids=Object.keys(d[type]);
 const values=id=>phases.map(stage=>{const rows=d.phases[stage].rounds.flatMap(r=>r[type][id]||[]);return rows.length?{mean:sum(rows.map(r=>r[m.column]))/rows.length,count:rows.length}:null;});
 const all=ids.map(id=>({id,vs:values(id)})),selected=all.find(x=>x.id===s.id)||all.filter(x=>x.vs[0]).sort((a,b)=>b.vs[0].mean-a.vs[0].mean)[0],max=Math.max(...selected.vs.map(v=>v?.mean||0),1);
 const cards=selected.vs.map((v,i)=>'<section class="rx-s2-card"><h3>'+esc(d.phases[phases[i]].name)+'</h3><strong class="rx-s2-number">'+(v?avg(v.mean):'—')+'</strong><p>'+(v?v.count+' quedas · '+esc(m.label)+'/Q':'Não disputou')+'</p><span class="rx-bar"><i style="--fill:'+(v?v.mean/max*100:0)+'%"></i></span></section>').join('');
 const rank=all.filter(x=>x.vs[1]&&x.vs[2]).sort((a,b)=>(b.vs[2].mean-b.vs[1].mean)-(a.vs[2].mean-a.vs[1].mean));
 el.innerHTML='<p class="rx-kicker">Entre fases · '+esc(m.label)+'</p><h1 id="rx-headline">'+esc(name(d,type,selected.id))+'</h1><div class="rx-chart-tools"><div class="rx-chart-field"><label for="rx-metric">Métrica</label><select id="rx-metric">'+Object.entries(metrics[type]).map(([key,v])=>'<option value="'+key+'" '+(key===s.metrica?'selected':'')+'>'+esc(v.label)+'</option>').join('')+'</select></div></div><div class="rx-s2-grid">'+cards+'</div><section class="rx-s2-extra"><h2>Quem mais evoluiu até a Final</h2><p>Variação da média por queda entre a Segunda Fase e a Final · clique para comparar</p>'+table(['Nome',...phases.map(p=>esc(d.phases[p].name)),'Variação'],rank.map(x=>{const delta=x.vs[2].mean-x.vs[1].mean;return [pick(d,type,x.id,'final',s.metrica,'fases'),...x.vs.map(v=>v?avg(v.mean)+' · '+v.count+'Q':'—'),(delta>0?'+':'')+avg(delta)];}))+'</section>';
}
export function renderSlots(el,d,requested){
 const ids=Object.keys(d.bonus),id=ids.includes(requested)?requested:'loud-snickers',tally=Object.fromEntries(ids.map(k=>[k,{points:d.bonus[k],wins:0,kills:0}])),trail=[];
 for(const round of d.phases.segundaFase.rounds)for(let q=1;q<=round.expected;q++){
  for(const k of ids){const row=round.teams[k].find(r=>r[0]===q),t=tally[k];t.points+=row[1];t.kills+=row[2];t.wins+=row[3];}
  const order=[...ids].sort((a,b)=>tally[b].points-tally[a].points||tally[b].wins-tally[a].wins||tally[b].kills-tally[a].kills||a.localeCompare(b));trail.push({day:round.day,q,pos:order.indexOf(id)+1,points:tally[id].points});}
 const x=i=>48+i*650/(trail.length-1),y=p=>20+(p-1)*15,coords=trail.map((t,i)=>x(i)+','+y(t.pos)).join(' ');
 const moves=trail.filter((t,i)=>i&&((t.pos<=2)!==(trail[i-1].pos<=2))).map(t=>'D'+t.day+' Q'+t.q+' · '+(t.pos<=2?'entrou':'saiu')+' do Top 2');
 el.innerHTML='<p class="rx-kicker">Segunda Fase · 36 quedas</p><h1 id="rx-headline">A disputa pelas vagas</h1><p class="rx-subtitle">LOUD e LOS conquistaram as vagas diretas. Fluxo W7M garantiu a terceira vaga com o título.</p><div class="rx-s2-chips">'+ids.map(k=>'<button type="button" data-rx-slot="'+k+'" aria-pressed="'+(k===id)+'">'+badge(d,'teams',k)+esc(d.teams[k].abbreviation)+'</button>').join('')+'</div><section class="rx-s2-card"><h2>'+esc(d.teams[id].name)+' · '+d.bonus[id]+' pontos de bônus</h2><p>Colocação acumulada após cada queda · faixa azul = Top 2</p><svg class="rx-s2-plot" viewBox="0 0 720 210" role="img" aria-label="Evolução da colocação de '+esc(d.teams[id].name)+'"><rect x="42" y="12" width="662" height="31" rx="4" fill="#193c50"/>'+Array.from({length:12},(_,i)=>i+1).map(p=>'<text x="12" y="'+(y(p)+4)+'" fill="#b5c4dc" font-size="11">'+p+'º</text><line x1="42" x2="704" y1="'+y(p)+'" y2="'+y(p)+'" stroke="#30415a" stroke-width=".5"/>').join('')+'<polyline points="'+coords+'" stroke="#00c9f4" stroke-width="3" fill="none"/>'+trail.map((t,i)=>'<circle cx="'+x(i)+'" cy="'+y(t.pos)+'" r="3" fill="#8fe9ff"><title>D'+t.day+' Q'+t.q+' · '+t.pos+'º · '+t.points+' pontos</title></circle>').join('')+'</svg><p>'+(moves.join(' · ')||'Sem mudanças de entrada/saída do Top 2 após a primeira queda.')+'</p><details><summary>Ver posições e pontos por queda</summary>'+table(['Dia','Queda','Posição','Pontos acumulados'],trail.map(t=>[t.day,t.q,t.pos+'º',n(t.points)]))+'</details><p class="rx-subtitle">Reconstrução com pontos de jogo e bônus; empates por Booyahs e abates. A classificação oficial prevalece.</p></section><section class="rx-s2-extra"><h2>Classificação oficial da Segunda Fase</h2>'+table(['#','Equipe','Pontos','Bônus','Booyahs'],d.official.tables.segundaFase.map(r=>[r.position+'º',pick(d,'teams',r.id,'segundaFase','points'),n(r.points),r.bonus,r.booyahs]))+'</section>';
}
export function renderOverview(el,d){
 const games=Object.entries(d.phases).filter(([k])=>k!=='geral').flatMap(([,p])=>p.rounds).reduce((a,r)=>a+r.expected,0),players=Object.keys(d.players).length,records=Object.keys(d.phases).filter(k=>k!=='geral').map(stage=>{const p=performances(d,stage,'players',1);return [stage,p.drops[0],p.days[0]];});
 el.innerHTML='<div class="rx-panorama"><section class="rx-pan-top"><div class="rx-pan-top-copy"><p class="rx-pan-eyebrow">FFWS Brasil 2026 S2 · campeonato encerrado</p><h1>Fluxo W7M é tetracampeão</h1><p>198 pontos e 4 Booyahs na Grande Final. LOUD, LOS e Fluxo W7M garantiram vaga no Mundial.</p><button type="button" class="rx-edition-banner-action" data-rx-view="projecao">Ver a disputa pelas vagas</button></div><div class="rx-s2-card"><img class="rx-s2-champion" src="/Fluxo%202.webp" alt="Fluxo W7M"><strong class="rx-s2-number">198 pts</strong><p>Grande Final · 13 quedas</p></div></section><div class="rx-s2-grid">'+[[games,'Quedas'],[players,'Jogadores'],[Object.keys(d.teams).length,'Equipes'],[games*48,'Registros individuais']].map(([v,l])=>card(l,n(v),'')).join('')+'</div><section class="rx-s2-extra"><h2>Recordes de abates por fase</h2>'+table(['Fase','Melhor queda','Abates','Melhor dia','Abates'],records.map(([stage,q,day])=>[esc(d.phases[stage].name),pick(d,'players',q.id,stage,'kills'),n(q.value),pick(d,'players',day.id,stage,'kills'),n(day.value)]))+'</section><section class="rx-s2-extra"><h2>Classificação da Grande Final</h2>'+table(['#','Equipe','Pontos','Abates','Booyahs'],d.official.tables.final.map(r=>[r.position+'º',pick(d,'teams',r.id,'final','points'),n(r.points),r.kills,r.booyahs]))+'</section></div>';
}
