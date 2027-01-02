// Tela de admin-transfer-row.html. Regras e geração ficam em transfer-row-core.mjs.
import * as C from './transfer-row-core.mjs?v=20270102-tela2';
const SITE='https://cff-camp-notifications.nakataffb4.workers.dev/careers/';
const DRAFT='cff_transfer_row_draft_v1',DONE='cff_transfer_row_batch_v1',LIVE='cff_transfer_row_live_v1',API='https://liquipedia.net/freefire/api.php?origin=*&format=json&formatversion=2&';
const $=id=>document.getElementById(id);
const h=(tag,props={},...kids)=>{const n=document.createElement(tag);for(const [k,v] of Object.entries(props)){if(v===undefined||v===false||v===null)continue;if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else if(k in n&&k!=='list'&&typeof v!=='string'||k==='value'||k==='textContent'||k==='className')n[k]=v;else n.setAttribute(k,v===true?'':v);}n.append(...kids.flat(3).filter(x=>x||x===0));return n;};
const pad=n=>String(n).padStart(2,'0'),iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`,today=()=>iso(new Date()),br=d=>d?d.split('-').reverse().join('/'):'sem data',plural=(n,a,b)=>n+' '+(n===1?a:b);
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d;}catch{return d;}},save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch{}};
const newRef=(d={})=>({type:'web',url:'',title:'',trans_title:'',language:'',author:'',credit:'author',...d});
const blank=()=>({date:today(),date_est:'',team:'',move:'arrive',wholeteam:false,noFlags:false,people:[],refs:[newRef()]});
let uid=0,state=blank(),snapshot=null,live={},official=C.createBase({}),base=official,dateTouched=false,previous=null,suggested=[],market=null,marketAll=false,openDeal='',tab='market',shownTeam='',seenTeams=[];
/* Anúncios montados aqui; cada um entra nos elencos até a Liquipedia ter a mesma movimentação. */
let done=load(DONE,[]).map((d,i)=>({id:'a'+Date.now()+i,...d}));
const picked=new Set(),unpicked=new Set(),checkedTeams=new Map(),editing=new Set(),moreRef=new Set(),logos=new Map(),faces=new Map();
const countries=new Intl.DisplayNames(['pt-BR'],{type:'region'}),country=f=>{try{return f?countries.of((f==='uk'?'gb':f).toUpperCase()):'';}catch{return f;}};
const flag=f=>h('span',{className:'tr-flag',title:country(f)||'Sem bandeira'},f||'?');
const same=(a,b)=>{const x=base.findTeam(a),y=base.findTeam(b);return x&&y?x===y:C.norm(a)===C.norm(b);};
const link=(text,href)=>h('a',{href,target:'_blank',rel:'noopener noreferrer'},text);
const text=(label,onclick,extra={})=>h('button',{type:'button',className:'tr-text',onclick,...extra},label),btn=(label,onclick,main)=>h('button',{type:'button',className:'tr-btn'+(main?' is-main':''),onclick},label);

/* ---------- escudos e fotos ---------- */
const key=s=>C.norm(s).replace(/[^a-z0-9]/g,''),asset=u=>!u||/silhueta|escudo\.webp/.test(u)?'':/^https:/.test(u)?u:/^\w+:/.test(u)?'':'/'+u.replace(/^\//,'').split('/').map(x=>x.includes('#')?x:encodeURIComponent(decodeURIComponent(x))).join('/');
const initials=s=>(String(s).match(/[\p{L}\p{N}]+/gu)||['?']).slice(0,2).map(x=>x[0]).join('').toUpperCase();
function picture(cls,name,src){const box=h('span',{className:cls,'aria-hidden':'true'},initials(name));if(src){const img=h('img',{src,alt:'',loading:'lazy',decoding:'async'});img.addEventListener('error',()=>img.remove());box.append(img);}return box;}
function logo(name,big){const t=base.findTeam(name),names=[name,...(t?C.siteNames(t):[])],src=names.map(n=>logos.get(key(n))).find(Boolean);return picture('tr-logo'+(big?' is-big':''),name||'?',src);}
/* As fotos são do cadastro do site, que é brasileiro: homônimo de outro país fica sem foto. */
function face(name,player){const ok=!player||!player.flag||player.flag==='br',names=player?[name,player.name,...player.names]:[name];return picture('tr-face',name,ok?names.map(n=>faces.get(key(n))).find(Boolean):'');}

/* Troca o conteúdo só quando ele muda: recriar botões no meio de um clique faria o clique se perder. */
function swap(box,nodes,force){const next=document.createElement('div');next.append(...[nodes].flat().filter(Boolean));if(force||next.innerHTML!==box.innerHTML)box.replaceChildren(...next.childNodes);}
function keepFocus(box,render){
 const all=()=>[...box.querySelectorAll('input,select,textarea,button')],at=all().indexOf(document.activeElement);render();
 if(at>=0)all()[at]?.focus();
}
/* ---------- campo com sugestões ---------- */
function combo(input,{search,option,pick,free}){
 const list=h('ul',{className:'tr-options',role:'listbox',id:'options-'+(++uid),hidden:true});let items=[],at=-1;
 input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-expanded','false');input.setAttribute('aria-controls',list.id);input.after(list);
 const close=()=>{list.hidden=true;at=-1;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');};
 const mark=i=>{at=i;[...list.children].forEach((li,n)=>{li.setAttribute('aria-selected',String(n===i));if(n===i){li.scrollIntoView({block:'nearest'});input.setAttribute('aria-activedescendant',li.id);}});};
 const choose=i=>{const item=items[i];close();pick(item);};
 function show(){items=search(input.value);list.replaceChildren(...items.map((x,i)=>h('li',{role:'option',id:list.id+'-'+i,'aria-selected':'false',onpointerdown:e=>{e.preventDefault();choose(i);}},option(x))));list.hidden=!items.length;input.setAttribute('aria-expanded',String(!!items.length));at=-1;if(items.length)mark(0);}
 input.addEventListener('input',show);
 input.addEventListener('blur',()=>setTimeout(close,80));
 input.addEventListener('keydown',e=>{
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(list.hidden)show();else mark((at+(e.key==='ArrowDown'?1:-1)+items.length)%items.length);}
  else if(e.key==='Enter'){e.preventDefault();if(!list.hidden&&at>=0)choose(at);else if(input.value.trim()){close();free?.(input.value);}}
  else if(e.key==='Tab'&&!list.hidden&&at>=0&&free===undefined)choose(at);
  else if(e.key==='Escape')close();
 });
 return {close};
}
const teamOption=t=>[logo(t.emit),h('span',{},t.emit),h('small',{},t.roster.size?t.roster.size+' no elenco':'sem elenco')];
const playerOption=p=>{const e=base.current(p);return [face(p.name,p),h('span',{},flag(p.flag),' '+p.name),h('small',{},[e?e.team.page+(e.role?' · '+e.role:''):'sem time',p.page!==C.pageName(p.name)?' · '+p.page:''].join(''))];};
function teamInput(value,set,props={}){
 const input=h('input',{autocomplete:'off',spellcheck:'false',value:value||'',...props}),wrap=h('div',{className:'tr-combo'},input);
 combo(input,{search:q=>base.searchTeams(q,8),option:teamOption,pick:t=>{const v=C.teamText(t,input.value);input.value=v;set(v,true);}});
 input.addEventListener('input',()=>set(input.value,false));input.addEventListener('change',()=>set(input.value,true));
 return wrap;
}

/* ---------- pessoas do anúncio ---------- */
const moveUsesOther={arrive:'Vem de',leave:'Vai para',loan:'Time dono do contrato',loanOut:'Emprestado para',loanEnd:'Estava emprestado em'};
/* Time parado há mais de um ano e meio provavelmente acabou: vira aviso, não preenchimento. */
const recent=()=>{const d=new Date();d.setMonth(d.getMonth()-18);return iso(d);};
/* Time atual e função antiga, tirados da base, a menos que já tenham sido editados à mão. */
function autofill(p){
 const player=personPlayer(p);if(!player)return;
 const here=[...player.teams.values()].find(e=>same(e.team.page,state.team)),now=base.current(player),coming=p.move==='arrive'||p.move==='loan',e=coming?(now&&now.team.last>=recent()&&!same(now.team.page,state.team)?now:null):here;
 if(!p.editedOther&&['arrive','loan','loanEnd'].includes(p.move)){
  const other=p.move==='loanEnd'?[...player.teams.values()].find(x=>!same(x.team.page,state.team)):e;p.other=other?.team.emit||'';
 }
 if(!p.editedPrev&&p.move!=='custom'){
  const src=coming?[...player.teams.values()].find(x=>same(x.team.page,p.other)):here,role=src?.role||'';
  p.prevRole=src&&(coming||['role','leave','retire','loanOut'].includes(p.move))&&!/^(loan)$/i.test(role)?role.replace(/^./,c=>c.toUpperCase()):'';
 }
}
const personPlayer=p=>p.name?base.findPlayer(p.name,p.link,p.link?'':p.flagFromUser?p.flag:''):null;
function makePerson(name,lane,{player,flag:f='',move,isNew}={}){
 name=name.replace(/^@/,'').trim();player=player||(isNew?null:base.findPlayer(name,'',f));lane=lane||(player?base.lastLane(player):'player');
 const p={id:++uid,name:player?.name||name,link:player?base.linkFor(player.name,player):'',flag:player?.flag||f||'br',lane,role:lane==='other'?'Manager':'',move:move||state.move,other:'',prevRole:''};
 const here=player&&[...player.teams.values()].find(e=>same(e.team.page,state.team));if(p.move==='arrive'&&here&&here.lane!==lane)p.move='role';
 if(lane==='other'&&player){const e=base.current(player);if(e&&e.lane==='other'&&e.role)p.role=e.role;}
 if(p.move==='custom')p.fields=C.personFields({...p,move:'arrive'},state.team);
 autofill(p);return p;
}
function add(people){for(const p of [].concat(people)){if(state.people.some(x=>x.lane===p.lane&&C.norm(x.name)===C.norm(p.name)&&x.link===p.link))continue;state.people.push(p);}renderPeople();update();}
function field(label,control,cls=''){const el=control.matches?.('.tr-combo')?control.firstElementChild:control;el.id=el.id||'f-'+(++uid);return h('div',{className:'tr-field '+cls},h('label',{for:el.id},label),control);}
const cards=new Map();
function renderPeople(){
 cards.clear();
 keepFocus($('people'),()=>$('people').replaceChildren(...C.LANES.filter(([lane])=>state.people.some(p=>p.lane===lane)).map(([lane,label])=>h('div',{className:'tr-lane'},h('h4',{},label),...state.people.filter(p=>p.lane===lane).map(personCard)))));
 for(const run of cards.values())run();
}
/* O time de origem é só sugestão: a saída pode ainda não estar na Liquipedia. */
function setOrigin(p,team){p.other=team;p.editedOther=true;p.editedPrev=false;p.prevRole='';autofill(p);renderPeople();update();}
/* Resumo de uma linha: de onde para onde, e o aviso mais útil. */
function personLine(p){
 const f=C.personFields(p,state.team),side=(t,r,t2)=>(t||(r&&!t?'':'Sem time'))+(r?(t?' (':'')+r+(t?')':''):'')+(t2?' + '+t2:''),x=personPlayer(p),now=x&&base.current(x),from=f.team1,out=[h('small',{},side(f.team1,f.role1,f.team1_2)+' → '+side(f.team2,f.role2,f.team2_2))];
 if(!x)out.push(h('small',{className:'is-warn'},'Sem registro na Liquipedia. Confira a grafia.'));
 else if(from&&p.move==='arrive')out.push(h('small',{},![...x.teams.values()].some(e=>same(e.team.page,from))&&`Não consta no elenco de ${from}. `,text('Já estava sem time',()=>setOrigin(p,''),{'data-for':p.id})));
 else if(p.move==='arrive'&&!from&&now&&!same(now.team.page,state.team))out.push(h('small',{},`A Liquipedia ainda mostra ${now.team.page}. `,text('Veio de lá',()=>setOrigin(p,now.team.emit),{'data-for':p.id})));
 else if(from&&![...x.teams.values()].some(e=>same(e.team.page,from)))out.push(h('small',{className:'is-warn'},`Não consta no elenco de ${from}${now?', e sim em '+now.team.page:''}.`));
 return h('div',{},h('strong',{},flag(state.noFlags?'':p.flag),' '+(p.name||'Sem nome')),out);
}
function personCard(p){
 const redraw=()=>{renderPeople();update();},main=h('div',{className:'tr-person-main'}),x=personPlayer(p),open=editing.has(p.id);
 const card=h('article',{className:'tr-person'},h('div',{className:'tr-person-head'},face(p.name,x),main,text(open?'Fechar':'Editar',()=>{open?editing.delete(p.id):editing.add(p.id);renderPeople();},{'aria-expanded':String(open),'aria-label':(open?'Fechar ':'Editar ')+p.name}),h('button',{type:'button',className:'tr-remove','aria-label':'Remover '+p.name,title:'Remover',onclick:()=>{state.people=state.people.filter(y=>y!==p);redraw();}},'×')));
 const sync=[()=>swap(main,personLine(p))];cards.set(p,()=>sync.forEach(f=>f()));
 if(!open)return card;
 const name=h('input',{value:p.name,autocomplete:'off',spellcheck:'false',oninput:e=>{p.name=e.target.value;update();}}),wrap=h('div',{className:'tr-combo'},name);
 const choose=y=>{p.name=y.name;p.link=base.linkFor(y.name,y);p.flag=y.flag;p.editedOther=p.editedPrev=false;autofill(p);redraw();};
 combo(name,{search:q=>base.searchPlayers(q,7),option:playerOption,pick:choose});
 const lane=h('select',{onchange:e=>{p.lane=e.target.value;p.role=p.lane==='other'?'Manager':'';p.editedPrev=false;const y=personPlayer(p);if(p.move==='arrive'&&y&&[...y.teams.values()].some(t=>same(t.team.page,state.team)&&t.lane!==p.lane))p.move='role';autofill(p);redraw();}},...C.LANES.map(([v,l])=>h('option',{value:v,selected:v===p.lane},v==='player'?'Jogador':v==='other'?'Outro cargo':l)));
 const move=h('select',{onchange:e=>{if(e.target.value==='custom')p.fields=C.personFields(p,state.team);p.move=e.target.value;p.other='';p.editedOther=p.editedPrev=false;autofill(p);redraw();}},...C.MOVES.map(([v,l])=>h('option',{value:v,selected:v===p.move},l)));
 const kids=[field('Nome',wrap),field('Bandeira',h('input',{value:p.flag,list:'flags',maxlength:'4',spellcheck:'false',oninput:e=>{p.flag=e.target.value.trim().toLowerCase();p.flagFromUser=true;update();}})),field('Função',lane),field('Movimento',move)];
 if(p.move==='custom')kids.push(h('div',{className:'tr-custom tr-wide'},...C.FIELDS.map(k=>field(k,k.startsWith('team')?teamInput(p.fields?.[k],v=>{(p.fields??={})[k]=v;update();}):h('input',{value:p.fields?.[k]||'',list:'roles',oninput:e=>{(p.fields??={})[k]=e.target.value;update();}})))));
 else{
  if(moveUsesOther[p.move]){const other=teamInput(p.other,(v,ok)=>{p.other=v;p.editedOther=true;if(ok){autofill(p);cards.get(p)?.();}update();},{placeholder:'Vazio = sem time'});kids.push(field(moveUsesOther[p.move],other));sync.push(()=>{other.firstElementChild.value=p.other;});}
  if(p.lane==='other'&&!['leave','retire'].includes(p.move))kids.push(field('Cargo',h('input',{value:p.role,list:'roles',oninput:e=>{p.role=e.target.value;update();}})));
  const before=h('input',{value:p.prevRole,list:'roles',placeholder:'Jogador',oninput:e=>{p.prevRole=e.target.value;p.editedPrev=true;update();}});
  if(!['loanEnd','active'].includes(p.move)){kids.push(field('Função antes',before));sync.push(()=>{before.value=p.prevRole;});}
 }
 const twins=p.link?[]:base.namesakes(p.name).filter(y=>y!==x&&y.last&&(!p.flag||!y.flag||y.flag===p.flag));
 kids.push(field('Página na Liquipedia',h('input',{value:p.link,placeholder:'Só se for diferente do nome',oninput:e=>{p.link=e.target.value;update();}}),'tr-half'),h('div',{className:'tr-line tr-wide'},x&&text('Ver histórico',()=>showPlayer(x)),...twins.slice(0,3).map(t=>text(`É o ${t.page} (${(t.flag||'?').toUpperCase()})?`,()=>choose(t)))));
 /* Editar um campo não pode recriar o cartão embaixo do cursor. */
 const busy=el=>el===document.activeElement;for(let i=1;i<sync.length;i++){const run=sync[i];sync[i]=()=>{if(!card.querySelector('.tr-edit')?.contains(document.activeElement)||!busy(document.activeElement))return run();const keep=document.activeElement,v=keep.value;run();if(keep.value!==v&&document.activeElement===keep)keep.value=v;};}
 card.append(h('div',{className:'tr-edit'},...kids));return card;
}

/* ---------- fontes ---------- */
function renderRefs(){keepFocus($('refs'),()=>$('refs').replaceChildren(...state.refs.map(refCard)));}
function refCard(r,i){
 const note=h('p',{className:'tr-note',role:'status'},r.note||''),open=moreRef.has(r)||!!r.title,url=h('input',{type:'url',value:r.url,placeholder:{tournament:'Página do campeonato na Liquipedia',inside:'Fonte interna, sem link'}[r.type]||'Link do post no X, Instagram ou Facebook','aria-label':'Link da fonte',disabled:r.type==='inside'});
 const set=(k,el)=>{el.addEventListener('input',()=>{r[k]=el.value;update();});return el;};
 url.addEventListener('input',()=>{r.url=url.value.trim();update();dateHint();});
 url.addEventListener('change',()=>{const info=C.postInfo(r.url);if(info){r.url=url.value=info.url;update();if(info.site==='x'&&!r.title)pull(r,note);}});
 url.addEventListener('paste',()=>setTimeout(()=>url.dispatchEvent(new Event('change'))));
 const top=h('div',{className:'tr-ref-top'},url,h('div',{className:'tr-line'},text(open?'Menos':'Detalhes',()=>{if(open){moreRef.delete(r);r.hide=true;}else{moreRef.add(r);r.hide=false;}renderRefs();},{'aria-expanded':String(open&&!r.hide)}),state.refs.length>1&&h('button',{type:'button',className:'tr-remove','aria-label':'Remover fonte',onclick:()=>{state.refs.splice(i,1);renderRefs();update();}},'×')));
 if(!open||r.hide){const t=top.querySelector('.tr-text');t.textContent='Detalhes';return h('div',{className:'tr-ref'},top,note);}
 const type=h('select',{onchange:e=>{r.type=e.target.value;moreRef.add(r);renderRefs();update();}},...[['web','Post ou site'],['tournament','Campeonato'],['inside','Fonte interna'],['contract','Base de contratos']].map(([v,l])=>h('option',{value:v,selected:v===r.type},l)));
 if(r.type!=='web')return h('div',{className:'tr-ref'},top,note,h('div',{className:'tr-ref-more'},field('Tipo de fonte',type)));
 const lang=h('select',{},...C.LANGUAGES.map(([v,l])=>h('option',{value:v,selected:v===r.language},l)));if(r.language&&!C.LANGUAGES.some(l=>l[0]===r.language))lang.append(h('option',{value:r.language,selected:true},r.language));
 lang.addEventListener('change',()=>{r.language=lang.value;update();});
 const credit=h('select',{'aria-label':'Campo do crédito',onchange:e=>{r.credit=e.target.value;update();}},...['author','publisher'].map(v=>h('option',{value:v,selected:v===r.credit},v)));
 return h('div',{className:'tr-ref'},top,note,h('div',{className:'tr-ref-more'},field('Título (texto do post)',set('title',h('input',{value:r.title}))),field('Tradução para o inglês',set('trans_title',h('input',{value:r.trans_title}))),field('Idioma do post',lang),
  h('div',{className:'tr-field'},h('span',{},'Quem publicou'),h('div',{className:'tr-two-in'},credit,set('author',h('input',{value:r.author,placeholder:state.team||'Nome do time','aria-label':'Quem publicou','data-author':'1'})))),field('Tipo de fonte',type),C.postInfo(r.url)?.site==='x'&&h('div',{className:'tr-line'},text('Puxar o texto de novo',()=>pull(r,note)))));
}
async function pull(r,note){
 const info=C.postInfo(r.url);if(info?.site!=='x')return;note.textContent='Buscando o post…';
 try{
  const res=await fetch('https://api.fxtwitter.com/2/status/'+info.id+'?lang=en',{credentials:'omit',signal:AbortSignal.timeout(15000)}),post=(await res.json()).status;if(!res.ok||!post?.text)throw 0;
  usePost(r,post.text,post.lang,post.translation?.text);r.hide=false;r.note='Texto puxado de @'+(post.author?.screen_name||info.user)+'. Confira o título e a tradução.';renderRefs();update();
 }catch{moreRef.add(r);note.textContent='Não consegui ler esse post agora. Abra “Detalhes” e preencha o título à mão.';}
}
function usePost(r,text,lang,translation){
 r.title=C.postTitle(text);const english=!lang||lang==='en';r.language=C.languageFor(lang);r.trans_title=english?'':C.postTitle(translation||'');suggest(text);
}
function guessTeam(text){/* Nome curto demais casaria com qualquer palavra. */const info=C.postInfo(state.refs[0]?.url);for(const q of [info?.user,info?.user?.replace(/(esports?|gaming|team|gg|ff|br|oficial|official)$/i,'')])if(q&&q.length>1){const t=base.findTeam(q)||[...base.teams.values()].find(t=>[...t.aliases].some(a=>a.replace(/[^a-z0-9]/g,'')===C.norm(q).replace(/[^a-z0-9]/g,'')));if(t)return t;}return null;}
function suggest(body){
 if(!state.team){const t=guessTeam(body);if(t){state.team=t.emit;$('team').value=t.emit;renderTeamLogo();}}
 suggested=C.peopleInText(body).map(s=>{let player=base.findPlayer(s.name,'',s.flag),sure=!!player&&(!s.flag||player.flag===s.flag||!player.flag);if(!sure){const near=s.name.length>3?base.searchPlayers(s.name,4,s.flag).filter(p=>p.flag===s.flag):[];player=near[0]||null;}
  return {...s,player,sure,lane:s.lane||(player?base.lastLane(player):'player'),on:true};});
 renderSuggestions();
}
function renderSuggestions(){
 const box=$('suggestions'),has=s=>state.people.some(p=>C.norm(p.name)===C.norm(s.player?.name||s.name)||s.player&&personPlayer(p)===s.player),left=suggested.filter(s=>!has(s));box.hidden=!left.length;if(!left.length)return;
 const chosen=left.filter(s=>s.on);
 swap(box,[h('strong',{},'Nomes que achei no post'),h('ul',{className:'tr-pick'},...left.map(s=>{const e=s.player&&base.current(s.player);return h('li',{},h('label',{},h('input',{type:'checkbox',checked:s.on,onchange:ev=>{s.on=ev.target.checked;renderSuggestions();}}),face(s.player?.name||s.name,s.player||{flag:s.flag,names:[]}),h('span',{},flag(s.flag),' '+s.name+(s.player&&!s.sure?' → '+s.player.name+'?':''),h('small',{},C.LANES.find(l=>l[0]===s.lane)[1].replace('Jogadores','Jogador')+' · '+(s.player?e?e.team.page:'sem time':'sem registro')))));})),
  h('button',{type:'button',className:'tr-btn is-main',disabled:!chosen.length,onclick:()=>add(suggested.filter(s=>s.on&&!has(s)).map(s=>s.player?makePerson(s.player.name,s.lane,{player:s.player}):makePerson(s.name,s.lane,{flag:s.flag})))},chosen.length?'Adicionar '+chosen.length:'Marque alguém')],true);
}
function dateHint(){
 const d=state.refs.map(r=>C.postInfo(r.url)?.date).find(Boolean),value=d&&iso(d);
 $('date-hint').replaceChildren(...(value&&value!==state.date?[h('span',{},'O post é de '+br(value)+'.'),text('Usar essa data',()=>{state.date=value;dateTouched=true;$('date').value=value;update();dateHint();})]:[]));
}

/* ---------- conferência ---------- */
function checks(){
 const out=[],warn=(t,action)=>out.push(['warn',t,action]),info=t=>out.push(['info',t]);if(!state.people.length)return out;
 if(!state.team.trim()&&state.people.some(p=>p.move!=='custom'))warn('Falta o time do anúncio.');
 if(!state.date)warn('Falta a data.');
 if(!state.refs.some(r=>C.refCode(r)))warn('Falta a fonte.');
 const groups=C.groupRows(state),names=new Set(groups.flatMap(g=>['team1','team2','team1_2','team2_2'].map(k=>g.fields[k]).filter(Boolean)));
 if(snapshot)for(const n of names)if(!official.findTeam(n)){const seen=checkedTeams.get(C.norm(n));
  if(seen==='missing')warn(`“${n}” não existe como time na Liquipedia. A linha vai dar erro até criarem a predefinição do time.`);
  else if(seen!=='ok')warn(`“${n}” não está na lista de times.`,['Conferir na Liquipedia',()=>checkTeam(n)]);}
 const used=new Set(),seen=new Set(),notes=new Set();
 for(const g of groups)for(const p of g.people){
  const x=personPlayer(p),id=p.link||p.name;if(seen.has(id))warn(p.name+' aparece mais de uma vez.');seen.add(id);if(!x){notes.add(p.name);continue;}
  const known=official.findPlayer(p.name,p.link,p.link?'':p.flag)?.moves.find(m=>C.sameMove(official,m,g.fields,state.date));if(known){used.add(`${p.name} (${br(known.date)})`);continue;}
  const here=[...x.teams.values()],now=base.current(x),from=g.fields.team1;
  if(from&&!here.some(e=>same(e.team.page,from))||!from&&now&&p.move==='arrive'&&!p.editedOther&&!same(now.team.page,state.team))notes.add(p.name);
  if(p.move==='arrive'&&here.some(e=>same(e.team.page,state.team)))warn(`${p.name} já consta no ${state.team}.`);
 }
 if(notes.size)info('Confira '+[...notes].join(', ')+' na lista de pessoas.');
 if(used.size)warn('Já registrado na Liquipedia: '+[...used].join(', ')+'.');
 if(!out.length)out.push(['good','Times e elencos conferidos.']);
 return out;
}
async function checkTeam(name){
 try{const d=await api('action=expandtemplates&prop=wikitext&text='+encodeURIComponent(`{{#teampage:${name.replace(/[{}|]/g,'')}}}`));checkedTeams.set(C.norm(name),/class="error"|class=.?"?error/.test(d.expandtemplates.wikitext)?'missing':'ok');}catch{$('copy-status').textContent='A Liquipedia não respondeu. Tente de novo em alguns segundos.';}
 update();
}


/* ---------- abas ---------- */
const TABS=['market','teams','done'];
function showTab(name,focus){tab=name;for(const t of TABS){const on=t===name;$('tab-'+t).setAttribute('aria-selected',String(on));$('tab-'+t).tabIndex=on?0:-1;$('pane-'+t).hidden=!on;}if(focus)$('tab-'+name).focus();if(name==='teams')renderTeams(true);}
/* Guarda o que estava na tela para poder voltar. */
function startNew(next){if(state.people.length)previous=JSON.stringify({state,dateTouched});state={...blank(),noFlags:state.noFlags,...next};dateTouched=state.date!==today();suggested=[];editing.clear();$('post-text').value='';renderSuggestions();$('undo').hidden=!previous;}
const narrow=()=>matchMedia('(max-width:900px)').matches,toBuilder=()=>{if(narrow())$('builder').scrollIntoView({block:'start'});};
/* Lista com caixas: uma para todos e uma por pessoa. */
function pickList(items,isOn,setOn){
 const free=items.filter(x=>!x.locked),on=free.filter(isOn).length,all=h('input',{type:'checkbox',checked:!!free.length&&on===free.length,onchange:e=>setOn(free,e.target.checked)});all.indeterminate=on>0&&on<free.length;
 return [free.length>1&&h('label',{className:'tr-all'},all,'Todos'),h('ul',{className:'tr-pick'},...items.map(x=>h('li',{className:x.locked?'is-done':''},h('label',{},h('input',{type:'checkbox',checked:!x.locked&&isOn(x),disabled:!!x.locked,onchange:e=>setOn([x],e.target.checked)}),face(x.name,x.player),h('span',{},x.player&&flag(x.player.flag),' '+x.name,x.note&&h('small',{},x.note))),x.player&&text('Histórico',()=>showPlayer(x.player),{'aria-label':'Histórico de '+x.name}))))];
}

/* ---------- Mercado da Central ---------- */
async function site(path){const r=await fetch(SITE+path,{credentials:'omit',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('http '+r.status);return r.json();}
async function loadMarket(){
 try{const out=[];for(let offset=0;offset<500;){const d=await site('market?limit=100&offset='+offset);if(!d.ok)throw 0;out.push(...d.entries);offset+=d.entries.length;if(!d.hasMore||!d.entries.length)break;}market=out;
  for(const e of out){const photos=String(e.foto||'').split(','),names=String(e.jogador||'').split(/,\s*/);if(photos.length===names.length)names.forEach((n,i)=>{const u=asset(photos[i].trim());if(u&&!faces.has(key(n)))faces.set(key(n),u);});
   for(const [n,u] of [[e.timeOrigem,e.escudoOrigem],[e.timeDestino,e.escudoDestino]])if(n&&asset(u)&&!logos.has(key(n)))logos.set(key(n),asset(u));}
 }catch{market=market||false;}
 renderMarket();
}
const dealTitle=x=>x.mixed||!x.from?'Chegada ao '+x.to.site:!x.to?'Saída do '+x.from.site:x.from.site+' → '+x.to.site;
function renderMarket(){
 const box=$('market-list'),note=$('market-status');if(!snapshot||market===null)return;
 if(!market){note.textContent='O Mercado não respondeu. Use “Atualizar dados” para tentar de novo.';return;}
 const limit=iso(new Date(Date.now()-90*864e5)),items=C.marketItems(base,market).sort((a,b)=>b.date.localeCompare(a.date)),late=items.filter(x=>x.missing),open=late.filter(x=>x.date>=limit),older=late.length-open.length,shown=marketAll?items:open;
 $('count-market').hidden=!open.length;$('count-market').textContent=open.length;$('market-missing').setAttribute('aria-pressed',String(!marketAll));$('market-all').setAttribute('aria-pressed',String(marketAll));
 note.textContent=marketAll?'Inclui rumores e o que já está na Liquipedia.':'Fechadas nos últimos 90 dias.'+(older?` ${plural(older,'mais antiga está','mais antigas estão')} em “Todas”.`:'');
 const top=box.scrollTop;
 box.replaceChildren(...(shown.length?shown.map(deal):[h('p',{className:'tr-empty'},'Tudo que foi fechado no Mercado já consta na Liquipedia ou está em “Feitos”.')]));box.scrollTop=top;
}
function deal(x){
 const isOpen=openDeal===x.id,status=!x.sure?{rumor:'Rumor',negociando:'Negociando','falta-anunciar':'Falta anunciar'}[x.status]||x.status:x.missing?'':'Já consta',n=x.sure&&x.missing?x.missing:x.people.length;
 const pid=p=>x.id+'|'+p.name,people=x.people.map(p=>({...p,player:p.player,name:p.player?.name||p.name,raw:p,locked:x.sure&&p.done&&!!x.missing,note:x.sure&&p.done?'já consta':p.note}));
 const head=h('button',{type:'button',className:'tr-deal-head','aria-expanded':String(isOpen),onclick:()=>{openDeal=isOpen?'':x.id;renderMarket();}},logo((x.to||x.from).site),h('span',{},h('strong',{},dealTitle(x)),h('small',{},`${br(x.date)} · ${n===1?people.find(p=>!p.locked)?.name||people[0].name:n+' pessoas'} `,status&&h('span',{className:'tr-tag '+(x.sure?'in':'wait')},status))));
 if(!isOpen)return h('article',{className:'tr-deal'},head);
 const isOn=p=>!unpicked.has(pid(p.raw)),chosen=people.filter(p=>!p.locked&&isOn(p));
 return h('article',{className:'tr-deal is-open'},head,h('div',{className:'tr-deal-body'},pickList(people,isOn,(list,on)=>{for(const p of list)on?unpicked.delete(pid(p.raw)):unpicked.add(pid(p.raw));renderMarket();}),
  h('button',{type:'button',className:'tr-btn is-main',disabled:!chosen.length,onclick:e=>useMarket(x,chosen.map(p=>p.raw),e.currentTarget)},chosen.length?'Montar com '+plural(chosen.length,'pessoa','pessoas'):'Marque alguém')));
}
async function tenures(name,scope){const out=[];try{for(let i=0;i<5;i++){const d=await site('team?name='+encodeURIComponent(name)+'&scope='+scope+'&offset='+out.length);out.push(...d.entries);if(!d.hasMore||!d.entries.length)break;}}catch{}return out;}
async function useMarket(x,people,button){
 button.disabled=true;button.textContent='Montando…';
 const leaving=!x.to,anchor=x.to||x.from,list=await tenures(anchor.site,leaving?'all':'current'),urls=new Map();
 startNew({move:leaving?'leave':'arrive',team:anchor.text,date:x.date||today()});
 for(const p of people){
  const t=C.tenureInfo(x,p.name,list,leaving),url=x.sourceUrl||t.url;if(url)urls.set(url,(urls.get(url)||0)+1);
  const person=makePerson(p.player?.name||p.name,t.lane||p.lane||'',{player:p.player,flag:p.player?'':'br',isNew:!p.player});
  /* O site sabe a origem; só os cards de várias origens dependem do elenco da Liquipedia. */
  if(!leaving&&!x.mixed&&person.move==='arrive'){person.other=x.from?.text||'';person.editedOther=true;person.prevRole='';autofill(person);}
  state.people.push(person);
 }
 const url=[...urls].sort((a,b)=>b[1]-a[1])[0]?.[0];if(url)state.refs=[newRef({url:C.postInfo(url)?.url||url,type:/liquipedia\.net\/freefire\//i.test(url)?'tournament':'web'})];
 renderAll();renderMarket();say('Montado com o Mercado. Confira a data'+(url?' e a fonte.':' e coloque a fonte.'),9000);toBuilder();
}

/* ---------- times ---------- */
const describe=m=>{const side=(t,r,t2)=>[t?.page,r&&`(${r})`,t2&&`+ ${t2.page}`].filter(Boolean).join(' ')||'sem time';return side(m.from,m.role1,m.from2)+' → '+side(m.to,m.role2,m.to2);};
function openTeam(name){const t=base.findTeam(name);if(!t)return;if(shownTeam!==t.page)picked.clear();shownTeam=t.page;seenTeams=[t.page,...seenTeams.filter(n=>n!==t.page)].slice(0,6);renderTeams(true);}
function renderTeams(force){
 const names=[],want=n=>{const t=base.findTeam(n);if(t&&!names.includes(t.page))names.push(t.page);};
 want(state.team);for(const g of C.groupRows(state))for(const k of ['team1','team2','team2_2'])want(g.fields[k]);seenTeams.forEach(want);
 if(!shownTeam&&names.length)shownTeam=names[0];
 swap($('team-chips'),names.slice(0,8).map(n=>h('button',{type:'button','aria-pressed':String(n===shownTeam),onclick:()=>openTeam(n)},n)),force);
 const t=base.findTeam(shownTeam);swap($('panel'),t?teamPanel(t):h('p',{className:'tr-empty'},'Busque um time para ver o elenco e escolher quem sai, chega ou muda de função.'),force);
 /* O estado meio marcado não passa pelo HTML. */
}
function teamPanel(t){
 const list=base.roster(t),inDraft=new Map();
 for(const g of C.groupRows(state))for(const p of g.people){const x=personPlayer(p);if(!x)continue;const into=[g.fields.team2,g.fields.team2_2].some(n=>n&&same(n,t.page)),out=[g.fields.team1,g.fields.team1_2].some(n=>n&&same(n,t.page));if(into||out)inDraft.set(x,into?'in':'out');}
 const item=e=>({id:e.person.page,name:e.person.name,player:e.person,entry:e,note:[e.role,(e.doubt||'desde '+br(e.since)).replace(/(\d{4})-(\d\d)-(\d\d)/,'$3/$2/$1'),inDraft.get(e.person)==='out'&&'sai neste anúncio',e.pending&&'anotado por você'].filter(Boolean).join(' · ')});
 const isOn=x=>picked.has(x.id),setOn=(xs,on)=>{for(const x of xs)on?picked.add(x.id):picked.delete(x.id);renderTeams(true);};
 const group=(title,es)=>{const items=es.map(item);return items.length?[h('h3',{},h('span',{},title),h('span',{},items.length)),pickList(items,isOn,setOn)]:[];};
 const sure=list.filter(e=>!e.doubt&&!e.inactive),doubt=list.filter(e=>e.doubt),chosen=list.filter(e=>picked.has(e.person.page)),gone=[...new Set(t.moves.filter(m=>m.pending&&!t.roster.has(m.person)).map(m=>m.person))];
 const main=!!state.team&&same(state.team,t.page),other=state.team&&!main?state.team:'',apply=move=>useTeam(t,chosen,move);
 return h('div',{className:'tr-team'},h('div',{className:'tr-team-head'},logo(t.emit,true),h('div',{},h('h2',{},t.page),h('p',{},t.last?'Última movimentação em '+br(t.last):'Sem movimentações',' · ',link('abrir página',C.wikiUrl(t.page))))),
  sure.length>1&&h('div',{className:'tr-seg',role:'group','aria-label':'Marcar'},...[['Time todo',sure],['Jogadores',sure.filter(e=>e.lane==='player')],['Comissão',sure.filter(e=>e.lane==='coach'||e.lane==='analyst')]].filter(x=>x[1].length).map(([label,es])=>{const on=es.length===chosen.length&&es.every(e=>picked.has(e.person.page));return h('button',{type:'button','aria-pressed':String(on),onclick:()=>{picked.clear();if(!on)es.forEach(e=>picked.add(e.person.page));renderTeams(true);}},label);})),
  ...group('Jogadores',sure.filter(e=>e.lane==='player')),...group('Comissão técnica',sure.filter(e=>e.lane==='coach'||e.lane==='analyst')),...group('Outros cargos',sure.filter(e=>e.lane==='other')),...group('Inativos',list.filter(e=>e.inactive&&!e.doubt)),
  !list.length&&h('p',{className:'tr-empty'},'Ninguém no elenco pelas transferências registradas.'),
  gone.length>0&&[h('h3',{},h('span',{},'Já saíram'),h('span',{className:'tr-tag mine'},'anotado por você')),h('ul',{className:'tr-log'},...gone.map(p=>h('li',{},flag(p.flag),' '+p.name+' ',text('Histórico',()=>showPlayer(p)))))],
  doubt.length>0&&h('details',{open:doubt.some(e=>picked.has(e.person.page))||$('panel').querySelector('[data-key=doubt]')?.open||false,'data-key':'doubt'},h('summary',{},`Conferir se ainda estão no time (${doubt.length})`),pickList(doubt.map(item),isOn,setOn)),
  t.moves.length>0&&h('details',{open:$('panel').querySelector('[data-key=log]')?.open||false,'data-key':'log'},h('summary',{},'Últimas movimentações'),h('ul',{className:'tr-log'},...t.moves.slice(-12).reverse().map(m=>h('li',{},h('time',{},br(m.date)),h('strong',{},m.name),': '+describe(m),m.pending&&h('span',{className:'tr-tag mine'},'anotado por você'))))),
  chosen.length>0&&h('div',{className:'tr-actions'},h('strong',{},plural(chosen.length,'pessoa marcada','pessoas marcadas')),h('div',{className:'tr-line'},btn(chosen.length>1?'Saíram':'Saiu',()=>apply('leave'),true),other&&btn('Contratar para '+other,()=>apply('arrive')),h('select',{'aria-label':'Outro movimento',onchange:e=>{if(e.target.value)apply(e.target.value);}},h('option',{value:''},'Outro movimento'),...[['role','Mudar função'],['loanOut','Emprestar a outro time'],['loanEnd','Volta de empréstimo'],['inactive','Vai para inativo'],['active','Volta de inativo'],['retire','Aposentadoria']].map(([v,l])=>h('option',{value:v},l))))));
}
function useTeam(t,chosen,move){
 if(move==='arrive'){add(chosen.map(e=>makePerson(e.person.name,e.lane,{player:e.person,move:'arrive'})));}
 else{
  /* Mesmo time: soma ao anúncio aberto. Outro time: começa um novo e deixa o anterior à mão. */
  if(!same(state.team,t.page)||!state.people.length){const keep=state.people.length?{}:{refs:state.refs,date:state.date};startNew({team:t.emit,move,...keep});}
  state.move=move;
  state.people=state.people.filter(p=>!chosen.some(e=>personPlayer(p)===e.person));
  for(const e of chosen){const p=makePerson(e.person.name,e.lane,{player:e.person,move});if(move==='role'){p.prevRole=e.role||'';p.editedPrev=!!e.role;p.lane=e.lane==='coach'?'analyst':'coach';p.role='';editing.add(p.id);}if(move==='loanOut')editing.add(p.id);state.people.push(p);}
  renderAll();
 }
 picked.clear();renderTeams(true);toBuilder();
}
function showPlayer(x){
 const d=$('player-dialog'),now=[...x.teams.values()],src=m=>m.refs.find(r=>/^https?:/.test(r.url))?.url;
 d.replaceChildren(h('div',{className:'tr-head'},h('div',{className:'tr-made-head'},face(x.name,x),h('div',{},h('h2',{id:'player-dialog-title'},flag(x.flag),' '+x.name),h('p',{className:'tr-hint'},link(x.page,C.wikiUrl(x.page))))),text('Fechar',()=>d.close())),
  h('p',{},now.length?'Consta em '+now.map(e=>e.team.page+(e.role?' ('+e.role+')':'')).join(', ')+'.':'Sem time no momento.'),
  x.moves.length?h('ul',{className:'tr-log'},...[...x.moves].reverse().map(m=>h('li',{},h('time',{},br(m.date)),describe(m)+' ',m.pending?h('span',{className:'tr-tag mine'},'anotado por você'):src(m)?link('fonte',src(m)):''))):h('p',{className:'tr-hint'},'Nenhuma transferência registrada.'));
 d.showModal();
}

/* ---------- feitos ---------- */
function keepDone(){
 const code=$('output').value;if(!code)return;const row={id:state.savedId||'a'+Date.now(),team:state.team,date:state.date,move:state.people.every(p=>p.move===state.people[0].move)?state.people[0].move:'',names:state.people.map(p=>p.name).filter(Boolean).join(', '),code};
 const i=done.findIndex(d=>d.id===row.id);if(i>=0)done[i]=row;else done.unshift(row);state.savedId=row.id;save(DONE,done);renderDone();
}
function dropDone(ids){done=done.filter(d=>!ids.includes(d.id));if(ids.includes(state.savedId))delete state.savedId;save(DONE,done);rebuild();}
function renderDone(){
 const info=done.map(d=>[d,C.pendingRows(official,d)]),old=info.filter(([,p])=>snapshot&&p.total&&!p.left);$('count-done').hidden=!done.length;$('count-done').textContent=done.length;
 $('done-actions').replaceChildren(...(done.length>1?[btn('Copiar todos',()=>copyText([...done].sort((a,b)=>b.date.localeCompare(a.date)).map(d=>d.code).join('\n'),'Todos copiados, do mais novo para o mais antigo.'))]:[]),...(old.length?[btn('Tirar os que já estão na Liquipedia',()=>dropDone(old.map(([d])=>d.id)))]:[]));
 $('done-list').replaceChildren(...(info.length?info.map(([d,p])=>h('article',{className:'tr-made'},h('div',{className:'tr-made-head'},logo(d.team||'?'),h('div',{},h('strong',{},d.team||'Sem time'),h('small',{},[br(d.date),C.MOVES.find(m=>m[0]===d.move)?.[1]].filter(Boolean).join(' · ')+' ',snapshot&&p.total&&!p.left&&h('span',{className:'tr-tag in'},'Já na Liquipedia'),d.id===state.savedId&&h('span',{className:'tr-tag mine'},'Aberto')))),h('p',{},d.names),
  h('div',{className:'tr-line'},text('Copiar',()=>copyText(d.code,'Código de '+(d.team||'anúncio')+' copiado.')),text('Abrir',()=>{const r=C.importRows(d.code);if(r){applyImport(r,d.id);toBuilder();}}),text('Desfazer',()=>{dropDone([d.id]);say(`${d.team||'Anúncio'} desfeito. Os elencos voltaram ao que eram.`);})))):[h('p',{className:'tr-empty'},'Nada anotado ainda.')]));
}

/* ---------- saída ---------- */
let sayTimer=0;function say(message,ms=5000){$('copy-status').textContent=message;clearTimeout(sayTimer);sayTimer=setTimeout(()=>{$('copy-status').textContent='';},ms);}
async function copyText(value,message){
 try{await navigator.clipboard.writeText(value);}catch{const t=h('textarea',{value});document.body.append(t);t.select();document.execCommand('copy');t.remove();}
 say(message,9000);
}
function preview(rows){
 const side=(t,r,t2,r2)=>h('div',{},t||(r?'':'Sem time'),r&&h('em',{},r),t2&&h('div',{},t2,r2&&h('em',{},r2)));
 swap($('preview'),rows.length?rows.map(({fields:f,people})=>h('div',{className:'tr-prow'},h('div',{},...people.map(p=>h('div',{},flag(state.noFlags?'':p.flag),' '+p.name))),side(f.team1,f.role1,f.team1_2,f.role1_2),h('span',{'aria-label':'para'},'→'),side(f.team2,f.role2,f.team2_2,f.role2_2))):h('p',{className:'tr-empty'},'Escolha uma movimentação do Mercado, marque alguém em Times ou adicione uma pessoa.'));
}
function update(force){
 const code=C.generate(state),rows=C.groupRows(state);$('output').value=code;$('output').hidden=!code;$('row-count').textContent=rows.length?plural(rows.length,'linha','linhas'):'';$('copy').disabled=$('store').disabled=!code;$('float').hidden=!code;preview(rows);
 swap($('checks'),h('ul',{},...checks().map(([kind,t,action])=>h('li',{className:'is-'+kind},t+' ',action&&text(action[0],action[1])))));
 for(const run of cards.values())run();
 if(tab==='teams')renderTeams(force===true);if(force===true){renderMarket();renderDone();}if(suggested.length)renderSuggestions();
 const q=C.transferPage(state.date||today());$('quarter').href=C.wikiUrl(q.title,'?action=edit');$('quarter').title=q.title;
 document.querySelectorAll('[data-author]').forEach(n=>n.placeholder=state.team||'Nome do time');
 save(DRAFT,{state:{...state,refs:state.refs.map(({note,hide,...r})=>r)},dateTouched,day:today()});
}
const MAIN=['arrive','leave','role'];
function renderMoves(){
 const set=v=>{const old=state.move;state.move=v;for(const p of state.people)if(p.move===old){p.move=v;p.other='';p.editedOther=p.editedPrev=false;autofill(p);}renderMoves();renderPeople();update();},other=!MAIN.includes(state.move);
 keepFocus($('moves'),()=>$('moves').replaceChildren(...MAIN.map(v=>h('button',{type:'button',className:state.move===v?'is-on':'','aria-pressed':String(state.move===v),onclick:()=>set(v)},{arrive:'Chegada',leave:'Saída',role:'Muda função'}[v])),
  h('select',{className:other?'is-on':'','aria-label':'Outros movimentos',onchange:e=>{if(e.target.value)set(e.target.value);}},h('option',{value:'',selected:!other},'Outros'),...C.MOVES.filter(m=>!MAIN.includes(m[0])&&m[0]!=='custom').map(([v,l])=>h('option',{value:v,selected:v===state.move},l)))));
}
function renderTeamLogo(){swap($('team-logo'),logo(state.team||'?',true));}
function renderAll(){$('team').value=state.team;$('date').value=state.date;$('date-est').value=state.date_est||'';$('wholeteam').checked=state.wholeteam;$('no-flags').checked=!!state.noFlags;renderTeamLogo();renderMoves();renderRefs();renderPeople();dateHint();update();}
function setTeam(name){state.team=name;for(const p of state.people)autofill(p);renderTeamLogo();update();}

/* ---------- dados ---------- */
async function api(query){const r=await fetch(API+query,{credentials:'omit',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('http '+r.status);return r.json();}
/* Elencos = Liquipedia + o que foi montado aqui, menos o anúncio que está aberto na tela. */
function rebuild(fresh){
 if(!snapshot)return;const pages={...snapshot.rows,...live};if(fresh||!official.moves.length)official=C.createBase(pages,snapshot);
 const mine=done.filter(d=>d.id!==state.savedId).sort((a,b)=>b.id.localeCompare(a.id)).flatMap(d=>C.pendingRows(official,d).rows.reverse()).reverse();
 base=mine.length?C.createBase({...pages,'9999/9':mine},snapshot):official;for(const p of state.people)autofill(p);renderTeamLogo();renderPeople();update(true);
}
function status(when,failed){const n=official.moves.length.toLocaleString('pt-BR');$('base-status').textContent=when?`${n} movimentações da Liquipedia, atualizadas às ${new Date(when).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}`:failed?`A Liquipedia não respondeu. Usando os dados de ${br(snapshot.generated)}`:'Buscando as transferências mais novas…';}
/* As páginas recentes vêm ao vivo em um pedido só; o resultado vale por 10 minutos. */
async function refresh(force){
 const cached=load(LIVE,null);if(!force&&cached&&cached.from===snapshot.liveFrom&&Date.now()-cached.at<6e5){live=cached.pages;rebuild(true);status(cached.at);return;}
 const button=$('base-refresh');button.disabled=true;
 try{
  const keys=C.transferPages(snapshot.liveFrom,today()).slice(-50);
  const d=await api('action=query&prop=revisions&rvprop=content&rvslots=main&titles='+encodeURIComponent(keys.map(k=>k.title).join('|'))),next={};
  for(const p of d.query.pages)if(p.revisions)next[keys.find(k=>k.title===p.title).key]=C.parseRows(p.revisions[0].slots.main.content);
  if(!Object.keys(next).length)throw Error('sem páginas');
  live=next;const at=Date.now();save(LIVE,{at,from:snapshot.liveFrom,pages:live});rebuild(true);status(at);
 }catch{status(0,true);}
 setTimeout(()=>{button.disabled=false;},4000);
}
/* Escudos e fotos são só enfeite: se falharem, ficam as iniciais. */
async function loadPictures(){
 await Promise.allSettled([fetch('data/team-logo-catalog.json').then(r=>r.json()).then(d=>{for(const l of d.logos)for(const n of [l.name,...l.aliases||[]])if(key(n)&&asset(l.path)&&!logos.has(key(n)))logos.set(key(n),asset(l.path));}),
  site('rosters').then(d=>{for(const row of [...Object.values(d.teams).flatMap(t=>t.list),...(d.free||[]).map(r=>[r[0],r[1],r[2],'',r[3]])]){const u=asset(row[4]);if(u)faces.set(key(row[1]),u);}})]);
 renderTeamLogo();renderPeople();update(true);
}
function applyImport(r,savedId){
 startNew({...r.state,people:r.state.people.map(p=>({...p,id:++uid,editedOther:true,editedPrev:true})),refs:r.state.refs.length?r.state.refs.map(newRef):[newRef()],move:r.state.people[0]?.move==='custom'?'arrive':r.state.people[0]?.move||'arrive'});
 if(savedId)state.savedId=savedId;dateTouched=true;rebuild();renderAll();
}
function reset(keep){startNew({});if(!keep){previous=null;$('undo').hidden=true;}rebuild();renderAll();}

/* ---------- início ---------- */
$('flags').append(...['br','ar','cl','co','mx','pe','ec','uy','py','bo','ve','cr','do','gt','sv','hn','us','pt','es','fr','th','vn','id','my','sg','ph','tw','in','bd','np','pk','ma','dz','tn','eg','sa','iq','ae','kw','tr','ru'].map(f=>h('option',{value:f},country(f))));
$('roles').append(...C.ROLES.map(r=>h('option',{value:r})));$('add-lane').append(...C.LANES.map(([v,l])=>h('option',{value:v},v==='player'?'Jogador':v==='other'?'Outro cargo':l)));
combo($('team'),{search:q=>base.searchTeams(q),option:teamOption,pick:t=>{const v=C.teamText(t,$('team').value);$('team').value=v;setTeam(v);}});
$('team').addEventListener('input',()=>{state.team=$('team').value;update();});$('team').addEventListener('change',()=>setTeam($('team').value.trim()));
combo($('panel-search'),{search:q=>base.searchTeams(q),option:teamOption,pick:t=>{$('panel-search').value='';openTeam(t.page);}});
const addNames=value=>{$('add-person').value='';add(value.split(/[,;\n]+/).map(s=>s.trim()).filter(Boolean).map(n=>makePerson(n,$('add-lane').value)));};
combo($('add-person'),{search:q=>{if(/[,;]/.test(q)||!q.trim())return [];const found=base.searchPlayers(q,8).map(p=>({player:p}));return found.some(x=>x.player.name.toLowerCase()===q.trim().toLowerCase())?found:[...found.slice(0,7),{text:q.trim()}];},
 option:x=>x.player?playerOption(x.player):[h('span',{},`Adicionar “${x.text}”`),h('small',{},'nome novo')],
 pick:x=>{$('add-person').value='';add(x.player?makePerson(x.player.name,$('add-lane').value,{player:x.player}):makePerson(x.text,$('add-lane').value,{isNew:true}));},free:addNames});
$('add-person').addEventListener('paste',e=>{const t=e.clipboardData?.getData('text')||'';if(/[,;\n]/.test(t)){e.preventDefault();addNames(t);}});
for(const t of TABS){$('tab-'+t).addEventListener('click',()=>showTab(t));$('tab-'+t).addEventListener('keydown',e=>{const step={ArrowRight:1,ArrowLeft:-1}[e.key];if(step){e.preventDefault();showTab(TABS[(TABS.indexOf(t)+step+3)%3],true);}});}
$('date').addEventListener('input',()=>{state.date=$('date').value;dateTouched=state.date!==today();update();dateHint();});
$('date-est').addEventListener('input',()=>{state.date_est=$('date-est').value;update();});
$('wholeteam').addEventListener('change',e=>{state.wholeteam=e.target.checked;update();});$('no-flags').addEventListener('change',e=>{state.noFlags=e.target.checked;update();});
$('ref-add').addEventListener('click',()=>{state.refs.push(newRef());renderRefs();update();});
$('post-toggle').addEventListener('click',()=>{const box=$('post-box');box.hidden=!box.hidden;$('post-toggle').setAttribute('aria-expanded',String(!box.hidden));if(!box.hidden)$('post-text').focus();});
$('post-text').addEventListener('input',e=>{const body=e.target.value,r=state.refs.find(x=>x.type==='web');if(r&&(!r.title||r.fromText)){r.title=C.postTitle(body);r.fromText=true;renderRefs();}suggest(body);update();});
$('copy').addEventListener('click',()=>{keepDone();copyText($('output').value,'Copiado e anotado em “Feitos”. Cole logo abaixo de {{Transfer Start}}.');});
$('store').addEventListener('click',()=>{keepDone();reset();say('Guardado em “Feitos”. Pode montar o próximo.');});
$('market-missing').addEventListener('click',()=>{marketAll=false;renderMarket();});$('market-all').addEventListener('click',()=>{marketAll=true;renderMarket();});
$('undo').addEventListener('click',()=>{if(!previous)return;const old=JSON.parse(previous);previous=null;state=old.state;dateTouched=old.dateTouched;$('undo').hidden=true;suggested=[];renderSuggestions();rebuild();renderAll();});
$('clear-all').addEventListener('click',()=>{const had=state.people.length;reset(true);if(had)say('Anúncio limpo. Use “Voltar ao anterior” para recuperar.');});
$('base-refresh').addEventListener('click',()=>{if(snapshot)refresh(true);loadMarket();});
$('import-open').addEventListener('click',()=>$('import-dialog').showModal());$('import-close').addEventListener('click',()=>$('import-dialog').close());
$('import-run').addEventListener('click',()=>{const r=C.importRows($('import-code').value);if(!r){$('import-note').textContent='Não encontrei nenhuma {{Transfer Row}} nesse código.';return;}applyImport(r);$('import-dialog').close();$('import-code').value='';
 say([plural(r.used,'linha importada.','linhas importadas.'),r.skipped?`${r.skipped} ficaram de fora por terem outra data ou fonte.`:'',r.unknown.length?'Campos não mantidos: '+r.unknown.join(', ')+'.':''].filter(Boolean).join(' '),9000);});
for(const id of ['player-dialog','import-dialog'])$(id).addEventListener('click',e=>{if(e.target===$(id))$(id).close();});
/* A data acompanha o dia atual enquanto não for escolhida outra. */
const keepToday=()=>{if(!dateTouched&&state.date!==today()){state.date=today();$('date').value=state.date;update();}};addEventListener('focus',keepToday);document.addEventListener('visibilitychange',keepToday);
/* Outra aba do navegador pode ter mudado os feitos. */
addEventListener('storage',e=>{if(e.key===DONE){done=load(DONE,[]);rebuild();}});
const draft=load(DRAFT,null);if(draft?.state?.people){state={...blank(),...draft.state};state.people.forEach(p=>{p.id=++uid;});if(state.savedId&&!done.some(d=>d.id===state.savedId))delete state.savedId;dateTouched=!!draft.dateTouched&&draft.day===today();if(!dateTouched)state.date=today();}
save(DONE,done);renderAll();renderDone();loadPictures();
try{loadMarket();const r=await fetch('data/transfer-row-base.json?v=20270102');if(!r.ok)throw 0;snapshot=await r.json();snapshot.rows=C.unpackPages(snapshot);rebuild(true);status();await refresh(false);}
catch{$('base-status').textContent='Não consegui carregar a lista de times. Recarregue a página para tentar de novo.';}
