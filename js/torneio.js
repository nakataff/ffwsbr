/* Página própria de cada torneio: um só modelo para todas as edições, no desenho da
   WB 2026 S1. Lê novos-torneios/{id}.json e mostra apenas o que a edição informa.
   As páginas são geradas por scripts/build-paginas-torneios.cjs. */
(() => {
  'use strict';
  const id=document.body.dataset.cffTorneio;if(!id)return;
  const main=document.querySelector('main'),edition=window.CFF_CAMPEONATOS_DADOS?.[id]||{podium:[]};
  const V=document.body.dataset.versao||'';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'');
  const num=v=>v===''||v==null||!Number.isFinite(Number(v))?null:Number(v);
  const sum=list=>list.reduce((n,v)=>n+(v||0),0);
  const plural=(n,one,many)=>n+' '+(n===1?one:many);
  const br=n=>Number(n).toLocaleString('pt-BR',{maximumFractionDigits:2});
  const MAPS={purgatory:'Purgatório',purgatorio:'Purgatório',newterra:'Nova Terra',nexterra:'Nova Terra',novaterra:'Nova Terra'};
  const mapName=v=>MAPS[norm(v)]||String(v||'').trim();
  let data=null,teamHref=name=>'/equipe-historica.html?time='+encodeURIComponent(name);

  /* ---- Abas ---- */
  const prefix=document.body.dataset.prefixo||'';
  const pages=()=>[...main.querySelectorAll('.page')];
  const pageOf=key=>[key,prefix+key].find(name=>name&&document.getElementById(name)?.classList.contains('page'))||'';
  const shortOf=page=>prefix&&page.startsWith(prefix)?page.slice(prefix.length):page;
  const drawn=new Set();
  function show(page){
    pages().forEach(node=>{const open=node.id===page;node.hidden=!open;if(node.classList.contains('active')!==open)node.classList.toggle('active',open);});
    window.CFFCampeonato?.update(shortOf(page).replace(/^team-profile$/,'equipes'));
    draw(page);
  }
  const read=()=>show(pageOf(decodeURIComponent(location.hash.slice(1)))||pageOf(document.body.dataset.inicio)||pages()[0].id);
  // Os módulos da WB 2025 S2 e da EWC 2026 trocam de aba por window.navigate.
  window.navigate=page=>{
    const target=pageOf(page);
    if(!target){location.href=window.cffRootPageUrl?.(page)||'/index.html#'+encodeURIComponent(page);return;}
    const hash='#'+shortOf(target);
    if(location.hash!==hash)history.pushState(null,'',location.pathname+hash);
    show(target);
  };
  window.openPlayerProfile=(name,team)=>{location.href=playerHref(name,team);};
  window.openTeamProfile=name=>{location.href=teamHref(name);};
  const playerHref=(name,team)=>'/jogador.html?'+new URLSearchParams({jogador:name,...(team?{time:team}:{})});

  /* ---- Equipes: o mesmo time aparece com grafias diferentes nos arquivos ---- */
  const stem=v=>norm(v).replace(/^losgrandes$/,'los').replace(/^bdlosgrandes$/,'los').replace(/^minersgg$/,'miners').replace(/(esports?|gaming|snickers|netshoes)$/,'').replace(/^(team|vivo|netshoes)(?=.{2})/,'');
  const names=new Map();
  function learnTeams(){
    const list=[...(data.teams?.items||[]),...(data.withdrawnTeams||[])];
    for(const t of list)for(const n of [t.n,t.o,t.id])if(n&&!names.has(norm(n)))names.set(norm(n),t.n);
    for(const t of list)if(!names.has(stem(t.n)))names.set(stem(t.n),t.n);
    for(const [alias,name] of Object.entries(data.aliases||{}))if(!names.has(norm(alias)))names.set(norm(alias),names.get(norm(name))||names.get(stem(name))||name);
  }
  const official=name=>names.get(norm(name))||names.get(stem(name))||name;
  const teamKey=name=>norm(official(name));
  const date=()=>data?.startDate||data?.date||(data?.year?data.year+'-07-01':'');
  const SAME={fluxo:'FLUXO W7M',keyd:'VIVO KEYD',keydstars:'VIVO KEYD',b4stardos:'B4 ESPORTS',bdlosgrandes:'LOS',santosreal:'SANTOS',santosesports:'SANTOS'};
  const logo=name=>[name,SAME[norm(name)]].filter(Boolean).map(n=>window.cffResolveGlobalTeamLogo?.(n,date())||window.cffFindTeamLogo?.(n)).find(Boolean)||'';
  const src=v=>/^(https?:|\/)/.test(v)?v:'/'+v;
  const crest=(name,size=28)=>`<img src="${esc(src(logo(name)||'escudo.webp'))}" data-team-logo="${esc(name)}" width="${size}" height="${size}" alt="" loading="lazy" decoding="async">`;
  /* Na Série B só há link para perfis conferidos: nicks e nomes repetidos são comuns e levariam à pessoa errada. */
  const strict=()=>data?.confirmedLinksOnly===true;
  const teamLink=name=>strict()&&!data.teams.items.some(t=>t.profile&&norm(t.n)===norm(official(name)))?'':teamHref(name);
  const teamCell=(name,badge='')=>{const href=teamLink(name),tag=href?'a':'span';return `<${tag} class="s1fix-team-btn"${href?` href="${esc(href)}"`:''}>${crest(name)}<span>${esc(name)}</span>${badge}</${tag}>`;};
  const personLink=(name,team)=>{
    if(!strict())return playerHref(data.playerLinks?.[name]||name,team);
    const id=data.teams.items.find(t=>norm(t.n)===norm(team))?.p.find(p=>norm(p.n)===norm(name))?.personId;
    return id?'/jogador.html?id='+encodeURIComponent(id):'';
  };

  /* ---- Peças da página ---- */
  const hero=(title,text='')=>`<section class="s1fix-hero"><h1>${esc(title)}</h1>${text?`<p>${esc(text)}</p>`:''}</section>`;
  const metrics=list=>{const items=list.filter(([,v])=>v!=null&&v!==''&&v!==0).slice(0,4);return items.length?`<div class="s1fix-metrics">${items.map(([label,value])=>`<div class="s1fix-metric"><small>${esc(label)}</small><strong>${esc(value)}</strong></div>`).join('')}</div>`:'';};
  const panel=(title,sub,side,body)=>`<section class="s1fix-panel"><div class="s1fix-panel-head"><div><h2>${esc(title)}</h2>${sub?`<span>${esc(sub)}</span>`:''}</div>${side?`<span>${side}</span>`:''}</div>${body}</section>`;
  const shell=body=>`<div class="s1fix-shell">${body}</div>`;

  /* ---- Tabelas de pontos ---- */
  const roundName=v=>String(v).replace(/^Week\b/i,'Semana').replace(/^Day\b/i,'Dia');
  const roundShort=v=>roundName(v).replace(/^Semana\s*/,'S').replace(/^Dia\s*/,'D').replace(/^Fase\s*/,'F');
  function normalize(table){
    const at=name=>table.cols.indexOf(name),cell=(row,name)=>at(name)<0?null:row[at(name)];
    const matchCols=table.matchCols||(table.cols.includes('kills')?['match','placement','kills','placementPts','killPts','total']:['match','total']);
    const rows=table.rows.map(row=>{
      const name=official(cell(row,'team')||cell(row,'teamOriginal'));
      return {pos:num(cell(row,'pos')),name,head:num(cell(row,'headstart')),total:num(cell(row,'total')??cell(row,'points')),kills:num(cell(row,'kills')),bonus:num(cell(row,'clashBonus')),
        rounds:cell(row,'results')||[],
        matches:(cell(row,'matches')||[]).map(m=>{const v=key=>num(m[matchCols.indexOf(key)]);return {n:v('match'),place:v('placement'),kills:v('kills'),points:v('total')};})};
    });
    const maps=(table.maps||[]).map(([n,map,when,vod])=>({n:Number(n),map:mapName(map),date:String(when||'').slice(0,10),vod:/^https:\/\//.test(vod||'')?vod:''}));
    const days=[...new Set(maps.map(m=>m.date).filter(Boolean))].sort();
    maps.forEach(m=>{m.day=days.indexOf(m.date)+1;m.q=maps.filter(o=>o.date===m.date&&o.n<=m.n).length;});
    const all=rows.flatMap(r=>r.matches),placed=new Map();
    all.forEach(m=>{if(m.place===1)placed.set(m.n,(placed.get(m.n)||0)+1);});
    const played=[...new Set(all.map(m=>m.n))];
    // Fora da final, algumas fontes listam as equipes fora da ordem de pontos.
    if(!table.preservePositions&&table.type&&table!==data.final&&rows.some((r,i)=>i&&r.total>rows[i-1].total))rows.sort((a,b)=>b.total-a.total).forEach((r,i)=>{r.pos=i+1;});
    return {rows,maps,days,played,detailed:all.some(m=>m.kills!=null),
      // Colocações repetidas na fonte não permitem contar booyahs.
      booyahs:played.length>0&&played.every(n=>placed.get(n)===1),
      rounds:(table.rounds||[]).map(roundName),title:table.title,stage:table.slotStage||table.stageId||'',weekDays:Number(table.weekDays||data.weekDays)||0};
  }

  /* ---- Vagas: cor da linha e legenda ---- */
  const TYPES={seedup:'blue',champion:'gold',up:'green',stayup:'green',byeup:'green',stay:'orange',staydown:'orange',down:'red'};
  const STATUS={blue:'s1fix-status-ewc',green:'s1fix-status-final',orange:'s1fix-status-out',red:'s1fix-status-down',gold:'tn-status-champion'};
  let sheetRules=[];
  function parseRule(text,fallback=''){
    const [head,...rest]=String(text).split(';').map(v=>v.trim());
    const colon=head.indexOf(':'),stage=colon<0?fallback:head.slice(0,colon).trim().replace(/^group stage$/,'group'),range=(colon<0?head:head.slice(colon+1)).match(/\d+/g);
    if(!range||!TYPES[rest[0]])return null;
    const label=rest.slice(1).join(' ; ');
    return {stage,from:+range[0],to:+(range[1]||range[0]),label,color:/elimin/i.test(label)?'orange':TYPES[rest[0]]};
  }
  function rulesFor(stage){
    const list=[...(data.slots||[]),...(data.slotRules||[]),...(data.spotRules||[])].map(rule=>parseRule(rule,'group')).filter(Boolean);
    const rules=list.length?list:sheetRules,exact=rules.filter(r=>r.stage===stage);
    return exact.length||/^(phase|point|final|knockout)/i.test(stage)?exact:rules.filter(r=>r.stage==='group');
  }
  // Edições antigas guardam as vagas na planilha do site.
  async function loadSheetRules(){
    if([...(data.slots||[]),...(data.slotRules||[]),...(data.spotRules||[])].length)return false;
    const url=window.CFF_CONFIG?.sheets?.outrosTorneiosSlots||'https://docs.google.com/spreadsheets/d/e/2PACX-1vR6Paknya4E3qRT2mLd0fQMIiBKhuGOPebF0pLK9c0Gk5nRnVWNdY4FxMJV42467JLmwNNumXSc4fCC/pub?gid=1734913915&single=true&output=tsv';
    const response=await fetch(url);if(!response.ok)return false;
    const [head,...lines]=(await response.text()).split(/\r?\n/).filter(line=>line.trim()).map(line=>line.split('\t').map(v=>v.trim()));
    const col=test=>head.findIndex(h=>test.test(norm(h))),event=col(/^(competicao|competition|torneio|tournament|id)$/),group=col(/^slots(de|dos)?grupos?$|^groups/),final=col(/^slots(da)?final$|^final/);
    const row=lines.find(line=>[norm(id),norm(data.name)].includes(norm(line[event])));if(!row)return false;
    const cells=(index,stage)=>index<0?[]:String(row[index]||'').split(/<br\s*\/?>|\s*[,;/]\s*(?=\d+\s*(?:-\s*\d+)?\s*;)/i).map(v=>parseRule(v,stage)).filter(Boolean);
    sheetRules=[...cells(group,'group'),...cells(final,'final')];
    return sheetRules.length>0;
  }

  const views=new Map();
  function tablePage(key,tables,{title,champion=false}){
    const crowned=champion&&!data.qualifier; // O Acesso dá vagas, não um campeão.
    if(!views.has(key))views.set(key,{index:0,filters:{}});
    const view=views.get(key),t=normalize(tables[view.index]),f=view.filters;
    const byMatch=t.detailed||(t.maps.length&&t.rows.some(r=>r.matches.length));
    const picked=t.maps.filter(m=>(!f.dia||m.day===+f.dia)&&(!f.mapa||m.map===f.mapa)&&(!f.queda||m.n===+f.queda));
    const weeks=t.weekDays>1?Math.ceil(t.rounds.length/t.weekDays):0;
    const roundsOpen=t.rounds.map((_,i)=>i).filter(i=>(!f.semana||Math.floor(i/t.weekDays)===+f.semana-1)&&(!f.rodada||i===+f.rodada-1));
    const filtered=byMatch?Boolean(f.dia||f.mapa||f.queda):Boolean(f.semana||f.rodada);
    const wanted=new Set(picked.map(m=>m.n));
    let rows=t.rows.map(r=>{
      const games=r.matches.filter(m=>!byMatch||!t.maps.length||wanted.has(m.n));
      const out={...r,games:games.length||null,wins:games.filter(m=>m.place===1).length,kills:t.detailed?sum(games.map(m=>m.kills)):r.kills,place:games.length===1?games[0].place:null};
      if(filtered)out.total=byMatch?sum(games.map(m=>m.points)):sum(roundsOpen.map(i=>num(r.rounds[i])));
      out.played=byMatch?games.length>0:roundsOpen.some(i=>num(r.rounds[i])!=null);
      return out;
    });
    if(filtered)rows=rows.filter(r=>r.played).sort((a,b)=>b.total-a.total||b.wins-a.wins||(b.kills||0)-(a.kills||0)).map((r,i)=>({...r,pos:i+1}));
    const groups=new Map((data.teams?.items||[]).map(team=>[norm(team.n),String(team.group||team.g||'').replace(/^grupo\s+/i,'')]).filter(([,g])=>g)),showGroup=!champion&&groups.size>0;
    const showHead=!filtered&&rows.some(r=>r.head),showBonus=!filtered&&rows.some(r=>r.bonus),showKills=rows.some(r=>r.kills!=null)&&t.detailed;
    const onlyPoints=byMatch&&!t.detailed||!t.rounds.length&&!t.detailed&&t.rows.some(r=>r.matches.length);
    const columns=onlyPoints?t.played.filter(n=>!filtered||wanted.has(n)).map(n=>({label:'Q'+n,title:[t.maps.find(m=>m.n===n)?.map,'queda '+n].filter(Boolean).join(' · '),get:r=>r.matches.find(m=>m.n===n)?.points})):
      t.detailed?[]:roundsOpen.map(i=>({label:roundShort(t.rounds[i]),title:t.rounds[i],get:r=>num(r.rounds[i])}));
    const rules=filtered?[]:rulesFor(champion?'final':t.stage);
    let legend=rules.map(r=>[r.color,(r.from===r.to?r.from+'º':r.from+'º–'+r.to+'º')+' • '+(r.label||'Vaga')]);
    const inFinal=new Set((data.final?.rows||[]).map(r=>teamKey(r[data.final.cols.indexOf('team')])));
    const derive=!champion&&!filtered&&!rules.length&&inFinal.size>0&&!/^(phase|point)/i.test(t.stage)&&tables[view.index].type!=='pointRush';
    if(derive)legend=[['green','Classificados à final']];
    const winner=crowned&&!filtered?rows[0]:null,rush=data.final?.championRush||data.championRush;
    if(winner&&!rules.some(r=>r.color==='gold'))legend.unshift(['gold',rush&&(rush.threshold||rush.champion)?`${winner.name} venceu pelo Champion Rush${t.played.length?' após '+plural(t.played.length,'queda','quedas'):''}.`:`${winner.name} é o campeão.`]);
    const state=(r)=>{
      if(r===winner)return 's1fix-champion-row';
      const rule=rules.find(x=>r.pos>=x.from&&r.pos<=x.to);
      return rule?STATUS[rule.color]:derive&&inFinal.has(teamKey(r.name))?STATUS.green:'';
    };
    const single=filtered&&t.detailed&&wanted.size===1;
    const head=['#','<th style="text-align:left">Equipe</th>',showGroup&&'GP','PTS',showHead&&'<abbr title="Pontos iniciais">Inicial</abbr>',showBonus&&'<abbr title="Bônus do Contra Squad">CS</abbr>',single&&'Colocação',t.detailed&&t.booyahs&&!single&&'<abbr title="Booyahs">B</abbr>',showKills&&'<abbr title="Abates">K</abbr>',t.detailed&&'<abbr title="Quedas">Q</abbr>',...columns.map(c=>`<abbr title="${esc(c.title)}">${esc(c.label)}</abbr>`)].filter(Boolean).map(h=>h.startsWith('<th')?h:`<th>${h}</th>`).join('');
    const dash=v=>v==null?'—':v;
    const body=rows.map((r,i)=>`<tr class="${state(r)}"><td class="s1fix-rank ${i<3?'top':''}">${r.pos??i+1}º</td><td class="s1fix-team">${teamCell(r.name,r===winner?'<span class="s1fix-badge gold">CAMPEÃ</span>':'')}</td>${showGroup?`<td>${esc(groups.get(norm(r.name))||'—')}</td>`:''}<td class="s1fix-points">${dash(r.total)}</td>${showHead?`<td>${dash(r.head)}</td>`:''}${showBonus?`<td>+${r.bonus||0}</td>`:''}${single?`<td>${r.place?r.place+'º':'—'}</td>`:''}${t.detailed&&t.booyahs&&!single?`<td>${r.wins}</td>`:''}${showKills?`<td>${dash(r.kills)}</td>`:''}${t.detailed?`<td>${dash(r.games)}</td>`:''}${columns.map(c=>`<td class="tn-rodada">${dash(c.get(r))}</td>`).join('')}</tr>`).join('');

    /* Filtros: só os que a edição consegue responder. */
    const select=(name,label,all,options)=>options.length>1?`<div class="s1fix-filter"><label for="${key}-${name}">${label}</label><select id="${key}-${name}" data-tn-filtro="${name}"><option value="">${all}</option>${options.map(([v,text])=>`<option value="${esc(v)}"${String(f[name]||'')===String(v)?' selected':''}>${esc(text)}</option>`).join('')}</select></div>`:'';
    const dayLabel=d=>'Dia '+d+(t.days[d-1]?' · '+t.days[d-1].slice(5).split('-').reverse().join('/'):'');
    const isWeek=/^Semana/.test(t.rounds[0]||''),isDay=/^Dia/.test(t.rounds[0]||''),isParts=t.rounds[0]==='Colocação'; // colocação + abates: partes da soma, não fases
    const filters=byMatch&&t.maps.length?[select('dia','Dia','Todos os dias',t.days.map((_,i)=>[i+1,dayLabel(i+1)])),
        select('mapa','Mapa','Todos os mapas',[...new Set(t.maps.map(m=>m.map).filter(Boolean))].map(m=>[m,m])),
        select('queda','Queda','Todas as quedas',t.maps.filter(m=>(!f.dia||m.day===+f.dia)&&(!f.mapa||m.map===f.mapa)).map(m=>[m.n,[t.days.length>1&&'D'+m.day,'Q'+(t.days.length>1?m.q:m.n),m.map].filter(Boolean).join(' • ')]))]
      :!byMatch&&!isParts&&t.rounds.length>1?[weeks?select('semana','Semana','Todas as semanas',Array.from({length:weeks},(_,i)=>[i+1,'Semana '+(i+1)])):'',
        select('rodada',isWeek?'Semana':isDay?'Dia':'Fase',isWeek?'Todas as semanas':isDay?'Todos os dias':'Todas as fases',t.rounds.map((name,i)=>[i+1,name]).filter((_,i)=>!f.semana||Math.floor(i/t.weekDays)===+f.semana-1))]:[];
    const games=byMatch&&t.maps.length?picked.length:t.played.length,vod=picked.length===1&&filtered?picked[0].vod:'';
    const side=vod?`<a class="tn-link" href="${esc(vod)}" target="_blank" rel="noopener">Assistir à queda ↗</a>`:games?plural(games,'queda','quedas'):t.rounds.length>1&&!isParts?plural(roundsOpen.length,isWeek?'semana':isDay?'dia':'fase',isWeek?'semanas':isDay?'dias':'fases'):'';
    const kills=showKills?sum(rows.map(r=>r.kills)):null;
    const cards=metrics([['Quedas'+(filtered?' exibidas':''),games],['Equipes',rows.length],['Abates',kills],
      ['Champion Rush',champion&&rush?.threshold?rush.threshold+' PTS':null],[isWeek?'Semanas':'Dias da fase',t.rounds.length>1&&(isWeek||isDay)?t.rounds.length:t.days.length>1?t.days.length:null],
      [crowned?'Pontos do campeão':'Pontos do líder',rows[0]?.total==null?null:String(rows[0].total)],['Mapas',new Set(picked.map(m=>m.map).filter(Boolean)).size],['Vagas na final',derive?rows.filter(r=>inFinal.has(teamKey(r.name))).length:null]]);
    const grouped=new Map();if(showGroup&&!view.index)for(const team of data.teams.items){const g=groups.get(norm(team.n));if(g)grouped.set(g,[...(grouped.get(g)||[]),team.n]);}
    const groupCards=grouped.size>1?`<div class="s1fix-groups">${[...grouped].sort().map(([g,list])=>`<div class="s1fix-group"><h3>Grupo ${esc(g)}</h3><div>${list.map(n=>`<span>${esc(n)}</span>`).join('')}</div></div>`).join('')}</div>`:'';
    const tabs=tables.length>1?`<div class="tn-fases" role="group" aria-label="Fase">${tables.map((x,i)=>`<button type="button" data-tn-tabela="${i}" aria-pressed="${i===view.index}">${esc(shortTitle(x.title))}</button>`).join('')}</div>`:'';
    const facts=[rows.length&&plural(t.rows.length,'equipe','equipes'),t.maps.length&&byMatch?plural(t.maps.length,'queda','quedas'):t.played.length?plural(t.played.length,'queda','quedas'):'',!byMatch&&t.rounds.length>1&&(isWeek||isDay)?plural(t.rounds.length,isWeek?'semana':'dia',isWeek?'semanas':'dias'):''].filter(Boolean).join(' • ');
    return shell(hero(title,facts)+tabs+cards+groupCards+`<div class="${columns.length>8?'tn-muitas':''}">`+panel(champion?(crowned?'Resultado da Final':'Resultado do Acesso'):tables.length>1?shortTitle(tables[view.index].title):'Classificação',filtered?'Resultado recalculado conforme os filtros':'Resultado completo da etapa',side,
      (filters.some(Boolean)?`<div class="s1fix-filters">${filters.join('')}</div>`:'')+`<div class="s1fix-table-wrap"><table class="s1fix-table"><thead><tr>${head}</tr></thead><tbody>${body||'<tr><td colspan="9" class="s1fix-empty">Nenhum dado encontrado com estes filtros.</td></tr>'}</tbody></table></div>`+
      (legend.length&&!filtered?`<div class="s1fix-legend">${legend.map(([color,text])=>`<span><i class="s1fix-dot ${color}"></i>${esc(text)}</span>`).join('')}</div>`:''))+'</div>');
  }
  const shortTitle=v=>String(v||'').replace(/\s*[·•-]\s*Classificação geral$/i,'').replace(/^Classificação Anual - Fase de Grupos$/,'Classificação anual').replace(/\s*-\s*Pontuação Semanal$/,'').replace(/\s*\(vagas no Clash Squad\)$/i,'').replace(/^(?:Overall|Regular Season|Group Stage)( Standings)?$/i,'Fase de grupos');

  /* ---- Demais abas ---- */
  const money=(value,currency)=>{const n=typeof value==='number'?value:num(String(value??'').replace(/[^\d.,]/g,'').replace(/,(?=\d{3}\b)/g,''));return n?({USD:'US$ ',BRL:'R$ '}[currency]||'')+br(n):'—';};
  const standings=()=>(data.standings||[]).filter(t=>t.type!=='pointRush'&&t.rows?.length);
  const pointRush=()=>(data.standings||[]).filter(t=>t.type==='pointRush'&&t.rows?.length);
  const optional=file=>fetch(file+'?v='+V).then(r=>r.ok?r.json():null).catch(()=>null);
  let ranking=null;
  const loadRanking=()=>ranking||(ranking=(async()=>{
    const own=data.playerRanking?.rows?.length?data.playerRanking:data.individualRanking?.rows?.length?data.individualRanking:null;
    return own||(/^(wb|lbff)-\d/.test(id)?optional('/novos-torneios/abates/'+id+'.json'):null);
  })());
  function playerRows(table){
    const at=name=>table.cols.indexOf(name);
    return table.rows.map(row=>{const v=name=>at(name)<0?null:row[at(name)];const name=v('player');
      return {name,link:v('link')||data.playerLinks?.[name]||name,team:official(v('team')||''),kills:num(v('kills'))||0,matches:num(v('matches')),damage:num(v('damage')),assists:num(v('assists')),mvps:num(v('mvps'))};});
  }
  async function renderPlayers(node){
    const table=await loadRanking();
    if(!table)throw Error('Ranking indisponível');
    const phases=data.playerRankings?Object.entries(data.playerRankings).filter(([key])=>key!=='geral').map(([,t])=>[t.label,playerRows(t)]):null;
    const base=playerRows(table),teams=[],players=[],rows=[],index=new Map();
    const teamIndex=name=>{const label=name||'Equipe não informada';let i=teams.findIndex(t=>norm(t[0])===norm(label));if(i<0)i=teams.push([label,label,logo(name)])-1;return i;};
    const person=p=>{const key=p.name+'|'+teamKey(p.team);if(!index.has(key))index.set(key,players.push([p.name,teamIndex(p.team),'',0,'',playerHref(p.link,p.team)])-1);return index.get(key);};
    const push=(stage,p)=>rows.push([stage,1,1,person(p),p.kills,p.damage,p.assists,p.matches,p.mvps,null]);
    let stages=['Torneio'];
    if(phases){stages=phases.map(([label])=>label);phases.forEach(([,list],i)=>list.forEach(p=>push(i,p)));}
    else if(table.split){stages=table.stages;base.forEach((p,i)=>table.split[i].forEach((s,stage)=>s&&push(stage,{...p,kills:s[0],matches:s[1]})));}
    else base.forEach(p=>push(0,p));
    const columns=['damage','assists','matches','mvps'].filter(name=>base.some(p=>p[name]!=null));
    const partial=/^top\s*\d+/i.test(table.title||'')||base.length<=5?'A fonte informa apenas os '+base.length+' primeiros colocados.':'';
    await window.CFFMvpRanking.boot(node,id,{config:{path:id,prefix:'ffws-s2',kicker:'',title:document.body.dataset.nome,filters:['stage','team'],date:date()},
      data:{version:2,edition:id,columns,stages,teams,players,periods:[],rows,note:partial}});
  }
  const STAFF={coach:'Coach',head_coach:'Head coach',analyst:'Analista',assistant_coach:'Auxiliar técnico',manager:'Manager'};
  async function renderTeams(node){
    const table=await loadRanking().catch(()=>null),stats=table&&table.rows.length>5?playerRows(table):[],used=new Set();
    const order=new Map();for(const t of [data.final,...standings()].filter(Boolean))for(const r of t.rows){const k=teamKey(r[t.cols.indexOf('team')]);if(!order.has(k))order.set(k,order.size);}
    const place=t=>order.get(teamKey(t.n))??999;
    const loose=v=>norm(v).replace(/0/g,'o').replace(/\d+/g,'');
    const card=t=>{
      const own=stats.filter(p=>teamKey(p.team)===teamKey(t.n));
      return {name:t.n,logo:logo(t.n),logoName:t.n,date:date(),href:teamLink(t.n),still:!teamLink(t.n),sub:(t.group||t.g)?'Grupo '+String(t.group||t.g).replace(/^grupo\s+/i,''):'',
        players:(t.p||[]).map(p=>{
          const row=own.find(r=>!used.has(r)&&norm(r.name)===norm(p.n))||own.find(r=>!used.has(r)&&(norm(r.link)===norm(p.n)||loose(r.name)===loose(p.n)));if(row)used.add(row);
          return {name:p.n,...(strict()&&!p.personId?{still:true,homonym:true}:{}),href:p.personId?(/^staff-/.test(p.personId)?'/carreira.html?id=':'/jogador.html?id=')+encodeURIComponent(p.personId):strict()?'':playerHref(row?.link||p.l||data.playerLinks?.[p.n]||p.n,t.n),country:p.f||'',flag:/^[a-z]{2}$/i.test(p.f||'')?'/flag/'+p.f.toLowerCase()+'.webp':'',role:p.r,kills:row?.kills||0,matches:row?.matches||0};
        }),
        staff:(t.s||[]).map(p=>({name:p.n||'Sem nome',role:STAFF[p.r]||(p.r&&!/^(other|staff)$/.test(p.r)?p.r:'Comissão'),href:p.personId?'/carreira.html?id='+encodeURIComponent(p.personId):''}))};
    };
    const teams=data.teams.items.map((t,i)=>[t,i]).sort((a,b)=>place(a[0])-place(b[0])||a[1]-b[1]).map(([t])=>card(t)),out=(data.withdrawnTeams||[]).map(card);
    await window.CFFElencos.ready();
    node.innerHTML=shell(hero('Equipes',plural(teams.length,'equipe','equipes')+(strict()?'':' • toque na equipe ou no jogador para abrir o perfil'))+window.CFFElencos.grid(teams,{ctx:'torneio'})+(out.length?`<h2 class="tn-subtitulo">Classificadas que não disputaram</h2>`+window.CFFElencos.grid(out,{ctx:'torneio'}):''));
  }
  const day=v=>v.slice(5).split('-').reverse().join('/');
  function renderDates(node){
    const list=[...(data.standings||[]).filter(t=>!/week1$/.test(t.stageId||'')),data.final].filter(t=>t?.maps?.some(m=>/^\d{4}-/.test(m[2]||'')));
    node.innerHTML=shell(hero('Calendário','Dias, mapas e transmissões informados para cada fase')+list.map(table=>{
      const t=normalize(table),label=table===data.final?'Final':shortTitle(table.title);
      return panel(label,'',plural(t.maps.length,'queda','quedas'),t.days.map((d,i)=>{const games=t.maps.filter(m=>m.date===d);return `<div class="tn-dia"><time datetime="${d}">${day(d)}</time><span>${t.days.length>1?`Dia ${i+1} · `:''}${plural(games.length,'queda','quedas')}</span><div class="tn-quedas">${games.map(m=>{const text='Q'+m.q+(m.map?' '+m.map:'');return m.vod?`<a href="${esc(m.vod)}" target="_blank" rel="noopener" title="Assistir à queda">▶ ${esc(text)}</a>`:`<b>${esc(text)}</b>`;}).join('')}</div></div>`;}).join(''));
    }).join(''));
  }
  const awardName=v=>String(v||'').replace(/^Team of the Day - Knockout Stage Day (\d+)$/i,'Equipe do dia · Knockout · Dia $1').replace(/^Team of the Day - Points? Rush Day (\d+)$/i,'Equipe do dia · Point Rush · Dia $1').replace(/^Team of the Day\b/i,'Equipe do dia');
  function awardList(){
    const a=data.awards;if(Array.isArray(a))return a;
    return (a?.rows||[]).map(row=>Array.isArray(row)?Object.fromEntries(a.cols.map((c,i)=>[c,row[i]])):row);
  }
  async function renderPrizes(node){
    const pool=data.prizePool,currency=pool?.currency||String(pool?.localCurrency||'brl').toUpperCase(),parts=[];
    const awards=awardList(),daily=awards.filter(a=>/^(MVP|MVA) Dia \d+$/.test(a.award)),main=awards.filter(a=>!daily.includes(a));
    const at=name=>pool?.cols.indexOf(name)??-1,paid=(pool?.rows||[]).map(r=>({pos:r[0],name:official(r[at('team')]),prize:money(r[at('prize')],currency)})).filter(r=>r.name);
    const total=data.prizeTotal||sum((pool?.rows||[]).map(r=>num(String(r[at('prize')]??'').replace(/,(?=\d{3}\b)/g,''))));
    await window.CFFElencos.ready();
    if(main.length)parts.push(panel('Prêmios individuais','',plural(main.length,'prêmio','prêmios'),`<div class="tn-premios">${main.map(a=>{
      const person=a.player&&!/^[—-]$/.test(a.player)?a.player:'',team=official(a.team||'');
      const photo=person?`<img src="${esc(window.CFFElencos.photo({name:person,country:data.region==='MUNDIAL'?countryOf(person):''},team))}" alt="" loading="lazy" onerror="this.onerror=null;this.src='/silhueta.webp'">`:crest(team,56).replace('<img ','<img class="tn-escudo" ');
      const href=person?personLink(person,team):teamLink(team),tag=href?'a':'div';
      return `<${tag} class="tn-premio"${href?` href="${esc(href)}"`:''}>${photo}<div><small>${esc(awardName(a.award))}</small><strong>${esc(person||team)}</strong>${person&&team?`<span>${crest(team,18)}${esc(team)}</span>`:''}${a.note?`<em>${esc(a.note)}</em>`:''}</div></${tag}>`;}).join('')}</div>`));
    if(paid.some(r=>r.prize!=='—'))parts.push(panel('Premiação por equipe','',esc(currency==='USD'?'Dólares':'Reais'),`<div class="s1fix-table-wrap"><table class="s1fix-table"><thead><tr><th>#</th><th style="text-align:left">Equipe</th><th>Prêmio</th></tr></thead><tbody>${paid.map((r,i)=>`<tr class="${i?'':'s1fix-champion-row'}"><td class="s1fix-rank ${i<3?'top':''}">${esc(r.pos)}º</td><td class="s1fix-team">${teamCell(r.name)}</td><td class="s1fix-points">${esc(r.prize)}</td></tr>`).join('')}</tbody></table></div>`));
    if(daily.length){
      const days=new Map();daily.forEach(a=>{const [,kind,n]=a.award.match(/^(MVP|MVA) Dia (\d+)$/);const row=days.get(n)||{date:a.date};row[kind]=a;days.set(n,row);});
      const who=a=>a?`<a class="tn-link" href="${esc(playerHref(a.player,official(a.team)))}">${esc(a.player)}</a> <small>${esc(official(a.team))}</small>`:'—';
      parts.push(panel('Destaques de cada dia','MVP e MVA informados pela fonte',plural(days.size,'dia','dias'),`<div class="s1fix-table-wrap"><table class="s1fix-table"><thead><tr><th>Dia</th><th>MVP</th><th>MVA</th></tr></thead><tbody>${[...days].map(([n,r])=>`<tr><td class="s1fix-rank">${n}${r.date?` <small>${day(r.date)}</small>`:''}</td><td>${who(r.MVP)}</td><td>${who(r.MVA)}</td></tr>`).join('')}</tbody></table></div>`));
    }
    const mvp=main.find(a=>/^MVP$/i.test(a.award))||main.find(a=>/^MVP/i.test(a.award));
    node.innerHTML=shell(hero('Premiação','Prêmios das equipes e dos jogadores')+metrics([['Premiação total',total?money(total,data.currency||currency):null],['Campeão',edition.podium[0]?.name],['MVP',mvp?.player],['Equipes premiadas',paid.filter(r=>r.prize!=='—').length]])+parts.join(''));
  }
  const countryOf=nick=>[...(data.teams?.items||[]),...(data.withdrawnTeams||[])].flatMap(t=>t.p||[]).find(p=>norm(p.n)===norm(nick))?.f||'';
  const longDate=v=>v?v.split('-').reverse().join('/'):'';
  function renderFormat(node){
    const lines=String(data.format||'').split('\n').map(v=>v.trim()).filter(v=>v&&!/^formato?$/i.test(v)),points=data.final?.placementPoints,table=Array.isArray(points)?points:Object.values(points||{});
    const same=(data.startDate||data.date)===(data.endDate||data.date),when=data.startDate||data.date?longDate(data.startDate||data.date)+(same?'':' a '+longDate(data.endDate)):String(data.year||'');
    const facts=[['Quando',when],['Onde',data.location||(data.region&&!/mundial/i.test(data.region)?'Brasil':'')],['Organização',data.organizer],['Equipes',edition.teams],['Premiação total',data.prizeTotal?money(data.prizeTotal,data.currency||data.prizePool?.currency):''],
      ['Pontos por colocação na final',table.length?table.join(' / '):''],['Pontos por abate na final',table.length&&data.final?.killPoint?data.final.killPoint:'']].filter(([,v])=>v);
    const notes=[...(data.dataNotes||[]),...[].concat(data.sourceNotes||[])];
    node.innerHTML=shell(hero('Formato','Como o torneio foi disputado')+panel('Informações','','',`<dl class="tn-fatos">${facts.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`)+
      (lines.length?panel('Regulamento','','',`<div class="tn-regras">${lines.map(l=>l.length<34&&!/[.;\d]$/.test(l)?`<h3>${esc(l.replace(/:$/,''))}</h3>`:`<p>${esc(l)}</p>`).join('')}</div>${notes.length?`<details class="tn-notas"><summary>Observações sobre os dados</summary>${notes.map(n=>`<p>${esc(n)}</p>`).join('')}</details>`:''}`):''));
  }
  // Contra Squad que vale bônus na classificação, disputado em chaves semanais.
  function renderWeeklyClash(node,c){
    const bonus=c.bonusStandings.rows.map(r=>({pos:r[0],name:official(r[2]),points:r[3]}));
    const side=(name,score,won)=>`<p class="${won?'venceu':''}">${crest(official(name),24)}${esc(official(name))}<b>${score}</b></p>`;
    node.innerHTML=shell(hero('Contra Squad',c.description)+metrics([['Semanas',c.weeks.length],['Equipes',bonus.length],['Bônus por vitória','+'+c.points.win+' pts'],['Maior bônus',bonus[0].name]])+
      panel('Bônus na classificação','Pontos já somados na Classificação Geral','',`<div class="s1fix-table-wrap"><table class="s1fix-table"><thead><tr><th>#</th><th style="text-align:left">Equipe</th><th>Bônus</th></tr></thead><tbody>${bonus.map((r,i)=>`<tr><td class="s1fix-rank ${i<3?'top':''}">${r.pos}º</td><td class="s1fix-team">${teamCell(r.name)}</td><td class="s1fix-points">+${r.points}</td></tr>`).join('')}</tbody></table></div>`)+
      c.weeks.map(w=>panel(w.label.replace(' • ',' · '),'',day(w.date),`<div class="tn-series">${w.matches.map(([stage,a,x,b,y])=>`<article class="tn-serie"><small>${esc(stage)}</small>${side(a,x,x>y)}${side(b,y,y>x)}</article>`).join('')}</div>`)).join(''));
  }
  function renderClash(node){
    if(data.clashSquad.weeks)return renderWeeklyClash(node,data.clashSquad);
    const c=data.clashSquad,stages=[...new Set(c.series.map(s=>s.stage))],mvp=c.awards?.[0];
    const serie=s=>`<article class="tn-serie">${s.teams.map((name,i)=>`<p class="${s.winner===name?'venceu':''}">${crest(name,24)}${esc(name)}<b>${s.score[i]}</b></p>`).join('')}<small>${day(s.date)} · melhor de ${s.bestOf}</small><small>${s.maps.map(m=>esc(mapName(m.map))+' '+m.score.join('–')).join(' · ')}</small></article>`;
    const sw=c.swiss||[];
    node.innerHTML=shell(hero('Contra Squad',c.description)+metrics([['Campeão',c.champion],['Equipes',sw.length],['Premiação',c.prizeTotal?money(c.prizeTotal,'USD'):null],['MVP',mvp?.player]])+
      stages.map(stage=>{const list=c.series.filter(s=>s.stage===stage);return panel(stage,'',plural(list.length,'série','séries'),`<div class="tn-series">${list.map(serie).join('')}</div>`);}).join('')+
      (sw.length?panel('Classificação da fase suíça','','',`<div class="s1fix-table-wrap"><table class="s1fix-table"><thead><tr><th>#</th><th style="text-align:left">Equipe</th><th>Vitórias</th><th>Derrotas</th></tr></thead><tbody>${sw.map((t,i)=>`<tr class="${t.wins>=2?STATUS.green:''}"><td class="s1fix-rank ${i<3?'top':''}">${i+1}º</td><td class="s1fix-team">${teamCell(t.team)}</td><td class="s1fix-points">${t.wins}</td><td>${t.losses}</td></tr>`).join('')}</tbody></table></div><div class="s1fix-legend"><span><i class="s1fix-dot green"></i>Classificados às semifinais</span></div>`):'')+
      (c.prizes?.length?panel('Premiação','','',`<div class="s1fix-table-wrap"><table class="s1fix-table"><thead><tr><th>#</th><th style="text-align:left">Equipe</th><th>Prêmio</th></tr></thead><tbody>${c.prizes.flatMap(p=>p.teams.map(name=>`<tr><td class="s1fix-rank">${esc(p.position)}º</td><td class="s1fix-team">${teamCell(name)}</td><td class="s1fix-points">${money(p.prizePerTeam,'USD')}</td></tr>`)).join('')}</tbody></table></div>`):''));
  }

  /* ---- Montagem ---- */
  const tables={
    classificacao:()=>tablePage('classificacao',standings(),{title:data.standingsLabel||(standings()[0].stageId==='playins'?'Play-ins':'Classificação Geral')}),
    'point-rush':()=>tablePage('point-rush',pointRush(),{title:'Point Rush'}),
    final:()=>tablePage('final',[data.final],{title:data.qualifier?'Acesso':'Grande Final',champion:true})
  };
  const renders={mvp:renderPlayers,equipes:renderTeams,datas:renderDates,premiacao:renderPrizes,formato:renderFormat,'contra-squad':renderClash,...Object.fromEntries(Object.entries(tables).map(([key,html])=>[key,node=>{node.innerHTML=html();}]))};
  let ready=null;
  const prepare=()=>ready||(ready=(async()=>{
    const [json,routes]=await Promise.all([fetch('/novos-torneios/'+id+'.json?v='+V).then(r=>{if(!r.ok)throw Error('Torneio indisponível');return r.json();}),
      import('/js/team-routes.mjs?v=20261018-career-organized-v1').catch(()=>null),window.cffLoadTeamLogoMap?.()]);
    data=json;learnTeams();if(routes)teamHref=routes.canonicalTeamHref;
    loadSheetRules().then(found=>{if(found)for(const key of ['classificacao','final'])if(drawn.has(key))renders[key](document.getElementById(key));}).catch(()=>{});
  })().catch(error=>{ready=null;throw error;}));
  async function draw(key){
    const node=document.getElementById(key);
    if(!node?.hasAttribute('data-tn-secao')||drawn.has(key))return;
    drawn.add(key);node.setAttribute('aria-busy','true');node.dataset.teamDate='';
    try{await prepare();node.dataset.teamDate=date();await renders[key](node);}
    catch(error){
      console.error(error);drawn.delete(key);
      node.innerHTML='<div class="s1fix-error">Não foi possível carregar esta parte do torneio.<br><button class="s1fix-retry" type="button">Tentar novamente</button></div>';
      node.querySelector('button').onclick=()=>draw(key);
    }finally{node.removeAttribute('aria-busy');}
  }
  main.addEventListener('change',event=>{
    const name=event.target.dataset.tnFiltro;if(!name)return;
    const key=event.target.closest('.page').id,view=views.get(key),value=event.target.value;
    if(value)view.filters[name]=value;else delete view.filters[name];
    if(name==='dia'||name==='mapa')delete view.filters.queda;
    if(name==='semana')delete view.filters.rodada;
    document.getElementById(key).innerHTML=tables[key]();
    document.getElementById(key+'-'+name)?.focus({preventScroll:true});
  });
  main.addEventListener('click',event=>{
    const button=event.target.closest('[data-tn-tabela]');if(!button)return;
    const key=button.closest('.page').id;
    Object.assign(views.get(key),{index:+button.dataset.tnTabela,filters:{}});
    document.getElementById(key).innerHTML=tables[key]();
    main.querySelector(`#${key} [aria-pressed="true"]`)?.focus({preventScroll:true});
  });
  window.addEventListener('hashchange',read);
  window.addEventListener('popstate',read);
  if(document.readyState==='complete')read();else document.addEventListener('DOMContentLoaded',read,{once:true});
})();
