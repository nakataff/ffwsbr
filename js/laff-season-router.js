/* Navigation for the archived edition. The results renderer supplies the panels. */
(()=>{
 'use strict';
 const home='laff-classificatoria',root=document.querySelector('[data-laff-season]');
 const split=root.dataset.laffSeason==='2'?2:1,base='/laff-2026-s'+split+'/';
 const pages=new Map([...root.querySelectorAll('.page')].map(node=>[node.id,node]));
 function show(id){
  pages.forEach((node,key)=>{node.hidden=key!==id;node.classList.toggle('active',key===id)});
  window.CFFCampeonato?.update(id);
 }
 function read(){
  const team=new URL(location.href).searchParams.get('time');
  let id=location.hash.slice(1);
  const alias={classificacao:'laff-classificatoria',abates:'laff-mvp',mvp:'laff-mvp',equipes:'laff-equipes',datas:'laff-datas',stats:'laff-stats',selecoes:'laff-selecoes',diarias:'laff-classificatoria','laff-diarias':'laff-classificatoria',repescagem:'laff-classificatoria',final:'laff-classificatoria'};
  const stage=!id?'final':['repescagem','final'].includes(id)?id:'classificatoria';
  id=alias[id]||id;
  if(id==='laff-team-profile'&&!team||id==='laff-player-profile')id='laff-equipes';
  if(!pages.has(id)||id==='laff-2026-s1')id=home;
  show(id);
  if(id==='laff-team-profile'&&team){location.replace('/equipe.html?'+new URLSearchParams({time:team}));return;}
  else window.renderLAFFPageIfVisible?.();
  if(id===home)window.cffSetLAFFTablePhase?.(stage);
 }
 window.navigate=(id,team)=>{
  if(!pages.has(id)){location.href='/index.html#'+encodeURIComponent(id);return;}
  const url=new URL(location.href);
  if(id==='laff-team-profile'&&team)url.searchParams.set('time',team);else url.searchParams.delete('time');
  url.hash=id;
  if(url.href!==location.href)history.pushState(null,'',url);
  show(id);
 };
 window.cffOpenLAFFTeamInTraditionalProfile=async name=>{location.href='/equipe.html?'+new URLSearchParams({time:name});return true};
 window.openPlayerProfile=(name,team)=>{location.href='/jogador.html?'+new URLSearchParams({jogador:name,time:team||'',...(split===2?{laff:'2'}:{})})};
 window.cffEnsureRoute=async()=>{await window.loadLAFFData();window.renderLAFFPageIfVisible()};
 root.addEventListener('click',e=>{
  const a=e.target.closest('a[href^="#laff-"]');
  if(a)a.href=base+a.getAttribute('href');
 });
 window.addEventListener('popstate',read);
 window.addEventListener('hashchange',read);
 read();
 document.addEventListener('DOMContentLoaded',read,{once:true});
})();
