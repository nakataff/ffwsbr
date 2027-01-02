// Galeria de fotos do repositório e versão leve (thumb) do cadastro de carreiras.
// data/career-photo-catalog.json é refeito sozinho a cada foto enviada (scripts/build-photo-thumbs.py).
import {esc} from './career-client.mjs?v=20261231-will7';
const clean=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const sitePath=value=>{const path=String(value||'').split(/[?#]/)[0];return !path||/^https?:/i.test(path)?path:'/'+path.replace(/^\/+/,'');};
let catalog;
function photos(){
 return catalog||=fetch('/data/career-photo-catalog.json',{cache:'no-cache'}).then(response=>{if(!response.ok)throw Error('Galeria indisponível.');return response.json();}).then(data=>Array.isArray(data.photos)?data.photos:[]).catch(error=>{catalog=null;throw error;});
}
const thumbOf=async photo=>(await photos()).find(item=>item.path&&item.path===sitePath(photo))?.thumb||'';
// `nicks` traz os outros nomes da pessoa (GUIFOX7 também é Guifox). Foto em uso primeiro, mesmo quando o arquivo tem outro nome (WF9 usa wf.webp).
export function searchPhotos(items,query,current='',nicks=[]){
 const q=clean(query),used=sitePath(current),known=new Set(nicks.map(clean).filter(Boolean)),found=items.filter(item=>!q||known.has(clean(item.name))||clean(item.name).includes(q)||clean(item.path||item.thumb).includes(q)),inUse=item=>!!used&&[item.path,item.thumb].includes(used);
 return [...items.filter(inUse),...found.filter(item=>!inUse(item))];
}
export function openPhotoPicker(form,{field='photo',current=''}={}){
 let dialog=document.getElementById('career-photo-picker');
 if(!dialog){
  dialog=document.createElement('dialog');dialog.id='career-photo-picker';dialog.className='career-photo-picker';
  dialog.innerHTML=`<div class="career-photo-picker-head"><div><h2></h2><p>Fotos do repositório da Central Free Fire</p></div><button type="button" data-photo-close aria-label="Fechar galeria">×</button></div>
   <label class="career-photo-search-label">Buscar pessoa ou arquivo<input type="search" data-photo-search autocomplete="off" placeholder="Ex.: Frois, MT7, Joker"></label>
   <p data-photo-count class="career-hint" role="status"></p>
   <div class="career-photo-picker-grid" data-photo-options></div>
   <div class="career-photo-picker-actions"><button type="button" class="admin-btn admin-btn-ghost" data-photo-more hidden>Mostrar mais fotos</button><button type="button" class="admin-btn admin-btn-ghost" data-photo-close>Cancelar</button></div>`;
  document.body.append(dialog);
  dialog.querySelectorAll('[data-photo-close]').forEach(b=>b.addEventListener('click',()=>dialog.close()));
 }
 const q=s=>dialog.querySelector(s),search=q('[data-photo-search]'),grid=q('[data-photo-options]'),count=q('[data-photo-count]'),more=q('[data-photo-more]'),light=field==='photoThumb',used=sitePath(current);
 let items=[],limit=36;const own=String(form.elements.name.value||'').trim(),nicks=String(form.elements.aliases?.value||'').split('\n');
 q('h2').textContent=light?'Escolher thumb':'Escolher foto';
 function draw(){
  const found=searchPhotos(items,search.value,current,search.value.trim()===own?nicks:[]);
  count.textContent=found.length?found.length+' foto(s) encontrada(s)':'Nenhuma foto com esse nome.';
  grid.innerHTML=found.slice(0,limit).map(item=>{const path=light?item.thumb:item.path,file=path.split('/').pop();return `<button type="button" class="career-photo-option" data-photo-path="${esc(path)}" title="${esc(path)}"><img src="${esc(item.thumb||path)}" loading="lazy" decoding="async" alt="" onerror="this.onerror=null;this.src='/silhueta.webp'"><span>${esc(file)}</span><small>${path===used?'Em uso · ':''}${item.kind==='coach'?'Comissão técnica':/^\/fotos novas\//.test(path)?'Foto nova':'Jogador'}${!light&&item.thumb?' · com thumb':''}</small></button>`;}).join('');
  more.hidden=found.length<=limit;
 }
 search.oninput=()=>{limit=36;draw();};
 more.onclick=()=>{limit+=36;draw();};
 grid.onclick=event=>{
  const choice=event.target.closest('[data-photo-path]');if(!choice||!form.isConnected)return;
  form.elements[field].value=choice.dataset.photoPath;form.elements[field].dispatchEvent(new Event('input',{bubbles:true}));dialog.close();
 };
 search.value=own;grid.innerHTML='';more.hidden=true;count.textContent='Carregando as fotos disponíveis…';dialog.showModal();
 photos().then(list=>{if(!dialog.open)return;items=list.filter(item=>light?item.thumb:item.path);draw();}).catch(()=>{if(dialog.open)count.textContent='Não foi possível carregar a galeria. Você ainda pode colar o caminho da foto manualmente.';});
}
export const thumbField=p=>`<div class="career-wide career-photo-field" data-career-photo-thumb><span>Thumb: versão leve da foto (opcional)</span><div class="career-photo-edit"><img data-thumb-preview src="${esc(p.photoThumb||'/silhueta.webp')}" alt="Prévia da thumb" onerror="this.onerror=null;this.src='/silhueta.webp'"><div><input name="photoThumb" type="text" maxlength="1500" value="${esc(p.photoThumb||'')}" placeholder="https://… ou /player-photos/thumbs/foto.webp" autocomplete="off" aria-label="Endereço da thumb"><small>Usada nos lugares pequenos: cards do Mercado, busca e elenco. Se ficar vazia, o site usa a foto normal.</small><div class="career-toolbar"><button type="button" class="admin-btn admin-btn-ghost career-photo-choose" data-thumb-choose>Escolher thumb do repositório</button><button type="button" class="admin-btn admin-btn-ghost career-photo-choose" data-thumb-send>Enviar thumb</button></div><input type="file" data-thumb-file accept="image/png,image/jpeg,image/webp,image/avif" hidden><p class="career-hint" data-thumb-status role="status" aria-live="polite"></p></div></div></div>`;
export function mountPhotoThumb(form,{valid=()=>true}={}){
 const host=form.querySelector('[data-career-photo-thumb]'),photo=form.elements.photo,input=form.elements.photoThumb,q=s=>host.querySelector(s),preview=q('[data-thumb-preview]'),status=q('[data-thumb-status]'),file=q('[data-thumb-file]'),send=q('[data-thumb-send]');
 // "auto" é a thumb da foto atual; ao trocar a foto ela sai. A que foi digitada depois da troca fica.
 let auto=input.value.trim(),last=photo.value.trim(),request=0,sending=false;
 const show=()=>{preview.src=input.value.trim()||'/silhueta.webp';};
 async function photoChanged(){
  const value=photo.value.trim();if(value===last)return;last=value;const current=++request;
  if(input.value.trim()!==auto)return;
  input.value=auto='';status.textContent='';show();
  let found='';try{found=await thumbOf(value);}catch{}
  if(current!==request||!found||input.value.trim())return;
  input.value=auto=found;status.textContent='Thumb desta foto encontrada no repositório.';show();
 }
 photo.addEventListener('input',photoChanged);photo.addEventListener('change',photoChanged);
 input.addEventListener('input',()=>{status.textContent='';delete form.dataset.nonce;show();});
 q('[data-thumb-choose]').addEventListener('click',()=>openPhotoPicker(form,{field:'photoThumb',current:input.value.trim()}));
 send.addEventListener('click',()=>file.click());
 file.addEventListener('change',async()=>{
  const image=file.files[0],api=window.CFF_ADMIN_IMAGE_UPLOAD;if(!image||sending||!valid())return;
  const config=api?.getSettings();if(!config?.cloudName||!config.uploadPreset){status.textContent='Configure o Cloudinary no envio de foto, acima, antes de enviar.';file.value='';return;}
  const submit=form.querySelector('button[type=submit]');sending=send.disabled=true;submit.disabled=true;
  try{const result=await api.uploadFile(image,text=>{status.textContent=text;},'centralfreefire,carreiras');if(!valid()||!form.isConnected)return;input.value=result.url;input.dispatchEvent(new Event('input',{bubbles:true}));status.textContent='Thumb enviada. Clique em Salvar cadastro.';}
  catch(error){status.textContent=error.message||'Não foi possível enviar a thumb.';}
  finally{sending=send.disabled=false;submit.disabled=false;file.value='';}
 });
 form.addEventListener('submit',event=>{if(sending){event.preventDefault();event.stopImmediatePropagation();}},true);
}
