/* Editorial overview for the completed FFWS Global Finals 2026.
   Source of truth: the Raio-X result archive and official tournament conclusion. */
const ROOT='/ffws-global-2026/';
const nf=new Intl.NumberFormat('pt-BR');
const names={classificatoria:'Fase 1',segundaFase:'Fase 2',lastChance:'Repescagem',final:'Grande Final'};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const validPath=x=>x&&!/[:\\]|\.\./.test(x)?'/'+String(x).replace(/^\//,''):'';
const total=xs=>xs.reduce((s,x)=>s+x,0);
const key=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const short=x=>x>=100000?Math.floor(x/1000)+'k':nf.format(x);
const teamsIn=analysis=>Object.keys(analysis.teams).length;
const label=(a,id)=>a.teams[id]?.abbreviation||a.teams[id]?.name||id;
const mark=(src,alt='',className='rx-pan-emblem')=>src?'<img class="'+className+'" src="'+esc(validPath(src))+'" alt="'+esc(alt)+'" loading="lazy">':'';
const link=(type,id)=>type==='teams'?ROOT+'equipe?time='+encodeURIComponent(id):ROOT+'jogador?id='+encodeURIComponent(id);

function stats(analysis) {
  const players=new Map(), allTeams=new Map();
  const counts={games:0,phaseGames:{},participants:new Set(),kills:0};
  for(const [stage,phase] of Object.entries(analysis.phases)){
    counts.phaseGames[stage]=0;
    for(const round of phase.rounds){
      const n=Object.keys(round.drops).length;
      counts.games+=n;counts.phaseGames[stage]+=n;
      for(const [id,series] of Object.entries(round.teams)){
        counts.participants.add(id);
        const t=allTeams.get(id)||{id,points:0,kills:0,booyahs:0,matches:0};
        for(const [,points,kills,booyah] of series){
          t.points+=(points||0);t.kills+=(kills||0);t.booyahs+=(booyah||0);t.matches++;
          counts.kills+=kills||0;
        }
        allTeams.set(id,t);
      }
      for(const [id,series] of Object.entries(round.players)){
        const p=players.get(id)||{id,kills:0,damage:0,assists:0,matches:0,damageKnown:true};
        for(const row of series){
          p.kills+=Number.isFinite(row[1])?row[1]:0;
          p.assists+=Number.isFinite(row[3])?row[3]:0;
          p.damageKnown&&=Number.isFinite(row[2]);
          if(Number.isFinite(row[2]))p.damage+=row[2];
          p.matches++;
        }
        players.set(id,p);
      }
    }
  }
  return {players:[...players.values()],teams:[...allTeams.values()],counts};
}
function records(analysis,type,col){
  const rows=[];
  for(const [stage,phase] of Object.entries(analysis.phases)){
    for(const round of phase.rounds){
      if(round.expected!==6)continue;
      for(const [id,entries] of Object.entries(round[type])){
        const series=entries.filter(r=>Number.isFinite(r[col]));
        if(series.length!==6||series.some((r,i)=>r[0]!==i+1))continue;
        rows.push({id,stage,day:round.day,round:round.number,score:total(series.map(r=>r[col]))});
      }
    }
  }
  return rows.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id))[0]||null;
}
const monthDay=iso=>{
  const [year,month,day]=String(iso||'').split('-');
  return day&&month?day+'/'+month:'—';
};
function timeline(analysis){
 const extra={classificatoria:'Knockout inicial',segundaFase:'Quatro dias decisivos',lastChance:'Últimas quatro vagas',final:'Champion Rush · 110 pontos'};
 return '<div class="rx-pan-timeline">'+Object.entries(names).map(([id,name],i)=>{
  const rounds=analysis.phases[id]?.rounds||[];
  const dates=rounds.map(r=>r.date).sort();
  const games=total(rounds.map(r=>Object.keys(r.drops).length));
  const teams=new Set(rounds.flatMap(r=>Object.keys(r.teams)));
  const span=dates.length?(dates[0]===dates.at(-1)?monthDay(dates[0]):monthDay(dates[0])+' a '+monthDay(dates.at(-1))):'—';
  return '<article class="rx-pan-phase"><div class="rx-pan-phase-index">0'+(i+1)+'</div><div><span class="rx-pan-eyebrow">'+esc(span)+' · '+games+' quedas</span><h3>'+name+'</h3><p>'+extra[id]+'</p><small>'+teams.size+' equipes participantes</small></div></article>';
 }).join('')+'</div>';
}
function cumulative(round,id){
  const rows=round.teams[id]||[],out=[];
  let count=0;
  for(let i=1;i<=Object.keys(round.drops).length;i++){
    const entry=rows.find(r=>r[0]===i);count+=entry?.[1]||0;
    out.push(count);
  }
  return out;
}
function chartSVG(a,b,threshold=110) {
  const max=Math.ceil(Math.max(threshold,...a,...b,1)/20)*20;
  const x=i=>44+i*67;
  const y=n=>209-(n/max)*156;
  const points=values=>values.map((v,i)=>x(i)+','+y(v)).join(' ');
  const ticks=[0,Math.floor(max/2),max];
  return `<svg class="rx-pan-chart" viewBox="0 0 700 245" role="img" aria-label="Evolução acumulada de pontos por queda: Fluxo em amarelo, P Esports em azul, meta do Champion Rush em 110 pontos">
    ${ticks.map(v=>`<line x1="44" y1="${y(v)}" x2="650" y2="${y(v)}" stroke="#34445d" stroke-dasharray="3 7"/><text x="34" y="${y(v)+4}" text-anchor="end" fill="#98a9c0" font-size="11">${v}</text>`).join('')}
    <line x1="44" y1="${y(threshold)}" x2="650" y2="${y(threshold)}" stroke="#eba65f" stroke-dasharray="6 5" stroke-width="1.5"/>
    <text x="646" y="${y(threshold)-7}" text-anchor="end" fill="#f5c49a" font-size="11" font-weight="700">110 pontos</text>
    <polyline points="${points(b)}" fill="none" stroke="#5b9cfc" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
    <polyline points="${points(a)}" fill="none" stroke="#f2c54b" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
    ${a.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="${i===9?5.5:3.5}" fill="#f2c54b" stroke="#0b1022" stroke-width="1.5"><title>Fluxo · Q${i+1} · ${v} pontos</title></circle>`).join('')}
    ${b.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="3.5" fill="#5b9cfc" stroke="#0b1022" stroke-width="1.5"><title>P Esports · Q${i+1} · ${v} pontos</title></circle>`).join('')}
    ${a.map((v,i)=>`<text x="${x(i)}" y="233" text-anchor="middle" fill="#9faec6" font-size="11">Q${i+1}</text>`).join('')}
  </svg>`;
}
function league(analysis,overall,metric){
 const order=metric==='damage'?'damage':metric==='assists'?'assists':'kills';
 return [...overall.players].filter(p=>order!=='damage'||p.damageKnown).sort((a,b)=>b[order]-a[order]||b.kills-a.kills).slice(0,6).map((p,i)=>{
  const person=analysis.players[p.id],club=analysis.teams[person?.teamId]||{};
  return '<li class="rx-pan-rankrow"><span class="rx-pan-place">'+String(i+1).padStart(2,'0')+'</span>'+mark(club.logo,'')+
    '<span class="rx-pan-player"><a href="'+link('players',p.id)+'">'+esc(person?.name||p.id)+'</a><small>'+esc(club.abbreviation||club.name||'')+'</small></span>'+
    '<strong title="'+nf.format(p[order])+'">'+short(p[order])+'</strong></li>';
 }).join('');
}
function finals(analysis,overview){
 const rows=overview?.tables?.final?.rows||[];
 const namesToId=new Map(Object.entries(analysis.teams).map(([id,v])=>[key(v.name),id]));
 return rows.slice(0,8).map(r=>{
  const id=namesToId.get(key(r.team)),club=analysis.teams[id]||{};
  return '<tr'+(r.position===1?' class="rx-pan-champion-row"':'')+'><td>'+r.position+'º</td><td><span class="rx-pan-table-team">'+mark(club.logo,'')+
    '<a href="'+link('teams',id||'')+'">'+esc(r.team)+'</a>'+(r.position===1?'<small>Campeão</small>':'')+'</span></td><td>'+nf.format(r.points)+'</td><td>'+nf.format(r.kills)+'</td><td>'+nf.format(r.booyahs)+'</td></tr>';
 }).join('');
}
const views={media:'Campanha',evolucao:'Evolução',rodada:'Recordes',projecao:'Projeções',fases:'Entre fases'};
const instances=new WeakMap();
export function renderPanorama(root,analysis,overview,navigate){
 const overall=stats(analysis);
 const champion=overview?.conclusion?.champion||{};
 const mvp=overview?.conclusion?.mvp||{};
 const final=analysis.phases.final.rounds[0];
 const championId=champion.id||'fx',rivalId='p-esports';
 const fx=cumulative(final,championId),p=cumulative(final,rivalId);
 const activated=fx.findIndex(n=>n>=110)+1;
 const winningDrop=champion.winningDrop||10;
 const noteworthy=[
  {title:'Maior pontuação em 6 quedas',type:'teams',col:1,metric:'points'},
  {title:'Mais abates individuais em 6 quedas',type:'players',col:1,metric:'kills'},
  {title:'Maior dano individual em 6 quedas',type:'players',col:2,metric:'damage'}
 ].map(entry=>({...entry,record:records(analysis,entry.type,entry.col)}));
 root.innerHTML=`
 <div class="rx-panorama">
   <section class="rx-pan-top" aria-labelledby="rx-headline">
     <div class="rx-pan-top-copy">
       <p class="rx-pan-eyebrow">ANÁLISE COMPLETA · FFWS GLOBAL FINALS 2026</p>
       <h1 id="rx-headline">O Mundial, em detalhes.</h1>
       <p>Quem dominou os números, como a grande final foi decidida e quais marcas definiram a edição. Explore os resultados oficiais e compare os destaques.</p>
       <div class="rx-pan-champion-line">
         ${mark(champion.logo,'Escudo do Fluxo','rx-pan-champion-logo')}
         <div><span>CAMPEÃO MUNDIAL</span><strong>${esc(champion.name||'FLUXO W7M')}</strong><small>${nf.format(champion.points||145)} pontos · ${champion.booyahs??4} Booyahs na final</small></div>
       </div>
       <div class="rx-pan-actions"><button type="button" data-pan-go="rodada" data-pan-tipo="players" data-pan-fase="classificatoria">Explorar recordes</button><button type="button" data-pan-go="projecao">Rever projeções</button></div>
     </div>
     <div class="rx-pan-mvp-card">
       ${mark(mvp.photo,'Foto de '+(mvp.name||'Bops'),'rx-pan-mvp-photo')}
       <div class="rx-pan-mvp-info"><span>MVP DA GRANDE FINAL</span><h2>${esc(mvp.name||'Bops')}</h2><p>${nf.format(mvp.stats?.kills??23)} abates · ${nf.format(mvp.stats?.damage??14889)} de dano</p><a href="${ROOT}jogador?id=${encodeURIComponent(mvp.id||'fx-bops')}&etapa=final">Ver desempenho completo</a></div>
     </div>
   </section>
   <section class="rx-pan-keyfigures" aria-label="Mundial em números">
     <div><span>Equipes na edição</span><strong>${teamsIn(analysis)}</strong><small>quatro grupos na primeira fase</small></div>
     <div><span>Quedas disputadas</span><strong>${overall.counts.games}</strong><small>todas as etapas</small></div>
     <div><span>Abates registrados</span><strong>${nf.format(overall.counts.kills)}</strong><small>somatório dos placares das equipes</small></div>
     <div><span>Regra da final</span><strong>110 pts</strong><small>ativação do Champion Rush</small></div>
   </section>
   <div class="rx-pan-section-heading"><div><span class="rx-pan-eyebrow">01 · CAMINHO ATÉ A TAÇA</span><h2>Quatro etapas. Um campeão.</h2><p>Da fase de grupos à queda decisiva, cada etapa com regras próprias.</p></div></div>
   ${timeline(analysis)}
   <div class="rx-pan-section-heading"><div><span class="rx-pan-eyebrow">02 · A DECISÃO</span><h2>A corrida pelo título</h2><p>O maior total de pontos não garantiu a taça: a final seguiu o formato Champion Rush.</p></div></div>
   <div class="rx-pan-final-grid">
     <section class="rx-pan-card rx-pan-race">
       <div class="rx-pan-card-header"><h3>Progressão de pontos na final</h3><span>10 quedas · meta em 110</span></div>
       <div class="rx-pan-chart-legend"><span><i class="rx-pan-color-fx"></i>Fluxo W7M · ${fx.at(-1)} pts</span><span><i class="rx-pan-color-p"></i>P Esports · ${p.at(-1)} pts</span></div>
       ${chartSVG(fx,p)}
       <p class="rx-pan-caption">O Fluxo alcançou ${fx[activated-1]} pontos na Q${activated} e confirmou o título com Booyah na Q${winningDrop}. Já a P Esports terminou com mais pontos no total, mas sem o Booyah decisivo após a ativação.</p>
     </section>
     <section class="rx-pan-card rx-pan-result">
       <div class="rx-pan-card-header"><h3>Classificação da Grande Final</h3><span>Ordem oficial do torneio</span></div>
       <div class="rx-pan-table-wrap"><table><thead><tr><th>#</th><th>Equipe</th><th>Pts</th><th>K</th><th>BOOYAH</th></tr></thead><tbody>${finals(analysis,overview)}</tbody></table></div>
       <p class="rx-pan-caption">Campeonato encerrado. O Champion Rush define o campeão, não apenas a soma dos pontos.</p>
     </section>
   </div>
   <div class="rx-pan-section-heading"><div><span class="rx-pan-eyebrow">03 · DESTAQUES DO CAMPEONATO</span><h2>Os nomes que marcaram a edição</h2><p>Ranking acumulado em todas as fases, com dados oficiais das partidas.</p></div></div>
   <div class="rx-pan-leaders-grid">
     <section class="rx-pan-card rx-pan-board">
       <div class="rx-pan-card-header"><h3>Ranking de jogadores</h3><span>Geral</span></div>
       <div class="rx-pan-switches" aria-label="Escolher estatística">
        <button type="button" data-pan-metric="kills" aria-pressed="true">Abates</button>
        <button type="button" data-pan-metric="damage" aria-pressed="false">Dano</button>
        <button type="button" data-pan-metric="assists" aria-pressed="false">Assistências</button>
       </div>
       <ol class="rx-pan-leader-list" data-pan-leaders>${league(analysis,overall,'kills')}</ol>
       <a class="rx-pan-link" href="/ffws-global-2026/mvp/">Ver ranking MVP completo</a>
     </section>
     <section class="rx-pan-card rx-pan-records">
       <div class="rx-pan-card-header"><h3>Marcas de destaque</h3><span>Rodadas de 6 quedas</span></div>
       ${noteworthy.map(entry=>{
        const r=entry.record,p=entry.type==='players'?analysis.players[r?.id]:analysis.teams[r?.id],club=entry.type==='players'?analysis.teams[p?.teamId]:p;
        return r?'<div class="rx-pan-record"><div class="rx-pan-record-value"><span>'+esc(entry.title)+'</span><strong>'+nf.format(r.score)+'</strong></div><div class="rx-pan-record-identity">'+mark(club?.logo,'')+'<div><a href="'+link(entry.type,r.id)+'">'+esc(p?.name||r.id)+'</a><small>'+names[r.stage]+' · Dia '+r.day+' · R'+r.round+'</small></div></div><button type="button" data-pan-go="rodada" data-pan-fase="'+r.stage+'" data-pan-tipo="'+entry.type+'" data-pan-metrica="'+entry.metric+'" data-pan-id="'+r.id+'" data-pan-rodada="'+r.round+'" data-pan-quedas="6">Abrir recorde</button></div>':'';
       }).join('')}
     </section>
   </div>
   <section class="rx-pan-explore" aria-label="Continuar explorando o Mundial">
     <div><span class="rx-pan-eyebrow">CONTINUE A ANÁLISE</span><h2>Vá além dos resultados</h2><p>Explore a evolução das equipes, compare campanhas e reveja as projeções originais.</p></div>
     <div class="rx-pan-explore-actions">
      ${Object.entries(views).map(([v,n])=>'<button type="button" data-pan-go="'+v+'">'+n+'</button>').join('')}
     </div>
   </section>
   <footer class="rx-pan-method">Fontes: resultados por queda cadastrados na Central Free Fire e classificação oficial da Grande Final. As projeções históricas permanecem na aba Projeções; não foram recalculadas após os resultados.</footer>
 </div>`;
 const prev=instances.get(root);
 instances.set(root,{analysis,overall,navigate,metric:prev?.metric||'kills'});
 function updateBoard(){
  const instance=instances.get(root);
  const active=instance.metric;
  root.querySelector('[data-pan-leaders]').innerHTML=league(instance.analysis,instance.overall,active);
  root.querySelectorAll('[data-pan-metric]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.panMetric===active)));
 }
 if(!prev){
  root.addEventListener('click',event=>{
   const current=instances.get(root),metricButton=event.target.closest('[data-pan-metric]');
   if(metricButton){current.metric=metricButton.dataset.panMetric;updateBoard();metricButton.focus({preventScroll:true});return;}
   const go=event.target.closest('[data-pan-go]');
   if(go){
    const opts={};
    for(const name of ['fase','tipo','metrica','id','rodada','quedas']){
      const value=go.dataset['pan'+name[0].toUpperCase()+name.slice(1)];
      if(value!==undefined)opts[name]=['rodada','quedas'].includes(name)?Number(value):value;
    }
    current.navigate(go.dataset.panGo,opts);
   }
  });
 }
 if(instances.get(root).metric!=='kills')updateBoard();
}
