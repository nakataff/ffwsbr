// Local editable snapshots. Each image is stored once per project, even for duplicates.
async function packStudio(state,encode){
 const refs=new Map(),assets=[],layers=[];
 for(const {img,...props} of state.layers){
   if(!props.kind){
     if(!refs.has(img)){refs.set(img,assets.length);assets.push(await encode(img))}
     props.asset=refs.get(img);
   }
   layers.push(props);
 }
 return {...state,layers,assets};
}
async function unpackStudio(record,decode,element,id){
 const {assets,layers,...state}=record,images=[];
 for(const blob of assets)images.push(await decode(blob));
 const selected=state.selected;
 state.selected=null;
 state.layers=layers.map(({asset,...layer})=>{
   const old=layer.id;layer.id=id();
   if(old===selected)state.selected=layer.id;
   if(layer.kind)element(layer);
   else if(!(layer.img=images[asset]))throw Error('Imagem ausente');
   return layer;
 });
 return state;
}
(()=>{
 const panel=st('projectDialog'),list=st('projectList'),status=st('projectStatus'),resume=st('projectResume');
 const files=new WeakMap();
 window.stCacheSource=(img,file)=>files.set(img,file);
 function encode(img){
   if(files.has(img))return files.get(img);
   return new Promise((resolve,reject)=>img.toBlob(blob=>{
     if(!blob)return reject(Error('Imagem inválida'));
     files.set(img,blob);resolve(blob);
   },'image/png'));
 }
 async function decode(blob){
   const img=await loadImageElementFromFile(new File([blob],blob.name||'camada.png',{type:blob.type||'image/png'}));
   files.set(img,blob);return img;
 }
 let connection;
 function openDB(){
   if(!connection)connection=new Promise((resolve,reject)=>{
     const req=indexedDB.open('central-studio-projects',1);
     req.onupgradeneeded=()=>{for(const n of ['info','data'])req.result.createObjectStore(n)};
     req.onsuccess=()=>resolve(req.result);
     req.onerror=()=>reject(req.error);
   });
   return connection;
 }
 async function db(op,key,data,info){
   const database=await openDB();
   return new Promise((resolve,reject)=>{
     const write=op==='put'||op==='delete';
     const tx=database.transaction(['info','data'],write?'readwrite':'readonly');
     tx.onabort=()=>reject(tx.error);
     const meta=tx.objectStore('info'),body=tx.objectStore('data');
     let req;
     tx.oncomplete=()=>resolve(req?.result);
     try{
       if(op==='put'){body.put(data,key);meta.put(info,key)}
       else if(op==='delete'){body.delete(key);meta.delete(key)}
       else req=op==='list'?meta.getAll():op==='info'?meta.get(key):body.get(key);
     }catch(e){tx.abort();reject(e)}
   });
 }
 const draft='draft';
 let pending,queue=Promise.resolve(),timer,revision=0,epoch=-1,active=false,title='';
 const error='Não foi possível salvar. Verifique o espaço e as permissões do navegador.';
 function snapshot(){
   return {state:LC.clone(stComposition),filename:fileName.value,format:outputFormat.value,quality:qualityRange.value,jpeg:jpegBackground.value,date:Date.now(),rev:++revision};
 }
 function save(s,key,name){
   const job=queue.then(async()=>{
     const {state,rev,...settings}=s;
     const art=await packStudio(state,encode);
     await db('put',key,{art,...settings},{key,name,date:s.date,w:state.w,h:state.h,count:state.layers.length});
     if(key===draft){
       resume.hidden=false;
       if(rev===revision)status.textContent='Rascunho salvo';
     }
   });
   queue=job.catch(()=>{status.textContent=error});
   return job;
 }
 function flush(){
   clearTimeout(timer);
   if(pending){const s=pending;pending=null;save(s,draft,'Último projeto')}
   return queue;
 }
 window.stProjectChange=()=>{
   if(!stComposition)return;
   if(epoch!==stLayerEpoch){flush();epoch=stLayerEpoch;active=false;title='';status.textContent=''}
   if(!active&&!stComposition.layers.length&&!stComposition.background)return;
   active=true;pending=snapshot();status.textContent='Salvando…';
   clearTimeout(timer);timer=setTimeout(flush,400);
 };
 window.stProjectExit=()=>{flush();status.textContent=''};
 fileName.addEventListener('input',window.stProjectChange);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()});
 window.addEventListener('pagehide',flush);
 let busy=false;
 async function restore(key,name){
   if(busy||stBusy)return;
   if((stComposition||stPaused)&&active&&!confirm('Substituir a arte atual? Salve uma cópia com nome para manter as duas.'))return;
   busy=true;
   try{
     await flush();
     const record=await db('get',key);
     const next=await unpackStudio(record.art,decode,l=>LC.remakeElement(l,stCanvas),layerId);
     LC.dimensions(next.w,next.h);
     if(stBusy)return;
     if(panel.open)panel.close();
     stStartComposition(false,next);
     title=key===draft?'':name;
     fileName.value=record.filename;
     if([...outputFormat.options].some(o=>!o.disabled&&o.value===record.format))outputFormat.value=record.format;
     qualityRange.value=record.quality;jpegBackground.value=record.jpeg;
     active=true;updateFormatUI();
   }catch{alert('Não foi possível recuperar este projeto neste navegador.')}
   finally{busy=false}
 }
 function action(label,fn){
   const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;
 }
 async function show(){
   if(!panel.open)panel.showModal();
   list.textContent='Carregando…';
   try{
     await flush();
     const items=await db('list');
     list.replaceChildren();
     if(!items.length)list.textContent='Nenhum projeto salvo neste navegador.';
     for(const item of items.sort((a,b)=>Number(b.key===draft)-Number(a.key===draft)||b.date-a.date)){
       const row=document.createElement('div'),label=document.createElement('div'),detail=document.createElement('small');
       label.textContent=item.name;
       detail.textContent=item.w+' × '+item.h+' · '+new Date(item.date).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
       label.append(detail);
       row.append(label,action('Abrir',()=>restore(item.key,item.name)));
       if(item.key!==draft)row.append(action('Excluir',async()=>{
         if(!confirm('Excluir “'+item.name+'” deste navegador?'))return;
         try{await db('delete',item.key);show()}catch{alert('Não foi possível excluir.')}
       }));
       list.append(row);
     }
   }catch{list.textContent='Armazenamento local indisponível.'}
 }
 st('projectSave').onclick=async()=>{
   if(!stComposition)return;
   const name=prompt('Nome do projeto',title||fileName.value)?.trim().slice(0,80);
   if(!name)return;
   const key='named:'+name.toLocaleLowerCase('pt-BR');
   try{
     await flush();
     if(await db('info',key)&&!confirm('Atualizar a cópia salva de “'+name+'”?'))return;
     if(!stComposition)return;
     active=true;window.stProjectChange();const s=pending;flush();
     await save(s,key,name);title=name;status.textContent='Projeto salvo · '+name;
   }catch{alert(error)}
 };
 st('projectOpen').onclick=show;
 resume.onclick=()=>stPaused?stResumeComposition():restore(draft,'');
 st('projectClose').onclick=()=>panel.close();
 db('info',draft).then(info=>{if(info)resume.hidden=false}).catch(()=>{status.textContent='Armazenamento indisponível'});
})();
