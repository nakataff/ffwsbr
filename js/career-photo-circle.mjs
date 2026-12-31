// Foto em círculo: o recorte vira uma imagem redonda pronta, que funciona em qualquer página e card.
// O endereço salvo guarda, depois do #, o enquadramento e a foto original para editar de novo.
// Sem vírgulas: o Mercado separa por vírgula as fotos de um card coletivo.
const MARK='#circulo=',MAX_ZOOM=5,OUTPUT=640,MAX_URL=480;
const between=(v,min,max)=>Math.min(max,Math.max(min,v));
export const DEFAULT_FRAME={x:.5,y:.35,zoom:1};
export function parseCirclePhoto(value){
 const text=String(value||''),at=text.indexOf(MARK);if(at<0)return null;
 const url=text.slice(0,at),[x,y,zoom,...rest]=text.slice(at+MARK.length).split('_'),numbers=[x,y,zoom].map(Number);
 let source='';try{source=decodeURIComponent(rest.join('_'));}catch{}
 if(!source||numbers.some(n=>!Number.isFinite(n)))return {url,source:url,frame:{x:.5,y:.5,zoom:1}};
 return {url,source,frame:{x:between(numbers[0],0,1),y:between(numbers[1],0,1),zoom:between(numbers[2],1,MAX_ZOOM)}};
}
export function circlePhotoUrl(url,source,{x,y,zoom}){
 const clean=String(url).split('#')[0],full=clean+MARK+[x,y,zoom].map(n=>+n.toFixed(4)).join('_')+'_'+encodeURIComponent(source).replace(/'/g,'%27');
 // A busca pública ignora endereços longos; nesse caso fica só o recorte pronto.
 return full.length<=MAX_URL?full:clean+MARK+'1';
}
// Quadrado da foto que aparece no círculo, sempre dentro da imagem.
export function cropArea(width,height,{x,y,zoom}){
 const side=Math.min(width,height)/between(zoom,1,MAX_ZOOM),half=side/2,cx=between(x*width,half,width-half),cy=between(y*height,half,height-half);
 return {side,left:cx-half,top:cy-half,x:cx/width,y:cy/height};
}
export function drawCircle(canvas,image,frame,{guide=false}={}){
 const size=canvas.width,ctx=canvas.getContext('2d'),a=cropArea(image.naturalWidth,image.naturalHeight,frame),paint=()=>ctx.drawImage(image,a.left,a.top,a.side,a.side,0,0,size,size);
 ctx.clearRect(0,0,size,size);ctx.imageSmoothingQuality='high';
 if(guide){ctx.globalAlpha=.16;paint();ctx.globalAlpha=1;}
 ctx.save();ctx.beginPath();ctx.arc(size/2,size/2,size/2,0,Math.PI*2);ctx.clip();
 ctx.fillStyle='#102033';ctx.fillRect(0,0,size,size);paint();ctx.restore();
 if(guide){ctx.beginPath();ctx.arc(size/2,size/2,size/2-2,0,Math.PI*2);ctx.lineWidth=4;ctx.strokeStyle='#00c8ff';ctx.stroke();}
}
export function mountCirclePhoto(form,{saved='',upload,copyLink,onChange=()=>{}}){
 const host=form.querySelector('[data-career-photo-shape]'),input=form.elements.photo,previous=parseCirclePhoto(saved);
 let lastSource=input.value.trim(),frame={...(previous?.frame||DEFAULT_FRAME)},image=null,request=0,baked=previous?{key:'',url:saved}:null;
 host.innerHTML=`<fieldset class="career-photo-shape"><legend>Formato da foto</legend>
  <div class="career-shape-options"><label><input type="radio" name="photoShape" value="normal"${previous?'':' checked'}> <span><strong>Normal</strong><small>Para foto com fundo transparente</small></span></label><label><input type="radio" name="photoShape" value="circle"${previous?' checked':''}> <span><strong>Em círculo</strong><small>Para foto comum, com fundo</small></span></label></div>
  <p class="career-hint" data-circle-empty hidden>Envie ou escolha uma foto acima para enquadrar.</p>
  <div class="career-circle-editor" data-circle-editor hidden><canvas width="520" height="520" tabindex="0" role="img" aria-label="Enquadramento da foto. Arraste, ou use as setas para mover e + e − para aproximar." data-circle-stage></canvas>
  <div class="career-circle-controls"><p class="career-hint">Arraste a foto para escolher a parte que aparece no círculo.</p><label>Aproximar<input type="range" min="1" max="${MAX_ZOOM}" step="any" value="1" data-circle-zoom></label><button type="button" class="admin-btn admin-btn-ghost" data-circle-reset>Voltar ao início</button><p class="career-hint" data-circle-status role="status"></p></div></div></fieldset>`;
 const q=s=>host.querySelector(s),stage=q('[data-circle-stage]'),zoom=q('[data-circle-zoom]'),status=q('[data-circle-status]'),editor=q('[data-circle-editor]'),active=()=>q('[value=circle]').checked,key=()=>JSON.stringify([input.value.trim(),frame]);
 function draw(){
  zoom.value=frame.zoom;if(!image)return;
  const a=cropArea(image.naturalWidth,image.naturalHeight,frame);
  drawCircle(stage,image,frame,{guide:true});
  status.textContent=a.side<200?'Com esse zoom a foto pode ficar sem nitidez. Afaste um pouco ou envie uma foto maior.':'';
 }
 function change(next){
  if(!image)return;
  frame={...frame,...next};frame.zoom=between(frame.zoom,1,MAX_ZOOM);
  const a=cropArea(image.naturalWidth,image.naturalHeight,frame);frame.x=a.x;frame.y=a.y;draw();onChange();
 }
 async function open(source,crop){const next=new Image();if(crop)next.crossOrigin='anonymous';next.src=new URL(source,location.origin+'/').href;await next.decode();return next;}
 async function load(){
  const current=++request,source=input.value.trim(),on=active();image=null;
  editor.hidden=!on||!source;form.classList.toggle('has-circle-photo',!editor.hidden);
  q('[data-circle-empty]').hidden=!on||!!source;if(editor.hidden)return;
  stage.getContext('2d')?.clearRect(0,0,stage.width,stage.height);status.textContent='Carregando a foto…';
  let next;
  try{next=await open(source,true);}
  catch{
   // O link pode abrir normalmente e mesmo assim não deixar recortar: usa uma cópia no Cloudinary.
   try{
    if(!/^https:\/\//i.test(source)||!copyLink)throw Error();
    await open(source,false);if(current!==request)return;
    status.textContent='Copiando a foto do link…';
    const copy=(await copyLink(source)).url;if(current!==request)return;
    next=await open(copy,true);if(current!==request)return;
    input.value=lastSource=copy;
   }catch(error){if(current===request)status.textContent='Não consegui abrir esta foto para recortar. '+(error?.message&&error.name==='Error'?error.message+' ':'')+'Confira o link ou envie o arquivo pelo botão acima.';return;}
  }
  if(current!==request)return;image=next;draw();
 }
 let typing;
 const sourceChanged=()=>{const value=input.value.trim();if(value===lastSource)return;lastSource=value;frame={...DEFAULT_FRAME};image=null;++request;clearTimeout(typing);typing=setTimeout(load,350);};
 input.addEventListener('input',sourceChanged);input.addEventListener('change',sourceChanged);
 host.querySelectorAll('[name=photoShape]').forEach(r=>r.addEventListener('change',()=>{onChange();load();}));
 zoom.addEventListener('input',()=>change({zoom:Number(zoom.value)}));
 q('[data-circle-reset]').addEventListener('click',()=>change({...DEFAULT_FRAME}));
 stage.addEventListener('wheel',e=>{if(!image)return;e.preventDefault();change({zoom:frame.zoom*Math.exp(-e.deltaY*.0015)});},{passive:false});
 stage.addEventListener('keydown',e=>{
  const step=.03/frame.zoom,moves={ArrowLeft:{x:frame.x-step},ArrowRight:{x:frame.x+step},ArrowUp:{y:frame.y-step},ArrowDown:{y:frame.y+step},'+':{zoom:frame.zoom*1.1},'=':{zoom:frame.zoom*1.1},'-':{zoom:frame.zoom/1.1}}[e.key];
  if(moves){e.preventDefault();change(moves);}
 });
 // Um dedo (ou o mouse) arrasta; dois dedos aproximam.
 const pointers=new Map(),spread=()=>{const [a,b]=[...pointers.values()];return Math.hypot(a.x-b.x,a.y-b.y);};
 stage.addEventListener('pointerdown',e=>{if(!image)return;stage.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});});
 stage.addEventListener('pointermove',e=>{
  const last=pointers.get(e.pointerId);if(!last||!image)return;
  const before=pointers.size===2?spread():0,now={x:e.clientX,y:e.clientY};pointers.set(e.pointerId,now);
  if(before){change({zoom:frame.zoom*spread()/before});return;}
  if(pointers.size>1)return;
  const unit=cropArea(image.naturalWidth,image.naturalHeight,frame).side/stage.getBoundingClientRect().width;
  change({x:frame.x-(now.x-last.x)*unit/image.naturalWidth,y:frame.y-(now.y-last.y)*unit/image.naturalHeight});
 });
 for(const type of ['pointerup','pointercancel'])stage.addEventListener(type,e=>pointers.delete(e.pointerId));
 if(baked)baked.key=key();
 load();
 // Endereço a salvar. Só envia uma imagem nova quando a foto ou o enquadramento mudou.
 return async function photoToSave(onStatus){
  const source=input.value.trim();if(!active()||!source)return source;
  if(baked?.key===key())return baked.url;
  if(!image)throw Error('A foto em círculo ainda não abriu. Aguarde, envie o arquivo ou escolha o formato Normal.');
  const used=key(),chosen={...frame},side=cropArea(image.naturalWidth,image.naturalHeight,chosen).side,canvas=document.createElement('canvas');
  canvas.width=canvas.height=Math.round(between(side,240,OUTPUT));drawCircle(canvas,image,chosen);
  const blob=await new Promise((done,failed)=>canvas.toBlob(b=>b?done(b):failed(Error('Não foi possível recortar a foto.')),'image/png'));
  const result=await upload(new File([blob],'foto-circulo.png',{type:'image/png'}),onStatus);
  baked={key:used,url:circlePhotoUrl(result.originalUrl||result.url,source,chosen)};
  return baked.url;
 };
}
