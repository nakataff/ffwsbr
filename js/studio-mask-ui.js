// Applied masks are immutable. Edit a private copy until Apply.
(()=>{
 const el=id=>document.getElementById(id),button=(label,fn)=>{
   const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;
 };
 const dialog=document.createElement('dialog'),menu=document.createElement('div');
 dialog.id='maskEditor';menu.id='layerMenu';menu.hidden=true;
 document.body.append(dialog,menu);
 dialog.innerHTML=`
 <header><strong>Máscara da camada</strong><button id="maskCancel">Cancelar</button><button class="primary" id="maskApply">Aplicar</button></header>
 <div class="maskLayout"><div class="maskStage"><canvas id="maskCanvas"></canvas></div>
 <div class="maskTools">
 <label>Recorte<select id="maskMode"><option value="none">Livre</option><option value="fade">Degradê linear</option><option value="band">Faixa</option><option value="ellipse">Oval</option><option value="rect">Retângulo</option></select></label>
 <div class="st-grid"><button id="maskFade">Suavizar embaixo</button><button id="maskClear">Limpar tudo</button></div>
 <div id="maskSliders"></div>
 <label class="checkline"><input type="checkbox" id="maskInvert"> Inverter recorte</label>
 <label>Ao arrastar<select id="maskTool"><option value="move">Mover recorte</option><option value="erase">Pincel · apagar</option><option value="restore">Pincel · restaurar</option></select></label>
 <div id="brushSliders"></div>
 <div class="st-grid"><button id="brushUndo">Desfazer traço</button><button id="maskCompare">Ver original</button></div>
 <label>Predefinições neste navegador<select id="maskSaved"></select></label>
 <div class="st-grid"><button id="maskSave">Salvar como…</button><button id="maskDelete">Excluir preset</button></div>
 <small id="maskNote" role="status"></small></div></div>`;
 const cv=el('maskCanvas'),mode=el('maskMode'),tool=el('maskTool'),saved=el('maskSaved'),note=el('maskNote');
 const fresh=()=>({mode:'none',x:.5,y:.5,width:.85,height:.65,angle:0,soft:25,invert:false,strokes:[]});
 const fade=()=>({...fresh(),mode:'fade',y:.8,soft:36});
 let draft,target,drag,original=false,copy,frame;
 const ranges={},brush={size:12,hard:40};
 for(const [key,title,min,max] of [['x','Centro X',0,100],['y','Centro Y',0,100],['width','Largura',1,150],['height','Altura',1,150],['angle','Ângulo',-180,180],['soft','Suavização',0,100],['size','Tamanho do pincel',1,100],['hard','Dureza',0,100]]){
   const label=document.createElement('label'),input=document.createElement('input'),out=document.createElement('output');
   input.type='range';input.min=min;input.max=max;
   label.append(title,' ',out,input);el(key in brush?'brushSliders':'maskSliders').append(label);
   const factor=['x','y','width','height'].includes(key)?100:1;
   ranges[key]={label,input,out,factor};
   input.oninput=()=>{(key in brush?brush:draft)[key]=+input.value/factor;sync()};
 }
 function paint(){
   const f=Math.min(1,900/Math.max(target.w,target.h)),w=Math.max(1,Math.round(target.w*f)),h=Math.max(1,Math.round(target.h*f));
   const layer={...target,x:w/2,y:h/2,w,h,angle:0,flipX:false,flipY:false,visible:true,opacity:100,edge:false,shadow:false,mask:original?null:draft};
   const c=LC.render({w,h,layers:[layer]},stCanvas,LE);
   cv.width=w;cv.height=h;cv.getContext('2d').drawImage(c,0,0);
   const box=cv.parentElement,k=Math.min(box.clientWidth/w,box.clientHeight/h);
   cv.style.width=w*k+'px';cv.style.height=h*k+'px';
 }
 function sync(){
   mode.value=draft.mode;el('maskInvert').checked=draft.invert;
   el('maskCompare').textContent=original?'Ver máscara':'Ver original';
   el('brushUndo').disabled=!draft.strokes.length;
   for(const [key,{input,label,out,factor}] of Object.entries(ranges)){
     input.value=Math.round((key in brush?brush:draft)[key]*factor);
     out.textContent=input.value+(key==='angle'?'°':'%');
     label.hidden=key in brush?tool.value==='move':mode.value==='none'||key==='width'&&['band','fade'].includes(mode.value)||key==='height'&&mode.value==='fade';
   }
   cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{if(dialog.open)paint()});
 }
 const key='cff-mask-presets-v1';
 let presets=stRead(key,[]);
 if(!Array.isArray(presets))presets=[];
 function populate(){
   saved.replaceChildren(new Option('Escolher máscara…',''));
   presets.forEach((p,i)=>saved.add(new Option(p.name,String(i))));
   el('maskDelete').disabled=true;
 }
 function persist(next){
   try{localStorage.setItem(key,JSON.stringify(next));presets=next;populate();note.textContent='Predefinições atualizadas.'}
   catch{note.textContent='Sem espaço para salvar a máscara neste navegador.'}
 }
 el('maskSave').onclick=()=>{
   const name=prompt('Nome da máscara')?.trim().slice(0,60);if(!name)return;
   if(presets.some(p=>p.name===name)&&!confirm('Substituir esta predefinição?'))return;
   persist([...presets.filter(p=>p.name!==name),{name,mask:structuredClone(draft)}]);
 };
 saved.onchange=()=>{el('maskDelete').disabled=!saved.value;if(saved.value){draft=structuredClone(presets[+saved.value].mask);original=false;sync()}};
 el('maskDelete').onclick=()=>{if(saved.value&&confirm('Excluir esta predefinição?'))persist(presets.filter((_,i)=>i!==+saved.value))};
 mode.onchange=()=>{draft.mode=mode.value;original=false;sync()};
 tool.onchange=()=>{original=false;sync()};
 el('maskInvert').onchange=e=>{draft.invert=e.target.checked;sync()};
 el('maskCompare').onclick=()=>{original=!original;sync()};
 el('maskFade').onclick=()=>{draft={...fade(),strokes:draft.strokes};original=false;sync()};
 el('maskClear').onclick=()=>{draft=fresh();original=false;sync()};
 el('brushUndo').onclick=()=>{draft.strokes.pop();sync()};
 el('maskCancel').onclick=()=>dialog.close();
 function commit(l,m){if(!l||l.locked)return;stLayerRemember();l.mask=m;stLayerRefresh()}
 el('maskApply').onclick=()=>{commit(target,draft);dialog.close()};
 dialog.onclose=()=>{drag=null;target=null;draft=null};
 window.addEventListener('resize',()=>{if(dialog.open)sync()});
 function edit(l){
   if(!l||l.locked)return;
   target=l;draft=structuredClone(l.mask||fresh());original=false;tool.value='move';note.textContent='Escolha o recorte ou use o pincel. Arraste para ajustar.';populate();dialog.showModal();sync();
 }
 const coords=e=>{const r=cv.getBoundingClientRect();return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height].map(v=>Math.max(0,Math.min(1,v)))};
 function drawAt(e){
   if(!drag||drag.id!==e.pointerId)return;
   const p=coords(e);
   if(drag.stroke)drag.stroke.points.push(p);
   else [draft.x,draft.y]=p;
   sync();
 }
 cv.onpointerdown=e=>{
   if(e.button!==0||drag)return;original=false;cv.setPointerCapture(e.pointerId);drag={id:e.pointerId};
   if(tool.value!=='move'){drag.stroke={...brush,restore:tool.value==='restore',points:[]};draft.strokes.push(drag.stroke)}
   else if(draft.mode==='none')draft.mode='fade';
   drawAt(e);
 };
 cv.onpointermove=drawAt;cv.onlostpointercapture=()=>drag=null;
 const quick=document.createElement('div');quick.className='st-grid';
 quick.append(button('Máscara…',()=>edit(selectedLayer())),button('Suavizar embaixo',()=>commit(selectedLayer(),fade())));
 lp.querySelector('.st-layer-actions').before(quick);
 function update(){quick.hidden=!selectedLayer()||selectedLayer().locked}
 const list=el('stLayerList');
 new MutationObserver(update).observe(list,{childList:true});update();
 function show(e,l){
   if(!l)return;e.preventDefault();stComposition.selected=l.id;stLayerRefresh(false);
   menu.replaceChildren();
   function add(label,fn){menu.append(button(label,()=>{menu.hidden=true;fn()}))}
   const action=(label,id)=>add(label,()=>lp.querySelector('[data-layer-action="'+id+'"]').click());
   if(!l.locked){
     add('Máscara…',()=>edit(l));add('Suavizar embaixo',()=>commit(l,fade()));
     if(copy)add('Colar máscara',()=>commit(l,copy));
     if(l.mask)add('Remover máscara',()=>commit(l,null));
     action('Centralizar','center');action('Espelhar','flipX');action('Girar 90°','right');
   }
   if(l.mask)add('Copiar máscara',()=>{copy=l.mask});
   action('Duplicar','duplicate');action('Mover ao topo','front');action('Mover ao fundo','back');
   add(l.locked?'Destravar':'Travar',()=>{stLayerRemember();l.locked=!l.locked;stLayerRefresh()});
   if(!l.locked)action('Excluir','delete');
   menu.hidden=false;menu.style.left=Math.max(0,Math.min(e.clientX,innerWidth-menu.offsetWidth-5))+'px';
   menu.style.top=Math.max(0,Math.min(e.clientY,innerHeight-menu.offsetHeight-5))+'px';
 }
 lc.oncontextmenu=e=>{if(!stComposition)return;const p=point(e);show(e,LC.selectHit(LC.hitLayers(stComposition,p.x,p.y,stCanvas),stComposition.selected))};
 document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))menu.hidden=true},true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape')menu.hidden=true;if(dialog.open||!menu.hidden)e.stopPropagation()},true);
 // Keep the list mounted during pointer capture, including when scrolling.
 window.stBindRow=(row,l)=>{
   row.oncontextmenu=e=>show(e,l);
   const grip=button('⠿',()=>{});grip.title='Arrastar camada';grip.className='layerGrip';row.prepend(grip);
   let start,drop;
   const clear=()=>list.querySelectorAll('.dropAbove,.dropBelow').forEach(r=>r.classList.remove('dropAbove','dropBelow'));
   row.dataset.id=l.id;
   row.onpointerdown=e=>{
     if(e.button!==0||!(grip.contains(e.target)||row.querySelector('.st-layer-name').contains(e.target)))return;
     if(e.pointerType==='touch'&&e.target!==grip)return;
     start=e.clientY;drop=null;e.target.setPointerCapture(e.pointerId);
   };
   row.onpointermove=e=>{
     if(start==null||!(e.buttons&1)||Math.abs(e.clientY-start)<4&&!drop)return;
     if(!row.hasPointerCapture(e.pointerId))row.setPointerCapture(e.pointerId);clear();
     const box=list.getBoundingClientRect();
     if(e.clientY<box.top+20)list.scrollTop-=15;
     if(e.clientY>box.bottom-20)list.scrollTop+=15;
     const rows=[...list.children],r=rows.find(v=>v.getBoundingClientRect().bottom>=e.clientY)||rows.at(-1);
     const b=r.getBoundingClientRect(),above=e.clientY<b.top+b.height/2;
     drop={id:r.dataset.id,above};r.classList.add(above?'dropAbove':'dropBelow');
   };
   row.onpointerleave=e=>{if(!drop&&!(e.buttons&1))start=null};
   row.onpointercancel=()=>{clear();start=drop=null};
   row.onpointerup=()=>{
     clear();start=null;if(!drop||drop.id===l.id)return;
     const scroll=list.scrollTop;stLayerRemember();LC.moveLayer(stComposition,l.id,drop.id,drop.above);stLayerRefresh();list.scrollTop=scroll;
   };
 };
})();
