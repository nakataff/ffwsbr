/* Hall cards: snapshots from the existing views; browser-only export. */
(()=>{
'use strict';
const registry=new Map(),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const formats={feed:[1080,1350],story:[1080,1920],square:[1080,1080],portrait:[1080,1440],poster:[1080,1620],wide:[1920,1080]};
const formatLabels={feed:'Feed 4:5',story:'Stories 9:16',square:'Quadrado 1:1',portrait:'Retrato 3:4',poster:'Pôster 2:3',wide:'Paisagem 16:9'};
const themes={classic:{label:'Clássico',bg:'#10161c',accent:'#207d98',paper:'#f2f0e7'},dark:{label:'Dark esportivo',bg:'#09111a',accent:'#1a4a68',paper:'#152332'},light:{label:'Editorial claro',bg:'#223d52',accent:'#66889b',paper:'#ffffff'},gold:{label:'Hall da Fama',bg:'#241e15',accent:'#8e7134',paper:'#f5efde'}};
const defaultSettings={format:'feed',theme:'classic',background:'gradient',footer:'normal',layout:'table',accent:'#207d98',bg:'#10161c',paper:'#f2f0e7',photos:true,highlight:true,showRank:true,showDetails:false,note:'',title:'',subtitle:'',customColor:false,scope:'page'};
const MODEL_KEY='cff:hall-card-models:v1';
function ensureStyle(){if(!document.querySelector('[data-hall-card-css]')){const link=document.createElement('link');link.rel='stylesheet';link.href='/css/hall-card-studio.css?v=20261213-hall-cards-v3';link.dataset.hallCardCss='1';document.head.append(link);}}
function register(id,selector,provider,label='Gerar card',inside=false){
 const anchor=document.querySelector(selector);if(!anchor)return;ensureStyle();
 registry.set(id,provider);
 let bar=document.querySelector('[data-hall-card-bar="'+id+'"]');
 if(!bar){
  bar=document.createElement('div');bar.className='hall-card-toolbar';bar.dataset.hallCardBar=id;
  const caption=document.createElement('span');caption.className='hall-card-toolbar-caption';caption.textContent='Criar arte';
  const button=document.createElement('button');button.type='button';button.className='hall-card-launch';button.dataset.hallCardOpen=id;
  button.onclick=()=>{const data=registry.get(id)?.();if(data)open(data,id,button);};
  bar.append(caption,button);
 }
 const button=bar.querySelector('button');button.textContent=label;
 if(inside){if(bar.parentNode!==anchor)anchor.append(bar);}
 else{const target=anchor.closest('.table-container,.hall-export-table-scroll')||anchor;if(bar.nextElementSibling!==target)target.before(bar);}
}
function unregister(id){registry.delete(id);document.querySelector('[data-hall-card-bar="'+id+'"]')?.remove();document.querySelector('[data-hall-card-open="'+id+'"]')?.remove();}
function fmt(value,col={}){if(value==null||value==='')return '—';if(typeof value==='number')return Number.isFinite(value)?(col.signed&&value>0?'+':'')+value.toLocaleString('pt-BR',{minimumFractionDigits:col.decimals||0,maximumFractionDigits:col.decimals||0}):'—';return String(value);}
function selectedData(data,config){
 const cols=data.columns.filter(c=>config.columns.includes(c.key)).map(c=>({...c,label:config.labels[c.key]||c.label}));
 if(data.kind==='compare')return {...data,columns:cols,subjects:data.subjects.map((s,i)=>({...s,name:config.names[i]||s.name,values:{...s.values,...config.overrides[i]}}))};
 const rows=data.rows.filter((r,i)=>config.rows.has(i)).slice(0,20);
 return {...data,columns:cols,rows};
}
function geometry(w,h,compare,n,details=0){
 const margin=Math.round(w*.045),top=h<1200?54:65,footer=h-(h>w*1.6?105:44),header=compare?Math.min(Math.round(h*.33),w>h?340:520):Math.min(185,Math.round(h*.16));
 const detailH=details?Math.min(Math.round(h*.23),details*42+55):0;
 const start=header+22,end=footer-44-detailH,available=Math.max(1,end-start),rowH=available/Math.max(1,n);
 return {margin,top,footer,header,start,end,rowH,detailH};
}
function loadImage(url){if(!url)return Promise.resolve(null);return new Promise(resolve=>{const img=new Image();img.crossOrigin='anonymous';img.onload=()=>resolve(img);img.onerror=()=>resolve(null);img.src=url;});}
function photoKey(name){return String(name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/gi,'').toLowerCase();}
function cachedPortrait(subject){
 try{const data=JSON.parse(localStorage.getItem('cff:player-hero:v1')||'{}'),keys=[subject.name,subject.photoName].map(photoKey).filter(Boolean),now=Date.now();
 const entries=Object.values(data).filter(e=>e?.person&&Number.isFinite(e.at)&&e.at<=now&&now-e.at<86400000&&[e.person.name,e.person.id].map(photoKey).some(k=>keys.includes(k))).sort((a,b)=>b.at-a.at);
 const url=String(entries[0]?.person.photo||'').trim();return /^(?:https:\/\/|\/[^/])/.test(url)||/^[\w .%/-]+\.(?:webp|png|jpe?g|avif)$/i.test(url)?url:'';
 }catch{return '';}
}
async function subjectPortrait(subject,custom){
 const candidates=[custom,cachedPortrait(subject),window.cffResolvePlayerPhoto?.(subject.photoName||subject.name),window.cffResolvePlayerPhoto?.(subject.name),'/silhueta.webp'].filter(Boolean);
 for(const url of [...new Set(candidates)]){const img=await loadImage(url);if(img)return img;}return null;
}
async function render(data,config){
 const model=selectedData(data,config),[w,h]=formats[config.format]||formats.feed,canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d'),compare=model.kind==='compare',subjects=model.subjects||[],cols=model.columns,rows=model.rows||[],count=compare?cols.length:rows.length,style=themes[config.theme]||themes.classic,bg=config.customColor?config.bg:style.bg,accent=config.customColor?config.accent:style.accent,paper=config.customColor?config.paper:style.paper;
 if(!cols.length||!count)throw Error('Selecione pelo menos um indicador e uma linha.');
 const detailRows=compare&&subjects.length===1&&config.showDetails?(subjects[0].details||[]).slice(0,10):[],g=geometry(w,h,compare,count+(compare?0:1),detailRows.length?detailRows.length+1:0),{margin:m,header,footer,start,end,rowH}=g,inner=w-2*m;
 const light=hex=>{const r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16);return r*.299+g*.587+b*.114>140;};
 const ink=light(paper)?'#10161c':'#f5f7fa',muted=light(paper)?'#485764':'#bacbd8',rule=light(paper)?'#10161c18':'#ffffff20';
 const rect=(x,y,ww,hh,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,ww,hh);};
 function text(value,x,y,size,color,width,align='left',bold=true){const t=String(value??'');if(!t||width<=0||size<=0)return;ctx.font=(bold?'800 ':'')+size+'px Arial, sans-serif';const measured=ctx.measureText(t).width;if(measured>width)ctx.font=(bold?'800 ':'')+Math.max(1,size*width/measured)+'px Arial, sans-serif';ctx.textAlign=align;ctx.fillStyle=color;ctx.fillText(t,x,y);ctx.textAlign='left';}
 function wrap(value,width,size,max=2){ctx.font=size+'px Arial';const lines=[];let line='';for(const word of String(value||'').split(/\s+/)){const next=line?line+' '+word:word;if(line&&ctx.measureText(next).width>width){lines.push(line);line=word;}else line=next;}if(line)lines.push(line);if(lines.length>max){lines[max-1]=lines.slice(max-1).join(' ');return lines.slice(0,max);}return lines;}
 function caption(value,x,y,width,size,color,align='left',max=2){wrap(value,width,size,max).forEach((line,i)=>text(line,x,y+i*size*1.18,size,color,width,align,false));}
 rect(0,0,w,h,paper);rect(0,0,w,header,bg);
 if(config.background==='spotlight'){const gr=ctx.createRadialGradient(w*.5,header*.45,0,w*.5,header*.45,w*.65);gr.addColorStop(0,accent);gr.addColorStop(1,bg);rect(0,0,w,header,gr);}
 else if(config.background==='split'){rect(w*.5,0,w*.5,header,accent);}
 else if(config.background==='editorial'){ctx.fillStyle=accent;ctx.beginPath();ctx.moveTo(w*.66,0);ctx.lineTo(w,0);ctx.lineTo(w,header);ctx.lineTo(w*.4,header);ctx.closePath();ctx.fill();}
 else if(config.background!=='solid'){const gr=ctx.createLinearGradient(0,header,w,0);gr.addColorStop(0,bg);gr.addColorStop(1,accent);rect(0,0,w,header,gr);}
 if(config.backgroundURL){const img=await loadImage(config.backgroundURL);if(img){ctx.save();ctx.beginPath();ctx.rect(0,0,w,header);ctx.clip();const scale=Math.max(w/img.naturalWidth,header/img.naturalHeight);ctx.drawImage(img,(w-img.naturalWidth*scale)/2,(header-img.naturalHeight*scale)/2,img.naturalWidth*scale,img.naturalHeight*scale);rect(0,0,w,header,'rgba(0,0,0,.5)');ctx.restore();}}
 // Always keep header text legible, regardless of selected colors.
 rect(0,0,w,header,'rgba(0,0,0,.27)');
 const title=config.title||model.title,sub=config.subtitle||model.subtitle;
 text('CENTRAL FREE FIRE',m,g.top*.66,Math.min(24,w*.023),'#fff',inner);
 text(title,m,g.top+31,Math.min(54,w*.05),'#fff',inner);
 caption(sub,m,g.top+61,inner,Math.min(23,w*.021),'#e1edf5','left',2);
 if(compare){
  const sw=inner/subjects.length,photoH=Math.max(0,header-g.top-158);
  if(config.photos)await window.cffLoadPlayerPhotoMap?.();
  const imgs=await Promise.all(subjects.map((s,i)=>config.photos?subjectPortrait(s,config.photoURLs[i]):null));
  for(let i=0;i<subjects.length;i++){
   const s=subjects[i],cx=m+sw*(i+.5),photo=imgs[i];
   if(config.photos&&photoH>45){if(photo){const scale=Math.min(sw*.8/photo.naturalWidth,photoH/photo.naturalHeight),pw=photo.naturalWidth*scale,ph=photo.naturalHeight*scale;ctx.drawImage(photo,cx-pw/2,header-73-ph,pw,ph);}else{const radius=Math.min(photoH*.2,sw*.1),y=header-73-photoH;ctx.fillStyle='#ffffff30';ctx.beginPath();ctx.arc(cx,y+radius,radius,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.ellipse(cx,header-73-photoH*.18,Math.min(sw*.24,photoH*.43),photoH*.32,0,Math.PI,Math.PI*2);ctx.fill();}}
   text(s.name,cx,header-42,Math.min(48,sw*.095),'#fff',sw-24,'center');caption(s.subtitle,cx,header-18,sw-24,Math.min(17,sw*.038),'#e5edf5','center',1);
  }
  if(subjects.length===1&&config.layout==='tiles'){
   const grid=cols.length===1?1:cols.length===2||cols.length===4?2:3,rr=Math.ceil(cols.length/grid),rh=(end-start)/rr,cw=inner/grid;
   cols.forEach((c,i)=>{const x=m+i%grid*cw,y=start+Math.floor(i/grid)*rh,v=fmt(subjects[0].values[c.key],c);text(v,x+12,y+Math.min(86,rh*.53),Math.min(82,rh*.52),ink,cw-24);text(c.label.toUpperCase(),x+12,y+Math.min(86,rh*.53)+Math.min(27,rh*.2),Math.min(22,rh*.17),muted,cw-24);});
  }else{
   cols.forEach((c,i)=>{const y=start+i*rowH,values=subjects.map(s=>s.values[c.key]);if(config.layout==='bars'&&!c.neutral&&c.better!=='lower'&&subjects.length===2&&values.every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0)){const max=Math.max(...values,1),barH=Math.max(2,Math.min(10,rowH*.08)),bw=inner*.29;rect(m,y+rowH*.77,bw*values[0]/max,barH,accent);rect(w-m-bw*values[1]/max,y+rowH*.77,bw*values[1]/max,barH,accent);}
    const fs=Math.min(58,rowH*.52),winner=!c.neutral&&values.length===2&&values.every(v=>typeof v==='number'&&Number.isFinite(v))&&values[0]!==values[1]?values.indexOf(c.better==='lower'?Math.min(...values):Math.max(...values)):-1,baseline=y+rowH*.59;
    text(fmt(values[0],c),m+inner*.18,baseline,fs,config.highlight&&winner===0?(light(paper)?'#186347':'#85e0ac'):ink,inner*.32,'center');
    if(subjects.length===2){text(c.label.toUpperCase(),w/2,baseline-3,Math.min(24,rowH*.25),muted,inner*.34,'center');text(fmt(values[1],c),w-m-inner*.18,baseline,fs,config.highlight&&winner===1?(light(paper)?'#186347':'#85e0ac'):ink,inner*.32,'center');}
    else text(c.label.toUpperCase(),m+inner*.49,baseline-3,Math.min(26,rowH*.28),muted,inner*.49);
    if(config.layout==='table'&&i<cols.length-1)rect(m,y+rowH-2,inner,1,rule);
   });
  }
  if(detailRows.length){const y=end+18,dc=model.detailColumns||[],rh=Math.max(8,(g.detailH-35)/Math.max(1,detailRows.length)),cw=inner/Math.max(1,dc.length);text('EDIÇÕES SELECIONADAS'+((subjects[0].details||[]).length>10?' · 10 primeiras':''),m,y,20,ink,inner);const drh=Math.max(8,(g.detailH-42)/(detailRows.length+1));dc.forEach((c,j)=>text(c.label.toUpperCase(),m+j*cw,y+17+drh,Math.min(15,drh*.75),ink,cw-9));detailRows.forEach((r,i)=>dc.forEach((c,j)=>text(fmt(r[c.key],c),m+j*cw,y+17+(i+2)*drh,Math.min(17,drh*.78),muted,cw-9))); }
 }else{
  const rankW=config.showRank?Math.min(inner*.07,80):0,weights=cols.map(c=>c.wide?2:1),weight=weights.reduce((a,b)=>a+b,0),widths=weights.map(a=>(inner-rankW)*a/weight),pos=cols.map((c,i)=>m+rankW+widths.slice(0,i).reduce((a,b)=>a+b,0));
  if(config.showRank)text('#',m+rankW*.5,start+rowH*.58,Math.min(24,rowH*.36),muted,rankW,'center');
  cols.forEach((c,i)=>text(c.label.toUpperCase(),pos[i]+(c.numeric?widths[i]/2:6),start+rowH*.58,Math.min(23,rowH*.36),muted,widths[i]-12,c.numeric?'center':'left'));
  rows.forEach((r,i)=>{const y=start+(i+1)*rowH,fs=Math.min(36,rowH*.51);if(config.layout==='tiles'&&i%2===0)rect(m,y,inner,rowH-2,rule);else if(config.layout==='table')rect(m,y,inner,1,rule);
   if(config.showRank)text(r.rank??i+1,m+rankW*.5,y+rowH*.64,fs,ink,rankW-6,'center');
   cols.forEach((c,j)=>text(fmt(r[c.key],c),pos[j]+(c.numeric?widths[j]/2:6),y+rowH*.64,fs,config.highlight&&i===0&&c.numeric?(light(paper)?'#186347':'#85e0ac'):ink,widths[j]-12,c.numeric?'center':'left'));
  });
 }
 const note=[model.note,config.note].filter(Boolean).join(' · ');if(note)text(note,m,footer-24,Math.min(18,w*.018),muted,inner,'left',false);
 const brand='centralfreefire.com.br';
 if(config.footer==='bar'){rect(0,footer-20,w,35,'#10161c');text(brand,m,footer+5,22,'#fff',inner);}
 else text(brand,config.footer==='center'?w/2:config.footer==='right'?w-m:m,footer+5,22,ink,inner,config.footer==='center'?'center':config.footer==='right'?'right':'left');
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve({blob,width:w,height:h}):reject(Error('Não foi possível gerar PNG.')),'image/png'));
}
function models(){try{const a=JSON.parse(localStorage.getItem(MODEL_KEY)||'[]');return Array.isArray(a)?a:[]}catch{return []}}
function open(data,id,launch){
 if((id==='compare'||id==='summary')&&data?.kind==='compare'&&data.expectedSubjects===2&&data.subjects?.length!==2){window.alert('Carregue os dois jogadores antes de gerar a comparação.');return;}
 if(!data||!data.columns?.length||!(data.kind==='compare'?data.subjects?.length:data.rows?.length)){launch?.focus();window.alert('Nenhum dado disponível para gerar o card.');return;}
 const previous=document.getElementById('hall-card-dialog');if(previous){previous.close();previous.remove();}
 ensureStyle();
 const config={...defaultSettings,showRank:data.showRank??defaultSettings.showRank,highlight:data.highlight??defaultSettings.highlight,layout:data.kind==='compare'&&data.subjects.length===1?'tiles':'table',columns:(data.presets?.find(p=>p.id===data.initialPreset)?.keys||data.columns.filter(c=>!c.optional).slice(0,8).map(c=>c.key)).filter(k=>data.columns.some(c=>c.key===k)),labels:{},names:[],overrides:[],rows:new Set(),photoURLs:[],backgroundURL:null};
 const initialStart=data.initialStart||0,initialCount=Math.min(20,data.initialCount||10);for(let i=initialStart;i<Math.min(data.rows?.length||0,initialStart+initialCount);i++)config.rows.add(i);
 const isCompare=data.kind==='compare',dialog=document.createElement('dialog');dialog.id='hall-card-dialog';dialog.className='hall-card-dialog';dialog.dataset.mode='simple';dialog.setAttribute('aria-labelledby','hall-card-title');
 const options=obj=>Object.entries(obj).map(([key,label])=>'<option value="'+esc(key)+'">'+esc(label)+'</option>').join('');
 const select=(label,key,obj)=>'<label>'+label+'<select data-setting="'+key+'">'+options(obj)+'</select></label>';
 const check=(label,key)=>'<label class="hc-check"><input type="checkbox" data-setting="'+key+'"> '+label+'</label>';
 const input=(label,key,type='text')=>'<label>'+label+'<input type="'+type+'" data-setting="'+key+'" maxlength="160"></label>';
 dialog.innerHTML='<header><div><strong id="hall-card-title">Gerador de card</strong><small>'+esc(data.kind==='compare'&&data.subjects.length===2?data.subjects.map(s=>s.name).join(' × '):data.title)+'</small></div><button type="button" data-close aria-label="Fechar">×</button></header><div class="hc-body"><div class="hc-editor"><div class="hc-mode"><button data-mode="simple" aria-pressed="true">Simples</button><button data-mode="advanced" aria-pressed="false">Avançado</button></div><details open><summary>Formato e estilo</summary>'+select('Formato','format',formatLabels)+select('Tema','theme',Object.fromEntries(Object.entries(themes).map(([k,t])=>[k,t.label])))+select('Composição','layout',isCompare?(data.subjects.length===2?{table:'Dois jogadores lado a lado',bars:'Comparação com barras'}:{tiles:'Grade de estatísticas',table:'Lista de indicadores'}):{table:'Tabela clean',tiles:'Linhas alternadas',minimal:'Sem divisórias'})+select('Fundo','background',{gradient:'Degradê',solid:'Cor lisa',spotlight:'Iluminação central',split:'Duas cores',editorial:'Editorial'})+select('Rodapé','footer',{normal:'Normal',center:'Centralizado',right:'À direita',bar:'Faixa escura'})+(isCompare?check('Foto dos jogadores','photos'):check('Mostrar posição / ordem','showRank'))+check('Destaque de valores','highlight')+'</details><details open><summary>Indicadores / colunas</summary>'+ (data.presets?.length?'<label>Predefinição de análise<select data-analysis-preset><option value="">Personalizado</option>'+data.presets.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===data.initialPreset?'selected':'')+'>'+esc(p.label)+'</option>').join('')+'</select></label>':'')+'<div data-columns></div></details>'+(isCompare?'<details class="hc-advanced"><summary>Textos e fotos dos jogadores</summary><div data-subjects></div>'+ (data.subjects.length===1?check('Incluir até 10 edições do recorte','showDetails'):'')+'</details>':'<details open><summary>Jogadores / linhas</summary><div class="hc-row-actions"><button data-pick="page">Recorte atual</button><button data-pick="5">Top 5</button><button data-pick="10">Top 10</button><button data-pick="15">Top 15</button><button data-pick="20">Top 20</button><button data-pick="none">Limpar</button></div><input type="search" data-row-search placeholder="Buscar nas linhas filtradas"><small data-row-count></small><div data-rows></div></details>')+'<details class="hc-advanced"><summary>Personalização</summary>'+input('Título','title')+input('Subtítulo','subtitle')+input('Observação no rodapé','note')+check('Cores personalizadas','customColor')+input('Cor do fundo','bg','color')+input('Cor de destaque','accent','color')+input('Cor do painel','paper','color')+'<label>Imagem de fundo<input type="file" data-bg-image accept="image/png,image/webp,image/jpeg,image/avif"></label><button type="button" data-bg-reset>Remover fundo enviado</button></details><details class="hc-advanced"><summary>Meus modelos</summary><select data-model><option value="">Escolher modelo</option></select><input data-model-name placeholder="Nome do modelo" maxlength="45"><div class="hc-row-actions"><button data-save>Salvar</button><button data-delete>Excluir</button></div></details><button data-reset>Restaurar padrão</button></div><div class="hc-preview"><div class="hc-preview-image"><img alt="Prévia do card"></div><p data-status role="status"></p><div class="hc-row-actions"><button data-download disabled>Baixar PNG</button><button data-share hidden>Compartilhar</button></div></div></div>';
 document.body.append(dialog);const $=q=>dialog.querySelector(q),all=q=>[...dialog.querySelectorAll(q)];let url=null,blob=null,seq=0,timer=null,closed=false;const image=$('.hc-preview img'),status=$('[data-status]'),download=$('[data-download]'),share=$('[data-share]');
 const defaults={...config,columns:[...config.columns],rows:new Set(config.rows)};
 function sync(){all('[data-setting]').forEach(e=>{const v=config[e.dataset.setting];if(e.type==='checkbox')e.checked=!!v;else e.value=v??'';});all('[data-column]').forEach(e=>e.checked=config.columns.includes(e.dataset.column));all('[data-col-label]').forEach(e=>e.value=config.labels[e.dataset.colLabel]||'');}
 function showRows(){if(isCompare)return;const q=$('[data-row-search]').value.toLowerCase().trim(),items=data.rows.map((r,i)=>({r,i})).filter(({r})=>!q||Object.values(r).some(v=>String(v??'').toLowerCase().includes(q)));$('[data-rows]').innerHTML=items.slice(0,150).map(({r,i})=>'<label class="hc-check"><input type="checkbox" data-row="'+i+'" '+(config.rows.has(i)?'checked':'')+'> '+esc((r.rank??i+1)+'. '+(r.name||r.edition||r.year||'Linha '+(i+1))+(r.team?' · '+r.team:''))+'</label>').join('');$('[data-row-count]').textContent=config.rows.size+' selecionadas (até 20 por card)'+(items.length>150?' · Refine a busca para outras linhas.':'');}
 $('[data-columns]').innerHTML=data.columns.map(c=>'<div class="hc-column"><label class="hc-check"><input type="checkbox" data-column="'+esc(c.key)+'"> '+esc(c.label)+'</label><input class="hc-advanced" data-col-label="'+esc(c.key)+'" placeholder="Rótulo personalizado" maxlength="60"></div>').join('');
 if(isCompare)$('[data-subjects]').innerHTML=data.subjects.map((s,i)=>'<fieldset><legend>'+esc(s.name)+'</legend><label>Nome<input data-name="'+i+'" placeholder="'+esc(s.name)+'" maxlength="60"></label><label>Foto própria<input type="file" data-photo="'+i+'" accept="image/png,image/webp,image/jpeg,image/avif"></label><button type="button" data-photo-reset="'+i+'">Usar foto do acervo</button>'+data.columns.map(c=>'<label>'+esc(c.label)+'<input data-override="'+i+'" data-key="'+esc(c.key)+'" placeholder="'+esc(fmt(s.values[c.key],c))+'" maxlength="60"></label>').join('')+'</fieldset>').join('');
 function modelList(){const select=$('[data-model]');select.innerHTML='<option value="">Escolher modelo</option>'+models().map((m,i)=>'<option value="'+i+'">'+esc(m.name)+'</option>').join('');}
 function schedule(){if(closed)return;const token=++seq;clearTimeout(timer);download.disabled=true;share.disabled=true;status.textContent='Atualizando prévia…';timer=setTimeout(async()=>{try{const result=await render(data,config);if(closed||seq!==token)return;const next=URL.createObjectURL(result.blob);if(url)URL.revokeObjectURL(url);url=next;blob=result.blob;image.src=url;download.disabled=false;share.disabled=false;status.textContent=result.width+' × '+result.height+' px';try{share.hidden=!navigator.canShare?.({files:[new File([blob],'card.png',{type:'image/png'})]});}catch{share.hidden=true;}}catch(e){if(seq===token)status.textContent=e.message||'Não foi possível gerar a prévia.';}},150);}
 dialog.addEventListener('input',e=>{const t=e.target;if(t.matches('[data-setting]')&&t.type!=='checkbox'&&t.tagName!=='SELECT'){config[t.dataset.setting]=t.value;schedule();}if(t.matches('[data-col-label]')){config.labels[t.dataset.colLabel]=t.value;schedule();}if(t.matches('[data-name]')){config.names[Number(t.dataset.name)]=t.value;schedule();}if(t.matches('[data-override]')){const i=Number(t.dataset.override);config.overrides[i]??={};if(t.value.trim())config.overrides[i][t.dataset.key]=t.value;else delete config.overrides[i][t.dataset.key];schedule();}if(t.matches('[data-row-search]'))showRows();});
 dialog.addEventListener('change',e=>{const t=e.target;if(t.matches('[data-setting]')){config[t.dataset.setting]=t.type==='checkbox'?t.checked:t.value;if(config.layout==='tiles'&&isCompare&&data.subjects.length>1){config.layout='table';sync();}schedule();}if(t.matches('[data-analysis-preset]')){const p=data.presets?.find(p=>p.id===t.value);if(p){config.columns=p.keys.filter(k=>data.columns.some(c=>c.key===k));sync();schedule();}}if(t.matches('[data-column]')){const preset=$('[data-analysis-preset]');if(preset)preset.value='';config.columns=data.columns.filter(c=>all('[data-column]').some(el=>el.dataset.column===c.key&&el.checked)).map(c=>c.key);schedule();}if(t.matches('[data-row]')){const i=Number(t.dataset.row);if(t.checked&&config.rows.size>=20){t.checked=false;status.textContent='Limite de 20 linhas por card.';return;}t.checked?config.rows.add(i):config.rows.delete(i);showRows();schedule();}if(t.matches('[data-photo]')){const i=Number(t.dataset.photo);if(config.photoURLs[i])URL.revokeObjectURL(config.photoURLs[i]);config.photoURLs[i]=t.files[0]?URL.createObjectURL(t.files[0]):null;schedule();}if(t.matches('[data-bg-image]')){if(config.backgroundURL)URL.revokeObjectURL(config.backgroundURL);config.backgroundURL=t.files[0]?URL.createObjectURL(t.files[0]):null;schedule();}if(t.matches('[data-model]')&&t.value!==''){const model=models()[Number(t.value)];if(model){Object.assign(config,model.settings);config.columns=data.columns.filter(c=>model.columns.includes(c.key)).map(c=>c.key);if(!config.columns.length)config.columns=[...defaults.columns];config.labels={...model.labels};if(isCompare&&data.subjects.length>1&&config.layout==='tiles')config.layout='table';sync();schedule();}}});
 dialog.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;if(t.dataset.mode){dialog.dataset.mode=t.dataset.mode;all('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b===t)));return;}if(t.dataset.pick){const key=t.dataset.pick,n=key==='page'?initialCount:key==='none'?0:Number(key),start=key==='page'?initialStart:0;config.rows.clear();for(let i=start;i<Math.min(data.rows.length,start+n);i++)config.rows.add(i);showRows();schedule();}if(t.hasAttribute('data-close'))dialog.close();if(t.hasAttribute('data-download')&&blob&&url){const a=document.createElement('a');a.href=url;a.download='central-free-fire-'+id+'-'+config.format+'.png';a.click();}if(t.hasAttribute('data-share')&&blob)navigator.share({files:[new File([blob],'central-free-fire-'+id+'.png',{type:'image/png'})]}).catch(()=>{});if(t.hasAttribute('data-bg-reset')){if(config.backgroundURL)URL.revokeObjectURL(config.backgroundURL);config.backgroundURL=null;$('[data-bg-image]').value='';schedule();}if(t.dataset.photoReset!==undefined){const i=Number(t.dataset.photoReset);if(config.photoURLs[i])URL.revokeObjectURL(config.photoURLs[i]);config.photoURLs[i]=null;$('[data-photo="'+i+'"]').value='';schedule();}if(t.hasAttribute('data-reset')){for(const u of config.photoURLs)if(u)URL.revokeObjectURL(u);if(config.backgroundURL)URL.revokeObjectURL(config.backgroundURL);Object.assign(config,{...defaults,columns:[...defaults.columns],rows:new Set(defaults.rows),labels:{},names:[],overrides:[],photoURLs:[],backgroundURL:null});all('[data-name],[data-override],input[type=file]').forEach(el=>el.value='');sync();showRows();schedule();}if(t.hasAttribute('data-save')){const name=$('[data-model-name]').value.trim();if(!name){status.textContent='Informe o nome do modelo.';return;}const settings=Object.fromEntries(Object.keys(defaultSettings).filter(k=>!['title','subtitle','note'].includes(k)).map(k=>[k,config[k]]));try{localStorage.setItem(MODEL_KEY,JSON.stringify([{name,settings,columns:config.columns,labels:config.labels},...models().filter(m=>m.name!==name)].slice(0,20)));modelList();status.textContent='Modelo salvo no navegador.';}catch{status.textContent='Não foi possível salvar.';}}if(t.hasAttribute('data-delete')){const index=$('[data-model]').value;if(index==='')return;try{const list=models();list.splice(Number(index),1);localStorage.setItem(MODEL_KEY,JSON.stringify(list));modelList();}catch{}}});
 dialog.addEventListener('close',()=>{closed=true;seq++;clearTimeout(timer);if(url)URL.revokeObjectURL(url);for(const u of config.photoURLs)if(u)URL.revokeObjectURL(u);if(config.backgroundURL)URL.revokeObjectURL(config.backgroundURL);dialog.remove();launch?.focus();},{once:true});
 sync();showRows();modelList();dialog.showModal();schedule();
}
window.CFF_HALL_CARDS={register,unregister,open,selectedData,geometry,render,formats,cachedPortrait};
})();
