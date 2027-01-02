import './career-team-identities.mjs?v=20261021-team-eras-v1';
import {readCareer,esc,ROLES,STATUSES,tenureCards,careerTrail,personHref,teamHref,periodLabel,orderedTenures,competitionPeriodLabel} from './career-client.mjs?v=20261231-will7';
const loaded=new WeakMap();
function style(){if(document.querySelector('[data-career-style]')||document.querySelector('link[href*="css/careers.css"]'))return;const link=document.createElement('link');link.rel='stylesheet';link.href='/css/careers.css?v=20261231-comissao2';link.dataset.careerStyle='1';document.head.append(link);}
function currentHtml(p){return p.current.length?p.current.map(t=>`<a href="${teamHref(t.teamPageName||t.teamName)}">${esc(t.teamName)}</a><span class="career-current-role"> · ${esc(ROLES[t.role]||t.role)}</span>`).join(' · '):p.availability==='free_agent'?`Sem equipe / F/A${p.freeAgentSince?.date?' · desde '+esc(periodLabel(p.freeAgentSince)):''}`:p.availability==='retired'?'Aposentado':'Vínculo atual a confirmar';}
const trail=p=>careerTrail(p,{resolveLogo:(name,logo,managed)=>managed?logo:window.cffResolveTeamLogo?.(name,logo)||logo||'escudo.webp'});
function hideLegacy(node){if(!node.hidden)node.hidden=true;if(node.dataset.careerHidden!=='1')node.dataset.careerHidden='1';}
const rendered=new WeakMap();
function setHtml(node,html){const previous=rendered.get(node);if(previous?.input===html&&previous.first===node.firstChild&&previous.last===node.lastChild)return;node.innerHTML=html;rendered.set(node,{input:html,first:node.firstChild,last:node.lastChild});}
function competitionDetails(p){const tenures=orderedTenures(p).filter(t=>t.competitions?.length);return tenures.length?`<details class="career-competition-public" data-career-competition-details><summary>Competições por equipe</summary>${tenures.map(t=>`<div><strong>${esc(t.teamName)} · ${esc(ROLES[t.role]||t.role)}</strong><p class="career-participation-chips">${t.competitions.map(c=>`<span>${esc(c.name)}</span>`).join('')}</p></div>`).join('')}</details>`:'';}

const knownImage=value=>{
 const raw=String(value||'').trim();
 if(!raw||raw.startsWith('//')||raw.includes('..'))return 'silhueta.webp';
 if(/^https:\/\//i.test(raw)){try{const u=new URL(raw);if(u.username||u.password)return 'silhueta.webp';return raw;}catch{return 'silhueta.webp';}}
 return /^\/?[a-z\d_ %().\/-]+\.(?:webp|png|jpe?g)(?:\?[a-z\d_=&%.-]+)?$/i.test(raw)?raw:'silhueta.webp';
};
const bioText=p=>[p.realName,p.age?p.age+' anos':''].filter(Boolean).join(' · ');
const careerSocialLinks=person=>{
 const supported={instagram:['Instagram',['instagram.com']],x:['X / Twitter',['x.com','twitter.com']],tiktok:['TikTok',['tiktok.com']],youtube:['YouTube',['youtube.com','youtu.be']],twitch:['Twitch',['twitch.tv']],liquipedia:['Liquipedia',['liquipedia.net']]};
 return Object.entries(supported).map(([key,[label,domains]])=>{
  const raw=person?.social?.[key];if(!raw||typeof raw!=='string')return '';
  let url;try{url=new URL(raw);}catch{return '';}
  if(url.protocol!=='https:'||url.username||url.password||!domains.some(host=>url.hostname===host||url.hostname==='www.'+host||key==='youtube'&&url.hostname==='m.youtube.com'))return '';
  return '<a href="'+esc(url.href)+'" target="_blank" rel="noopener noreferrer nofollow" aria-label="'+esc(label)+' de '+esc(person.name)+'" title="'+esc(label)+'"><img src="/assets/social/'+key+'.webp" width="28" height="28" alt="" aria-hidden="true" decoding="async"></a>';
 }).filter(Boolean).join('');
};
/* Quem já foi jogador e comissão ganha uma aba por função; a mais recente abre primeiro. */
const isStaffRole=role=>!!role&&role!=='player';
const roleKey=role=>isStaffRole(role)?'staff':'player';
const plainKey=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const chosenRole=new WeakMap(),roleClicks=new WeakSet();
function tenureEnd(t){
 const years=text=>String(text||'').match(/\b20\d{2}\b/)?.[0]||'';
 return [t.end?.date,t.start?.date,years(t.end?.edition),years(t.start?.edition),...(t.competitions||[]).map(c=>c.period?.endDate||String(c.period?.year||'')||years(c.name))].filter(Boolean).sort().at(-1)||'';
}
export function careerRoles(p,profile=null){
 const rows=orderedTenures(p),of=role=>rows.filter(t=>roleKey(t.role)===role),staff=of('staff'),player=of('player');
 const editions=profile?window.CFF_PLAYER_YEAR_HISTORY?.collect(profile)||[]:[];
 if(!staff.length||!player.length&&!editions.length)return null;
 const active=new Set((p.current||[]).map(t=>t.id)),current=rows.filter(t=>active.has(t.id)).at(-1);
 let latest=current&&roleKey(current.role);
 if(!latest){
  const staffEnd=staff.map(tenureEnd).sort().at(-1),playerEnd=[...player.map(tenureEnd),...editions.map(r=>String(r.year||''))].sort().at(-1)||'';
  // A year alone does not say which came first inside that year: the registered order decides.
  const a=staffEnd.slice(0,4),b=playerEnd.slice(0,4);
  latest=a!==b?(a>b?'staff':'player'):roleKey(rows.at(-1).role);
 }
 const labels=[...new Set(staff.map(t=>t.role))];
 const label=labels.some(r=>/coach/.test(r))?'Coach':labels.length===1&&labels[0]!=='other'?ROLES[labels[0]]||'Comissão técnica':'Comissão técnica';
 const lastTeam=list=>list.at(-1)?.teamName||'';
 const tabs=[{id:'staff',label,team:lastTeam(staff)},{id:'player',label:'Jogador',team:lastTeam(player)}];
 if(latest==='player')tabs.reverse();
 return {latest,tabs};
}
function roleView(p,role,latest){
 const keep=t=>roleKey(t.role)===role;
 return {...p,tenures:(p.tenures||[]).filter(keep),current:(p.current||[]).filter(keep),availability:role===latest?p.availability:'unknown',careerRole:role,whole:p};
}
function roleTabs(roles,role){return `<nav class="career-role-tabs" data-career-role-tabs aria-label="Função na carreira">${roles.tabs.map(t=>`<button type="button" data-career-role-tab="${t.id}" aria-pressed="${t.id===role}"><strong>${esc(t.label)}</strong>${t.team?`<small>${esc(t.team)}</small>`:''}</button>`).join('')}</nav>`;}
function bindRoleTabs(root,redraw){
 if(roleClicks.has(root))return;roleClicks.add(root);
 root.addEventListener('cff:titles',redraw);
 root.addEventListener('click',event=>{
  const button=event.target.closest('[data-career-role-tab]');if(!button)return;
  const role=button.dataset.careerRoleTab;chosenRole.set(root,{key:loaded.get(root)?.key,role});redraw();
  root.querySelector(`[data-career-role-tab="${role}"]`)?.focus({preventScroll:true});
 });
}
const selectedRole=(root,roles)=>{const saved=chosenRole.get(root);return saved&&saved.key===loaded.get(root)?.key?saved.role:roles.latest;};
/* Title sheets mark coaches only sometimes; otherwise the registered passage in that team decides. */
export function titleRole(title,p){
 if(/coach|t[eé]cnic|analist|manager|treinador/i.test(title.type||''))return 'staff';
 if(title.kind==='Individual')return 'player';
 const team=plainKey(title.team),rows=(p.tenures||[]).filter(t=>!t.deleted&&team&&plainKey(t.teamName)===team);
 const event=v=>plainKey(v).replace(/^ffwsbr(?:asil)?/,'wb');
 const exact=rows.filter(t=>(t.competitions||[]).some(c=>event(c.name)===event(title.event)));
 const roles=new Set((exact.length?exact:rows).map(t=>roleKey(t.role)));
 return roles.has('staff')&&!roles.has('player')?'staff':'player';
}
function filterTitles(root,p,role){
 const cards=[...root.querySelectorAll('.trophy-card[data-title-kind]')],section=root.querySelector('#profile-trophies-section');
 if(!cards.length){if(section)delete section.dataset.careerRoleEmpty;return;}
 const count={Coletivo:0,Individual:0};
 for(const card of cards){const d=card.dataset,show=!role||titleRole({kind:d.titleKind,type:d.titleType,team:d.titleTeam,event:d.titleEvent},p)===role;card.hidden=!show;if(show)count[d.titleKind]++;}
 root.querySelectorAll('.trophy-year').forEach(year=>{year.hidden=!year.querySelector('.trophy-card:not([hidden])');});
 if(section){if(count.Coletivo+count.Individual)delete section.dataset.careerRoleEmpty;else section.dataset.careerRoleEmpty='1';}
 for(const [selector,value] of [['[data-title-collective] strong',count.Coletivo],['[data-title-individual] strong',count.Individual]])root.querySelectorAll(selector).forEach(node=>{if(node.textContent!==String(value))node.textContent=String(value);});
}
function applyRoleTabs(root,p,roles,role){
 let holder=root.querySelector(':scope>[data-career-role-holder]');
 if(!roles){holder?.remove();if(root.dataset.careerRole){delete root.dataset.careerRole;filterTitles(root,p,'');}return;}
 if(!holder){holder=document.createElement('div');holder.dataset.careerRoleHolder='1';root.prepend(holder);}
 setHtml(holder,roleTabs(roles,role));
 if(root.dataset.careerRole!==role)root.dataset.careerRole=role;
 root.dataset.careerRoleLatest=String(role===roles.latest);
 filterTitles(root,p,role);
}
/* The S2 staff import keeps the edition only as the entry label; it is a registered participation. */
function withRegisteredStaffEdition(p){
 if(verifiedStaffCache.has(p))return verifiedStaffCache.get(p);
 const missing=t=>/\/Brazil\/2026\/Split_2$/.test(t.source||'')&&isStaffRole(t.role)&&t.competitionMode==='records'&&!t.competitions?.length&&t.start?.edition==='WB 2026 S2';
 const result=(p.tenures||[]).some(missing)?{...p,tenures:p.tenures.map(t=>missing(t)?{...t,competitions:[{id:'ffwsbr2026s2',name:'FFWS BR 2026 S2',family:'FFWS_BR',period:{year:2026,startDate:'2026-08-01',endDate:'2026-10-11'},source:'site'}]}:t)}:p;
 verifiedStaffCache.set(p,result);return result;
}
const verifiedStaffCache=new WeakMap();
/* Série B, Acesso and other archived editions are not in the central register: they join the passage in the same team and role. */
const archiveTeam=name=>{const id=plainKey(name).replace(/(?:esports?|gaming)$/,'');return id==='teamone'?'t1':id;};
function archiveCompetition(r){
 const position=Number(String(r.result||'').match(/^(\d+)º/)?.[1])||null,year=Number(r.year)||null,champion=position===1&&/^lbff-serie-b-/.test(r.eventId);
 return {id:r.eventId,name:r.edition,family:/^LBFF|^Acesso/i.test(r.edition)?'LBFF':'OUTROS',period:year?{year}:{},source:'site',result:r.result,
  event:position?{id:r.eventId,name:r.edition,year,stages:[{label:'Colocação da equipe',finished:true,position,champion,isFinal:champion}]}:null};
}
export function withArchiveRows(p,rows=[]){
 if(!rows.length)return p;
 const tenures=(p.tenures||[]).map(t=>({...t,competitions:[...(t.competitions||[])]}));let added=false;
 for(const r of rows){
  const role=r.role||'player',kind=roleKey(role),same=tenures.filter(t=>!t.deleted&&roleKey(t.role)===kind);
  if(same.some(t=>t.competitions.some(c=>c.id===r.eventId||plainKey(c.name)===plainKey(r.edition))))continue;
  let tenure=same.find(t=>archiveTeam(t.teamName)===archiveTeam(r.team));
  if(!tenure){const known=tenures.find(t=>archiveTeam(t.teamName)===archiveTeam(r.team));tenure={...(known?.logo?{logo:known.logo,logoManaged:known.logoManaged}:{}),id:'archive-'+kind+'-'+archiveTeam(r.team),teamName:r.team,teamPageName:r.team,role,status:'ended',start:{},end:{},competitions:[]};tenures.push(tenure);}
  tenure.competitions.push(archiveCompetition(r));added=true;
 }
 return added?{...p,tenures}:p;
}
/* The career page has no player profile behind it, so it reads the archived editions itself. */
async function loadArchive(){
 try{const response=await fetch('/player-data/archive-participations.json?v=20261231-will7',{signal:AbortSignal.timeout(6000)});return response.ok?(await response.json()).players||{}:{};}catch{return {};}
}
function careerPageRows(p,rows=[]){
 // Athletes already registered centrally keep that history; the statistics page lists the rest.
 const athlete=(p.tenures||[]).some(t=>!t.deleted&&!isStaffRole(t.role));
 return rows.filter(r=>isStaffRole(r.role)||!athlete);
}
const plurality=(count,singular,plural)=>count===1?singular:plural;
function standalonePerson(p){
 const whole=p.whole||p;
 const all=orderedTenures(p,{newestFirst:true});
 const current=new Set((p.current||[]).map(t=>t.id)),teams=new Set(all.map(t=>t.teamId||t.teamName));
 const editions=new Set(all.flatMap(t=>(t.competitions||[]).map(c=>c.id||c.name)));
 const staff=all.some(t=>t.role&&t.role!=='player');
 const role=ROLES[p.current?.[0]?.role||(p.careerRole==='player'?'player':all[0]?.role)||p.defaultRole]||(p.kind==='staff'?'Comissão técnica':'Jogador');
 const status=whole.availability==='free_agent'?'Sem equipe / F/A':whole.availability==='retired'?'Aposentado':p.current?.length?p.current.map(t=>t.teamName).join(' · '):whole.current?.length?'Hoje: '+whole.current.map(t=>t.teamName+' · '+(ROLES[t.role]||t.role)).join(' · '):'Equipe a confirmar';
 const eyebrow=p.careerRole==='player'?'CARREIRA DE JOGADOR':p.careerRole==='staff'||p.kind==='staff'?'COMISSÃO TÉCNICA':'CARREIRA PROFISSIONAL';
 const statsLink=all.some(t=>t.role==='player')&&!/^(?:person|staff)-/.test(p.id)?`<p class="career-pro-stats-link"><a href="/jogador.html?id=${encodeURIComponent(p.id)}">Estatísticas da carreira como jogador ↗</a></p>`:'';
 const present=all.map(t=>{
  const active=current.has(t.id),team=t.teamName||'Equipe a confirmar';
  const logo=knownImage(t.logoManaged?t.logo:window.cffResolveTeamLogo?.(team,t.logo)||t.logo||'escudo.webp');
  const comps=t.competitions||[],dates=[t.start?.date&&'Entrada: '+periodLabel({date:t.start.date}),t.end?.date&&'Saída: '+periodLabel({date:t.end.date})].filter(Boolean);
  return `<details class="career-pro-tenure" data-career-passage="${esc(t.id||'')}"><summary class="career-pro-tenure-head"><div class="career-pro-team-identity"><span class="career-pro-team-logo"><img src="${esc(logo)}" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='/escudo.webp'"></span><span><strong>${esc(team)}</strong><small>${esc(ROLES[t.role]||t.role)}${dates.length?' · '+esc(dates.join(' → ')):''}</small></span></div><span class="career-pro-tenure-status${active?' is-active':''}">${active?'Atual':`${comps.length} ${plurality(comps.length,'edição','edições')}`}</span><span class="career-disclosure" aria-hidden="true"></span></summary><div class="career-passage-body">${competitionPeriodLabel(t)?'<p class="career-pro-muted">'+esc(competitionPeriodLabel(t))+'. Esse período não confirma datas de contrato.</p>':!dates.length?'<p class="career-pro-muted">Datas de entrada e saída ainda não cadastradas.</p>':''}${comps.length?`<div class="career-pro-competitions">${comps.map(c=>`<span>${esc(c.name)}</span>`).join('')}</div>`:'<p class="career-pro-muted">Competições ainda não vinculadas.</p>'}${t.notes?`<p class="career-pro-notes">${esc(t.notes)}</p>`:''}<a class="career-results-team-link" href="${teamHref(t.teamPageName||team)}">Ver equipe ↗</a>${t.sourceUrl?`<a class="career-results-team-link" href="${esc(t.sourceUrl)}" target="_blank" rel="noopener noreferrer">Fonte do registro ↗</a>`:''}</div></details>`;
 }).join('');
 const latest=all.filter(t=>t.competitions?.length).slice(0,2);
 const socialLinks=careerSocialLinks(p);
 return `<div class="career-pro-profile${p.kind==='staff'?' is-staff':''}">
 <section class="career-pro-hero" aria-label="Identificação de ${esc(p.name)}"><div class="career-pro-portrait"><img src="${esc(knownImage((p.photo&&p.photo!=='silhueta.webp'?p.photo:(staff||p.careerRole?window.cffCoachPhoto?.(p.name,p.photo):p.photo))||p.photo))}" alt="Foto de ${esc(p.name)}" onerror="this.onerror=null;this.src='/silhueta.webp'" decoding="async"></div><div class="career-pro-heading"><span class="career-pro-eyebrow">${eyebrow}</span><h1>${esc(p.name)}</h1>${bioText(p)?`<p class="career-pro-bio">${esc(bioText(p))}</p>`:''}<p class="career-pro-role">${esc(role)}</p>${p.playerRetired?'<span class="career-pro-ex-player">Ex-jogador</span>':''}<span class="career-pro-availability"><span aria-hidden="true"></span>${esc(status)}</span>${p.availability==='free_agent'&&p.freeAgentSince?.date?`<p class="career-pro-since">Desde ${esc(periodLabel(p.freeAgentSince))}</p>`:''}${socialLinks?`<div class="career-pro-socials" role="group" aria-label="Redes sociais">${socialLinks}</div>`:''}</div></section>
 <nav class="career-profile-tabs" role="tablist" aria-label="Dados do perfil">${[['overview','Resumo'],['career','Carreira'],...(staff?[['competitions','Competições'],['awards','Conquistas']]:[])].map(([id,label],i)=>`<button type="button" role="tab" id="career-tab-${id}" aria-controls="career-panel-${id}" aria-selected="${i===0}" tabindex="${i===0?0:-1}" data-profile-tab="${id}">${label}</button>`).join('')}</nav>
 <section id="career-panel-overview" role="tabpanel" aria-labelledby="career-tab-overview" data-profile-panel="overview"><section class="career-pro-metrics" aria-label="Histórico completo"><div><strong>${teams.size}</strong><span>Equipes</span></div><div><strong>${all.length}</strong><span>Passagens</span></div><div><strong>${editions.size}</strong><span>Edições vinculadas</span></div></section><section class="career-pro-history"><div class="career-pro-section-title"><div><span class="career-pro-eyebrow">TRAJETÓRIA</span><h2>Passagens por equipes</h2></div></div><div class="career-trail">${trail(p)}</div></section>${latest.length?`<section class="career-overview-editions"><div class="career-pro-section-title"><h2>Competições registradas</h2>${staff?'<button type="button" data-open-profile-tab="competitions">Ver resultados ↗</button>':''}</div>${latest.map(t=>`<div class="career-overview-row"><strong>${esc(t.teamName)}</strong><span>${t.competitions.slice(-3).map(c=>esc(c.name)).join(' · ')}${t.competitions.length>3?` · +${t.competitions.length-3}`:''}</span></div>`).join('')}</section>`:'<p class="career-pro-muted">O histórico será completado conforme as participações forem vinculadas.</p>'}${p.careerRole==='player'?statsLink:''}</section>
 <section id="career-panel-career" role="tabpanel" aria-labelledby="career-tab-career" data-profile-panel="career" hidden><div class="career-pro-section-title"><h2>Histórico de equipes</h2><span>Mais recente primeiro</span></div>${present||'<p class="career-pro-empty">Nenhuma passagem cadastrada.</p>'}${statsLink}</section>
 ${staff?['competitions','awards'].map(id=>`<section id="career-panel-${id}" role="tabpanel" aria-labelledby="career-tab-${id}" data-profile-panel="${id}" hidden><div class="career-pro-section-title"><div><span class="career-pro-eyebrow">COMISSÃO TÉCNICA</span><h2>${id==='awards'?'Conquistas e finais':'Resultados por competição'}</h2></div></div><div class="career-results career-results-tab" data-career-results="${id}"><div data-career-results-body></div></div></section>`).join(''):''}
 </div>`;
}
const profileBindings=new WeakMap();
function bindProfileTabs(root,p){
 if(profileBindings.get(root)===root.firstChild)return;profileBindings.set(root,root.firstChild);
 const choose=async id=>{
  const tabs=[...root.querySelectorAll('[data-profile-tab]')];
  if(!tabs.some(t=>t.dataset.profileTab===id))return;
  for(const tab of tabs){const active=tab.dataset.profileTab===id;tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;}
  root.querySelectorAll('[data-profile-panel]').forEach(panel=>{panel.hidden=panel.dataset.profilePanel!==id;});
  if(!['competitions','awards'].includes(id))return;
  const panel=root.querySelector(`[data-career-results="${id}"]`);
  panel.querySelector('[data-career-results-body]').innerHTML||= '<p role="status">Carregando resultados…</p>';
  try{const module=await import('./career-results.mjs?v=20261231-coach1');if(panel.isConnected)await module.mountCoachResults(panel,p,{awards:id==='awards'});}
  catch{panel.querySelector('[data-career-results-body]').innerHTML='<p>Não foi possível carregar os resultados.</p><button type="button" data-open-profile-tab="'+id+'">Tentar novamente</button>';}
 };
 root.onclick=event=>{const button=event.target.closest('[data-profile-tab],[data-open-profile-tab]');if(button)choose(button.dataset.profileTab||button.dataset.openProfileTab);};
 root.onkeydown=event=>{if(!event.target.matches('[data-profile-tab]')||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const tabs=[...root.querySelectorAll('[data-profile-tab]')],at=tabs.indexOf(event.target),next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(at+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;tabs[next].focus();choose(tabs[next].dataset.profileTab);};
}
const resultPanels=new WeakMap();
function attachCoachResults(root,p,standalone){
 const hasStaff=(p.tenures||[]).some(t=>!t.deleted&&t.role&&t.role!=='player');
 let panel=root.querySelector('[data-career-results]');
 if(!hasStaff){panel?.remove();return;}
 const signature=JSON.stringify([p.id,p.tenures]);
 if(panel&&resultPanels.get(panel)===signature)return;
 panel?.remove();panel=document.createElement('details');panel.className='career-results';panel.dataset.careerResults='1';
 panel.innerHTML='<summary><span><small>COMISSÃO TÉCNICA</small><strong>Resultados por split</strong></span><span class="career-results-open-label">Ver resultados <span aria-hidden="true">⌄</span></span></summary><div data-career-results-body></div>';
 resultPanels.set(panel,signature);
 if(standalone){const anchor=root.querySelector('.career-pro-history');anchor.after(panel);}else root.append(panel);
 panel.addEventListener('toggle',async()=>{
  if(!panel.open||panel.dataset.loading==='1')return;panel.dataset.loading='1';
  try{const module=await import('./career-results.mjs?v=20261231-coach1');if(panel.isConnected)await module.mountCoachResults(panel,p);}
  catch{delete panel.dataset.loading;panel.querySelector('[data-career-results-body]').textContent='Resultados indisponíveis. Feche e abra esta seção para tentar novamente.';}
 });
}
/* /jogador.html shows the staff career with the same sections as the player career. */
const coachTitleRoots=new WeakSet();
function attachCoachProfile(root,p,role){
 const staff=(p.tenures||[]).some(t=>!t.deleted&&isStaffRole(t.role));let panel=root.querySelector(':scope>[data-coach-profile]');
 if(!staff){panel?.remove();root.querySelectorAll('[data-coach-stat]').forEach(node=>node.remove());return;}
 const signature=JSON.stringify([p.id,p.tenures]);
 if(!panel||resultPanels.get(panel)!==signature){
  panel?.remove();panel=document.createElement('div');panel.dataset.coachProfile='1';
  panel.innerHTML='<nav class="pi-profile-nav perfil-abas" aria-label="Seções da comissão técnica"><a href="#coach-career" aria-current="location">Carreira</a></nav><section class="profile-section" id="coach-career"><div class="profile-section-head"><h2>Carreira</h2></div><div data-coach-career><p role="status">Carregando os campeonatos…</p></div></section>';
  resultPanels.set(panel,signature);
 }
 const anchor=root.querySelector(':scope>.pi-profile-nav')||root.querySelector(':scope>.profile-hero');
 if(anchor?anchor.nextElementSibling!==panel:panel.parentNode!==root)anchor?anchor.after(panel):root.append(panel);
 if(!coachTitleRoots.has(root)){coachTitleRoots.add(root);root.addEventListener('cff:titles',()=>{const entry=loaded.get(root);if(entry?.person&&!root.dataset.careerRole)applyPerson(root,entry.person);});}
 if(role==='player')return;
 const titles=[...root.querySelectorAll('.trophy-card[data-title-kind="Coletivo"]:not([hidden])')].map(card=>({event:card.dataset.titleEvent,team:card.dataset.titleTeam,date:(card.textContent.match(/(\d{2})\/(\d{2})\/(20\d{2})/)||[]).slice(1).reverse().join('-')}));
 import('./career-results.mjs?v=20261231-coach1').then(module=>module.mountCoachProfile(panel,p,{titles})).catch(()=>{const body=panel.querySelector('[data-coach-career]');if(body)body.textContent='Resultados indisponíveis. Recarregue a página para tentar novamente.';});
}
// Verified historical corrections; never write back to the career API or replace current roster status.
// Proxx7: https://liquipedia.net/freefire/Proxx7 ; https://liquipedia.net/freefire/Fluxo_W7M
const verifiedCareerCache=new WeakMap();
function correctedPublicCareer(p){
 const key=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
 if(verifiedCareerCache.has(p))return verifiedCareerCache.get(p);
 // The imported INTZ row belongs to Soaress (LBFF 1), a different player. A dated row is a real edit and stays.
 if(p.id==='soares'){
  const corrected={...p,tenures:(p.tenures||[]).filter(t=>!(key(t.teamName)==='intz'&&t.status==='unverified'&&!t.start?.date))};
  verifiedCareerCache.set(p,corrected);return corrected;
 }
 if(key(p.name)!=='proxx7')return p;
 const known=[
  ['stars-horizon','Stars Horizon','2022-02-08','2022-06-18',/starshorizon/],
  ['b4-esports','B4 eSports','2022-06-18','2022-11-10',/^b4/],
  ['pain-gaming','paiN Gaming','2023-04-05','2023-09-01',/^pain/],
  ['keyd-stars','Keyd Stars','2024-01-23','2024-02-24',/keyd/],
  ['miners','Miners.gg','2024-02-24','2025-01-30',/miners/],
  ['fluxo-w7m','Fluxo W7M','2025-01-31','',/^fluxo/]
 ];
 const tenures=(p.tenures||[]).map(t=>({...t})),current=(p.current||[]).map(t=>({...t}));
 for(const [slug,name,start,end,pattern] of known){
  const candidates=tenures.filter(t=>!t.deleted&&(!t.role||t.role==='player')&&pattern.test(key(t.teamName)));
  const row=candidates.find(t=>t.start?.date===start)||candidates.find(t=>!t.start?.date)||candidates[0];
  if(row){
   row.start={...row.start,date:start,certainty:'confirmed',source:'https://liquipedia.net/freefire/Proxx7'};
   if(end)row.end={...row.end,date:end,certainty:'confirmed',source:'https://liquipedia.net/freefire/Proxx7'};
   if(end)row.status='ended';
   const active=current.find(t=>t.id===row.id);if(active)active.start=row.start;
  }else if(end){
   tenures.push({id:'verified-proxx7-'+slug,teamName:name,teamPageName:name,role:'player',status:'ended',start:{date:start,certainty:'confirmed'},end:{date:end,certainty:'confirmed'},competitions:[]});
  }
 }
 const corrected={...p,tenures,current};verifiedCareerCache.set(p,corrected);return corrected;
}
function applyProfileSocialLinks(root,p){
 const header=root.querySelector('.profile-identity,.cff-player-hero-content,.player-profile-header');
 let group=root.querySelector('[data-career-socials]');
 const links=careerSocialLinks(p);
 if(!header||!links){group?.remove();return;}
 if(!group){
  group=document.createElement('div');group.dataset.careerSocials='1';group.className='career-pro-socials career-profile-socials';group.setAttribute('role','group');group.setAttribute('aria-label','Redes sociais');
 }
 // Keep the links directly below the current affiliation / former-player status.
 const current=root.querySelector('[data-career-current]');
 const peers=header.querySelector('.profile-teammates,[data-career-teammates]');
 if(current?.parentNode===header){
  if(current.nextElementSibling!==group)current.after(group);
 }else if(peers?.parentNode===header){
  if(peers.previousElementSibling!==group)peers.before(group);
 }else if(group.parentNode!==header||header.lastElementChild!==group)header.append(group);
 setHtml(group,links);
}
export function careerProfilePhoto(p){
 const savedPhoto=String(p?.photo||'').trim();
 if(!savedPhoto||/(?:^|\/)silhueta\.webp$/i.test(savedPhoto))return '';
 return (/^(?:https:\/\/|\/[^/])/.test(savedPhoto)||/^[\w .%/-]+\.(?:webp|png|jpe?g|avif)$/i.test(savedPhoto))?new URL(savedPhoto,location.origin+'/').href:'';
}
export function prefetchPersonCareer(query){return readCareer('person',query);}
// Store only public visual metadata, never HTML, statistics or image bytes.
const HERO_CACHE_KEY='cff:player-hero:v1',HERO_CACHE_TTL=86400000,HERO_CACHE_LIMIT=40;
function heroCacheEntries(){try{const data=JSON.parse(localStorage.getItem(HERO_CACHE_KEY)||'{}');return data&&typeof data==='object'&&!Array.isArray(data)?data:{}}catch{return {}}}
export function readPlayerHeroCache(id,now=Date.now()){
 const entry=Object.hasOwn(heroCacheEntries(),id)?heroCacheEntries()[id]:null;
 return entry&&entry.id===id&&Number.isFinite(entry.at)&&entry.at<=now&&now-entry.at<HERO_CACHE_TTL&&entry.person?.id===id?entry.person:null;
}
export function savePlayerHeroCache(id,p,now=Date.now()){
 if(!id||!p||!Array.isArray(p.current))return;
 const fields=['id','teamName','teamPageName','role','logo'];
 const current=p.current.slice(0,4).map(t=>Object.fromEntries(fields.filter(k=>typeof t[k]==='string').map(k=>[k,t[k].slice(0,1500)])));
 const social=Object.fromEntries(['instagram','x','tiktok','youtube','twitch','liquipedia'].filter(k=>typeof p.social?.[k]==='string').map(k=>[k,p.social[k].slice(0,500)]));
 const person={id,name:String(p.name||'').slice(0,100),realName:String(p.realName||'').slice(0,100),age:Number(p.age)||null,photo:String(p.photo||'').slice(0,1500),managed:!!p.managed,availability:p.availability,playerRetired:!!p.playerRetired,current,social,freeAgentSince:p.freeAgentSince?.date?{date:p.freeAgentSince.date}:undefined};
 try{const entries=heroCacheEntries();entries[id]={id,at:now,person};const kept=Object.entries(entries).filter(([,e])=>e&&Number.isFinite(e.at)&&e.at<=now&&now-e.at<HERO_CACHE_TTL).sort((a,b)=>b[1].at-a[1].at).slice(0,HERO_CACHE_LIMIT);localStorage.setItem(HERO_CACHE_KEY,JSON.stringify(Object.fromEntries(kept)));}catch{}
}

/* Nome completo e idade, logo abaixo do nick. */
function applyBio(root,p){
 const heading=root.querySelector('.profile-name,.cff-player-hero-content h2,#pp-name'),text=bioText(p);let bio=root.querySelector('[data-career-bio]');
 // The edition roster may already show a full name: the register replaces it.
 const old=root.querySelector('[data-profile-fullname]');if(old&&old.hidden!==!!p.realName)old.hidden=!!p.realName;
 if(!heading||!text){bio?.remove();return;}
 if(!bio){bio=document.createElement('p');bio.dataset.careerBio='1';bio.className='career-bio';}
 if(heading.nextElementSibling!==bio)heading.after(bio);
 if(bio.textContent!==text)bio.textContent=text;
}
function applyCareerIdentity(root,p,roles=null,role=''){
 applyBio(root,p);
 if(!p.managed){root.querySelector('[data-career-current]')?.remove();applyProfileSocialLinks(root,p);return null;}
 if(root.dataset.careerManaged!=='1')root.dataset.careerManaged='1';
 const kicker=root.querySelector('.profile-kicker,.cff-player-hero-kicker');const label=roles&&role!==roles.latest?(role==='player'?'CARREIRA DE JOGADOR':'COMISSÃO TÉCNICA'):p.current.length?(p.current.some(t=>t.role!=='player')?'COMISSÃO TÉCNICA':'JOGADOR EM ATIVIDADE'):p.availability==='free_agent'?'SEM EQUIPE / F/A':p.availability==='retired'?'APOSENTADO':'EQUIPE A CONFIRMAR';if(kicker&&kicker.textContent!==label)kicker.textContent=label;
 root.querySelectorAll('.profile-team,.profile-team-logo,.cff-player-hero-team-btn,.cff-player-hero-team-orbit,.cff-rosterless-badge,#pp-team,.profile-teammates:not([data-career-teammates]),#pp-teammates-section').forEach(hideLegacy);
 if(!p.current.length)root.querySelectorAll('.profile-badge').forEach(node=>{if(/^(titular|reserva|capitão|saiu)$/i.test(node.textContent.trim()))hideLegacy(node);});
 let current=root.querySelector('[data-career-current]');if(!current){current=document.createElement('div');current.dataset.careerCurrent='1';current.className='career-inline-current';const header=root.querySelector('.profile-identity,.cff-player-hero-content,.player-profile-header');(header||root).append(current);}setHtml(current,(roles&&role!==roles.latest&&p.current.length?'<span class="career-current-role">Hoje: </span>':'')+currentHtml(p)+(p.playerRetired?'<span class="career-pro-ex-player">Ex-jogador · carreira como atleta encerrada</span>':''));
 applyProfileSocialLinks(root,p);
 return current;
}
export function applyCachedPlayerHero(root,p){
 if(!p||!Array.isArray(p.current))return;
 style();const portrait=root.querySelector('.profile-photo'),photo=careerProfilePhoto(p);
 if(portrait&&photo&&portrait.src!==photo)portrait.src=photo;
 window.CFF_PROFILE_INSIGHTS?.setCareer(p);
 applyCareerIdentity(root,p);
}
/* Junta o cadastro de carreira com o registro da LAFF do perfil. */
export function careerForProfile(p,profile,teammates=[]){
 p=withArchiveRows(withRegisteredStaffEdition(correctedPublicCareer(p)),profile?.staffEditions);if(profile?.laffRegistration&&p.affiliationSource!=='laffRegistration'){const reg=profile.laffRegistration,manual=p.affiliationSource==='manual',manualDate=[p.freeAgentSince?.date,...(p.current||[]).map(t=>t.start?.date)].filter(v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')).sort().at(-1)||new Date(p.affiliationChangedAt||p.lastChangedAt||p.updatedAt||0).toISOString().slice(0,10),keep=(manual&&manualDate>=reg.observedAt)||(!manual&&Number((p.affiliationEdition||'').match(/20\d{2}/)?.[0])>2026);const tenures=[...(p.tenures||[])];for(const c of Object.values(profile.laffCompetitions||{})){const found=tenures.find(t=>t.teamName?.toLowerCase()===c.team.toLowerCase()&&(t.competitions||[]).some(x=>x.name===c.name));if(!found)tenures.push({id:'record-'+c.key,teamName:c.team,teamPageName:c.team,role:'player',status:c.key==='laff-2026-s2'&&!keep?'active':'ended',start:{edition:c.name},end:{},competitions:[{name:c.name}],logo:c.key==='laff-2026-s2'?reg.logo:undefined,order:tenures.length+1})}const current=keep?p.current:tenures.filter(t=>t.teamName?.toLowerCase()===reg.team.toLowerCase()&&(t.competitions||[]).some(c=>c.name==='LAFF 2026 S2')).slice(-1);p={...p,name:profile.name,tenures,current,managed:true,availability:keep?p.availability:'active',teammates:keep?p.teammates:teammates.map(t=>({...t,role:'player'}))};}
 return p;
}
function applyPerson(root,p,{standalone=false}={}){
 const profile=window.CFF_ACTIVE_PLAYER_PROFILE,owner=!standalone&&profile?.id===root.dataset.careerPersonId?profile:null;
 p=careerForProfile(p,owner,window.CFF_ACTIVE_LAFF_TEAMMATES||[]);
 if(standalone)p=withArchiveRows(p,careerPageRows(p,loaded.get(root)?.archive));
 const roles=careerRoles(p,owner),role=roles?selectedRole(root,roles):'',view=roles?roleView(p,role,roles.latest):p;
 if(roles)bindRoleTabs(root,()=>{const entry=loaded.get(root);if(!entry?.person)return;applyPerson(root,entry.person,{standalone});if(standalone)amateurs().then(m=>loaded.get(root)===entry&&m?.mountPerson(root,entry.person,{standalone}));});
 if(standalone){document.title=p.name+' · Carreira | Central Free Fire';setHtml(root,(roles?roleTabs(roles,role):'')+standalonePerson(view));bindProfileTabs(root,view);return;}
 const portrait=root.querySelector('.profile-photo'),savedPhoto=careerProfilePhoto(p)||portrait?.dataset.careerBasePhoto;if(portrait&&savedPhoto&&portrait.src!==savedPhoto)portrait.src=savedPhoto;
 window.CFF_PROFILE_INSIGHTS?.setCareer(p);
 // Preserve the existing section and its position, replacing only the old list.
 root.querySelectorAll('[data-career-person-history]').forEach(node=>node.remove());
 let list=root.querySelector('#profile-team-history,#pp-team-history-container,[data-career-history-list]');
 if(!list){let panel=root.querySelector('[data-career-history-panel]');if(!panel){panel=document.createElement('section');panel.className='profile-section career-compact-section';panel.dataset.careerHistoryPanel='1';panel.innerHTML='<div class="profile-section-head"><h2>Passagens por equipes</h2></div><div data-career-history-list></div>';root.append(panel);}list=panel.querySelector('[data-career-history-list]');}
 if(!list.classList.contains('career-trail'))list.classList.add('career-trail');setHtml(list,trail(view));
 const legacySection=list.closest('.profile-section');for(const node of [list,legacySection])if(node){if(node.hidden)node.hidden=false;if(node.hasAttribute('data-career-hidden'))node.removeAttribute('data-career-hidden');}
 let competitions=root.querySelector('[data-career-competitions-panel]');const competitionHtml=competitionDetails(view);if(competitionHtml){if(!competitions){competitions=document.createElement('div');competitions.dataset.careerCompetitionsPanel='1';list.after(competitions);}setHtml(competitions,competitionHtml);}else competitions?.remove();
 const coachProfile=root.id==='player-root'&&!root.dataset.cardOnly;
 if(!coachProfile)attachCoachResults(root,p,false);
 applyRoleTabs(root,p,roles,role);
 if(coachProfile)attachCoachProfile(root,p,role);
 const current=applyCareerIdentity(root,p,roles,role);
 if(root.id==='player-root'&&root.dataset.careerPersonId)savePlayerHeroCache(root.dataset.careerPersonId,p);
 if(!current)return;
 let teammates=root.querySelector('[data-career-teammates]');const peers=p.current.length?(p.teammates||[]):[];
 if(!peers.length){teammates?.remove();return;}
 if(!teammates){teammates=document.createElement('details');teammates.className='profile-teammates career-teammates';teammates.dataset.careerTeammates='1';const slot=root.querySelector('[data-perfil-elenco]');if(slot)slot.append(teammates);else (root.querySelector('[data-career-socials]')||current).after(teammates);}
 setHtml(teammates,`<summary><span class="profile-teammates-title">Companheiros atuais</span><small>${peers.length} integrante(s)</small><span class="profile-teammates-toggle"><span class="when-closed">Ver elenco</span><span class="when-open">Recolher</span></span></summary><div class="profile-teammates-grid">${peers.map(t=>`<a class="profile-teammate-card" href="/jogador.html?id=${encodeURIComponent(t.id)}"><img src="${esc(t.photo||'silhueta.webp')}" alt="" loading="lazy" decoding="async"><span><strong>${esc(t.name)}</strong><small>${ROLES[t.role]||esc(t.role)}</small></span></a>`).join('')}</div>`);
}
export async function mountPersonCareer(root,query,{standalone=false,prefetched,cachedVisual=false,archive=null}={}){
 const marker=JSON.stringify(query),last=loaded.get(root);if(last?.key===marker){if(last.person&&root.isConnected){applyPerson(root,last.person,{standalone});amateurs().then(m=>loaded.get(root)===last&&m?.mountPerson(root,last.person,{standalone}));}return;}
 const entry={key:marker};loaded.set(root,entry);
 if(standalone&&document.body.classList.contains('career-public-page')){
  // Staff open in the same page as the players; only register-only players stay here.
  const known=await readCareer('person',query).catch(()=>null);
  if((known?.person?.tenures||[]).some(t=>!t.deleted&&isStaffRole(t.role))){location.replace('/jogador.html?id='+encodeURIComponent(known.person.id));return;}
 }
 if(!cachedVisual){root.querySelectorAll('[data-career-hidden]').forEach(node=>{node.hidden=false;node.removeAttribute('data-career-hidden');});root.querySelectorAll('[data-career-current],[data-career-teammates],[data-career-socials],[data-career-bio]').forEach(node=>node.remove());delete root.dataset.careerManaged;}
 try{
  // A ready response is applied synchronously, before the first paint.
  const result=prefetched?.person?prefetched:prefetched?await prefetched:(await Promise.all([readCareer('person',query),window.cffLoadTeamLogoMap?.().catch(()=>null)]))[0];
  if(loaded.get(root)!==entry||!root.isConnected)return;style();entry.person=result.person;
  if(archive){entry.archive=(await archive)[result.person.id]||[];if(loaded.get(root)!==entry||!root.isConnected)return;}
  if(cachedVisual){root.querySelectorAll('[data-career-hidden]').forEach(node=>{node.hidden=false;node.removeAttribute('data-career-hidden');});delete root.dataset.careerManaged;}
  applyPerson(root,result.person,{standalone});amateurs().then(m=>loaded.get(root)===entry&&m?.mountPerson(root,result.person,{standalone}));
 }
 catch(error){if(standalone&&loaded.get(root)===entry)root.innerHTML=`<section class="career-empty"><h1>Histórico indisponível</h1><p>${esc(error.message)}</p><button type="button" data-career-retry>Tentar novamente</button></section>`;root.querySelector('[data-career-retry]')?.addEventListener('click',()=>{loaded.delete(root);mountPersonCareer(root,query,{standalone});});}
}

const STAFF_S2_URL='/player-data/staff/wb-2026-s2-public.json?v=20261017-staff-s2-v1';
function canonicalStaffTeam(name){
 const key=String(name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
 return ({loud:'loudsnickers',fluxo:'fluxow7m',alpha7esports:'alpha7',afgesports:'afrogames',loopssports:'loops',civissports:'civis'})[key]||key;
}
async function staffRosterFallback(team){
 try{
  const response=await fetch(STAFF_S2_URL,{cache:'force-cache'});
  if(!response.ok)throw Error('Cadastro do campeonato indisponível');
  const data=await response.json();
  const entries=(data.people||[]).filter(p=>canonicalStaffTeam(p.team)===canonicalStaffTeam(team));
  if(!entries.length)return '';
  const rows=entries.map(p=>'<div class="career-staff-fallback-row"><span class="career-staff-fallback-name">'+esc(p.name)+'</span><span>'+esc(ROLES[p.role]||p.role)+'</span></div>').join('');
  return '<section class="career-staff-tournament-fallback" data-staff-s2-public><h3>Comissão registrada · WB 2026 S2</h3><p class="career-hint">Lista histórica do campeonato. Não confirma vínculo atual nem reverte saídas ou transferências registradas no painel.</p>'+rows+'<p class="career-hint"><a href="'+esc(data.source)+'" target="_blank" rel="noopener noreferrer">Fonte: participantes da FFWS BR 2026 S2 ↗</a></p></section>';
 }catch{return '';}
}
// Players open the statistics profile; staff and hand-made records only have the career page.
const memberHref=t=>t.role==='player'&&!/^person-/.test(t.personId)?'/jogador.html?id='+encodeURIComponent(t.personId):personHref(t.personId);
function teamMemberCard(t){
 const active=t.isCurrent??['active','loan','substitute'].includes(t.status),status=t.status==='unverified'?'A confirmar':active?'Na equipe':'Passagem encerrada',photo=t.photo&&!/silhueta\.webp$/.test(t.photo)?t.photoThumb||t.photo:(t.role==='player'?window.cffResolvePlayerPhoto?.(t.name,t.photo):window.cffCoachPhoto?.(t.name,t.photo))||t.photo||'/silhueta.webp';
 const date=boundary=>boundary?.date||boundary?.edition?periodLabel(boundary):'',start=date(t.start),end=date(t.end);
 const period=[start?'Desde '+start:'',end?'Até '+end:active?'Atual':''].filter(Boolean).join(' · ');
 return `<a class="career-member-card${active?' is-current':''}" href="${memberHref(t)}"><img src="${esc(photo)}" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='/silhueta.webp'"><span class="career-member-info"><strong>${esc(t.name)}</strong><span>${esc(ROLES[t.role]||t.role||'Comissão')}</span><small>${esc(period||'Período a confirmar')}</small></span><span class="career-member-status${active?' is-current':''}">${status}</span><span class="career-member-arrow" aria-hidden="true">›</span></a>`;
}
function teamMemberGroups(entries){return [['Jogadores',entries.filter(t=>t.role==='player')],['Comissão técnica',entries.filter(t=>t.role!=='player')]].filter(([,rows])=>rows.length).map(([label,rows])=>`<section class="career-member-group"><h3>${label}<span>${rows.length}</span></h3><div class="career-member-grid">${rows.map(teamMemberCard).join('')}</div></section>`).join('');}
export function mountTeamCareer(root,name,{standalone=false}={}){
 const marker='team:'+name;if(loaded.get(root)?.key===marker)return;const entry={key:marker,scope:'current',offset:0,request:0};loaded.set(root,entry);style();let panel;
 const rosterHeading=root.querySelector('#cff-current-roster h2');if(rosterHeading&&rosterHeading.textContent==='Elenco atual')rosterHeading.textContent='Elenco da WB 2026 S2';
 if(standalone){root.innerHTML=`<h1>${esc(name)}</h1><section class="career-panel career-public" data-career-team></section>`;panel=root.querySelector('[data-career-team]');}
 else{panel=root.querySelector('[data-career-team]');if(!panel){panel=document.createElement('section');panel.className='career-panel career-public';panel.dataset.careerTeam='1';const anchor=root.querySelector('#cff-current-roster')||root.querySelector('#tp-players-cards-container');if(anchor)anchor.after(panel);else root.append(panel);}}
 if(!standalone)amateurs().then(m=>loaded.get(root)===entry&&m?.mountTeam(root,name));
 panel.innerHTML='<h2>Jogadores e comissão</h2><p class="career-hint">Carregando o cadastro da equipe…</p>';
 async function load(){const request=++entry.request;panel.setAttribute('aria-busy','true');try{const data=await readCareer('team',{name,scope:entry.scope,offset:String(entry.offset)});if(loaded.get(root)!==entry||request!==entry.request||!root.isConnected)return;panel.innerHTML=`<div class="career-roster-heading"><div><h2>Jogadores e comissão</h2><p class="career-public-subtitle">${entry.scope==='current'?'Quem está na equipe segundo o cadastro central.':'Entradas e saídas registradas nesta organização.'}</p></div><span class="career-roster-total">${data.total} ${entry.scope==='current'?'vínculos':'passagens'}</span></div><div class="career-scope-buttons" role="group" aria-label="Período do elenco"><button type="button" data-career-scope="current" aria-pressed="${entry.scope==='current'}">Na equipe</button><button type="button" data-career-scope="all" aria-pressed="${entry.scope==='all'}">Todas as passagens</button></div>${teamMemberGroups(data.entries)||'<p class="career-roster-empty">Nenhum integrante confirmado neste filtro. Consulte Todas as passagens para ver os registros anteriores.</p>'}<div class="career-pagination"${data.total<=20?' hidden':''}><button type="button" data-career-page="previous"${data.offset?'':' disabled'}>Anterior</button><span>${data.total?data.offset+1:0}–${data.offset+data.entries.length} de ${data.total}</span><button type="button" data-career-page="next"${data.hasMore?'':' disabled'}>Próxima</button></div>`;
 }catch(error){const roster=root.dataset.laffTeamProfile==='1'?'':await staffRosterFallback(name);if(loaded.get(root)===entry&&request===entry.request)panel.innerHTML=`<h2>Jogadores e comissão</h2><p class="career-hint">Consulta de carreiras temporariamente indisponível.</p>${roster}<button type="button" data-career-team-retry>Tentar novamente</button>`;}finally{if(request===entry.request)panel.removeAttribute('aria-busy');}}
 panel.addEventListener('click',event=>{const scope=event.target.closest('[data-career-scope]'),page=event.target.closest('[data-career-page]');if(scope&&scope.dataset.careerScope!==entry.scope){entry.scope=scope.dataset.careerScope;entry.offset=0;load();}else if(page&&!page.disabled){entry.offset=Math.max(0,entry.offset+(page.dataset.careerPage==='next'?20:-20));load();}else if(event.target.closest('[data-career-team-retry]'))load();});
 if(standalone||!('IntersectionObserver' in window))load();else{const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();load();}},{rootMargin:'200px'});observer.observe(panel);}
}

const amateurs=()=>import('./amateur-tournaments.mjs?v=20261227-liquipedia-v1').catch(()=>null);
function setup(){
 const standalone=document.querySelector('#career-public-root');if(standalone){const params=new URLSearchParams(location.search);if(params.get('team'))location.replace(teamHref(params.get('team')));else if(params.get('id'))mountPersonCareer(standalone,{id:params.get('id')},{standalone:true,archive:loadArchive()});else if(params.get('name'))mountPersonCareer(standalone,{name:params.get('name')},{standalone:true,archive:loadArchive()});else standalone.textContent='Abra uma pessoa ou equipe para consultar o histórico.';return;}
 const specs=[['#player-root','.profile-name','person'],['#player-profile','#pp-name,.cff-player-hero-content h2','person'],['#historical-team-profile','.historical-team-name','team'],['#team-page-root','.cff-team-hero h1','team'],['#team-profile','#tp-name','team']];
 for(const [selector,heading,kind]of specs){const root=document.querySelector(selector);if(!root)continue;let timer;const update=()=>{if(timer)return;timer=setTimeout(()=>{timer=null;if(!root.getClientRects().length||root.dataset.careerBootOwns==='1')return;const name=root.querySelector(heading)?.textContent.trim();if(!name||/^(NOME|NOME DO JOGADOR|Carregando)/i.test(name))return;if(kind==='person')mountPersonCareer(root,{id:selector==='#player-root'?root.dataset.careerPersonId||new URLSearchParams(location.search).get('id')||'':'',name});else{const label=root.querySelector('#cff-current-roster h2');if(label?.textContent==='Elenco atual')label.textContent='Elenco da WB 2026 S2';mountTeamCareer(root,name);}},80);};new MutationObserver(update).observe(root,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class','style']});update();}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});else setup();
