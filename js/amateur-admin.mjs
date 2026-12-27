// admin-amadores: form with live preview, saved tournaments and in-page creation of missing profiles.
import {esc,periodLabel,teamHref} from './career-client.mjs?v=20261018-career-chronology-v2';
import {average,personRow,playerHref,teamRow,tournamentCard,tournamentHref} from './amateur-tournaments.mjs?v=20261227-liquipedia-v1';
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
 try{return reduce(bitmap,bitmap.width,bitmap.height);}finally{bitmap.close();}
}
function reduce(source,width,height){
 for(const size of [256,192,128]){
  const canvas=document.createElement('canvas'),scale=Math.min(1,size/Math.max(width,height));canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
  canvas.getContext('2d').drawImage(source,0,0,canvas.width,canvas.height);
  const url=canvas.toDataURL('image/webp',.86);if(url.length<=90000)return url;
 }
 throw Error('Não foi possível reduzir esta imagem. Escolha outra.');
}
const openImage=(url,cors)=>new Promise((done,fail)=>{
 const img=new Image(),timer=setTimeout(()=>{img.src='';fail(Error());},8000);if(cors){img.crossOrigin='anonymous';img.referrerPolicy='no-referrer';}
 img.onload=()=>{clearTimeout(timer);done(img);};img.onerror=()=>{clearTimeout(timer);fail(Error());};img.src=url;
});
// Keeps a small copy when the other site allows it, so the logo survives if the link stops working.
export async function linkedImage(value){
 let url;try{url=new URL(value.trim().replace(/^http:/i,'https:'));}catch{}
 if(url?.protocol!=='https:'||url.username||url.password||url.href.length>1500)throw Error('Cole o link completo da imagem, começando com https://.');
 try{const img=await openImage(url.href,true);return reduce(img,img.naturalWidth,img.naturalHeight);}catch{}
 try{await openImage(url.href,false);}catch{throw Error('Não consegui abrir essa imagem. Use o link direto dela, que costuma terminar em .png, .jpg ou .webp.');}
 return url.href;
}

export function mountAmateurAdmin({root,call,valid}){
 const today=()=>new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date());
 let entries=[],listed=false,editing=null,blocks=[],nonce=crypto.randomUUID(),dirty=false,busy=false,closed=false,cover='',logos=[],logoFiles=[],logoRequest=0,mvp=null,view='player',ranks=[],draftTimer,uploading=0;
 const live=()=>!closed&&valid(),$=s=>root.querySelector(s);
 const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('cff-amadores'):null;channel?.unref?.();
 root.innerHTML=`<div class="am-top"><div><h1>Torneios amadores</h1><p class="admin-muted">Registre só quem você quiser. O perfil da equipe e dos jogadores se atualiza sozinho.</p></div><p class="am-count" data-count></p></div>
 <div class="am-toast" data-toast role="status" aria-live="polite" hidden></div>
 <div class="am-layout">
 <form class="admin-panel am-form" data-form novalidate>
  <div class="am-form-head"><h2 data-heading>Novo torneio</h2><div><button type="button" class="am-link" data-paste-open aria-expanded="false">Colar resultado ou Liquipedia</button><button type="button" class="am-link" data-clear>Limpar</button></div></div>
  <div class="am-paste" data-paste hidden><label>Código da página da Liquipedia ou uma equipe por linha<textarea data-paste-text rows="5" placeholder="1º LOOPS: nick1, nick2, nick3, nick4&#10;2º Fúria do Morro: nick5, nick6, nick7, nick8"></textarea></label><p class="am-hint">Na Liquipedia, abra Edit na página do torneio, copie tudo e cole aqui: nome, data final, logo, colocações, elencos e MVP são preenchidos. Em texto simples, vale o número ou a ordem das linhas. O que for colado substitui as equipes do formulário.</p><button type="button" class="admin-btn" data-paste-apply>Preencher formulário</button></div>
  <div class="am-basics"><label class="am-cover" title="Logo do torneio"><input type="file" data-cover accept="image/png,image/jpeg,image/webp"><span data-cover-view></span></label><button type="button" class="am-link am-cover-link" data-cover-link aria-expanded="false">Usar link</button>
   <div class="am-fields"><label>Nome do torneio<input name="name" maxlength="100" autocomplete="off" placeholder="Ex.: Copa do Bairro 2026"></label>
   <label>Data<span class="am-date"><input name="date" maxlength="10" autocomplete="off" inputmode="numeric" placeholder="DD/MM/AAAA"><button type="button" data-calendar aria-label="Abrir calendário"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"/></svg></button><input type="date" data-picker tabindex="-1" aria-hidden="true"></span><small>Também vale só o mês (11/2026) ou o ano.</small></label></div>
   <div class="am-link-row" data-cover-link-row hidden><input type="url" data-link maxlength="1500" autocomplete="off" aria-label="Link da logo do torneio" placeholder="https://… link da imagem"><button type="button" class="admin-btn" data-link-use>Usar imagem</button></div></div>
  <div class="am-teams" data-teams></div>
  <button type="button" class="am-add" data-add-team>+ Adicionar outra equipe</button>
  <details class="am-extra" data-rank><summary>Top 5 MVP (opcional)</summary><p class="am-hint">Do 1º ao 5º. Preencha só os abates ou abates e quedas, e a média sai sozinha. Pode deixar linhas vazias.</p><div class="am-rank" data-rank-rows></div></details>
  <div class="am-extra am-cover-options" data-cover-options hidden></div>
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

 // Nicks without a profile that were already used, newest spelling first.
 let usedNicks=new Map();
 function learnNicks(){
  usedNicks=new Map();
  for(const e of entries)for(const p of [...e.teams.flatMap(t=>t.players.map(p=>({...p,team:t.name}))),...(e.ranking||[])])if(!p.id&&key(p.name)&&!usedNicks.has(key(p.name)))usedNicks.set(key(p.name),{id:'',name:p.name,team:p.team||''});
 }
 const usedLike=query=>{const q=key(query);return !q?[]:[...usedNicks].filter(([k])=>k.includes(q)).sort(([a],[b])=>b.startsWith(q)-a.startsWith(q)).slice(0,6).map(([,p])=>({label:p.name,note:'Já registrado'+(p.team?' · '+p.team:''),person:p}));};

 // ---- Form state: every change refreshes the preview and keeps a draft in this browser.
 const collect=()=>({name:field('name').value.trim(),date:field('date').value.trim(),organizer:field('organizer').value.trim(),link:field('link').value.trim(),prize:field('prize').value.trim(),logo:cover,logoFiles:(logos.length?logos:logoFiles).map(({file,label,on})=>({file,label,on})),mvp:mvp&&{id:mvp.id,name:mvp.name},ranking:ranks.map(x=>x.value()).filter(x=>x.name),teams:blocks.map(b=>b.value())});
 function changed(){nonce=crypto.randomUUID();dirty=true;preview();clearTimeout(draftTimer);draftTimer=setTimeout(saveDraft,400);}
 function saveDraft(){clearTimeout(draftTimer);if(!dirty)return;try{localStorage.setItem(DRAFT,JSON.stringify({entry:collect(),editing:editing&&{id:editing.id,name:editing.name,revision:editing.revision}}));}catch{/* Private window or full storage: the form still works. */}}
 function dropDraft(){clearTimeout(draftTimer);dirty=false;try{localStorage.removeItem(DRAFT);}catch{}}
 function fill(entry,edit=null){
  editing=edit;form.reset();blocks=[];$('[data-teams]').replaceChildren();cover=entry?.logo||'';mvp=entry?.mvp||null;showLogos(entry?.logoFiles?.length?entry.logoFiles:siblings(cover));paintCover();
  field('name').value=entry?.name||'';field('date').value=entry?dateText(entry.date||''):today();if(entry&&!entry.date)field('date').value='';
  for(const name of ['organizer','prize','link'])field(name).value=entry?.[name]||'';
  $('[data-extra]').open=!!(entry?.organizer||entry?.prize||entry?.link);
  for(const team of entry?.teams?.length?entry.teams:[{place:1}])addBlock(team,true);
  checkTeams();
  fillRanks(entry?.ranking||[]);
  $('[data-heading]').textContent=edit?'Editar '+edit.name:'Novo torneio';$('[data-clear]').textContent=edit?'Cancelar edição':'Limpar';form.querySelector('[type=submit]').textContent=edit?'Salvar alterações':'Salvar torneio';
  message('');nonce=crypto.randomUUID();dirty=false;preview();
 }
 function paintCover(){$('[data-cover-view]').innerHTML=cover?`<img src="${esc(imageSrc(cover))}" alt="Logo do torneio"><button type="button" data-cover-remove aria-label="Remover logo">×</button>`:'<b>+</b>Logo';root.querySelectorAll('[data-cover-option]').forEach((b,i)=>b.setAttribute('aria-pressed',String(!!logos[i]?.on)));}
 async function upload(input,apply){
  const file=input.files?.[0];if(!file)return;uploading++;
  try{const url=await readImage(file);if(live())apply(url);}catch(error){message(error.message,true);}finally{uploading--;input.value='';}
 }

 // A pasted address becomes the logo on "Usar imagem" or Enter.
 function bindLink(row,apply){
  const input=row.querySelector('[data-link]'),button=row.querySelector('[data-link-use]');
  const use=async()=>{
   if(!input.value.trim()||button.disabled)return;button.disabled=true;uploading++;message('Abrindo a imagem…');
   try{const url=await linkedImage(input.value);if(live()&&row.isConnected){apply(url);input.value='';message('Imagem carregada.');}}
   catch(error){if(live())message(error.message,true);}finally{uploading--;button.disabled=false;}
  };
  button.onclick=use;input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();use();}});
 }

 // ---- Logo versions of the wiki page: kept with the tournament, so they can be switched later.
 const wikiImage=file=>'https://liquipedia.net/commons/Special:FilePath/'+encodeURIComponent(file);
 function setCover(url,chosen=null){cover=url;logoFiles=logoFiles.map(o=>({...o,on:o.file===chosen?.file}));for(const o of logos)o.on=o===chosen;paintCover();changed();}
 // Pages often cite only the light version even when the wiki has the dark one, with the same name.
 function bothModes(list){
  const all=[];
  for(const o of list)for(const mode of /(light|dark)(?=mode)/i.test(o.file)?['dark','light']:['']){
   const file=mode?o.file.replace(/(light|dark)(?=mode)/i,mode):o.file,known=list.find(x=>x.file.toLowerCase()===file.toLowerCase());
   if(!all.some(x=>x.file.toLowerCase()===file.toLowerCase()))all.push(known||{file,label:o.label.replace(/ ?(light|dark)mode/,'')+' '+mode+'mode'});
  }
  return all.slice(0,6);
 }
 // Tournaments saved before this choice only have the address of one version.
 function siblings(url){
  const file=url.startsWith(wikiImage(''))?decodeURIComponent(url.slice(wikiImage('').length)):'';return /(light|dark)mode/i.test(file)?[{file,label:'Logo '+file.match(/(light|dark)mode/i)[0].toLowerCase()}]:[];
 }
 async function showLogos(list,pick=false){
  const request=++logoRequest,box=$('[data-cover-options]');logos=[];box.hidden=true;box.replaceChildren();logoFiles=list;if(!list.length)return 0;if(pick)uploading++;
  let images;try{images=(await Promise.all(bothModes(list).map(async o=>{try{return {...o,url:await linkedImage(wikiImage(o.file))};}catch{return null;}}))).filter(Boolean);}finally{if(pick)uploading--;}
  if(!live()||request!==logoRequest)return 0;
  logos=images.map(o=>({...o,on:o.on||cover===o.url||cover===wikiImage(o.file)}));
  if(pick&&!cover&&logos.length){const best=logos.find(o=>!/lightmode/.test(o.label))||logos[0];setCover(best.url,best);}
  if(logos.length>1){
   box.innerHTML='<h3>Logo do torneio</h3><p class="am-hint">Toque na versão que vai aparecer no site.</p><div>'+logos.map((o,i)=>`<button type="button" data-cover-option="${i}"><img src="${esc(o.url)}" alt=""><span>${esc(o.label)}</span></button>`).join('')+'</div>';box.hidden=false;
   box.onclick=event=>{const o=logos[event.target.closest('[data-cover-option]')?.dataset.coverOption];if(o)setCover(o.url,o);};paintCover();
  }
  return images.length;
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

 const findTeams=async query=>key(query).length<2?[]:((await call('teams',{query,limit:6})).entries||[]).map(t=>({id:t.id,label:t.name,note:t.players?t.players+' no elenco atual':'',image:t.logo||''}));

 // ---- One team: name, place and the players the admin wants to credit.
 const nextPlace=()=>{const used=new Set(blocks.map(b=>b.place.value));return PLACES.find(([v])=>!used.has(v))?.[0]??'';};
 function addBlock(team={},later=false){
  const node=document.createElement('fieldset');node.className='am-team';
  node.innerHTML=`<legend class="am-sr">Equipe</legend><div class="am-team-head"><img data-logo src="/escudo.webp" width="44" height="44" alt=""><div class="am-pick"><input data-team maxlength="100" autocomplete="off" role="combobox" aria-expanded="false" aria-label="Equipe" placeholder="Nome da equipe"><div class="am-menu" data-team-menu hidden></div></div><select data-place aria-label="Colocação">${PLACES.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select><button type="button" class="am-icon" data-remove aria-label="Remover equipe">×</button></div>
  <div class="am-note" data-note></div>
  <ul class="am-players" data-players></ul>
  <div class="am-player-entry"><div class="am-pick"><input data-player maxlength="900" autocomplete="off" role="combobox" aria-expanded="false" aria-label="Adicionar jogadores" placeholder="Nick e Enter, ou vários separados por vírgula"><div class="am-menu" data-player-menu hidden></div></div><button type="button" class="admin-btn admin-btn-ghost" data-roster>Puxar elenco atual</button></div>`;
  const q=s=>node.querySelector(s),input=q('[data-team]'),nick=q('[data-player]'),place=q('[data-place]'),note=q('[data-note]');
  let players=(team.players||[]).map(p=>({...p})),teamId=team.teamId||'',logo='',saved=null,sequence=0,origin=team.name||'',adding=Promise.resolve(),swap=-1,unknown='';
  const here=()=>node.isConnected&&live(),bad=error=>{if(here())message(error.message,true);};
  place.value=String(team.place??'');input.value=team.name||'';
  const block={node,place,input,addTyped,showTeam,query:()=>teamId||input.value.trim(),value:()=>({teamId,name:input.value.trim(),logo,place:place.value?Number(place.value):null,players:players.map(p=>({id:p.id||'',name:p.name}))}),paint};
  function paint(){
   const missing=players.filter(p=>!p.id&&!p.homonyms).length;
   q('[data-players]').innerHTML=players.map((p,i)=>`<li class="${p.id?'is-linked':''}"><button type="button" class="am-star" data-mvp="${i}" aria-pressed="${same(mvp,p)}" title="Marcar como MVP">MVP</button><span><strong>${esc(p.name)}</strong><small>${p.id?esc(p.team||'Com perfil'):p.homonyms?'Mais de um perfil com esse nome':'Sem perfil no site'}</small></span>${p.id?'':(p.similar||[]).map((s,n)=>`<button type="button" class="am-link" data-similar-player="${i}" data-option="${n}" title="${esc(s.team||'')}">É ${key(s.name)===key(p.name)&&s.team?`o ${esc(s.name)} da ${esc(s.team)}`:esc(s.name)}?</button>`).join('')}${p.id||p.homonyms?'':`<button type="button" class="am-link" data-create="${i}">Criar perfil</button>`}<button type="button" class="am-link" data-swap="${i}">${p.id?'Trocar':'Buscar'}</button><button type="button" class="am-icon" data-drop="${i}" aria-label="Remover ${esc(p.name)}">×</button></li>`).join('')+(missing>1?`<li class="am-bulk"><button type="button" class="am-link" data-create-all>Criar perfil dos ${missing} sem cadastro</button></li>`:'');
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
    return (await call('amateurPlayers',{names:nicks})).players.map(found=>choosePlayer(found,teamId,input.value));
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
    const used=usedLike(query),exact=used.some(o=>o.label===query);
    return [...used.map(o=>({...o,person:{id:'',name:o.person.name}})),...found.map(p=>({label:p.name,note:player(p).team||'Sem equipe',person:player(p)})),...exact?[]:[{label:'Usar só o nome “'+query+'”',note:'Sem ligar a um perfil',person:{id:'',name:query.slice(0,60)}}]];
   },
   pick:o=>{const at=swap;swap=-1;nick.value='';add(o.person,at);nick.focus();}});
  async function checkTeam(id=''){
   const name=input.value.trim(),request=++sequence;saved=null;teamId='';logo='';note.textContent='';q('[data-logo]').src='/escudo.webp';if(key(name).length<2){preview();return;}
   try{
    const result=await call('resolveTeam',{name:id||name});if(request===sequence&&here())showTeam(result);
   }catch(error){if(request===sequence)bad(error);}
  }
  function showTeam(result){
    saved=result.team;teamId='';logo='';
    if(saved){teamId=saved.id;logo=saved.logo||'';q('[data-logo]').src=imageSrc(logo);note.innerHTML=`<span class="is-ok">Aparece no perfil de ${esc(saved.name)}</span>${logo&&!/(^|\/)escudo\.webp$/.test(logo)?'':'<button type="button" class="am-link" data-new-team>Colocar escudo</button>'}${unknown&&key(unknown)!==key(saved.name)?`<button type="button" class="am-link" data-learn>Salvar “${esc(unknown)}” como sigla</button>`:''}`;}
    else{if(key(input.value)===key(origin))unknown=origin;note.innerHTML=`<span>Equipe sem página no site.</span><button type="button" class="am-link" data-new-team>Criar página</button><button type="button" class="am-link" data-code>É sigla de um time</button>${(result.similar||[]).slice(0,3).map(t=>`<button type="button" class="am-link" data-similar="${esc(t.name)}">É ${esc(t.name)}?</button>`).join('')}`;}
    preview();
  }
  const setTeam=name=>{input.value=name;changed();checkTeam();};
  menu(input,q('[data-team-menu]'),{enter:()=>nick.focus(),
   find:findTeams,
   pick:o=>{setTeam(o.label);nick.focus();}});
  input.addEventListener('input',()=>{teamId='';});input.addEventListener('change',()=>checkTeam());
  note.addEventListener('click',event=>{
   const similar=event.target.closest('[data-similar]');if(similar){setTeam(similar.dataset.similar);return;}
   if(event.target.closest('[data-new-team]'))newTeam();
   if(event.target.closest('[data-code]'))codeForm();
   if(event.target.closest('[data-learn]'))learnCode(unknown,saved);
  });
  // "VP" saved once leads to VIRTUS PRO here, in the next imports and in the tournaments already saved.
  function codeForm(){
   const code=input.value.trim();sequence++;
   note.innerHTML=`<div class="am-code"><label>${esc(code)} é a sigla de<div class="am-pick"><input data-code-team maxlength="100" autocomplete="off" role="combobox" aria-expanded="false" placeholder="Nome do time"><div class="am-menu" data-code-menu hidden></div></div></label><button type="button" class="am-link" data-cancel>Cancelar</button></div>`;
   const search=note.querySelector('[data-code-team]');note.querySelector('[data-cancel]').onclick=()=>checkTeam();
   menu(search,note.querySelector('[data-code-menu]'),{enter:()=>message('Escolha o time na lista.',true),find:findTeams,pick:o=>learnCode(code,o)});search.focus();
  }
  async function learnCode(code,target){
   try{
    const {team:owner}=await call('teamCode',{nonce:crypto.randomUUID(),teamId:target.id,code});if(!live())return;
    unknown='';if(here())setTeam(owner.name);message(`${code} agora leva para ${owner.name}.`);await reload();
    if(live())toast(`<strong>${esc(code)} agora leva para ${esc(owner.name)}.</strong><span><button type="button" class="admin-btn">Desfazer</button></span>`,async()=>{try{await call('teamCode',{nonce:crypto.randomUUID(),teamId:owner.id,code,remove:true});if(!live())return;toast(`<strong>${esc(code)} deixou de ser sigla de ${esc(owner.name)}.</strong>`);if(here())setTeam(code);reload();}catch(error){if(live())toast(`<strong>${esc(error.message)}</strong>`);}});
   }catch(error){bad(error);}
  }
  // Creates the page, or only adds the crest when the team exists without one.
  function newTeam(){
   const old=saved,name=old?.name||input.value.trim();let badge='';sequence++;
   note.innerHTML=`<div class="am-new-team"><label class="am-cover is-small"><input type="file" accept="image/png,image/jpeg,image/webp"><span><b>+</b>Escudo</span></label><div class="am-link-row"><input type="url" data-link maxlength="1500" autocomplete="off" aria-label="Link do escudo" placeholder="Ou cole o link do escudo"><button type="button" class="admin-btn" data-link-use>Usar imagem</button></div>${old?'':`<label>Sigla<input data-short maxlength="12" autocomplete="off" value="${esc(name.split(/\s+/).map(w=>w[0]).join('').slice(0,4).toUpperCase())}"></label>`}<button type="button" class="admin-btn" data-confirm>${old?'Salvar escudo':'Criar página de '+esc(name)}</button><button type="button" class="am-link" data-cancel>Cancelar</button></div>`;
   const setBadge=url=>{badge=url;const view=note.querySelector('.am-cover span');if(view)view.innerHTML=`<img src="${esc(url)}" alt="">`;};
   note.querySelector('[type=file]').addEventListener('change',event=>{event.stopPropagation();upload(event.target,setBadge);});
   bindLink(note.querySelector('.am-link-row'),setBadge);
   note.querySelector('[data-cancel]').onclick=()=>checkTeam();
   note.querySelector('[data-confirm]').onclick=async event=>{
    const button=event.currentTarget;
    if(note.querySelector('[data-link]').value.trim()){message('Toque em “Usar imagem” para carregar o link do escudo.',true);return;}
    if(uploading){message('Espere a imagem terminar de carregar.',true);return;}
    if(old&&!badge){message('Escolha a imagem do escudo ou cole o link dela.',true);return;}
    button.disabled=true;
    try{const {team:made}=await call('saveTeam',{nonce:crypto.randomUUID(),...(old?{teamId:old.id,revision:old.revision,aliases:old.aliases||[],short:old.short||'',state:old.state||'unknown'}:{short:note.querySelector('[data-short]').value.trim(),state:'active'}),name,logo:badge});if(!here())return;message(old?'Escudo de '+made.name+' salvo.':'Página de '+made.name+' criada.');setTeam(made.name);}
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
   const index=Number(d.mvp??d.drop??d.swap??d.create??d.similarPlayer),p=players[index];if(!p)return;
   if(d.similarPlayer!==undefined)add(p.similar[Number(d.option)],index);
   else if(d.create!==undefined)create([p],b);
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
  blocks.push(block);$('[data-teams]').append(node);paint();if(team.name&&!later)checkTeam(teamId);
  if(team.typed?.length)addTyped(team.typed);
  return block;
 }

 // One request for all the teams of a saved tournament.
 async function checkTeams(){
  const group=blocks.filter(b=>b.query());if(!group.length)return;
  const asked=group.map(b=>b.query());
  try{const {teams}=await call('amateurLookup',{teams:asked.map(name=>({names:[name]}))});if(live())group.forEach((b,i)=>{if(b.node.isConnected&&b.query()===asked[i])b.showTeam(teams[i]);});}
  catch(error){if(live())message(error.message,true);}
 }
 // With a shared nick, only someone from the same team is linked; the others become a question.
 function choosePlayer({name,matches,similar},teamId,teamName,shared=false){
  const mine=matches.filter(p=>p.current.some(t=>teamId?t.id===teamId:key(t.name)===key(teamName))),hit=matches.length===1&&!shared?matches[0]:mine.length===1?mine[0]:null;
  if(!hit&&shared&&matches.length)return {id:'',name,similar:matches.slice(0,3).map(p=>player(p))};
  return hit?player(hit):{id:'',name:usedNicks.get(key(name))?.name||name,homonyms:matches.length>1,similar:usedNicks.has(key(name))?[]:similar};
 }

 // ---- Liquipedia: the page fills the form, and nothing is saved until the admin confirms.
 async function importPage(text){
  const {parseLiquipedia}=await import('./amateur-liquipedia.mjs?v=20261227-siglas-v1'),page=parseLiquipedia(text);
  if(!page.teams.length)throw Error('Não encontrei equipes nesse código. Copie a página inteira pelo Edit da Liquipedia.');
  if(!listed)await refresh();
  const found=(await call('amateurLookup',{teams:page.teams.map(t=>({names:t.names,players:t.players}))})).teams;if(!live())return;
  const old=entries.find(e=>key(e.name)===key(page.name)&&(!page.date||e.date.slice(0,4)===page.date.slice(0,4))),teams=[],taken=new Set();let mvp=null;
  const merged=new Set();
  page.teams.forEach((t,i)=>{
   const team=found[i].team,name=team?.name||t.name;
   if(teams.some(x=>team?x.teamId===team.id:key(x.name)===key(name)))return;
   const kept=old?.teams.find(x=>team&&x.teamId?x.teamId===team.id:[name,...t.names].some(n=>key(n)===key(x.name))),players=[];
   if(kept)merged.add(kept);
   if(kept?.players.length)players.push(...kept.players);
   else found[i].players.forEach((p,n)=>{
    let who=choosePlayer(p,team?.id,name,t.shared.includes(t.players[n]));if(who.id&&taken.has(who.id))who={id:'',name:t.players[n]};
    if(players.some(x=>same(x,who)))return;players.push(who);if(who.id)taken.add(who.id);
    if(page.mvp&&key(page.mvp)===key(t.players[n]))mvp=who;
   });
   teams.push({teamId:team?.id||'',name,place:kept?.place??t.place,players});
  });
  for(const t of old?.teams||[])if(!merged.has(t))teams.push(t);
  const pick=field=>old?.[field]||page[field];
  fill({name:pick('name'),date:pick('date'),organizer:pick('organizer'),prize:old?.prize||'',link:pick('link'),logo:old?.logo||'',mvp:old?.mvp||mvp,ranking:old?.ranking||[],teams},old||null);changed();
  const count=teams.reduce((n,t)=>n+t.players.length,0),empty=teams.filter(t=>!t.players.length).length,done=(old?'Este torneio já estava registrado: mantive o que você tinha e completei o resto. ':'')+`${teams.length} ${teams.length===1?'equipe':'equipes'} e ${count} jogadores no formulário`+(empty?`, ${empty} ${empty===1?'equipe':'equipes'} sem elenco na página`:'')+'. '+(page.teams.every(t=>!t.place)?'A página não traz as colocações: escolha em cada equipe. ':page.scored?'As colocações vieram da soma de pontos. ':'')+'Confira e salve.';
  message(done+(page.logos.length?' Buscando a logo…':''));
  const opened=await showLogos(page.logos,!cover);if(!live())return;message(done);
  if(page.logos.length&&!opened&&!cover)toast(`<strong>A logo não abriu direto da Liquipedia.</strong><span><a href="https://liquipedia.net/commons/File:${esc(encodeURIComponent(page.logos[0].file))}" target="_blank" rel="noopener">Abrir a logo</a> Baixe a imagem e envie em “Logo”.</span>`);
 }

 // ---- Top MVP: five fixed lines; the ones without a nick are ignored.
 const formPlayers=()=>blocks.flatMap(b=>b.value().players.map(p=>({...p,team:b.input.value.trim()})));
 function fillRanks(saved){
  $('[data-rank]').open=!!saved.length;
  ranks=Array.from({length:5},(_,i)=>rankRow(i,saved[i]));$('[data-rank-rows]').replaceChildren(...ranks.map(x=>x.node));
 }
 function rankRow(index,saved){
  const node=document.createElement('div');node.className='am-rank-row';
  node.innerHTML=`<b>${index+1}º</b><div class="am-pick"><input data-rank-name maxlength="60" autocomplete="off" role="combobox" aria-expanded="false" aria-label="Jogador em ${index+1}º no MVP" placeholder="Nick"><div class="am-menu" data-rank-menu hidden></div></div><input data-rank-team maxlength="100" autocomplete="off" aria-label="Equipe do ${index+1}º" placeholder="Equipe"><input data-rank-kills inputmode="numeric" maxlength="4" autocomplete="off" aria-label="Abates do ${index+1}º" placeholder="Abates"><input data-rank-matches inputmode="numeric" maxlength="4" autocomplete="off" aria-label="Quedas do ${index+1}º" placeholder="Quedas"><output data-rank-average></output>`;
  const q=s=>node.querySelector(s),name=q('[data-rank-name]'),team=q('[data-rank-team]'),kills=q('[data-rank-kills]'),matches=q('[data-rank-matches]');let id=saved?.id||'';
  name.value=saved?.name||'';team.value=saved?.team||'';kills.value=saved?.kills??'';matches.value=saved?.matches??'';
  const number=el=>el.value.trim()===''?null:Number(el.value),value=()=>({id,name:name.value.trim(),team:team.value.trim(),kills:number(kills),matches:number(matches)});
  const paint=()=>{q('[data-rank-average]').textContent=value().matches?'Média '+average(value()):'';};
  function choose(p){id=p.id;name.value=p.name;if(p.team)team.value=p.team;changed();kills.focus();}
  // A typed nick first means someone already in the form, then whoever has that name in the register.
  async function settle(){
   if(!name.value.trim()||id)return;
   const typed=key(name.value),mine=formPlayers().find(p=>key(p.name)===typed);
   if(mine){id=mine.id;name.value=mine.name;if(!team.value.trim())team.value=mine.team;return;}
   const matches=(await call('amateurPlayers',{names:[name.value.trim()]})).players[0].matches;
   if(matches.length===1&&key(name.value)===typed){id=matches[0].id;name.value=matches[0].name;if(!team.value.trim())team.value=(matches[0].current||[])[0]?.name||'';}
   else if(!matches.length&&usedNicks.has(typed)){const p=usedNicks.get(typed);name.value=p.name;if(!team.value.trim())team.value=p.team;}
  }
  name.addEventListener('input',()=>{id='';});name.addEventListener('change',()=>settle().then(()=>{if(node.isConnected&&live())preview();}).catch(()=>{}));
  node.addEventListener('input',paint);
  menu(name,q('[data-rank-menu]'),{enter:()=>kills.focus(),
   find:async query=>{
    if(!key(query))return [];
    const mine=formPlayers().filter(p=>key(p.name).includes(key(query))),found=key(query).length<2?[]:(await call('search',{query,limit:6})).entries||[];
    return [...mine.map(p=>({label:p.name,note:p.team,person:p})),...usedLike(query).filter(o=>!mine.some(m=>key(m.name)===key(o.label))),...found.filter(p=>!mine.some(m=>m.id===p.id)).map(p=>({label:p.name,note:player(p).team||'Sem equipe',person:{id:p.id,name:p.name,team:(p.current||[])[0]?.name||''}}))].slice(0,8);
   },pick:o=>choose(o.person)});
  paint();return {node,value,settle,name,kills,matches};
 }

 // ---- Preview: the same markup used by the public pages.
 function preview(){
  const entry={id:'previa',...collect()};entry.name||='Nome do torneio';entry.teams=entry.teams.filter(t=>t.name).sort((a,b)=>(a.place??100)-(b.place??100));
  if(!entry.mvp&&entry.ranking.length)entry.mvp={id:entry.ranking[0].id,name:entry.ranking[0].name};
  const iso=entry.date.split('/').reverse().join('-');
  const label=$('[data-preview-label]'),box=$('[data-preview]'),team=entry.teams[0],who=entry.teams.flatMap(t=>t.players.map(p=>({team:t,player:p})))[0];let html='';
  const teams=Object.fromEntries(entry.teams.filter(t=>t.teamId).map(t=>[t.teamId,{logo:t.logo}])),table=(head,row)=>`<div class="perfil-tabela-caixa"><table class="perfil-tabela am-mini"><thead><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${row.html}</tbody></table></div>`;
  root.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));
  if(view==='player'){
   label.textContent=who?'Na carreira de '+who.player.name+', com o filtro em Torneios amadores.':'Adicione um jogador para ver a carreira dele.';
   if(who){const id=who.player.id||'sem-perfil',same=p=>p&&!who.player.id&&!p.id&&key(p.name)===key(who.player.name)?{...p,id}:p,shown={...entry,date:iso,mvp:same(entry.mvp),ranking:entry.ranking.map(same)};html=table(['Ano','Campeonato','Equipe','Colocação','Abates','Quedas','Média','Dano'],personRow({entry:shown,team:who.team},id,teams)).replace('am-mini','am-mini perfil-carreira');}
  }
  else if(view==='team'){label.textContent=team?'Nos resultados de '+team.name+', com o filtro em Torneios amadores.':'Escolha uma equipe para ver os resultados dela.';if(team)html=table(['Data','Campeonato','Colocação','Abates'],teamRow({entry:{...entry,date:iso},team}));}
  else{label.textContent='Em Outros torneios, aba Amadores.';html=tournamentCard(entry,teams);}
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
  entries.sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt-a.createdAt);learnNicks();
  const select=$('[data-year]'),chosen=select.value,years=[...new Set(entries.map(e=>e.date.slice(0,4)))];select.innerHTML='<option value="">Todos os anos</option>'+years.map(y=>`<option>${esc(y)}</option>`).join('');select.value=years.includes(chosen)?chosen:'';
  const people=new Set(entries.flatMap(e=>e.teams.flatMap(t=>t.players.map(p=>p.id||key(p.name)))));
  $('[data-count]').textContent=entries.length?`${entries.length} ${entries.length===1?'torneio':'torneios'} · ${people.size} ${people.size===1?'jogador':'jogadores'}`:'';paintList();
 }
 async function refresh(){
  try{const result=await call('amateurList');if(!live())return;entries=result.entries;listed=true;paintEntries();}
  catch(error){if(live()){$('[data-list]').innerHTML=`<p class="am-hint">${esc(error.message)}</p><button type="button" class="admin-btn" data-retry>Tentar novamente</button>`;}}
 }
 // Replaces this browser's copy of the public list and tells open profile tabs to read it.
 async function announce(){try{await fetch(PUBLIC,{cache:'reload',signal:AbortSignal.timeout(8000)});}catch{}if(!closed)channel?.postMessage('changed');}
 const reload=()=>Promise.all([refresh(),announce()]);
 const put=entry=>{entries=[entry,...entries.filter(e=>e.id!==entry.id)];paintEntries();announce();};
 const lock=value=>{busy=value;form.querySelector('[type=submit]').disabled=value;};

 async function save(event){
  event.preventDefault();if(busy||!live())return;
  if(uploading){message('Espere a imagem terminar de carregar.',true);return;}
  if($('[data-cover-link-row] input').value.trim()){message('Toque em “Usar imagem” para carregar o link da logo, ou apague o link.',true);return;}
  lock(true);message('Salvando…');
  try{
   await Promise.all(blocks.map(b=>b.addTyped()));if(!live())return;
   await Promise.all(ranks.map(x=>x.settle()));if(!live())return;
   const body=collect();
   if(key(body.name).length<2){field('name').focus();throw Error('Informe o nome do torneio.');}
   if(!body.date){field('date').focus();throw Error('Informe a data ou pelo menos o ano.');}
   const empty=blocks.find((b,i)=>!body.teams[i].name);if(empty){empty.input.focus();throw Error('Informe o nome da equipe ou remova o bloco vazio.');}
   for(const x of ranks){
    const v=x.value(),open=field=>{$('[data-rank]').open=true;field.focus();};
    if(!v.name&&(v.kills!==null||v.matches!==null)){open(x.name);throw Error('Informe o nick em todas as linhas preenchidas do top MVP.');}
    if(v.name&&!Number.isInteger(v.kills)){open(x.kills);throw Error('Informe os abates de '+v.name+' no top MVP.');}
    if(v.name&&v.matches!==null&&!(Number.isInteger(v.matches)&&v.matches>0)){open(x.matches);throw Error('Confira as quedas de '+v.name+' no top MVP.');}
   }
   const {entry}=await call('amateurSave',{nonce,...(editing?{id:editing.id,revision:editing.revision}:{}),...body,teams:body.teams.map(({logo,...t})=>t)});
   if(!live())return;const links=[`<a href="${esc(tournamentHref(entry.id))}" target="_blank" rel="noopener">Torneio</a>`,...entry.teams.filter(t=>t.teamId).map(t=>`<a href="${esc(teamHref(t.name))}" target="_blank" rel="noopener">${esc(t.name)}</a>`),...entry.teams.flatMap(t=>t.players).filter(p=>p.id).map(p=>`<a href="${esc(playerHref(p.id))}" target="_blank" rel="noopener">${esc(p.name)}</a>`)];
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
 form.addEventListener('input',event=>{if(!event.target.matches('[type=file],[data-paste-text],[data-player],[data-picker],[data-short],[data-link],[data-code-team]'))changed();});
 form.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.matches('[name],[data-short],[data-rank-team],[data-rank-kills],[data-rank-matches]'))event.preventDefault();});
 $('[data-cover]').addEventListener('change',event=>upload(event.target,url=>setCover(url)));
 const linkRow=$('[data-cover-link-row]'),linkButton=$('[data-cover-link]'),showLink=open=>{linkRow.hidden=!open;linkButton.setAttribute('aria-expanded',String(open));if(open)linkRow.querySelector('input').focus();};
 linkButton.onclick=()=>showLink(linkRow.hidden);bindLink(linkRow,url=>{setCover(url);showLink(false);});
 $('[data-cover-view]').addEventListener('click',event=>{if(event.target.closest('[data-cover-remove]')){event.preventDefault();setCover('');}});
 const picker=$('[data-picker]');$('[data-calendar]').onclick=()=>{try{picker.showPicker();}catch{field('date').focus();}};
 picker.addEventListener('change',()=>{if(picker.value){field('date').value=picker.value.split('-').reverse().join('/');changed();}});
 $('[data-add-team]').onclick=()=>{if(blocks.length>=48){message('Use até 48 equipes por torneio.',true);return;}const block=addBlock({place:nextPlace()});changed();block.input.focus();};
 $('[data-clear]').onclick=()=>{if(dirty&&!confirm(editing?'Descartar as alterações?':'Limpar o formulário?'))return;dropDraft();fill(null);};
 const paste=$('[data-paste]'),pasteButton=$('[data-paste-open]');
 pasteButton.onclick=()=>{paste.hidden=!paste.hidden;pasteButton.setAttribute('aria-expanded',String(!paste.hidden));if(!paste.hidden)$('[data-paste-text]').focus();};
 $('[data-paste-apply]').onclick=async event=>{
  const text=$('[data-paste-text]').value,button=event.currentTarget;
  if(/\{\{[\s\S]*\}\}/.test(text)){
   if(busy||dirty&&!confirm('Trocar o que está no formulário pela página colada?'))return;
   button.disabled=true;lock(true);message('Lendo a página da Liquipedia…');
   try{await importPage(text);if(live()&&!paste.hidden){$('[data-paste-text]').value='';pasteButton.click();}}
   catch(error){if(live())message(error.message,true);}finally{button.disabled=false;if(!closed)lock(false);}
   return;
  }
  const {title,teams}=parseResult(text);if(!teams.length){message('Não encontrei equipes no texto. Use uma linha por equipe, como “1º LOOPS: nick1, nick2”.',true);return;}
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
