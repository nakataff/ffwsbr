// Tela de admin-transfer-row.html. Regras e geração ficam em transfer-row-core.mjs.
import * as C from './transfer-row-core.mjs?v=20270102-mercado1';
const SITE='https://cff-camp-notifications.nakataffb4.workers.dev/careers/';
const DRAFT='cff_transfer_row_draft_v1',BATCH='cff_transfer_row_batch_v1',LIVE='cff_transfer_row_live_v1',API='https://liquipedia.net/freefire/api.php?origin=*&format=json&formatversion=2&';
const $=id=>document.getElementById(id);
const h=(tag,props={},...kids)=>{const n=document.createElement(tag);for(const [k,v] of Object.entries(props)){if(v===undefined||v===false||v===null)continue;if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else if(k in n&&k!=='list'&&typeof v!=='string'||k==='value'||k==='textContent'||k==='className')n[k]=v;else n.setAttribute(k,v===true?'':v);}n.append(...kids.flat().filter(x=>x||x===0));return n;};
const pad=n=>String(n).padStart(2,'0'),iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`,today=()=>iso(new Date()),br=d=>d?d.split('-').reverse().join('/'):'sem data';
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d;}catch{return d;}},save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch{}};
const newRef=(d={})=>({type:'web',url:'',title:'',trans_title:'',language:'',author:'',credit:'author',...d});
const blank=()=>({date:today(),date_est:'',team:'',move:'arrive',wholeteam:false,noFlags:false,people:[],refs:[newRef()]});
let state=blank(),base=C.createBase({}),snapshot=null,live={},pinned=[],dateTouched=false,batch=load(BATCH,[]),suggested=[],uid=0,market=null,marketAll=false,previous=null;
const checkedTeams=new Map();
const countries=new Intl.DisplayNames(['pt-BR'],{type:'region'}),country=f=>{try{return f?countries.of((f==='uk'?'gb':f).toUpperCase()):'';}catch{return f;}};
const flag=f=>h('span',{className:'tr-flag',title:country(f)||'Sem bandeira'},f||'?');
const same=(a,b)=>{const x=base.findTeam(a),y=base.findTeam(b);return x&&y?x===y:C.norm(a)===C.norm(b);};
const link=(text,href)=>h('a',{href,target:'_blank',rel:'noopener noreferrer'},text);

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
const teamOption=t=>[h('span',{},t.emit),h('small',{},t.roster.size?t.roster.size+' no elenco':'sem elenco')];
const playerOption=p=>{const e=base.current(p);return [flag(p.flag),h('span',{},p.name),h('small',{},[e?e.team.page+(e.role?' · '+e.role:''):'sem time',p.page!==C.pageName(p.name)?' · '+p.page:''].join(''))];};
function teamInput(value,set,props={}){
 const input=h('input',{autocomplete:'off',spellcheck:'false',value:value||'',...props});
 const wrap=h('div',{className:'tr-combo'},input);
 combo(input,{search:q=>base.searchTeams(q,8),option:teamOption,pick:t=>{const text=C.teamText(t,input.value);input.value=text;set(text,true);}});
 input.addEventListener('input',()=>set(input.value,false));input.addEventListener('change',()=>set(input.value,true));
 return wrap;
}

/* ---------- pessoas ---------- */
const moveUsesOther={arrive:'Vem de',leave:'Vai para',loan:'Time dono do contrato',loanOut:'Emprestado para',loanEnd:'Estava emprestado em'};
/* Time parado há mais de um ano e meio provavelmente acabou: vira aviso, não preenchimento. */
const recent=()=>{const d=new Date();d.setMonth(d.getMonth()-18);return iso(d);};
/* Time atual e função antiga, tirados da base, a menos que já tenham sido editados à mão. */
function autofill(p){
 const player=personPlayer(p);if(!player)return;
 const here=[...player.teams.values()].find(e=>same(e.team.page,state.team)),now=base.current(player),e=p.move==='arrive'||p.move==='loan'?(now&&now.team.last>=recent()&&!same(now.team.page,state.team)?now:null):here;
 if(!p.editedOther&&['arrive','loan','loanEnd'].includes(p.move)){
  const other=p.move==='loanEnd'?[...player.teams.values()].find(x=>!same(x.team.page,state.team)):e;p.other=other?.team.emit||'';
 }
 if(!p.editedPrev&&p.move!=='custom'){
  const src=p.move==='arrive'||p.move==='loan'?[...player.teams.values()].find(x=>same(x.team.page,p.other)):here,role=src?.role||'';
  p.prevRole=src&&(p.move==='arrive'||p.move==='loan'||p.move==='role'||p.move==='leave'||p.move==='retire'||p.move==='loanOut')&&!/^(loan)$/i.test(role)?role.replace(/^./,c=>c.toUpperCase()):'';
 }
}
const personPlayer=p=>p.name?base.findPlayer(p.name,p.link,p.link?'':p.flagFromUser?p.flag:''):null;
function makePerson(name,lane,{player,flag:f='',move,isNew}={}){
 name=name.replace(/^@/,'').trim();player=player||(isNew?null:base.findPlayer(name,'',f));
 const p={id:++uid,name:player?.name||name,link:player?base.linkFor(player.name,player):'',flag:player?.flag||f,lane,role:lane==='other'?'Manager':'',move:move||state.move,other:'',prevRole:''};
 const here=player&&[...player.teams.values()].find(e=>same(e.team.page,state.team));if(p.move==='arrive'&&here&&here.lane!==lane)p.move='role';
 if(lane==='other'&&player){const e=base.current(player);if(e&&e.lane==='other')p.role=e.role;}
 if(p.move==='custom')p.fields=C.personFields({...p,move:'arrive'},state.team);
 autofill(p);return p;
}
function add(people){for(const p of [].concat(people)){if(state.people.some(x=>x.lane===p.lane&&C.norm(x.name)===C.norm(p.name)&&x.link===p.link))continue;state.people.push(p);}renderPeople();update();}
const cards=new Map();
function renderPeople(){
 cards.clear();for(const [lane] of C.LANES)keepFocus($('cards-'+lane),()=>$('cards-'+lane).replaceChildren(...state.people.filter(p=>p.lane===lane).map(personCard)));
}
function buildLanes(){
 $('lanes').replaceChildren(...C.LANES.map(([lane,label])=>{
  const input=h('input',{id:'add-'+lane,autocomplete:'off',spellcheck:'false',placeholder:lane==='player'?'Adicionar jogador':lane==='other'?'Adicionar manager, streamer, CEO…':'Adicionar '+label.toLowerCase()});
  const addNames=text=>{const names=text.split(/[,;\n]+/).map(s=>s.trim()).filter(Boolean);input.value='';add(names.map(n=>makePerson(n,lane)));};
  const row=h('div',{className:'tr-lane-head'},h('label',{for:'add-'+lane},label),h('div',{className:'tr-combo'},input));
  combo(input,{search:q=>{if(/[,;]/.test(q)||!q.trim())return [];const found=base.searchPlayers(q,8).map(p=>({player:p}));return found.some(x=>x.player.name.toLowerCase()===q.trim().toLowerCase())?found:[...found.slice(0,7),{text:q.trim()}];},
   option:x=>x.player?playerOption(x.player):[h('span',{},`Adicionar “${x.text}”`),h('small',{},'nome novo')],
   pick:x=>{input.value='';add(x.player?makePerson(x.player.name,lane,{player:x.player}):makePerson(x.text,lane,{isNew:true}));},free:addNames});
  input.addEventListener('paste',e=>{const t=e.clipboardData?.getData('text')||'';if(/[,;\n]/.test(t)){e.preventDefault();addNames(t);}});
  return h('div',{className:'tr-lane'},row,h('div',{id:'cards-'+lane}));
 }));
}
function field(label,control,cls=''){const el=control.matches?.('.tr-combo')?control.firstElementChild:control;el.id=el.id||'f-'+(++uid);return h('div',{className:'tr-field '+cls},h('label',{for:el.id},label),control);}
const syncCard=p=>cards.get(p)?.();
function personCard(p){
 const redraw=()=>{renderPeople();update();},note=h('div',{className:'tr-person-note','data-note':p.id});
 const name=h('input',{value:p.name,autocomplete:'off',spellcheck:'false',oninput:e=>{p.name=e.target.value;update();}});
 const wrap=h('div',{className:'tr-combo'},name);
 combo(name,{search:q=>base.searchPlayers(q,7),option:playerOption,pick:x=>{p.name=x.name;p.link=base.linkFor(x.name,x);p.flag=x.flag;p.editedOther=p.editedPrev=false;autofill(p);redraw();}});
 const move=h('select',{onchange:e=>{if(e.target.value==='custom')p.fields=C.personFields(p,state.team);p.move=e.target.value;p.other='';p.editedOther=p.editedPrev=false;autofill(p);redraw();}},...C.MOVES.map(([v,l])=>h('option',{value:v,selected:v===p.move},l)));
 const kids=[field('Nome',wrap),field('Band.',h('input',{value:p.flag,list:'flags',maxlength:'4',spellcheck:'false',oninput:e=>{p.flag=e.target.value.trim().toLowerCase();p.flagFromUser=true;update();}})),field('Movimento',move)];
 if(p.move==='custom')kids.push(h('div',{className:'tr-custom'},...C.FIELDS.map(k=>field(k,k.startsWith('team')?teamInput(p.fields?.[k],v=>{(p.fields??={})[k]=v;update();}):h('input',{value:p.fields?.[k]||'',list:'roles',oninput:e=>{(p.fields??={})[k]=e.target.value;update();}})))));
 else{
  const other=moveUsesOther[p.move]?teamInput(p.other,(v,done)=>{p.other=v;p.editedOther=true;if(done){autofill(p);syncCard(p);}update();},{placeholder:p.move==='leave'?'Vazio = sem time':'Vazio = estava sem time'}):h('input',{disabled:true,value:'Mesmo time'});
  kids.push(field(moveUsesOther[p.move]||'Outro time',other));
  const roleNow=p.lane==='other'&&p.move!=='leave'&&p.move!=='retire';
  const role=h('input',{value:roleNow?p.role:p.prevRole,list:'roles',placeholder:p.lane==='player'?'Jogador':p.move==='leave'?C.LANES.find(l=>l[0]===p.lane)[2]:'',oninput:e=>{if(roleNow)p.role=e.target.value;else{p.prevRole=e.target.value;p.editedPrev=true;}update();}});
  kids.push(field(roleNow?'Cargo':'Função antes',role));
  cards.set(p,()=>{if(moveUsesOther[p.move])other.firstElementChild.value=p.other;if(!roleNow)role.value=p.prevRole;});
 }
 kids.push(h('button',{type:'button',className:'tr-remove','aria-label':'Remover '+p.name,title:'Remover',onclick:()=>{state.people=state.people.filter(x=>x!==p);redraw();}},'×'),note);
 return h('div',{className:'tr-person'},...kids);
}
function personNotes(){
 for(const p of state.people){const n=document.querySelector(`[data-note="${p.id}"]`);if(!n)continue;
  const x=personPlayer(p),e=x&&base.current(x),twins=p.link?[]:base.namesakes(p.name).filter(y=>y!==x&&y.last&&(!p.flag||!y.flag||y.flag===p.flag));
  const linkInput=()=>{const v=h('input',{value:p.link,placeholder:'Nome da página, ex.: JOKER (Chilean Player)','aria-label':'Link da página de '+p.name,oninput:ev=>{p.link=ev.target.value;refreshOutput();},onchange:()=>{n.replaceChildren();update();}});n.replaceChildren(v);v.focus();};
  const mover=h('select',{'aria-label':'Função de '+p.name,onchange:ev=>{p.lane=ev.target.value;p.role=p.lane==='other'?'Manager':'';p.editedPrev=false;if(p.move==='arrive'&&x&&[...x.teams.values()].some(e=>same(e.team.page,state.team)&&e.lane!==p.lane))p.move='role';autofill(p);renderPeople();update();}},...C.LANES.map(([v,l])=>h('option',{value:v,selected:v===p.lane},l)));
  swap(n,[x?h('button',{type:'button',onclick:()=>showPlayer(x)},e?`Hoje: ${e.team.page}${e.role?' ('+e.role+')':''} desde ${br(e.since)}`:'Hoje: sem time. Ver histórico'):h('span',{},'Sem registro na Liquipedia'),
   p.link&&h('span',{},'Página: '+p.link),h('button',{type:'button',onclick:linkInput},p.link?'Trocar página':'Definir página'),
   ...twins.slice(0,3).map(t=>h('button',{type:'button',onclick:()=>{p.name=t.name;p.link=base.linkFor(t.name,t);p.flag=t.flag;p.editedOther=p.editedPrev=false;autofill(p);renderPeople();update();}},`É o ${t.page} (${(t.flag||'?').toUpperCase()})?`)),mover]);
 }
}

/* ---------- fontes ---------- */
function renderRefs(){keepFocus($('refs'),drawRefs);}
function drawRefs(){
 $('refs').replaceChildren(...state.refs.map((r,i)=>{
  const note=h('p',{className:'tr-note',role:'status'}),url=h('input',{type:'url',value:r.url,placeholder:r.type==='tournament'?'Página do campeonato na Liquipedia':'Link do X, Instagram ou Facebook','aria-label':'Link da fonte',disabled:r.type==='inside'});
  const set=(k,el)=>{el.addEventListener('input',()=>{r[k]=el.value;update();});return el;};
  url.addEventListener('input',()=>{r.url=url.value.trim();update();dateHint();});
  url.addEventListener('change',()=>{const info=C.postInfo(r.url);if(info){r.url=url.value=info.url;update();if(info.site==='x'&&!r.title)pull(r,note);}});
  url.addEventListener('paste',()=>setTimeout(()=>url.dispatchEvent(new Event('change'))));
  const top=h('div',{className:'tr-ref-top'},h('select',{'aria-label':'Tipo da fonte',onchange:e=>{r.type=e.target.value;renderRefs();update();}},...[['web','Post ou site'],['tournament','Campeonato'],['inside','Fonte interna'],['contract','Base de contratos']].map(([v,l])=>h('option',{value:v,selected:v===r.type},l))),url,
   h('div',{className:'tr-line'},r.type==='web'&&h('button',{type:'button',className:'tr-small',onclick:()=>pull(r,note)},'Puxar texto do X'),state.refs.length>1&&h('button',{type:'button',className:'tr-remove','aria-label':'Remover fonte',onclick:()=>{state.refs.splice(i,1);renderRefs();update();}},'×')));
  if(r.type!=='web')return h('div',{className:'tr-ref'},top);
  const lang=h('select',{},...C.LANGUAGES.map(([v,l])=>h('option',{value:v,selected:v===r.language},l)));if(r.language&&!C.LANGUAGES.some(l=>l[0]===r.language))lang.append(h('option',{value:r.language,selected:true},r.language));
  lang.addEventListener('change',()=>{r.language=lang.value;update();});
  const credit=h('select',{'aria-label':'Campo do crédito',onchange:e=>{r.credit=e.target.value;update();}},...['author','publisher'].map(v=>h('option',{value:v,selected:v===r.credit},v)));
  return h('div',{className:'tr-ref'},top,note,h('div',{className:'tr-ref-more'},field('Título (texto do post)',set('title',h('input',{value:r.title}))),field('Tradução para o inglês',set('trans_title',h('input',{value:r.trans_title}))),field('Idioma do post',lang),
   h('div',{className:'tr-field'},h('span',{},'Quem publicou'),h('div',{className:'tr-credit-row'},credit,set('author',h('input',{value:r.author,placeholder:state.team||'Nome do time','aria-label':'Quem publicou','data-author':'1'}))))));
 }));
}
async function pull(r,note){
 const info=C.postInfo(r.url);if(info?.site!=='x'){note.textContent='Só dá para puxar o texto de posts do X. Para os outros, use “Colar o texto do post”.';return;}
 note.textContent='Buscando o post…';
 try{
  const res=await fetch('https://api.fxtwitter.com/2/status/'+info.id+'?lang=en',{credentials:'omit',signal:AbortSignal.timeout(15000)}),post=(await res.json()).status;if(!res.ok||!post?.text)throw 0;
  usePost(r,post.text,post.lang,post.translation?.text);r.pulled=true;renderRefs();update();
  const n=$('refs').children[state.refs.indexOf(r)]?.querySelector('.tr-note');if(n)n.textContent='Texto puxado de @'+(post.author?.screen_name||info.user)+'. Confira o título e a tradução.';
 }catch{note.textContent='Não consegui ler esse post agora. Preencha o título à mão ou tente de novo.';}
}
function usePost(r,text,lang,translation){
 r.title=C.postTitle(text);const english=!lang||lang==='en';r.language=C.languageFor(lang);r.trans_title=english?'':C.postTitle(translation||'');suggest(text);
}
function guessTeam(text){/* Nome curto demais casaria com qualquer palavra. */const info=C.postInfo(state.refs[0]?.url);for(const q of [info?.user,info?.user?.replace(/(esports?|gaming|team|gg|ff|br|oficial|official)$/i,'')])if(q&&q.length>1){const t=base.findTeam(q)||[...base.teams.values()].find(t=>[...t.aliases].some(a=>a.replace(/[^a-z0-9]/g,'')===C.norm(q).replace(/[^a-z0-9]/g,'')));if(t)return t;}return null;}
function suggest(text){
 if(!state.team){const t=guessTeam(text);if(t){state.team=t.emit;$('team').value=t.emit;}}
 suggested=C.peopleInText(text).map(s=>{let player=base.findPlayer(s.name,'',s.flag),sure=!!player&&(!s.flag||player.flag===s.flag||!player.flag);if(!sure){const near=s.name.length>3?base.searchPlayers(s.name,4,s.flag).filter(p=>p.flag===s.flag):[];player=near[0]||null;}
  const lane=s.lane||(player?base.lastLane(player):'player');return {...s,player,sure,lane};});
 renderSuggestions();
}
function renderSuggestions(){
 const box=$('suggestions');box.hidden=!suggested.length;if(!suggested.length)return;
 const has=s=>state.people.some(p=>C.norm(p.name)===C.norm(s.player?.name||s.name)||s.player&&personPlayer(p)===s.player),put=list=>add(list.filter(s=>!has(s)).map(s=>s.player?makePerson(s.player.name,s.lane,{player:s.player}):makePerson(s.name,s.lane,{flag:s.flag})));
 if(suggested.every(has)){box.replaceChildren(h('p',{className:'tr-note'},`Os ${suggested.length} nomes achados no post já estão no anúncio.`));return;}
 box.replaceChildren(h('strong',{},'Nomes que achei no post'),h('ul',{},...suggested.map(s=>{const e=s.player&&base.current(s.player),done=has(s);
  return h('li',{className:done?'is-added':''},h('span',{},flag(s.flag),' '+s.name,s.player&&!s.sure?h('b',{},' → '+s.player.name+'? confira'):'',h('small',{className:'admin-muted'},s.player?' · '+(e?e.team.page+(e.role?' ('+e.role+')':''):'sem time'):' · sem registro')),
   h('select',{'aria-label':'Função de '+s.name,onchange:ev=>{s.lane=ev.target.value;}},...C.LANES.map(([v,l])=>h('option',{value:v,selected:v===s.lane},l))),h('button',{type:'button',className:'tr-small',disabled:done,onclick:()=>{put([s]);}},done?'Adicionado':'Adicionar'));})),
  h('button',{type:'button',className:'admin-btn admin-btn-primary',onclick:()=>put(suggested)},'Adicionar todos'));
}
function dateHint(){
 const box=$('date-hint'),d=state.refs.map(r=>C.postInfo(r.url)?.date).find(Boolean),value=d&&iso(d);
 box.replaceChildren(...(value&&value!==state.date?[h('span',{},'O post é de '+br(value)+'.'),h('button',{type:'button',className:'tr-small',onclick:()=>{state.date=value;dateTouched=true;$('date').value=value;update();dateHint();}},'Usar essa data')]:[]));
}

/* ---------- conferência ---------- */
function checks(){
 const out=[],warn=(t,action)=>out.push(['warn',t,action]),info=t=>out.push(['info',t]);if(!state.people.length)return out;
 if(!state.team.trim()&&state.people.some(p=>p.move!=='custom'))warn('Falta o time do anúncio.');
 if(!state.date)warn('Falta a data.');
 if(!state.refs.some(r=>C.refCode(r)))warn('Falta a fonte.');
 const groups=C.groupRows(state),names=new Set(groups.flatMap(g=>['team1','team2','team1_2','team2_2'].map(k=>g.fields[k]).filter(Boolean)));
 if(snapshot)for(const n of names)if(!base.findTeam(n)){const seen=checkedTeams.get(C.norm(n));
  if(seen==='missing')warn(`“${n}” não existe como time na Liquipedia. A linha vai dar erro até criarem a predefinição do time.`);
  else if(seen!=='ok')warn(`“${n}” não está na lista de times.`,['Conferir na Liquipedia',()=>checkTeam(n)]);}
 const fresh=[],urls=new Set(state.refs.map(r=>r.url).filter(Boolean)),used=new Set(),seen=new Set();
 for(const g of groups)for(const p of g.people){
  const x=personPlayer(p),key=p.link||p.name;if(seen.has(key))warn(p.name+' aparece mais de uma vez.');seen.add(key);if(!x){fresh.push(p.name);continue;}let known=false;
  for(const m of x.moves){const dup=(g.fields.team2?m.to&&same(m.to.page,g.fields.team2):!m.to&&m.from&&same(m.from.page,g.fields.team1))&&Math.abs(new Date(m.date)-new Date(state.date))<45*864e5;if(dup){used.add(`${p.name} (${br(m.date)})`);known=true;}}
  if(known)continue;
  const from=g.fields.team1,here=[...x.teams.values()],now=base.current(x);
  if(from&&!here.some(e=>same(e.team.page,from)))warn(`${p.name} não consta no elenco de ${from}${now?', e sim em '+now.team.page:''}.`);
  else if(!from&&now&&p.move==='arrive'&&!same(now.team.page,state.team))warn(`${p.name} ainda consta em ${now.team.page}.`,['Usar como time de saída',()=>{p.other=now.team.emit;p.editedOther=false;p.editedPrev=false;autofill(p);renderPeople();update();},p.id]);
  if(p.move==='arrive'&&here.some(e=>same(e.team.page,state.team)))warn(`${p.name} já consta no ${state.team}. Se mudou de função, troque o movimento para “Troca de função”.`);
 }
 if(snapshot&&fresh.length)info('Sem registro na Liquipedia: '+fresh.join(', ')+'. Confira a grafia e a bandeira.');
 if(used.size)warn('Já registrado na Liquipedia: '+[...used].join(', ')+'.');
 else if(urls.size&&base.moves.some(m=>m.refs.some(r=>urls.has(r.url))))info('Esse post já é fonte de outra linha na Liquipedia.');
 if(!out.length)out.push(['good','Tudo certo com os times e os elencos atuais.']);
 return out;
}
async function checkTeam(name){
 try{const d=await api('action=expandtemplates&prop=wikitext&text='+encodeURIComponent(`{{#teampage:${name.replace(/[{}|]/g,'')}}}`));checkedTeams.set(C.norm(name),/class="error"|class=.?"?error/.test(d.expandtemplates.wikitext)?'missing':'ok');}catch{$('copy-status').textContent='A Liquipedia não respondeu. Tente de novo em alguns segundos.';}
 update();
}

/* ---------- Mercado da Central ---------- */
async function site(path){const r=await fetch(SITE+path,{credentials:'omit',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('http '+r.status);return r.json();}
async function loadMarket(){
 try{const out=[];for(let offset=0;offset<500;){const d=await site('market?limit=100&offset='+offset);if(!d.ok)throw 0;out.push(...d.entries);offset+=d.entries.length;if(!d.hasMore||!d.entries.length)break;}market=out;}catch{market=market||false;}
 renderMarket();
}
function renderMarket(){
 const box=$('market-list'),note=$('market-status');if(!snapshot||market===null)return;
 if(!market){note.textContent='O Mercado não respondeu. Clique em “Atualizar” para tentar de novo.';return;}
 const items=C.marketItems(base,market).sort((a,b)=>b.date.localeCompare(a.date)),limit=iso(new Date(Date.now()-90*864e5)),late=items.filter(x=>x.missing),open=late.filter(x=>x.date>=limit),older=late.length-open.length,shown=marketAll?items:open,n=open.reduce((s,x)=>s+x.missing,0);
 note.textContent=n?`${n} ${n>1?'movimentações faltam':'movimentação falta'} na Liquipedia, em ${open.length} ${open.length>1?'anúncios':'anúncio'} dos últimos 90 dias.`:'Tudo que foi fechado nos últimos 90 dias já consta na Liquipedia.';if(older)note.textContent+=` Há ${older} ${older>1?'cards mais antigos':'card mais antigo'} para conferir em “Mostrar todas”.`;
 $('market-all').setAttribute('aria-pressed',String(marketAll));
 box.replaceChildren(...shown.map(x=>h('li',{},h('div',{className:'tr-market-head'},h('time',{},br(x.date)),h('strong',{},(x.mixed?'Várias origens':x.from?.site||'Sem time')+' → '+(x.to?.site||'Sem time')),!x.sure&&h('span',{className:'tr-tag wait'},{rumor:'Rumor',negociando:'Negociando','falta-anunciar':'Falta anunciar'}[x.status]||x.status),x.sure&&!x.missing&&h('span',{className:'tr-tag in'},'Já consta')),
  h('p',{},...x.people.flatMap((p,i)=>[i?', ':'',h('span',{className:p.done?'is-done':'',title:p.done?'Já consta na Liquipedia':p.note||'Falta na Liquipedia'},p.player?.name||p.name,p.note&&x.sure?h('small',{},' ('+p.note+')'):'')])),
  (x.missing||!x.sure)&&h('button',{type:'button',className:'tr-small',onclick:e=>useMarket(x,e.currentTarget)},x.missing&&x.missing<x.people.length?'Usar os que faltam':'Usar'))));
}
async function tenures(name,scope){const out=[];try{for(let i=0;i<5;i++){const d=await site('team?name='+encodeURIComponent(name)+'&scope='+scope+'&offset='+out.length);out.push(...d.entries);if(!d.hasMore||!d.entries.length)break;}}catch{}return out;}
async function useMarket(x,btn){
 btn.disabled=true;btn.textContent='Montando…';
 const leaving=!x.to,anchor=x.to||x.from,list=await tenures(anchor.site,leaving?'all':'current'),urls=new Map();
 if(state.people.length)previous=JSON.stringify({state,dateTouched});
 state={...blank(),noFlags:state.noFlags,move:leaving?'leave':'arrive',team:anchor.text,date:x.date||today()};dateTouched=state.date!==today();suggested=[];$('post-text').value='';
 for(const p of x.people){
  const t=C.tenureInfo(x,p.name,list,leaving),url=x.sourceUrl||t.url;if(url)urls.set(url,(urls.get(url)||0)+1);if(x.sure&&p.done)continue;
  const lane=t.lane||p.lane||(p.player?base.lastLane(p.player):'player'),person=makePerson(p.player?.name||p.name,lane,{player:p.player,flag:p.player?'':'br',isNew:!p.player});
  /* O site sabe a origem; só os cards de várias origens dependem do elenco da Liquipedia. */
  if(!leaving&&!x.mixed&&person.move==='arrive'&&!(x.from===null&&person.other&&same(person.other,anchor.text))){person.other=x.from?.text||'';person.editedOther=true;person.prevRole='';autofill(person);}
  state.people.push(person);
 }
 const url=[...urls].sort((a,b)=>b[1]-a[1])[0]?.[0];if(url)state.refs=[newRef({url:C.postInfo(url)?.url||url,type:/liquipedia\.net\/freefire\//i.test(url)?'tournament':'web'})];
 renderSuggestions();renderAll();renderMarket();$('undo').hidden=!previous;
 const note=$('copy-status');note.textContent='Montado com o Mercado. Confira a data'+(url?' e a fonte.':' e coloque a fonte.');
 $('people').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
}

/* ---------- saída ---------- */
function refreshOutput(){
 const code=C.generate(state),rows=C.groupRows(state);$('output').value=code;$('row-count').textContent=rows.length?rows.length+(rows.length>1?' linhas':' linha'):'';$('copy').disabled=$('store').disabled=!code;
 return rows;
}
function preview(rows){
 if(!rows.length){swap($('preview'),h('p',{className:'admin-muted'},'Adicione uma pessoa para gerar o código.'));return;}
 const cell=(t,r,t2,r2)=>h('td',{},t||(r?'':'Sem time'),r&&h('em',{},r),t2&&h('div',{},t2,r2&&h('em',{},r2)));
 swap($('preview'),h('table',{},h('thead',{},h('tr',{},...['Data','Nome','De','Para'].map(t=>h('th',{scope:'col'},t)))),h('tbody',{},...rows.map(({fields:f,people})=>h('tr',{},h('td',{},state.date),h('td',{},...people.map(p=>h('div',{},flag(state.noFlags?'':p.flag),' '+p.name))),cell(f.team1,f.role1,f.team1_2,f.role1_2),cell(f.team2,f.role2,f.team2_2,f.role2_2))))));
}
function update(force){
 const rows=refreshOutput();preview(rows);
 swap($('checks'),h('ul',{},...checks().map(([kind,text,action])=>h('li',{className:'is-'+kind},text+' ',action&&h('button',{type:'button',className:'tr-link','data-for':action[2],onclick:action[1]},action[0])))));
 personNotes();renderPanels(rows,force===true);if(force===true)renderMarket();if(suggested.length)renderSuggestions();
 const q=C.quarterPage(state.date||today());$('quarter').href=C.wikiUrl(q.title,'?action=edit');$('quarter').title=q.title;
 document.querySelectorAll('[data-author]').forEach(n=>n.placeholder=state.team||'Nome do time');
 save(DRAFT,{state,dateTouched,day:today()});
}
function renderMoves(){$('moves').replaceChildren(...C.MOVES.filter(m=>m[0]!=='custom').map(([v,l])=>h('button',{type:'button',className:'tr-small','aria-pressed':String(state.move===v),onclick:()=>{const old=state.move;state.move=v;for(const p of state.people)if(p.move===old){p.move=v;p.other='';p.editedOther=p.editedPrev=false;autofill(p);}renderMoves();renderPeople();update();}},l)));}
function renderAll(){$('team').value=state.team;$('date').value=state.date;$('date-est').value=state.date_est||'';$('wholeteam').checked=state.wholeteam;$('no-flags').checked=!!state.noFlags;renderMoves();renderRefs();renderPeople();dateHint();update();}
function setTeam(name){state.team=name;for(const p of state.people){autofill(p);syncCard(p);}update();}

/* ---------- painéis ---------- */
const describe=m=>{const side=(t,r,t2,r2)=>[t?.page,r&&`(${r})`,t2&&`+ ${t2.page}`].filter(Boolean).join(' ')||'sem time';return side(m.from,m.role1,m.from2)+' → '+side(m.to,m.role2,m.to2);};
function renderPanels(rows,force){
 const wanted=[],want=n=>{const t=base.findTeam(n);if(t&&!wanted.includes(t))wanted.push(t);};
 want(state.team);for(const g of rows)for(const k of ['team1','team2','team2_2'])want(g.fields[k]);pinned.forEach(want);
 const open=new Set([...document.querySelectorAll('#panels details[open]')].map(d=>d.dataset.key));
 swap($('panels'),(wanted.length?wanted.map(t=>panel(t,rows,open)):[h('p',{className:'admin-muted'},'Escolha o time do anúncio ou pesquise um time para ver o elenco.')]),force);
}
function panel(t,rows,open){
 const main=!!state.team&&same(state.team,t.page),moving=new Map();
 for(const g of rows)for(const p of g.people){const x=personPlayer(p),into=[g.fields.team2,g.fields.team2_2].some(n=>n&&same(n,t.page)),out=[g.fields.team1,g.fields.team1_2].some(n=>n&&same(n,t.page));if(into||out)moving.set(x||p,{p,into,out,role:g.fields.role2});}
 const list=base.roster(t),inRoster=new Set(list.map(e=>e.person));
 const quick=(e,move,label)=>h('button',{type:'button',className:'tr-small',onclick:()=>{if(move==='arrive')add(makePerson(e.person.name,e.lane,{player:e.person,move}));else{const p=makePerson(e.person.name,e.lane,{player:e.person,move});if(move==='role')p.lane=e.lane==='coach'?'analyst':'coach';autofill(p);add(p);}}},label);
 const item=e=>{const m=moving.get(e.person);return h('li',{className:m&&m.out&&!m.into?'is-out':''},flag(e.person.flag),h('button',{type:'button',className:'tr-link',onclick:()=>showPlayer(e.person)},e.person.name),h('small',{},[e.role,e.doubt.replace(/(\d{4})-(\d\d)-(\d\d)/,'$3/$2/$1')||('desde '+br(e.since))].filter(Boolean).join(' · ')),
   m?h('span',{className:'tr-tag '+(m.into?'in':'out')},m.into?(m.out?'Muda de função':'Já consta'):'Sai'):main?[quick(e,'leave','Saiu'),quick(e,'role','Mudar função')]:state.team?quick(e,'arrive','Contratado'):'');};
 const group=(title,items)=>items.length?[h('h4',{},`${title} (${items.length})`),h('ul',{},...items.map(item))]:[];
 const sure=list.filter(e=>!e.doubt&&!e.inactive),news=[...moving].filter(([x,m])=>m.into&&!inRoster.has(x)),key=t.page;
 return h('article',{className:'tr-panel'+(main?' is-main':'')},h('div',{className:'tr-head'},h('div',{},h('h3',{},t.page),h('p',{className:'tr-panel-links'},link('Página',C.wikiUrl(t.page)),link('Editar',C.wikiUrl(t.page,'?action=edit')),h('span',{className:'admin-muted'},t.last?'última movimentação em '+br(t.last):'sem movimentações'))),
   h('div',{className:'tr-line'},!main&&h('button',{type:'button',className:'tr-small',onclick:()=>{$('team').value=t.emit;setTeam(t.emit);}},'Usar no anúncio'),pinned.includes(t.emit)&&h('button',{type:'button',className:'tr-remove','aria-label':'Fechar painel de '+t.page,onclick:()=>{pinned=pinned.filter(n=>n!==t.emit);update();}},'×'))),
  news.length?[h('h4',{},`Entram neste anúncio (${news.length})`),h('ul',{},...news.map(([,m])=>h('li',{},flag(m.p.flag),h('strong',{},m.p.name),h('small',{},m.role||''),h('span',{className:'tr-tag in'},'Entra'))))]:'',
  ...group('Jogadores',sure.filter(e=>e.lane==='player')),...group('Comissão técnica',sure.filter(e=>e.lane==='coach'||e.lane==='analyst')),...group('Outros cargos',sure.filter(e=>e.lane==='other')),...group('Inativos',list.filter(e=>e.inactive&&!e.doubt)),...group('Conferir',list.filter(e=>e.doubt)),
  !list.length&&!news.length?h('p',{className:'admin-muted'},'Ninguém no elenco pelas transferências registradas.'):'',
  t.moves.length?h('details',{'data-key':key,open:open.has(key)},h('summary',{},'Últimas movimentações'),h('ul',{className:'tr-moves-list'},...t.moves.slice(-12).reverse().map(m=>h('li',{},h('time',{},br(m.date)),h('strong',{},m.name),': '+describe(m))))):'');
}
function showPlayer(x){
 const d=$('player-dialog'),now=[...x.teams.values()];
 d.replaceChildren(h('div',{className:'tr-head'},h('div',{},h('h2',{id:'player-dialog-title'},flag(x.flag),' '+x.name),h('p',{className:'tr-panel-links'},link('Página na Liquipedia',C.wikiUrl(x.page)),x.page!==x.name&&h('span',{className:'admin-muted'},x.page))),h('button',{type:'button',className:'tr-small',onclick:()=>d.close()},'Fechar')),
  h('p',{},now.length?'Consta em '+now.map(e=>e.team.page+(e.role?' ('+e.role+')':'')).join(', ')+'.':'Sem time no momento.'),
  x.moves.length?h('ul',{className:'tr-moves-list'},...[...x.moves].reverse().map(m=>h('li',{},h('time',{},br(m.date)),describe(m),m.refs.find(r=>/^https?:/.test(r.url))?h('span',{},' · ',link('fonte',m.refs.find(r=>/^https?:/.test(r.url)).url)):''))):h('p',{className:'admin-muted'},'Nenhuma transferência registrada.'));
 d.showModal();
}

/* ---------- dados ---------- */
async function api(query){const r=await fetch(API+query,{credentials:'omit',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('http '+r.status);return r.json();}
function rebuild(){if(!snapshot)return;base=C.createBase({...snapshot.rows,...live},snapshot);for(const p of state.people)autofill(p);renderPeople();update(true);}
function status(when,failed){const n=base.moves.length.toLocaleString('pt-BR'),t=[...base.teams.values()].length.toLocaleString('pt-BR');$('base-status').textContent=`${t} times e ${n} movimentações. `+(when?`Atualizado com a Liquipedia às ${new Date(when).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}.`:failed?`A Liquipedia não respondeu: usando os dados de ${br(snapshot.generated)}.`:'Buscando as transferências mais novas…');}
/* Os trimestres recentes vêm ao vivo em um pedido só; o resultado vale por 10 minutos. */
async function refresh(force){
 const cached=load(LIVE,null);if(!force&&cached&&cached.from===snapshot.liveFrom&&Date.now()-cached.at<6e5){live=cached.pages;rebuild();status(cached.at);return;}
 const btn=$('base-refresh');btn.disabled=true;
 try{
  const keys=[],[y,q]=snapshot.liveFrom.split('/').map(Number),now=C.quarterPage(today()).key;for(let a=y,b=q;keys.length<40;b++){if(b>4){a++;b=1;}keys.push(C.quarterPage(a+'-'+(b*3)));if(keys.at(-1).key>=now)break;}
  const d=await api('action=query&prop=revisions&rvprop=content&rvslots=main&titles='+encodeURIComponent(keys.slice(-50).map(k=>k.title).join('|'))),next={};
  for(const p of d.query.pages)if(p.revisions)next[keys.find(k=>k.title===p.title).key]=C.parseRows(p.revisions[0].slots.main.content);
  if(!Object.keys(next).length)throw Error('sem páginas');
  live=next;const at=Date.now();save(LIVE,{at,from:snapshot.liveFrom,pages:live});rebuild();status(at);
 }catch{status(0,true);}
 setTimeout(()=>{btn.disabled=false;},4000);
}
async function copyText(text,message){
 try{await navigator.clipboard.writeText(text);}catch{const t=h('textarea',{value:text});document.body.append(t);t.select();document.execCommand('copy');t.remove();}
 $('copy-status').textContent=message;setTimeout(()=>{if($('copy-status').textContent===message)$('copy-status').textContent='';},4000);
}
function renderBatch(){$('batch').hidden=!batch.length;$('batch-list').replaceChildren(...batch.map((b,i)=>h('div',{},h('span',{},`${b.team||'Sem time'} · ${br(b.date)} · ${b.names}`),h('span',{className:'tr-line'},h('button',{type:'button',className:'tr-small',onclick:()=>copyText(b.code,'Código de '+(b.team||'anúncio')+' copiado.')},'Copiar'),h('button',{type:'button',className:'tr-small',onclick:()=>{const r=C.importRows(b.code);if(r)applyImport(r);}},'Abrir'),h('button',{type:'button',className:'tr-small is-danger',onclick:()=>{batch.splice(i,1);save(BATCH,batch);renderBatch();}},'Apagar')))));}
function undo(){if(!previous)return;const old=JSON.parse(previous);previous=null;state=old.state;dateTouched=old.dateTouched;$('undo').hidden=true;suggested=[];renderSuggestions();renderAll();}
function applyImport(r){
 state={...blank(),...r.state,people:r.state.people.map(p=>({...p,id:++uid,editedOther:true,editedPrev:true})),refs:r.state.refs.length?r.state.refs.map(newRef):[newRef()]};state.move=state.people[0]?.move==='custom'?'arrive':state.people[0]?.move||'arrive';dateTouched=true;suggested=[];renderSuggestions();renderAll();
}
function reset(){state={...blank(),move:state.move,noFlags:state.noFlags};dateTouched=false;suggested=[];$('post-text').value='';renderSuggestions();renderAll();}

/* ---------- início ---------- */
$('flags').append(...['br','ar','cl','co','mx','pe','ec','uy','py','bo','ve','cr','do','gt','sv','hn','us','pt','es','fr','th','vn','id','my','sg','ph','tw','in','bd','np','pk','ma','dz','tn','eg','sa','iq','ae','kw','tr','ru'].map(f=>h('option',{value:f},country(f))));
$('roles').append(...C.ROLES.map(r=>h('option',{value:r})));
combo($('team'),{search:q=>base.searchTeams(q),option:teamOption,pick:t=>{const text=C.teamText(t,$('team').value);$('team').value=text;setTeam(text);}});
$('team').addEventListener('input',()=>{state.team=$('team').value;update();});$('team').addEventListener('change',()=>setTeam($('team').value.trim()));
combo($('panel-search'),{search:q=>base.searchTeams(q),option:teamOption,pick:t=>{$('panel-search').value='';if(!pinned.includes(t.emit))pinned.unshift(t.emit);update();}});
$('date').addEventListener('input',()=>{state.date=$('date').value;dateTouched=state.date!==today();update();dateHint();});
$('date-est').addEventListener('input',()=>{state.date_est=$('date-est').value;update();});
$('wholeteam').addEventListener('change',e=>{state.wholeteam=e.target.checked;update();});$('no-flags').addEventListener('change',e=>{state.noFlags=e.target.checked;update();});
$('ref-add').addEventListener('click',()=>{state.refs.push(newRef());renderRefs();update();});
$('post-toggle').addEventListener('click',()=>{const box=$('post-box');box.hidden=!box.hidden;$('post-toggle').setAttribute('aria-expanded',String(!box.hidden));if(!box.hidden)$('post-text').focus();});
$('post-text').addEventListener('input',e=>{const text=e.target.value,r=state.refs.find(x=>x.type==='web');if(r&&(!r.title||r.fromText)){r.title=C.postTitle(text);r.fromText=true;renderRefs();}suggest(text);update();});
$('copy').addEventListener('click',()=>copyText($('output').value,'Código copiado. Cole logo abaixo de {{Transfer Start}}, com os mais novos no topo.'));
$('store').addEventListener('click',()=>{batch.push({team:state.team,date:state.date,names:state.people.map(p=>p.name).filter(Boolean).join(', '),code:$('output').value});save(BATCH,batch);renderBatch();reset();$('copy-status').textContent='Guardado. Pode montar o próximo.';});
$('batch-copy').addEventListener('click',()=>copyText([...batch].sort((a,b)=>b.date.localeCompare(a.date)).map(b=>b.code).join('\n'),'Todos copiados, do mais novo para o mais antigo.'));
$('batch-clear').addEventListener('click',()=>{if($('batch-clear').dataset.sure){batch=[];save(BATCH,batch);renderBatch();}else{$('batch-clear').dataset.sure='1';$('batch-clear').textContent='Apagar mesmo?';}setTimeout(()=>{delete $('batch-clear').dataset.sure;$('batch-clear').textContent='Apagar todos';},4000);});
$('import-open').addEventListener('click',()=>{$('import-card').hidden=false;$('import-code').focus();});$('import-close').addEventListener('click',()=>{$('import-card').hidden=true;});
$('import-run').addEventListener('click',()=>{const r=C.importRows($('import-code').value);if(!r){$('import-card').querySelector('p').textContent='Não encontrei nenhuma {{Transfer Row}} nesse código.';return;}applyImport(r);$('import-card').hidden=true;$('import-code').value='';
 $('copy-status').textContent=[`${r.used} linha(s) importada(s).`,r.skipped?`${r.skipped} ficaram de fora por terem outra data ou fonte.`:'',r.unknown.length?'Campos não mantidos: '+r.unknown.join(', ')+'.':''].filter(Boolean).join(' ');});
$('market-all').addEventListener('click',()=>{marketAll=!marketAll;renderMarket();});$('market-refresh').addEventListener('click',async e=>{e.currentTarget.disabled=true;const b=$('market-refresh');await loadMarket();b.disabled=false;});$('undo').addEventListener('click',undo);
$('clear-all').addEventListener('click',reset);$('base-refresh').addEventListener('click',()=>refresh(true));
$('player-dialog').addEventListener('click',e=>{if(e.target===$('player-dialog'))$('player-dialog').close();});
/* A data acompanha o dia atual enquanto não for escolhida outra. */
const keepToday=()=>{if(!dateTouched&&state.date!==today()){state.date=today();$('date').value=state.date;update();}};addEventListener('focus',keepToday);document.addEventListener('visibilitychange',keepToday);
const draft=load(DRAFT,null);if(draft?.state?.people){state={...blank(),...draft.state};state.people.forEach(p=>{p.id=++uid;});dateTouched=!!draft.dateTouched&&draft.day===today();if(!dateTouched)state.date=today();}
buildLanes();renderBatch();renderAll();
try{loadMarket();const r=await fetch('data/transfer-row-base.json?v=20270102');if(!r.ok)throw 0;snapshot=await r.json();snapshot.rows=C.unpackPages(snapshot);rebuild();status();await refresh(false);}
catch{$('base-status').textContent='Não consegui carregar a lista de times. O gerador funciona, mas sem sugestões. Recarregue a página para tentar de novo.';}
