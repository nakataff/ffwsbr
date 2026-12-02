// Compact, shareable URLs. Legacy parameter names remain supported on input.
const views={'tour-overview':'torneio','tour-maps':'mapas','tour-records':'recordes-torneio','tour-games':'quedas','tour-trend':'evolucao-torneio','tour-analysis':'analises','tour-assistant':'assistente',media:'campanha',rodada:'recordes',panorama:'classificacao',projecao:'projecoes','fases':'entre-fases'};
const phases={classificatoria:'f1',segundaFase:'f2',lastChance:'repescagem',final:'final'};
const reverse=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[v,k])),viewRead=reverse(views),phaseRead=reverse(phases);
const keyEncode=x=>{const [p,...n]=String(x||'').split('/');return phases[p]&&n.length&&n.every(v=>/^\d+$/.test(v))?[phases[p],...n].join('-'):x;};
const keyDecode=x=>{const [p,...n]=String(x||'').split('-');return phaseRead[p]&&n.length&&n.every(v=>/^\d+$/.test(v))?[phaseRead[p],...n].join('/'):x;};
export function readCompactParams(p){
 const v=p.get('visao');if(viewRead[v])p.set('visao',viewRead[v]);
 const phase=p.get('fase');if(phaseRead[phase])p.set('fase',phaseRead[phase]);
 if(p.get('tipo')==='equipes')p.set('tipo','teams');if(p.get('tipo')==='jogadores')p.set('tipo','players');
 const view=p.get('visao'),alias=(a,b,transform=x=>x)=>{if(!p.has(b)&&p.has(a))p.set(b,transform(p.get(a)));};
 if(view==='tour-games'){alias('queda','tourGame',keyDecode);alias('dia','tourDay',keyDecode);alias('mapa','tourMap');alias('pagina','tourPage');alias('ordem','tourGameOrder');alias('ordenar','tourPlayerMetric');}
 if(view==='tour-trend'){alias('dia','trendDay',keyDecode);alias('metrica','tourMetric');alias('recorte','trendGran');alias('exibir','trendValue');}
 if(view==='tour-maps'){alias('mapa','tourMap');alias('metrica','tourMetric');alias('exibir','tourMode');alias('min','tourMin');}
 if(view==='tour-records'){alias('categoria','tourType');alias('metrica','tourMetric');alias('recorte','tourLevel');alias('janela','tourWindow');alias('ordem','tourOrder');alias('exibir','tourMode');}
 if(view==='tour-analysis'){alias('min','tourMin');alias('mapa-min','specialistMin');}
 if(view==='overall'){alias('min','overallMin');alias('funcao','overallRole');}
 return p;
}
export function compactQuery(s,{world=false}={}){
 const out=[],add=(k,v,def)=>{if(v!==undefined&&v!==null&&v!==''&&String(v)!==String(def))out.push([k,String(v)]);};
 const view=s.visao||'tour-overview',type=s.tipo==='teams'?'teams':'players',isTour=view.startsWith('tour-');
 add('visao',views[view]||view,'torneio');
 if(!['panorama','projecao'].includes(view))add('fase',phases[s.fase]||s.fase,'geral');
 if(isTour){
  if(view==='tour-games'){add('dia',keyEncode(s.tourDay));add('queda',keyEncode(s.tourGame));add('mapa',s.tourMap);add('pagina',s.tourPage,'0');add('ordem',s.tourGameOrder,'recent');add('ordenar',s.tourPlayerMetric,'kills');}
  if(view==='tour-trend'){add('dia',keyEncode(s.trendDay));add('metrica',s.tourMetric,'kills');add('recorte',s.trendGran,'auto');add('exibir',s.trendValue,'mean');}
  if(view==='tour-maps'){add('mapa',s.tourMap);add('metrica',s.tourMetric,'kills');add('exibir',s.tourMode,'mean');add('min',s.tourMin,'6');}
  if(view==='tour-records'){add('categoria',s.tourType,'match');add('metrica',s.tourMetric,'kills');add('recorte',s.tourLevel,'drop');if(s.tourLevel==='sequence')add('janela',s.tourWindow,'6');add('ordem',s.tourOrder,'high');if(s.tourLevel!=='drop')add('exibir',s.tourMode,'mean');}
  if(view==='tour-analysis'){add('min',s.tourMin,'6');add('mapa-min',s.specialistMin,'auto');}
 }else if(view==='projecao'){
  if(world){add('etapa',s.projectionStage,'segundaFase');if(s.projectionStage!=='lastChance')add('dia',s.projectionDay);}
  else add('id',s.id);
 }else if(view!=='panorama'){
  if(type==='teams'&&view!=='elenco')add('tipo','equipes');
  if(['media','elenco','evolucao','rodada','comparador','fases'].includes(view))add('id',s.id);
  if(['media','evolucao','rodada','fases'].includes(view))add('metrica',s.metrica,type==='teams'?'points':'kills');
  if(['media','elenco'].includes(view))add('agregar',s.agregar,'media');
  if(view==='rodada'){add('rodada',s.rodada);add('quedas',s.quedas);}
  if(view==='evolucao')for(const id of s.comparar||[])add('comparar',id);
  if(view==='comparador'){add('duel',s.duel);add('equal',s.equal,'0');if(Number(s.equal)>0)add('duelWindow',s.duelWindow,'last');}
  if(view==='ranking'){add('rankMetric',s.rankMetric);add('rankMap',s.rankMap);if(type==='players')add('rankRole',s.rankRole);add('rankMin',s.rankMin,'1');}
  if(view==='overall'){add('min',s.overallMin,'1');if(type==='players')add('funcao',s.overallRole);}
  if(view==='fases'&&world){add('betweenMode',s.betweenMode|| (type==='players'?'all':'original'),type==='players'?'all':'original');if(s.betweenMode!=='all')add('dia',s.betweenDay);}
 }
 return out.length?'?'+out.map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&'):'';
}
