// Desenha o planejamento em canvas: planilha, um time ou movimentações.
import {STATUS,METRICS,CHANCE,outs,layout,part,roleOf,LOOK,gridLook,grid,moves,statRow,format,ink} from './planejador-core.mjs?v=20270102-v12';
const FONT='"Segoe UI",system-ui,-apple-system,Roboto,"Helvetica Neue",Arial,sans-serif';
const THEMES={dark:{bg:'#090d17',panel:'#121a2a',cell:'#0f1624',line:'#26324a',text:'#ffffff',muted:'#9fb0c8',gap:'#1a2438',mix:.3},light:{bg:'#eef1f6',panel:'#ffffff',cell:'#ffffff',line:'#cdd5e2',text:'#111827',muted:'#55627a',gap:'#dbe1eb',mix:.3}};
export const SIZES={auto:{label:'Automático'},feed:{label:'Feed 4:5',w:1080,h:1350},square:{label:'Quadrado',w:1080,h:1080},story:{label:'Story 9:16',w:1080,h:1920},wide:{label:'Paisagem 16:9',w:1920,h:1080}};
const cache=new Map;
export const plainSrc=src=>String(src||'').split('#')[0];
export const focus=src=>{const m=String(src||'').match(/#([\d.]+)_([\d.]+)$/);return m?[+m[1],+m[2]]:null;};
function load(src){
 const url=plainSrc(src);if(!url)return Promise.resolve(null);
 if(!cache.has(url))cache.set(url,new Promise(done=>{const img=new Image;let timer=setTimeout(()=>done(null),9000);img.crossOrigin='anonymous';img.onload=()=>{clearTimeout(timer);done(img);};img.onerror=()=>{clearTimeout(timer);cache.delete(url);done(null);};img.src=url;}));
 return cache.get(url);
}
const mixOn=(color,base,a)=>'#'+[1,3,5].map(i=>Math.round(parseInt(color.slice(i,i+2),16)*a+parseInt(base.slice(i,i+2),16)*(1-a)).toString(16).padStart(2,'0')).join('');
function pen(c){
 const o={c,
  rect(x,y,w,h,fill,r=0){c.beginPath();r?c.roundRect(x,y,w,h,r):c.rect(x,y,w,h);c.fillStyle=fill;c.fill();},
  line(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);},
  text(t,x,y,{size=16,weight=600,color='#fff',align='left',max=0,min=.62}={}){
   t=String(t);c.textBaseline='middle';c.textAlign=align;c.fillStyle=color;let s=size;const set=()=>{c.font=`${weight} ${s}px ${FONT}`;};set();
   if(max){const w=c.measureText(t).width;if(w>max){s=Math.max(size*min,size*max/w);set();while(t.length>2&&c.measureText(t).width>max)t=t.replace(/…$/,'').slice(0,-1)+'…';}}
   c.fillText(t,x,y);return c.measureText(t).width;},
  wide(t,size,weight){c.font=`${weight} ${size}px ${FONT}`;return c.measureText(t).width;},
  contain(img,x,y,w,h){if(!img)return;const k=Math.min(w/img.naturalWidth,h/img.naturalHeight),a=img.naturalWidth*k,b=img.naturalHeight*k;c.drawImage(img,x+(w-a)/2,y+(h-b)/2,a,b);},
  cover(img,x,y,w,h,r,f){if(!img)return;c.save();c.beginPath();c.roundRect(x,y,w,h,r);c.clip();const k=Math.max(w/img.naturalWidth,h/img.naturalHeight),a=img.naturalWidth*k,b=img.naturalHeight*k,[fx,fy]=f||[.5,.06];c.drawImage(img,x-(a-w)*fx,y-(b-h)*fy,a,b);c.restore();},
  logo(img,name,x,y,w,h,color){img?o.contain(img,x,y,w,h):o.text(name,x+w/2,y+h/2,{size:Math.min(22,h*.4),weight:800,color,align:'center',max:w});}};
 return o;
}
const canvas=(w,h,k=1)=>{const el=document.createElement('canvas');el.width=Math.round(w*k);el.height=Math.round(h*k);const c=el.getContext('2d');c.scale(k,k);c.imageSmoothingQuality='high';return [el,c];};
const period=(comps,f)=>{const list=f.comps.length?comps.filter(c=>f.comps.includes(c.id)&&(!f.years.length||f.years.includes(c.year))).map(c=>c.name).join(' + '):f.years.length?[...f.years].sort().join(', '):'todas as temporadas';return list+(f.phase==='final'?' · só finais':'');};
function title(p,T,o,W,pad){
 p.text(o.title,pad,46,{size:38,weight:800,color:T.text,max:W-pad*2});
 const sub=[o.subtitle,o.data&&o.metrics.length?METRICS[o.metrics[0]].label+' · '+period(o.comps,o.filter):''].filter(Boolean).join('  ·  ');if(sub)p.text(sub,pad,82,{size:17,weight:600,color:T.muted,max:W-pad*2});
}
function foot(p,T,o,W,H,pad){const y=H-26;if(o.by)p.text('Feito por '+o.by,pad,y,{size:17,weight:700,color:T.text,max:W*.55});p.text('centralfreefire.com.br',W-pad,y,{size:16,weight:600,color:T.muted,align:'right'});}
function legend(p,T,used,x,y,W){
 let cx=x,row=0;for(const k of Object.keys(STATUS))if(used.has(k)){const s=STATUS[k],w=p.wide(s.label,15,600)+44;if(cx+w>x+W&&cx>x){cx=x;row++;}p.rect(cx,y+row*26-7,14,14,s.color,4);p.text(s.label,cx+21,y+row*26,{size:15,weight:600,color:T.muted});cx+=w;}
 return row+1;
}

/* ---------- planilha com vários times ---------- */
async function drawSheet(o){
 const T=THEMES[o.theme],teams=o.teams,look=o.look||LOOK,face=look.mode!=='name',only=look.mode==='photo',pic=p=>p.photo||o.people.get(p.p)?.p||'';
 const pad=30,LW=116,HH=look.tight?84:104,sep=12,gap=26,top=112,CW={name:[138,112],both:[176,146],photo:[112,88]}[look.mode][+look.tight],size=SIZES[o.size],m=o.data&&METRICS[o.metrics[0]];
 const RH=only?(look.tight?60:74)+(m?18:0):face?(look.tight?46:54):m?(look.tight?42:50):look.tight?30:38;
 const used=new Set(teams.flatMap(t=>t.people.filter(p=>(o.out||p.st!=='saiu')&&(o.rumor||STATUS[p.st].kind!=='maybe')).map(p=>p.st))),blocksOf=c=>Array.from({length:Math.ceil(teams.length/c)},(_,i)=>teams.slice(i*c,i*c+c));
 const shown=p=>o.staff||!roleOf(o.plan,p)?.staff,wanted=face?teams.flatMap(t=>t.people.filter(shown)):[],logos=await Promise.all(teams.map(t=>load(t.logo))),shots=new Map(await Promise.all(wanted.map(async p=>[p,await load(pic(p))])));
 // Quadrado com várias pessoas: quebra em linhas como um texto.
 const ruler=pen(document.createElement('canvas').getContext('2d')),TH=only?38:28;
 const tag=p=>{const im=face&&shots.get(p),name=!only||!im;return {p,im,name,w:Math.min(CW-12,(im?(only?34:26):0)+(name?ruler.wide(p.name,14,700)+(im?6:12):0))};};
 const wrap=list=>{const lines=[];let w=0;for(const p of list){const t=tag(p);if(!lines.length||w+t.w+6>CW-12){lines.push([]);w=0;}lines.at(-1).push(t);w+=t.w+6;}return lines;};
 const shape=c=>{let tall=0,fixed=0;const blocks=blocksOf(c).map(list=>{const rows=grid(o.plan,list,{staff:o.staff,out:o.out,rumor:o.rumor,...gridLook(look)});
   for(const r of rows){if(r.many)for(const x of r.cells)x.lines=wrap(x.list);r.h=r.many?Math.max(38,10+TH*Math.max(...r.cells.map(x=>x.lines.length))):RH;tall+=r.h;}
   fixed+=HH+Math.max(0,new Set(rows.map(r=>r.part)).size-1)*sep;return {list,rows};});fixed+=(blocks.length-1)*gap;return {c,blocks,tall,fixed};};
 const legendRows=w=>o.legend?Math.ceil([...used].length*135/(w-pad*2)):0,below=w=>(legendRows(w)?legendRows(w)*26+22:0)+58;
 let s,w,h,k,cw=CW,g=1;
 if(!size.w){const c=teams.length<=7?teams.length:Math.ceil(teams.length/Math.ceil(teams.length/(look.tight&&only?14:10)));s=shape(c);w=Math.max(pad*2+LW+c*CW,720);cw=(w-pad*2-LW)/c;h=top+s.fixed+s.tall+below(w);k=Math.min(2,7000/Math.max(w,h));}
 else{
  let best=-1;for(let c=1;c<=Math.min(teams.length,14);c++){const t=shape(c),tw=Math.max(pad*2+LW+c*CW,620),th=top+t.fixed+t.tall+below(tw),scale=Math.min(size.w/tw,size.h/th);if(scale>best){best=scale;s=t;w=tw;h=th;}}
  k=best;const fullW=size.w/k,fullH=size.h/k;cw=(fullW-pad*2-LW)/s.c;g=Math.min(1.9,1+Math.max(0,fullH-h)/Math.max(1,s.tall));w=fullW;h=fullH;
 }
 const [el,c]=canvas(size.w||w*k,size.h||h*k,1);c.scale(k,k);const p=pen(c);p.rect(0,0,w,h,T.bg);title(p,T,o,w,pad);
 const body=s.fixed+s.tall*g,lh=legendRows(w)*26;let y=size.w?Math.max(top,top+(h-top-body-lh-70)/2):top;
 const person=(q,r,x,cy,rh)=>{
  const st=STATUS[q.st],v=m?m.value(statRow(o.people.get(q.p),o.comps,o.filter)):null,role=(r.part==='rumor'||r.part==='bench'&&q.role!==r.role.id)&&!q.rq?roleOf(o.plan,q)?.name:'',sub=[role,v!==null?format(o.metrics[0],v):''].filter(Boolean).join(' · '),im=face&&shots.get(q),name=q.name+(q.cap?' (C)':'');
  p.rect(x,cy,4,rh,st.color);
  if(only&&im){const d=Math.min(rh-10-(sub?18:0),cw-16);p.cover(im,x+(cw-d)/2+2,cy+5,d,d,8,focus(pic(q)));if(sub)p.text(sub,x+cw/2+2,cy+rh-13,{size:14,weight:700,color:T.text,align:'center',max:cw-12});return;}
  const d=face&&!only?Math.min(rh-10,46):0,left=x+(d?d+16:0),mid=d?left:x+cw/2+2,max=d?cw-d-24:cw-18,align=d?'left':'center';
  if(im)p.cover(im,x+10,cy+(rh-d)/2,d,d,8,focus(pic(q)));else if(d){p.rect(x+10,cy+(rh-d)/2,d,d,T.gap,8);p.text(q.name.slice(0,2).toUpperCase(),x+10+d/2,cy+rh/2+1,{size:15,weight:800,color:T.muted,align:'center'});}
  p.text(name,mid,cy+rh/2-(sub?9:0),{size:17,weight:700,color:T.text,align,max});if(sub)p.text(sub,mid,cy+rh/2+12,{size:14,weight:600,color:T.muted,align,max});
 };
 const group=(lines,x,cy,rh)=>{let ty=cy+(rh-lines.length*TH)/2;for(const line of lines){let tx=x+(cw-line.reduce((n,t)=>n+t.w+6,-6))/2;
   for(const t of line){const st=STATUS[t.p.st],H=TH-4;p.rect(tx,ty+2,t.w,H,mixOn(st.color,T.cell,.34),6);let at=tx+6;if(t.im){const d=only?H:H-2;p.cover(t.im,tx+(only?(t.w-d)/2:1),ty+2+(H-d)/2,d,d,6,focus(pic(t.p)));at=tx+28;}
    if(only&&t.im)p.rect(tx,ty+H-1,t.w,3,st.color);if(t.name)p.text(t.p.name,at,ty+2+H/2,{size:14,weight:700,color:T.text,max:tx+t.w-at-3});tx+=t.w+6;}ty+=TH;}};
 let at=0;
 for(const b of s.blocks){
  c.save();c.beginPath();const bh=HH+b.rows.reduce((n,r)=>n+r.h*g,0)+Math.max(0,new Set(b.rows.map(r=>r.part)).size-1)*sep,bw=LW+b.list.length*cw;c.roundRect(pad,y,bw,bh,10);c.clip();
  p.rect(pad,y,bw,bh,T.gap);p.rect(pad,y,LW,HH,T.panel);const own=await load('/central free fire.webp');p.contain(own,pad+14,y+14,LW-28,HH-28);
  b.list.forEach((t,i)=>{const x=pad+LW+i*cw;p.rect(x,y,cw+.5,HH,t.color);p.logo(logos[at+i],t.name,x+cw*.1,y+10,cw*.8,HH-20,ink(t.color));});at+=b.list.length;
  let cy=y+HH,last=null;
  for(const r of b.rows){
   const rh=r.h*g;if(last!==null&&last!==r.part)cy+=sep;last=r.part;
   p.rect(pad,cy,LW,rh,T.panel);p.text((r.many&&r.part==='out'?'Saídas':r.role.name).toUpperCase(),pad+LW/2,cy+rh/2,{size:15,weight:800,color:T.text,align:'center',max:LW-12});
   r.cells.forEach((cell,i)=>{
    const x=pad+LW+i*cw;p.rect(x,cy,cw+.5,rh,cell.p?mixOn(STATUS[cell.p.st].color,T.cell,T.mix):T.cell);
    if(r.many)group(cell.lines,x,cy,rh);else if(cell.p)person(cell.p,r,x,cy,rh);
    if(cell.empty&&!cell.list?.length)p.text('?',x+cw/2,cy+rh/2,{size:17,weight:700,color:T.muted,align:'center'});
   });
   p.line(pad,cy,bw,1,T.line);cy+=rh;
  }
  for(let i=0;i<=b.list.length;i++)p.line(pad+LW+i*cw,y+HH,1,bh-HH,T.line);
  c.restore();y+=bh+gap;
 }
 if(o.legend)legend(p,T,used,pad,y,w-pad*2);
 foot(p,T,o,w,h,pad);return el;
}

/* ---------- um time ---------- */
async function drawTeam(o){
 const T=THEMES[o.theme],team=o.teams[0],size=SIZES[o.size],shown=layout(o.plan,team,o.rumor),W=size.w||1200,pad=40,gap=16,HB=150;
 const line=shown.roles.filter(r=>part(r)==='line').flatMap(r=>Array.from({length:shown.seats[r.id]},(_,i)=>({r,p:shown.lists[r.id][i]})));
 const group=k=>shown.roles.filter(r=>part(r)===k).flatMap(r=>shown.lists[r.id].map(p=>({r,p}))),bench=group('bench'),staff=o.staff?group('staff'):[];
 const rumors=shown.rumors.filter(p=>o.staff||!roleOf(o.plan,p)?.staff),gone=o.out?outs(team):[];
 const pic=p=>p?.photo||o.people.get(p?.p)?.p||'',metrics=o.data?o.metrics.slice(0,4):[],info=58+metrics.length*25+(o.data?8:0);
 const chipCols=W>1500?4:W>1000?3:2,chipH=62,chips=(n,head)=>n?head+Math.ceil(n/chipCols)*(chipH+10):0,low=[bench,staff,rumors,gone].reduce((n,l)=>n+chips(l.length,46),0),legendH=o.legend?44:0;
 const used=new Set([...[...line,...bench,...staff].map(x=>x.p),...rumors,...gone].filter(Boolean).map(p=>p.st));
 let best=null;const H0=size.h;
 for(let cols=2;cols<=Math.min(6,Math.max(2,line.length));cols++){const cw=(W-pad*2-gap*(cols-1))/cols,rows=Math.ceil(line.length/cols);if(!H0){if(cols===Math.min(5,Math.max(3,line.length)))best={cols,cw,rows,ph:cw*.95};continue;}
  const ph=Math.min(cw*1.45,(H0-HB-30-low-legendH-64-rows*(info+gap))/rows);const score=Math.min(ph,cw)-(rows*cols-line.length)*6;if(!best||score>best.score)best={cols,cw,rows,ph,score};}
 best||={cols:3,cw:(W-pad*2-gap*2)/3,rows:Math.ceil(line.length/3),ph:300};best.ph=Math.max(70,best.ph);
 const content=HB+30+best.rows*(best.ph+info+gap)+low+legendH+64,H=H0||content,k=H0?Math.min(1,H0/content):1,extra=H0?Math.max(0,H0-content*k):0,[el,c]=canvas(W,H,size.w?1:1.5),p=pen(c);
 p.rect(0,0,W,H,T.bg);if(k<1){c.translate(W*(1-k)/2,0);c.scale(k,k);}
 const fullH=H0?H0/k:H,[logo,...photos]=await Promise.all([load(team.logo),...line.map(x=>load(pic(x.p)))]),pics=l=>Promise.all(l.map(x=>load(pic(x)))),fg=ink(team.color);
 p.rect(0,0,W,HB,team.color);p.logo(logo,'',pad,18,150,HB-36,fg);p.text(team.name,pad+(logo?172:0),58,{size:46,weight:800,color:fg,max:W-pad*2-180});
 p.text(o.title+(o.data&&metrics.length?'  ·  '+period(o.comps,o.filter):''),pad+(logo?172:0),104,{size:20,weight:600,color:fg,max:W-pad*2-180});
 let y=HB+30+extra/3;
 line.forEach(({r,p:m},i)=>{
  const x=pad+(i%best.cols)*(best.cw+gap),cy=y+Math.floor(i/best.cols)*(best.ph+info+gap),st=m&&STATUS[m.st],w=best.cw,bar=32;
  p.rect(x,cy,w,best.ph+info,T.panel,14);
  if(m){p.rect(x,cy,w,best.ph,mixOn(st.color,T.cell,.2),14);if(photos[i])p.cover(photos[i],x,cy,w,best.ph,14,focus(pic(m)));else p.text(m.name.slice(0,2).toUpperCase(),x+w/2,cy+(best.ph-bar)/2,{size:Math.min(64,best.ph*.35),weight:800,color:T.muted,align:'center'});
   p.rect(x,cy+best.ph-bar,w,bar,st.color);p.text((m.st==='fica'?'':st.label+(m.chance?' · '+CHANCE[m.chance].toLowerCase():'')+(m.from&&st.move&&m.st!=='sai'?' · ex-'+m.from:'')+(m.st==='sai'&&m.to?' · '+m.to:''))||st.label,x+w/2,cy+best.ph-bar/2,{size:16,weight:700,color:'#101521',align:'center',max:w-16});
   const rw=p.wide(r.name.toUpperCase(),14,800)+20;p.rect(x+10,cy+10,rw,26,T.bg,7);p.text(r.name.toUpperCase(),x+20,cy+23,{size:14,weight:800,color:T.text});
   p.text(m.name+(m.cap?' (C)':''),x+14,cy+best.ph+30,{size:24,weight:800,color:T.text,max:w-28});
   const row=statRow(o.people.get(m.p),o.comps,o.filter);metrics.forEach((key,j)=>{const ty=cy+best.ph+62+j*25;p.text(METRICS[key].label,x+14,ty,{size:15,weight:600,color:T.muted,max:w*.62});p.text(format(key,METRICS[key].value(row)),x+w-14,ty,{size:17,weight:800,color:T.text,align:'right'});});
  }else{p.text('?',x+w/2,cy+best.ph/2,{size:70,weight:800,color:T.muted,align:'center'});p.text(r.name,x+14,cy+best.ph+30,{size:22,weight:700,color:T.muted,max:w-28});}
 });
 y+=best.rows*(best.ph+info+gap);
 const strip=(label,items,imgs,sub)=>{if(!items.length)return;p.text(label,pad,y+20,{size:20,weight:800,color:T.text});y+=46;const cw=(W-pad*2-gap*(chipCols-1))/chipCols;
  items.forEach((m,i)=>{const x=pad+(i%chipCols)*(cw+gap),cy=y+Math.floor(i/chipCols)*(chipH+10),st=STATUS[m.st];p.rect(x,cy,cw,chipH,T.panel,10);p.rect(x,cy,5,chipH,st.color,2);let tx=x+18;if(imgs[i]){p.cover(imgs[i],x+14,cy+8,46,46,23,focus(pic(m)));tx=x+72;}p.text(m.name,tx,cy+22,{size:19,weight:800,color:T.text,max:cw-(tx-x)-12});p.text(sub(m,i),tx,cy+44,{size:14,weight:600,color:T.muted,max:cw-(tx-x)-12});});y+=Math.ceil(items.length/chipCols)*(chipH+10);};
 const stat=m=>{const k=metrics[0],v=k?METRICS[k].value(statRow(o.people.get(m.p),o.comps,o.filter)):null;return v===null?'':format(k,v)+' '+METRICS[k].short;},says=m=>m.st==='fica'?'':STATUS[m.st].label,join=(...l)=>l.filter(Boolean).join(' · ');
 const jobs=[['Reserva',bench.map(x=>x.p),m=>join(m.rq?'':m.role==='RESERVA'?'':roleOf(o.plan,m)?.name,says(m),stat(m))],['Comissão',staff.map(x=>x.p),(m,i)=>join(staff[i].r.name,says(m))],['Rumores',rumors,m=>join(m.rq?'':roleOf(o.plan,m)?.name,says(m)+(m.chance?', '+CHANCE[m.chance].toLowerCase():''),m.from&&'ex-'+m.from,stat(m))],['Saídas',gone,m=>m.to?'Foi para '+m.to:'Sem destino informado']];
 for(const [label,items,sub] of jobs)strip(label,items,await pics(items),sub);
 if(o.legend)legend(p,T,used,pad,y+22,W-pad*2);
 foot(p,T,{...o},W,fullH,pad);return el;
}

/* ---------- movimentações ---------- */
async function drawMoves(o){
 const T=THEMES[o.theme],ids=new Set(o.teams.map(t=>t.id)),m=moves(o.plan),size=SIZES[o.size],pad=32,RH=72,CW=430,gap=16;
 const groups=[['Chegadas',m.in],['Saídas',m.out],['Rumores e negociações',m.talk]].map(([n,l])=>[n,l.filter(x=>ids.has(x.team.id))]).filter(g=>g[1].length);
 const find=n=>o.logoOf(n),pic=p=>p.photo||o.people.get(p.p)?.p||'',height=c=>groups.reduce((s,[,l])=>s+50+Math.ceil(l.length/c)*(RH+10)+14,112)+58;
 let c0=groups.some(g=>g[1].length>6)?3:2;if(size.w){let best=0;for(let c=1;c<=5;c++){const k=Math.min(size.w/(pad*2+c*CW+(c-1)*gap),size.h/height(c));if(k>best){best=k;c0=c;}}}
 let w=pad*2+c0*CW+(c0-1)*gap,h=height(c0),k=1.5;if(size.w){k=Math.min(size.w/w,size.h/h,1.7);w=size.w/k;h=size.h/k;}
 const [el,c]=canvas(size.w||w*k,size.h||h*k,1);c.scale(k,k);const p=pen(c);p.rect(0,0,w,h,T.bg);title(p,T,{...o,data:false},w,pad);
 const cw=(w-pad*2-(c0-1)*gap)/c0;let y=112+(size.w?Math.max(0,(h-height(c0))/3):0);
 if(!groups.length)p.text('Nenhuma movimentação marcada',w/2,h/2,{size:24,color:T.muted,align:'center',max:w-60});
 for(const [name,list] of groups){
  p.text(name,pad,y+18,{size:24,weight:800,color:T.text});p.text(String(list.length),pad+p.wide(name,24,800)+12,y+19,{size:20,weight:700,color:T.muted});y+=50;
  const imgs=await Promise.all(list.map(x=>Promise.all([load(pic(x.p)),load(find(STATUS[x.p.st].move==='out'||x.p.st==='sai'?x.team.name:x.p.from)),load(find(STATUS[x.p.st].move==='out'||x.p.st==='sai'?x.p.to:x.team.name))])));
  list.forEach(({p:q,team},i)=>{const x=pad+(i%c0)*(cw+gap),cy=y+Math.floor(i/c0)*(RH+10),st=STATUS[q.st],[ph,a,b]=imgs[i],leaving=st.move==='out'||q.st==='sai',from=leaving?team.name:q.from,to=leaving?q.to:team.name;
   p.rect(x,cy,cw,RH,T.panel,10);p.rect(x,cy,5,RH,st.color,2);if(ph)p.cover(ph,x+14,cy+9,54,54,27,focus(pic(q)));else{p.rect(x+14,cy+9,54,54,T.gap,27);p.text(q.name.slice(0,2).toUpperCase(),x+41,cy+37,{size:18,weight:800,color:T.muted,align:'center'});}
   p.text(q.name,x+80,cy+25,{size:20,weight:800,color:T.text,max:cw-240});p.text(st.label+(q.chance?' · '+CHANCE[q.chance].toLowerCase():''),x+80,cy+49,{size:14,weight:700,color:o.theme==='light'?mixOn(st.color,'#000000',.6):st.color,max:cw-240});
   const lx=x+cw-150;const club=(img,n,dx)=>img?p.contain(img,lx+dx,cy+13,46,46):p.text(n||'?',lx+dx+23,cy+36,{size:13,weight:700,color:T.muted,align:'center',max:50});club(a,from,0);p.text('→',lx+68,cy+35,{size:24,weight:700,color:T.muted,align:'center'});club(b,to,92);});
  y+=Math.ceil(list.length/c0)*(RH+10)+14;
 }
 foot(p,T,o,w,h,pad);return el;
}
export const render=o=>o.scope==='moves'?drawMoves(o):o.scope==='team'?drawTeam(o):drawSheet(o);
export const toBlob=(el,type='image/png',q=.93)=>new Promise((ok,no)=>{try{el.toBlob(b=>b?ok(b):no(Error('A imagem ficou grande demais.')),type,q);}catch{no(Error('Uma das fotos não pode ser usada na imagem.'));}});
