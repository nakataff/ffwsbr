/* Live LAFF team seasons, on the conventional organization profile. */
(()=>{'use strict';
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const slug=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
const alias={civissports:'civis',teamantisocial:'antisocialteam',vascoesports:'vascoesports',mazegg:'maze',kbmfds:'kabumfds',outplay:'angelsoutplay',sxgg:'sxtet'};
const key=v=>alias[norm(v)]||norm(v);
const same=(a,b)=>key(a)===key(b);
const get=async p=>{const r=await fetch(p,{cache:'no-cache'});if(!r.ok)throw Error(p);return r.json()};
const value=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
const sum=(rows,k)=>rows.reduce((a,r)=>a+(r[k]||0),0);
let pending;
function build(second,qual,rep,final,first,index,identities,routes,aliases,wb1,wb2,copa){
 const hist=index?.teams||[],registered=second?.teams||[],q=qual?.laffStandings||qual?.rows||[],r=Array.isArray(rep)?rep:[],f=Array.isArray(final)?final:[],oldPlayers=first?.geral||[];
 const career=window.CFF_LAFF_CAREER?.build(first||{geral:[]},second||{teams:[],players:[]},identities||{},routes||{},aliases||{});
 const canonical=(name)=>hist.find(t=>same(t.name,name)||t.aliases?.some(a=>same(a,name)));
 const names=new Map;for(const t of [...q,...registered]){const n=t.name||t.team||t.equipe; if(n)names.set(key(n),n)}
 const find=(query)=>{const exact=hist.find(t=>t.slug===query),h=exact||hist.find(t=>same(t.name,query)||t.aliases?.some(a=>same(a,query)));const n=names.get(key(h?.name||query));if(!n)return null;const current=registered.find(t=>same(t.name,n)),old=q.find(t=>same(t.team||t.equipe,n)),canonicalTeam=exact||canonical(n)||h;return {slug:canonicalTeam?.slug||slug(n),name:current?.name||canonicalTeam?.name||n,logo:current?.logo||canonicalTeam?.logo,history:canonicalTeam,current,old}};
 const player=(p,t)=>{const e=career?.entries.find(e=>e.p===(p.source||p)),id=e?.id||(p.uid?'laff2-uid-'+p.uid:'laff2-'+p.teamId+'-'+norm(p.name));return {id,name:p.name,team:t.name,role:'Jogador',kills:p.kills,matches:p.matches,damage:value(p.damage),assists:value(p.assists),avg:p.matches?p.kills/p.matches:null,href:'/jogador.html?'+new URLSearchParams({jogador:p.name,time:t.name,laff:'2',...(p.uid?{uid:String(p.uid)}:{})})}};
 const oldPlayer=(p)=>{const e=career?.entries.find(e=>e.old===p),id=e?.id||[...(career?.firstById||[])].find(([,x])=>x===p)?.[0];return {id:id||'laff1-'+norm(p.equipe)+'-'+norm(p.jogador),name:p.jogador,team:p.equipe,kills:p.abates,matches:p.quedas,damage:null,assists:null,avg:p.quedas?p.abates/p.quedas:null,href:id?'/jogador.html?id='+encodeURIComponent(id):'/jogador.html?'+new URLSearchParams({jogador:p.jogador,time:p.equipe})}};
 const stage=(row,id,label)=>({id,label,position:row.position??row.rank,points:row.points??row.pontos,kills:row.kills,booyahs:row.booyahs??row.booyah,matches:row.matches??row.quedas,status:''});
 /* Campanha completa da S2: classificatória, repescagem e final, com a colocação oficial. */
 function secondSeason(t){
  const rep=second.stages?.repescagem,fin=second.stages?.final,repRow=rep?.teams?.find(x=>x.teamId===t.id),finRow=fin?.teams?.find(x=>x.teamId===t.id);
  const finished=fin?.complete===true,champion=finished&&fin.championTeamId===t.id,qualifierPosition=registered.indexOf(t)+1;
  const directSpots=(fin?.teams?.length||0)-(fin?.teams||[]).filter(x=>rep?.teams?.some(y=>y.teamId===x.teamId)).length;
  const position=finRow?finRow.rank:finished&&repRow?directSpots+repRow.rank:repRow?repRow.rank:qualifierPosition;
  const suffix=finished?'':finRow?' (final)':repRow?' (repescagem)':second.qualifierFinished?' (classificatória)':' (atual)';
  const extra=value(t.damage)===null?'':'Dano '+t.damage.toLocaleString('pt-BR')+(value(t.assists)===null?'':' · Assistências '+t.assists.toLocaleString('pt-BR'));
  const stages=[stage({...t,position:qualifierPosition},'classificatoria','Classificatória')];stages[0].status=extra;
  if(repRow)stages.push(stage(repRow,'repescagem','Repescagem'));
  if(finRow)stages.push({...stage(finRow,'final','Grande final'),champion});
  const onlyQualifier=stages.length===1,roster=new Map;
  for(const [index,list] of [second.players,repRow?rep.players:[],finRow?fin.players:[]].entries())for(const p of list||[]){
   if(p.teamId!==t.id)continue;const k=p.uid?String(p.uid):norm(p.name),old=roster.get(k);
   roster.set(k,old?{...old,kills:old.kills+p.kills,matches:old.matches+p.matches,damage:null,assists:null}:{...p,source:p,damage:index?null:p.damage,assists:index?null:p.assists});
  }
  const days=(second.days||[]).filter(d=>d.rows.some(x=>x.teamId===t.id)).map(d=>({day:d.day,date:d.date,maps:d.maps,drops:d.rows.find(x=>x.teamId===t.id).drops}));
  if(repRow?.drops)days.push({label:'Repescagem',date:rep.date,drops:repRow.drops});
  let offset=0;if(finRow?.drops)for(const d of fin.days||[]){const drops=finRow.drops.slice(offset,offset+d.matches);offset+=d.matches;if(drops.length)days.push({label:'Final · Dia '+d.day,date:d.date,drops})}
  return {name:'LAFF 2026 S2',stages,players:[...roster.values()].map(p=>player(p,t)),position,place:position+'º'+suffix,champion,finished,current:true,updatedAt:finished?fin.date:second.updatedAt,statsCoverage:second.statsCoverage,
   totals:{points:sum(stages,'points'),kills:sum(stages,'kills'),matches:sum(stages,'matches'),booyahs:sum(stages,'booyahs'),damage:onlyQualifier?value(t.damage):null,assists:onlyQualifier?value(t.assists):null},days};
 }
 function season(team,edition){
  if(edition==='laff2'&&team.current)return secondSeason(team.current);
  if(edition==='laff'&&team.old){const name=team.old.team||team.old.equipe,stages=[['classificatoria','Classificatória',q],['repescagem','Repescagem',r],['final','Grande final',f]].flatMap(([id,label,rows])=>rows.filter(x=>same(x.team||x.equipe,name)).map(x=>stage(x,id,label))),last=stages.at(-1),position=last?.id==='repescagem'&&f.length===12?last.position+6:last?.position;return {name:'LAFF 2026 S1',stages,players:oldPlayers.filter(p=>same(p.equipe,name)&&norm(p.jogador)!=='na').map(oldPlayer),position,place:position?position+'º':'—',current:false,totals:{points:sum(stages,'points'),kills:sum(stages,'kills'),matches:sum(stages,'matches'),booyahs:sum(stages,'booyahs'),damage:null,assists:null},days:[]}}
  return null
 }
 const empty=()=>({history:{players:[],staff:[],currentCount:0,formerCount:0},titles:[],results:[]});
 function adaptHistory(d){if(!d)return empty();return {history:{players:d.players||[],staff:d.staff||[]},titles:(d.collectiveTitles||[]).map(t=>({...t,event:t.event,date:t.date||'',type:t.type||'Campeã'})),results:(d.participations||[]).map(t=>({torneio:t.event,data:t.date,place:t.position?t.position+'º':'—',source:t.source,tier:t.tier,kills:t.kills}))}}
 const editionKey=n=>norm(n).replace(/^ffwsbr/,'wb').replace(/^copafreefire/,'copaff');
 function mergeHistory(team,base,archive){
  const h=base||adaptHistory(archive),results=new Map((h.results||[]).map(t=>[editionKey(t.torneio),t])),titles=new Map((h.titles||[]).map(t=>[editionKey(t.event),t]));
  for(const t of adaptHistory(archive).results)if(!results.has(editionKey(t.torneio)))results.set(editionKey(t.torneio),t);
  for(const t of adaptHistory(archive).titles)if(!titles.has(editionKey(t.event)))titles.set(editionKey(t.event),t);
  for(const [ed,source] of [['WB 2026 S1',wb1],['WB 2026 S2',wb2]]){if(!source?.final?.finished&&!source?.finished)continue;const row=source.final?.rows?.find(t=>same(t.team,team.name))||source.classificatoria?.rows?.find(t=>same(t.team,team.name));if(row?.position)results.set(editionKey(ed),{...results.get(editionKey(ed)),torneio:ed,data:source.updatedAt|| (ed.endsWith('S1')?'2026-05-31':'2026-10-11'),place:row.position+'º',tier:'A',url:ed.endsWith('S1')?'/ffws-br-2026-s1/':'/ffws-br-s2/'})}
  const cp=copa?.copa?.standings?.find(t=>same(t.team,team.name));if(cp)results.set(editionKey('Copa FF 2026'),{torneio:'Copa FF 2026',data:'2026-02-22',place:cp.position+'º',tier:'A'});
  const players=new Map;for(const p of [...(archive?.players||[]),...(h.history?.players||[])])players.set(p.id||norm(p.name),{...p,isCurrent:team.current?false:p.isCurrent});
  for(const ed of ['laff','laff2']){const s=season(team,ed);if(!s)continue;results.set(editionKey(s.name),{torneio:s.name,data:s.updatedAt||'2026-06-28',place:s.place,kills:s.totals.kills,tier:'B',url:ed==='laff2'?'/laff-2026-s2/':'/laff-2026-s1/'});if(s.champion||!s.current&&s.position===1)titles.set(editionKey(s.name),{event:s.name,type:'Campeã',date:s.current?s.updatedAt:'2026-06-28',tier:'B',logo:'laff.webp',url:s.current?'/laff-2026-s2/#final':'/laff-2026-s1/'});for(const p of s.players){const prev=players.get(p.id);players.set(p.id,{...p,...prev,id:p.id,name:s.current?p.name:prev?.name||p.name,href:p.href,hasProfile:true,cargo:prev?.cargo||'Jogador',isCurrent:s.current||!team.current&&prev?.isCurrent===true,editions:[...new Set([...(prev?.editions||[]),s.name])]})}}
  const list=[...players.values()].sort((a,b)=>Number(b.isCurrent)-Number(a.isCurrent)||a.name.localeCompare(b.name,'pt-BR'));return {...h,results:[...results.values()],titles:[...titles.values()],history:{...h.history,players:list,staff:h.history?.staff||archive?.staff||[],currentCount:list.filter(p=>p.isCurrent).length,formerCount:list.filter(p=>!p.isCurrent).length}}
 }
 function annual(team,base){const events={...(base?.events||{})};for(const ed of ['laff','laff2']){const s=season(team,ed);if(s)events[s.name]=s.players.map(p=>[p.id,p.name,p.matches,p.kills,p.damage,p.assists])}return {...base,events}}
 return {find,season,mergeHistory,annual,registered};
}
function load(){return pending||=Promise.all(['/laff-2026-s2/data.json','/dados%20laff/classificacao.json','/dados%20laff/repescagem.json','/dados%20laff/final.json','/dados%20laff/abates.json','/team-data/historical-index.json','/laff-2026-s2/player-identities.json','/player-data/routes.json','/player-data/aliases.json','/ffws-br-2026-s1/stages.json','/ffws-br-2026-s2/career-summary.json','/ranking-data/brasil-2026-source.json'].map(p=>get(p).catch(()=>null))).then(v=>build(...v)).catch(()=>{pending=null;return null})}
window.CFF_LAFF_TEAM_PROFILE={build,load,key};
})();