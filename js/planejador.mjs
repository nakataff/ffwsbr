// Planejador de elencos. Tudo fica salvo só neste aparelho; números e elencos vêm de data/planejador-elencos.json.
import * as C from './planejador-core.mjs?v=20270102-v1';
const DATA='/data/planejador-elencos.json?v=20270102-v1',API='https://cff-camp-notifications.nakataffb4.workers.dev',KEY='cff_planejador_v1',FKEY='cff_planejador_filtro_v1';
const {STATUS,METRICS,CHANCE,norm}=C,$=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const view=$('pe-view'),dialog=$('pe-dialog');
let data,people,plans={},plan,shared=false,ui={view:'sheet',team:'',stats:true,out:true},filter={...C.DEFAULT_FILTER},past=[],future=[],search={q:'',role:'',team:'',min:10,sort:'kq',n:60},moveKind='';

/* ---------- guardar ---------- */
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f;}catch{return f;}};
function store(){
 if(shared)return;plan.at=Date.now();plans[plan.id]=plan;
 try{localStorage.setItem(KEY,JSON.stringify({cur:plan.id,plans}));$('pe-saved').textContent='Salvo neste aparelho';}
 catch{$('pe-saved').textContent='';toast('Não coube na memória do navegador. Baixe um backup em Compartilhar e remova fotos enviadas.');}
}
const storeUI=()=>{try{localStorage.setItem(FKEY,JSON.stringify({filter,ui}));}catch{}};
function change(fn){const before=JSON.stringify(plan),r=fn();if(JSON.stringify(plan)!==before){past.push(before);if(past.length>60)past.shift();future=[];store();}draw();return r;}
function travel(from,to){if(!from.length)return;to.push(JSON.stringify(plan));plan=JSON.parse(from.pop());store();draw();}
const toastBox=$('pe-toast');let toastTimer;
function toast(text,undo=false){const t=toastBox;t.innerHTML='<span>'+esc(text)+'</span>'+(undo?'<button type="button" data-act="undo">Desfazer</button>':'');t.hidden=false;
 // Um diálogo aberto cobre a página: o aviso precisa estar dentro dele para aparecer.
 (dialog.open?dialog:document.body).append(t);clearTimeout(toastTimer);toastTimer=setTimeout(()=>{t.hidden=true;},6000);}

/* ---------- buscas ---------- */
const teamOf=id=>plan.teams.find(t=>t.id===id);
const entry=u=>{for(const t of plan.teams){const p=t.people.find(x=>x.u===u);if(p)return {t,p};}return {};};
const catalog=n=>data.byTeam.get(norm(n));
const logoOf=n=>plan.teams.find(t=>C.sameTeam(t.name,n))?.logo||catalog(n)?.l||'';
const photoOf=p=>p.photo||people.get(p.p)?.p||'';
const rowOf=p=>C.statRow(people.get(p.p),data.comps,filter);
const inPlan=id=>plan.teams.find(t=>t.people.some(p=>p.p===id&&!C.isOut(p)&&STATUS[p.st].kind==='in'));
const roleName=id=>plan.roles.find(r=>r.id===id)?.name||id;
function img(src,cls,alt=''){const [url,focus]=String(src||'').split('#'),m=focus?.match(/^([\d.]+)_([\d.]+)$/);return url?`<img class="${cls}" src="${esc(url)}" alt="${esc(alt)}" loading="lazy" decoding="async"${m?` style="object-position:${m[1]*100}% ${m[2]*100}%"`:''}>`:'';}
const face=(p,cls='pe-face')=>img(photoOf(p),cls).replace('<img ','<img data-name="'+esc(p.name.slice(0,2))+'" ')||`<span class="${cls} pe-initials" aria-hidden="true">${esc(p.name.slice(0,2))}</span>`;
const logo=(t,cls='pe-logo')=>img(t.logo,cls)||`<span class="${cls} pe-wordmark">${esc(t.name)}</span>`;
const pill=p=>`<span class="pe-pill" style="--st:${STATUS[p.st].color}">${esc(STATUS[p.st].label)}${p.chance&&p.st==='rumor'?' · '+esc(CHANCE[p.chance].toLowerCase()):''}</span>`;
// Posição do jogador entre os brasileiros da mesma função, no mesmo filtro.
let scaleCache=new Map;
function level(role,key,value){
 if(value===null)return null;const k=role+key;let list=scaleCache.get(k);
 if(!list){const min=10;list=data.people.filter(p=>!p.c&&!p.k&&p.r===role).map(p=>C.statRow(p,data.comps,filter)).filter(r=>r[1]>=min).map(METRICS[key].value).filter(v=>v!==null).sort((a,b)=>a-b);scaleCache.set(k,list);}
 if(list.length<5)return null;let n=0;while(n<list.length&&list[n]<=value)n++;return Math.round(100*n/list.length);
}

/* ---------- filtros ---------- */
function menu(id,label,value,options){return `<details class="pe-menu" data-menu="${id}"><summary><small>${esc(label)}</small><b>${esc(value)}</b></summary><div class="pe-menu-list" role="group" aria-label="${esc(label)}">${options}</div></details>`;}
const check=(name,value,label,on,type='checkbox')=>`<label><input type="${type}" name="${name}" value="${esc(value)}"${on?' checked':''}><span>${esc(label)}</span></label>`;
function drawFilters(){
 const open=$('pe-filters').querySelector('details[open]')?.dataset.menu,years=[...new Set(data.comps.map(c=>c.year))].sort((a,b)=>b-a),avail=data.comps.filter(c=>!filter.years.length||filter.years.includes(c.year)).slice().reverse();
 const names=(list,all,many)=>!list.length?all:list.length<3?list.join(' + '):list.length+' '+many;
 $('pe-filters').innerHTML=menu('years','Ano',names([...filter.years].sort(),'Todos','anos'),check('years','','Todos os anos',!filter.years.length)+years.map(y=>check('years',y,y,filter.years.includes(y))).join(''))
  +menu('comps','Competição',names(filter.comps.map(id=>data.comps.find(c=>c.id===id)?.name),'Todas','competições'),check('comps','','Todas as competições',!filter.comps.length)+avail.map(c=>check('comps',c.id,c.name,filter.comps.includes(c.id))).join(''))
  +menu('phase','Fase',filter.phase==='final'?'Só finais':'Todas',check('phase','all','Todas as fases',filter.phase==='all','radio')+check('phase','final','Só finais (2026)',filter.phase==='final','radio'))
  +menu('metrics','Dados à mostra',filter.metrics.length?filter.metrics.map(m=>METRICS[m].short).slice(0,2).join(', ')+(filter.metrics.length>2?' +'+(filter.metrics.length-2):''):'Nenhum',Object.entries(METRICS).map(([k,m])=>check('metrics',k,m.label,filter.metrics.includes(k))).join('')+'<p>O primeiro marcado aparece na planilha.</p>')
  +(ui.view==='sheet'?`<label class="pe-switch"><input type="checkbox" name="stats"${ui.stats?' checked':''}><span>Dados na planilha</span></label><label class="pe-switch"><input type="checkbox" name="out"${ui.out?' checked':''}><span>Saídas</span></label>`:ui.view==='team'?`<label class="pe-switch"><input type="checkbox" name="rumors"${filter.rumors?' checked':''}><span>Contar rumores na média</span></label>`:'');
 if(open)$('pe-filters').querySelector(`[data-menu="${open}"]`)?.setAttribute('open','');
}
$('pe-filters').addEventListener('change',e=>{
 const {name,value,checked}=e.target,toggle=(list,v)=>checked?[...list,v]:list.filter(x=>x!==v);
 if(name==='years'){filter.years=value?toggle(filter.years,Number(value)):[];filter.comps=filter.comps.filter(id=>{const c=data.comps.find(x=>x.id===id);return !filter.years.length||filter.years.includes(c.year);});}
 else if(name==='comps')filter.comps=value?toggle(filter.comps,value):[];
 else if(name==='phase')filter.phase=value;else if(name==='metrics')filter.metrics=toggle(filter.metrics,value);
 else if(name==='rumors')filter.rumors=checked;else ui[name]=checked;
 scaleCache=new Map;storeUI();draw();$('pe-filters').querySelector(`[name="${name}"][value="${CSS.escape(value)}"]`)?.focus();
});
document.addEventListener('click',e=>{for(const d of document.querySelectorAll('.pe-menu[open]'))if(!d.contains(e.target))d.open=false;});
document.addEventListener('keydown',e=>{const d=e.key==='Escape'&&document.querySelector('.pe-menu[open]');if(d){d.open=false;d.querySelector('summary').focus();}
 if((e.ctrlKey||e.metaKey)&&!dialog.open&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?travel(future,past):travel(past,future);}});

/* ---------- telas ---------- */
function draw(){
 const top=view.scrollTop,scrolls=[...view.querySelectorAll('.pe-sheet')].map(x=>x.scrollLeft);
 $('pe-plan').innerHTML=(shared?`<option selected>${esc(plan.name)}</option>`:Object.values(plans).map(p=>`<option value="${esc(p.id)}"${p.id===plan.id?' selected':''}>${esc(p.name)}</option>`).join(''));$('pe-plan').disabled=shared;
 $('pe-shared').hidden=!shared;$('pe-shared').firstElementChild.textContent=shared?'Você abriu o planejamento "'+plan.name+'"'+(plan.by?', feito por '+plan.by:'')+'. Ele só fica guardado se você salvar.':'';
 document.querySelector('[data-act="undo"]').disabled=!past.length;document.querySelector('[data-act="redo"]').disabled=!future.length;
 for(const b of document.querySelectorAll('[data-view]')){const on=b.dataset.view===ui.view;b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1;}
 if(!teamOf(ui.team))ui.team=plan.teams[0]?.id||'';
 drawFilters();
 view.innerHTML=!plan.teams.length&&ui.view!=='players'?'<div class="pe-empty"><p>Este planejamento ainda não tem times.</p><button type="button" class="pe-primary" data-act="teams">Adicionar times</button></div>':{sheet:sheetView,team:teamView,moves:movesView,players:playersView}[ui.view]();
 [...view.querySelectorAll('.pe-sheet')].forEach((x,i)=>{x.scrollLeft=scrolls[i]||0;});view.scrollTop=top;
}
const warn=()=>{const d=C.duplicates(plan);return d.length?`<p class="pe-warn">${d.slice(0,4).map(x=>`<b>${esc(x.name)}</b> está em dois times: ${esc(x.teams.join(' e '))}`).join('. ')}.</p>`:'';};
const used=()=>new Set(plan.teams.flatMap(t=>t.people.map(p=>p.st)));
function sheetView(){
 const width=view.clientWidth||innerWidth,narrow=width<700,per=narrow?plan.teams.length:Math.max(3,Math.floor((width-92)/116)),parts=Math.ceil(plan.teams.length/per),each=narrow?per:Math.ceil(plan.teams.length/parts),metric=ui.stats&&filter.metrics[0];
 const blocks=[];for(let i=0;i<plan.teams.length;i+=each)blocks.push(plan.teams.slice(i,i+each));
 const cell=(r,c,t)=>{
  if(!c.p)return r.role.out?'<td></td>':`<td${c.empty?'':' class="is-blank"'} data-drop="${t.id}|${r.role.id}"><button type="button" class="pe-add" data-act="pick" data-team="${t.id}" data-role="${esc(r.role.id)}" aria-label="Adicionar ${esc(r.role.name)} em ${esc(t.name)}">${c.empty?'?':'+'}</button></td>`;
  const p=c.p,v=metric?METRICS[metric].value(rowOf(p)):null,sub=r.role.out?(p.to?'→ '+p.to:''):[p.st!=='fica'?STATUS[p.st].label:'',metric&&v!==null?C.format(metric,v):''].filter(Boolean).join(' · ');
  return `<td data-drop="${t.id}|${esc(r.role.id)}"><button type="button" class="pe-cell" draggable="true" data-act="edit" data-u="${p.u}" style="--st:${STATUS[p.st].color}" title="${esc(p.name+' · '+STATUS[p.st].label+(p.from?' · veio de '+p.from:''))}"><b>${esc(p.name)}${p.cap?' <i>(C)</i>':''}</b>${sub?`<small>${esc(sub)}</small>`:''}</button></td>`;};
 const legend=Object.entries(STATUS).filter(([k])=>used().has(k)).map(([,s])=>`<span class="pe-pill" style="--st:${s.color}">${esc(s.label)}</span>`).join('');
 return warn()+blocks.map(list=>{let last='';return `<div class="pe-sheet" tabindex="0" role="region" aria-label="Planilha de times"><table><colgroup><col class="pe-col-role">${list.map(()=>'<col>').join('')}</colgroup><thead><tr><th scope="col"><span class="pe-sr">Função</span><img src="/central free fire.webp" alt="" width="56" height="56"></th>${list.map(t=>`<th scope="col" style="background:${t.color};color:${C.ink(t.color)}"><button type="button" data-act="open-team" data-team="${t.id}" title="${esc(t.name)}" aria-label="Abrir ${esc(t.name)}">${logo(t)}</button></th>`).join('')}</tr></thead><tbody>${C.grid(plan,list,{out:ui.out}).map(r=>{const kind=r.role.out?'out':r.role.staff?'staff':'line',sep=last&&last!==kind;last=kind;return `<tr class="is-${kind}${sep?' is-sep':''}"><th scope="row">${esc(r.role.name)}</th>${r.cells.map((c,i)=>cell(r,c,list[i])).join('')}</tr>`;}).join('')}</tbody></table></div>`;}).join('')
  +`<div class="pe-legend">${legend}</div><p class="pe-hint">Toque em um nome para mudar a situação. No computador, arraste para trocar de função ou de time. Elencos do cadastro em ${esc(data.rosterAt.split('-').reverse().join('/'))}. <button type="button" class="pe-link" data-act="refresh">Atualizar elencos</button></p>`;
}
function sector(list){
 const key=filter.metrics[0];if(!key)return '';const {before,now}=C.compare(list,filter.rumors),value=l=>METRICS[key].value(C.addRows(l.map(rowOf))),b=value(before),n=value(now);if(n===null&&b===null)return '';
 const d=n!==null&&b!==null?n-b:0,same=Math.abs(d)<.005;
 return `<div class="pe-avg"><strong>${C.format(key,n)}</strong><span>${esc(METRICS[key].short)}</span>${same?'':`<em class="${d>0?'up':'down'}">antes ${C.format(key,b)}</em>`}</div>`;
}
function card(p){
 const row=rowOf(p),st=STATUS[p.st],who=people.get(p.p),extra=p.st==='sai'||p.st==='saiu'?(p.to?'→ '+p.to:''):p.from?'ex-'+p.from:'';
 return `<button type="button" class="pe-card" draggable="true" data-act="edit" data-u="${p.u}" style="--st:${st.color}"><span class="pe-photo">${face(p)}${p.cap?'<i class="pe-cap" title="Capitão">C</i>':''}${who?.c?`<i class="pe-flag">${img('/flag/'+who.c+'.webp','')}</i>`:''}<span class="pe-band">${esc(st.label)}</span></span><b>${esc(p.name)}</b><small>${esc([p.rq?'função a confirmar':'',extra,p.chance?CHANCE[p.chance].toLowerCase():'',p.until?'contrato até '+p.until:''].filter(Boolean).join(' · '))||'&nbsp;'}</small>${(row[1]||!who?.k&&!plan.roles.find(r=>r.id===p.role)?.staff?filter.metrics:[]).map(k=>{const v=METRICS[k].value(row),l=who?.k?null:level(who?.r,k,v);return `<span class="pe-stat"><span>${esc(METRICS[k].short)}</span><strong>${C.format(k,v)}</strong>${l!==null?`<i style="--v:${l}%" title="Melhor que ${l}% da função"></i>`:''}</span>`;}).join('')}</button>`;
}
function teamView(){
 const t=teamOf(ui.team),out=C.outs(t);
 const line=t.people.filter(p=>!plan.roles.find(r=>r.id===p.role)?.staff);
 return `<div class="pe-teams" role="group" aria-label="Escolher time">${plan.teams.map(x=>`<button type="button" data-act="open-team" data-team="${x.id}" aria-pressed="${x===t}" title="${esc(x.name)}">${logo(x)}</button>`).join('')}<button type="button" class="pe-more" data-act="teams" aria-label="Adicionar ou organizar times">+</button></div>
 <header class="pe-head" style="background:${t.color};color:${C.ink(t.color)}"><div class="pe-head-logo">${logo(t)}</div><div><h2>${esc(t.name)}</h2><p>${t.people.filter(p=>STATUS[p.st].kind==='in').length} no elenco · ${t.people.filter(p=>STATUS[p.st].move==='in').length} chegadas · ${out.length} saídas · ${t.people.filter(p=>STATUS[p.st].kind==='maybe').length} em conversa</p></div>${sector(line)}<div class="pe-head-actions"><button type="button" data-act="edit-team" data-team="${t.id}">Editar time</button><button type="button" data-act="refresh" data-team="${t.id}">Atualizar elenco</button><button type="button" data-act="share" data-team="${t.id}">Compartilhar</button></div></header>${warn()}
 <div class="pe-roles">${C.activeRoles(plan).map(r=>{const l=C.inRole(t,r.id),n=C.slots(t,r);return `<section class="pe-role" data-drop="${t.id}|${esc(r.id)}"><div class="pe-role-head"><h3>${esc(r.name)}</h3><span class="pe-dots" aria-hidden="true">${l.map(p=>`<i style="background:${STATUS[p.st].color}"></i>`).join('')}${'<i></i>'.repeat(n-l.length)}</span><span class="pe-count">${l.length} de ${n}</span><span class="pe-step"><button type="button" data-act="slot" data-role="${esc(r.id)}" data-n="-1" aria-label="Tirar vaga de ${esc(r.name)}"${n<=l.length?' disabled':''}>−</button><button type="button" data-act="slot" data-role="${esc(r.id)}" data-n="1" aria-label="Abrir vaga de ${esc(r.name)}"${n>=8?' disabled':''}>+</button></span>${r.staff?'':sector(t.people.filter(p=>p.role===r.id))}</div>
 <div class="pe-cards">${l.map(card).join('')}${Array.from({length:Math.max(1,n-l.length)},(_,i)=>`<button type="button" class="pe-slot" data-act="pick" data-team="${t.id}" data-role="${esc(r.id)}"><span>+</span>${i<n-l.length?'Vaga aberta':'Adicionar'}</button>`).join('')}</div></section>`;}).join('')}
 <section class="pe-role" data-drop="${t.id}|_OUT"><div class="pe-role-head"><h3>Saídas</h3><span class="pe-count">${out.length}</span></div>${out.length?`<div class="pe-cards">${out.map(card).join('')}</div>`:'<p class="pe-hint">Quem for marcado como "Saiu" aparece aqui.</p>'}</section></div>
 <label class="pe-note"><span>Anotações do time</span><textarea rows="3" maxlength="600" data-note="${t.id}" placeholder="Ex.: esperando resposta do sup, contrato do coach vence em março">${esc(t.note)}</textarea></label>`;
}
function movesView(){
 const m=C.moves(plan,moveKind),item=({team:t,p})=>{const leaving=STATUS[p.st].move==='out'||p.st==='sai',from=leaving?t.name:p.from,to=leaving?p.to:t.name,club=n=>n?img(logoOf(n),'pe-mini',n)||`<span class="pe-mini pe-wordmark">${esc(n)}</span>`:'<span class="pe-mini pe-unknown" title="Não informado">?</span>';
  return `<button type="button" class="pe-move" data-act="edit" data-u="${p.u}" style="--st:${STATUS[p.st].color}">${face(p)}<span><b>${esc(p.name)}</b>${pill(p)}<small>${esc([roleName(p.role),p.note].filter(Boolean).join(' · '))}</small></span><span class="pe-path">${club(from)}<i aria-label="para">→</i>${club(to)}</span></button>`;};
 return `<div class="pe-bar"><label>Time <select data-moves-team><option value="">Todos os times</option>${plan.teams.map(t=>`<option value="${t.id}"${t.id===moveKind?' selected':''}>${esc(t.name)}</option>`).join('')}</select></label><button type="button" data-act="market">Puxar do Mercado da Bala</button><button type="button" data-act="share" data-scope="moves">Compartilhar movimentações</button></div>
 <div class="pe-moves">${[['in','Chegadas'],['out','Saídas'],['talk','Rumores e negociações']].map(([k,n])=>`<section><h2>${n} <span>${m[k].length}</span></h2>${m[k].map(item).join('')||'<p class="pe-hint">Nada marcado por enquanto.</p>'}</section>`).join('')}</div>`;
}
function ranked(){
 const q=norm(search.q),sort=filter.metrics.includes(search.sort)?search.sort:filter.metrics[0];
 const rows=data.people.filter(p=>!p.k&&(!search.role||p.r===search.role)&&(!q||[p.n,...(p.a||[])].some(n=>norm(n).includes(q)))).map(p=>({p,row:C.statRow(p,data.comps,filter),team:inPlan(p.i)})).filter(x=>(q||x.row[1]>0)&&x.row[1]>=search.min&&(!search.team||(search.team==='free'?!x.team&&!x.p.c:x.team?.id===search.team)));
 if(sort)rows.sort((a,b)=>(METRICS[sort].value(b.row)??-1)-(METRICS[sort].value(a.row)??-1)||b.row[1]-a.row[1]);return {rows,sort};
}
function playersTable(){
 const {rows,sort}=ranked();return `<p class="pe-hint">${rows.length} jogadores${filter.metrics.length?'':'. Marque um dado em "Dados à mostra" para ordenar'}.</p><div class="pe-sheet pe-players"><table><thead><tr><th scope="col">Jogador</th><th scope="col">Função</th><th scope="col">No plano</th>${filter.metrics.map(k=>`<th scope="col" aria-sort="${k===sort?'descending':'none'}"><button type="button" data-act="sort" data-key="${k}">${esc(METRICS[k].short)}${k===sort?' ↓':''}</button></th>`).join('')}<th><span class="pe-sr">Ação</span></th></tr></thead><tbody>${rows.slice(0,search.n).map(({p,row,team})=>`<tr><th scope="row"><span>${face({name:p.n,p:p.i})}<b>${esc(p.n)}</b></span></th><td>${esc(p.r?roleName(p.r):'–')}</td><td>${team?esc(team.name):`<span class="pe-muted">${p.t?'último: '+esc(p.t):'sem time'}</span>`}</td>${filter.metrics.map(k=>`<td class="pe-num${k===sort?' is-sort':''}">${C.format(k,METRICS[k].value(row))}</td>`).join('')}<td><button type="button" data-act="place" data-id="${esc(p.i)}">Pôr no time</button></td></tr>`).join('')}</tbody></table></div>${rows.length>search.n?'<button type="button" data-act="more">Mostrar mais</button>':''}`;
}
const playersView=()=>`<div class="pe-bar"><label>Buscar <input type="search" data-search="q" value="${esc(search.q)}" placeholder="Nick atual ou antigo"></label><label>Função <select data-search="role"><option value="">Todas</option>${plan.roles.filter(r=>['RUSH','BOMBA','SUP'].includes(r.id)).map(r=>`<option value="${r.id}"${r.id===search.role?' selected':''}>${esc(r.name)}</option>`).join('')}</select></label><label>Time no plano <select data-search="team"><option value="">Qualquer</option><option value="free"${search.team==='free'?' selected':''}>Brasileiros sem time</option>${plan.teams.map(t=>`<option value="${t.id}"${t.id===search.team?' selected':''}>${esc(t.name)}</option>`).join('')}</select></label><label>Mínimo de quedas <input type="number" min="0" max="999" data-search="min" value="${search.min}"></label></div><div id="pe-players">${playersTable()}</div>`;

/* ---------- diálogos ---------- */
function open(title,body,cls=''){dialog.className='pe-dialog '+cls;dialog.innerHTML=`<div class="pe-dialog-head"><h2 id="pe-dialog-title">${esc(title)}</h2><button type="button" class="pe-icon" data-act="close" aria-label="Fechar">✕</button></div><div class="pe-dialog-body">${body}</div>`;if(!dialog.open)dialog.showModal();dialog.append(toastBox);}
const close=()=>dialog.close();
dialog.addEventListener('click',e=>{if(e.target===dialog)close();});
dialog.addEventListener('close',()=>{document.body.append(toastBox);dialog.innerHTML='';current=null;});
let current=null;
const options=(list,value)=>list.map(([v,l])=>`<option value="${esc(v)}"${v===value?' selected':''}>${esc(l)}</option>`).join('');
const statusButtons=(value,keys=Object.keys(STATUS),act='status')=>`<div class="pe-status" role="group" aria-label="Situação">${keys.map(k=>`<button type="button" data-act="${act}" data-st="${k}" aria-pressed="${k===value}" style="--st:${STATUS[k].color}">${esc(STATUS[k].label)}</button>`).join('')}</div>`;
const teamList=()=>`<datalist id="pe-team-names">${[...new Set([...plan.teams.map(t=>t.name),...data.teams.map(t=>t.n)])].map(n=>`<option value="${esc(n)}">`).join('')}</datalist>`;
function editor(u){
 const {t,p}=entry(u);if(!p)return close();current={type:'edit',u};const who=people.get(p.p),leaving=p.st==='sai'||p.st==='saiu';
 const seasons=who?.s?data.comps.filter(c=>who.s[c.id]).reverse():[];
 open(p.name,`<div class="pe-edit"><div class="pe-edit-top">${face(p,'pe-big')}<div><p>${esc(roleName(p.role))} · ${esc(t.name)}</p>${who&&!who.k?`<a href="/jogador.html?id=${encodeURIComponent(who.i)}" target="_blank" rel="noopener">Ver perfil no site</a>`:who?`<a href="/carreira.html?id=${encodeURIComponent(who.i)}" target="_blank" rel="noopener">Ver perfil no site</a>`:''}</div></div>
 ${statusButtons(p.st)}
 <div class="pe-fields"><label>Função <select data-field="role">${options(plan.roles.map(r=>[r.id,r.name]),p.role)}</select></label><label>Time <select data-field="team">${options(plan.teams.map(x=>[x.id,x.name]),t.id)}</select></label>
 ${leaving?`<label>Foi para <input data-field="to" list="pe-team-names" maxlength="40" value="${esc(p.to||'')}" placeholder="Sem time ou não informado"></label>`:`<label>Veio de <input data-field="from" list="pe-team-names" maxlength="40" value="${esc(p.from||'')}"></label>`}
 <label>Chance do rumor <select data-field="chance">${options([['','Não informar'],...Object.entries(CHANCE).map(([k,v])=>[k,v.replace('Chance ','')])],p.chance||'')}</select></label>
 <label>Contrato até <input data-field="until" maxlength="20" value="${esc(p.until||'')}" placeholder="Ex.: 12/2027"></label><label>Nome na planilha <input data-field="name" maxlength="40" value="${esc(p.name)}"></label>
 <label class="pe-wide">Fonte <input data-field="src" type="url" maxlength="300" value="${esc(p.src||'')}" placeholder="https:// do post ou notícia"></label><label class="pe-wide">Observação <textarea data-field="note" rows="2" maxlength="300">${esc(p.note||'')}</textarea></label></div>
 <div class="pe-line"><label class="pe-switch"><input type="checkbox" data-field="cap"${p.cap?' checked':''}><span>Capitão</span></label><label class="pe-file">Trocar foto<input type="file" accept="image/*" data-file="photo"></label>${p.photo?'<button type="button" data-act="drop-photo">Tirar foto enviada</button>':''}<button type="button" class="pe-danger" data-act="remove">Tirar da planilha</button></div>
 ${seasons.length?`<h3>Números por competição</h3><div class="pe-sheet pe-mini-table"><table><thead><tr><th scope="col">Competição</th><th scope="col">Quedas</th><th scope="col">Abates</th><th scope="col">Abates/queda</th><th scope="col">Dano/queda</th></tr></thead><tbody>${seasons.map(c=>{const r=C.addRows([who.s[c.id][0].concat(Array(8).fill(0)).slice(0,8)]);return `<tr><th scope="row">${esc(c.name)}</th>${['q','k','kq','dq'].map(k=>`<td class="pe-num">${C.format(k,METRICS[k].value(r))}</td>`).join('')}</tr>`;}).join('')}</tbody></table></div>`:who?.k?'':'<p class="pe-hint">Sem números registrados no site para este nome.</p>'}</div>${teamList()}`,'is-side');
}
dialog.addEventListener('change',async e=>{
 const f=e.target.dataset.field,file=e.target.dataset.file;
 if(file&&e.target.files[0]){try{const url=await shrink(e.target.files[0],file==='photo'?200:220);
   if(current.type==='edit'){change(()=>{entry(current.u).p.photo=url;});editor(current.u);}else if(current.type==='team'){change(()=>{teamOf(current.id).logo=url;});teamEditor(current.id);}else if(current.type==='teams'){current.logo=url;toast('Escudo pronto para o novo time.');}
  }catch{toast('Não consegui ler essa imagem.');}return;}
 if(!f)return;const value=e.target.type==='checkbox'?e.target.checked:e.target.value.trim();
 if(current.type==='edit'){
  const {t,p}=entry(current.u);change(()=>{
   if(f==='team'){t.people.splice(t.people.indexOf(p),1);teamOf(value).people.push(p);}
   else if(f==='role'){p.role=value;delete p.rq;}else if(f==='cap'){if(value){for(const x of t.people)delete x.cap;p.cap=1;}else delete p.cap;}
   else if(f==='src'){const s=C.safeLink(value);if(value&&!s)toast('Use um link que comece com https://');if(s)p.src=s;else delete p.src;}
   else if(f==='name'){if(value)p.name=value;}else if(value)p[f]=value;else delete p[f];});
  if(['team','role','name'].includes(f))editor(current.u);
 }else if(current.type==='team'){change(()=>{const t=teamOf(current.id);if(f==='name'&&!value)return;t[f]=value;});}
 else if(current.type==='roles'){const r=plan.roles.find(x=>x.id===e.target.dataset.role);change(()=>{if(f==='on')r.on=value;else if(f==='n')r.n=Math.max(0,Math.min(8,Number(value)||0));else if(value)r.name=value;});}
 else if(current.type==='plans'){if(f==='plan-name'&&value)change(()=>{plan.name=value;});if(f==='by')change(()=>{plan.by=value;});plansDialog();}
});
async function shrink(file,max){const bitmap=await createImageBitmap(file),k=Math.min(1,max/Math.max(bitmap.width,bitmap.height)),c=document.createElement('canvas');c.width=Math.round(bitmap.width*k);c.height=Math.round(bitmap.height*k);c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);const url=c.toDataURL('image/webp',.82);if(url.length>110000)throw Error();return url;}

/* Escolher alguém para uma vaga */
const ADD=['chegou','acertado','negociando','rumor','emprestado','fica'];
function picker(teamId,role){current={type:'pick',teamId,role,q:'',st:'chegou',all:false};const t=teamOf(teamId);
 open(roleName(role)+' · '+t.name,`<p class="pe-label">Entra como</p><div data-pick-status>${statusButtons('chegou',ADD,'pick-status')}</div><label class="pe-search">Buscar <input type="search" data-pick-q autocomplete="off" placeholder="Nick atual ou antigo"></label><label class="pe-switch" data-pick-all-row><input type="checkbox" data-pick-all><span>Mostrar todas as funções</span></label><div id="pe-results" class="pe-results"></div>`);pickResults();dialog.querySelector('[data-pick-q]').focus();}
function pickResults(){
 const q=norm(current.q),staff=!!plan.roles.find(r=>r.id===current.role)?.staff,key=filter.metrics[0]||'kq',line=['RUSH','BOMBA','SUP'].includes(current.role),team=teamOf(current.teamId),here=new Set(team.people.filter(p=>!C.isOut(p)).map(p=>p.p));
 dialog.querySelector('[data-pick-all-row]').hidden=!line&&!staff;
 const rows=data.people.filter(p=>!here.has(p.i)&&(q?[p.n,...(p.a||[])].some(n=>norm(n).includes(q)):current.all||(staff?!!p.k&&(p.r===current.role||!['COACH','ANALISTA','MANAGER'].includes(current.role)):!p.k&&!p.c&&(!line||p.r===current.role)))).map(p=>({p,row:C.statRow(p,data.comps,filter),t:inPlan(p.i)}));
 const exact=x=>q&&norm(x.p.n)===q?2:q&&norm(x.p.n).startsWith(q)?1:0;rows.sort((a,b)=>exact(b)-exact(a)||(METRICS[key].value(b.row)??-1)*(b.row[1]>=10?1:.01)-(METRICS[key].value(a.row)??-1)*(a.row[1]>=10?1:.01)||a.p.n.localeCompare(b.p.n));
 const own=current.q.trim();
 $('pe-results').innerHTML=(own&&!rows.some(x=>norm(x.p.n)===q)?`<button type="button" class="pe-result is-new" data-act="pick-new"><span class="pe-face pe-initials">+</span><span><b>Adicionar "${esc(own)}"</b><small>Nome novo, sem números do site</small></span></button>`:'')+rows.slice(0,40).map(({p,row,t})=>`<button type="button" class="pe-result" data-act="pick-person" data-id="${esc(p.i)}">${face({name:p.n,p:p.i})}<span><b>${esc(p.n)}</b><small>${esc([p.r?roleName(p.r):'',t?t.name:p.t?'último time: '+p.t:''].filter(Boolean).join(' · '))}</small></span>${p.k?'':`<strong>${C.format(key,METRICS[key].value(row))}<small>${esc(METRICS[key].short)}</small></strong>`}</button>`).join('')||'<p class="pe-hint">Digite um nome para adicionar.</p>';
}
function addPerson(teamId,role,st,who,name){
 const t=teamOf(teamId),p=C.newPerson(who?.n||name,role,st,who?{p:who.i}:{});let origin;
 change(()=>{const gone=t.people.findIndex(x=>C.isOut(x)&&(who?x.p===who.i:norm(x.name)===norm(name)));if(gone>=0)t.people.splice(gone,1);t.people.push(p);origin=C.syncOrigin(plan,t,p);if(!p.from&&who?.t&&!C.sameTeam(who.t,t.name)&&STATUS[st].move)p.from=who.t;});
 toast(p.name+' em '+t.name+': '+STATUS[st].label.toLowerCase()+(origin?'. No '+origin.name+' ficou como "'+STATUS[STATUS[st].move==='in'?'saiu':'sai'].label.toLowerCase()+'"':''),true);
}
dialog.addEventListener('input',e=>{
 if(e.target.matches('[data-pick-q]')){current.q=e.target.value;pickResults();}
 if(e.target.matches('[data-pick-all]')){current.all=e.target.checked;pickResults();}
 if(e.target.matches('[data-team-q]')){current.q=e.target.value;teamResults();}
 if(e.target.closest('[data-share]'))shareChanged(e.target);
});

/* Times */
function teamsDialog(){current={type:'teams',q:'',logo:''};
 open('Times',`<p class="pe-label">Nesta ordem na planilha</p><div id="pe-order">${orderList()}</div><label class="pe-search">Adicionar time <input type="search" data-team-q autocomplete="off" placeholder="Ex.: Vasco, paiN, Pitbull"></label><div id="pe-team-results" class="pe-results"></div>`);teamResults();}
const orderList=()=>plan.teams.map((t,i)=>`<div class="pe-order"><span class="pe-chip" style="background:${t.color}">${logo(t)}</span><b>${esc(t.name)}</b><button type="button" class="pe-icon" data-act="team-up" data-i="${i}" aria-label="Subir ${esc(t.name)}"${i?'':' disabled'}>↑</button><button type="button" class="pe-icon" data-act="team-down" data-i="${i}" aria-label="Descer ${esc(t.name)}"${i<plan.teams.length-1?'':' disabled'}>↓</button><button type="button" class="pe-icon" data-act="team-remove" data-team="${t.id}" aria-label="Tirar ${esc(t.name)}">✕</button></div>`).join('')||'<p class="pe-hint">Nenhum time ainda.</p>';
function teamResults(){const q=norm(current.q),have=new Set(plan.teams.map(t=>norm(t.name))),rows=data.teams.filter(t=>!have.has(norm(t.n))&&(q?[t.n,...(t.a||[])].some(n=>norm(n).includes(q)):data.rosters[t.n]));
 $('pe-team-results').innerHTML=(current.q.trim()?`<div class="pe-new-team"><b>Criar "${esc(current.q.trim())}"</b><label class="pe-file">Escudo<input type="file" accept="image/*" data-file="logo"></label><button type="button" class="pe-primary" data-act="team-new">Criar time</button></div>`:'')+rows.slice(0,24).map(t=>`<button type="button" class="pe-result" data-act="team-add" data-name="${esc(t.n)}"><span class="pe-chip" style="background:${t.c||'#232c3f'}">${img(t.l,'pe-logo')}</span><span><b>${esc(t.n)}</b><small>${data.rosters[t.n]?.length?data.rosters[t.n].length+' no cadastro':'sem elenco salvo'}</small></span></button>`).join('');}
function makeTeam(name){const c=catalog(name),t=C.newTeam(c?.n||name,c?.l||'',c?.c);if(c&&data.rosters[c.n])t.people=C.fromRoster(plan,data.rosters[c.n],people);return t;}
function teamEditor(id){const t=teamOf(id);if(!t)return close();current={type:'team',id};
 open('Editar '+t.name,`<div class="pe-edit-top"><span class="pe-chip is-big" style="background:${t.color}">${logo(t)}</span></div><div class="pe-fields"><label>Nome <input data-field="name" maxlength="40" value="${esc(t.name)}"></label><label>Cor do cabeçalho <input type="color" data-field="color" value="${esc(t.color)}"></label></div><div class="pe-line"><label class="pe-file">Trocar escudo<input type="file" accept="image/*" data-file="logo"></label><button type="button" class="pe-danger" data-act="team-remove" data-team="${t.id}">Tirar time da planilha</button></div>`);}
function rolesDialog(){current={type:'roles'};
 open('Funções',`<p class="pe-hint">Vale para todos os times. Para abrir vaga em um time só, use os botões − e + na tela do time.</p>${plan.roles.map(r=>`<div class="pe-role-row"><label class="pe-switch"><input type="checkbox" data-field="on" data-role="${esc(r.id)}"${r.on?' checked':''}><span class="pe-sr">Mostrar ${esc(r.name)}</span></label><input data-field="name" data-role="${esc(r.id)}" maxlength="18" value="${esc(r.name)}" aria-label="Nome da função"><label>Vagas <input type="number" min="0" max="8" data-field="n" data-role="${esc(r.id)}" value="${r.n}"></label>${C.ROLES.some(x=>x.id===r.id)?'<span></span>':`<button type="button" class="pe-icon" data-act="role-remove" data-role="${esc(r.id)}" aria-label="Apagar ${esc(r.name)}">✕</button>`}</div>`).join('')}<div class="pe-line"><button type="button" data-act="role-new" data-staff="">Nova função de jogador</button><button type="button" data-act="role-new" data-staff="1">Nova função da comissão</button></div>`);}
function plansDialog(){current={type:'plans'};
 open('Planejamentos',`<div class="pe-fields"><label>Nome deste <input data-field="plan-name" maxlength="60" value="${esc(plan.name)}"></label><label>Feito por <input data-field="by" maxlength="40" value="${esc(plan.by)}" placeholder="Ex.: @seuperfil"></label></div><p class="pe-label">Salvos neste aparelho</p>${Object.values(plans).sort((a,b)=>b.at-a.at).map(p=>`<div class="pe-order"><b>${esc(p.name)}</b><small>${p.teams.length} times</small><button type="button" data-act="plan-open" data-id="${esc(p.id)}"${p.id===plan.id&&!shared?' disabled':''}>Abrir</button><button type="button" class="pe-icon" data-act="plan-remove" data-id="${esc(p.id)}" aria-label="Apagar ${esc(p.name)}"${Object.keys(plans).length<2?' disabled':''}>✕</button></div>`).join('')}<div class="pe-line"><button type="button" class="pe-primary" data-act="plan-new">Novo com os elencos atuais</button><button type="button" data-act="plan-blank">Novo em branco</button><button type="button" data-act="plan-copy">Duplicar este</button><label class="pe-file">Abrir backup<input type="file" accept="application/json,.json" data-backup></label></div>`);}
dialog.addEventListener('change',async e=>{if(!e.target.matches('[data-backup]')||!e.target.files[0])return;try{const p=C.normalize(JSON.parse(await e.target.files[0].text()));p.id=C.uid();use(p);close();toast('Backup aberto.');}catch{toast('Este arquivo não é um backup do planejador.');}});
function use(p){shared=false;plan=p;past=[];future=[];store();draw();history.replaceState(null,'',location.pathname);}
function fresh(name='Meu planejamento'){const p=C.newPlan(name),keep=plan;plan=p;p.teams=data.start.filter(n=>data.rosters[n]?.length).map(makeTeam);plan=keep;return p;}

/* ---------- cadastro e mercado ao vivo, só quando a pessoa pede ---------- */
const since=()=>new Date(Date.now()-75*864e5).toISOString().slice(0,10);
async function api(path){const r=await fetch(API+path,{signal:AbortSignal.timeout(8000)}),d=await r.json();if(!r.ok)throw Error(d.error);return d;}
async function market(quiet){try{const d=await api('/careers/market?limit=100'),target=plan;let n=0;const run=()=>{n=C.applyMarket(target,d.entries||[],people,since());};if(target!==plan)return;quiet?(run(),store(),draw()):change(run);toast(n?n+' movimentações do Mercado da Bala entraram na planilha.':'Nada novo no Mercado da Bala.',!quiet&&n>0);}catch{if(!quiet)toast('O Mercado da Bala não respondeu. Tente de novo em instantes.');}}
async function refresh(teamId,button){
 const list=(teamId?[teamOf(teamId)]:plan.teams).filter(t=>catalog(t.name)),target=plan;if(button){button.disabled=true;button.textContent='Atualizando…';}
 const found=[];let failed=0;for(let i=0;i<list.length;i+=5)await Promise.all(list.slice(i,i+5).map(async t=>{try{const d=await api('/careers/team?'+new URLSearchParams({id:catalog(t.name).n,view:'roster-v1',scope:'current'})),seen=new Map;
   for(const e of d.entries.filter(e=>e.isCurrent)){const nick=e.name.replace(/\s*\((?:coach|analista|manager)\)$/i,''),old=seen.get(norm(nick));if(!old||people.get(e.personId)?.s&&!people.get(old[0])?.s)seen.set(norm(nick),[e.personId,nick,e.role,e.status==='active'?'':e.status]);}
   if(seen.size)found.push([t.id,[...seen.values()]]);}catch{failed++;}}));
 if(plan!==target)return;let added=0,left=0;change(()=>{for(const [id,roster] of found){const t=teamOf(id);if(t){const r=C.refreshTeam(plan,t,roster,people);added+=r.added;left+=r.left;}}});
 toast(failed&&!found.length?'O cadastro não respondeu. Tente de novo em instantes.':added||left?`Cadastro: ${added} entraram e ${left} saíram.`:'Os elencos já batem com o cadastro.'+(failed?' '+failed+' times não responderam.':''),!!(added||left));
}

/* ---------- compartilhar ---------- */
let share={scope:'all',team:'',size:'auto',theme:'dark',data:true,staff:true,out:true,legend:true,title:'',teams:null},drawing=0,ready=null,render=null;
function shareDialog(scope,teamId){
 share={...share,scope,team:teamId||ui.team,title:plan.name,teams:new Set(plan.teams.map(t=>t.id))};current={type:'share'};
 open('Compartilhar',`<div class="pe-share"><div class="pe-share-form" data-share><label>O que mostrar <select name="scope">${options([['all','Todos os times'],['team','Um time'],['moves','Movimentações']],scope)}</select></label><label data-only="team">Time <select name="team">${options(plan.teams.map(t=>[t.id,t.name]),share.team)}</select></label>
 <details class="pe-pickteams" data-only="all moves"><summary>Escolher times</summary>${plan.teams.map(t=>check('teams',t.id,t.name,true)).join('')}</details>
 <label>Formato <select name="size">${options([['auto','Automático'],['feed','Feed 4:5'],['square','Quadrado'],['story','Story 9:16'],['wide','Paisagem 16:9']],share.size)}</select></label><label>Fundo <select name="theme">${options([['dark','Escuro'],['light','Claro']],share.theme)}</select></label>
 <label>Título <input name="title" maxlength="60" value="${esc(share.title)}"></label><label>Feito por <input name="by" maxlength="40" value="${esc(plan.by)}" placeholder="Ex.: @seuperfil"></label>
 <div class="pe-line" data-only="all team">${['data','staff','out','legend'].map((k,i)=>`<label class="pe-switch"><input type="checkbox" name="${k}"${share[k]?' checked':''}><span>${['Dados','Comissão','Saídas','Legenda'][i]}</span></label>`).join('')}</div></div>
 <div class="pe-preview" id="pe-preview" aria-live="polite"></div>
 <div class="pe-share-buttons"><button type="button" class="pe-primary" data-act="png">Baixar imagem</button><button type="button" data-act="copy-png">Copiar imagem</button>${navigator.canShare?'<button type="button" data-act="native">Enviar para…</button>':''}<button type="button" data-act="pdf">PDF</button><button type="button" data-act="xlsx">Excel</button><button type="button" data-act="csv">CSV</button><button type="button" data-act="text">Copiar texto</button><button type="button" data-act="link">Copiar link</button><button type="button" data-act="backup">Backup</button></div></div>`,'is-wide');shareChanged();
}
let shareTimer;
function shareChanged(target){
 if(target){const {name,type,value,checked}=target;if(name==='teams')checked?share.teams.add(value):share.teams.delete(value);else if(name==='by'){plan.by=value.trim();store();}else share[name]=type==='checkbox'?checked:value;}
 for(const n of dialog.querySelectorAll('[data-only]'))n.hidden=!n.dataset.only.split(' ').includes(share.scope);
 clearTimeout(shareTimer);ready=new Promise(ok=>{shareTimer=setTimeout(()=>ok(preview()),target?250:0);});
}
const shareTeams=()=>share.scope==='team'?[teamOf(share.team)]:plan.teams.filter(t=>share.teams.has(t.id));
async function preview(){
 const mine=++drawing,box=$('pe-preview');if(!box)return null;if(!shareTeams().length){box.innerHTML='<p class="pe-hint">Escolha pelo menos um time.</p>';return null;}
 if(!box.firstElementChild)box.innerHTML='<p class="pe-hint">Montando a imagem…</p>';
 try{render||=await import('./planejador-imagem.mjs?v=20270102-v1');const el=await render.render({plan,teams:shareTeams(),people,comps:data.comps,filter,metrics:filter.metrics,logoOf,...pickOptions()});if(mine!==drawing)return ready;el.setAttribute('role','img');el.setAttribute('aria-label','Prévia da imagem');$('pe-preview')?.replaceChildren(el);return el;}
 catch(err){console.error(err);if(mine===drawing&&$('pe-preview'))$('pe-preview').innerHTML='<p class="pe-hint">Não consegui montar a imagem. Troque o formato ou tente de novo.</p>';return null;}
}
const pickOptions=()=>({scope:share.scope,size:share.size,theme:share.theme,title:share.title.trim()||plan.name,by:plan.by,data:share.data&&!!filter.metrics.length,staff:share.staff,out:share.out,legend:share.legend});
const fileName=ext=>(norm((share.scope==='team'?teamOf(share.team).name+' ':'')+(share.title||plan.name)).slice(0,50)||'planejamento')+'.'+ext;
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);}
async function copyText(text){try{await navigator.clipboard.writeText(text);return true;}catch{const a=document.createElement('textarea');a.value=text;dialog.append(a);a.select();const ok=document.execCommand('copy');a.remove();return ok;}}
const scoped=()=>({...plan,teams:shareTeams()});
async function deliver(kind){
 if(kind==='link'){const url=location.origin+location.pathname+'#p='+await C.encodePlan(scoped());toast(await copyText(url)?'Link copiado. Quem abrir vê uma cópia, sem mexer na sua.':'Não consegui copiar o link.');return;}
 if(kind==='text'){toast(await copyText(C.asText(plan,shareTeams(),{staff:share.staff,out:share.out}))?'Texto copiado, pronto para o WhatsApp.':'Não consegui copiar o texto.');return;}
 if(kind==='xlsx')return download(C.asXLSX(plan,shareTeams(),people,data.comps,filter),fileName('xlsx'));
 if(kind==='csv')return download(new Blob([C.asCSV(scoped(),people,data.comps,filter)],{type:'text/csv'}),fileName('csv'));
 if(kind==='backup')return download(new Blob([JSON.stringify(plan)],{type:'application/json'}),fileName('json'));
 if(kind==='copy-png'){
  // O Safari só aceita copiar se a promessa for entregue dentro do clique.
  const job=ready.then(el=>{if(!el)throw Error('A imagem não está pronta.');return render.toBlob(el);});
  try{await navigator.clipboard.write([new ClipboardItem({'image/png':job})]);toast('Imagem copiada.');}catch{job.catch(()=>{});toast('Este navegador não deixa copiar imagem. Use Baixar imagem.');}return;
 }
 const el=await ready;if(!el)return toast('A imagem não está pronta.');
 if(kind==='pdf')return download(C.asPDF(new Uint8Array(await (await render.toBlob(el,'image/jpeg')).arrayBuffer()),el.width,el.height),fileName('pdf'));
 const blob=await render.toBlob(el);if(kind==='png')return download(blob,fileName('png'));
 const file=new File([blob],fileName('png'),{type:'image/png'});if(!navigator.canShare({files:[file]}))return download(blob,fileName('png'));
 try{await navigator.share({files:[file],title:share.title});}catch(err){if(err.name!=='AbortError')download(blob,fileName('png'));}
}

/* ---------- cliques ---------- */
const actions={
 undo(){travel(past,future);toastBox.hidden=true;if(dialog.open){if(current?.type==='edit')editor(current.u);else if(current?.type==='teams')teamsDialog();}},redo:()=>travel(future,past),
 close,teams:teamsDialog,roles:rolesDialog,plans:plansDialog,
 'open-team'(b){ui.team=b.dataset.team;ui.view='team';storeUI();draw();},
 edit:b=>editor(b.dataset.u),pick:b=>picker(b.dataset.team,b.dataset.role),'edit-team':b=>teamEditor(b.dataset.team),
 status(b){const {t,p}=entry(current.u);change(()=>{p.st=b.dataset.st;if(!C.isOut(p)&&p.st!=='sai')delete p.to;C.syncOrigin(plan,t,p);});editor(current.u);},
 remove(){const {t,p}=entry(current.u);change(()=>t.people.splice(t.people.indexOf(p),1));close();toast(p.name+' saiu da planilha.',true);},
 'drop-photo'(){change(()=>{delete entry(current.u).p.photo;});editor(current.u);},
 'pick-status'(b){current.st=b.dataset.st;dialog.querySelector('[data-pick-status]').innerHTML=statusButtons(current.st,ADD,'pick-status');},
 'pick-person'(b){const c=current;close();addPerson(c.teamId,c.role,c.st,people.get(b.dataset.id));},
 'pick-new'(){const c=current;close();addPerson(c.teamId,c.role,c.st,null,c.q.trim().slice(0,40));},
 slot(b){const t=teamOf(ui.team),r=plan.roles.find(x=>x.id===b.dataset.role);change(()=>{const now=C.slots(t,r)+Number(b.dataset.n);t.extra[r.id]=now-r.n;if(!t.extra[r.id])delete t.extra[r.id];});view.querySelector(`[data-act="slot"][data-role="${CSS.escape(r.id)}"][data-n="${b.dataset.n}"]`)?.focus();},
 'team-up':b=>shift(+b.dataset.i,-1),'team-down':b=>shift(+b.dataset.i,1),
 'team-remove'(b){const t=teamOf(b.dataset.team);change(()=>plan.teams.splice(plan.teams.indexOf(t),1));if(current.type==='team')close();else teamsDialog();toast(t.name+' saiu da planilha.',true);},
 'team-add'(b){change(()=>plan.teams.push(makeTeam(b.dataset.name)));const q=current.q;teamsDialog();current.q=q;toast(b.dataset.name+' entrou na planilha.',true);},
 'team-new'(){const name=current.q.trim().slice(0,40),t=C.newTeam(name,current.logo);change(()=>plan.teams.push(t));teamsDialog();toast(name+' entrou na planilha.',true);},
 'role-new'(b){change(()=>plan.roles.push({id:'F'+C.uid().toUpperCase(),name:'Nova função',n:1,staff:!!b.dataset.staff,on:true}));rolesDialog();const all=dialog.querySelectorAll('.pe-role-row input[data-field="name"]');all[all.length-1].select();},
 'role-remove'(b){const id=b.dataset.role;if(plan.teams.some(t=>t.people.some(p=>p.role===id)))return toast('Tire ou mude a função de quem está nela antes de apagar.');change(()=>{plan.roles=plan.roles.filter(r=>r.id!==id);for(const t of plan.teams)delete t.extra[id];});rolesDialog();},
 'plan-open'(b){use(plans[b.dataset.id]);close();},'plan-new'(){use(fresh('Planejamento '+(Object.keys(plans).length+1)));close();market(true);},
 'plan-blank'(){use(C.newPlan('Planejamento '+(Object.keys(plans).length+1)));teamsDialog();},
 'plan-copy'(){const p=structuredClone(plan);p.id=C.uid();p.name=(p.name+' (cópia)').slice(0,60);use(p);plansDialog();},
 'plan-remove'(b){const p=plans[b.dataset.id];if(!b.dataset.sure){b.dataset.sure='1';b.classList.add('pe-danger');b.textContent='Apagar?';return;}delete plans[p.id];if(p.id===plan.id)use(Object.values(plans)[0]);else store();plansDialog();},
 'keep-shared'(){plan.id=C.uid();use(plan);toast('Salvo nos seus planejamentos.');},'leave-shared'(){const all=Object.values(plans);use(all.find(p=>p.id===saved.cur)||all[0]||fresh());},
 refresh:b=>refresh(b.dataset.team,b),market:()=>market(false),
 share:b=>plan.teams.length?shareDialog(b.dataset.scope||(b.dataset.team?'team':ui.view==='moves'?'moves':ui.view==='team'?'team':'all'),b.dataset.team):toast('Adicione um time antes de compartilhar.'),
 sort(b){search.sort=b.dataset.key;$('pe-players').innerHTML=playersTable();},more(){search.n+=60;$('pe-players').innerHTML=playersTable();},
 place(b){const p=people.get(b.dataset.id);if(!plan.teams.length)return teamsDialog();current={type:'place',id:p.i};const role=plan.roles.some(r=>r.id===p.r)?p.r:plan.roles[0].id;
  open('Pôr '+p.n+' em um time',`<div class="pe-fields"><label>Time <select id="pe-place-team">${options(plan.teams.map(t=>[t.id,t.name]),'')}</select></label><label>Função <select id="pe-place-role">${options(plan.roles.map(r=>[r.id,r.name]),role)}</select></label></div><p class="pe-label">Entra como</p>${statusButtons('',ADD,'place-do')}`);},
 'place-do'(b){const t=$('pe-place-team').value,r=$('pe-place-role').value,id=current.id;if(teamOf(t).people.some(p=>p.p===id&&!C.isOut(p)))return toast('Já está nesse time.');close();addPerson(t,r,b.dataset.st,people.get(id));}
};
for(const k of ['png','copy-png','native','pdf','xlsx','csv','text','link','backup'])actions[k]=b=>{b.disabled=true;deliver(k).catch(e=>toast(e.message||'Não deu certo. Tente de novo.')).finally(()=>{b.disabled=false;});};
function shift(i,d){change(()=>{const [t]=plan.teams.splice(i,1);plan.teams.splice(i+d,0,t);});$('pe-order').innerHTML=orderList();$('pe-order').querySelector(`[data-act="team-${d<0?'up':'down'}"][data-i="${i+d}"]`)?.focus();}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b&&!b.disabled&&plan)actions[b.dataset.act]?.(b);});
const tabs=[...document.querySelectorAll('[data-view]')];
tabs.forEach((b,i)=>{b.addEventListener('click',()=>{if(!plan)return;ui.view=b.dataset.view;storeUI();draw();});b.addEventListener('keydown',e=>{const d=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;if(d){const n=tabs[(i+d+tabs.length)%tabs.length];n.click();n.focus();}});});
$('pe-plan').addEventListener('change',e=>use(plans[e.target.value]));
let typing;
view.addEventListener('input',e=>{const k=e.target.dataset.search;if(k){search[k]=k==='min'?Math.max(0,Number(e.target.value)||0):e.target.value;search.n=60;clearTimeout(typing);typing=setTimeout(()=>{$('pe-players').innerHTML=playersTable();},120);}});
view.addEventListener('change',e=>{if(e.target.matches('[data-note]'))change(()=>{teamOf(e.target.dataset.note).note=e.target.value;});if(e.target.matches('[data-moves-team]')){moveKind=e.target.value;draw();}});

/* Arrastar entre funções e times */
let dragged='';
view.addEventListener('dragstart',e=>{const b=e.target.closest('[data-u]');if(!b)return;dragged=b.dataset.u;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',entry(dragged).p.name);});
const zone=e=>dragged&&e.target.closest?.('[data-drop]');
view.addEventListener('dragover',e=>{const z=zone(e);view.querySelectorAll('.is-over').forEach(x=>x!==z&&x.classList.remove('is-over'));if(z){e.preventDefault();z.classList.add('is-over');}});
view.addEventListener('dragend',()=>{dragged='';view.querySelectorAll('.is-over').forEach(x=>x.classList.remove('is-over'));});
view.addEventListener('drop',e=>{const z=zone(e);if(!z)return;e.preventDefault();const [tid,role]=z.dataset.drop.split('|'),{t,p}=entry(dragged),to=teamOf(tid),over=entry(e.target.closest('[data-u]')?.dataset.u).p;dragged='';
 if(to===t)change(()=>{if(role==='_OUT'){p.st='saiu';return;}const old=p.role;if(C.isOut(p)){p.st='fica';delete p.to;}p.role=role;delete p.rq;if(over&&over!==p){over.role=old;const a=t.people.indexOf(p),b=t.people.indexOf(over);[t.people[a],t.people[b]]=[over,p];}});
 else if(role!=='_OUT'){if(to.people.some(x=>!C.isOut(x)&&(p.p?x.p===p.p:norm(x.name)===norm(p.name))))return toast(p.name+' já está em '+to.name+'.');
  // Mudar de time registra a saída em um e a chegada no outro.
  change(()=>{const q=C.newPerson(p.name,role,'chegou',{...(p.p?{p:p.p}:{}),...(p.photo?{photo:p.photo}:{}),from:t.name});to.people=to.people.filter(x=>!(C.isOut(x)&&(p.p?x.p===p.p:norm(x.name)===norm(p.name))));to.people.push(q);if(STATUS[p.st].move==='in'||STATUS[p.st].kind==='maybe'){q.from=p.from||'';t.people.splice(t.people.indexOf(p),1);}else{p.st='saiu';p.to=to.name;}});toast(p.name+' foi de '+t.name+' para '+to.name+'.',true);}
});
let width=innerWidth,resizing;addEventListener('resize',()=>{if(innerWidth===width||!plan||ui.view!=='sheet')return;width=innerWidth;clearTimeout(resizing);resizing=setTimeout(draw,150);});
document.addEventListener('error',e=>{const i=e.target;if(i.tagName==='IMG'&&i.closest?.('.pe,.pe-dialog')&&!i.dataset.failed){i.dataset.failed='1';if(i.classList.contains('pe-face')||i.classList.contains('pe-big')){const s=document.createElement('span');s.className=i.className+' pe-initials';s.textContent=i.dataset.name||'';i.replaceWith(s);}else i.style.visibility='hidden';}},true);

/* ---------- início ---------- */
let saved={};
async function openLink(){const m=location.hash.match(/^#p=(.+)$/);if(!m)return false;try{plan=await C.decodePlan(m[1]);shared=true;past=[];future=[];return true;}catch{toast('Este link de planejamento está incompleto.');history.replaceState(null,'',location.pathname);return false;}}
addEventListener('hashchange',async()=>{if(await openLink())draw();});
async function start(){
 const r=await fetch(DATA);if(!r.ok)throw Error();data=await r.json();people=new Map(data.people.map(p=>[p.i,p]));data.byTeam=new Map;
 for(const t of data.teams)for(const n of [...(t.a||[]),t.n].map(norm))if(n===norm(t.n)||!data.byTeam.has(n))data.byTeam.set(n,t);
 const pref=read(FKEY,{}),f=pref.filter||{};ui={...ui,...pref.ui};if(!['sheet','team','moves','players'].includes(ui.view))ui.view='sheet';
 filter={...filter,...f,years:(f.years||filter.years).filter(y=>data.comps.some(c=>c.year===y)),comps:(f.comps||[]).filter(id=>data.comps.some(c=>c.id===id)),metrics:(f.metrics||filter.metrics).filter(k=>Object.hasOwn(METRICS,k))};
 saved=read(KEY,{});for(const raw of Object.values(saved.plans||{}))try{const p=C.normalize(raw);plans[p.id]=p;}catch{}
 const first=!Object.keys(plans).length;if(!await openLink()){if(first){plan=fresh();store();}else plan=plans[saved.cur]||Object.values(plans)[0];}
 draw();if(first&&!shared)market(true);
}
start().catch(e=>{console.error(e);view.innerHTML='<div class="pe-empty"><p>Não consegui carregar os times e jogadores.</p><button type="button" class="pe-primary" onclick="location.reload()">Tentar de novo</button></div>';});
