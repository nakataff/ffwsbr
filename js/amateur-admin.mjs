// admin-amadores: form with live preview, saved tournaments and in-page creation of missing profiles.
import {esc,periodLabel,personHref,teamHref} from './career-client.mjs?v=20261018-career-chronology-v2';
import {profileRow,tournamentCard,tournamentHref} from './amateur-tournaments.mjs?v=20261226-amadores-v2';
const PUBLIC='https://cff-camp-notifications.nakataffb4.workers.dev/careers/amateurs',DRAFT='cff-amadores-rascunho';
const key=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const PLACES=[['1','Campeão'],['2','Vice-campeão'],...Array.from({length:97},(_,i)=>[String(i+3),i+3+'º lugar']),['','Só participou']];
const placeLabel=place=>PLACES.find(([v])=>v===String(place??''))[1];
const dateText=date=>periodLabel({date});
const split=text=>text.split(/[,;|\n\t]+/).map(v=>v.trim().slice(0,60)).filter(Boolean);
const imageSrc=v=>!v||v==='escudo.webp'?'/escudo.webp':/^(https:|data:|\/)/.test(v)?v:'/'+v;

// "1º LOOPS: nick, nick" per line. Without numbers, the order of the lines is the ranking.
export function parseResult(text){
 const teams=[];let title='',numbered=false;
 for(const raw of String(text).split('\n')){
  let line=raw.replace(/[*_~]/g,'').trim(),place=null;if(!line)continue;
  const medal=['🥇','🥈','🥉'].findIndex(m=>line.startsWith(m)),rank=line.match(/^#?(\d{1,2})\s*(?:[º°ª]|[.)\-–](?=\s))\s*(?:lugar\b)?\s*[:\-–]?\s*/i),word=line.match(/^(campe(?:ão|ões|ã|ao|oes)|vice(?:-campe(?:ão|ões|ao|oes))?)\s*[:\-–]\s*/i);
  if(medal>=0){place=medal+1;line=line.slice(2).trim();}
  else if(rank&&Number(rank[1])>0){place=Number(rank[1]);line=line.slice(rank[0].length);}
  else if(word){place=/^vice/i.test(word[1])?2:1;line=line.slice(word[0].length);}
  const cut=line.match(/\s*:\s*|\s+[-–—]\s+/);
  if(!cut&&!place){if(!teams.length&&!title)title=line.slice(0,100);continue;}
  const name=(cut?line.slice(0,cut.index):line).trim().slice(0,100);if(!name)continue;
  if(place)numbered=true;
  teams.push({name,place,players:cut?split(line.slice(cut.index+cut[0].length).replace(/\s+[-–—/•]\s+|\/|•/g,',')).slice(0,15):[]});
 }
 if(!numbered)teams.forEach((t,i)=>{t.place=i+1;});
 return {title,teams:teams.slice(0,20)};
}
async function readImage(file){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>12*1024*1024)throw Error('Escolha uma imagem PNG, JPG ou WebP de até 12 MB.');
 const bitmap=await createImageBitmap(file);
 try{
  for(const size of [256,192,128]){
   const canvas=document.createElement('canvas'),scale=Math.min(1,size/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
   const url=canvas.toDataURL('image/webp',.86);if(url.length<=90000)return url;
  }
 }finally{bitmap.close();}
 throw Error('Não foi possível reduzir esta imagem. Escolha outra.');
}

export function mountAmateurAdmin({root,call,valid}){
 const today=()=>new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date());
 let entries=[],editing=null,blocks=[],nonce=crypto.randomUUID(),dirty=false,busy=false,closed=false,cover='',mvp=null,view='player',draftTimer,uploading=0;
 const live=()=>!closed&&valid(),$=s=>root.querySelector(s);
 const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('cff-amadores'):null;channel?.unref?.();
 root.innerHTML=`<div class="am-top"><div><h1>Torneios amadores</h1><p class="admin-muted">Registre só quem você quiser. O perfil da equipe e dos jogadores se atualiza sozinho.</p></div><p class="am-count" data-count></p></div>
 <div class="am-toast" data-toast role="status" aria-live="polite" hidden></div>
 <div class="am-layout">
 <form class="admin-panel am-form" data-form novalidate>
  <div class="am-form-head"><h2 data-heading>Novo torneio</h2><div><button type="button" class="am-link" data-paste-open aria-expanded="false">Colar resultado pronto</button><button type="button" class="am-link" data-clear>Limpar</button></div></div>
  <div class="am-paste" data-paste hidden><label>Uma equipe por linha<textarea data-paste-text rows="5" placeholder="1º LOOPS: nick1, nick2, nick3, nick4&#10;2º Fúria do Morro: nick5, nick6, nick7, nick8"></textarea></label><p class="am-hint">Sem número, vale a ordem das linhas. As equipes coladas substituem as que estão no formulário.</p><button type="button" class="admin-btn" data-paste-apply>Preencher formulário</button></div>
  <div class="am-basics"><label class="am-cover" title="Logo do torneio"><input type="file" data-cover accept="image/png,image/jpeg,image/webp"><span data-cover-view></span></label>
   <div class="am-fields"><label>Nome do torneio<input name="name" maxlength="100" autocomplete="off" placeholder="Ex.: Copa do Bairro 2026"></label>
   <label>Data<span class="am-date"><input name="date" maxlength="10" autocomplete="off" inputmode="numeric" placeholder="DD/MM/AAAA"><button type="button" data-calendar aria-label="Abrir calendário"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"/></svg></button><input type="date" data-picker tabindex="-1" aria-hidden="true"></span><small>Também vale só o mês (11/2026) ou o ano.</small></label></div></div>
  <div class="am-teams" data-teams></div>
  <button type="button" class="am-add" data-add-team>+ Adicionar outra equipe</button>
  <details class="am-extra" data-extra><summary>Mais detalhes (opcional)</summary><div class="am-fields"><label>Organizador<input name="organizer" maxlength="80" autocomplete="off"></label><label>Premiação<input name="prize" maxlength="60" autocomplete="off" placeholder="Ex.: R$ 500"></label><label class="is-wide">Link do post ou da transmissão<input name="link" type="url" maxlength="1500" placeholder="https://…"></label></div></details>
  <div class="am-save"><p data-message role="status" aria-live="polite"></p><button type="submit" class="admin-btn admin-btn-primary">Salvar torneio</button></div>
 </form>
 <aside class="am-preview" aria-label="Prévia"><div class="am-preview-head"><h2>Como vai aparecer</h2><div class="am-tabs"><button type="button" data-view="player">Jogador</button><button type="button" data-view="team">Equipe</button><button type="button" data-view="page">Torneio</button></div></div><p class="am-hint" data-preview-label></p><div data-preview></div></aside>
 </div>
 <section class="am-saved"><div class="am-saved-head"><h2>Registrados</h2><div class="am-filters"><input type="search" data-search placeholder="Buscar torneio, equipe ou jogador" aria-label="Buscar torneio registrado" autocomplete="off"><select data-year aria-label="Ano"></select><label class="am-check"><input type="checkbox" data-pending> Só com alguém sem perfil</label></div></div><div class="am-list" data-list><p class="am-hint">Carregando…</p></div></section>`;
 const form=$('[data-form]'),field=name=>form.elements[name];
 const message=(text,error=false)=>{const el=$('[data-message]');el.textContent=text;el.classList.toggle('is-error',error);};
 function toast(html,action){const el=$('[data-toast]');el.innerHTML=html;el.hidden=!html;if(action)el.querySelector('button').onclick=action;}
 const player=(p,team)=>({id:p.id,name:p.name,team:team??(p.current||[]).map(t=>t.name).join(' · ')});
 const same=(a,b)=>!!a&&!!b&&(a.id?a.id===b.id:!b.id&&a.name.toLowerCase()===b.name.toLowerCase());

 // ---- Form state: every change refreshes the preview and keeps a draft in this browser.
 const collect=()=>({name:field('name').value.trim(),date:field('date').value.trim(),organizer:field('organizer').value.trim(),link:field('link').value.trim(),prize:field('prize').value.trim(),logo:cover,mvp:mvp&&{id:mvp.id,name:mvp.name},teams:blocks.map(b=>b.value())});
 function changed(){nonce=crypto.randomUUID();dirty=true;preview();clearTimeout(draftTimer);draftTimer=setTimeout(saveDraft,400);}
 function saveDraft(){clearTimeout(draftTimer);if(!dirty)return;try{localStorage.setItem(DRAFT,JSON.stringify({entry:collect(),editing:editing&&{id:editing.id,name:editing.name,revision:editing.revision}}));}catch{/* Private window or full storage: the form still works. */}}
 function dropDraft(){clearTimeout(draftTimer);dirty=false;try{localStorage.removeItem(DRAFT);}catch{}}
 function fill(entry,edit=null){
  editing=edit;form.reset();blocks=[];$('[data-teams]').replaceChildren();cover=entry?.logo||'';mvp=entry?.mvp||null;paintCover();
  field('name').value=entry?.name||'';field('date').value=entry?dateText(entry.date||''):today();if(entry&&!entry.date)field('date').value='';
  for(const name of ['organizer','prize','link'])field(name).value=entry?.[name]||'';
  $('[data-extra]').open=!!(entry?.organizer||entry?.prize||entry?.link);
  for(const team of entry?.teams?.length?entry.teams:[{place:1}])addBlock(team);
  $('[data-heading]').textContent=edit?'Editar '+edit.name:'Novo torneio';$('[data-clear]').textContent=edit?'Cancelar edição':'Limpar';form.querySelector('[type=submit]').textContent=edit?'Salvar alterações':'Salvar torneio';
  message('');nonce=crypto.randomUUID();dirty=false;preview();
 }
 function paintCover(){$('[data-cover-view]').innerHTML=cover?`<img src="${esc(imageSrc(cover))}" alt="Logo do torneio"><button type="button" data-cover-remove aria-label="Remover logo">×</button>`:'<b>+</b>Logo';}
 async function upload(input,apply){
  const file=input.files?.[0];if(!file)return;uploading++;
  try{const url=await readImage(file);if(live())apply(url);}catch(error){message(error.message,true);}finally{uploading--;input.value='';}
 }

 // ---- Shared dropdown: arrows, Enter and Escape work like a native list.
 function menu(input,box,{find,pick,enter}){
  let timer,sequence=0,options=[],active=-1;
  const close=()=>{clearTimeout(timer);sequence++;box.hidden=true;box.replaceChildren();options=[];active=-1;input.setAttribute('aria-expanded','false');};
  const mark=index=>{active=index;[...box.children].forEach((b,i)=>b.classList.toggle('is-active',i===active));box.children[active]?.scrollIntoView?.({block:'nearest'});};
  async function open(){
   const request=++sequence;let found=[];try{found=await find(input.value.trim());}catch{}
   if(request!==sequence||!live())return;options=found;active=-1;
   box.replaceChildren(...found.map(o=>{const b=document.createElement('button');b.type='button';b.tabIndex=-1;b.innerHTML=`${o.image===undefined?'':`<img src="${esc(imageSrc(o.image))}" width="28" height="28" alt="">`}<span><strong>${esc(o.label)}</strong>${o.note?`<small>${esc(o.note)}</small>`:''}</span>`;b.addEventListener('mousedown',e=>e.preventDefault());b.addEventListener('click',()=>{close();pick(o);});return b;}));
   box.hidden=!found.length;input.setAttribute('aria-expanded',String(!!found.length));
  }
  input.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(open,220);});
  input.addEventListener('blur',()=>setTimeout(close,120));
  input.addEventListener('keydown',event=>{
   if(event.key==='ArrowDown'||event.key==='ArrowUp'){if(!options.length)return;event.preventDefault();mark((active+(event.key==='ArrowDown'?1:active<0?0:-1)+options.length)%options.length);}
   else if(event.key==='Escape'){if(!box.hidden){event.preventDefault();close();}}
   else if(event.key==='Enter'){event.preventDefault();const o=options[active];close();if(o)pick(o);else enter();}
  });
  return {open,close};
 }

 // ---- One team: name, place and the players the admin wants to credit.
 const nextPlace=()=>{const used=new Set(blocks.map(b=>b.place.value));return PLACES.find(([v])=>!used.has(v))?.[0]??'';};
 function addBlock(team={}){
  const node=document.createElement('fieldset');node.className='am-team';
  node.innerHTML=`<legend class="am-sr">Equipe</legend><div class="am-team-head"><img data-logo src="/escudo.webp" width="44" height="44" alt=""><div class="am-pick"><input data-team maxlength="100" autocomplete="off" role="combobox" aria-expanded="false" aria-label="Equipe" placeholder="Nome da equipe"><div class="am-menu" data-team-menu hidden></div></div><select data-place aria-label="Colocação">${PLACES.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select><button type="button" class="am-icon" data-remove aria-label="Remover equipe">×</button></div>
  <div class="am-note" data-note></div>
  <ul class="am-players" data-players></ul>
  <div class="am-player-entry"><div class="am-pick"><input data-player maxlength="900" autocomplete="off" role="combobox" aria-expanded="false" aria-label="Adicionar jogadores" placeholder="Nick e Enter, ou vários separados por vírgula"><div class="am-menu" data-player-menu hidden></div></div><button type="button" class="admin-btn admin-btn-ghost" data-roster>Puxar elenco atual</button></div>`;
  const q=s=>node.querySelector(s),input=q('[data-team]'),nick=q('[data-player]'),place=q('[data-place]'),note=q('[data-note]');
  let players=(team.players||[]).map(p=>({...p})),teamId=team.teamId||'',logo='',saved=null,sequence=0,adding=Promise.resolve(),swap=-1;
  const here=()=>node.isConnected&&live(),bad=error=>{if(here())message(error.message,true);};
  place.value=String(team.place??'');input.value=team.name||'';
  const block={node,place,input,addTyped,value:()=>({teamId,name:input.value.trim(),logo,place:place.value?Number(place.value):null,players:players.map(p=>({id:p.id||'',name:p.name}))}),paint};
  function paint(){
   const missing=players.filter(p=>!p.id&&!p.homonyms).length;
   q('[data-players]').innerHTML=players.map((p,i)=>`<li class="${p.id?'is-linked':''}"><button type="button" class="am-star" data-mvp="${i}" aria-pressed="${same(mvp,p)}" title="Marcar como MVP">MVP</button><span><strong>${esc(p.name)}</strong><small>${p.id?esc(p.team||'Com perfil'):p.homonyms?'Mais de um perfil com esse nome':'Sem perfil no site'}</small></span>${p.id||p.homonyms?'':`<button type="button" class="am-link" data-create="${i}">Criar perfil</button>`}<button type="button" class="am-link" data-swap="${i}">${p.id?'Trocar':'Buscar'}</button><button type="button" class="am-icon" data-drop="${i}" aria-label="Remover ${esc(p.name)}">×</button></li>`).join('')+(missing>1?`<li class="am-bulk"><button type="button" class="am-link" data-create-all>Criar perfil dos ${missing} sem cadastro</button></li>`:'');
  }
  const refresh=()=>{changed();paint();};
  function add(p,at=-1){
   const twin=players.findIndex((x,i)=>i!==at&&(same(x,p)||!!p.id&&!x.id&&key(x.name)===key(p.name)));
   if(at>=0&&players[at]){if(same(mvp,players[at]))mvp=p;players[at]=p;if(twin>=0)players.splice(twin,1);}
   else if(twin>=0){if(p.id&&!players[twin].id)players[twin]=p;}
   else if(players.length>=15){message('Use até 15 jogadores por equipe.',true);return;}
   else players.push(p);
   refresh();
  }
  // Case, accents and the nicks saved in "Outros nicks" all lead to the same profile.
  async function resolve(nicks){
   try{
    return (await call('amateurPlayers',{names:nicks})).players.map(({name,matches})=>{
     const mine=matches.filter(p=>p.current.some(t=>teamId?t.id===teamId:key(t.name)===key(input.value))),hit=matches.length===1?matches[0]:mine.length===1?mine[0]:null;
     return hit?player(hit):{id:'',name,homonyms:matches.length>1};
    });
   }catch(error){bad(Error('Não deu para conferir os perfis agora: '+error.message));return nicks.map(name=>({id:'',name}));}
  }
  // Calls are queued: two quick Enters keep their order, and saving waits for both.
  function addTyped(names){
   const nicks=(names||split(nick.value)).slice(0,30),at=names?-1:swap;if(!names){nick.value='';swap=-1;}
   if(nicks.length)adding=adding.then(async()=>{const found=await resolve(nicks);if(here())found.forEach((p,i)=>add(p,i===0?at:-1));});
   return adding;
  }
  const playerMenu=menu(nick,q('[data-player-menu]'),{enter:()=>addTyped(),
   find:async query=>{
    if(key(query).length<2||/[,;]/.test(query))return [];
    const found=(await call('search',{query,limit:6})).entries||[];
    return [...found.map(p=>({label:p.name,note:player(p).team||'Sem equipe',person:player(p)})),{label:'Usar só o nome “'+query+'”',note:'Sem ligar a um perfil',person:{id:'',name:query.slice(0,60)}}];
   },
   pick:o=>{const at=swap;swap=-1;nick.value='';add(o.person,at);nick.focus();}});
  async function checkTeam(id=''){
   const name=input.value.trim(),request=++sequence;saved=null;teamId='';logo='';note.textContent='';q('[data-logo]').src='/escudo.webp';if(key(name).length<2){preview();return;}
   try{
    const result=await call('resolveTeam',{name:id||name});if(request!==sequence||!here())return;
    saved=result.team;
    if(saved){teamId=saved.id;logo=saved.logo||'';q('[data-logo]').src=imageSrc(logo);note.innerHTML=`<span class="is-ok">Aparece no perfil de ${esc(saved.name)}</span>`;}
    else note.innerHTML=`<span>Equipe sem página no site.</span><button type="button" class="am-link" data-new-team>Criar página</button>${(result.similar||[]).slice(0,3).map(t=>`<button type="button" class="am-link" data-similar="${esc(t.name)}">É ${esc(t.name)}?</button>`).join('')}`;
    preview();
   }catch(error){if(request===sequence)bad(error);}
  }
  const setTeam=name=>{input.value=name;changed();checkTeam();};
  menu(input,q('[data-team-menu]'),{enter:()=>nick.focus(),
   find:async query=>key(query).length<2?[]:((await call('teams',{query,limit:6})).entries||[]).map(t=>({label:t.name,note:t.players?t.players+' no elenco atual':'',image:t.logo||''})),
   pick:o=>{setTeam(o.label);nick.focus();}});
  input.addEventListener('input',()=>{teamId='';});input.addEventListener('change',()=>checkTeam());
  note.addEventListener('click',event=>{
   const similar=event.target.closest('[data-similar]');if(similar){setTeam(similar.dataset.similar);return;}
   if(event.target.closest('[data-new-team]'))newTeam();
  });
  function newTeam(){
   const name=input.value.trim();let badge='';sequence++;
   note.innerHTML=`<div class="am-new-team"><label class="am-cover is-small"><input type="file" accept="image/png,image/jpeg,image/webp"><span><b>+</b>Escudo</span></label><label>Sigla<input data-short maxlength="12" autocomplete="off" value="${esc(name.split(/\s+/).map(w=>w[0]).join('').slice(0,4).toUpperCase())}"></label><button type="button" class="admin-btn" data-confirm>Criar página de ${esc(name)}</button><button type="button" class="am-link" data-cancel>Cancelar</button></div>`;
   note.querySelector('[type=file]').addEventListener('change',event=>{event.stopPropagation();upload(event.target,url=>{badge=url;const view=note.querySelector('.am-cover span');if(view)view.innerHTML=`<img src="${esc(url)}" alt="">`;});});
   note.querySelector('[data-cancel]').onclick=()=>checkTeam();
   note.querySelector('[data-confirm]').onclick=async event=>{
    const button=event.currentTarget;button.disabled=true;
    try{const {team:made}=await call('saveTeam',{nonce:crypto.randomUUID(),name,short:note.querySelector('[data-short]').value.trim(),logo:badge,state:'active'});if(!here())return;message('Página de '+made.name+' criada.');setTeam(made.name);}
    catch(error){button.disabled=false;bad(error);}
   };
  }
  async function create(list,button){
   button.disabled=true;
   try{
    const {people}=await call('createPeople',{nonce:crypto.randomUUID(),mode:'none',people:list.map(p=>({name:p.name,role:'player'}))});if(!here())return;
    for(const made of people){const at=players.findIndex(p=>!p.id&&key(p.name)===key(made.name));if(at>=0)add({id:made.id,name:made.name,team:'Perfil criado agora'},at);}
    message(people.length===1?'Perfil de '+people[0].name+' criado.':people.length+' perfis criados.');
   }catch(error){button.disabled=false;bad(error);}
  }
  q('[data-players]').addEventListener('click',event=>{
   const b=event.target.closest('button');if(!b)return;const d=b.dataset;
   if('createAll' in d){create(players.filter(p=>!p.id&&!p.homonyms),b);return;}
   const index=Number(d.mvp??d.drop??d.swap??d.create),p=players[index];if(!p)return;
   if(d.create!==undefined)create([p],b);
   else if(d.mvp!==undefined){mvp=same(mvp,p)?null:p;changed();blocks.forEach(x=>x.paint());}
   else if(d.drop!==undefined){if(same(mvp,p))mvp=null;swap=-1;players.splice(index,1);refresh();}
   else{swap=index;nick.value=p.name;nick.focus();nick.select();playerMenu.open();}
  });
  q('[data-roster]').onclick=async event=>{
   const name=input.value.trim(),button=event.currentTarget;if(!name){message('Escolha a equipe antes de puxar o elenco.',true);input.focus();return;}
   button.disabled=true;
   try{const result=await call('teamDetail',{teamName:name,scope:'current',kind:'player',limit:15});if(!here())return;for(const p of result.entries)add({id:p.personId,name:p.name,team:result.team.name});message(result.entries.length?'Elenco atual adicionado. Remova quem não jogou.':'Esta equipe não tem jogadores no elenco atual.');}
   catch(error){bad(error);}finally{button.disabled=false;}
  };
  q('[data-remove]').onclick=()=>{
   if(blocks.length===1){message('O torneio precisa de pelo menos uma equipe.',true);return;}
   if(players.some(p=>same(mvp,p)))mvp=null;blocks=blocks.filter(b=>b!==block);node.remove();changed();
  };
  blocks.push(block);$('[data-teams]').append(node);paint();if(team.name)checkTeam(teamId);
  if(team.typed?.length)addTyped(team.typed);
  return block;
 }

 // ---- Preview: the same markup used by the public pages.
 function preview(){
  const entry={id:'previa',...collect()};entry.name||='Nome do torneio';entry.teams=entry.teams.filter(t=>t.name).sort((a,b)=>(a.place??100)-(b.place??100));
  const label=$('[data-preview-label]'),box=$('[data-preview]'),team=entry.teams[0],who=entry.teams.flatMap(t=>t.players.map(p=>({team:t,player:p})))[0];let html='';
  root.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));
  if(view==='player'){label.textContent=who?'No perfil de '+who.player.name+', seção Torneios amadores.':'Adicione um jogador para ver o perfil dele.';if(who)html=profileRow({entry,team:who.team},who.player.id||'sem-perfil');}
  else if(view==='team'){label.textContent=team?'No perfil de '+team.name+', seção Torneios amadores.':'Escolha uma equipe para ver o perfil dela.';if(team)html=profileRow({entry,team});}
  else{label.textContent='Em Outros torneios, aba Amadores.';html=tournamentCard(entry,Object.fromEntries(entry.teams.filter(t=>t.teamId).map(t=>[t.teamId,{logo:t.logo}])));}
  box.innerHTML=html;box.querySelectorAll('a').forEach(a=>{a.removeAttribute('href');});
 }

 // ---- Saved tournaments.
 const missing=e=>e.teams.reduce((n,t)=>n+t.players.filter(p=>!p.id).length,0);
 function paintList(){
  const q=key($('[data-search]').value),year=$('[data-year]').value,pending=$('[data-pending]').checked;
  const found=entries.filter(e=>(!year||e.date.startsWith(year))&&(!pending||missing(e))&&(!q||key([e.name,e.organizer,...e.teams.flatMap(t=>[t.name,...t.players.map(p=>p.name)])].join(' ')).includes(q)));
  $('[data-list]').innerHTML=found.map(e=>`<article class="am-row">${e.logo?`<img src="${esc(imageSrc(e.logo))}" width="48" height="48" alt="" loading="lazy">`:''}<div><h3>${esc(e.name)}</h3><p>${esc(dateText(e.date))} · ${e.teams.length} ${e.teams.length===1?'equipe':'equipes'}</p><p><b>${esc(placeLabel(e.teams[0].place))}:</b> ${esc(e.teams[0].name)}</p>${missing(e)?`<p class="am-warn">${missing(e)} ${missing(e)===1?'jogador':'jogadores'} sem perfil</p>`:''}</div><div class="am-row-actions"><button type="button" class="admin-btn" data-edit="${esc(e.id)}">Editar</button><button type="button" class="am-link" data-copy="${esc(e.id)}">Nova edição</button><a class="am-link" href="${esc(tournamentHref(e.id))}" target="_blank" rel="noopener">Ver no site</a><button type="button" class="am-link is-danger" data-delete="${esc(e.id)}">Excluir</button></div></article>`).join('')||`<p class="am-hint">${entries.length?'Nada encontrado com esses filtros.':'Nenhum torneio registrado ainda. O primeiro aparece aqui assim que você salvar.'}</p>`;
 }
 function paintEntries(){
  entries.sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt-a.createdAt);
  const select=$('[data-year]'),chosen=select.value,years=[...new Set(entries.map(e=>e.date.slice(0,4)))];select.innerHTML='<option value="">Todos os anos</option>'+years.map(y=>`<option>${esc(y)}</option>`).join('');select.value=years.includes(chosen)?chosen:'';
  const people=new Set(entries.flatMap(e=>e.teams.flatMap(t=>t.players.map(p=>p.id||key(p.name)))));
  $('[data-count]').textContent=entries.length?`${entries.length} ${entries.length===1?'torneio':'torneios'} · ${people.size} ${people.size===1?'jogador':'jogadores'}`:'';paintList();
 }
 async function refresh(){
  try{const result=await call('amateurList');if(!live())return;entries=result.entries;paintEntries();}
  catch(error){if(live()){$('[data-list]').innerHTML=`<p class="am-hint">${esc(error.message)}</p><button type="button" class="admin-btn" data-retry>Tentar novamente</button>`;}}
 }
 // Replaces this browser's copy of the public list and tells open profile tabs to read it.
 async function announce(){try{await fetch(PUBLIC,{cache:'reload',signal:AbortSignal.timeout(8000)});}catch{}if(!closed)channel?.postMessage('changed');}
 const put=entry=>{entries=[entry,...entries.filter(e=>e.id!==entry.id)];paintEntries();announce();};
 const lock=value=>{busy=value;form.querySelector('[type=submit]').disabled=value;};

 async function save(event){
  event.preventDefault();if(busy||!live())return;
  if(uploading){message('Espere a imagem terminar de carregar.',true);return;}
  lock(true);message('Salvando…');
  try{
   await Promise.all(blocks.map(b=>b.addTyped()));if(!live())return;
   const body=collect();
   if(key(body.name).length<2){field('name').focus();throw Error('Informe o nome do torneio.');}
   if(!body.date){field('date').focus();throw Error('Informe a data ou pelo menos o ano.');}
   const empty=blocks.find((b,i)=>!body.teams[i].name);if(empty){empty.input.focus();throw Error('Informe o nome da equipe ou remova o bloco vazio.');}
   const {entry}=await call('amateurSave',{nonce,...(editing?{id:editing.id,revision:editing.revision}:{}),...body,teams:body.teams.map(({logo,...t})=>t)});
   if(!live())return;const links=[`<a href="${esc(tournamentHref(entry.id))}" target="_blank" rel="noopener">Torneio</a>`,...entry.teams.filter(t=>t.teamId).map(t=>`<a href="${esc(teamHref(t.name))}" target="_blank" rel="noopener">${esc(t.name)}</a>`),...entry.teams.flatMap(t=>t.players).filter(p=>p.id).map(p=>`<a href="${esc(personHref(p.id))}" target="_blank" rel="noopener">${esc(p.name)}</a>`)];
   dropDraft();fill(null);put(entry);toast(`<strong>${esc(entry.name)} já está no site.</strong><span>${links.join('')}</span>`);$('[data-toast]').scrollIntoView?.({block:'nearest',behavior:'smooth'});
  }catch(error){if(live())message(error.message,true);}
  finally{if(!closed)lock(false);}
 }
 async function onList(event){
  const b=event.target.closest('button');if(!b||busy)return;const d=b.dataset;
  if('retry' in d){refresh();return;}
  const entry=entries.find(e=>e.id===(d.edit||d.copy||d.delete));if(!entry)return;
  if(d.delete){
   b.disabled=true;
   try{
    await call('amateurDelete',{nonce:crypto.randomUUID(),id:entry.id,revision:entry.revision});if(!live())return;
    if(editing?.id===entry.id){dropDraft();fill(null);}
    entries=entries.filter(e=>e!==entry);paintEntries();announce();
    toast(`<strong>${esc(entry.name)} excluído.</strong><span><button type="button" class="admin-btn">Desfazer</button></span>`,async ()=>{try{const back=await call('amateurRestore',{nonce:crypto.randomUUID(),id:entry.id});if(live()){put(back.entry);toast(`<strong>${esc(entry.name)} voltou para o site.</strong>`);}}catch(error){if(live())toast(`<strong>${esc(error.message)}</strong>`);}});
    $('[data-toast]').scrollIntoView?.({block:'nearest',behavior:'smooth'});
   }catch(error){b.disabled=false;if(live())toast(`<strong>${esc(error.message)}</strong>`);}
   return;
  }
  if(dirty&&!confirm('Descartar o que está no formulário?'))return;
  dropDraft();toast('');
  if(d.edit)fill(entry,entry);
  else{fill({name:entry.name.replace(/\s*\b20\d{2}\b/,'').trim()+' '+today().slice(-4),date:'',organizer:entry.organizer,prize:entry.prize,logo:entry.logo});field('date').value=today();changed();}
  form.scrollIntoView?.({block:'start',behavior:'smooth'});field('name').focus({preventScroll:true});
 }

 form.addEventListener('submit',save);
 form.addEventListener('input',event=>{if(!event.target.matches('[type=file],[data-paste-text],[data-player],[data-picker],[data-short]'))changed();});
 form.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.matches('[name],[data-short]'))event.preventDefault();});
 $('[data-cover]').addEventListener('change',event=>upload(event.target,url=>{cover=url;paintCover();changed();}));
 $('[data-cover-view]').addEventListener('click',event=>{if(event.target.closest('[data-cover-remove]')){event.preventDefault();cover='';paintCover();changed();}});
 const picker=$('[data-picker]');$('[data-calendar]').onclick=()=>{try{picker.showPicker();}catch{field('date').focus();}};
 picker.addEventListener('change',()=>{if(picker.value){field('date').value=picker.value.split('-').reverse().join('/');changed();}});
 $('[data-add-team]').onclick=()=>{if(blocks.length>=20){message('Use até 20 equipes por torneio.',true);return;}const block=addBlock({place:nextPlace()});changed();block.input.focus();};
 $('[data-clear]').onclick=()=>{if(dirty&&!confirm(editing?'Descartar as alterações?':'Limpar o formulário?'))return;dropDraft();fill(null);};
 const paste=$('[data-paste]'),pasteButton=$('[data-paste-open]');
 pasteButton.onclick=()=>{paste.hidden=!paste.hidden;pasteButton.setAttribute('aria-expanded',String(!paste.hidden));if(!paste.hidden)$('[data-paste-text]').focus();};
 $('[data-paste-apply]').onclick=()=>{
  const {title,teams}=parseResult($('[data-paste-text]').value);if(!teams.length){message('Não encontrei equipes no texto. Use uma linha por equipe, como “1º LOOPS: nick1, nick2”.',true);return;}
  if(title&&!field('name').value.trim())field('name').value=title;
  mvp=null;blocks=[];$('[data-teams]').replaceChildren();for(const {players,...t} of teams)addBlock({...t,typed:players});
  changed();$('[data-paste-text]').value='';pasteButton.click();message(teams.length===1?'1 equipe preenchida. Confira os jogadores.':teams.length+' equipes preenchidas. Confira os jogadores.');
 };
 root.querySelectorAll('[data-view]').forEach(b=>{b.onclick=()=>{view=b.dataset.view;preview();};});
 $('[data-search]').addEventListener('input',paintList);$('[data-year]').addEventListener('change',paintList);$('[data-pending]').addEventListener('change',paintList);$('[data-list]').addEventListener('click',onList);
 addEventListener('pagehide',saveDraft);

 fill(null);
 try{
  const draft=JSON.parse(localStorage.getItem(DRAFT)||'null');
  if(draft?.entry){fill(draft.entry,draft.editing||null);dirty=true;message('Recuperamos o que você tinha começado a preencher.');}
 }catch{dropDraft();}
 refresh();
 return ()=>{saveDraft();closed=true;removeEventListener('pagehide',saveDraft);clearTimeout(draftTimer);channel?.close();root.replaceChildren();};
}
