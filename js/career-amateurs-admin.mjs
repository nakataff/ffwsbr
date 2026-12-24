import {esc,periodLabel} from './career-client.mjs?v=20261018-career-chronology-v2';
const key=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const PLACES=[['1','Campeão'],['2','Vice-campeão'],...Array.from({length:22},(_,i)=>[String(i+3),i+3+'º lugar']),['','Só participou']];
const placeLabel=place=>PLACES.find(([v])=>v===String(place??''))?.[1]||place+'º lugar';
export function mountCareerAmateurs({call,valid,canOpen=()=>true}){
 const today=()=>new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date());
 let dialog,sequence=0,busy=false,entries=[],editing=null,blocks=[],nonce='',dirty=false;
 const $=s=>dialog.querySelector(s),message=(text,error=false)=>{const el=$('[data-amateur-message]');el.textContent=text;el.classList.toggle('is-error',error);};
 const changed=()=>{nonce=crypto.randomUUID();dirty=true;};
 const live=request=>request===sequence&&dialog?.isConnected&&valid();
 function reset(){sequence++;busy=false;dialog?.close?.();dialog?.remove();dialog=null;blocks=[];editing=null;}
 function lock(value){busy=value;dialog?.querySelectorAll('button,input,select').forEach(el=>{el.disabled=value;});}
 const leave=()=>!dirty||confirm('Descartar o que foi preenchido?');

 async function open(){
  if(!valid()||!canOpen()||busy)return;reset();
  dialog=document.createElement('dialog');dialog.className='career-editor career-amateurs';dialog.setAttribute('aria-labelledby','career-amateurs-title');
  dialog.innerHTML=`<div class="career-dialog-head"><div><h2 id="career-amateurs-title">Torneios amadores</h2><p class="career-hint">Basta o nome, a data e os campeões. Aparece no perfil da equipe e dos jogadores, separado dos títulos oficiais.</p></div><button type="button" data-amateur-close aria-label="Fechar">×</button></div>
  <form data-amateur-form><h3 data-amateur-heading>Novo torneio</h3>
  <div class="career-form-grid"><label>Nome do torneio<input name="name" required maxlength="100" autocomplete="off" placeholder="Ex.: Copa do Bairro 2026"></label><label>Data<input name="date" required maxlength="10" autocomplete="off" placeholder="DD/MM/AAAA, MM/AAAA ou AAAA"></label></div>
  <div data-amateur-teams></div>
  <button type="button" class="admin-btn admin-btn-ghost" data-amateur-add-team>+ Adicionar outra equipe</button>
  <details class="amateur-extra"><summary>Organizador e link (opcional)</summary><div class="career-form-grid"><label>Organizador<input name="organizer" maxlength="80" autocomplete="off"></label><label>Link da transmissão ou do post<input name="link" type="url" maxlength="1500" placeholder="https://…"></label></div></details>
  <p data-amateur-message class="amateur-message" role="status" aria-live="polite"></p>
  <div class="career-dialog-actions"><button type="button" class="admin-btn admin-btn-ghost" data-amateur-cancel hidden>Cancelar edição</button><button type="submit" class="admin-btn admin-btn-primary">Salvar torneio</button></div></form>
  <section class="amateur-saved"><h3>Já registrados</h3><div data-amateur-list><p class="career-hint">Carregando…</p></div></section>`;
  document.body.append(dialog);
  const close=()=>{if(!busy&&leave())reset();};
  $('[data-amateur-close]').onclick=close;dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
  $('[data-amateur-add-team]').onclick=()=>{changed();addBlock({place:nextPlace()}).focus();};
  $('[data-amateur-cancel]').onclick=()=>{if(leave())fill(null);};
  const form=$('[data-amateur-form]');form.addEventListener('submit',save);form.addEventListener('input',changed);
  $('[data-amateur-list]').addEventListener('click',onList);
  fill(null);
  if(dialog.showModal)dialog.showModal();else dialog.setAttribute('open','');
  await refresh();
 }
 const nextPlace=()=>{const used=new Set(blocks.map(b=>b.place.value));return PLACES.find(([v])=>!used.has(v))?.[0]??'';};
 function fill(entry){
  editing=entry;const form=$('[data-amateur-form]');form.reset();blocks=[];$('[data-amateur-teams]').replaceChildren();
  form.elements.name.value=entry?.name||'';form.elements.date.value=entry?periodLabel({date:entry.date}):today();form.elements.organizer.value=entry?.organizer||'';form.elements.link.value=entry?.link||'';
  $('.amateur-extra').open=!!(entry?.organizer||entry?.link);
  for(const team of entry?.teams||[{place:1}])addBlock(team);
  $('[data-amateur-heading]').textContent=entry?'Editar: '+entry.name:'Novo torneio';$('[data-amateur-cancel]').hidden=!entry;
  message('');changed();dirty=false;
 }
 async function refresh(){
  const request=sequence;
  try{const result=await call('amateurList');if(!live(request))return;entries=result.entries;paintList();}
  catch(error){if(live(request))$('[data-amateur-list]').innerHTML=`<p class="career-hint">${esc(error.message)}</p>`;}
 }
 function paintList(){
  $('[data-amateur-list]').innerHTML=entries.map(e=>{const first=e.teams[0];return `<article class="amateur-row"><div><strong>${esc(e.name)}</strong><small>${esc(periodLabel({date:e.date}))} · ${esc(placeLabel(first.place))}: ${esc(first.name)}${e.teams.length>1?` · +${e.teams.length-1} equipe(s)`:''}</small></div><div><button type="button" class="admin-btn admin-btn-ghost" data-amateur-edit="${esc(e.id)}">Editar</button><button type="button" class="admin-btn admin-btn-ghost" data-amateur-delete="${esc(e.id)}">Excluir</button></div></article>`;}).join('')||'<p class="career-hint">Nenhum torneio amador ainda.</p>';
 }

 // One team: name, place and the players the admin wants to credit.
 function addBlock(team={}){
  const node=document.createElement('fieldset'),listId='amateur-teams-'+crypto.randomUUID();node.className='amateur-team';
  node.innerHTML=`<div class="amateur-team-head"><label>Colocação<select data-place>${PLACES.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select></label><label>Equipe<input data-team required maxlength="100" autocomplete="off" list="${listId}" placeholder="Digite o nome da equipe"><datalist id="${listId}"></datalist></label><button type="button" class="amateur-remove" data-remove aria-label="Remover equipe">×</button></div>
  <p class="career-hint" data-team-note></p><div class="amateur-chips" data-chips></div>
  <div class="amateur-player-entry"><input data-player maxlength="600" autocomplete="off" aria-label="Adicionar jogadores" placeholder="Nick + Enter, ou cole vários com vírgula"><button type="button" class="admin-btn admin-btn-ghost" data-roster>Usar elenco atual</button></div><div class="amateur-suggestions" data-suggestions hidden></div>`;
  const q=s=>node.querySelector(s),teamInput=q('[data-team]'),playerInput=q('[data-player]'),place=q('[data-place]'),box=q('[data-suggestions]');
  const block={node,place,teamInput,players:(team.players||[]).map(p=>({...p})),addTyped};let teamTimer,playerTimer,teamSeq=0,playerSeq=0,adding=Promise.resolve();
  place.value=String(team.place??'');teamInput.value=team.name||'';
  const here=()=>node.isConnected&&valid();
  function chips(){
   q('[data-chips]').innerHTML=block.players.map((p,i)=>`<span class="amateur-chip${p.id?' is-linked':''}"><span><strong>${esc(p.name)}</strong><small>${p.id?esc(p.team||'com perfil'):p.homonyms?'há mais de um perfil':'sem perfil'}</small></span>${p.id?'':`<button type="button" data-find="${i}">Buscar perfil</button>`}<button type="button" data-drop="${i}" aria-label="Remover ${esc(p.name)}">×</button></span>`).join('');
  }
  function add(p){
   const twin=block.players.findIndex(x=>p.id?x.id===p.id||!x.id&&key(x.name)===key(p.name):x.name.toLowerCase()===p.name.toLowerCase());
   if(twin>=0){if(p.id&&!block.players[twin].id)block.players[twin]=p;}
   else if(block.players.length>=15)message('Use até 15 jogadores por equipe.',true);
   else block.players.push(p);
   changed();chips();
  }
  const person=p=>({id:p.id,name:p.name,team:(p.current||[]).map(t=>t.name).join(' · ')});
  // Case, accents and the nicks saved in "Outros nicks" all lead to the same profile.
  async function resolve(nicks){
   try{
    return (await call('amateurPlayers',{names:nicks})).players.map(({name,matches})=>{
     const mine=matches.filter(p=>p.current.some(t=>key(t.name)===key(teamInput.value))),hit=matches.length===1?matches[0]:mine.length===1?mine[0]:null;
     return hit?person(hit):{id:'',name,homonyms:matches.length>1};
    });
   }catch(error){message('Não deu para conferir os perfis agora: '+error.message,true);return nicks.map(name=>({id:'',name}));}
  }
  // Calls are queued: two quick Enters keep their order, and saving waits for both.
  function addTyped(){
   const nicks=playerInput.value.split(/[,;\n\t]+/).map(v=>v.trim().slice(0,60)).filter(Boolean).slice(0,30);playerInput.value='';hideSuggestions();
   if(nicks.length)adding=adding.then(async()=>{for(const p of await resolve(nicks))if(node.isConnected)add(p);});
   return adding;
  }
  function hideSuggestions(){clearTimeout(playerTimer);playerSeq++;box.hidden=true;box.replaceChildren();}
  async function suggest(){
   const query=playerInput.value.trim(),seq=++playerSeq;if(key(query).length<2||/[,;]/.test(query)){hideSuggestions();return;}
   try{const found=(await call('search',{query,limit:6})).entries||[];if(seq!==playerSeq||!here())return;
    box.replaceChildren(...found.map(p=>{const b=document.createElement('button'),info=person(p);b.type='button';b.innerHTML=`<strong>${esc(p.name)}</strong><small>${esc(info.team||'Sem equipe')}</small>`;b.onclick=()=>{playerInput.value='';hideSuggestions();add(info);playerInput.focus();};return b;}));box.hidden=!found.length;
   }catch{}
  }
  async function checkTeam(){
   const name=teamInput.value.trim(),seq=++teamSeq,note=q('[data-team-note]');note.textContent='';if(key(name).length<2)return;
   try{const result=await call('resolveTeam',{name});if(seq===teamSeq&&here())note.textContent=result.team?'Vai aparecer no perfil de '+result.team.name+'.':'Equipe sem cadastro: o nome aparece no torneio, mas ela não tem perfil no site.';}
   catch(error){if(seq===teamSeq&&here())note.textContent=error.message;}
  }
  teamInput.addEventListener('input',()=>{clearTimeout(teamTimer);const seq=++teamSeq;q('[data-team-note]').textContent='';teamTimer=setTimeout(async()=>{const query=teamInput.value.trim();if(key(query).length<2)return;try{const found=(await call('teams',{query,limit:8})).entries||[];if(seq===teamSeq&&here())q('datalist').innerHTML=found.map(t=>`<option value="${esc(t.name)}"></option>`).join('');}catch{}},300);});
  teamInput.addEventListener('change',()=>{clearTimeout(teamTimer);checkTeam();});
  playerInput.addEventListener('input',()=>{clearTimeout(playerTimer);playerTimer=setTimeout(suggest,300);});
  playerInput.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();addTyped();}else if(event.key==='Escape'&&!box.hidden){event.preventDefault();event.stopPropagation();hideSuggestions();}});
  q('[data-chips]').addEventListener('click',event=>{
   const drop=event.target.closest('[data-drop]'),find=event.target.closest('[data-find]');if(!drop&&!find)return;
   const [p]=block.players.splice(Number((drop||find).dataset.drop??(drop||find).dataset.find),1);changed();chips();
   if(find){playerInput.value=p.name;playerInput.focus();suggest();}
  });
  q('[data-roster]').onclick=async()=>{
   const name=teamInput.value.trim();if(!name){message('Escolha a equipe antes de puxar o elenco.',true);teamInput.focus();return;}
   message('Buscando o elenco…');
   try{const result=await call('teamDetail',{teamName:name,scope:'current',kind:'player',limit:15});if(!here())return;for(const p of result.entries)add({id:p.personId,name:p.name,team:result.team.name});message(result.entries.length?'Elenco atual adicionado. Remova quem não jogou.':'Esta equipe não tem jogadores no elenco atual.');}
   catch(error){if(here())message(error.message,true);}
  };
  q('[data-remove]').onclick=()=>{if(blocks.length===1){message('O torneio precisa de pelo menos uma equipe.',true);return;}blocks=blocks.filter(b=>b!==block);node.remove();changed();};
  blocks.push(block);$('[data-amateur-teams]').append(node);chips();if(team.name)checkTeam();
  return teamInput;
 }

 async function save(event){
  event.preventDefault();if(busy||!valid())return;const form=event.currentTarget,request=sequence;
  busy=true;message('Salvando…');
  try{
   await Promise.all(blocks.map(b=>b.addTyped()));if(!live(request))return;lock(true);
   const result=await call('amateurSave',{nonce,...(editing?{id:editing.id,revision:editing.revision}:{}),name:form.elements.name.value.trim(),date:form.elements.date.value.trim(),organizer:form.elements.organizer.value.trim(),link:form.elements.link.value.trim(),
    teams:blocks.map(b=>({name:b.teamInput.value.trim(),place:b.place.value?Number(b.place.value):null,players:b.players.map(p=>({id:p.id,name:p.name}))}))});
   if(!live(request))return;lock(false);fill(null);message(`${result.entry.name} salvo. Aparece nos perfis em até 2 minutos.`);await refresh();
  }catch(error){if(live(request)){lock(false);message(error.message,true);}}
  finally{if(request===sequence)busy=false;}
 }
 async function onList(event){
  const edit=event.target.closest('[data-amateur-edit]'),del=event.target.closest('[data-amateur-delete]'),entry=entries.find(e=>e.id===(edit?.dataset.amateurEdit||del?.dataset.amateurDelete));if(!entry||busy)return;
  if(edit){if(leave()){fill(entry);dialog.scrollTo?.({top:0,behavior:'smooth'});}return;}
  if(!confirm('Excluir '+entry.name+'? Ele sai dos perfis da equipe e dos jogadores.'))return;
  const request=sequence;lock(true);
  try{await call('amateurDelete',{nonce:crypto.randomUUID(),id:entry.id,revision:entry.revision});if(!live(request))return;lock(false);if(editing?.id===entry.id)fill(null);message(entry.name+' excluído.');await refresh();}
  catch(error){if(live(request)){lock(false);message(error.message,true);}}
 }
 return {open,reset};
}
