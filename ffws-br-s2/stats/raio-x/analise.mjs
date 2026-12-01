const stages={classificatoria:'Classificatória',segundaFase:'Segunda Fase',final:'Grande Final'};
const metrics={kills:'Abates',damage:'Dano',assists:'Assistências',points:'Pontos'};
const fmt=(n,d=0)=>Number(n).toLocaleString('pt-BR',{maximumFractionDigits:d});
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fold=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const form=document.querySelector('#filters'), ui=form.elements, out=document.querySelector('#analysis');
let db,selected=null;
const table=(head,rows)=>'<div class="s2-wrap"><table><thead><tr>'+head.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const sum=(rows,field)=>rows.reduce((v,r)=>v+r[field],0);
function group(rows,key){
  const result=new Map();
  for(const row of rows){const k=key(row);if(!result.has(k))result.set(k,[]);result.get(k).push(row);}
  return [...result.values()];
}
const teamName=id=>db.teams[id]==='LOUD SNICKERS'?'LOUD':db.teams[id];
const label=(id,team)=>team?teamName(id):db.people[id][0];
const link=(id,team)=>'<button type="button" data-entity="'+id+'">'+esc(label(id,team))+'</button>';
function lines(team){
  const result=[];
  for(const game of db.games){
    const {stage,day,drop,map}=game;
    if(team){
      for(const [id,position,kills,points] of game.teams) result.push({stage,day,drop,map,id,position,kills,points});
      continue;
    }
    const scores=new Map(game.teams.map(t=>[t[0],t]));
    for(const [id,kills,damage,assists] of game.players){
      const tid=db.people[id][1],score=scores.get(tid);
      result.push({stage,day,drop,map,id,tid,kills,damage,assists,position:score[1],teamKills:score[2]});
    }
  }
  return result;
}
function dayLines(rows){
  return group(rows,r=>[r.id,r.stage,r.day].join('/')).map(group=>{
    const {id,stage,day}=group[0],record={id,stage,day,count:group.length};
    for(const metric of Object.keys(metrics))if(metric in group[0])record[metric]=sum(group,metric);
    return record;
  });
}
function context(r){return stages[r.stage]+' · Dia '+r.day+(r.drop?' · Q'+r.drop+' · '+esc(r.map):'');}
function highlights(title,rows,key){
  const best=Math.max(...rows.map(r=>r[key])),ties=rows.filter(r=>r[key]===best);
  const describe=r=>context(r)+(r.count?' · '+r.count+' quedas · média '+fmt(r[key]/r.count,2):' · equipe em '+r.position+'º')+
    '<br><small>'+Object.keys(metrics).filter(k=>k!==key&&k in r).map(k=>fmt(r[k])+' '+metrics[k].toLowerCase()).join(' · ')+'</small>';
  return '<article class="s2-box"><h3>'+title+'</h3><strong class="s2-value">'+fmt(best)+'</strong><small>'+metrics[key]+'</small><p>'+describe(ties[0])+'</p>'+
    (ties.length>1?'<details><summary>Outras '+(ties.length-1)+' atuações empatadas</summary>'+ties.slice(1).map(r=>'<p>'+describe(r)+'</p>').join('')+'</details>':'')+'</article>';
}
function records(rows,key,team,byDay){
  const sorted=[...rows].sort((a,b)=>b[key]-a[key]),cut=sorted[Math.min(9,sorted.length-1)][key];
  let rank=0;
  return table(['Pos.','Nome',metrics[key],byDay?'Dia e média por queda':'Queda e mapa'],sorted.filter(r=>r[key]>=cut).map((r,i)=>{
    if(!i||r[key]!==sorted[i-1][key])rank=i+1;
    return [rank+'º',link(r.id,team),fmt(r[key]),context(r)+(byDay?' · '+r.count+' Q · '+fmt(r[key]/r.count,2):'')];
  }));
}
function standings(id){
  const tally=new Map(Object.entries(db.bonus).map(([team,points])=>[db.teams.indexOf(team),{points,wins:0,kills:0}]));
  if(!tally.has(id))return '';
  const trail=[];
  for(const g of db.games.filter(g=>g.stage==='segundaFase')){
    for(const [t,pos,k,p] of g.teams){const s=tally.get(t);s.points+=p;s.kills+=k;if(pos===1)s.wins++;}
    const order=[...tally].sort(([a,x],[b,y])=>y.points-x.points||y.wins-x.wins||y.kills-x.kills||db.teams[a].localeCompare(db.teams[b],'pt-BR'));
    trail.push({day:g.day,drop:g.drop,pos:order.findIndex(([t])=>t===id)+1,pts:tally.get(id).points});
  }
  const x=i=>22+i*676/(trail.length-1),y=p=>12+(p-1)*12;
  const coords=trail.map((p,i)=>x(i)+','+y(p.pos)).join(' ');
  let top=false;const moves=[];
  for(const r of trail){if((r.pos<=2)!==top){top=r.pos<=2;moves.push('D'+r.day+' Q'+r.drop+' · '+(top?'entrou no':'saiu do')+' Top 2');}}
  return '<h2>Disputa pelo Top 2 da Segunda Fase</h2><p>Bônus inicial de '+db.bonus[db.teams[id]]+' pontos. Posição ao fim de cada uma das 36 quedas.</p>'+
    '<svg viewBox="0 0 722 162" role="img" aria-label="Evolução da colocação. Detalhes na tabela abaixo."><rect x="0" y="4" width="722" height="27" fill="#1c3945"/><polyline points="'+coords+'" stroke="#71dfff" stroke-width="3" fill="none"/>'+
    trail.map((p,i)=>'<circle cx="'+x(i)+'" cy="'+y(p.pos)+'" r="3" fill="#e8fbff"><title>Dia '+p.day+', Q'+p.drop+' · '+p.pos+'º</title></circle>').join('')+'</svg>'+
    '<p>'+ (moves.join(' · ')||'Fora do Top 2 ao fim de todas as quedas.')+'</p><details><summary>Posições e pontos por queda</summary>'+table(['Dia','Queda','Posição','Pontos acumulados'],trail.map(r=>[r.day,r.drop,r.pos+'º',r.pts]))+'</details>';
}
function profile(all,rows,key,team){
  const days=dayLines(rows),stagesPlayed=group(all,r=>r.stage),maps=group(rows,r=>r.map);
  const metricCols=team?['points','kills']:['kills','damage','assists'];
  const averages=rs=>metricCols.map(k=>fmt(sum(rs,k)/rs.length,2));
  let regular='';
  if(!team){
    let streak=0,longest=0;
    for(const r of rows){streak=r.kills?streak+1:0;longest=Math.max(longest,streak);}
    const teamKills=sum(rows,'teamKills');
    regular='<h2>Regularidade e participação</h2><p>'+rows.filter(r=>r.kills>=3).length+' de '+rows.length+' quedas com 3 ou mais abates · Melhor sequência de '+longest+' quedas jogadas com abate · '+(teamKills?fmt(100*sum(rows,'kills')/teamKills,1)+'%':'—')+' dos abates do time nas quedas disputadas.</p>';
  }
  return '<h2>'+esc(label(selected,team))+'</h2><div class="s2-cards">'+highlights('Melhor queda',rows,key)+highlights('Melhor dia',days,key)+'</div>'+regular+
    '<h2>Médias por mapa</h2>'+table(['Mapa','Quedas',...metricCols.map(k=>metrics[k]+'/Q')],maps.sort((a,b)=>sum(b,key)/b.length-sum(a,key)/a.length).map(rs=>[esc(rs[0].map),rs.length,...averages(rs)]))+
    '<h2>Comparação entre fases</h2>'+table(['Fase','Quedas',...metricCols.map(k=>metrics[k]+'/Q')],stagesPlayed.map(rs=>[stages[rs[0].stage],rs.length,...averages(rs)]))+
    (team&&(!ui.stage.value||ui.stage.value==='segundaFase')?standings(selected):'');
}
function draw(){
  const team=ui.type.value==='team',key=ui.metric.value,all=team?db.teamLines:db.playerLines;
  const rows=all.filter(r=>!ui.stage.value||ui.stage.value===r.stage);
  const query=fold(ui.search.value.trim()), ids=[...new Set(rows.map(r=>r.id))].filter(id=>fold(label(id,team)).includes(query)).sort((a,b)=>label(a,team).localeCompare(label(b,team),'pt-BR'));
  let html='';
  if(query || selected!==null)html='<button type="button" data-reset>Ver recordes da fase</button>';
  if(selected!==null){
    const here=rows.filter(r=>r.id===selected);
    html+=here.length?profile(all.filter(r=>r.id===selected),here,key,team):'<p>Sem quedas nesta fase para '+esc(label(selected,team))+'.</p>';
  }else if(query){
    html+='<h2>Resultados da busca</h2><div class="result-list">'+(ids.map(id=>link(id,team)).join('')||'Nenhum resultado nesta fase.')+'</div>';
  }else{
    html+='<h2>Maiores atuações em uma queda</h2>'+records(rows,key,team,false)+'<h2>Melhores dias</h2>'+records(dayLines(rows),key,team,true);
    const byPlayer=group(all,r=>r.id),phaseKeys=Object.keys(stages);
    const evolution=byPlayer.map(rs=>{
      const phases=phaseKeys.map(s=>rs.filter(r=>r.stage===s));
      const means=phases.map(g=>g.length?sum(g,key)/g.length:null);
      return {id:rs[0].id,phases,means,gain:means[1]!==null&&means[2]!==null?means[2]-means[1]:null};
    }).filter(r=>r.gain!==null).sort((a,b)=>b.gain-a.gain);
    if(!ui.stage.value)html+='<h2>Evolução até a Final</h2><p>Variação de '+metrics[key].toLowerCase()+' por queda da Segunda Fase para a Final.</p>'+table(['Nome',...phaseKeys.map(s=>stages[s]),'Variação'],evolution.map(r=>[link(r.id,team),...r.means.map((m,i)=>m===null?'—':fmt(m,2)+' · '+r.phases[i].length+' Q'),(r.gain>0?'+':'')+fmt(r.gain,2)]));
  }
  out.innerHTML=html;
}
function metricOptions(value){
  const keys=ui.type.value==='team'?['points','kills']:['kills','damage','assists'];
  ui.metric.replaceChildren(...keys.map(k=>new Option(metrics[k],k)));
  if(keys.includes(value))ui.metric.value=value;
}
function urlState(){
  const u=new URL(location.href);u.search='';
  if(ui.type.value==='team')u.searchParams.set('tipo','equipe');
  if(ui.stage.value)u.searchParams.set('fase',ui.stage.value);
  u.searchParams.set('metrica',ui.metric.value);
  if(selected!==null)u.searchParams.set('nome',label(selected,ui.type.value==='team'));
  else if(ui.search.value)u.searchParams.set('busca',ui.search.value);
  return u;
}
function restore(){
  const q=new URLSearchParams(location.search);ui.type.value=q.get('tipo')==='equipe'?'team':'player';ui.stage.value=Object.hasOwn(stages,q.get('fase'))?q.get('fase'):'';
  metricOptions(q.get('metrica'));const team=ui.type.value==='team',items=team?db.teams:db.people;
  const id=items.findIndex((_,i)=>label(i,team)===q.get('nome'));selected=id<0?null:id;
  ui.search.value=id<0?(q.get('busca')||''):label(id,team);draw();
}
try{
  const response=await fetch(new URL('./dados.json',import.meta.url));if(!response.ok)throw Error();
  db=await response.json();db.playerLines=lines(false);db.teamLines=lines(true);
  document.querySelector('#coverage').textContent=db.games.length+' quedas · '+db.teams.length+' equipes';
  form.hidden=false;restore();
  form.onsubmit=e=>e.preventDefault();
  form.onchange=e=>{if(e.target===ui.search)return;if(e.target===ui.type){selected=null;ui.search.value='';metricOptions();}history.replaceState(history.state,'',urlState());draw();};
  ui.search.oninput=()=>{selected=null;history.replaceState(history.state,'',urlState());draw();};
  out.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.hasAttribute('data-entity')){selected=Number(b.dataset.entity);ui.search.value=label(selected,ui.type.value==='team');}else if(b.hasAttribute('data-reset')){selected=null;ui.search.value='';}else return;history.pushState({cffPrevious:true},'',urlState());draw();};
  window.addEventListener('popstate',restore);
}catch{out.textContent='Não foi possível carregar o Raio-X. Atualize a página para tentar de novo.';}
