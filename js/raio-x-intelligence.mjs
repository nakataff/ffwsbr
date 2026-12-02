// Transparent, deterministic statistical assistant and relative ratings.
const norm=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),nf=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}),f=v=>Number.isFinite(v)?nf.format(v):'—';
const sum=a=>a.reduce((s,v)=>s+v,0),avg=a=>a.length?sum(a)/a.length:0,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),group=(a,key)=>{const m=new Map();for(const x of a){const k=key(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x);}return m;};
const phaseKeys=m=>Object.keys(m.d.phases).filter(k=>k!=='geral');
const phaseName=(m,k)=>k==='geral'?'Geral · Todas as fases':m.d.phases[k]?.name||k;
const metrics=['kills','damage','assists','points','wins','placePoints'];
const labels={kills:'Abates',damage:'Dano',assists:'Assistências',points:'Pontos',wins:'Booyahs',placePoints:'Pontos de colocação',overall:'Overall',consistency:'Regularidade',drops:'Quedas'};
const pick=(m,type,id,phase,metric='kills')=>{const a=m.d[type][id];if(!a)return e(id);const k=type==='teams'?(['points','kills'].includes(metric)?metric:metric==='wins'?'booyahs':'points'):['kills','damage','assists'].includes(metric)?metric:'kills';return '<button type="button" class="rx-int-person" data-rx-pick="'+e(id)+'" data-rx-type="'+type+'" data-rx-phase="'+e(phase)+'" data-rx-metric="'+k+'">'+(a.photo||a.logo?'<img loading="lazy" alt="" src="/'+e((a.photo||a.logo).replace(/^\//,''))+'">':'')+'<span>'+e(a.name)+(type==='players'?'<small>'+e(m.d.teams[a.teamId]?.abbreviation||'')+' · '+e(a.role||'')+'</small>':'')+'</span></button>';};
const table=(headers,rows)=>'<div class="rx-tour-table" tabindex="0"><table><thead><tr>'+headers.map(x=>'<th scope="col">'+e(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map((x,i)=>i===0?'<th scope="row">'+x+'</th>':'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const select=(key,label,opts,value)=>'<label>'+e(label)+'<select data-int-filter="'+key+'">'+opts.map(([v,l])=>'<option value="'+e(v)+'" '+(String(v)===String(value)?'selected':'')+'>'+e(l)+'</option>').join('')+'</select></label>';
const phaseGames=(m,phase)=>m.games.filter(g=>phase==='geral'||g.phase===phase);
const matchLabel=g=>g.phaseName+' · Dia '+g.day+' · R'+g.round+' · Q'+g.q+' · '+g.map;
const matchLink=g=>'<button type="button" class="rx-int-link" data-tour-match="'+e(g.key)+'">'+e(matchLabel(g))+'</button>';
const totals=rs=>Object.fromEntries(metrics.map(k=>[k,sum(rs.map(r=>Number.isFinite(r[k])?r[k]:0))]));
function stats(m,gs,type){
 return [...group(gs.flatMap(g=>g[type]),x=>x.id)].map(([id,rows])=>{const a=m.d[type][id],q=rows.length,t=totals(rows);return {id,rows,q,role:a?.role||'',teamId:a?.teamId||id,...t,means:Object.fromEntries(metrics.map(k=>[k,t[k]/q]))};});
}
const percentile=(v,vs)=>{if(vs.length<=1)return .5;const lower=vs.filter(x=>x<v).length,tied=vs.filter(x=>x===v).length;return tied?(lower+.5*(tied-1))/(vs.length-1):lower/vs.length;};
const playerWeights={kills:.35,damage:.30,assists:.25,consistency:.10};
const teamWeights={points:.40,kills:.20,placePoints:.15,wins:.10,damage:.10,consistency:.05};
const cache=new WeakMap();
export function ratings(m,phase='geral',type='players'){
 let c=cache.get(m);if(!c){c=new Map();cache.set(m,c);}const ck=phase+'/'+type;if(c.has(ck))return c.get(ck);
 const gs=phaseGames(m,phase),rows=stats(m,gs,type),weights=type==='players'?playerWeights:teamWeights;
 if(!rows.length)return [];
 const all=gs.flatMap(g=>g[type]),base=Object.fromEntries(metrics.map(k=>[k,avg(all.map(r=>r[k]||0))||1]));
 // Consistency: proportion of games at or above 60% of the average multi-metric impact in the selected phase.
 const impact=r=>type==='players'?.35*r.kills/base.kills+.30*r.damage/base.damage+.25*r.assists/base.assists:.40*r.points/base.points+.20*r.kills/base.kills+.15*r.placePoints/base.placePoints+.10*r.wins/base.wins+.10*r.damage/base.damage;
 for(const r of rows){r.values={...r.means,consistency:r.rows.filter(x=>impact(x)>=(type==='players'?.9:.95)*.6).length/r.q};r.confidence=Math.min(1,Math.sqrt(r.q/12));r.provisional=r.q<6;}
 const eligible=rows.filter(r=>r.q>=3),ref=eligible.length>=3?eligible:rows;
 for(const r of rows){const peers=type==='players'&&r.role&&norm(r.role)!=='jogador'?ref.filter(x=>x.role===r.role):[];r.components={};for(const k of Object.keys(weights)){const p=clamp(percentile(r.values[k],ref.map(x=>x.values[k])),0,1),pr=peers.length>=5?clamp(percentile(r.values[k],peers.map(x=>x.values[k])),0,1):p;r.components[k]=type==='players'?.6*p+.4*pr:p;}
 r.raw=sum(Object.entries(weights).map(([k,w])=>w*r.components[k]));r.adjusted=.5+(r.raw-.5)*r.confidence;}
 const refScores=ref.map(r=>r.adjusted);
 for(const r of rows){const p=clamp(percentile(r.adjusted,refScores),0,1);r.score=65+27*(.5+(p-.5)*r.confidence);r.overall=clamp(Math.round(r.score),65,92);}
 const result=rows.sort((a,b)=>b.score-a.score||b.adjusted-a.adjusted||b.q-a.q||a.id.localeCompare(b.id));c.set(ck,result);return result;
}
const method='<p>Overall Central v1 · escala 65–92, recalculada por edição e fase. Mede desempenho observado, não habilidade absoluta. Notas de torneios e fases diferentes não são diretamente comparáveis. Percentis com empates, referência de participantes com pelo menos 3 quedas (quando houver amostra), ajuste para amostras pequenas em direção ao centro. Menos de 6 quedas: provisório. Regularidade = frequência de partidas acima de 60% do impacto médio combinado do recorte. Jogadores: 60% comparação geral + 40% entre colegas de função quando há pelo menos 5 na referência; caso contrário, comparação geral. O ranking é ordenado pela nota não arredondada e impacto ajustado.</p>';
const grade=r=>'<span class="rx-int-grade '+(r.overall>=89?'rx-int-elite':r.overall>=84?'rx-int-high':'')+'"><b>'+r.overall+'</b><small>OVR'+(r.provisional?'*':'')+'</small></span>';
export function overallBadge(m,type,id,phase){
 const r=ratings(m,phase,type).find(x=>x.id===id);if(!r)return '';
 const weights=type==='players'?playerWeights:teamWeights;
 return '<details class="rx-int-profile"><summary>'+grade(r)+'<span>Overall Central<br><small>'+r.q+' quedas · '+e(phaseName(m,phase))+(r.provisional?' · Provisório':'')+'</small></span></summary><div class="rx-int-components">'+Object.entries(weights).map(([k,w])=>'<span>'+labels[k]+' · '+Math.round(w*100)+'% <b>'+f(r.components[k]*100)+'/100</b></span>').join('')+'</div><p>Percentis de desempenho, não atributos do jogo.</p><button type="button" class="rx-int-link" data-rx-view="overall">Ranking e metodologia</button></details>';
}
export function renderOverall(el,m,s){
 const type=s.tipo==='teams'?'teams':'players',phase=s.fase||'geral',min=Math.max(1,Math.min(249,Math.trunc(Number(s.overallMin)||1))),rows=ratings(m,phase,type),roles=[...new Set(rows.map(r=>r.role).filter(Boolean))],role=roles.includes(s.overallRole)?s.overallRole:'',list=rows.filter(r=>r.q>=min&&(!role||r.role===role)),weights=type==='players'?playerWeights:teamWeights;
 el.innerHTML='<div class="rx-tournament"><p class="rx-kicker">Avaliação estatística · '+e(phaseName(m,phase))+'</p><h1 id="rx-headline">Overall '+(type==='teams'?'das equipes':'dos jogadores')+'</h1><div class="rx-tour-controls">'+select('fase','Fase',[['geral','Geral'],...phaseKeys(m).map(k=>[k,phaseName(m,k)])],phase)+(type==='players'?select('overallRole','Função',[['','Todas'],...roles.map(r=>[r,r])],role):'')+'<label>Mínimo de quedas<input data-int-filter="overallMin" type="number" min="1" max="249" value="'+min+'"></label></div><div class="rx-int-leaders">'+list.slice(0,3).map(r=>'<article>'+grade(r)+pick(m,type,r.id,phase)+'<small>'+r.q+' quedas</small></article>').join('')+'</div>'+table(['#','Nome','Overall','Q',...Object.keys(weights).map(k=>labels[k]+' (percentil)')],list.map(r=>[String(rows.indexOf(r)+1),pick(m,type,r.id,phase),grade(r),r.q,...Object.keys(weights).map(k=>f(r.components[k]*100))]))+(list.length?'':'<p>Ninguém atende ao filtro.</p>')+'<details class="rx-tour-section"><summary><h2>Como o Overall é calculado?</h2></summary><div>'+method+table(['Critério','Peso'],Object.entries(weights).map(([k,w])=>[labels[k],Math.round(w*100)+'%']))+'<p>Primeiro calculamos as médias por queda, depois os percentis de cada critério, a soma ponderada e o ajuste de confiança. O percentil do impacto ajustado é convertido para a escala 65–92; amostras pequenas são aproximadas novamente da nota central de 78,5.</p></div></details></div>';
}
const has=(q,x)=>(' '+q+' ').includes(' '+norm(x)+' ');
const phasesFrom=(m,q,def)=>/\b(final|decisao|grande final)\b/.test(q)?'final':/\b(repescagem|last chance)\b/.test(q)?'lastChance':/\b(fase 2|segunda fase)\b/.test(q)?'segundaFase':/\b(fase 1|primeira fase|classificatoria|classificacao)\b/.test(q)?'classificatoria':/\b(geral|torneio inteiro|campeonato inteiro|todas as fases|no torneio|no campeonato|no mundial|na competicao|durante o torneio|durante o campeonato|em todo o torneio)\b/.test(q)?'geral':def||'geral';
function findNames(m,q,type){
 const reserved=new Set(['a','o','os','as','p','de','da','do','das','dos','e','em','um','uma','qual','time','equipe','final','dia','mapa','top','rei','total','geral','melhor','dano','abates','kill','kills','rush','win','nova','terra','br','ff','ag']);
 const candidates=[];for(const [id,a] of Object.entries(m.d[type])){let names=[a.name];if(type==='players'){const base=norm(a.name).replace(/\d+$/,'').trim();if(base.length>=4&&base!==norm(a.name))names.push(base);if(/^guaxa\d*$/.test(norm(a.name)))names.push('guaxa','gauxa');}if(type==='teams'){names.push(a.abbreviation,a.name.replace(/\bW7M\b/ig,'').trim(),a.name.replace(/\bSNICKERS\b/ig,'').trim());if(norm(a.name).includes('all gamers global'))names.push('ag global');}for(const n of names){const alias=norm(n);if(alias.length>=2&&!reserved.has(alias)&&has(q,alias))candidates.push({id,alias});}}
 candidates.sort((a,b)=>b.alias.length-a.alias.length);const out=[];for(const a of candidates)if(!out.some(b=>b.id===a.id||b.alias!==a.alias&&has(b.alias,a.alias)))out.push(a);return out;
}

const genericWords=new Set(('qual quais quem o a os as um uma de do da dos das em no na nos nas por para com sem e ou foi foram ser sao e teve tiveram tem tinham fez fizeram matou mataram causou causaram conseguiu conseguiram registrou registraram somou somaram realizado realizadas registrado registrada registrados registradas somado somada somados somadas total totais inteiro inteira todo toda todos todas durante ao longo ate ateh quanto quanta quantos quantas torneio campeonato competicao mundial ffws wb brasil s2 geral final grande decisao fase fases primeira segunda classificatoria classificacao repescagem last chance dia dias rodada rodadas queda quedas partida partidas jogo jogos mapa mapas abate abates kill kills eliminacao eliminacoes dano damage assist assistencia assistencias assists ponto pontos pontuacao booyah booyahs vitoria vitorias media medias cada melhor melhores pior piores maior maiores menor menores mais menos recorde recordes top ranking lider lideres liderou jogador jogadores player players equipe equipes time times elenco quarteto rusher rushers suporte suportes granadeiro granadeiros sniper snipers rifler riflers overall ovr nota rating compare comparar comparacao versus vs contra disputou disputaram jogou jogaram estatistica estatisticas desempenho numero numeros quantidade soma fez na no qual seria mostra mostre me diga quero saber favor favorzinho um unico unica por queda por partida por dia na final no geral').split(/\s+/));
function residualWords(m,q,players,teams){
 let rest=q;const aliases=[...players,...teams].map(x=>x.alias).concat([...new Set(m.games.map(g=>norm(g.map)))],'nexterra').sort((a,b)=>b.length-a.length);
 for(const alias of aliases)rest=(' '+rest+' ').replaceAll(' '+alias+' ',' ').trim();
 return rest.split(/\s+/).filter(w=>w&&!genericWords.has(w)&&!/^\d+$/.test(w));
}
function distance(a,b){
 const d=Array.from({length:a.length+1},()=>Array(b.length+1).fill(0));for(let i=0;i<=a.length;i++)d[i][0]=i;for(let j=0;j<=b.length;j++)d[0][j]=j;
 for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);}return d[a.length][b.length];
}
function nameHints(m,words,q,context){
 const candidates=[];
 for(const word of words.filter(w=>w.length>=4))for(const type of ['players','teams'])for(const [id,a] of Object.entries(m.d[type])){
  const name=norm(a.name),base=name.replace(/\d+$/,'');if(name.includes(' '))continue;const score=Math.min(distance(word,name),base.length>=4?distance(word,base):99);
  if(score<= (word.length>=7?2:1))candidates.push({id,type,word,name:a.name,score});
 }
 candidates.sort((a,b)=>a.score-b.score||a.name.localeCompare(b.name));const shown=candidates.filter((x,i)=>candidates.findIndex(y=>y.id===x.id&&y.type===x.type)===i).slice(0,4);
 if(!shown.length)return no('Não reconheci o nome ou o termo “'+words.join(' ')+'”. Informe o participante cadastrado ou reformule a pergunta. Não vou substituir a consulta individual pelo total do torneio.',context);
 return answer('Você quis dizer…?','<p>Encontrei nomes parecidos, mas não vou assumir qual é o participante. Selecione uma sugestão para refazer a pergunta.</p><div class="rx-int-examples">'+shown.map(x=>'<button type="button" data-int-example="'+e((' '+q+' ').replace(' '+x.word+' ',' '+x.name+' ').trim())+'">'+e(x.name)+(x.type==='players'?' · '+e(m.d.teams[m.d.players[x.id].teamId]?.name||''):' · Equipe')+'</button>').join('')+'</div>',context);
}

const metricFrom=q=>/\b(assistencia|assistencias|assist|assists)\b/.test(q)?'assists':/\b(dano|damage)\b/.test(q)?'damage':/\b(booyah|booyahs|vitorias)\b/.test(q)?'wins':/\b(ponto|pontos|pontuacao)\b/.test(q)?'points':/\b(abate|abates|kill|kills|eliminacoes|eliminacao)\b/.test(q)?'kills':/\b(quedas|partidas|jogos)\b/.test(q)&&/\b(quantas|quantos|disputou|jogou)\b/.test(q)?'drops':null;
const answer=(heading,body,scope)=>'<article class="rx-int-answer"><p class="rx-kicker">'+e(scope)+'</p><h2>'+e(heading)+'</h2>'+body+'</article>';
const no=(msg,scope)=>answer('Não consegui responder com segurança','<p>'+e(msg)+'</p><p>Experimente: “Top 5 jogadores com mais abates na final”, “Qual mapa teve mais dano?” ou “Compare Bops e MT7”.</p>',scope);
const withTie=(rs,n)=>{if(!rs.length)return [];const cut=rs[Math.min(n,rs.length)-1].value;return rs.filter((r,i)=>i<n||r.value===cut);};
export function ask(m,question,defaultPhase='geral'){
 const q=norm(question),phase=phasesFrom(m,q,defaultPhase),scope=phaseName(m,phase);
 if(!q)return no('Digite uma pergunta estatística.',scope);
 if(!['geral',...phaseKeys(m)].includes(phase))return no('Essa fase não está registrada nesta edição.',scope);
 if(/\b(arma|armas|headshot|headshots|revive|revives|duracao|dinheiro|salario|contrato|idade|altura|previsao|palpite|favorito|proximo|amanha|por que|porque|causa|chance|probabilidade|ping|sensibilidade)\b/.test(q))return no('A pergunta exige dados ou uma interpretação que não estão disponíveis no arquivo estatístico.',scope);
 let gs=phaseGames(m,phase);
 const day=q.match(/\bdia\s*(\d+)\b/),drop=q.match(/\b(?:queda|q)\s*(\d+)\b/),round=q.match(/\b(?:rodada|r)\s*(\d+)\b/);
 if(day)gs=gs.filter(g=>g.day===Number(day[1]));if(drop)gs=gs.filter(g=>g.q===Number(drop[1]));if(round)gs=gs.filter(g=>g.round===Number(round[1]));
 const map=[...new Set(m.games.map(g=>g.map))].find(x=>has(q,x)||norm(x)==='nova terra'&&has(q,'nexterra'));if(map)gs=gs.filter(g=>g.map===map);
 const context=[scope,day?'Dia '+day[1]:'',round?'Rodada '+round[1]:'',drop?'Queda '+drop[1]:'',map||''].filter(Boolean).join(' · ');
 if(!gs.length)return no('Não há partidas nesse recorte.',context);
 if(/\b(mvp|campeao|campea|campeoes|titulo|ganhou o campeonato|venceu o campeonato|ganhou a final|venceu a final)\b/.test(q)){
 if(/\bmvp\b/.test(q)&&phase==='final'&&m.edition==='mundial-2026'&&!day&&!drop&&!map&&!round)return answer('Bops foi o MVP oficial da Grande Final','<p>O prêmio oficial é diferente do ranking de Overall da Central.</p>',context);
 if(/\b(campeao|campea|titulo|ganhou o campeonato|venceu o campeonato|ganhou a final|venceu a final)\b/.test(q)&&!day&&!drop&&!map&&!round&&['geral','final'].includes(phase))return answer('Fluxo W7M foi o campeão da edição','<p>Resultado oficial da competição encerrada; o Overall é uma avaliação estatística separada.</p>',context);
 return no('O prêmio oficial solicitado não está disponível neste recorte. Posso calcular o melhor Overall.',context);
 }
 const players=findNames(m,q,'players'),teams=findNames(m,q,'teams');
 const unknown=residualWords(m,q,players,teams);if(unknown.length)return nameHints(m,unknown,q,context);
 const teamWord=/\b(equipe|equipes|time|times|elenco|quarteto)\b/.test(q),playerWord=/\b(jogador|jogadores|player|players|rusher|suporte|granadeiro|sniper|rifler)\b/.test(q),compare=/\b(compare|comparar|comparacao|versus|vs|contra)\b/.test(q),best=/\b(melhor|melhores|maior|maiores|lider|liderou|mais|recorde|top|pior|piores|menos|menor|menores)\b/.test(q),low=/\b(pior|piores|menos|menor|menores)\b/.test(q),mean=/\b(media|medias|por queda|por partida)\b/.test(q),metric=metricFrom(q),overall=/\b(overall|ovr|nota|rating)\b/.test(q)||(!metric&&best&&!map&&!/\bmapas?\b/.test(q)&&!/\bqueda(s)?\b/.test(q)),n=clamp(Number(q.match(/\btop\s*(\d+)\b/)?.[1])||1,1,20);
 const type=players.length||playerWord?'players':teams.length||teamWord||metric==='wins'||metric==='points'?'teams':'players';
 if(players.length&&teams.length&&compare)return no('Compare dois jogadores ou duas equipes, sem misturar categorias.',context);
 if(/\b(quantos|quantas)\s+(jogadores|equipes|times)\b/.test(q)&&!players.length&&!teams.length&&!best){const cat=/\b(jogadores)\b/.test(q)?'players':'teams';const count=stats(m,gs,cat).length;return answer(f(count)+' '+(cat==='players'?'jogadores utilizados':'equipes participantes'),'<p>'+gs.length+' partidas registradas neste recorte.</p>',context);}
 let named=type==='players'?players:teams;
 if(named.length>1&&!compare)return answer('Qual participante você quis dizer?','<div class="rx-int-examples">'+named.map(x=>'<button type="button" data-int-example="'+e('Estatísticas de '+m.d[type][x.id].name)+'">'+e(m.d[type][x.id].name)+'</button>').join('')+'</div>',context);
 if(overall&&(map||day||drop||round))return no('O Overall é calculado por fase completa ou no Geral, não por um dia, mapa ou queda isolada.',context);
 if(compare||named.length){
  if(compare&&named.length!==2)return no('Para comparar, escreva dois nomes de jogadores ou duas equipes da mesma categoria.',context);
  let rows=stats(m,gs,type).filter(r=>named.some(x=>x.id===r.id));if(!rows.length||compare&&rows.length!==2)return no('O participante não disputou partidas no recorte ou a comparação não tem dados para os dois.',context);
  const allRatings=ratings(m,phase,type),ks=type==='players'?['kills','damage','assists']:['points','kills','damage','assists','wins'];
  const body=table(['Nome','Q',...ks.map(k=>labels[k]+(mean?'/Q':'')),...(!day&&!drop&&!map&&!round?['Overall']:[])],rows.map(r=>[pick(m,type,r.id,phase,metric),r.q,...ks.map(k=>f(mean?r.means[k]:r[k])),...(!day&&!drop&&!map&&!round?[allRatings.find(x=>x.id===r.id)?grade(allRatings.find(x=>x.id===r.id)):'—']:[])]));
  if(compare)return answer('Comparação estatística',body,context);
  const r=rows[0],v=metric==='drops'?r.q:metric?mean?r.means[metric]:r[metric]:null,ov=allRatings.find(x=>x.id===r.id);
  if(metric&&(!ks.includes(metric)&&metric!=='drops'))return no('Essa métrica pertence à equipe, não ao jogador individual.',context);
  return answer(m.d[type][r.id].name+(overall&&ov?' · Overall '+ov.overall:metric?' · '+f(v)+' '+labels[metric].toLowerCase()+(mean&&metric!=='drops'?'/Q':''):' · Desempenho'),body,context);
 }
 if(/\bmapas?\b/.test(q)&&!map&&!teamWord&&!playerWord){
  if(!metric||!['kills','damage','assists'].includes(metric))return no('Informe se deseja o mapa com mais abates, dano ou assistências.',context);
  const rs=[...group(gs,g=>g.map)].map(([name,items])=>({name,q:items.length,value:sum(items.map(g=>g[metric]))/(mean?items.length:1)})).sort((a,b)=>low?a.value-b.value:b.value-a.value);
  return answer(rs[0].name+' · '+f(rs[0].value)+' '+labels[metric].toLowerCase()+(mean?'/Q':''),table(['Mapa','Quedas',labels[metric]+(mean?'/Q':'')],withTie(rs,best?n:rs.length).map(r=>[e(r.name),r.q,f(r.value)])),context);
 }
 if(best&&/\b(queda|partida)\b/.test(q)&&!teamWord&&!playerWord&&!/\b(quem|jogador|equipe|time)\b/.test(q)&&metric&&metric!=='drops'){
  const rs=gs.map(g=>({g,value:g[metric]||0})).sort((a,b)=>low?a.value-b.value:b.value-a.value);
  return answer('Recorde de partida · '+f(rs[0].value)+' '+labels[metric].toLowerCase(),table(['Partida',labels[metric]],withTie(rs,n).map(r=>[matchLink(r.g),f(r.value)])),context);
 }
 if(overall&&best){
  let rs=ratings(m,phase,type);if(teams.length&&type==='players')rs=rs.filter(r=>teams.some(t=>t.id===r.teamId));const role=['rusher','suporte','granadeiro','sniper','rifler'].find(r=>has(q,r));if(role&&type==='players')rs=rs.filter(r=>norm(r.role)===role);if(low)rs=[...rs].reverse();if(!rs.length)return no('Não há participantes elegíveis.',context);
  const cut=rs[Math.min(n,rs.length)-1].score,chosen=rs.filter((r,i)=>i<n||r.score===cut);
  return answer(m.d[type][rs[0].id].name+' · Overall '+rs[0].overall,table(['Nome','Overall','Q','Abates/Q','Dano/Q',type==='players'?'Assist./Q':'Pontos/Q'],chosen.map(r=>[pick(m,type,r.id,phase),grade(r),r.q,f(r.means.kills),f(r.means.damage),f(r.means[type==='players'?'assists':'points'])]))+'<p>“Melhor” significa maior Overall estatístico da Central neste recorte, não prêmio oficial. '+(rs[0].provisional?'Nota provisória.':'')+(phase==='final'&&type==='players'&&m.edition==='mundial-2026'?' O MVP oficial da final foi Bops.':'')+'</p>',context);
 }
 if(best&&metric){
  if(type==='players'&&['points','wins'].includes(metric))return no('Pontos e Booyahs são métricas coletivas. Pergunte por uma equipe.',context);
  const one=/\b(em uma queda|em uma partida|numa queda|por uma queda|recorde de uma queda)\b/.test(q),daily=/\b(em um dia|num dia|em um unico dia)\b/.test(q);let rs;
  if(one)rs=gs.flatMap(g=>g[type].map(r=>({id:r.id,q:1,value:r[metric]||0,g})));
  else if(daily)rs=[...group(gs.flatMap(g=>g[type]),r=>r.id+'/'+r.g.phase+'/'+r.g.day)].map(([,a])=>({id:a[0].id,g:a[0].g,q:a.length,value:sum(a.map(r=>r[metric]||0))/(mean?a.length:1)}));
  else rs=stats(m,gs,type).map(r=>({...r,value:metric==='drops'?r.q:mean?r.means[metric]:r[metric]}));
  if(teams.length&&type==='players')rs=rs.filter(r=>teams.some(t=>m.d.players[r.id].teamId===t.id));
  const role=['rusher','suporte','granadeiro','sniper','rifler'].find(r=>has(q,r));if(role&&type==='players')rs=rs.filter(r=>norm(m.d.players[r.id].role)===role);
  rs.sort((a,b)=>low?a.value-b.value:b.value-a.value);if(!rs.length)return no('Nenhum participante atende ao recorte.',context);
  return answer(m.d[type][rs[0].id].name+' · '+f(rs[0].value)+' '+labels[metric].toLowerCase()+(mean?'/Q':''),table(['Nome','Q',labels[metric]+(mean?'/Q':''),...(one||daily?['Contexto']:[])],withTie(rs,n).map(r=>[pick(m,type,r.id,phase,metric),r.q,f(r.value),...(one?[matchLink(r.g)]:daily?[e(r.g.phaseName+' · Dia '+r.g.day)]:[])])),context);
 }
 if(metric||/\b(quantos|quantas|total|estatisticas)\b/.test(q)){
  const generic=/\b(total|registrad[oa]s?|somad[oa]s?|torneio|campeonato|competicao|mundial|final|fase|repescagem|disputadas|geral|mapa|dia|queda|partida|jogos)\b/.test(q)||/^(quantos|quantas|qual o total de)\s+(abates|kills|assistencias|dano|pontos|booyahs|quedas|partidas)( por queda)?$/.test(q);
  if(!generic||/\b(o jogador|a equipe|do jogador|da equipe|o time|do time)\b/.test(q)||/\b(fez|fez no|fez na|matou|causou|conseguiu|teve)\b/.test(q)&&!(/\b(torneio|campeonato|competicao|mundial|final|fase|mapa|partida|queda)\b/.test(q)&&/\b(ao todo|total|somados|registrados|todas|todos)\b/.test(q)))return no('Não identifiquei o participante. Informe o nome cadastrado ou peça o total do torneio.',context);
  const t=totals(gs),v=metric==='drops'?gs.length:metric?mean?t[metric]/gs.length:t[metric]:null;
  if(!metric)return no('Especifique o número que deseja: quedas, abates, dano, assistências, pontos ou Booyahs.',context);
  return answer(f(v)+' '+labels[metric].toLowerCase()+(mean&&metric!=='drops'?'/Q':''),'<p>'+gs.length+' partidas registradas neste recorte.</p>',context);
 }
 return no('Ainda não reconheço esse formato de pergunta. Não vou inventar uma resposta.',context);
}
const examples=['Quantos abates o Guaxa fez no torneio?','Qual foi o melhor jogador da final?','Qual equipe teve mais abates?','Top 5 jogadores com mais dano','Qual mapa teve mais abates por queda?','Qual queda teve mais abates?','Quantas assistências foram registradas na final?'];
export function renderAssistant(el,m,s){
 el.innerHTML='<div class="rx-tournament rx-int-assistant"><p class="rx-kicker">Assistente estatístico · Beta</p><h1 id="rx-headline">Pergunte ao Raio-X</h1><p>Faça perguntas em português sobre os dados desta edição. Respostas calculadas localmente, sem IA generativa ou consultas externas.</p><form data-int-form><div class="rx-tour-controls">'+select('askPhase','Fase padrão',[['geral','Geral'],...phaseKeys(m).map(k=>[k,phaseName(m,k)])],s.fase||'geral')+'</div><label for="rx-int-query">O que você quer descobrir?</label><div class="rx-int-input"><input id="rx-int-query" maxlength="250" autocomplete="off" placeholder="Ex.: Quem fez mais abates na final?" required><button type="submit">Perguntar</button></div></form><div class="rx-int-examples">'+examples.map(q=>'<button type="button" data-int-example="'+e(q)+'">'+e(q)+'</button>').join('')+'</div><div id="rx-int-result" aria-live="polite"></div><details class="rx-tour-section"><summary><h2>O que posso perguntar?</h2></summary><div><p>Rankings, totais, médias, recordes, mapas, fases, dias, quedas numeradas, nomes de jogadores/equipes, comparação de dois nomes e Overall. O assistente não interpreta táticas nem prevê resultados. Quando não reconhece a pergunta ou não tem dados, avisa.</p></div></details></div>';
}
