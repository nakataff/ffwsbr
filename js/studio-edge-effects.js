/* Local, alpha-aware image effects. No network or image uploads. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CFF_STUDIO_EDGES=api;})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const active=q=>(q.edge&&q.edgeWidth>0)||(q.shadow&&q.shadowOpacity>0);
function settings(q,scale=1){return {...q,edgeWidth:Math.max(0,q.edgeWidth*scale),shadowBlur:Math.max(0,q.shadowBlur*scale),shadowX:Math.round(q.shadowX*scale),shadowY:Math.round(q.shadowY*scale)}}
function padding(q){return q.pad&&active(q)?Math.ceil((q.edge?q.edgeWidth:0)+(q.shadow&&q.shadowOpacity>0?Math.max(Math.abs(q.shadowX),Math.abs(q.shadowY))+Math.ceil(q.shadowBlur*1.5)+3:0)+2):0}
function distanceLine(f,n,d,v,z){
 let k=0;v[0]=0;z[0]=-Infinity;z[1]=Infinity;
 for(let q=1;q<n;q++){let p=v[k],s=((f[q]+q*q)-(f[p]+p*p))/(2*(q-p));while(k>0&&s<=z[k]){p=v[--k];s=((f[q]+q*q)-(f[p]+p*p))/(2*(q-p));}v[++k]=q;z[k]=s;z[k+1]=Infinity;}
 k=0;for(let q=0;q<n;q++){while(z[k+1]<q)k++;const p=v[k];d[q]=(q-p)*(q-p)+f[p];}
}
// Exact Euclidean distance to the visible silhouette, with a one-pixel anti-aliased edge.
function dilate(alpha,w,h,radius){
 if(radius<=0)return alpha.slice();
 let max=0;for(const a of alpha)if(a>max)max=a;
 const result=new Uint8ClampedArray(alpha.length);if(!max)return result;
 const threshold=Math.max(1,Math.min(128,Math.round(max/2))),n=Math.max(w,h),f=new Float64Array(n),d=new Float64Array(n),v=new Int32Array(n),z=new Float64Array(n+1),dist=new Float32Array(alpha.length),inf=1e12;
 for(let x=0;x<w;x++){for(let y=0;y<h;y++)f[y]=alpha[y*w+x]>=threshold?0:inf;distanceLine(f,h,d,v,z);for(let y=0;y<h;y++)dist[y*w+x]=d[y];}
 for(let y=0;y<h;y++){const off=y*w;for(let x=0;x<w;x++)f[x]=dist[off+x];distanceLine(f,w,d,v,z);for(let x=0;x<w;x++){const i=off+x;result[i]=Math.max(alpha[i],max*clamp(radius+.5-Math.sqrt(d[x]),0,1));}}
 return result;
}
// Three separable box passes approximate a Gaussian, using bounded linear memory.
function blur(alpha,w,h,amount){
 const r=Math.round(amount/2);if(r<1)return alpha.slice();
 let a=alpha.slice(),b=new Uint8ClampedArray(a.length),div=2*r+1;
 for(let pass=0;pass<3;pass++){
  for(let y=0;y<h;y++){const off=y*w;let sum=0;for(let x=0;x<=Math.min(r,w-1);x++)sum+=a[off+x];for(let x=0;x<w;x++){b[off+x]=sum/div;if(x-r>=0)sum-=a[off+x-r];if(x+r+1<w)sum+=a[off+x+r+1];}}
  for(let x=0;x<w;x++){let sum=0;for(let y=0;y<=Math.min(r,h-1);y++)sum+=b[y*w+x];for(let y=0;y<h;y++){a[y*w+x]=sum/div;if(y-r>=0)sum-=b[(y-r)*w+x];if(y+r+1<h)sum+=b[(y+r+1)*w+x];}}
 }
 return a;
}
function paintMask(make,mask,w,h,color,color2,gradient,angle,opacity){
 const layer=make(w,h),x=layer.getContext('2d'),d=x.createImageData(w,h);
 for(let i=0;i<mask.length;i++)d.data[i*4+3]=mask[i]*opacity;
 x.putImageData(d,0,0);x.globalCompositeOperation='source-in';let fill=color;
 if(gradient){const a=angle*Math.PI/180,dx=Math.cos(a),dy=Math.sin(a),len=Math.abs(dx)*w/2+Math.abs(dy)*h/2;fill=x.createLinearGradient(w/2-dx*len,h/2-dy*len,w/2+dx*len,h/2+dy*len);fill.addColorStop(0,color);fill.addColorStop(1,color2);}
 x.fillStyle=fill;x.fillRect(0,0,w,h);x.globalCompositeOperation='source-over';return layer;
}
function render(source,q,make,scale=1){
 if(!active(q))return source;q=settings(q,scale);
 const p=padding(q),w=source.width+2*p,h=source.height+2*p;
 if(w>8192||h>8192||w*h>24000000)throw Error('Os efeitos excedem o tamanho máximo da imagem. Reduza a resolução ou desative a expansão da tela.');
 const result=make(w,h),x=result.getContext('2d',{willReadFrequently:true});x.drawImage(source,p,p);
 const data=x.getImageData(0,0,w,h).data,alpha=new Uint8ClampedArray(w*h);
 for(let i=0;i<alpha.length;i++)alpha[i]=data[i*4+3];
 x.clearRect(0,0,w,h);
 const expanded=q.edge&&q.edgeWidth>0?dilate(alpha,w,h,q.edgeWidth):alpha;
 if(q.shadow&&q.shadowOpacity>0){const mask=blur(expanded,w,h,q.shadowBlur),layer=paintMask(make,mask,w,h,q.shadowColor,q.shadowColor2,q.shadowGradient,q.shadowAngle,q.shadowOpacity/100);x.drawImage(layer,q.shadowX,q.shadowY);layer.width=1;layer.height=1;}
 if(expanded!==alpha){for(let i=0;i<alpha.length;i++)expanded[i]=Math.max(0,expanded[i]-alpha[i]);const layer=paintMask(make,expanded,w,h,q.edgeColor,q.edgeColor2,q.edgeGradient,q.edgeAngle,q.edgeOpacity/100);x.drawImage(layer,0,0);layer.width=1;layer.height=1;}
 x.drawImage(source,p,p);return result;
}
return {active,settings,padding,dilate,blur,render};
});
