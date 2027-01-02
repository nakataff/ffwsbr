// Planejador de elencos. Tudo fica salvo neste aparelho (o link compartilhado guarda uma cópia); números e elencos vêm de data/planejador-elencos.json.
import * as C from './planejador-core.mjs?v=20270102-v12';
const DATA='/data/planejador-elencos.json?v=20270102-v12',API='https://cff-camp-notifications.nakataffb4.workers.dev',LINKS='https://cff-instagram-community.nakataffb4.workers.dev/api/tier-share',KEY='cff_planejador_v1',FKEY='cff_planejador_filtro_v1';
const {STATUS,METRICS,CHANCE,norm}=C,$=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const view=$('pe-view'),dialog=$('pe-dialog');
let data,people,plans={},plan,shared=false,ui={view:'sheet',team:'',stats:true,out:true,rumor:true,split:false,...C.LOOK},filter={...C.DEFAULT_FILTER},past=[],future=[],search={q:'',role:'',team:'',min:10,sort:'kq',n:60},moveKind='';

/* ---------- guardar ---------- */
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f;}catch{return f;}};
function store(){
 // Plano de link: a primeira mudança já vira uma cópia da pessoa; o original não muda.
 const copy=shared;if(copy){shared=false;history.replaceState(null,'',location.pathname);}
 plan.at=Date.now();plans[plan.id]=plan;
 try{localStorage.setItem(KEY,JSON.stringify({cur:plan.id,plans}));$('pe-saved').textContent=copy?'Sua cópia foi salva neste aparelho':'Salvo neste aparelho';}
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
const roleName=id=>id==='_RUMOR'?'Rumores':plan.roles.find(r=>r.id===id)?.name||id;
// Função de quem aparece fora da linha da própria função.
const ownRole=(p,row)=>p.rq||p.role===row?'':roleName(p.role);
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
const isCompact=()=>Object.keys(C.COMPACT).filter(k=>k!=='mode').every(k=>ui[k]);
function drawFilters(){
 const open=$('pe-filters').querySelector('details[open]')?.dataset.menu,years=[...new Set(data.comps.map(c=>c.year))].sort((a,b)=>b-a),avail=data.comps.filter(c=>!filter.years.length||filter.years.includes(c.year)).slice().reverse();
 const names=(list,all,many)=>!list.length?all:list.length<3?list.join(' + '):list.length+' '+many;
 $('pe-filters').innerHTML=menu('years','Ano',names([...filter.years].sort(),'Todos','anos'),check('years','','Todos os anos',!filter.years.length)+years.map(y=>check('years',y,y,filter.years.includes(y))).join(''))
  +menu('comps','Competição',names(filter.comps.map(id=>data.comps.find(c=>c.id===id)?.name),'Todas','competições'),check('comps','','Todas as competições',!filter.comps.length)+avail.map(c=>check('comps',c.id,c.name,filter.comps.includes(c.id))).join(''))
  +menu('phase','Fase',filter.phase==='final'?'Só finais':'Todas',check('phase','all','Todas as fases',filter.phase==='all','radio')+check('phase','final','Só finais (2026)',filter.phase==='final','radio'))
  +menu('metrics','Dados à mostra',filter.metrics.length?filter.metrics.map(m=>METRICS[m].short).slice(0,2).join(', ')+(filter.metrics.length>2?' +'+(filter.metrics.length-2):''):'Nenhum',Object.entries(METRICS).map(([k,m])=>check('metrics',k,m.label,filter.metrics.includes(k))).join('')+'<p>O primeiro marcado aparece na planilha.</p>')
  +(ui.view==='sheet'?menu('look','Visual',C.MODES[ui.mode],Object.entries(C.MODES).map(([k,n])=>check('mode',k,n,ui.mode===k,'radio')).join('')+'<hr>'+[['tight','Quadrados menores'],['oneOut','Juntar saídas em um quadrado'],['oneRumor','Juntar rumores em um quadrado'],['oneBench','Juntar reservas em um quadrado'],['hide','Esconder linhas vazias']].map(([k,n])=>check(k,'1',n,ui[k])).join('')+`<hr><button type="button" data-act="compact">${isCompact()?'Voltar ao normal':'Deixar tudo compacto'}</button><p>A imagem compartilhada sai igual.</p>`)+`<label class="pe-switch"><input type="checkbox" name="stats"${ui.stats?' checked':''}><span>Dados na planilha</span></label><label class="pe-switch"><input type="checkbox" name="out"${ui.out?' checked':''}><span>Saídas</span></label><label class="pe-switch"><input type="checkbox" name="rumor"${ui.rumor?' checked':''}><span>Rumores</span></label>`:ui.view==='team'?`<label class="pe-switch"><input type="checkbox" name="split"${ui.split?' checked':''}><span>Separar por função</span></label><label class="pe-switch"><input type="checkbox" name="rumors"${filter.rumors?' checked':''}><span>Contar rumores na média</span></label>`:'');
 if(open)$('pe-filters').querySelector(`[data-menu="${open}"]`)?.setAttribute('open','');
}
$('pe-filters').addEventListener('change',e=>{
 const {name,value,checked}=e.target,toggle=(list,v)=>checked?[...list,v]:list.filter(x=>x!==v);
 if(name==='years'){filter.years=value?toggle(filter.years,Number(value)):[];filter.comps=filter.comps.filter(id=>{const c=data.comps.find(x=>x.id===id);return !filter.years.length||filter.years.includes(c.year);});}
 else if(name==='comps')filter.comps=value?toggle(filter.comps,value):[];
 else if(name==='phase')filter.phase=value;else if(name==='metrics')filter.metrics=toggle(filter.metrics,value);
 else if(name==='rumors')filter.rumors=checked;else if(name==='mode')ui.mode=value;else ui[name]=checked;
 scaleCache=new Map;storeUI();draw();$('pe-filters').querySelector(`[name="${name}"][value="${CSS.escape(value)}"]`)?.focus();
});
document.addEventListener('click',e=>{for(const d of document.querySelectorAll('.pe-menu[open]'))if(!d.contains(e.target))d.open=false;});
document.addEventListener('keydown',e=>{const d=e.key==='Escape'&&document.querySelector('.pe-menu[open]');if(d){d.open=false;d.querySelector('summary').focus();}
 if((e.ctrlKey||e.metaKey)&&!dialog.open&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?travel(future,past):travel(past,future);}});

/* ---------- telas ---------- */
function draw(){
 const top=view.scrollTop,scrolls=[...view.querySelectorAll('.pe-sheet')].map(x=>x.scrollLeft);
 $('pe-plan').innerHTML=(shared?`<option selected>${esc(plan.name)}</option>`:Object.values(plans).map(p=>`<option value="${esc(p.id)}"${p.id===plan.id?' selected':''}>${esc(p.name)}</option>`).join(''));$('pe-plan').disabled=shared;
 $('pe-shared').hidden=!shared;$('pe-shared').firstElementChild.textContent=shared?'Você abriu o planejamento "'+plan.name+'"'+(plan.by?', feito por '+plan.by:'')+'. Pode mexer à vontade: o que você mudar fica na sua cópia e não altera o original.':'';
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
 const col={name:[116,92],both:[146,122],photo:[100,72]}[ui.mode][+ui.tight],width=view.clientWidth||innerWidth,narrow=width<700,per=narrow?plan.teams.length:Math.max(3,Math.floor((width-92)/col)),parts=Math.ceil(plan.teams.length/per),each=narrow?per:Math.ceil(plan.teams.length/parts),metric=ui.stats&&filter.metrics[0];
 const blocks=[];for(let i=0;i<plan.teams.length;i+=each)blocks.push(plan.teams.slice(i,i+each));
 const numOf=p=>{const v=metric?METRICS[metric].value(rowOf(p)):null;return v===null?'':C.format(metric,v);},about=p=>esc([p.name,STATUS[p.st].label,p.from&&!C.isOut(p)?'veio de '+p.from:'',p.to?'foi para '+p.to:''].filter(Boolean).join(' · '));
 // Foto da planilha; sem foto, o nome continua aparecendo no modo só foto.
 const mug=p=>photoOf(p)?img(photoOf(p),'pe-mug').replace('<img ','<img data-name="'+esc(ui.mode==='photo'?p.name:p.name.slice(0,2))+'" '):ui.mode==='photo'?`<b>${esc(p.name)}</b>`:`<span class="pe-mug pe-initials" aria-hidden="true">${esc(p.name.slice(0,2))}</span>`;
 const many=(r,c,t)=>`<td data-drop="${t.id}|${esc(r.role.id)}"><div class="pe-many">${c.list.map(p=>`<button type="button" class="pe-tag" draggable="true" data-act="edit" data-u="${p.u}" style="--st:${STATUS[p.st].color}" title="${about(p)}"${ui.mode==='photo'?` aria-label="${about(p)}"`:''}>${ui.mode==='name'?'':mug(p)}${ui.mode==='photo'?'':`<b>${esc(p.name)}</b>`}</button>`).join('')}${r.part==='out'?'':`<button type="button" class="pe-tag is-add" data-act="pick" data-team="${t.id}" data-role="${esc(r.role.id)}" aria-label="Adicionar ${esc(r.role.name)} em ${esc(t.name)}">${c.empty&&!c.list.length?'?':'+'}</button>`}</div></td>`;
 const cell=(r,c,t)=>{
  if(r.many)return many(r,c,t);
  if(!c.p)return r.part==='out'?'<td></td>':`<td${c.empty||c.next?'':' class="is-blank"'} data-drop="${t.id}|${r.role.id}">${r.part==='line'&&!c.empty?'':`<button type="button" class="pe-add" data-act="pick" data-team="${t.id}" data-role="${esc(r.role.id)}" aria-label="Adicionar ${esc(r.role.name)} em ${esc(t.name)}">${c.empty?'?':'+'}</button>`}</td>`;
  const p=c.p,num=numOf(p),sub=r.part==='out'?(p.to?'→ '+p.to:''):ui.mode==='photo'?[r.part==='staff'?'':ownRole(p,r.role.id),num].filter(Boolean).join(' · '):[r.part==='staff'?'':ownRole(p,r.role.id),p.st==='fica'||r.part==='rumor'&&p.st==='rumor'?'':STATUS[p.st].label,num].filter(Boolean).join(' · ');
  return `<td data-drop="${t.id}|${esc(r.role.id)}"><button type="button" class="pe-cell" draggable="true" data-act="edit" data-u="${p.u}" style="--st:${STATUS[p.st].color}" title="${about(p)}"${ui.mode==='photo'?` aria-label="${about(p)}"`:''}>${ui.mode==='name'?'':mug(p)}<span>${ui.mode==='photo'?'':`<b>${esc(p.name)}${p.cap?' <i>(C)</i>':''}</b>`}${sub?`<small>${esc(sub)}</small>`:''}</span></button></td>`;};
 const legend=Object.entries(STATUS).filter(([k])=>used().has(k)&&(ui.rumor||STATUS[k].kind!=='maybe')&&(ui.out||k!=='saiu')).map(([,s])=>`<span class="pe-pill" style="--st:${s.color}">${esc(s.label)}</span>`).join('');
 return warn()+blocks.map(list=>{let last='';return `<div class="pe-sheet is-${ui.mode}${ui.tight?' is-tight':''}" style="--col:${col}px" tabindex="0" role="region" aria-label="Planilha de times"><table><colgroup><col class="pe-col-role">${list.map(()=>'<col>').join('')}</colgroup><thead><tr><th scope="col"><span class="pe-sr">Função</span><img src="/central free fire.webp" alt="" width="56" height="56"></th>${list.map(t=>`<th scope="col" style="background:${t.color};color:${C.ink(t.color)}"><button type="button" data-act="open-team" data-team="${t.id}" title="${esc(t.name)}" aria-label="Abrir ${esc(t.name)}">${logo(t)}</button></th>`).join('')}</tr></thead><tbody>${C.grid(plan,list,{out:ui.out,rumor:ui.rumor,blank:1,...C.gridLook(ui)}).map(r=>{const kind=r.part,sep=last&&last!==kind;last=kind;return `<tr class="is-${kind}${sep?' is-sep':''}"><th scope="row" data-role-menu="${esc(r.role.id)}"><button type="button" class="pe-rowname" data-act="role-menu" data-role="${esc(r.role.id)}" aria-haspopup="menu" title="Opções da função">${esc(r.role.name)}</button></th>${r.cells.map((c,i)=>cell(r,c,list[i])).join('')}</tr>`;}).join('')}</tbody></table></div>`;}).join('')
  +`<div class="pe-legend">${legend}</div><p class="pe-hint">Toque em um nome para mudar a situação. Botão direito (ou segurar o dedo) em um nome, escudo ou função abre mais opções. No computador, arraste para trocar de função ou de time. Os elencos seguem o cadastro e o Mercado da Bala sozinhos, sem mudar o que você editou. O botão Atualizar elencos confere todos os times na hora.</p>`;
}
function sector(list){
 const key=filter.metrics[0];if(!key)return '';const {before,now}=C.compare(list,filter.rumors),value=l=>METRICS[key].value(C.addRows(l.map(rowOf))),b=value(before),n=value(now);if(n===null&&b===null)return '';
 const d=n!==null&&b!==null?n-b:0,same=Math.abs(d)<.005;
 return `<div class="pe-avg"><strong>${C.format(key,n)}</strong><span>${esc(METRICS[key].short)}</span>${same?'':`<em class="${d>0?'up':'down'}">antes ${C.format(key,b)}</em>`}</div>`;
}
function card(p,at){
 const row=rowOf(p),st=STATUS[p.st],who=people.get(p.p),extra=p.st==='sai'||p.st==='saiu'?(p.to?'→ '+p.to:''):p.from?'ex-'+p.from:'';
 return `<button type="button" class="pe-card" draggable="true" data-act="edit" data-u="${p.u}" style="--st:${st.color}"><span class="pe-photo">${face(p)}${p.cap?'<i class="pe-cap" title="Capitão">C</i>':''}${who?.c?`<i class="pe-flag">${img('/flag/'+who.c+'.webp','')}</i>`:''}<span class="pe-band">${esc(st.label)}</span></span><b>${esc(p.name)}</b><small>${esc([p.rq?'função a confirmar':ownRole(p,at),extra,p.chance?CHANCE[p.chance].toLowerCase():'',p.until?'contrato até '+p.until:''].filter(Boolean).join(' · '))||'&nbsp;'}</small>${(row[1]||!who?.k&&!plan.roles.find(r=>r.id===p.role)?.staff?filter.metrics:[]).map(k=>{const v=METRICS[k].value(row),l=who?.k?null:level(who?.r,k,v);return `<span class="pe-stat"><span>${esc(METRICS[k].short)}</span><strong>${C.format(k,v)}</strong>${l!==null?`<i style="--v:${l}%" title="Melhor que ${l}% da função"></i>`:''}</span>`;}).join('')}</button>`;
}
// Todos juntos: a função vai escrita em cima de cada um.
function squad(t,show){
 const mate=(r,p,label)=>`<div class="pe-mate" data-drop="${t.id}|${esc(r.id)}"><span class="pe-over" data-role-menu="${esc(r.id)}">${esc(r.name)}</span>${p?card(p,r.id):`<button type="button" class="pe-slot" data-act="pick" data-team="${t.id}" data-role="${esc(r.id)}" aria-label="Adicionar ${esc(r.name)}"><span>+</span>${label}</button>`}</div>`;
 const row=(r,spare)=>{const l=show.lists[r.id],open=show.seats[r.id]-l.length;return l.map(p=>mate(r,p)).join('')+Array.from({length:Math.max(open,spare)},(_,i)=>mate(r,null,i<open?'Vaga aberta':'Adicionar')).join('');};
 const of=(kind,spare)=>show.roles.filter(r=>C.part(r)===kind).map(r=>row(r,spare)).join(''),staff=of('staff',0);
 return `<section class="pe-squad"><h3>Jogadores</h3><div class="pe-cards">${of('line',0)}${of('bench',1)}</div></section>${staff?`<section class="pe-squad"><h3>Comissão</h3><div class="pe-cards">${staff}</div></section>`:''}`;
}
function teamView(){
 const t=teamOf(ui.team),out=C.outs(t),show=C.layout(plan,t);
 const line=t.people.filter(p=>!plan.roles.find(r=>r.id===p.role)?.staff);
 return `<div class="pe-teams" role="group" aria-label="Escolher time">${plan.teams.map(x=>`<button type="button" data-act="open-team" data-team="${x.id}" aria-pressed="${x===t}" title="${esc(x.name)}">${logo(x)}</button>`).join('')}<button type="button" class="pe-more" data-act="teams" aria-label="Adicionar ou organizar times">+</button></div>
 <header class="pe-head" style="background:${t.color};color:${C.ink(t.color)}"><div class="pe-head-logo">${logo(t)}</div><div><h2>${esc(t.name)}</h2><p>${t.people.filter(p=>STATUS[p.st].kind==='in').length} no elenco · ${t.people.filter(p=>STATUS[p.st].move==='in').length} chegadas · ${out.length} saídas · ${t.people.filter(p=>STATUS[p.st].kind==='maybe').length} em conversa</p></div>${sector(line)}<div class="pe-head-actions"><button type="button" data-act="edit-team" data-team="${t.id}">Editar time</button><button type="button" data-act="refresh" data-team="${t.id}">Atualizar elenco</button><button type="button" data-act="share" data-team="${t.id}">Compartilhar</button><button type="button" data-act="team-menu" data-team="${t.id}" aria-haspopup="menu">Mais opções</button></div></header>${warn()}
 ${ui.split?'':squad(t,show)}<div class="pe-roles">${ui.split?`${show.roles.map(r=>{const l=show.lists[r.id],n=show.seats[r.id],line=C.part(r)==='line',full=line?show.main>=C.MAIN:n>=8;return `<section class="pe-role" data-drop="${t.id}|${esc(r.id)}"><div class="pe-role-head" data-role-menu="${esc(r.id)}"><h3>${esc(r.name)}</h3><span class="pe-dots" aria-hidden="true">${l.map(p=>`<i style="background:${STATUS[p.st].color}"></i>`).join('')}${'<i></i>'.repeat(n-l.length)}</span><span class="pe-count">${l.length} de ${n}</span><span class="pe-step"><button type="button" data-act="slot" data-role="${esc(r.id)}" data-n="-1" aria-label="Tirar vaga de ${esc(r.name)}"${n<=l.length?' disabled':''}>−</button><button type="button" data-act="slot" data-role="${esc(r.id)}" data-n="1" aria-label="Abrir vaga de ${esc(r.name)}"${full?` disabled${line?' title="A parte principal tem no máximo 4 jogadores"':''}`:''}>+</button></span>${r.staff?'':sector(t.people.filter(p=>p.role===r.id))}</div>
 <div class="pe-cards">${l.map(p=>card(p,r.id)).join('')}${Array.from({length:line?n-l.length:Math.max(1,n-l.length)},(_,i)=>`<button type="button" class="pe-slot" data-act="pick" data-team="${t.id}" data-role="${esc(r.id)}"><span>+</span>${i<n-l.length?'Vaga aberta':'Adicionar'}</button>`).join('')}</div></section>`;}).join('')}`:''}
 <section class="pe-role" data-drop="${t.id}|_RUMOR"><div class="pe-role-head"><h3>Rumores</h3><span class="pe-count">${show.rumors.length}</span></div><div class="pe-cards">${show.rumors.map(p=>card(p,'_RUMOR')).join('')}<button type="button" class="pe-slot" data-act="pick" data-team="${t.id}" data-role="_RUMOR"><span>+</span>Adicionar</button></div></section>
 <section class="pe-role" data-drop="${t.id}|_OUT"><div class="pe-role-head"><h3>Saídas</h3><span class="pe-count">${out.length}</span></div>${out.length?`<div class="pe-cards">${out.map(p=>card(p,p.role)).join('')}</div>`:'<p class="pe-hint">Quem for marcado como "Saiu" aparece aqui.</p>'}</section></div>
 <label class="pe-note"><span>Anotações do time</span><textarea rows="3" maxlength="600" data-note="${t.id}" placeholder="Ex.: esperando resposta do sup, contrato do coach vence em março">${esc(t.note)}</textarea></label>`;
}
function movesView(){
 const m=C.moves(plan,moveKind),item=({team:t,p})=>{const leaving=STATUS[p.st].move==='out'||p.st==='sai',from=leaving?t.name:p.from,to=leaving?p.to:t.name,club=n=>n?img(logoOf(n),'pe-mini',n)||`<span class="pe-mini pe-wordmark">${esc(n)}</span>`:'<span class="pe-mini pe-unknown" title="Não informado">?</span>';
  return `<button type="button" class="pe-move" data-act="edit" data-u="${p.u}" style="--st:${STATUS[p.st].color}">${face(p)}<span><b>${esc(p.name)}</b>${pill(p)}<small>${esc([roleName(p.role),p.note].filter(Boolean).join(' · '))}</small></span><span class="pe-path">${club(from)}<i aria-label="para">→</i>${club(to)}</span></button>`;};
 return `<div class="pe-bar"><label>Time <select data-moves-team><option value="">Todos os times</option>${plan.teams.map(t=>`<option value="${t.id}"${t.id===moveKind?' selected':''}>${esc(t.name)}</option>`).join('')}</select></label><button type="button" data-act="refresh">Puxar do Mercado da Bala</button><button type="button" data-act="share" data-scope="moves">Compartilhar movimentações</button></div>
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
 open(p.name,`<div class="pe-edit"><div class="pe-edit-top">${face(p,'pe-big')}<div><p>${esc([roleName(p.role),t.name,{_RUMOR:'está em Rumores',RESERVA:p.role==='RESERVA'?'':'está na Reserva, a parte principal já tem 4'}[C.place(plan,t,p)]].filter(Boolean).join(' · '))}</p>${who&&!who.k?`<a href="/jogador.html?id=${encodeURIComponent(who.i)}" target="_blank" rel="noopener">Ver perfil no site</a>`:who?`<a href="/carreira.html?id=${encodeURIComponent(who.i)}" target="_blank" rel="noopener">Ver perfil no site</a>`:''}</div></div>
 ${statusButtons(p.st)}
 <div class="pe-fields"><label>Função <select data-field="role">${options(plan.roles.map(r=>[r.id,r.name]),p.role)}</select></label><label>Time <select data-field="team">${options(plan.teams.map(x=>[x.id,x.name]),t.id)}</select></label>
 ${leaving?`<label>Foi para <input data-field="to" list="pe-team-names" maxlength="40" value="${esc(p.to||'')}" placeholder="Sem time ou não informado"></label>`:`<label>Veio de <input data-field="from" list="pe-team-names" maxlength="40" value="${esc(p.from||'')}"></label>`}
 <label>Chance do rumor <select data-field="chance">${options([['','Não informar'],...Object.entries(CHANCE).map(([k,v])=>[k,v.replace('Chance ','')])],p.chance||'')}</select></label>
 <label>Contrato até <input data-field="until" maxlength="20" value="${esc(p.until||'')}" placeholder="Ex.: 12/2027"></label><label>Nome na planilha <input data-field="name" maxlength="40" value="${esc(p.name)}"></label>
 <label class="pe-wide">Fonte <input data-field="src" type="url" maxlength="300" value="${esc(p.src||'')}" placeholder="https:// do post ou notícia"></label><label class="pe-wide">Observação <textarea data-field="note" rows="2" maxlength="300">${esc(p.note||'')}</textarea></label></div>
 <div class="pe-line"><label class="pe-switch"><input type="checkbox" data-field="cap"${p.cap?' checked':''}><span>Capitão</span></label>${STATUS[p.st].kind==='maybe'?`<label class="pe-switch"><input type="checkbox" data-field="side"${p.side?' checked':''}><span>Deixar só em Rumores</span></label>`:''}<label class="pe-file">Trocar foto<input type="file" accept="image/*" data-file="photo"></label>${p.photo?'<button type="button" data-act="drop-photo">Tirar foto enviada</button>':''}<button type="button" class="pe-danger" data-act="remove">Tirar da planilha</button></div>
 ${seasons.length?`<h3>Números por competição</h3><div class="pe-sheet pe-mini-table"><table><thead><tr><th scope="col">Competição</th><th scope="col">Quedas</th><th scope="col">Abates</th><th scope="col">Abates/queda</th><th scope="col">Dano/queda</th></tr></thead><tbody>${seasons.map(c=>{const r=C.addRows([who.s[c.id][0].concat(Array(8).fill(0)).slice(0,8)]);return `<tr><th scope="row">${esc(c.name)}</th>${['q','k','kq','dq'].map(k=>`<td class="pe-num">${C.format(k,METRICS[k].value(r))}</td>`).join('')}</tr>`;}).join('')}</tbody></table></div>`:who?.k?'':'<p class="pe-hint">Sem números registrados no site para este nome.</p>'}</div>${teamList()}`,'is-side');
}
dialog.addEventListener('change',async e=>{
 const f=e.target.dataset.field,file=e.target.dataset.file;
 if(file&&e.target.files[0]){try{const url=await shrink(e.target.files[0],file==='photo'?200:220);
   if(current.type==='edit'){change(()=>{entry(current.u).p.photo=url;});editor(current.u);}else if(current.type==='team'){change(()=>{teamOf(current.id).logo=url;});teamEditor(current.id);}else if(['teams','swap'].includes(current.type)){current.logo=url;toast('Escudo pronto para o novo time.');}
  }catch{toast('Não consegui ler essa imagem.');}return;}
 if(!f)return;const value=e.target.type==='checkbox'?e.target.checked:e.target.value.trim();
 if(current.type==='edit'){
  const {t,p}=entry(current.u);change(()=>{
   if(f==='team'){t.people.splice(t.people.indexOf(p),1);teamOf(value).people.push(p);}
   else if(f==='role'){p.role=value;delete p.rq;}else if(f==='side'){if(value)p.side=1;else delete p.side;}else if(f==='cap'){if(value){for(const x of t.people)delete x.cap;p.cap=1;}else delete p.cap;}
   else if(f==='src'){const s=C.safeLink(value);if(value&&!s)toast('Use um link que comece com https://');if(s)p.src=s;else delete p.src;}
   else if(f==='name'){if(value)p.name=value;}else if(value)p[f]=value;else delete p[f];});
  if(['team','role','name','side'].includes(f))editor(current.u);
 }else if(current.type==='team'){change(()=>{const t=teamOf(current.id);if(f==='name'&&!value)return;t[f]=value;});}
 else if(current.type==='roles'){const r=plan.roles.find(x=>x.id===e.target.dataset.role);change(()=>{if(f==='on')r.on=value;else if(f==='n')r.n=Math.max(0,Math.min(8,Number(value)||0));else if(value)r.name=value;const over=-C.lineFree(plan);if(over>0&&C.part(r)==='line'){r.n=Math.max(0,r.n-over);toast('A parte principal tem no máximo 4 jogadores. Diminua outra função para abrir espaço.');}});if(f!=='name')rolesDialog();}
 else if(current.type==='plans'){if(f==='plan-name'&&value)change(()=>{plan.name=value;});if(f==='by')change(()=>{plan.by=value;});plansDialog();}
});
async function shrink(file,max){const bitmap=await createImageBitmap(file),k=Math.min(1,max/Math.max(bitmap.width,bitmap.height)),c=document.createElement('canvas');c.width=Math.round(bitmap.width*k);c.height=Math.round(bitmap.height*k);c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);const url=c.toDataURL('image/webp',.82);if(url.length>110000)throw Error();return url;}

/* Escolher alguém para uma vaga */
const ADD=['chegou','acertado','negociando','rumor','emprestado','fica'];
function picker(teamId,role){const list=role==='_RUMOR'?['rumor','negociando']:ADD;current={type:'pick',teamId,role,q:'',st:list[0],all:false,list};const t=teamOf(teamId);
 open(roleName(role)+' · '+t.name,`<p class="pe-label">Entra como</p><div data-pick-status>${statusButtons(list[0],list,'pick-status')}</div><label class="pe-search">Buscar <input type="search" data-pick-q autocomplete="off" placeholder="Nick atual ou antigo"></label><label class="pe-switch" data-pick-all-row><input type="checkbox" data-pick-all><span>Mostrar todas as funções</span></label><div id="pe-results" class="pe-results"></div>`);pickResults();dialog.querySelector('[data-pick-q]').focus();}
function pickResults(){
 const q=norm(current.q),staff=!!plan.roles.find(r=>r.id===current.role)?.staff,key=filter.metrics[0]||'kq',line=['RUSH','BOMBA','SUP'].includes(current.role),team=teamOf(current.teamId),here=new Set(team.people.filter(p=>!C.isOut(p)).map(p=>p.p));
 dialog.querySelector('[data-pick-all-row]').hidden=!line&&!staff;
 const rows=data.people.filter(p=>!here.has(p.i)&&(q?[p.n,...(p.a||[])].some(n=>norm(n).includes(q)):current.all||(staff?!!p.k&&(p.r===current.role||!['COACH','ANALISTA','MANAGER'].includes(current.role)):!p.k&&!p.c&&(!line||p.r===current.role)))).map(p=>({p,row:C.statRow(p,data.comps,filter),t:inPlan(p.i)}));
 const exact=x=>q&&norm(x.p.n)===q?2:q&&norm(x.p.n).startsWith(q)?1:0;rows.sort((a,b)=>exact(b)-exact(a)||(METRICS[key].value(b.row)??-1)*(b.row[1]>=10?1:.01)-(METRICS[key].value(a.row)??-1)*(a.row[1]>=10?1:.01)||a.p.n.localeCompare(b.p.n));
 const own=current.q.trim();
 $('pe-results').innerHTML=(own&&!rows.some(x=>norm(x.p.n)===q)?`<button type="button" class="pe-result is-new" data-act="pick-new"><span class="pe-face pe-initials">+</span><span><b>Adicionar "${esc(own)}"</b><small>Nome novo, sem números do site</small></span></button>`:'')+rows.slice(0,40).map(({p,row,t})=>`<button type="button" class="pe-result" data-act="pick-person" data-id="${esc(p.i)}">${face({name:p.n,p:p.i})}<span><b>${esc(p.n)}</b><small>${esc([p.r?roleName(p.r):'',t?t.name:p.t?'último time: '+p.t:''].filter(Boolean).join(' · '))}</small></span>${p.k?'':`<strong>${C.format(key,METRICS[key].value(row))}<small>${esc(METRICS[key].short)}</small></strong>`}</button>`).join('')||'<p class="pe-hint">Digite um nome para adicionar.</p>';
}
const fallbackRole=()=>(plan.roles.find(r=>r.id==='RESERVA')||plan.roles[0]).id;
// Avisa quando a pessoa não coube na parte principal.
const landed=(t,p,role)=>{const at=C.place(plan,t,p);return at===role?'':at==='_RUMOR'?'. Ficou em Rumores, porque não há vaga aberta na função':at==='RESERVA'?'. Ficou na Reserva, porque a parte principal não tem vaga':'';};
function addPerson(teamId,role,st,who,name){
 const t=teamOf(teamId),side=role==='_RUMOR',known=plan.roles.some(r=>r.id===who?.r),p=C.newPerson(who?.n||name,side?(known?who.r:fallbackRole()):role,st,{...(who?{p:who.i}:{}),...(side?{side:1,...(known?{}:{rq:1})}:{})});let origin;
 change(()=>{const gone=t.people.findIndex(x=>C.isOut(x)&&(who?x.p===who.i:norm(x.name)===norm(name)));if(gone>=0)t.people.splice(gone,1);t.people.push(p);origin=C.syncOrigin(plan,t,p);if(!p.from&&who?.t&&!C.sameTeam(who.t,t.name)&&STATUS[st].move)p.from=who.t;});
 toast(p.name+' em '+t.name+': '+STATUS[st].label.toLowerCase()+(origin?'. No '+origin.name+' ficou como "'+STATUS[STATUS[st].move==='in'?'saiu':'sai'].label.toLowerCase()+'"':'')+landed(t,p,role),true);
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
function swapDialog(id){const t=teamOf(id);current={type:'swap',id,q:'',logo:''};
 open('Trocar '+t.name,`<p class="pe-hint">O time escolhido entra no mesmo lugar da planilha, com o elenco do cadastro.</p><label class="pe-search">Colocar no lugar <input type="search" data-team-q autocomplete="off" placeholder="Ex.: Vasco, paiN, Pitbull"></label><div id="pe-team-results" class="pe-results"></div>`);teamResults();dialog.querySelector('[data-team-q]').focus();}
function putTeam(next){
 if(current.type!=='swap'){change(()=>plan.teams.push(next));const q=current.q;teamsDialog();current.q=q;toast(next.name+' entrou na planilha.',true);return;}
 const old=teamOf(current.id);close();change(()=>{C.swapTeam(plan,old,next);if(ui.team===old.id)ui.team=next.id;});toast(next.name+' entrou no lugar de '+old.name+'.',true);
}
function teamResults(){const q=norm(current.q),have=new Set(plan.teams.map(t=>norm(t.name))),rows=data.teams.filter(t=>!have.has(norm(t.n))&&(q?[t.n,...(t.a||[])].some(n=>norm(n).includes(q)):data.rosters[t.n]));
 $('pe-team-results').innerHTML=(current.q.trim()?`<div class="pe-new-team"><b>Criar "${esc(current.q.trim())}"</b><label class="pe-file">Escudo<input type="file" accept="image/*" data-file="logo"></label><button type="button" class="pe-primary" data-act="team-new">Criar time</button></div>`:'')+rows.slice(0,24).map(t=>`<button type="button" class="pe-result" data-act="team-add" data-name="${esc(t.n)}"><span class="pe-chip" style="background:${t.c||'#232c3f'}">${img(t.l,'pe-logo')}</span><span><b>${esc(t.n)}</b><small>${data.rosters[t.n]?.length?data.rosters[t.n].length+' no cadastro':'sem elenco salvo'}</small></span></button>`).join('');}
const rosterOf=name=>{const c=catalog(name);return c?live?.rosters.get(c.n)||data.rosters[c.n]||null:null;};
function makeTeam(name){const c=catalog(name),t=C.newTeam(c?.n||name,c?.l||'',c?.c);
 if(c){t.people=C.autoTeams(plan,[c.n],rosterOf,live?.market||[],people,data.since)[0].people;(plan.auto||={})[norm(c.n)]=C.autoState(t);}return t;}
function teamEditor(id){const t=teamOf(id);if(!t)return close();current={type:'team',id};
 open('Editar '+t.name,`<div class="pe-edit-top"><span class="pe-chip is-big" style="background:${t.color}">${logo(t)}</span></div><div class="pe-fields"><label>Nome <input data-field="name" maxlength="40" value="${esc(t.name)}"></label><label>Cor do cabeçalho <input type="color" data-field="color" value="${esc(t.color)}"></label></div><div class="pe-line"><label class="pe-file">Trocar escudo<input type="file" accept="image/*" data-file="logo"></label><button type="button" class="pe-danger" data-act="team-remove" data-team="${t.id}">Tirar time da planilha</button></div>`);}
function rolesDialog(){current={type:'roles'};
 open('Funções',`<p class="pe-hint">Vale para todos os times. Para abrir vaga em um time só, use os botões − e + na tela do time.</p>${plan.roles.map(r=>`<div class="pe-role-row"><label class="pe-switch"><input type="checkbox" data-field="on" data-role="${esc(r.id)}"${r.on?' checked':''}><span class="pe-sr">Mostrar ${esc(r.name)}</span></label><input data-field="name" data-role="${esc(r.id)}" maxlength="18" value="${esc(r.name)}" aria-label="Nome da função"><label>Vagas <input type="number" min="0" max="8" data-field="n" data-role="${esc(r.id)}" value="${r.n}"></label>${C.ROLES.some(x=>x.id===r.id)?'<span></span>':`<button type="button" class="pe-icon" data-act="role-remove" data-role="${esc(r.id)}" aria-label="Apagar ${esc(r.name)}">✕</button>`}</div>`).join('')}<div class="pe-line"><button type="button" data-act="role-new" data-back="1">Nova função</button></div>`);}
/* Criar, renomear e tirar função, pelo menu da linha ou pela janela Funções */
const GROUPS={line:'Jogadores principais',bench:'Reservas',staff:'Comissão'},roleBy=id=>plan.roles.find(r=>r.id===id);
function roleNew(near,after,back){
 if(plan.roles.length>=C.MAX_ROLES)return toast('O limite é de '+C.MAX_ROLES+' funções. Apague uma para criar outra.');
 const group=near?C.part(roleBy(near)):'line',full=C.lineFree(plan)<1,line=C.activeRoles(plan).filter(r=>C.part(r)==='line'&&r.n>0);current={type:'role-new',near,after,back,full};
 open('Nova função',`<form data-role-form><div class="pe-fields"><label>Nome <input name="name" maxlength="18" required autocomplete="off" placeholder="Ex.: Sexto jogador"></label><label>Onde fica <select name="group">${options(Object.entries(GROUPS),group)}</select></label>${full?`<label class="pe-wide" data-role-from>Tirar a vaga de <select name="from">${options(line.map(r=>[r.id,r.name+(r.n>1?' ('+r.n+' vagas)':'')]),line.some(r=>r.id===near)?near:line[0]?.id)}</select><small>A parte principal tem no máximo 4 jogadores. Quem perder a vaga vai para a Reserva.</small></label>`:''}</div><div class="pe-line"><button type="submit" class="pe-primary">Adicionar função</button></div></form>`);
 roleFormShape();dialog.querySelector('[name="name"]').focus();
}
function roleFormShape(){const f=dialog.querySelector('[data-role-from]');if(f)f.hidden=dialog.querySelector('[name="group"]').value!=='line';}
function roleRename(id){const r=roleBy(id);current={type:'role-name',id};open('Renomear '+r.name,`<form data-role-form><div class="pe-fields"><label class="pe-wide">Nome da função <input name="name" maxlength="18" required autocomplete="off" value="${esc(r.name)}"></label></div><div class="pe-line"><button type="submit" class="pe-primary">Salvar nome</button></div></form>`);dialog.querySelector('[name="name"]').select();}
function roleRemove(id,back){
 const r=roleBy(id),all=plan.teams.flatMap(t=>t.people.filter(p=>p.role===id)),n=all.filter(p=>!C.isOut(p)).length,to=C.activeRoles(plan).filter(x=>x!==r&&(id!=='RESERVA'||C.part(x)==='bench')).sort((a,b)=>(a.staff!==r.staff)-(b.staff!==r.staff)),target=!r.staff&&to.find(x=>x.id==='RESERVA')||to[0];
 // Só quem já saiu: não há ninguém à mostra para decidir.
 if(!n)return dropRole(id,C.ownRoleId(id)&&all.length?(target||plan.roles.find(x=>x!==r)).id:'',back);
 current={type:'role-remove',id,back};
 open('Remover '+r.name,`<p>${n===1?'1 pessoa está':n+' pessoas estão'} nesta função. O que fazer com ${n===1?'ela':'elas'}?</p><form data-role-form>${target?`<div class="pe-fields"><label class="pe-wide">Mudar para <select name="to">${options(to.map(x=>[x.id,x.name]),target.id)}</select></label></div>`:''}<div class="pe-line">${target?'<button type="submit" class="pe-primary">Mudar e remover</button>':''}<button type="button" data-act="role-hide">Esconder junto com a função</button></div></form><p class="pe-hint">Função escondida volta com todo mundo em Funções.</p>`);
}
function dropRole(id,to,back){const name=roleBy(id).name;change(()=>C.removeRole(plan,id,to));if(back)rolesDialog();else if(dialog.open)close();toast(name+(id==='RESERVA'&&plan.teams.some(t=>C.layout(plan,t).lists.RESERVA?.length)?' continua só com quem passou dos 4 da parte principal.':' saiu da planilha.'),true);}
dialog.addEventListener('change',e=>{if(e.target.name==='group'&&current?.type==='role-new')roleFormShape();});
dialog.addEventListener('submit',e=>{
 if(!e.target.matches('[data-role-form]'))return;e.preventDefault();const f=Object.fromEntries(new FormData(e.target)),c=current,name=(f.name||'').trim();
 if(c.type==='role-remove')return dropRole(c.id,f.to,c.back);if(!name)return toast('Escreva um nome para a função.');
 if(c.type==='role-name'){change(()=>{roleBy(c.id).name=name;});return close();}
 let r;change(()=>{r=C.addRole(plan,{...f,name,near:c.near,after:c.after});});if(!r)return toast('Não há vaga na parte principal. Escolha Reservas ou Comissão.');
 if(c.back)rolesDialog();else close();toast(r.name+' entrou na planilha.'+(ui.hide&&ui.view==='sheet'?' Ela só aparece com alguém nela, porque Visual está escondendo linhas vazias.':''),true);
});
function plansDialog(){current={type:'plans'};
 open('Planejamentos',`<div class="pe-fields"><label>Nome deste <input data-field="plan-name" maxlength="60" value="${esc(plan.name)}"></label><label>Feito por <input data-field="by" maxlength="40" value="${esc(plan.by)}" placeholder="Ex.: @seuperfil"></label></div><p class="pe-label">Salvos neste aparelho</p>${Object.values(plans).sort((a,b)=>b.at-a.at).map(p=>`<div class="pe-order"><b>${esc(p.name)}</b><small>${p.teams.length} times</small><button type="button" data-act="plan-open" data-id="${esc(p.id)}"${p.id===plan.id&&!shared?' disabled':''}>Abrir</button><button type="button" class="pe-icon" data-act="plan-remove" data-id="${esc(p.id)}" aria-label="Apagar ${esc(p.name)}"${Object.keys(plans).length<2?' disabled':''}>✕</button></div>`).join('')}<div class="pe-line"><button type="button" class="pe-primary" data-act="plan-new">Novo com os elencos atuais</button><button type="button" data-act="plan-blank">Novo em branco</button><button type="button" data-act="plan-copy">Duplicar este</button><label class="pe-file">Abrir backup<input type="file" accept="application/json,.json" data-backup></label></div>`);}
dialog.addEventListener('change',async e=>{if(!e.target.matches('[data-backup]')||!e.target.files[0])return;try{const p=C.normalize(JSON.parse(await e.target.files[0].text()));p.id=C.uid();use(p);close();toast('Backup aberto.');}catch{toast('Este arquivo não é um backup do planejador.');}});
function use(p){shared=false;plan=p;past=[];future=[];store();draw();history.replaceState(null,'',location.pathname);sync();}
function fresh(name='Meu planejamento'){const p={...C.newPlan(name),fx:[...data.fixes.map(f=>f.id),'times-ffws-2027']},keep=plan;plan=p;p.teams=data.start.map(makeTeam);plan=keep;return p;}

/* ---------- cadastro e mercado ao vivo ---------- */
async function api(path,now){const r=await fetch(API+path,{cache:now?'no-store':'default',signal:AbortSignal.timeout(8000)}),d=await r.json();if(!r.ok)throw Error(d.error);return d;}
const busy=()=>dialog.open||!ctx.hidden||dragged||view.contains(document.activeElement)&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
let live=null,liveAt=0,loading=null;
const nickOf=v=>v.replace(/\s*\((?:coach|analista|manager)\)$/i,'');
// Gente do cadastro que ainda não está no arquivo do planejador.
function addKnown(id,name,role,photo,team){if(people.has(id))return;const url=photoUrl(photo);people.set(id,{i:id,n:name,...(team?{t:team}:{}),...(url?{p:url}:{}),...(role==='player'?{}:{k:1,r:{analyst:'ANALISTA',manager:'MANAGER'}[role]||'COACH'})});}
// Elencos do cadastro e Mercado da Bala de agora. Os dois precisam responder, para um não desmentir o outro.
function loadLive(force){
 if(loading)return force?loading.catch(()=>{}).then(()=>loadLive(true)):loading;if(live&&!force&&Date.now()-liveAt<60000)return Promise.resolve(live);
 const entries=async()=>{const list=[];for(let i=0;i<5;i++){const d=await api('/careers/market?limit=100&offset='+list.length,force);list.push(...d.entries);if(!d.hasMore)break;}return list;};
 return loading=Promise.all([api('/careers/rosters',force),entries()]).then(([d,market])=>{
  const rosters=new Map;
  for(const t of Object.values(d.teams)){const c=catalog(t.name);if(!c||rosters.get(c.n)?.length)continue;const seen=new Map;
   for(const [id,raw,role,state,photo] of t.list){const nick=nickOf(raw),old=seen.get(norm(nick));
    addKnown(id,nick,role,photo,c.n);
    if(!old||people.get(id)?.s&&!people.get(old[0])?.s)seen.set(norm(nick),[id,nick,role,state]);}
   // Saídas confirmadas que o cadastro não lista continuam valendo.
   const list=[...seen.values()];for(const e of data.rosters[c.n]||[])if(e[3]==='left'&&!list.some(x=>x[0]===e[0]))list.push(e);rosters.set(c.n,list);}
  for(const [id,raw,role,photo] of d.free||[])addKnown(id,nickOf(raw),role,photo);applyPhotos();
  liveAt=Date.now();return live={rosters,market};
 }).finally(()=>{loading=null;});
}
// Passa para o plano aberto o que mudou no cadastro e no mercado, sem mexer no que a pessoa editou.
let syncTimer;
async function sync(say=true){
 clearTimeout(syncTimer);if(!data||!plan||shared)return;
 try{await loadLive();}catch(e){console.warn('Cadastro e mercado',e);return;}
 if(shared)return;if(busy()){syncTimer=setTimeout(()=>sync(say),4000);return;}
 const before=JSON.stringify(plan),names=()=>[...new Set(plan.teams.map(t=>catalog(t.name)?.n).filter(n=>n&&live.rosters.has(n)))];
 const untouched=t=>{const auto=C.autoState(makeTeam(t.name));return !t.note&&!Object.keys(t.extra).length&&t.people.every(p=>!p.note&&!p.cap&&!p.chance&&!p.photo&&!p.until&&(p.st==='fica'||auto[p.p||norm(p.name)]?.[0]===p.st));};
 const keep={...plan.auto},moved=C.moveStart(plan,data,untouched,makeTeam);for(const t of plan.teams)if(data.startOld.includes(t.name)){const k=norm(t.name);if(keep[k])plan.auto[k]=keep[k];else delete plan.auto[k];}
 const list=names(),n=C.mergeAuto(plan,C.autoTeams(plan,list,rosterOf,live.market,people,data.since),C.autoTeams(plan,list,n=>data.rosters[n],[],people,data.since));
 if(JSON.stringify(plan)===before)return;store();draw();
 if(say&&(moved||n))toast(moved?'A planilha agora tem os times da FFWS Brasil 2027.':n+(n===1?' mudança do cadastro e do Mercado da Bala entrou na planilha.':' mudanças do cadastro e do Mercado da Bala entraram na planilha.'));
}
/* Foto trocada no admin de carreiras aparece aqui sem gerar o arquivo de novo, tanto link quanto arquivo do repositório. */
let photosAt=0,photos={};
function photoUrl(raw){
 const [file,mark]=String(raw||'').split('#'),m=mark?.match(/^circulo=([\d.]+)_([\d.]+)/);let path=file;if(!/^https:/i.test(file)){try{path=decodeURI(file);}catch{}path='/'+encodeURI(path.replace(/^\//,''));}
 const url=file?C.safeImage(path):'';return url&&url+(m?'#'+m[1]+'_'+m[2]:'');
}
// A miniatura que já vem no arquivo serve quando é da mesma foto.
const sameFile=(mini,url)=>mini?.startsWith('/player-photos/thumbs/')&&(url==='/'+mini.slice(mini.startsWith('/player-photos/thumbs/raiz/')?27:22)||url==='/player-photos/s2/'+mini.slice(22));
function applyPhotos(){let n=0;for(const [id,raw] of Object.entries(photos)){const p=people.get(id),url=p&&photoUrl(raw);if(url&&url!==p.p&&!sameFile(p.p,url)){p.p=url;n++;}}return n;}
async function freshPhotos(){
 if(!data||Date.now()-photosAt<60000)return;photosAt=Date.now();
 try{photos=(await api('/careers/photos')).photos||{};if(applyPhotos()&&!busy())draw();}catch(e){console.warn('Fotos do cadastro',e);}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){freshPhotos();sync();}});
// Antes de atualizar, a pessoa escolhe se mantém o que mexeu.
function refreshDialog(teamId){
 const one=teamId&&teamOf(teamId),names=(one?[one]:plan.teams).filter(t=>C.editedTeam(plan,t)).map(t=>t.name);current={type:'refresh',team:teamId||''};
 const list=names.length?`<p class="pe-warn">${one?'Você mexeu neste time.':'Você mexeu em: '+esc(names.slice(0,8).join(', '))+(names.length>8?' e mais '+(names.length-8):'')+'.'}</p>`:'';
 open(one?'Atualizar '+one.name+'?':'Atualizar elencos?',`<p>${one?'Este time pode mudar':'Os times podem mudar'}, inclusive onde você mexeu. Tem certeza que quer atualizar?</p>${list}<div class="pe-choices"><button type="button" class="pe-primary" data-act="refresh-do"><b>Atualizar e manter o que eu mexi</b><small>Traz as chegadas, saídas e rumores novos. Seus rumores, suas contratações e quem você tirou ficam como estão.</small></button><button type="button" data-act="refresh-do" data-all="1"><b>Atualizar tudo</b><small>${one?'O time volta a ser igual':'Os times voltam a ser iguais'} ao cadastro e ao Mercado da Bala. Rumores e mudanças que você fez saem.</small></button><button type="button" data-act="close"><b>Cancelar</b></button></div>`);
}
async function refresh(teamId,all,box){
 const target=plan;for(const b of box.querySelectorAll('button'))b.disabled=true;
 try{await loadLive(true);}catch{if(plan===target){refreshDialog(teamId);toast('O cadastro e o Mercado da Bala não responderam. Tente de novo em instantes.');}return;}
 if(plan!==target)return;if(current?.type==='refresh')close();
 const sum={added:0,left:0,talk:0,other:0},list=(teamId?[teamOf(teamId)]:plan.teams).filter(t=>t&&live.rosters.has(catalog(t.name)?.n)),changed=[];
 change(()=>{const fresh=C.autoTeams(plan,list.map(t=>catalog(t.name).n),rosterOf,live.market,people,data.since);list.forEach((t,i)=>{if(all){if(C.resetTeam(plan,t,fresh[i]))changed.push(t.name);return;}const r=C.refreshTeam(plan,t,fresh[i]);for(const k in sum)sum[k]+=r[k];});});
 const say=(n,one,many)=>n?n+' '+(n===1?one:many):'',parts=[say(sum.added,'entrou','entraram'),say(sum.left,'saiu','saíram'),say(sum.talk,'rumor novo','rumores novos'),say(sum.other,'mudou de situação','mudaram de situação')].filter(Boolean);
 toast(changed.length?(changed.length===1?changed[0]+' voltou':changed.length+' times voltaram')+' ao cadastro e ao Mercado da Bala.':parts.length?'Elencos atualizados: '+parts.join(', ').replace(/, ([^,]*)$/,' e $1')+'.':teamId?'O elenco já bate com o cadastro e o Mercado da Bala.':'Os elencos já batem com o cadastro e o Mercado da Bala.',!!(changed.length||parts.length));
}

/* ---------- compartilhar ---------- */
let share={scope:'all',team:'',size:'auto',theme:'dark',data:true,staff:true,out:true,rumor:true,legend:true,title:'',teams:null},drawing=0,ready=null,render=null;
function shareDialog(scope,teamId){
 share={...share,scope,rumor:ui.rumor,team:teamId||ui.team,title:plan.name,teams:new Set(plan.teams.map(t=>t.id))};current={type:'share'};
 open('Compartilhar',`<div class="pe-share"><div class="pe-share-form" data-share><label>O que mostrar <select name="scope">${options([['all','Todos os times'],['team','Um time'],['moves','Movimentações']],scope)}</select></label><label data-only="team">Time <select name="team">${options(plan.teams.map(t=>[t.id,t.name]),share.team)}</select></label>
 <details class="pe-pickteams" data-only="all moves"><summary>Escolher times</summary>${plan.teams.map(t=>check('teams',t.id,t.name,true)).join('')}</details>
 <label>Formato <select name="size">${options([['auto','Automático'],['feed','Feed 4:5'],['square','Quadrado'],['story','Story 9:16'],['wide','Paisagem 16:9']],share.size)}</select></label><label>Fundo <select name="theme">${options([['dark','Escuro'],['light','Claro']],share.theme)}</select></label>
 <label>Título <input name="title" maxlength="60" value="${esc(share.title)}"></label><label>Feito por <input name="by" maxlength="40" value="${esc(plan.by)}" placeholder="Ex.: @seuperfil"></label>
 <div class="pe-line" data-only="all team">${['data','staff','out','rumor','legend'].map((k,i)=>`<label class="pe-switch"><input type="checkbox" name="${k}"${share[k]?' checked':''}><span>${['Dados','Comissão','Saídas','Rumores','Legenda'][i]}</span></label>`).join('')}</div></div>
 <div class="pe-preview" id="pe-preview" aria-live="polite"></div>
 <div class="pe-share-buttons"><div class="pe-linkbox"><button type="button" class="pe-primary" data-act="link">Criar link</button><p>Quem abrir vê o planejamento igual ao seu e pode mexer na própria cópia.</p><div id="pe-link" class="pe-linkrow" hidden><input readonly aria-label="Link do planejamento"><button type="button" data-act="copy-link">Copiar</button>${navigator.share?'<button type="button" data-act="send-link">Enviar</button>':''}</div></div><button type="button" class="pe-primary" data-act="png">Baixar imagem</button><button type="button" data-act="copy-png">Copiar imagem</button>${navigator.canShare?'<button type="button" data-act="native">Enviar para…</button>':''}<button type="button" data-act="pdf">PDF</button><button type="button" data-act="xlsx">Excel</button><button type="button" data-act="csv">CSV</button><button type="button" data-act="text">Copiar texto</button><button type="button" data-act="backup">Backup</button></div></div>`,'is-wide');shareChanged();
}
let shareTimer;
function shareChanged(target){
 if(target){const {name,type,value,checked}=target;if(name==='teams')checked?share.teams.add(value):share.teams.delete(value);else if(name==='by'){plan.by=value.trim();store();}else share[name]=type==='checkbox'?checked:value;}
 if(target&&['scope','team','teams','by'].includes(target.name))$('pe-link').hidden=true;
 for(const n of dialog.querySelectorAll('[data-only]'))n.hidden=!n.dataset.only.split(' ').includes(share.scope);
 clearTimeout(shareTimer);ready=new Promise(ok=>{shareTimer=setTimeout(()=>ok(preview()),target?250:0);});
}
const shareTeams=()=>share.scope==='team'?[teamOf(share.team)]:plan.teams.filter(t=>share.teams.has(t.id));
async function preview(){
 const mine=++drawing,box=$('pe-preview');if(!box)return null;if(!shareTeams().length){box.innerHTML='<p class="pe-hint">Escolha pelo menos um time.</p>';return null;}
 if(!box.firstElementChild)box.innerHTML='<p class="pe-hint">Montando a imagem…</p>';
 try{render||=await import('./planejador-imagem.mjs?v=20270102-v12');const el=await render.render({plan,teams:shareTeams(),people,comps:data.comps,filter,metrics:filter.metrics,logoOf,...pickOptions()});if(mine!==drawing)return ready;el.setAttribute('role','img');el.setAttribute('aria-label','Prévia da imagem');$('pe-preview')?.replaceChildren(el);return el;}
 catch(err){console.error(err);if(mine===drawing&&$('pe-preview'))$('pe-preview').innerHTML='<p class="pe-hint">Não consegui montar a imagem. Troque o formato ou tente de novo.</p>';return null;}
}
const pickOptions=()=>({scope:share.scope,size:share.size,theme:share.theme,title:share.title.trim()||plan.name,by:plan.by,data:share.data&&!!filter.metrics.length,staff:share.staff,out:share.out,rumor:share.rumor,legend:share.legend,look:C.cleanLook(ui)});
const fileName=ext=>(norm((share.scope==='team'?teamOf(share.team).name+' ':'')+(share.title||plan.name)).slice(0,50)||'planejamento')+'.'+ext;
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);}
async function copyText(text){try{await navigator.clipboard.writeText(text);return true;}catch{const a=document.createElement('textarea');a.value=text;dialog.append(a);a.select();const ok=document.execCommand('copy');a.remove();return ok;}}
const scoped=()=>({...plan,teams:shareTeams()});
let lastLink={};
async function makeLink(){
 const look={filter,split:ui.split,stats:ui.stats,out:ui.out,rumor:share.rumor,...C.cleanLook(ui),view:share.scope==='team'?'team':share.scope==='moves'?'moves':'sheet'},payload=await C.packShare(scoped(),look);
 if(lastLink.payload===payload)return lastLink;
 try{
  const r=await fetch(LINKS,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({payload}),signal:AbortSignal.timeout(15000)}),d=await r.json();
  if(!r.ok||!/^[\w-]{12}$/.test(d.id||''))throw Error(d.error);
  return lastLink={payload,short:true,url:location.origin+location.pathname+'#s='+d.id};
 }catch(e){console.warn('Link curto',e);return {url:location.origin+location.pathname+'#p='+await C.encodePlan(scoped())};}
}
async function deliver(kind){
 if(kind==='link'){
  const {url,short}=await makeLink(),box=$('pe-link');if(!box)return;box.hidden=false;box.querySelector('input').value=url;
  const done=await copyText(url);toast(short?(done?'Link copiado. Ele vale por 1 ano.':'Link pronto. Toque em Copiar.'):'O link curto não respondeu. Este link longo também funciona'+(done?' e já foi copiado.':'.'));return;
 }
 if(kind==='text'){toast(await copyText(C.asText(plan,shareTeams(),{staff:share.staff,out:share.out,rumor:share.rumor}))?'Texto copiado, pronto para o WhatsApp.':'Não consegui copiar o texto.');return;}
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

/* ---------- menu do botão direito ---------- */
function setStatus(u,st){const {t,p}=entry(u);change(()=>{p.st=st;if(!C.isOut(p)&&p.st!=='sai')delete p.to;C.syncOrigin(plan,t,p);});}
const ctx=$('pe-ctx');let ctxFrom=null;
const item=(act,label,data='',cls='')=>`<button type="button" role="menuitem" tabindex="-1" class="${cls}" data-act="${act}" ${data}>${esc(label)}</button>`;
function teamItems(id){const d=`data-team="${id}"`,i=plan.teams.findIndex(t=>t.id===id);
 return (ui.view==='team'?'':item('open-team','Abrir o time',d))+item('team-swap','Trocar por outro time',d)+item('team-status','Mudar situação de todos',d)+item('team-clear','Limpar time',d)+item('refresh','Atualizar elenco',d)+item('edit-team','Nome, cor e escudo',d)+item('share','Compartilhar só este time',d)+(i?item('team-move','Mover para a esquerda',d+' data-n="-1"'):'')+(i<plan.teams.length-1?item('team-move','Mover para a direita',d+' data-n="1"'):'')+item('team-remove','Tirar time da planilha',d,'is-danger');}
function personItems(u){const {t,p}=entry(u),d=`data-u="${u}"`,at=C.place(plan,t,p);
 return item('edit','Abrir detalhes',d)+`<div class="pe-ctx-status" role="group" aria-label="Situação">${Object.entries(STATUS).map(([k,s])=>`<button type="button" role="menuitemradio" tabindex="-1" aria-checked="${k===p.st}" data-act="ctx-status" data-st="${k}" ${d} style="--st:${s.color}">${esc(s.label)}</button>`).join('')}</div>`
  +(C.isOut(p)?'':item('ctx-cap',p.cap?'Tirar de capitão':'Marcar como capitão',d))+(STATUS[p.st].kind==='maybe'&&(p.side||at!=='_RUMOR')?item('ctx-side',p.side?'Voltar para a função se houver vaga':'Deixar só em Rumores',d):'')+item('ctx-remove','Tirar da planilha',d,'is-danger');}
function roleItems(id){
 const r=roleBy(id),d=`data-role="${esc(id)}"`,off=plan.roles.filter(x=>!x.on).slice(0,4).map(x=>item('role-show','Mostrar '+x.name+' de novo',`data-role="${esc(x.id)}"`)).join(''),end=off+item('roles','Ver todas as funções');
 if(!r)return (id==='_OUT'?item('role-outs','Esconder saídas'):id==='_RUMOR'?item('role-rumors','Esconder rumores'):'')+item('role-new','Adicionar função')+end;
 return item('role-rename','Renomear',d)+item('role-new','Adicionar função acima',d+' data-n="0"')+item('role-new','Adicionar função abaixo',d+' data-n="1"')+item('role-seats','Adicionar uma vaga',d+' data-n="1"')+(r.n>1?item('role-seats','Tirar uma vaga',d+' data-n="-1"'):'')+(C.canMoveRole(plan,id,-1)?item('role-move','Mover para cima',d+' data-n="-1"'):'')+(C.canMoveRole(plan,id,1)?item('role-move','Mover para baixo',d+' data-n="1"'):'')+end+(r.on?item('role-remove','Remover função',d,'is-danger'):'');}
const roleMenu=(id,x,y,from)=>menuFor(roleItems(id),(id==='_OUT'?'Saídas':roleName(id))+' · todos os times',x,y,from);
function menuFor(items,name,x,y,from){ctxFrom=from;ctx.innerHTML='<p>'+esc(name)+'</p>'+items;ctx.setAttribute('aria-label',name);ctx.hidden=false;const w=ctx.offsetWidth,h=ctx.offsetHeight;ctx.style.left=Math.max(8,Math.min(x,innerWidth-w-8))+'px';ctx.style.top=Math.max(8,Math.min(y,innerHeight-h-8))+'px';ctx.querySelector('button').focus({preventScroll:true});}
function shutMenu(back){if(ctx.hidden)return;ctx.hidden=true;if(back)ctxFrom?.focus?.();}
function menuAt(target,x,y){
 const box=plan&&target.closest?.('#pe-view [data-role-menu],#pe-view [data-u],#pe-view [data-team],#pe-view [data-drop]');if(!box||box.closest('.pe-moves'))return false;
 if(box.dataset.roleMenu)roleMenu(box.dataset.roleMenu,x,y,box.querySelector('.pe-rowname')||box);else if(box.dataset.u)menuFor(personItems(box.dataset.u),entry(box.dataset.u).p.name,x,y,box);else{const id=box.dataset.team||box.dataset.drop.split('|')[0];menuFor(teamItems(id),teamOf(id).name,x,y,box);}return true;
}
view.addEventListener('contextmenu',e=>{const q=e.target.getBoundingClientRect(),key=!e.clientX&&!e.clientY;if(menuAt(e.target,key?q.left:e.clientX,key?q.bottom:e.clientY))e.preventDefault();});
// Segurar o dedo faz o mesmo no celular (o iPhone não avisa com "contextmenu").
let hold,held=false;
view.addEventListener('touchstart',e=>{held=false;clearTimeout(hold);if(e.touches.length>1)return;const {clientX:x,clientY:y}=e.touches[0],el=e.target;hold=setTimeout(()=>{held=menuAt(el,x,y);},480);},{passive:true});
for(const k of ['touchmove','touchcancel'])view.addEventListener(k,()=>clearTimeout(hold),{passive:true});
view.addEventListener('touchend',e=>{clearTimeout(hold);if(held){e.preventDefault();held=false;}});
document.addEventListener('pointerdown',e=>{if(!ctx.contains(e.target))shutMenu();});
addEventListener('scroll',()=>shutMenu(),{passive:true});addEventListener('resize',()=>shutMenu());
ctx.addEventListener('keydown',e=>{const all=[...ctx.querySelectorAll('button')],i=all.indexOf(document.activeElement),d={ArrowDown:1,ArrowRight:1,ArrowUp:-1,ArrowLeft:-1}[e.key];if(d){e.preventDefault();all[(i+d+all.length)%all.length].focus();}else if(e.key==='Escape'||e.key==='Tab'){e.preventDefault();shutMenu(true);}});

/* ---------- cliques ---------- */
const actions={
 undo(){travel(past,future);toastBox.hidden=true;if(dialog.open){if(current?.type==='edit')editor(current.u);else if(current?.type==='teams')teamsDialog();else if(current?.type==='roles')rolesDialog();}},redo:()=>travel(future,past),
 close,teams:teamsDialog,roles:rolesDialog,plans:plansDialog,
 compact(){Object.assign(ui,isCompact()?C.LOOK:C.COMPACT);storeUI();draw();$('pe-filters').querySelector('[data-act="compact"]')?.focus();},
 'open-team'(b){ui.team=b.dataset.team;ui.view='team';storeUI();draw();},
 edit:b=>editor(b.dataset.u),pick:b=>picker(b.dataset.team,b.dataset.role),'edit-team':b=>teamEditor(b.dataset.team),
 status(b){setStatus(current.u,b.dataset.st);editor(current.u);},
 remove(){const {t,p}=entry(current.u);change(()=>t.people.splice(t.people.indexOf(p),1));close();toast(p.name+' saiu da planilha.',true);},
 'drop-photo'(){change(()=>{delete entry(current.u).p.photo;});editor(current.u);},
 'pick-status'(b){current.st=b.dataset.st;dialog.querySelector('[data-pick-status]').innerHTML=statusButtons(current.st,current.list,'pick-status');},
 'pick-person'(b){const c=current;close();addPerson(c.teamId,c.role,c.st,people.get(b.dataset.id));},
 'pick-new'(){const c=current;close();addPerson(c.teamId,c.role,c.st,null,c.q.trim().slice(0,40));},
 slot(b){const t=teamOf(ui.team),r=plan.roles.find(x=>x.id===b.dataset.role);change(()=>{const now=C.layout(plan,t).seats[r.id]+Number(b.dataset.n);t.extra[r.id]=now-r.n;if(!t.extra[r.id])delete t.extra[r.id];});view.querySelector(`[data-act="slot"][data-role="${CSS.escape(r.id)}"][data-n="${b.dataset.n}"]`)?.focus();},
 'team-up':b=>shift(+b.dataset.i,-1),'team-down':b=>shift(+b.dataset.i,1),
 'team-remove'(b){const t=teamOf(b.dataset.team);change(()=>plan.teams.splice(plan.teams.indexOf(t),1));if(current?.type==='teams')teamsDialog();else if(dialog.open)close();toast(t.name+' saiu da planilha.',true);},
 'team-add':b=>putTeam(makeTeam(b.dataset.name)),
 'team-new':()=>putTeam(C.newTeam(current.q.trim().slice(0,40),current.logo)),
 'team-swap':b=>swapDialog(b.dataset.team),
 'team-status'(b){const t=teamOf(b.dataset.team);current={type:'team-status',id:t.id};
  open('Situação de todos · '+t.name,`<p class="pe-hint">Vale para quem está no time agora. Rumores e quem já saiu não mudam.</p><label class="pe-switch"><input type="checkbox" id="pe-with-staff"><span>Mudar a comissão também</span></label>${statusButtons('',Object.keys(STATUS),'team-status-do')}`);},
 'team-status-do'(b){const t=teamOf(current.id),st=b.dataset.st,staff=$('pe-with-staff').checked;close();let n=0;change(()=>{n=C.statusAll(plan,t,st,staff);});toast(n?t.name+': '+n+(n===1?' pessoa':staff?' pessoas':' jogadores')+' em "'+STATUS[st].label+'".':'Ninguém para mudar em '+t.name+'.',n>0);},
 'team-clear'(b){const t=teamOf(b.dataset.team);let n=0;change(()=>{n=C.clearTeam(t);});toast(n?t.name+' ficou vazio.':t.name+' já estava vazio.',n>0);},
 'team-move'(b){const i=plan.teams.findIndex(t=>t.id===b.dataset.team),d=Number(b.dataset.n);change(()=>{const [t]=plan.teams.splice(i,1);plan.teams.splice(i+d,0,t);});},
 'team-menu'(b){const q=b.getBoundingClientRect();menuFor(teamItems(b.dataset.team),teamOf(b.dataset.team).name,q.left,q.bottom+4,b);},
 'ctx-status'(b){const {t,p}=entry(b.dataset.u),role=p.role;setStatus(b.dataset.u,b.dataset.st);toast(p.name+': '+STATUS[p.st].label.toLowerCase()+landed(t,p,C.isOut(p)?'_OUT':role),true);},
 'ctx-cap'(b){const {t,p}=entry(b.dataset.u);change(()=>{const on=!p.cap;for(const x of t.people)delete x.cap;if(on)p.cap=1;});},
 'ctx-side'(b){const {p}=entry(b.dataset.u);change(()=>{if(p.side)delete p.side;else p.side=1;});},
 'ctx-remove'(b){const {t,p}=entry(b.dataset.u);change(()=>t.people.splice(t.people.indexOf(p),1));toast(p.name+' saiu da planilha.',true);},
 'role-menu'(b){const q=b.getBoundingClientRect();roleMenu(b.dataset.role,q.right+4,q.top,b);},
 'role-new':b=>roleNew(b.dataset.role||'',b.dataset.n!=='0',!!b.dataset.back),'role-rename':b=>roleRename(b.dataset.role),
 'role-remove':b=>roleRemove(b.dataset.role,current?.type==='roles'),'role-hide'(){dropRole(current.id,'',current.back);},
 'role-show'(b){let ok;change(()=>{ok=C.showRole(plan,b.dataset.role);});toast(ok?roleName(b.dataset.role)+' voltou para a planilha.':'A parte principal já tem 4 vagas. Tire uma vaga de outra função antes.',ok);},
 'role-move'(b){change(()=>C.moveRole(plan,b.dataset.role,Number(b.dataset.n)));},
 'role-seats'(b){const r=roleBy(b.dataset.role),d=Number(b.dataset.n);let ok;change(()=>{ok=C.roleSeats(plan,r.id,d);});toast(ok?(d>0?'Mais uma vaga em ':'Uma vaga a menos em ')+r.name+'.':C.part(r)==='line'?'A parte principal tem no máximo 4 jogadores. Tire uma vaga de outra função antes.':'O limite é de 8 vagas por função.',ok);},
 'role-rumors'(){ui.rumor=false;storeUI();draw();toast('Rumores escondidos. Para voltar, marque Rumores nos filtros.');},
 'role-outs'(){ui.out=false;storeUI();draw();toast('Saídas escondidas. Para voltar, marque Saídas nos filtros.');},
 'plan-open'(b){use(plans[b.dataset.id]);close();},'plan-new'(){use(fresh('Planejamento '+(Object.keys(plans).length+1)));close();},
 'plan-blank'(){use(C.newPlan('Planejamento '+(Object.keys(plans).length+1)));teamsDialog();},
 'plan-copy'(){const p=structuredClone(plan);p.id=C.uid();p.name=(p.name+' (cópia)').slice(0,60);use(p);plansDialog();},
 'plan-remove'(b){const p=plans[b.dataset.id];if(!b.dataset.sure){b.dataset.sure='1';b.classList.add('pe-danger');b.textContent='Apagar?';return;}delete plans[p.id];if(p.id===plan.id)use(Object.values(plans)[0]);else store();plansDialog();},
 'keep-shared'(){const at=ui.view;use(plan);ui.view=at;toast('Salvo nos seus planejamentos.');},'leave-shared'(){if(mine){filter=mine.filter;ui=mine.ui;mine=null;scaleCache=new Map;}const all=Object.values(plans);use(all.find(p=>p.id===saved.cur)||all[0]||fresh());},
 refresh:b=>refreshDialog(b.dataset.team),'refresh-do':b=>refresh(current.team,!!b.dataset.all,b.parentElement),
 share:b=>plan.teams.length?shareDialog(b.dataset.scope||(b.dataset.team?'team':ui.view==='moves'?'moves':ui.view==='team'?'team':'all'),b.dataset.team):toast('Adicione um time antes de compartilhar.'),
 sort(b){search.sort=b.dataset.key;$('pe-players').innerHTML=playersTable();},more(){search.n+=60;$('pe-players').innerHTML=playersTable();},
 place(b){const p=people.get(b.dataset.id);if(!plan.teams.length)return teamsDialog();current={type:'place',id:p.i};const role=plan.roles.some(r=>r.id===p.r)?p.r:plan.roles[0].id;
  open('Pôr '+p.n+' em um time',`<div class="pe-fields"><label>Time <select id="pe-place-team">${options(plan.teams.map(t=>[t.id,t.name]),'')}</select></label><label>Função <select id="pe-place-role">${options(plan.roles.map(r=>[r.id,r.name]),role)}</select></label></div><p class="pe-label">Entra como</p>${statusButtons('',ADD,'place-do')}`);},
 'place-do'(b){const t=$('pe-place-team').value,r=$('pe-place-role').value,id=current.id;if(teamOf(t).people.some(p=>p.p===id&&!C.isOut(p)))return toast('Já está nesse time.');close();addPerson(t,r,b.dataset.st,people.get(id));}
};
actions['copy-link']=async()=>{const i=$('pe-link').querySelector('input');i.select();toast(await copyText(i.value)?'Link copiado.':'Selecione e copie o link.');};
actions['send-link']=()=>navigator.share({title:share.title||plan.name,url:$('pe-link').querySelector('input').value}).catch(()=>{});
for(const k of ['png','copy-png','native','pdf','xlsx','csv','text','link','backup'])actions[k]=b=>{b.disabled=true;deliver(k).catch(e=>toast(e.message||'Não deu certo. Tente de novo.')).finally(()=>{b.disabled=false;});};
function shift(i,d){change(()=>{const [t]=plan.teams.splice(i,1);plan.teams.splice(i+d,0,t);});$('pe-order').innerHTML=orderList();$('pe-order').querySelector(`[data-act="team-${d<0?'up':'down'}"][data-i="${i+d}"]`)?.focus();}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b&&!b.disabled&&plan&&ctx.contains(b))shutMenu();if(b&&!b.disabled&&plan)actions[b.dataset.act]?.(b);});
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
 if(to===t){change(()=>{if(role==='_OUT'){p.st='saiu';return;}if(C.isOut(p)){p.st=role==='_RUMOR'?'rumor':'fica';delete p.to;}
   if(role==='_RUMOR'){if(STATUS[p.st].kind!=='maybe')p.st='rumor';p.side=1;return;}
   const old=p.role;p.role=role;delete p.rq;delete p.side;
   // Rumor solto em cima de quem já está certo não troca os dois de lugar.
   if(over&&over!==p&&(STATUS[p.st].kind!=='maybe'||STATUS[over.st].kind==='maybe')){over.role=old;const a=t.people.indexOf(p),b=t.people.indexOf(over);[t.people[a],t.people[b]]=[over,p];}});
  const where=role==='_OUT'?'':landed(t,p,role);if(where)toast(p.name+where+'.',true);}
 else if(role!=='_OUT'){if(to.people.some(x=>!C.isOut(x)&&(p.p?x.p===p.p:norm(x.name)===norm(p.name))))return toast(p.name+' já está em '+to.name+'.');
  // Mudar de time registra a saída em um e a chegada no outro; em Rumores, só a conversa.
  const talk=role==='_RUMOR';let q;
  change(()=>{q=C.newPerson(p.name,talk?p.role:role,talk?'rumor':'chegou',{...(p.p?{p:p.p}:{}),...(p.photo?{photo:p.photo}:{}),...(talk?{side:1,...(p.rq?{rq:1}:{})}:{}),from:t.name});to.people=to.people.filter(x=>!(C.isOut(x)&&(p.p?x.p===p.p:norm(x.name)===norm(p.name))));to.people.push(q);if(STATUS[p.st].move==='in'||STATUS[p.st].kind==='maybe'){q.from=p.from||'';t.people.splice(t.people.indexOf(p),1);}else if(!C.isOut(p)){p.st=talk?'sai':'saiu';p.to=to.name;}});toast(p.name+(talk?' virou rumor em '+to.name:' foi de '+t.name+' para '+to.name)+landed(to,q,role)+'.',true);}
});
let width=innerWidth,resizing;addEventListener('resize',()=>{if(innerWidth===width||!plan||ui.view!=='sheet')return;width=innerWidth;clearTimeout(resizing);resizing=setTimeout(draw,150);});
document.addEventListener('error',e=>{const i=e.target;if(i.tagName==='IMG'&&i.closest?.('.pe,.pe-dialog')&&!i.dataset.failed){i.dataset.failed='1';if(i.classList.contains('pe-face')||i.classList.contains('pe-big')||i.classList.contains('pe-mug')){const s=document.createElement('span');s.className=i.className+' pe-initials';s.textContent=i.dataset.name||'';i.replaceWith(s);}else i.style.visibility='hidden';}},true);

/* ---------- início ---------- */
let saved={};
let mine=null;
const cleanFilter=f=>({...C.DEFAULT_FILTER,phase:f.phase==='final'?'final':'all',rumors:!!f.rumors,years:(Array.isArray(f.years)?f.years:C.DEFAULT_FILTER.years).filter(y=>data.comps.some(c=>c.year===y)),comps:(Array.isArray(f.comps)?f.comps:[]).filter(id=>data.comps.some(c=>c.id===id)),metrics:(Array.isArray(f.metrics)?f.metrics:C.DEFAULT_FILTER.metrics).filter(k=>Object.hasOwn(METRICS,k))});
async function openLink(){
 const m=location.hash.match(/^#(p|s)=(.+)$/);if(!m)return false;
 try{
  let got,look=null;
  if(m[1]==='p')got=await C.decodePlan(m[2]);
  else{
   if(!/^[\w-]{12}$/.test(m[2]))throw Error('Este link está incompleto.');
   let r,d;try{r=await fetch(LINKS+'/'+m[2],{signal:AbortSignal.timeout(15000)});d=await r.json();}catch{throw Error('Não consegui buscar este planejamento. Confira a internet e abra o link de novo.');}
   if(!r.ok||!d.ok)throw Error(r.status===404?'Este link não existe ou já venceu.':d.error);
   ({plan:got,look}=await C.unpackShare(d.payload));
  }
  // Sempre com identidade própria: abrir um link nunca mexe em um plano já salvo aqui.
  got.id=C.uid();plan=got;shared=true;past=[];future=[];
  if(look){mine||={filter,ui:{...ui}};filter=cleanFilter(look.filter||{});ui={...ui,...C.cleanLook(look),split:look.split===true,stats:look.stats!==false,out:look.out!==false,rumor:look.rumor!==false,view:['sheet','team','moves'].includes(look.view)?look.view:'sheet',team:plan.teams[0]?.id||''};scaleCache=new Map;}
  return true;
 }catch(e){toast(m[1]==='s'?e.message:'Este link de planejamento está incompleto.');history.replaceState(null,'',location.pathname);return false;}
}
addEventListener('hashchange',async()=>{if(await openLink())draw();});
async function start(){
 const r=await fetch(DATA);if(!r.ok)throw Error();data=await r.json();people=new Map(data.people.map(p=>[p.i,p]));data.byTeam=new Map;
 for(const t of data.teams)for(const n of [...(t.a||[]),t.n].map(norm))if(n===norm(t.n)||!data.byTeam.has(n))data.byTeam.set(n,t);
 const pref=read(FKEY,{}),f=pref.filter||{};ui={...ui,...pref.ui,...C.cleanLook(pref.ui)};if(!['sheet','team','moves','players'].includes(ui.view))ui.view='sheet';
 filter=cleanFilter(f);
 saved=read(KEY,{});for(const raw of Object.values(saved.plans||{}))try{const p=C.normalize(raw);plans[p.id]=p;}catch{}
 const first=!Object.keys(plans).length;if(!await openLink()){if(first){plan=fresh();store();}else plan=plans[saved.cur]||Object.values(plans)[0];}
 let fixed=0;for(const p of Object.values(plans))fixed+=C.applyFixes(p,data.fixes,people);if(fixed&&!shared)store();
 draw();freshPhotos();sync(!first);
}
start().catch(e=>{console.error(e);view.innerHTML='<div class="pe-empty"><p>Não consegui carregar os times e jogadores.</p><button type="button" class="pe-primary" onclick="location.reload()">Tentar de novo</button></div>';});
