/* Lightweight non-destructive image composition. Layers ordered bottom to top. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CFF_STUDIO_LAYERS=api;})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v)),num=(v,d)=>Number.isFinite(Number(v))?Number(v):d;
const fxDefaults={edge:false,edgeWidth:8,edgeColor:'#ffffff',edgeColor2:'#009fd8',edgeGradient:false,edgeAngle:90,edgeOpacity:100,shadow:false,shadowColor:'#000000',shadowColor2:'#009fd8',shadowGradient:false,shadowAngle:90,shadowOpacity:65,shadowBlur:18,shadowX:8,shadowY:12,pad:true};
function dimensions(w,h){w=Number(w);h=Number(h);if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>8192||h>8192||w*h>24000000)throw Error('Use dimensões entre 1 e 8192 px, até 24 megapixels.');return {w,h}}
function documentState(w,h){return {...dimensions(w,h),background:false,color:'#ffffff',layers:[],selected:null}}
function resizeDocument(state,w,h,mode='canvas'){
 const dims=dimensions(w,h),f=mode==='scale'?Math.min(dims.w/state.w,dims.h/state.h):1;
 const layers=state.layers.map(l=>{
   const next={...l,x:dims.w/2+(l.x-state.w/2)*f,y:dims.h/2+(l.y-state.h/2)*f};
   if(mode==='scale'){
     next.w=Math.max(1,l.w*f);next.h=Math.max(1,l.h*f);
     dimensions(Math.ceil(next.w),Math.ceil(next.h));
     for(const [k,min,max] of [['radius',0,200],['edgeWidth',1,100],['shadowBlur',0,120],['shadowX',-100,100],['shadowY',-100,100]])next[k]=clamp(Math.round(l[k]*f),min,max);
   }
   return next;
 });
 return {...state,...dims,layers};
}
function align(l,state,side){
 const a=l.angle*Math.PI/180,hw=(Math.abs(Math.cos(a))*l.w+Math.abs(Math.sin(a))*l.h)/2,hh=(Math.abs(Math.sin(a))*l.w+Math.abs(Math.cos(a))*l.h)/2;
 if(side==='left')l.x=hw;
 if(side==='right')l.x=state.w-hw;
 if(side==='top')l.y=hh;
 if(side==='bottom')l.y=state.h-hh;
 if(side==='hcenter')l.x=state.w/2;
 if(side==='vcenter')l.y=state.h/2;
}
function moveToEdge(state,id,front){
 const i=state.layers.findIndex(l=>l.id===id);if(i<0)return;
 const [l]=state.layers.splice(i,1);if(front)state.layers.push(l);else state.layers.unshift(l);
}
const fontFamilies={sans:'Arial, sans-serif',condensed:'Impact, Arial Narrow, sans-serif',serif:'Georgia, serif',mono:'monospace'};
function textFont(l){return (l.bold?'bold ':'normal ')+'48px '+(fontFamilies[l.font]||fontFamilies.sans)}
function paintElement(x,l,w,h){
 if(l.kind==='rect'||l.kind==='ellipse'){x.fillStyle=l.fillColor;if(l.kind==='ellipse'){x.beginPath();x.ellipse(w/2,h/2,w/2,h/2,0,0,Math.PI*2);x.fill()}else x.fillRect(0,0,w,h);return;}
 if(l.kind==='text'){x.save();x.scale(w/l.img.width,h/l.img.height);x.font=textFont(l);x.fillStyle=l.fillColor;x.textAlign='center';x.textBaseline='middle';l.text.split('\n').forEach((line,i)=>x.fillText(line,l.img.width/2,38+i*60));x.restore();}
}
function remakeElement(l,make){
 const old=l.img,oldW=old?.width||1,oldH=old?.height||1;let w=512,h=512;
 if(l.kind==='text'){
   const x=make(1,1).getContext('2d');x.font=textFont(l);
   const lines=l.text.split('\n');w=Math.max(24,Math.ceil(Math.max(...lines.map(line=>x.measureText(line).width))+28));h=lines.length*60+16;
 }
 l.img=make(w,h,true);paintElement(l.img.getContext('2d'),l,w,h);
 if(old&&l.kind==='text'){const f=Math.min(l.w/oldW,l.h/oldH);l.w=Math.max(1,w*f);l.h=Math.max(1,h*f);const cap=Math.min(1,8192/l.w,8192/l.h,Math.sqrt(24000000/(l.w*l.h)));l.w*=cap;l.h*=cap;}
 return l;
}
function element(id,kind,state,make){
 if(!['rect','ellipse','text'].includes(kind))throw Error('Tipo de camada inválido.');
 const props={kind,fillColor:kind==='text'?'#ffffff':'#009fd8',text:'Seu texto',font:'sans',bold:true};
 remakeElement(props,make);
 const l={...layer(id,props.img,kind==='text'?'Texto':kind==='rect'?'Retângulo':'Círculo',state.w,state.h),...props};
 if(kind==='rect')l.h=Math.max(1,l.h*.6);
 return l;
}
function layer(id,img,name,w,h,base=false){const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height,scale=Math.min(w/iw,h/ih)*(base?1:.38);return {id,img,name:String(name||'Imagem').slice(0,100),x:w/2,y:h/2,w:Math.max(1,iw*scale),h:Math.max(1,ih*scale),angle:0,opacity:100,visible:true,locked:false,flipX:false,flipY:false,bright:100,contrast:100,sat:100,gray:false,radius:0,...fxDefaults}}
function clone(state){return {...state,layers:state.layers.map(l=>({...l}))}}
function duplicate(state,id,newId){const i=state.layers.findIndex(l=>l.id===id);if(i<0||state.layers.length>=12)return null;const l={...state.layers[i],id:newId,name:(state.layers[i].name+' (cópia)').slice(0,100),x:state.layers[i].x+16,y:state.layers[i].y+16,locked:false};state.layers.splice(i+1,0,l);state.selected=l.id;return l}
function reorder(state,id,step){const i=state.layers.findIndex(l=>l.id===id),j=clamp(i+step,0,state.layers.length-1);if(i<0||i===j)return false;[state.layers[i],state.layers[j]]=[state.layers[j],state.layers[i]];return true}
function hit(l,x,y){const a=-l.angle*Math.PI/180,dx=x-l.x,dy=y-l.y,u=dx*Math.cos(a)-dy*Math.sin(a),v=dx*Math.sin(a)+dy*Math.cos(a);return Math.abs(u)<=l.w/2&&Math.abs(v)<=l.h/2}
function pick(state,x,y){return [...state.layers].reverse().find(l=>l.visible&&hit(l,x,y))||null}
// Pixel-aware hit testing uses a small cached raster before outline/shadow.
function layerLocal(l,x,y){
 const a=-l.angle*Math.PI/180,dx=x-l.x,dy=y-l.y;
 return {x:dx*Math.cos(a)-dy*Math.sin(a),y:dx*Math.sin(a)+dy*Math.cos(a)};
}
function layerPoint(l,x,y){
 const a=l.angle*Math.PI/180;
 return {x:l.x+x*Math.cos(a)-y*Math.sin(a),y:l.y+x*Math.sin(a)+y*Math.cos(a)};
}
const hitCache=new WeakMap();
function pixelHit(l,x,y,make){
 if(!hit(l,x,y))return false;
 if(!make||!l.img)return true;
 try{
   const scale=Math.min(1,512/Math.max(l.w,l.h)),w=Math.max(1,Math.round(l.w*scale)),h=Math.max(1,Math.round(l.h*scale));
   const key=[w,h,scale,l.radius,l.kind,l.text,l.fillColor,l.font,l.bold].join('|');
   let entries=hitCache.get(l.img);
   if(!entries){entries=new Map();hitCache.set(l.img,entries)}
   let entry=entries.get(l.id);
   if(!entry||entry.key!==key||entry.mask!==l.mask){
     const c=make(w,h,true),ctx=c.getContext('2d',{willReadFrequently:true});
     if(l.radius>0){ctx.save();roundedPath(ctx,w,h,l.radius*scale);ctx.clip()}
     if(l.kind)paintElement(ctx,l,w,h);else ctx.drawImage(l.img,0,0,w,h);
     if(l.radius>0)ctx.restore();
     applyMask(c,l.mask,make);
     entry={key,mask:l.mask,pixels:ctx.getImageData(0,0,w,h).data};
     entries.set(l.id,entry);while(entries.size>12)entries.delete(entries.keys().next().value);
   }
   const p=layerLocal(l,x,y),u=(l.flipX?-p.x:p.x)/l.w+.5,v=(l.flipY?-p.y:p.y)/l.h+.5;
   const ix=clamp(Math.floor(u*w),0,w-1),iy=clamp(Math.floor(v*h),0,h-1);
   return entry.pixels[(iy*w+ix)*4+3]>8;
 }catch{return true} // A canvas that cannot be read still supports rectangular selection.
}
function hitLayers(state,x,y,make){
 return [...state.layers].reverse().filter(l=>l.visible&&l.opacity>0&&pixelHit(l,x,y,make));
}
function selectHit(hits,selected,cycle=false){
 const i=hits.findIndex(l=>l.id===selected);
 if(i<0)return hits[0]||null;
 return hits[(i+(cycle?1:0))%hits.length]||null;
}
function dragAngle(angle,start,end,snap=false){
 let next=angle+(end-start)*180/Math.PI;
 if(snap)next=Math.round(next/15)*15;
 return ((next%360+540)%360)-180;
}
function limitLayer(l){const f=Math.min(1,8192/l.w,8192/l.h,Math.sqrt(23990000/(l.w*l.h)));l.w=Math.max(1,l.w*f);l.h=Math.max(1,l.h*f);}
function resize(l,w,h,lock,axis){const oldW=l.w,oldH=l.h;if(axis==='w'){l.w=clamp(num(w,oldW),1,8192);if(lock){l.h=oldH*l.w/oldW;}else l.w=Math.min(l.w,23990000/l.h);}else{l.h=clamp(num(h,oldH),1,8192);if(lock){l.w=oldW*l.h/oldH;}else l.h=Math.min(l.h,23990000/l.w);}limitLayer(l);}
function center(l,state){l.x=state.w/2;l.y=state.h/2}
function fit(l,state,fill=false){const iw=l.img.naturalWidth||l.img.width,ih=l.img.naturalHeight||l.img.height,f=(fill?Math.max:Math.min)(state.w/iw,state.h/ih);l.w=iw*f;l.h=ih*f;limitLayer(l);center(l,state)}
function roundedPath(x,w,h,r){r=Math.min(r,w/2,h/2);x.beginPath();x.moveTo(r,0);x.lineTo(w-r,0);x.quadraticCurveTo(w,0,w,r);x.lineTo(w,h-r);x.quadraticCurveTo(w,h,w-r,h);x.lineTo(r,h);x.quadraticCurveTo(0,h,0,h-r);x.lineTo(0,r);x.quadraticCurveTo(0,0,r,0);x.closePath()}
function colorAdjust(c,l){if(l.bright===100&&l.contrast===100&&l.sat===100&&!l.gray)return;const x=c.getContext('2d'),d=x.getImageData(0,0,c.width,c.height),a=d.data;for(let i=0;i<a.length;i+=4){if(!a[i+3])continue;const gray=.2126*a[i]+.7152*a[i+1]+.0722*a[i+2],sat=l.gray?0:l.sat/100;for(let j=0;j<3;j++)a[i+j]=((gray+(a[i+j]-gray)*sat)*l.bright/100-128)*l.contrast/100+128;}x.putImageData(d,0,0)}
function moveLayer(s,id,target,above){
 const from=s.layers.findIndex(l=>l.id===id);
 if(from<0||id===target||!s.layers.some(l=>l.id===target))return;
 const [item]=s.layers.splice(from,1);
 s.layers.splice(s.layers.findIndex(l=>l.id===target)+Number(above),0,item);
 s.selected=id;
}
// Coordinates are fractions of the layer, independent of output resolution.
function applyMask(c,m,make){
 if(!m)return;
 const w=c.width,h=c.height,mask=make(w,h,true),x=mask.getContext('2d');
 const a=m.x*w,b=m.y*h,r=m.width*w/2,t=m.height*h/2;
 x.save();x.translate(a,b);x.rotate(m.angle*Math.PI/180);
 x.fillStyle='#fff';
 const span=4*(w+h),soft=m.soft/100;
 if(m.mode==='ellipse'){
   x.scale(r,t);
   const g=x.createRadialGradient(0,0,0,0,0,1);
   g.addColorStop(1-soft,'white');g.addColorStop(1,'transparent');
   x.fillStyle=g;x.beginPath();x.arc(0,0,1,0,Math.PI*2);x.fill();
 }else if(m.mode==='rect'||m.mode==='band'){
   const u=m.mode==='band'?span:r;
   x.fillRect(-u,-t,2*u,2*t);
   x.globalCompositeOperation='destination-in';
   for(const vertical of m.mode==='band'?[true]:[true,false]){
     if(!soft)break;
     const g=vertical?x.createLinearGradient(0,-t,0,t):x.createLinearGradient(-r,0,r,0);
     for(const [p,color] of [[0,'transparent'],[soft/2,'white'],[1-soft/2,'white'],[1,'transparent']])g.addColorStop(p,color);
     x.fillStyle=g;x.fillRect(-u,-t,2*u,2*t);
   }
 }else if(m.mode==='fade'){
   const d=Math.max(1,h*soft);
   const g=x.createLinearGradient(0,-d/2,0,d/2);
   g.addColorStop(0,'white');g.addColorStop(1,'transparent');
   x.fillStyle=g;x.fillRect(-span,-span,2*span,2*span);
 }else x.fillRect(-span,-span,2*span,2*span);
 x.restore();
 if(m.invert){x.globalCompositeOperation='xor';x.fillStyle='white';x.fillRect(0,0,w,h)}
 for(const stroke of m.strokes){
   x.globalCompositeOperation=stroke.restore?'source-over':'destination-out';
   const radius=Math.max(.5,stroke.size*Math.min(w,h)/200);
   let prev;
   for(const point of stroke.points){
     const [px,py]=point,dx=prev?(px-prev[0])*w:0,dy=prev?(py-prev[1])*h:0;
     const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/Math.max(1,radius*.3)));
     for(let i=0;i<steps;i++){
       const u=px*w-dx*i/steps,v=py*h-dy*i/steps;
       const g=x.createRadialGradient(u,v,0,u,v,radius);
       g.addColorStop(stroke.hard/100,'white');g.addColorStop(1,'transparent');
       x.fillStyle=g;x.fillRect(u-radius,v-radius,2*radius,2*radius);
     }
     prev=point;
   }
 }
 const ctx=c.getContext('2d');ctx.save();ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask,0,0);ctx.restore();
}
const cache=new WeakMap();
function raster(l,make,edges,scale,preview){const w=Math.max(1,Math.round(l.w*scale)),h=Math.max(1,Math.round(l.h*scale));if(w>8192||h>8192||w*h>24000000)throw Error('Uma camada excede o tamanho máximo. Reduza suas dimensões.');const key=JSON.stringify([w,h,scale,l.radius,l.bright,l.contrast,l.sat,l.gray,...Object.keys(fxDefaults).map(k=>l[k])]);let entries=preview?cache.get(l.img):null,hit=entries?.get(l.id);if(hit?.key===key&&hit.mask===l.mask)return hit.canvas;const c=make(w,h,true),x=c.getContext('2d');x.imageSmoothingQuality='high';if(l.radius>0){x.save();roundedPath(x,w,h,l.radius*scale);x.clip()}if(l.kind)paintElement(x,l,w,h);else x.drawImage(l.img,0,0,w,h);if(l.radius>0)x.restore();colorAdjust(c,l);applyMask(c,l.mask,make);const out=edges.render(c,{...l,pad:true},make,scale);if(preview){if(!entries){entries=new Map();cache.set(l.img,entries);}entries.set(l.id,{key,canvas:out,mask:l.mask});while(entries.size>12)entries.delete(entries.keys().next().value);}return out}
function render(state,make,edges,preview=false,overlay=false){const scale=preview?Math.min(1,1000/Math.max(state.w,state.h)):1,w=Math.max(1,Math.round(state.w*scale)),h=Math.max(1,Math.round(state.h*scale)),c=make(w,h,true),x=c.getContext('2d');x.imageSmoothingQuality='high';if(state.background){x.fillStyle=state.color;x.fillRect(0,0,w,h)}
 for(const l of state.layers){if(!l.visible||l.opacity<=0)continue;const src=raster(l,make,edges,scale,preview);x.save();x.translate(l.x*scale,l.y*scale);x.rotate(l.angle*Math.PI/180);x.scale(l.flipX?-1:1,l.flipY?-1:1);x.globalAlpha=l.opacity/100;x.drawImage(src,-src.width/2,-src.height/2);x.restore();}
 if(overlay){const l=state.layers.find(l=>l.id===state.selected&&l.visible);if(l){x.save();x.translate(l.x*scale,l.y*scale);x.rotate(l.angle*Math.PI/180);x.strokeStyle=l.locked?'#aeb4c2':'#00c7ff';x.lineWidth=2;x.setLineDash([6,4]);x.strokeRect(-l.w*scale/2,-l.h*scale/2,l.w*scale,l.h*scale);if(!l.locked){x.setLineDash([]);x.fillStyle='#00c7ff';for(const u of [-1,1])for(const v of [-1,1])x.fillRect(u*l.w*scale/2-4,v*l.h*scale/2-4,8,8);}x.restore();}}
 return c}
return {hitLayers,selectHit,pixelHit,layerLocal,layerPoint,dragAngle,applyMask,moveLayer,fxDefaults,dimensions,documentState,resizeDocument,align,moveToEdge,element,remakeElement,layer,clone,duplicate,reorder,hit,pick,resize,center,fit,render};
});
