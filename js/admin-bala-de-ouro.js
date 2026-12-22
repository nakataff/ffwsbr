import {initializeApp,getApps,getApp} from 'https://www.gstatic.com/firebasejs/10.11.0/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.11.0/firebase-auth.js';

const API='https://cff-instagram-community.nakataffb4.workers.dev';
const ADMIN='admin@centralfreefire.com.br',firebase=window.CFF_CONFIG?.firebase;
if(!firebase)throw Error('Configuração do login indisponível.');
const auth=getAuth(getApps().length?getApp():initializeApp(firebase));
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const slug=s=>norm(s).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,50)||'item';
const src=image=>/^https:/i.test(image)?image:'/'+String(image).replace(/^\/+/,'');
const date=v=>new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}).format(new Date(v));
const percent=n=>Number(n).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';
// Brasília não tem horário de verão desde 2019: o deslocamento é sempre -03:00.
const toInput=stamp=>stamp?new Date(stamp-3*3600_000).toISOString().slice(0,16):'';
const fromInput=value=>value?Date.parse(value+':00-03:00'):0;
let view=null,config=null,dirty=false,busy=false,people=new Map(),rx=new Map(),toastTimer=0,open=new Set();

function toast(text,error=false){const el=$('bo-toast');el.textContent=text;el.className='bo-toast'+(error?' is-error':'');el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,error?9000:4000);}
async function api(body){
 const user=auth.currentUser;if(user?.email?.toLowerCase()!==ADMIN)throw Error('Sessão administrativa expirada.');
 const response=await fetch(API+'/api/admin/bala-de-ouro',{method:body?'POST':'GET',cache:'no-store',signal:AbortSignal.timeout(30000),headers:{Authorization:'Bearer '+await user.getIdToken(),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 let data={};try{data=await response.json();}catch{}
 if(!response.ok)throw Error(data.error||'Não foi possível concluir a operação.');
 return data;
}
async function run(body,done){
 if(busy)return false;busy=true;
 try{const data=await api(body);apply(data,body?.operation==='save');if(done)toast(done);return true;}
 catch(error){toast(error.message,true);return false;}
 finally{busy=false;}
}
// Alterações ainda não salvas nas categorias sobrevivem às ações de júri e de votos.
function apply(data,reset=false){view=data;if(!dirty||reset||!config){config=structuredClone(data.config);setDirty(false);renderConfig();}renderLive();}
function setDirty(value){dirty=value;$('bo-save-status').textContent=value?'Há alterações não salvas.':'Tudo salvo.';$('bo-save').disabled=!value||view?.published;}

function weightNote(){const w=Number($('bo-weight').value);$('bo-weight-note').textContent=Number.isFinite(w)?'Júri '+w+'% e público '+(100-w)+'%.':'';}
function nomineeHTML(n){return '<div class="bo-nominee" data-nominee="'+esc(n.id)+'"><img class="bo-thumb" alt="" src="'+esc(n.image?src(n.image):'/silhueta.webp')+'"><input data-field="name" list="bo-people" maxlength="60" placeholder="Nome" aria-label="Nome do indicado" value="'+esc(n.name)+'"><input data-field="team" maxlength="60" placeholder="Time" aria-label="Time" value="'+esc(n.team)+'"><input data-field="image" maxlength="400" placeholder="Imagem" aria-label="Imagem" value="'+esc(n.image)+'"><button type="button" class="admin-btn admin-btn-ghost" data-action="remove-nominee" aria-label="Remover '+esc(n.name||'indicado')+'">Remover</button></div>';}
function renderCategories(){
 $('bo-categories').innerHTML=config.categories.map(c=>'<details class="bo-category" data-category="'+esc(c.id)+'"'+(open.has(c.id)?' open':'')+'><summary>'+esc(c.name||'Nova categoria')+'<small>'+(c.open?'qualquer jogador':c.nominees.length+(c.nominees.length===1?' indicado':' indicados'))+(c.publicOnly?', só voto popular':'')+'</small></summary><div class="bo-category-body"><div class="bo-category-head"><input data-field="category-name" maxlength="60" aria-label="Nome da categoria" value="'+esc(c.name)+'"><label class="bo-check"><input type="checkbox" data-field="public-only"'+(c.publicOnly?' checked':'')+'> Só voto popular</label><label class="bo-check"><input type="checkbox" data-field="open"'+(c.open?' checked':'')+'> Qualquer jogador</label><button type="button" class="admin-btn admin-btn-ghost" data-action="remove-category">Excluir categoria</button></div>'+(c.open?'<p class="bo-muted">O público busca e vota em qualquer jogador brasileiro que jogou as competições de 2026. Não precisa cadastrar indicados.</p>':c.nominees.map(nomineeHTML).join('')+'<div><button type="button" class="admin-btn" data-action="add-nominee">Adicionar indicado</button></div>')+'</div></details>').join('');
}
function renderConfig(){$('bo-opens').value=toInput(config.opensAt);$('bo-closes').value=toInput(config.closesAt);$('bo-weight').value=config.juryWeight;$('bo-visible').checked=config.visible;weightNote();renderCategories();}
function renderLive(){
 const phases={hidden:'A página ainda não mostra os indicados.',scheduled:'Indicados no ar. A votação ainda não abriu.',open:'Votação aberta.',closed:'Votação encerrada. Confira os votos suspeitos e divulgue o resultado.',published:'Resultado divulgado.'};
 $('bo-phase').textContent=phases[view.phase]+' '+view.totals.voters+(view.totals.voters===1?' pessoa votou':' pessoas votaram')+(view.totals.voided?', '+view.totals.voided+' com voto anulado.':'.');
 for(const el of $('bo-form').querySelectorAll('input,button'))if(el.id!=='bo-save')el.disabled=view.published;
 $('bo-save').disabled=!dirty||view.published;
 const juryCategories=view.config.categories.filter(c=>!c.publicOnly).length;
 $('bo-jurors').innerHTML=view.jurors.map(j=>'<div class="bo-row'+(j.active?'':' is-off')+'" data-juror="'+esc(j.id)+'"><div><strong>'+esc(j.name)+'</strong> <code>'+esc(j.code)+'</code><small>Votou em '+j.votes+' de '+juryCategories+' categorias'+(j.active?'':'. Acesso desativado, votos fora da conta')+'</small></div><div class="bo-actions"><button type="button" class="admin-btn" data-action="copy">Copiar convite</button><button type="button" class="admin-btn admin-btn-ghost" data-action="renew">Trocar link e código</button><button type="button" class="admin-btn admin-btn-ghost" data-action="toggle">'+(j.active?'Desativar':'Reativar')+'</button></div></div>').join('')||'<p class="bo-muted">Nenhum jurado cadastrado.</p>';
 $('bo-results-title').textContent=view.published?'Resultado divulgado':view.phase==='closed'?'Resultado para divulgar':'Parcial (só você vê)';
 $('bo-results').innerHTML=view.results.map(c=>{
  const top=c.nominees[0],tied=c.nominees.filter(n=>n.score===top.score&&n.juryVotes===top.juryVotes&&n.publicVotes===top.publicVotes);
  return '<table class="bo-table"><caption>'+esc(c.name)+'</caption><thead><tr><th scope="col">Indicado</th><th scope="col">Júri</th><th scope="col">Público</th><th scope="col">Nota</th></tr></thead><tbody>'+(c.nominees.map(n=>'<tr'+(c.winner===n.id?' class="is-first"':'')+'><td>'+esc(n.name)+(view.published&&c.winner===n.id?' (vencedor)':'')+'</td><td>'+(c.publicOnly?'não vota':n.juryVotes+' ('+percent(n.juryShare)+')')+'</td><td>'+n.publicVotes+' ('+percent(n.publicShare)+')</td><td>'+percent(n.score)+'</td></tr>').join('')||'<tr><td colspan="4">Sem indicados.</td></tr>')+'</tbody></table>'+(c.open?'<p class="bo-muted">Mostrando só os primeiros colocados.</p>':'')+
  (view.phase==='closed'&&!c.winner&&top?'<label class="bo-tie">Empate total. Quem vence?<select data-tie="'+esc(c.id)+'"><option value="">Escolha</option>'+tied.map(n=>'<option value="'+esc(n.id)+'">'+esc(n.name)+'</option>').join('')+'</select></label>':'');
 }).join('');
 const publish=$('bo-publish');publish.hidden=!['closed','published'].includes(view.phase);publish.textContent=view.published?'Retirar divulgação':'Divulgar resultado';
 const row=(scope,item,title,detail,off)=>'<div class="bo-row'+(off?' is-off':'')+'" data-scope="'+scope+'" data-id="'+esc(item.id)+'"><div><strong>'+title+'</strong><small>'+detail+'</small></div><button type="button" class="admin-btn admin-btn-ghost" data-action="void" data-void="'+(off?'0':'1')+'">'+(off?'Desfazer anulação':scope==='network'?'Anular todos':'Anular')+'</button></div>';
 $('bo-networks').innerHTML=view.networks.map(n=>row('network',n,n.voters+' contas na rede '+esc(n.network),'Entre '+date(n.firstAt)+' e '+date(n.lastAt)+(n.voided?'. '+n.voided+' anuladas':''),n.voided===n.voters)).join('')||'<p class="bo-muted">Nenhuma rede com 4 contas ou mais.</p>';
 $('bo-voters').innerHTML=view.voters.map(v=>row('voter',v,esc(v.label),date(v.createdAt)+', rede '+esc(v.network),!!v.voidedAt)).join('')||'<p class="bo-muted">Ninguém votou ainda.</p>';
}
async function loadPeople(){
 const read=async path=>{try{const r=await fetch(path);return r.ok?await r.json():null;}catch{return null;}};
 const [players,teams,photos,rxPlayers,rxTeams]=await Promise.all(['/ffws-br-2026-s2/players.json','/ffws-br-2026-s2/teams.json','/player-data/photo-map.json','/player-rx-data/2026/index.json','/team-rx-data/2026/index.json'].map(read));
 for(const t of rxTeams?.teams||[])for(const name of t.id==='loud-snickers'?[t.name,'LOUD SNICKERS']:[t.name])for(const key of [norm(name),'time '+norm(name)])rx.set(key,'time:'+t.id);
 for(const p of rxPlayers?.players||[])rx.set(norm(p.name),'jogador:'+p.id);
 for(const t of teams?.teams||[])people.set(norm(t.name),{name:t.name,team:'',image:t.logo||''});
 for(const p of players?.players||[])people.set(norm(p.name),{name:p.name,team:p.team||'',image:photos?.photos?.[norm(p.name).replace(/[^a-z0-9]/g,'')]||''});
 $('bo-people').innerHTML=[...people.values()].map(p=>'<option value="'+esc(p.name)+'">'+esc(p.team||'Equipe')+'</option>').join('');
}
// Atleta conhecido abre o próprio Raio-X; coach e equipe abrem o do time.
const rxOf=n=>rx.get(norm(n.name))||rx.get('time '+norm(n.team))||'';
const categoryOf=el=>config.categories.find(c=>c.id===el.closest('[data-category]')?.dataset.category);
const uniqueId=(name,list)=>{const base=slug(name);let id=base;for(let n=2;list.some(x=>x.id===id);n++)id=base+'-'+n;return id;};

$('bo-form').addEventListener('input',event=>{
 const el=event.target,field=el.dataset.field,category=field&&categoryOf(el);
 if(el.id==='bo-opens')config.opensAt=fromInput(el.value);
 else if(el.id==='bo-closes')config.closesAt=fromInput(el.value);
 else if(el.id==='bo-weight'){config.juryWeight=el.value===''?NaN:Number(el.value);weightNote();}
 else if(el.id==='bo-visible')config.visible=el.checked;
 else if(field==='category-name')category.name=el.value;
 else if(field==='public-only')category.publicOnly=el.checked;
 else if(field==='open'){category.open=el.checked;renderCategories();document.querySelector('[data-category="'+category.id+'"] [data-field=open]').focus();}
 else if(field){
  const row=el.closest('[data-nominee]'),nominee=category.nominees.find(n=>n.id===row.dataset.nominee);nominee[field]=el.value;
  const known=field==='name'&&people.get(norm(el.value));
  if(known){nominee.team=known.team;nominee.image=known.image;row.querySelector('[data-field=team]').value=known.team;row.querySelector('[data-field=image]').value=known.image;}
  if(field!=='image')nominee.rx=rxOf(nominee);
  row.querySelector('img').src=nominee.image?src(nominee.image):'/silhueta.webp';
 }
 setDirty(true);
});
$('bo-categories').addEventListener('toggle',event=>{const id=event.target.dataset?.category;if(id)event.target.open?open.add(id):open.delete(id);},true);
$('bo-categories').addEventListener('click',event=>{
 const action=event.target.closest('[data-action]')?.dataset.action;if(!action)return;
 const category=categoryOf(event.target);
 if(action==='add-nominee')category.nominees.push({id:uniqueId('i-'+crypto.randomUUID().slice(0,8),category.nominees),name:'',team:'',image:'',rx:''});
 if(action==='remove-nominee'){const id=event.target.closest('[data-nominee]').dataset.nominee;category.nominees=category.nominees.filter(n=>n.id!==id);}
 if(action==='remove-category'){if(category.nominees.length&&!confirm('Excluir a categoria '+category.name+' e seus indicados?'))return;config.categories=config.categories.filter(c=>c!==category);}
 setDirty(true);renderCategories();
 if(action==='add-nominee')document.querySelector('[data-category="'+category.id+'"] .bo-nominee:last-of-type [data-field=name]')?.focus();
});
$('bo-add-category').addEventListener('click',()=>{const id=uniqueId('categoria-'+crypto.randomUUID().slice(0,8),config.categories);config.categories.push({id,name:'',publicOnly:false,open:false,nominees:[]});open.add(id);setDirty(true);renderCategories();document.querySelector('[data-category="'+id+'"] [data-field=category-name]').focus();});
$('bo-form').addEventListener('submit',event=>{event.preventDefault();run({operation:'save',revision:view.revision,config},'Alterações salvas.');});
$('bo-juror-form').addEventListener('submit',async event=>{event.preventDefault();const input=$('bo-juror-name');if(await run({operation:'jurorAdd',name:input.value},'Acesso criado. Copie o convite e envie ao jurado.'))input.value='';});
$('bo-jurors').addEventListener('click',async event=>{
 const action=event.target.closest('[data-action]')?.dataset.action;if(!action)return;
 const juror=view.jurors.find(j=>j.id===event.target.closest('[data-juror]').dataset.juror);
 if(action==='copy'){
  const text='Olá, '+juror.name+'! Você é jurado do Bala de Ouro, da Central Free Fire.\n\nVote por este link: '+location.origin+'/bala-de-ouro/juri/#'+juror.token+'\nSeu código: '+juror.code+'\n\nO link e o código são pessoais. Não compartilhe.';
  try{await navigator.clipboard.writeText(text);toast('Convite copiado.');}catch{prompt('Copie o convite:',text);}
 }
 if(action==='renew'&&confirm('O link e o código atuais de '+juror.name+' vão parar de funcionar. Os votos já dados continuam. Trocar?'))run({operation:'jurorRenew',id:juror.id},'Acesso trocado. Envie o novo convite.');
 if(action==='toggle')run({operation:'jurorActive',id:juror.id,active:!juror.active},juror.active?'Jurado desativado.':'Jurado reativado.');
});
$('bo-publish').addEventListener('click',()=>{
 if(view.published)return confirm('A página volta a mostrar só que a votação encerrou. Continuar?')&&run({operation:'unpublish'},'Divulgação retirada.');
 const winners=Object.fromEntries([...document.querySelectorAll('[data-tie]')].map(s=>[s.dataset.tie,s.value]));
 if(confirm('O resultado vai aparecer para todos agora. Divulgar?'))run({operation:'publish',winners},'Resultado divulgado.');
});
for(const id of ['bo-networks','bo-voters'])$(id).addEventListener('click',event=>{
 const button=event.target.closest('[data-action=void]');if(!button)return;
 const {scope,id:target}=button.closest('[data-scope]').dataset,voided=button.dataset.void==='1';
 run({operation:'void',scope,id:target,voided},voided?'Votos anulados.':'Anulação desfeita.');
});
$('bo-refresh').addEventListener('click',()=>run(null,'Dados atualizados.'));
window.addEventListener('beforeunload',event=>{if(dirty)event.preventDefault();});
onAuthStateChanged(auth,async user=>{
 if(user?.email?.toLowerCase()!==ADMIN){view=null;config=null;dirty=false;$('bo-app').hidden=true;$('bo-auth').hidden=false;if(user)location.replace('admin.html');return;}
 loadPeople();
 try{const data=await api();$('bo-auth').hidden=true;$('bo-app').hidden=false;apply(data,true);}catch(error){$('bo-auth-message').textContent=error.message;}
});
