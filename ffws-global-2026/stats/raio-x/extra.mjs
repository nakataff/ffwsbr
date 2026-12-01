// S2-specific additions to the Mundial interface.
const nf=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}), df=new Intl.NumberFormat('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const n=x=>nf.format(x),avg=x=>df.format(x),esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sum=xs=>xs.reduce((a,b)=>a+b,0),name=(d,t,id)=>d[t][id]?.name||id;
const badge=(d,t,id)=>{const team=d.teams[t==='teams'?id:d.players[id]?.teamId];return team?.logo?'<span class="rx-shield"><img src="/'+esc(team.logo)+'" alt=""></span>':'';};
const pick=(d,t,id,stage,metric,view='media')=>'<button class="rx-s2-pick" type="button" data-rx-pick="'+esc(id)+'" data-rx-type="'+t+'" data-rx-phase="'+stage+'" data-rx-metric="'+metric+'" data-rx-view="'+view+'">'+badge(d,t,id)+esc(name(d,t,id))+'</button>';
const table=(headers,rows)=>'<div class="rx-s2-table"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
function performances(d,stage,type,col,id=null){
 const drops=[],days=[],daily=new Map();
 for(const round of d.phases[stage].rounds)for(const [key,rows] of Object.entries(round[type])){
  if(id!==null&&id!==key)continue;
  const valid=rows.filter(r=>Number.isFinite(r[col]));if(!valid.length)continue;
  for(const r of valid)drops.push({id:key,phaseName:round.phaseName,value:r[col],day:round.day,round:round.sourceNumber||round.number,drop:r[0],map:round.drops[r[0]],row:r});
  const k=[round.stage,round.day,key].join('/'),item=daily.get(k)||{id:key,phaseName:round.phaseName,value:0,day:round.day,count:0};item.value+=sum(valid.map(r=>r[col]));item.count+=valid.length;daily.set(k,item);
 }
 days.push(...daily.values());
 const sort=(a,b)=>b.value-a.value||a.day-b.day||(a.drop||0)-(b.drop||0)||a.id.localeCompare(b.id);
 return {drops:drops.sort(sort),days:days.sort(sort)};
}
const ties=(rows,limit=1)=>rows.length?rows.filter(r=>r.value>=rows[Math.min(rows.length,limit)-1].value):[];
const context=r=>(r.phaseName?r.phaseName+' · ':'')+'Dia '+r.day+(r.drop?' · R'+r.round+' · Q'+r.drop+' · '+esc(r.map):' · '+r.count+' quedas · '+avg(r.value/r.count)+'/Q');
const card=(title,value,detail)=>'<section class="rx-s2-card"><h3>'+title+'</h3><strong class="rx-s2-number">'+value+'</strong><p>'+detail+'</p></section>';
function peak(title,rows,metric){const best=rows[0];if(!best)return '';return '<section class="rx-s2-card"><h3>'+title+'</h3><strong class="rx-s2-number">'+n(best.value)+'</strong><p>'+esc(metric.unit)+' · '+context(best)+'</p>'+(ties(rows).length>1?'<details><summary>'+ties(rows).length+' marcas empatadas</summary>'+ties(rows).map(r=>'<p>'+context(r)+'</p>').join('')+'</details>':'')+'</section>';}
export function extraCampaign(d,s,metrics){
 const metric=metrics[s.tipo][s.metrica],p=performances(d,s.fase,s.tipo,metric.column,s.id),rows=d.phases[s.fase].rounds.flatMap(r=>(r[s.tipo][s.id]||[]).map(x=>({x,map:r.drops[x[0]],team:s.tipo==='players'?r.teams[d.players[s.id].teamId]?.find(t=>t[0]===x[0]):x})));
 if(!rows.length)return '';
 const maps=new Map();for(const {x,map} of rows){if(!maps.has(map))maps.set(map,[]);maps.get(map).push(x);}
 const keys=Object.values(metrics[s.tipo]),mapRows=[...maps].sort((a,b)=>sum(b[1].map(r=>r[metric.column]))/b[1].length-sum(a[1].map(r=>r[metric.column]))/a[1].length).map(([map,rs])=>[esc(map),rs.length,...keys.map(k=>avg(sum(rs.map(r=>r[k.column]))/rs.length))]);
 let regular='';
 if(s.tipo==='players'){let streak=0,best=0;for(const {x} of rows){streak=x[1]>0?streak+1:0;best=Math.max(best,streak);}const k=sum(rows.map(r=>r.x[1])),tk=sum(rows.map(r=>r.team?.[2]||0));
 regular=card('Regularidade',rows.filter(r=>r.x[1]>=3).length+'/'+rows.length,'Quedas com 3+ abates · '+best+' quedas jogadas seguidas com abate')+card('Participação nos abates',tk?n(100*k/tk)+'%':'—',n(k)+' de '+n(tk)+' abates da equipe nas quedas em que jogou');}
 else regular=card('Taxa de Booyah',n(100*sum(rows.map(r=>r.x[3]))/rows.length)+'%',sum(rows.map(r=>r.x[3]))+' vitórias em '+rows.length+' quedas')+card('Top 3',n(100*rows.filter(r=>r.x[1]-r.x[2]>=8).length/rows.length)+'%',rows.filter(r=>r.x[1]-r.x[2]>=8).length+' quedas no Top 3');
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
 const f=phases.length-1,rank=all.filter(x=>x.vs[1]&&x.vs[f]).sort((a,b)=>(b.vs[f].mean-b.vs[1].mean)-(a.vs[f].mean-a.vs[1].mean));
 el.innerHTML='<p class="rx-kicker">Entre fases · '+esc(m.label)+'</p><h1 id="rx-headline">'+esc(name(d,type,selected.id))+'</h1><div class="rx-chart-tools"><div class="rx-chart-field"><label for="rx-metric">Métrica</label><select id="rx-metric">'+Object.entries(metrics[type]).map(([key,v])=>'<option value="'+key+'" '+(key===s.metrica?'selected':'')+'>'+esc(v.label)+'</option>').join('')+'</select></div></div><div class="rx-s2-grid">'+cards+'</div><section class="rx-s2-extra"><h2>Quem mais evoluiu até a Final</h2><p>Variação da média por queda entre a Fase 2 e a Final · clique para comparar</p>'+table(['Nome',...phases.map(p=>esc(d.phases[p].name)),'Variação'],rank.map(x=>{const delta=x.vs[f].mean-x.vs[1].mean;return [pick(d,type,x.id,'final',s.metrica,'fases'),...x.vs.map(v=>v?avg(v.mean)+' · '+v.count+'Q':'—'),(delta>0?'+':'')+avg(delta)];}))+'</section>';
}
