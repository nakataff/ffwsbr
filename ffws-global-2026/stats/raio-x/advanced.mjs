// Advanced analytics. Every sample represents an actual recorded appearance.
const nf=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}),df=new Intl.NumberFormat('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const fmt=x=>x==null||!Number.isFinite(x)?'—':nf.format(x),dec=x=>x==null||!Number.isFinite(x)?'—':df.format(x),e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const total=xs=>xs.reduce((a,b)=>a+b,0),div=(a,b)=>b?a/b:null,percentage=(a,b)=>b?100*a/b:null,mean=xs=>div(total(xs),xs.length),phases=['classificatoria','segundaFase','lastChance','final'];
const label={classificatoria:'Fase 1',segundaFase:'Fase 2',lastChance:'Repescagem',final:'Grande Final'};
const teamOf=(d,t,id)=>t==='teams'?id:d.players[id].teamId;
const entity=(d,t,id)=>d[t][id];
const option=(value,name,selected)=>'<option value="'+e(value)+'" '+(String(value)===String(selected)?'selected':'')+'>'+e(name)+'</option>';
const select=(key,title,choices,value)=>'<label>'+title+'<select data-advanced="'+key+'">'+choices.map(([v,l])=>option(v,l,value)).join('')+'</select></label>';
const table=(heads,rows)=>'<div class="rx-s2-table"><table><thead><tr>'+heads.map(h=>'<th>'+e(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const card=(title,value,detail)=>'<section class="rx-s2-card"><h3>'+e(title)+'</h3><strong class="rx-s2-number">'+e(value)+'</strong><p>'+e(detail)+'</p></section>';
const pick=(d,t,id,stage,metric='kills')=>'<button type="button" class="rx-s2-pick" data-rx-pick="'+e(id)+'" data-rx-type="'+t+'" data-rx-phase="'+stage+'" data-rx-metric="'+metric+'">'+e(entity(d,t,id).name)+'</button>';
export function addGeneral(d){
 const all=[];for(const stage of phases)for(const r of d.phases[stage].rounds){r.stage=stage;r.phaseName=label[stage];r.sourceNumber=r.number;all.push({...r,number:all.length+1});}
 d.phases={geral:{name:'Geral · Todas as fases',rounds:all},...d.phases};return d;
}
export function samples(d,stage,t,id,map=''){
 const out=[],tid=teamOf(d,t,id);
 for(const r of d.phases[stage].rounds)for(const x of r[t][id]||[]){
  const m=r.drops[x[0]];if(map&&m!==map)continue;
  const team=r.teams[tid]?.find(y=>y[0]===x[0]);
  const lineup=Object.entries(r.players).filter(([pid])=>d.players[pid].teamId===tid).flatMap(([,rs])=>rs.filter(y=>y[0]===x[0]));
  out.push({stage:r.stage||stage,day:r.day,round:r.sourceNumber||r.number,date:r.date,q:x[0],map:m,kills:x[t==='players'?1:2],damage:t==='players'?x[2]:null,assists:t==='players'?x[3]:null,points:team?.[1]??0,win:team?.[3]??0,pos:Number.isInteger(team?.[4])?team[4]:null,teamKills:team?.[2]??0,teamDamage:total(lineup.map(y=>y[2])),teamAssists:total(lineup.map(y=>y[3]))});
 }return out;
}
export function bestWindow(rows,key,size){
 if(rows.length<size)return null;
 let best=null;for(let i=0;i<=rows.length-size;i++){const v=total(rows.slice(i,i+size).map(r=>r[key]));if(best===null||v>best.value)best={value:v,first:rows[i],last:rows[i+size-1]};}return best;
}
const context=r=>label[r.stage]+' · D'+r.day+' · R'+r.round+' · Q'+r.q;
const aggregate=(rows,key)=>total(rows.map(r=>r[key]));
const peak=rows=>rows.length?Math.max(...rows.map(r=>r.kills)):null;
const participation=(rs,key)=>percentage(aggregate(rs,key),aggregate(rs,({kills:'teamKills',damage:'teamDamage',assists:'teamAssists'})[key]));
export function advancedCampaign(d,s){
 const t=s.tipo,rs=samples(d,s.fase,t,s.id);if(!rs.length)return '';
 const m=s.metrica,key=m==='booyahs'?'win':m,player=t==='players',metric=({kills:'Abates',damage:'Dano',assists:'Assistências',points:'Pontos',win:'Booyahs'})[key];
 const wins=rs.filter(r=>r.win),rest=rs.filter(r=>!r.win),groups=[0,1,2,3,4,5].map(k=>({k,n:rs.filter(r=>k===5?r.kills>=5:r.kills===k).length}));
 const bins=groups.map(({k,n})=>'<div class="rx-adv-bin"><span>'+k+(k===5?'+':'')+' abates</span><span class="rx-bar"><i style="--fill:'+100*n/rs.length+'%"></i></span><b>'+fmt(100*n/rs.length)+'% · '+n+' Q</b></div>').join('');
 const windows=[3,6,12].map(size=>{const b=bestWindow(rs,key,size);return card(size+' quedas consecutivas',b?fmt(b.value):'—',b?context(b.first)+' → '+context(b.last):'Amostra insuficiente');}).join('');
 const recent=[6,12,18].map(size=>{if(rs.length<2*size)return [size,'—','—','Amostras insuficientes'];const a=mean(rs.slice(0,size).map(r=>r[key])),b=mean(rs.slice(-size).map(r=>r[key]));return [size,dec(a),dec(b),(b-a>0?'+':'')+dec(b-a)];});
 const wonRows=[['Com Booyah',wins],['Sem Booyah',rest]].map(([name,arr])=>[name,arr.length,...(player?['kills','damage','assists']:['points','kills']).map(k=>dec(mean(arr.map(r=>r[k]))))]);
 const cards=player?card('Dano por abate',dec(div(aggregate(rs,'damage'),aggregate(rs,'kills'))),'Dano total dividido pelos abates (não mede qualidade isoladamente)')+card('Titularidade',fmt(percentage(rs.length,samples(d,s.fase,'teams',teamOf(d,t,s.id)).length))+'%',rs.length+' quedas disputadas pelo jogador')+['kills','damage','assists'].map(k=>card('Participação · '+({kills:'abates',damage:'dano',assists:'assistências'})[k],participation(rs,k)===null?'—':fmt(participation(rs,k))+'%','Somente nas quedas em que esteve em campo')).join(''):card('Pontos por abates',fmt(aggregate(rs,'kills')),fmt(percentage(aggregate(rs,'kills'),aggregate(rs,'points')))+'% dos pontos de jogo')+card('Pontos por colocação',fmt(aggregate(rs,'points')-aggregate(rs,'kills')),'Sem bônus inicial; pontos obtidos nas quedas');
 const maps=[...new Set(rs.map(r=>r.map))].map(m=>{const rows=rs.filter(r=>r.map===m);return [e(m),rows.length,dec(mean(rows.map(r=>r.points))),fmt(percentage(aggregate(rows,'win'),rows.length))+'%',fmt(percentage(rows.filter(r=>r.pos!=null&&r.pos<=3).length,rows.length))+'%'];});
 return '<section class="rx-s2-extra rx-advanced"><h2>Raio-X avançado</h2><p>Indicadores calculados sobre as quedas realmente disputadas.</p><div class="rx-s2-grid">'+cards+'</div>'+(player?'<h2>Distribuição de abates</h2><div class="rx-adv-bins">'+bins+'</div>':'<h2>Aproveitamento por mapa</h2>'+table(['Mapa','Quedas','Pontos/Q','Booyah %','Top 3 %'],maps))+'<h2>Melhores sequências · '+e(metric)+'</h2><p>Janelas consecutivas de partidas disputadas, inclusive entre dias e fases no Geral.</p><div class="rx-s2-grid">'+windows+'</div><h2>Primeiras × últimas quedas</h2>'+table(['Recorte','Primeiras/Q','Últimas/Q','Variação'],recent)+'<h2>Desempenho nos Booyahs</h2>'+table(['Resultado','Quedas',...(player?['Abates/Q','Dano/Q','Assist./Q']:['Pontos/Q','Abates/Q'])],wonRows)+'<div id="rx-heat-section">'+renderHeatMap(d,s)+'</div>'+'</section>';
}
export function renderHeatMap(d,s){
 const rs=samples(d,s.fase,s.tipo,s.id),player=s.tipo==='players',choices=player?[['kills','Abates'],['damage','Dano'],['assists','Assistências'],['pos','Colocação']]:[['points','Pontos'],['damage','Dano'],['kills','Abates'],['pos','Colocação']];
 const key=choices.some(([k])=>k===s.heatMetric)?s.heatMetric:choices[0][0],metric=choices.find(([k])=>k===key)[1],value=r=>key==='damage'&&!player?r.teamDamage:r[key];
 const byRound=d.phases[s.fase].rounds;
 const max=Math.max(1,...rs.map(r=>value(r)||0));
 const lookup=new Map(rs.map((r,i)=>[r.stage+'/'+r.round+'/'+r.q,{r,i}]));
 const heat=byRound.map(round=>'<div class="rx-heat-row"><span>'+e((s.fase==='geral'?label[round.stage]+' · ':'')+'D'+round.day+' · R'+(round.sourceNumber||round.number))+'</span><div class="rx-heat-cells">'+Array.from({length:round.expected},(_,i)=>{const hit=lookup.get((round.stage||s.fase)+'/'+(round.sourceNumber||round.number)+'/'+(i+1));if(!hit)return '<span class="rx-heat-empty" title="Não disputou">—</span>';const v=value(hit.r);if(v==null)return '<span class="rx-heat-empty" title="Sem dado registrado">—</span>';const level=key==='pos'?(v===1?4:v<=3?3:v<=6?2:v<=10?1:0):v===0?0:Math.min(4,Math.ceil(v/max*4));return '<button type="button" class="rx-heat-'+level+'" data-heat="'+hit.i+'" title="'+e(context(hit.r)+' · '+hit.r.map+' · '+fmt(v)+' '+metric)+'" aria-label="'+e(context(hit.r)+' · '+fmt(v))+'">'+(key==='pos'?fmt(v)+'º':key==='damage'&&v>=1000?Math.floor(v/1000)+'k':fmt(v))+'</button>';}).join('')+'</div></div>').join('');

 return '<div class="rx-heat-heading"><h2>Mapa de desempenho</h2><label><span class="rx-heat-select-label">Métrica</span><select data-heat-metric aria-label="Métrica do mapa de desempenho">'+choices.map(([k,l])=>option(k,l,key)).join('')+'</select></label></div><p>Clique em uma queda para ver todos os dados. — indica ausência ou dado indisponível, não zero.</p><div class="rx-heat">'+heat+'</div><div class="rx-heat-legend"><span>'+(key==='pos'?'11º–12º':'Zero')+'</span><i class="rx-heat-0"></i><i class="rx-heat-1"></i><i class="rx-heat-2"></i><i class="rx-heat-3"></i><i class="rx-heat-4"></i><span>'+(key==='pos'?'1º lugar':'Melhores marcas')+'</span></div><div id="rx-heat-detail" class="rx-s2-card" aria-live="polite">Selecione uma queda acima.</div>';
}

export function heatDetail(d,s,index){
 const r=samples(d,s.fase,s.tipo,s.id)[index];if(!r)return '';
 return '<strong>'+e(context(r)+' · '+r.map)+'</strong><p>'+fmt(r.kills)+' abates · '+fmt(s.tipo==='players'?r.damage:r.teamDamage)+' dano · '+fmt(s.tipo==='players'?r.assists:r.teamAssists)+' assistências · '+fmt(r.points)+' pontos da equipe · '+(r.pos==null?'Colocação não informada':r.pos+'º lugar da equipe')+(r.win?' · Booyah':'')+'</p>';
}
export function compareData(d,s){
 const t=s.tipo,ids=Object.keys(d[t]).filter(id=>samples(d,s.fase,t,id).length).sort((a,b)=>entity(d,t,a).name.localeCompare(entity(d,t,b).name,'pt-BR'));
 const a=ids.includes(s.id)?s.id:ids[0],b=ids.includes(s.duel)&&s.duel!==a?s.duel:ids.find(x=>x!==a);
 let ar=a?samples(d,s.fase,t,a):[],br=b?samples(d,s.fase,t,b):[];
 const count=Math.min(ar.length,br.length),requested=Math.max(0,Math.trunc(Number(s.equal)||0)),n=requested?Math.min(requested,count):0;
 if(n){ar=s.duelWindow==='first'?ar.slice(0,n):ar.slice(-n);br=s.duelWindow==='first'?br.slice(0,n):br.slice(-n);}
 return {ids,a,b,ar,br,count,n};
}
const scopeControls=(d,s)=>select('fase','Fase',Object.entries(d.phases).map(([k,p])=>[k,p.name]),s.fase)+select('tipo','Categoria',[['players','Jogadores'],['teams','Equipes']],s.tipo);
export function renderCompare(el,d,s){
 const {ids,a,b,ar,br,count,n}=compareData(d,s),t=s.tipo;
 if(!a||!b){el.innerHTML='<h1>Comparador</h1><div class="rx-adv-controls">'+scopeControls(d,s)+'</div><p>Não há dois participantes neste recorte.</p>';return;}
 const choose=ids.map(id=>[id,entity(d,t,id).name]),opts=[['0','Todas as quedas de cada um'],...Array.from({length:count},(_,i)=>[String(i+1),(i+1)+' quedas'])];
 const portrait=id=>{const m=entity(d,t,id),tm=d.teams[teamOf(d,t,id)];return '<div class="rx-duel-person"><img src="/'+e(t==='players'?m.photo:tm.logo)+'" alt=""><strong>'+e(m.name)+'</strong><small>'+e(t==='players'?tm.name+' · '+m.role:tm.abbreviation)+'</small></div>';};
 const keys=t==='players'?['kills','damage','assists']:['points','kills','win'],names={kills:'Abates',damage:'Dano',assists:'Assistências',points:'Pontos',win:'Booyahs'};
 const dailyBest=(rs,k)=>{const sums=new Map();for(const r of rs){const day=r.stage+'/'+r.day;sums.set(day,(sums.get(day)||0)+r[k]);}return Math.max(...sums.values());};
 const rows=[['Quedas',ar.length,br.length],...keys.flatMap(k=>[[names[k]+' totais',aggregate(ar,k),aggregate(br,k)],[names[k]+' por queda',mean(ar.map(r=>r[k])),mean(br.map(r=>r[k]))],['Melhor queda · '+names[k].toLowerCase(),Math.max(...ar.map(r=>r[k])),Math.max(...br.map(r=>r[k]))],['Melhor dia no recorte · '+names[k].toLowerCase(),dailyBest(ar,k),dailyBest(br,k)]])];
 if(t==='players')rows.push(['Participação nos abates (%)',participation(ar,'kills'),participation(br,'kills')],['Dano por abate',div(aggregate(ar,'damage'),aggregate(ar,'kills')),div(aggregate(br,'damage'),aggregate(br,'kills'))]);else rows.push(['Top 3 (%)',percentage(ar.filter(r=>r.pos!=null&&r.pos<=3).length,ar.length),percentage(br.filter(r=>r.pos!=null&&r.pos<=3).length,br.length)]);
 const bars=rows.map(([l,x,y])=>{const max=Math.max(x||0,y||0,1);return '<div class="rx-duel-stat"><strong>'+e(l)+'</strong><div><b>'+fmt(x)+'</b><b>'+fmt(y)+'</b></div><div class="rx-duel-pair"><span><i style="width:'+100*(x||0)/max+'%"></i></span><span><i style="width:'+100*(y||0)/max+'%"></i></span></div></div>';}).join('');
 el.innerHTML='<p class="rx-kicker">'+e(d.phases[s.fase].name)+' · '+(t==='players'?'Jogadores':'Equipes')+'</p><h1 id="rx-headline">Comparador</h1><div class="rx-adv-controls">'+scopeControls(d,s)+select('id','Participante A',choose,a)+select('duel','Participante B',choose,b)+select('equal','Equiparar quedas',opts,n)+select('duelWindow','Recorte equiparado',[['last','Últimas quedas'],['first','Primeiras quedas']],s.duelWindow||'last')+'</div><div class="rx-duel-people">'+portrait(a)+portrait(b)+'</div><p class="rx-subtitle">'+(n?'Comparação das '+n+' '+(s.duelWindow==='first'?'primeiras':'últimas')+' quedas disputadas por cada participante. Não necessariamente nos mesmos jogos.':'Todas as quedas de cada participante. Totais e médias são exibidos separadamente.')+'</p><div class="rx-duel-stats">'+bars+'</div>';
}
const rankOptions={players:[['killsAvg','Média de abates'],['damageAvg','Média de dano'],['assistsAvg','Média de assistências'],['kills','Total de abates'],['damage','Dano total'],['assists','Assistências totais'],['partKills','Participação nos abates (%)'],['partDamage','Participação no dano (%)'],['partAssists','Participação nas assistências (%)'],['damageKill','Dano por abate'],['regular','Quedas com 3+ abates (%)'],['zero','Quedas sem abate (%)'],['winRate','Taxa de Booyah (%)'],['best','Melhor queda · abates'],['window6','Melhor sequência · 6 quedas (abates)'],['start','Titularidade (%)']],teams:[['pointsAvg','Pontos por queda'],['killsAvg','Abates por queda'],['points','Pontos de jogo totais'],['kills','Abates totais'],['win','Booyahs'],['winRate','Taxa de Booyah (%)'],['top3','Top 3 (%)'],['placement','Pontos de colocação'],['best','Melhor queda · abates'],['window6','Melhor sequência · 6 quedas (abates)']]};
export function rankingData(d,s){
 const t=s.tipo,options=rankOptions[t],metric=options.some(([k])=>k===s.rankMetric)?s.rankMetric:options[0][0],min=Math.min(116,Math.max(1,Math.trunc(Number(s.rankMin)||1))),map=s.rankMap||'',role=s.rankRole||'';
 const rows=[];
 for(const [id,meta] of Object.entries(d[t])){if(t==='players'&&role&&meta.role!==role)continue;const rs=samples(d,s.fase,t,id,map);if(rs.length<min)continue;
 const k=aggregate(rs,'kills'),points=aggregate(rs,'points'),dm=t==='players'?aggregate(rs,'damage'):0,as=t==='players'?aggregate(rs,'assists'):0;
 const values={killsAvg:k/rs.length,damageAvg:dm/rs.length,assistsAvg:as/rs.length,pointsAvg:points/rs.length,kills:k,damage:dm,assists:as,points,win:aggregate(rs,'win'),winRate:percentage(aggregate(rs,'win'),rs.length),top3:percentage(rs.filter(r=>r.pos!=null&&r.pos<=3).length,rs.length),placement:points-k,best:peak(rs),window6:bestWindow(rs,'kills',6)?.value??null,regular:percentage(rs.filter(r=>r.kills>=3).length,rs.length),zero:percentage(rs.filter(r=>!r.kills).length,rs.length)};
 if(t==='players')Object.assign(values,{partKills:participation(rs,'kills'),partDamage:participation(rs,'damage'),partAssists:participation(rs,'assists'),damageKill:div(dm,k),start:percentage(rs.length,samples(d,s.fase,'teams',meta.teamId,map).length)});
 const value=values[metric];if(Number.isFinite(value))rows.push({id,name:meta.name,team:d.teams[teamOf(d,t,id)].name,role:meta.role||'',count:rs.length,value});}
 rows.sort((a,b)=>(metric==='zero'?a.value-b.value:b.value-a.value)||a.name.localeCompare(b.name,'pt-BR'));rows.forEach((r,i)=>r.rank=i&&r.value===rows[i-1].value?rows[i-1].rank:i+1);
 return {rows,metric,title:options.find(([k])=>k===metric)[1],min,map,role,options};
}
export function renderRanking(el,d,s){
 const r=rankingData(d,s),t=s.tipo,maps=[...new Set(d.phases[s.fase].rounds.flatMap(x=>Object.values(x.drops)))],roles=[...new Set(Object.values(d.players).map(x=>x.role))];
 const filters=scopeControls(d,s)+select('rankMetric','Estatística',r.options,r.metric)+select('rankMap','Mapa',[['','Todos os mapas'],...maps.map(x=>[x,x])],r.map)+(t==='players'?select('rankRole','Função',[['','Todas as funções'],...roles.map(x=>[x,x])],r.role):'')+'<label>Mínimo de quedas<input type="number" min="1" max="116" data-advanced="rankMin" value="'+r.min+'"></label>';
 el.innerHTML='<p class="rx-kicker">'+e(d.phases[s.fase].name)+'</p><h1 id="rx-headline">Ranking personalizado</h1><div class="rx-adv-controls">'+filters+'</div><p class="rx-subtitle">'+r.rows.length+' participantes · '+e(r.title)+' · mínimo de '+r.min+' quedas'+(r.metric==='zero'?' · menor percentual primeiro':'')+'</p><div class="rx-adv-actions"><button type="button" data-rank-export="csv">Exportar CSV (Excel)</button><button type="button" data-rank-export="png">Gerar arte PNG · Top 10</button></div>'+(r.rows.length?table(['Pos.','Nome',...(t==='players'?['Equipe','Função']:[]),'Quedas',r.title],r.rows.map(x=>[x.rank+'º',pick(d,t,x.id,s.fase,t==='players'?'kills':'points'),...(t==='players'?[e(x.team),e(x.role)]:[]),x.count,fmt(x.value)])):'<p class="rx-empty">Nenhum resultado para esses filtros.</p>');
}
const download=(url,name)=>{const a=document.createElement('a');a.href=url;a.download=name;a.click();};
export function exportRanking(d,s,format){
 const r=rankingData(d,s);if(!r.rows.length)return;
 if(format==='csv'){const cell=x=>'"'+String(x??'').replace(/"/g,'""')+'"',lines=[['Posição','Nome','Equipe','Função','Quedas',r.title],...r.rows.map(x=>[x.rank,x.name,x.team,x.role,x.count,String(x.value).replace('.',',')])].map(a=>a.map(cell).join(';')).join('\r\n');const url=URL.createObjectURL(new Blob(['\ufeff'+lines],{type:'text/csv;charset=utf-8'}));download(url,'central-free-fire-mundial-ranking.csv');setTimeout(()=>URL.revokeObjectURL(url),1000);return;}
 const c=document.createElement('canvas');c.width=1080;c.height=1350;const ctx=c.getContext('2d');ctx.fillStyle='#0b1425';ctx.fillRect(0,0,1080,1350);ctx.fillStyle='#e5bb72';ctx.font='bold 25px sans-serif';ctx.fillText('CENTRAL FREE FIRE  /  FFWS GLOBAL FINALS 2026',64,88);ctx.fillStyle='#fff';ctx.font='bold 54px sans-serif';ctx.fillText('TOP 10 · '+r.title,64,165,952);ctx.fillStyle='#a9bcd6';ctx.font='26px sans-serif';ctx.fillText(d.phases[s.fase].name+' · mínimo '+r.min+' Q',64,215,952);ctx.fillText([r.map,r.role].filter(Boolean).join(' · '),64,250,952);
 r.rows.slice(0,10).forEach((x,i)=>{const y=302+i*94;ctx.fillStyle=i===0?'#1d3a4d':'#142137';ctx.fillRect(60,y,960,82);ctx.fillStyle='#8ddfff';ctx.font='bold 28px sans-serif';ctx.fillText(x.rank+'º',80,y+50);ctx.fillStyle='#fff';ctx.font='bold 32px sans-serif';ctx.fillText(x.name,155,y+33,620);ctx.fillStyle='#a9bcd6';ctx.font='23px sans-serif';ctx.fillText(x.team+' · '+x.count+' Q',155,y+64,620);ctx.textAlign='right';ctx.fillStyle='#8ddfff';ctx.font='bold 34px sans-serif';ctx.fillText(fmt(x.value),994,y+50);ctx.textAlign='left';});ctx.fillStyle='#a9bcd6';ctx.font='22px sans-serif';ctx.fillText('centralfreefire.com.br  ·  Dados das quedas registradas',64,1300,952);download(c.toDataURL('image/png'),'central-free-fire-mundial-ranking.png');
}
export function recordHistory(d,s){
 const t=s.tipo,key=s.metrica==='booyahs'?'win':s.metrica,ids=Object.keys(d[t]),byGame=new Map(),byDay=new Map();
 for(const id of ids)for(const r of samples(d,s.fase,t,id)){const g=r.stage+'/'+r.round+'/'+r.q,day=r.stage+'/'+r.day;
  if(!byGame.has(g))byGame.set(g,[]);byGame.get(g).push({id,r,value:r[key]});
  if(!byDay.has(day))byDay.set(day,new Map());const m=byDay.get(day),v=m.get(id)||{id,r,value:0,count:0};v.value+=r[key];v.count++;m.set(id,v);}
 const sort=(a,b)=>a.r.date.localeCompare(b.r.date)||a.r.round-b.r.round||a.r.q-b.r.q;
 function records(groups,day){let best=-Infinity,previous=null;const history=[];const ordered=[...groups.values()].map(v=>day?[...v.values()]:v).sort((a,b)=>sort(a[0],b[0]));
 for(const group of ordered){const max=Math.max(...group.map(x=>x.value));if(max<=best)continue;const winners=group.filter(x=>x.value===max),first=winners[0];if(previous)previous.duration=Math.round((Date.parse(first.r.date)-Date.parse(previous.r.date))/86400000);previous={winners,value:max,r:first.r,duration:null};history.push(previous);best=max;}return history.map(x=>[e(label[x.r.stage]+' · D'+x.r.day+(day?'':' · R'+x.r.round+' Q'+x.r.q)),x.winners.map(w=>pick(d,t,w.id,x.r.stage,s.metrica)+(day?' ('+w.count+' Q)':'')).join(' / '),fmt(x.value),x.duration===null?'Recorde vigente no recorte':x.duration===0?'Mesmo dia':x.duration+' dias']);}
 return '<section class="rx-s2-extra"><h2>Histórico de recordes</h2><p>Apenas novas marcas superiores à anterior; empates no mesmo evento aparecem juntos. A duração usa as datas do calendário; a ordem das quedas segue as rodadas cadastradas.</p><div class="rx-s2-grid rx-s2-two"><section><h3>Recorde por queda</h3>'+table(['Quando','Recordista','Marca','Durou'],records(byGame,false))+'</section><section><h3>Recorde por dia</h3>'+table(['Quando','Recordista','Marca','Durou'],records(byDay,true))+'</section></div></section>';
}
export function recovery(d,s){
 const all=[];for(const round of d.phases[s.fase].rounds){const teams=Object.keys(round.teams),tally=Object.fromEntries(teams.map(id=>[id,{p:0,k:0,w:0}]));
 let first=[];for(let q=1;q<=round.expected;q++){for(const id of teams){const r=round.teams[id].find(x=>x[0]===q);if(r){tally[id].p+=r[1];tally[id].k+=r[2];tally[id].w+=r[3];}}
 const order=[...teams].sort((a,b)=>tally[b].p-tally[a].p||tally[b].w-tally[a].w||tally[b].k-tally[a].k||a.localeCompare(b));if(q===1)first=order;if(q===round.expected)for(const id of teams){const a=first.indexOf(id)+1,b=order.indexOf(id)+1;if(a>b)all.push({id,a,b,gain:a-b,round});}}}
 all.sort((a,b)=>b.gain-a.gain);return '<section class="rx-s2-extra"><h2>Maiores recuperações na rodada</h2><p>Posição no placar da rodada após a primeira queda versus última queda. Na Fase 1, cada grupo é avaliado separadamente. Desempate por Booyahs, abates e nome.</p>'+table(['Equipe','Dia','Após Q1','Fim da rodada','Ganho'],all.slice(0,10).map(x=>[pick(d,'teams',x.id,x.round.stage||s.fase,'points'),e((x.round.phaseName||'')+' · D'+x.round.day+' · R'+(x.round.sourceNumber||x.round.number)),x.a+'º',x.b+'º','+'+x.gain]))+'</section>';
}
