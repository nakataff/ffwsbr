/* Bala de Ouro: cédula do voto popular (conta Google) e do júri (link + código). O servidor valida tudo. */
(function(){
 'use strict';
 const root=document.getElementById('bala-de-ouro');if(!root)return;
 const API='https://cff-instagram-community.nakataffb4.workers.dev';
 const jury=root.dataset.mode==='jury',token=jury?location.hash.slice(1):'';
 const state={data:null,draft:{},code:'',busy:false,owner:'',request:0,pendingVote:false};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const src=image=>/^https:/i.test(image)?image:'/'+image.replace(/^\/+/,'');
 const when=stamp=>new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}).format(new Date(stamp));
 const percent=n=>Number(n).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';
 const account=()=>window.CFF_ACCOUNT?.user?.uid||'';
 const inApp=/Instagram|FBAN|FBAV|TikTok|musical_ly/i.test(navigator.userAgent);
 const saved=()=>state.data?.votes||{};
 const changed=()=>Object.keys(state.draft).filter(id=>state.draft[id]!==saved()[id]);

 async function call(path,body){
  const headers={};if(body)headers['Content-Type']='application/json';
  if(!jury&&account()){const id=await window.CFF_ACCOUNT.getIdToken();if(id)headers.Authorization='Bearer '+id;}
  let response,data={};
  try{response=await fetch(API+path,{method:body?'POST':'GET',cache:'no-store',headers,signal:AbortSignal.timeout(20000),...(body?{body:JSON.stringify(body)}:{})});data=await response.json();}
  catch{throw Error('Sem conexão com a votação. Verifique sua internet e tente de novo.');}
  if(!response.ok)throw Object.assign(Error(data.error||'Não foi possível concluir agora. Tente novamente.'),{status:response.status});
  return data;
 }
 function message(title,text,retry){
  root.innerHTML='<div class="bdo-wrap bdo-message"><h2>'+esc(title)+'</h2><p>'+esc(text)+'</p>'+(retry?'<button type="button" class="bdo-button" data-bdo-retry>Tentar de novo</button>':'')+'</div>';
 }
 function status(text,kind=''){const el=root.querySelector('.bdo-status');if(el){el.textContent=text;el.className='bdo-status'+(kind?' is-'+kind:'');}}
 function photo(n){return '<span class="bdo-photo">'+(n.image?'<img src="'+esc(src(n.image))+'" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-initial="'+esc(n.name.slice(0,1).toUpperCase())+'">':'<b aria-hidden="true">'+esc(n.name.slice(0,1).toUpperCase())+'</b>')+'</span>';}
 const who=n=>'<strong>'+esc(n.name)+'</strong>'+(n.team?'<small>'+esc(n.team)+'</small>':'');
 function categoryHTML(category,open){
  const result=state.data.results?.find(r=>r.id===category.id);
  let nominees=category.nominees;
  if(result){
   const order=new Map(result.nominees.map((n,i)=>[n.id,n.id===result.winner?-1:i]));
   nominees=[...nominees].sort((a,b)=>order.get(a.id)-order.get(b.id));
  }
  const cards=nominees.map(n=>{
   if(result){
    const r=result.nominees.find(x=>x.id===n.id),win=result.winner===n.id;
    return '<div class="bdo-card'+(win?' is-winner':'')+'">'+photo(n)+'<span class="bdo-who">'+(win?'<span class="bdo-win">Vencedor</span>':'')+who(n)+'<span class="bdo-score"><b>'+percent(r.score)+'</b>'+(category.publicOnly?'só voto popular':'Júri '+percent(r.juryShare)+' · Público '+percent(r.publicShare))+'</span></span></div>';
   }
   return '<label class="bdo-card"><input type="radio" name="'+esc(category.id)+'" value="'+esc(n.id)+'"'+(state.draft[category.id]===n.id?' checked':'')+(open?'':' disabled')+'>'+photo(n)+'<span class="bdo-tick" aria-hidden="true">✓</span><span class="bdo-who">'+who(n)+'</span></label>';
  }).join('');
  return '<section class="bdo-wrap bdo-category" id="'+esc(category.id)+'"><fieldset><legend>'+esc(category.name)+'</legend>'+(category.publicOnly&&!result?'<p class="bdo-note">Nesta categoria só o público vota.</p>':'')+'<div class="bdo-grid">'+cards+'</div></fieldset></section>';
 }
 function progress(){
  const total=state.data.categories.length,done=Object.keys(state.draft).length,pending=changed().length;
  root.querySelectorAll('[data-bdo-jump]').forEach(a=>a.classList.toggle('is-done',!!state.draft[a.dataset.bdoJump]));
  const button=root.querySelector('[data-bdo-save]');if(!button)return;
  button.disabled=state.busy||!pending;
  button.textContent=state.busy?'Salvando…':!jury&&!account()?'Entrar com Google e votar':'Salvar votos';
  if(!state.busy)status(pending?done+' de '+total+' categorias escolhidas':done?'Seus votos estão salvos ('+done+' de '+total+').':'Escolha um indicado em cada categoria.',!pending&&done?'ok':'');
 }
 function render(){
  const d=state.data,label=document.querySelector('[data-bdo-when]'),weight=document.querySelector('[data-bdo-weight]');
  label.textContent=d.phase==='scheduled'?'A votação abre em '+when(d.opensAt):d.phase==='open'?'Vote até '+when(d.closesAt):d.phase==='closed'?'Votação encerrada':d.phase==='published'?'Resultado final':'';
  if(weight&&d.juryWeight!=null)weight.textContent=': o júri vale '+d.juryWeight+'% e o público, '+(100-d.juryWeight)+'%';
  if(d.phase==='hidden')return message('Em breve','Os indicados ainda não foram anunciados.');
  const open=d.phase==='open';
  root.innerHTML='<nav class="bdo-nav" aria-label="Categorias"><div class="bdo-wrap">'+d.categories.map(c=>'<a href="#'+esc(c.id)+'" data-bdo-jump="'+esc(c.id)+'">'+esc(c.name)+'</a>').join('')+'</div></nav>'+
   (jury?'<div class="bdo-wrap"><p class="bdo-alert">Você está votando como <b>'+esc(d.juror)+'</b>.</p></div>':'')+
   (d.phase==='closed'?'<div class="bdo-wrap"><p class="bdo-alert">A votação terminou. O resultado será divulgado em breve.</p></div>':'')+
   (!jury&&inApp&&open&&!account()?'<div class="bdo-wrap"><p class="bdo-alert">O login do Google costuma falhar dentro do aplicativo. Abra o menu e escolha “Abrir no navegador” para votar.</p></div>':'')+
   d.categories.map(c=>categoryHTML(c,open)).join('')+
   (open?'<div class="bdo-bar"><div class="bdo-wrap"><p class="bdo-status" role="status" aria-live="polite"></p><button type="button" class="bdo-button" data-bdo-save></button></div></div>':'');
  progress();
 }
 // Escolhas que saíram da lista não podem travar o restante da cédula.
 function accept(data,keep){
  state.data=data;const draft={...(data.votes||{}),...(keep?state.draft:{})};
  state.draft=Object.fromEntries(Object.entries(draft).filter(([c,n])=>data.categories?.find(x=>x.id===c)?.nominees.some(x=>x.id===n)));
 }
 async function load(keep){
  const request=++state.request;
  try{
   const data=await call('/api/bala-de-ouro');if(request!==state.request)return;
   accept(data,keep);render();
   if(state.pendingVote&&account()){state.pendingVote=false;if(data.phase==='open'&&changed().length)save();}
  }catch(error){if(request===state.request)message('Não foi possível carregar',error.message,true);}
 }
 async function save(){
  if(state.busy||!changed().length)return;
  if(!jury&&!account()){
   if(!window.CFF_ACCOUNT)return status('O login ainda está carregando. Tente de novo em instantes.','error');
   state.pendingVote=true;return window.CFF_ACCOUNT.login();
  }
  const votes=Object.fromEntries(changed().map(id=>[id,state.draft[id]])),owner=account();
  state.busy=true;progress();status('Salvando seus votos…');let failure='';
  try{
   const data=jury?await call('/api/bala-de-ouro/jury',{token,code:state.code,votes}):await call('/api/bala-de-ouro/vote',{votes});
   if(!jury&&owner!==account())return;
   state.data.votes=data.votes;
  }catch(error){failure=error.message;}
  finally{state.busy=false;progress();}
  if(failure)status(failure,'error');
 }
 function login(error=''){
  document.querySelector('[data-bdo-when]').textContent='';
  if(!/^[a-f0-9]{32}$/.test(token))return message('Link incompleto','Abra o link exatamente como você recebeu da Central Free Fire.');
  root.innerHTML='<form class="bdo-wrap"><div class="bdo-login"><label for="bdo-code">Seu código de jurado</label><input id="bdo-code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" required><button class="bdo-button">Entrar</button><p class="bdo-status is-error" role="alert">'+esc(error)+'</p></div></form>';
 }
 root.addEventListener('submit',async event=>{
  event.preventDefault();const button=root.querySelector('.bdo-button');button.disabled=true;
  state.code=root.querySelector('#bdo-code').value;
  try{accept(await call('/api/bala-de-ouro/jury',{token,code:state.code}),false);render();}catch(error){login(error.message);}
 });
 root.addEventListener('change',event=>{if(event.target.type==='radio'){state.draft[event.target.name]=event.target.value;progress();}});
 root.addEventListener('click',event=>{
  if(event.target.closest('[data-bdo-save]'))save();
  if(event.target.closest('[data-bdo-retry]'))load(true);
  const jump=event.target.closest('[data-bdo-jump]');
  if(jump){event.preventDefault();document.getElementById(jump.dataset.bdoJump)?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});}
 });
 root.addEventListener('error',event=>{const img=event.target;if(img.tagName==='IMG'){const b=document.createElement('b');b.textContent=img.dataset.initial;img.replaceWith(b);}},true);
 if(jury)return login();
 // Ao trocar de conta, as escolhas da conta anterior saem da tela; as feitas antes do login ficam.
 window.addEventListener('cff:account-changed',()=>{const next=account();if(next===state.owner)return;const keep=!state.owner;state.owner=next;if(!keep)state.draft={};load(keep);});
 state.owner=account();load(false);
})();
