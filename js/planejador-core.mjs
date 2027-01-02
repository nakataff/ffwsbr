// Regras do planejador de elencos, sem tela: números, plano, movimentações, link e arquivos.
export const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export const uid=()=>Math.random().toString(36).slice(2,9);

/* kind: in = está (ou vai estar) no time; maybe = ainda não fechou; out = saiu. */
export const STATUS={
 fica:{label:'No elenco',color:'#2fbf71',kind:'in'},
 renovou:{label:'Renovou',color:'#4b9dff',kind:'in'},
 chegou:{label:'Chegou',color:'#19c9c0',kind:'in',move:'in'},
 acertado:{label:'Falta anunciar',color:'#a48bff',kind:'in',move:'in'},
 negociando:{label:'Negociando',color:'#f2c230',kind:'maybe',move:'talk'},
 rumor:{label:'Rumor',color:'#ff9a3d',kind:'maybe',move:'talk'},
 emprestado:{label:'Emprestado',color:'#f27ab8',kind:'in',move:'in'},
 sai:{label:'Pode sair',color:'#ff7566',kind:'in',move:'talk'},
 saiu:{label:'Saiu',color:'#e0434f',kind:'out',move:'out'},
 indef:{label:'A definir',color:'#93a1b5',kind:'in'}
};
export const ROLES=[
 {id:'RUSH',name:'Rush',n:2,staff:false},{id:'BOMBA',name:'Bomba',n:1,staff:false},{id:'SUP',name:'Sup',n:1,staff:false},{id:'RESERVA',name:'Reserva',n:1,staff:false},
 {id:'COACH',name:'Coach',n:1,staff:true},{id:'ANALISTA',name:'Analista',n:1,staff:true},{id:'MANAGER',name:'Manager',n:1,staff:true}
];
export const CHANCE={baixa:'Chance baixa',media:'Chance média',alta:'Chance alta'};

/* ---------- números ---------- */
// Cada linha: abates, quedas, dano, quedas com dano, assistências, quedas com assistências, abates do time, próprios nas mesmas quedas.
const per=(a,b)=>b>0?a/b:null;
export const METRICS={
 kq:{label:'Abates por queda',short:'abates/queda',digits:2,value:r=>per(r[0],r[1])},
 k:{label:'Abates',short:'abates',digits:0,value:r=>r[1]?r[0]:null},
 q:{label:'Quedas',short:'quedas',digits:0,value:r=>r[1]||null},
 dq:{label:'Dano por queda',short:'dano/queda',digits:0,value:r=>per(r[2],r[3])},
 d:{label:'Dano',short:'dano',digits:0,value:r=>r[3]?r[2]:null},
 aq:{label:'Assistências por queda',short:'assist./queda',digits:2,value:r=>per(r[4],r[5])},
 a:{label:'Assistências',short:'assist.',digits:0,value:r=>r[5]?r[4]:null},
 share:{label:'Participação nos abates do time',short:'dos abates do time',digits:1,unit:'%',value:r=>r[6]?100*r[7]/r[6]:null}
};
export const DEFAULT_FILTER={years:[2026],comps:[],phase:'all',metrics:['kq','k','q','dq'],rumors:false};
export function format(key,v){if(v===null||v===undefined||!Number.isFinite(v))return '–';const m=METRICS[key];return v.toLocaleString('pt-BR',{minimumFractionDigits:m.digits&&key!=='share'?m.digits:0,maximumFractionDigits:m.digits})+(m.unit||'');}
export function compsFor(comps,f){return comps.filter(c=>(!f.years.length||f.years.includes(c.year))&&(!f.comps.length||f.comps.includes(c.id))&&(f.phase!=='final'||c.final));}
export function statRow(person,comps,f){
 const out=[0,0,0,0,0,0,0,0];if(!person?.s)return out;
 for(const c of compsFor(comps,f)){const r=person.s[c.id]?.[f.phase==='final'?1:0];if(r)for(let i=0;i<r.length;i++)out[i]+=r[i];}
 return out;
}
export const addRows=rows=>rows.reduce((a,r)=>a.map((v,i)=>v+r[i]),[0,0,0,0,0,0,0,0]);

/* ---------- plano ---------- */
const clip=(v,n)=>typeof v==='string'?v.slice(0,n):'';
const hex=v=>/^#[0-9a-f]{6}$/i.test(v)?v.toLowerCase():'';
// Só caminhos do próprio site, https ou imagem embutida pequena.
export function safeImage(v){
 v=typeof v==='string'?v.trim():'';if(!v||v.length>120000)return '';
 if(/^data:image\/(?:png|webp|jpeg);base64,[a-z0-9+/=]+$/i.test(v))return v;
 if(/^https:\/\/[^\s"'<>\\]+$/i.test(v))return v;
 return /^\/(?!\/)[^"'<>\\:]+\.(?:webp|png|jpe?g)(?:#[\d._]+)?$/i.test(v)&&!v.includes('..')?v:'';
}
export const safeLink=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}};
export const newPlan=(name='Meu planejamento')=>({v:1,id:uid(),name,by:'',at:Date.now(),roles:ROLES.map(r=>({...r,on:true})),teams:[]});
export const newTeam=(name,logo='',color='#232c3f')=>({id:uid(),name,logo,color,note:'',extra:{},people:[]});
export const newPerson=(name,role,st='fica',more={})=>({u:uid(),name,role,st,...more});
export function normalize(raw){
 if(!raw||typeof raw!=='object'||!Array.isArray(raw.teams))throw Error('Este arquivo não é um planejamento.');
 const plan=newPlan(clip(raw.name,60)||'Planejamento');plan.id=/^[a-z0-9]{1,20}$/.test(raw.id)?raw.id:uid();plan.by=clip(raw.by,40);plan.fx=(Array.isArray(raw.fx)?raw.fx:[]).filter(x=>/^[\w-]{1,40}$/.test(x)).slice(0,50);plan.at=Number(raw.at)||Date.now();plan.auto=cleanAuto(raw.auto);
 const roles=(Array.isArray(raw.roles)?raw.roles:[]).slice(0,MAX_ROLES).filter(r=>r&&/^[A-Z0-9_]{1,20}$/.test(r.id)).map(r=>({id:r.id,name:clip(r.name,18)||r.id,n:Math.max(0,Math.min(8,Number(r.n)||0)),staff:!!r.staff,...(r.bench&&!r.staff?{bench:true}:{}),on:r.on!==false}));
 if(roles.length)plan.roles=roles.filter((r,i)=>roles.findIndex(x=>x.id===r.id)===i);
 const known=new Set(plan.roles.map(r=>r.id)),seen=new Set;
 const id=v=>{let k=/^[a-z0-9]{1,20}$/.test(v)?v:uid();while(seen.has(k))k=uid();seen.add(k);return k;};
 plan.teams=raw.teams.slice(0,60).filter(t=>t&&typeof t==='object').map(t=>({id:id(t.id),name:clip(t.name,40)||'Time',logo:safeImage(t.logo),color:hex(t.color)||'#232c3f',note:clip(t.note,600),
  extra:Object.fromEntries(Object.entries(t.extra||{}).filter(([k,v])=>known.has(k)&&Number.isInteger(v)&&Math.abs(v)<=8)),
  people:(Array.isArray(t.people)?t.people:[]).slice(0,40).filter(p=>p&&typeof p==='object').map(p=>{
   const o={u:id(p.u),name:clip(p.name,40)||'?',role:known.has(p.role)?p.role:plan.roles[0].id,st:Object.hasOwn(STATUS,p.st)?p.st:'indef'};
   if(typeof p.p==='string'&&/^[\w.-]{1,80}$/.test(p.p))o.p=p.p;
   if(p.cap)o.cap=1;if(p.rq)o.rq=1;if(p.side)o.side=1;
   for(const [k,n] of [['from',40],['to',40],['until',20],['note',300]])if(clip(p[k],n))o[k]=clip(p[k],n);
   if(Object.hasOwn(CHANCE,p.chance))o.chance=p.chance;const src=safeLink(p.src);if(src)o.src=src.slice(0,300);const ph=safeImage(p.photo);if(ph)o.photo=ph;
   return o;})}));
 return plan;
}
// Última situação que veio do cadastro e do mercado, por time e pessoa: [situação, de, para].
const cleanAuto=v=>v&&typeof v==='object'?Object.fromEntries(Object.entries(v).slice(0,80).filter(([k,t])=>/^[a-z0-9]{1,40}$/.test(k)&&t&&typeof t==='object').map(([k,t])=>[k,Object.fromEntries(Object.entries(t).slice(0,80).filter(([id,s])=>/^[\w.-]{1,80}$/.test(id)&&Array.isArray(s)&&Object.hasOwn(STATUS,s[0])).map(([id,s])=>[id,[s[0],clip(s[1],40),clip(s[2],40)]]))])):{};
export const isOut=p=>STATUS[p.st].kind==='out';
export const inRole=(team,role)=>team.people.filter(p=>p.role===role&&!isOut(p));
export const outs=team=>team.people.filter(isOut);
export const activeRoles=plan=>plan.roles.filter(r=>r.on);
/* Como um time aparece. A parte principal nunca passa de 4 jogadores: quem está certo e não coube
   vai para a Reserva; rumor e negociação só ocupam vaga aberta, o resto fica na parte de rumores. */
export const MAIN=4,MAX_ROLES=16;
export const part=r=>r.staff?'staff':r.id==='RESERVA'||r.bench?'bench':'line';
const ORDER=['line','bench','staff'];
const maybe=p=>STATUS[p.st].kind==='maybe';
export function layout(plan,team){
 const roles=activeRoles(plan).sort((a,b)=>ORDER.indexOf(part(a))-ORDER.indexOf(part(b))),seats={},lists={},over=[],rumors=[];
 const sure=Object.fromEntries(roles.map(r=>[r.id,inRole(team,r.id).filter(p=>!maybe(p))]));
 for(const r of roles)seats[r.id]=Math.max(0,r.n+(team.extra[r.id]||0));
 const line=roles.filter(r=>part(r)==='line'),total=()=>line.reduce((n,r)=>n+seats[r.id],0);
 // Passou de 4: fecha primeiro a vaga que está sobrando.
 while(total()>MAIN){const free=r=>seats[r.id]?seats[r.id]-sure[r.id].length:-99;seats[line.reduce((a,b)=>free(b)>=free(a)?b:a).id]--;}
 for(const r of line){lists[r.id]=sure[r.id].slice(0,seats[r.id]);over.push(...sure[r.id].slice(seats[r.id]));}
 if(over.length&&!roles.some(r=>r.id==='RESERVA')){roles.splice(line.length,0,{...(plan.roles.find(r=>r.id==='RESERVA')||{id:'RESERVA',name:'Reserva',staff:false}),n:0});sure.RESERVA=[];seats.RESERVA=0;}
 for(const r of roles)if(part(r)!=='line'){lists[r.id]=r.id==='RESERVA'?[...sure[r.id],...over]:sure[r.id];seats[r.id]=Math.max(seats[r.id],lists[r.id].length);}
 for(const p of team.people){if(!maybe(p)||!lists[p.role])continue;if(!p.side&&!p.rq&&lists[p.role].length<seats[p.role])lists[p.role]=[...lists[p.role],p];else rumors.push(p);}
 return {roles,seats,lists,rumors,main:total()};
}
// Situações que aparecem quando a parte de rumores ou a de saídas está escondida. Rumor que ocupa vaga continua à vista.
export const shownStatus=(plan,teams,{out=true,rumor=true}={})=>new Set(teams.flatMap(t=>{const side=rumor?[]:layout(plan,t).rumors;return t.people.filter(p=>(out||!isOut(p))&&!side.includes(p)).map(p=>p.st);}));
// Onde a pessoa aparece: uma função, _RUMOR, _OUT ou nada (função desligada).
export function place(plan,team,p){if(isOut(p))return '_OUT';const l=layout(plan,team);return l.rumors.includes(p)?'_RUMOR':l.roles.find(r=>l.lists[r.id].includes(p))?.id||'';}
export const lineFree=plan=>MAIN-activeRoles(plan).filter(r=>part(r)==='line').reduce((n,r)=>n+r.n,0);
/* ---------- funções (linhas da planilha), valem para todos os times ---------- */
export const ownRoleId=id=>!ROLES.some(r=>r.id===id);
const seatsIn=(plan,id)=>Math.max(0,...plan.teams.map(t=>layout(plan,t).lists[id]?.length||0));
// Cria ao lado de `near`. Na parte principal cheia, a vaga sai da função `from`. Devolve a função ou null se não couber.
export function addRole(plan,{name,group='line',near='',after=true,from=''}){
 name=clip(name,18).trim();if(!name||plan.roles.length>=MAX_ROLES)return null;
 if(group==='line'&&lineFree(plan)<1){const r=activeRoles(plan).find(r=>r.id===from&&part(r)==='line'&&r.n>0);if(!r)return null;r.n--;}
 const role={id:'F'+uid().toUpperCase(),name,n:1,staff:group==='staff',...(group==='bench'?{bench:true}:{}),on:true},i=plan.roles.findIndex(r=>r.id===near&&part(r)===group);
 plan.roles.splice(i<0?plan.roles.length:i+(after?1:0),0,role);return role;
}
/* Tira a função da planilha. Com `to`, as pessoas mudam de função; sem `to`, somem junto. As funções do site só
   ficam escondidas, para o cadastro continuar encaixando as pessoas nelas quando voltarem. */
export function removeRole(plan,id,to=''){
 const role=plan.roles.find(r=>r.id===id);if(!role)return;
 const people=plan.teams.flatMap(t=>t.people.filter(p=>p.role===id));if(to)for(const p of people)p.role=to;
 if(ownRoleId(id)&&(to||!people.length)){plan.roles=plan.roles.filter(r=>r!==role);for(const t of plan.teams)delete t.extra[id];}else role.on=false;
}
// Volta a mostrar; se a parte principal encheu nesse meio tempo, entra só com as vagas que cabem.
export function showRole(plan,id){const r=plan.roles.find(r=>r.id===id),free=lineFree(plan);if(part(r)==='line'){if(free<1)return false;r.n=Math.min(Math.max(1,r.n),free);}r.on=true;return true;}
const peer=(plan,id,d)=>{const r=plan.roles.find(r=>r.id===id),l=activeRoles(plan).filter(x=>part(x)===part(r));return l[l.indexOf(r)+d];};
export const canMoveRole=(plan,id,d)=>!!peer(plan,id,d);
export function moveRole(plan,id,d){const other=peer(plan,id,d);if(!other)return;const a=plan.roles.findIndex(r=>r.id===id),b=plan.roles.indexOf(other);[plan.roles[a],plan.roles[b]]=[plan.roles[b],plan.roles[a]];}
// Uma linha a mais ou a menos. Reserva e comissão já crescem com quem está nelas: a linha nova vem depois dessas.
export function roleSeats(plan,id,d){
 const r=plan.roles.find(r=>r.id===id);if(d<0){if(r.n<2)return false;r.n--;return true;}
 if(part(r)==='line'?lineFree(plan)<1:r.n>=8)return false;
 r.n=part(r)==='line'?r.n+1:Math.min(8,Math.max(r.n,seatsIn(plan,id))+1);return true;
}
export const sameTeam=(a,b)=>!!norm(a)&&norm(a)===norm(b);

/* Elenco do cadastro -> pessoas do time, já distribuídas por função. */
const STAFF={head_coach:'COACH',coach:'COACH',assistant_coach:'COACH',analyst:'ANALISTA',manager:'MANAGER'};
export function fromRoster(plan,roster,people){
 const has=id=>plan.roles.some(r=>r.id===id),out=[],line=plan.roles.filter(r=>part(r)==='line'),count=id=>out.filter(p=>p.role===id).length;
 const fallback=has('RESERVA')?'RESERVA':line[0]?.id||plan.roles[0].id,weight=id=>{const s=people.get(id)?.s||{};return Object.entries(s).reduce((n,[k,r])=>n+(/2026/.test(k)?r[0][1]:0),0);};
 const players=roster.filter(e=>e[2]==='player'&&e[3]!=='left').sort((a,b)=>(a[3]==='substitute')-(b[3]==='substitute')||weight(b[0])-weight(a[0])),unknown=[];
 for(const [id,name,,state] of players){
  const role=people.get(id)?.r,slot=line.find(r=>r.id===role),p=newPerson(name,role,state==='loan'?'emprestado':'fica',{p:id});
  if(state==='substitute'){p.role=fallback;out.push(p);}else if(slot&&count(role)<slot.n)out.push(p);else unknown.push(p);
 }
 for(const p of unknown){const free=line.find(r=>count(r.id)<r.n);p.role=free?free.id:fallback;if(free||!people.get(p.p)?.r)p.rq=1;out.push(p);}
 for(const [id,name,r] of roster)if(r!=='player'){const role=STAFF[r]||'COACH';out.push(newPerson(name,has(role)?role:fallback,'fica',{p:id}));}
 for(const [id,name,,state] of roster)if(state==='left'){const r=people.get(id)?.r;out.push(newPerson(name,has(r)?r:fallback,'saiu',{p:id}));}
 return out;
}
export const samePerson=(a,b)=>a.p&&b.p?a.p===b.p:norm(a.name)===norm(b.name);
/* Quando alguém entra num time, o time de onde ele vem acompanha: saiu se está certo, "pode sair" se é conversa. */
export function syncOrigin(plan,team,entry){
 const kind=STATUS[entry.st];if(kind.move!=='in'&&!['rumor','negociando'].includes(entry.st))return null;
 for(const other of plan.teams){if(other===team)continue;const p=other.people.find(x=>samePerson(x,entry)&&!isOut(x)&&!STATUS[x.st].move);
  if(p){p.st=kind.move==='in'?'saiu':'sai';p.to=team.name;entry.from||=other.name;return other;}}
 return null;
}
export function duplicates(plan){
 const seen=new Map,out=[];
 for(const t of plan.teams)for(const p of t.people)if(STATUS[p.st].kind==='in'&&p.st!=='sai'){const k=p.p||norm(p.name),old=seen.get(k);if(old&&old!==t)out.push({name:p.name,teams:[old.name,t.name]});else seen.set(k,t);}
 return out;
}
export function moves(plan,teamId=''){
 const out={in:[],out:[],talk:[]};
 for(const t of plan.teams)if(!teamId||t.id===teamId)for(const p of t.people){const m=STATUS[p.st].move;if(m)out[m].push({team:t,p});}
 // A mesma conversa aparece uma vez só: vale o lado de quem pode receber.
 out.talk=out.talk.filter(x=>x.p.st!=='sai'||!out.talk.some(y=>y.p.st!=='sai'&&samePerson(x.p,y.p)));
 return out;
}
// Antes: quem já era do time. Agora: quem fica ou chega (e os rumores, se pedido).
export function compare(list,rumors){
 return {before:list.filter(p=>['fica','renovou','sai','saiu','indef'].includes(p.st)),now:list.filter(p=>STATUS[p.st].kind==='in'||rumors&&STATUS[p.st].kind==='maybe')};
}
/* Mercado da Bala do site -> movimentações recentes nos times do plano. */
export function applyMarket(plan,entries,people,since){
 const byName=new Map;for(const p of people.values())for(const n of [p.n,...(p.a||[])].map(norm))byName.set(n,byName.has(n)&&byName.get(n)!==p?null:p);
 const find=n=>plan.teams.find(t=>sameTeam(t.name,n)),MAP={rumor:'rumor',negociando:'negociando','falta-anunciar':'acertado','contrato-renovado':'renovou',fechado:'chegou'};let changed=0;
 const date=e=>String(e.atualizacao||'').split('/').reverse().join('-');
 // A lista vem do mais novo para o mais antigo: no mesmo dia, vale essa ordem. Time igual na origem e no destino só vale como renovação.
 const rows=entries.filter(e=>MAP[e.status]&&date(e)>=since&&(e.status==='contrato-renovado'||!sameTeam(e.timeOrigem,e.timeDestino))).reverse().sort((a,b)=>date(a)<date(b)?-1:date(a)>date(b)?1:0);
 for(const e of rows)for(const raw of String(e.jogador||'').split(',').map(s=>s.trim()).filter(Boolean)){
  // Conversa antiga não vale mais se depois a pessoa fechou com alguém.
  if(STATUS[MAP[e.status]].kind==='maybe'&&rows.slice(rows.indexOf(e)+1).some(x=>x.status==='fechado'&&x.timeDestino&&String(x.jogador).split(',').some(n=>norm(n)===norm(raw))))continue;
  const person=(e.personId&&people.get(e.personId))||byName.get(norm(raw)),entry={name:person?.n||raw,...(person?{p:person.i}:{})};
  const to=find(e.timeDestino),from=find(e.timeOrigem),st=MAP[e.status],closed=STATUS[st].move==='in';
  const role=/coach/i.test(e.role)?'COACH':/analista/i.test(e.role)?'ANALISTA':/manager/i.test(e.role)?'MANAGER':person?.r||'RESERVA',unsure=role==='RESERVA',slot=plan.roles.some(r=>r.id===role)?role:plan.roles[0].id;
  if(st==='renovou'){const p=(to||from)?.people.find(x=>samePerson(x,entry));if(p&&p.st==='fica'){p.st='renovou';changed++;}continue;}
  if(from&&(closed||to)){
   const p=from.people.find(x=>samePerson(x,entry));
   if(p){if(p.st==='fica'&&!closed){p.st='sai';p.to=e.timeDestino;changed++;}else if(p.st==='fica'&&e.timeDestino){p.st='saiu';p.to=e.timeDestino;changed++;}else if(p.st==='saiu'&&e.timeDestino)p.to=e.timeDestino;}
   else if(closed){from.people.push(newPerson(entry.name,slot,'saiu',{...(entry.p?{p:entry.p}:{}),...(e.timeDestino?{to:e.timeDestino}:{})}));changed++;}
  }
  if(to){
   const p=to.people.find(x=>samePerson(x,entry)),origin=e.timeOrigem||'';
   if(p){if(p.st==='fica'&&closed||p.st==='saiu'){p.st=st;if(origin)p.from=origin;delete p.to;changed++;}}
   else {to.people.push(newPerson(entry.name,slot,st,{...(entry.p?{p:entry.p}:{}),...(unsure?{rq:1}:{}),...(origin?{from:origin}:{}),...(safeLink(e.sourceUrl)?{src:safeLink(e.sourceUrl)}:{})}));changed++;}
  }
 }
 return changed;
}
/* ---------- atualização automática ---------- */
const keyOf=p=>p.p||norm(p.name);
export const autoState=team=>Object.fromEntries(team.people.filter(keyOf).map(p=>[keyOf(p),[p.st,p.from||'',p.to||'']]));
// Como os times estariam só com o cadastro e o mercado, sem nada da pessoa. `roster(nome)` devolve o elenco ou null.
export function autoTeams(plan,names,roster,entries,people,since){
 const p={...newPlan(),roles:plan.roles,teams:names.map(n=>{const t=newTeam(n);t.people=fromRoster(plan,roster(n)||[],people);return t;})};
 applyMarket(p,entries,people,since);return p.teams;
}
/* Leva para o plano só o que mudou no cadastro e no mercado desde a última vez (`before` vale para time que ainda não tem registro).
   Quem a pessoa mudou, tirou ou colocou continua como ela deixou; um rumor ou "pode sair" dela só avança quando a contratação ou a saída se confirma. */
export function mergeAuto(plan,next,before){
 let changed=0;plan.auto||={};
 for(const fresh of next){
  const k=norm(fresh.name),now=autoState(fresh),prev=before.find(t=>sameTeam(t.name,fresh.name)),old=plan.auto[k]||(prev?autoState(prev):now);
  for(const t of plan.teams.filter(t=>sameTeam(t.name,fresh.name)))for(const id of new Set([...Object.keys(old),...Object.keys(now)])){
   const o=old[id],c=now[id];if(o&&c&&o.join('|')===c.join('|'))continue;
   const entry=fresh.people.find(p=>keyOf(p)===id),own=t.people.find(p=>keyOf(p)===id||entry&&samePerson(p,entry)),kind=s=>s&&STATUS[s].kind;
   if(!own){if(c&&(!o||kind(o[0])!=='in'&&kind(c[0])==='in')){t.people.push({...entry,u:uid()});changed++;}continue;}
   if(!c){if(own.st!==o[0]&&!(own.st==='sai'&&kind(o[0])==='in'))continue;if(kind(o[0])==='in'){own.st='saiu';if(own.to===o[2]||o[0]!=='sai')delete own.to;}else t.people.splice(t.people.indexOf(own),1);changed++;continue;}
   const sure=kind(c[0])==='in'&&c[0]!=='sai',gone=own.st==='sai'&&c[0]==='saiu';if(gone)delete own.to;
   if(!(gone||o&&own.st===o[0]||!o&&own.st==='fica'&&kind(c[0])!=='maybe'||sure&&kind(own.st)==='maybe'||sure&&!o&&isOut(own)))continue;
   const was=JSON.stringify(own);own.st=c[0];if(sure)delete own.side;
   for(const [f,i] of [['from',1],['to',2]])if(!own[f]||own[f]===o?.[i]){if(c[i])own[f]=c[i];else delete own[f];}
   if(entry.src&&!own.src)own.src=entry.src;if(JSON.stringify(own)!==was)changed++;
  }
  plan.auto[k]=now;
 }
 return changed;
}
/* Plano que ainda tem exatamente a lista inicial antiga passa para a nova. Time em que a pessoa mexeu fica. */
export function moveStart(plan,data,untouched,make){
 const id='times-ffws-2027',done=plan.fx||=[];if(done.includes(id))return 0;done.push(id);
 if(plan.teams.length!==data.startOld.length||!data.startOld.every(n=>plan.teams.some(t=>sameTeam(t.name,n))))return 0;
 plan.teams=plan.teams.filter(t=>data.start.some(n=>sameTeam(n,t.name))||!untouched(t));
 data.start.forEach((n,i)=>{if(!plan.teams.some(t=>sameTeam(t.name,n)))plan.teams.splice(Math.min(i,plan.teams.length),0,make(n));});
 return 1;
}
/* Tira todo mundo do time. Quem era dele continua com a situação que tem nos outros. */
export function clearTeam(team){const n=team.people.length;team.people=[];team.extra={};return n;}
// Põe outro time na mesma coluna.
export function swapTeam(plan,team,next){plan.teams[plan.teams.indexOf(team)]=next;return next;}
/* Correções de elenco confirmadas chegam uma vez só aos planos salvos, sem mexer no que a pessoa já mudou. */
export function applyFixes(plan,fixes,people){
 let changed=0;const done=plan.fx||=[];
 for(const f of fixes||[]){if(done.includes(f.id))continue;done.push(f.id);
  for(const t of plan.teams.filter(t=>sameTeam(t.name,f.team))){const still=id=>t.people.find(p=>p.p===id&&p.st==='fica');let touched=false;
   for(const [id] of f.out){const p=still(id);if(p){p.st='saiu';changed++;}}
   for(const id of f.drop){const p=still(id);if(p){t.people.splice(t.people.indexOf(p),1);touched=true;changed++;}}
   if(touched)for(const [id,name,r] of f.add)if(!t.people.some(p=>p.p===id)){const role=STAFF[r]||people.get(id)?.r;t.people.push(newPerson(name,plan.roles.some(x=>x.id===role)?role:plan.roles[0].id,'fica',{p:id}));}
  }}
 return changed;
}
/* Atualizar mantendo o que a pessoa mexeu (`fresh` vem de autoTeams): entra só chegada, saída e rumor novo.
   Rumor e contratação que ela colocou, quem ela tirou, funções e observações continuam. */
export function refreshTeam(plan,team,fresh){
 const n={added:0,left:0,talk:0,other:0},old=plan.auto?.[norm(fresh.name)]||{},kind=st=>STATUS[st].kind,stays=['fica','renovou','sai','indef'];
 const leave=(p,to='')=>{p.st='saiu';if(to)p.to=to;else delete p.to;n.left++;};
 for(const f of fresh.people){
  const own=team.people.find(x=>samePerson(x,f)),sure=kind(f.st)==='in'&&f.st!=='sai';
  if(!own){const o=old[keyOf(f)];if(o&&!(sure&&kind(o[0])!=='in'))continue;team.people.push({...f,u:uid()});n[sure?'added':isOut(f)?'left':'talk']++;}
  else if(isOut(f)){if(stays.includes(own.st)||own.st==='chegou'&&old[keyOf(own)]?.[0]==='chegou')leave(own,f.to);}
  else if(sure&&kind(own.st)!=='in'||kind(f.st)==='maybe'&&isOut(own)){own.st=f.st;delete own.to;delete own.side;if(f.from)own.from=f.from;n[sure?'added':'talk']++;}
  else if(own.st==='fica'&&f.st!=='fica'&&kind(f.st)==='in'){own.st=f.st;for(const k of ['from','to'])if(f[k])own[k]=f[k];n[f.st==='chegou'?'added':'other']++;}
 }
 for(const p of team.people)if(p.p&&kind(p.st)==='in'&&(stays.includes(p.st)||old[keyOf(p)]?.[0]===p.st)&&!fresh.people.some(x=>samePerson(x,p)))leave(p);
 // Rumor ou saída que veio do mercado e não está mais lá.
 team.people=team.people.filter(p=>{const gone=kind(p.st)!=='in'&&old[keyOf(p)]?.[0]===p.st&&!fresh.people.some(x=>samePerson(x,p))&&!(isOut(p)&&p.p);if(gone)n.other++;return !gone;});
 (plan.auto||={})[norm(fresh.name)]=autoState(fresh);return n;
}
/* Atualizar tudo: o time volta a ser o do cadastro e do mercado. De quem continua, ficam função, capitão, observações e foto. */
export function resetTeam(plan,team,fresh){
 const state=()=>JSON.stringify(Object.entries(autoState(team)).sort(([a],[b])=>a<b?-1:1)),before=state();
 team.people=fresh.people.map(f=>{const own=team.people.find(x=>samePerson(x,f)),keep={};if(own)for(const k of ['u','role','rq','cap','note','until','photo'])if(own[k]!==undefined)keep[k]=own[k];
  const p={...f,u:uid(),...keep};if(own&&!own.rq)delete p.rq;return p;});
 (plan.auto||={})[norm(fresh.name)]=autoState(fresh);return state()!==before;
}
// A pessoa mexeu em alguém deste time desde a última atualização? Saída que o próprio planejador marcou não conta.
export function editedTeam(plan,team){const old=plan.auto?.[norm(team.name)],now=autoState(team);return !!old&&[...new Set([...Object.keys(old),...Object.keys(now)])].some(k=>old[k]?.join('|')!==now[k]?.join('|')&&(old[k]||now[k][0]!=='saiu'));}
/* Mesma situação para todos que estão no time. Rumores e quem já saiu não mudam. */
export function statusAll(plan,team,st,staff=false){
 const list=team.people.filter(p=>STATUS[p.st].kind==='in'&&(staff||!roleOf(plan,p)?.staff)&&p.st!==st);
 for(const p of list){p.st=st;if(!isOut(p)&&st!=='sai')delete p.to;syncOrigin(plan,team,p);}return list.length;
}

/* ---------- link ---------- */
const pump=async(bytes,stream)=>new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const b64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');};
export function light(plan){
 // Fotos enviadas do aparelho não cabem num link.
 const {auto,...rest}=plan;return {...rest,teams:plan.teams.map(t=>({...t,logo:t.logo.startsWith('data:')?'':t.logo,people:t.people.map(({u,photo,...p})=>photo&&!photo.startsWith('data:')?{...p,photo}:p)}))};
}
export async function encodePlan(plan){return b64(await pump(new TextEncoder().encode(JSON.stringify(light(plan))),new CompressionStream('deflate-raw')));}
async function inflate(text,format){
 const raw=atob(text.replace(/-/g,'+').replace(/_/g,'/'));
 const reader=new Blob([Uint8Array.from(raw,c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream(format)).getReader(),parts=[];let size=0;
 for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2e6){reader.cancel();throw Error('Link grande demais.');}parts.push(value);}
 return new Blob(parts).text();
}
export async function decodePlan(text){
 if(!/^[\w-]{10,200000}$/.test(text))throw Error('Link incompleto.');
 return normalize(JSON.parse(await inflate(text,'deflate-raw')));
}
/* Link curto: usa o mesmo serviço de links do Tier Constructor, que só aceita o envelope
   {version,state:{rows,images}} em gzip. O plano vai ao lado, em `planejador`. Aqui cabem as fotos enviadas. */
export const SHARE_MAX=1_400_000;
export async function packShare(plan,look){
 for(const p of [plan,light(plan)]){
  const raw=new TextEncoder().encode(JSON.stringify({version:1,state:{rows:[],images:{}},planejador:{plan:p,look}}));if(raw.length>1_900_000)continue;
  const payload='g.'+b64(await pump(raw,new CompressionStream('gzip')));if(payload.length<=SHARE_MAX)return payload;
 }
 throw Error('Este planejamento é grande demais para um link. Use o Backup.');
}
export async function unpackShare(payload){
 const d=JSON.parse(await inflate(String(payload).slice(2),'gzip'))?.planejador;if(!d)throw Error('Este link não é de um planejamento.');
 return {plan:normalize(d.plan),look:d.look&&typeof d.look==='object'?d.look:{}};
}

/* ---------- texto e planilhas ---------- */
export const roleOf=(plan,p)=>plan.roles.find(r=>r.id===p.role);
const mark=p=>p.name+(p.cap?' (C)':'');
export function asText(plan,teams,{staff=true,out=true,rumor=true}={}){
 const icon={in:'🟢',maybe:'🟡',out:'🔴'};
 return ['*'+plan.name.toUpperCase()+'*',...teams.map(t=>{
  const lines=['','*'+t.name+'*'];
  const shown=layout(plan,t),rumors=shown.rumors.filter(p=>rumor&&(staff||!roleOf(plan,p)?.staff));
  for(const r of shown.roles){const l=shown.lists[r.id];if(r.staff&&!staff||!l.length&&part(r)!=='line')continue;lines.push(r.name+': '+(l.map(p=>mark(p)+(p.st==='fica'?'':' ('+STATUS[p.st].label.toLowerCase()+(p.from&&STATUS[p.st].kind!=='out'&&STATUS[p.st].move!=='out'&&p.st!=='sai'?', ex-'+p.from:'')+')')).join(', ')||'?'));}
  if(rumors.length)lines.push(icon.maybe+' Rumores: '+rumors.map(p=>p.name+' ('+[p.rq?'':roleOf(plan,p)?.name.toLowerCase(),p.st==='rumor'?'':STATUS[p.st].label.toLowerCase(),p.from?'ex-'+p.from:''].filter(Boolean).join(', ')+')').join(', ').replace(/ \(\)/g,''));
  if(out&&outs(t).length)lines.push(icon.out+' Saídas: '+outs(t).map(p=>p.name+(p.to?' → '+p.to:'')).join(', '));
  return lines.join('\n');}),...(plan.by?['','Feito por '+plan.by]:[]),'centralfreefire.com.br'].join('\n');
}
/* Jeito de mostrar a planilha: nome, foto com nome ou só foto; partes juntas em um quadrado; linhas vazias; quadrados menores. */
export const MODES={name:'Só nome',both:'Foto e nome',photo:'Só foto'};
export const LOOK={mode:'name',oneBench:false,oneRumor:false,oneOut:false,hide:false,tight:false};
export const COMPACT={mode:'both',oneBench:true,oneRumor:true,oneOut:true,hide:true,tight:true};
export const cleanLook=v=>Object.fromEntries(Object.entries(LOOK).map(([k,d])=>[k,k==='mode'?(Object.hasOwn(MODES,v?.mode)?v.mode:d):!!v?.[k]]));
export const gridLook=l=>({hide:l.hide,merge:[l.oneBench&&'bench',l.oneRumor&&'rumor',l.oneOut&&'out'].filter(Boolean)});
// Grade da planilha: uma linha por vaga, uma coluna por time. `part` separa principal, reserva, comissão, rumores e saídas.
export function grid(plan,teams,{staff=true,out=false,rumor=true,blank=0,merge=[],hide=false}={}){
 const rows=[],all=teams.map(t=>layout(plan,t)),seen=new Map;
 for(const r of [...all].sort((a,b)=>b.roles.length-a.roles.length)[0]?.roles||[])seen.set(r.id,r);
 for(const r of seen.values()){if(!staff&&r.staff)continue;const n=Math.max(0,...all.map(l=>l.seats[r.id]||0));
  if(merge.includes(part(r))&&n){rows.push({role:r,part:part(r),i:0,first:true,many:true,cells:all.map(l=>({list:l.lists[r.id]||[],empty:(l.lists[r.id]||[]).length<(l.seats[r.id]||0)}))});continue;}
  for(let i=0;i<n;i++)rows.push({role:r,part:part(r),i,first:i===0,cells:all.map(l=>l.lists[r.id]?.[i]?{p:l.lists[r.id][i]}:{empty:i<(l.seats[r.id]||0)})});}
 const extra=(id,name,key,lists,min)=>{const n=Math.max(min,...lists.map(l=>l.length));if(merge.includes(key)&&n){rows.push({role:{id,name,staff:false},part:key,i:0,first:true,many:true,cells:lists.map(list=>({list,empty:false}))});return;}for(let i=0;i<n;i++)rows.push({role:{id,name,staff:false},part:key,i,first:i===0,cells:lists.map(l=>({p:l[i],empty:false,next:i===l.length}))});};
 if(rumor)extra('_RUMOR','Rumores','rumor',all.map(l=>l.rumors.filter(p=>staff||!roleOf(plan,p)?.staff)),blank);
 if(out)extra('_OUT','Saiu','out',teams.map(outs),0);
 return hide?rows.filter(r=>r.cells.some(c=>c.p||c.list?.length)):rows;
}
const plain=v=>/^[=+\-@\t\r]/.test(v)?"'"+v:v;
export function asCSV(plan,people,comps,filter){
 const q=v=>'"'+plain(String(v??'')).replace(/"/g,'""')+'"',names=new Map(plan.roles.map(r=>[r.id,r.name]));
 const lines=[['Time','Função','Nome','Capitão','Situação','Veio de','Foi para','Chance','Contrato até','Observação','Fonte',...filter.metrics.map(m=>METRICS[m].label)]];
 for(const t of plan.teams)for(const p of t.people){const row=statRow(people.get(p.p),comps,filter);lines.push([t.name,names.get(p.role),p.name,p.cap?'Sim':'',STATUS[p.st].label,p.from,p.to,p.chance?CHANCE[p.chance]:'',p.until,p.note,p.src,...filter.metrics.map(m=>{const v=METRICS[m].value(row);return v===null?'':v.toFixed(METRICS[m].digits).replace('.',',');})]);}
 return '\ufeff'+lines.map(l=>l.map(q).join(';')).join('\r\n');
}
/* .xlsx mínimo: zip sem compressão, com as cores de cada situação. */
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^c>>>1:c>>>1;t[n]=c>>>0;}return t;})();
function zip(files){
 const enc=new TextEncoder,parts=[],central=[];let offset=0;
 for(const [name,text] of files){
  const n=enc.encode(name),d=enc.encode(text);let crc=-1;for(const b of d)crc=CRC[(crc^b)&255]^crc>>>8;crc=(crc^-1)>>>0;
  const head=(sig,extra)=>{const v=new DataView(new ArrayBuffer(extra?46:30));let o=0;const u16=x=>{v.setUint16(o,x,true);o+=2;},u32=x=>{v.setUint32(o,x,true);o+=4;};
   u32(sig);if(extra)u16(20);u16(20);u16(0x800);u16(0);u16(0);u16(0x21);u32(crc);u32(d.length);u32(d.length);u16(n.length);u16(0);if(extra){u16(0);u16(0);u16(0);u32(0);u32(offset);}return new Uint8Array(v.buffer);};
  const local=head(0x04034b50,false);central.push(head(0x02014b50,true),n);parts.push(local,n,d);offset+=local.length+n.length+d.length;
 }
 const size=central.reduce((s,p)=>s+p.length,0),end=new DataView(new ArrayBuffer(22));end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,size,true);end.setUint32(16,offset,true);
 return new Blob([...parts,...central,new Uint8Array(end.buffer)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
const xml=v=>String(v??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export const tint=(color,amount)=>'#'+[1,3,5].map(i=>Math.round(parseInt(color.slice(i,i+2),16)*amount+255*(1-amount)).toString(16).padStart(2,'0')).join('');
export const ink=color=>{const [r,g,b]=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));return .299*r+.587*g+.114*b>150?'#101521':'#ffffff';};
const col=n=>{let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;};
export function asXLSX(plan,teams,people,comps,filter){
 const fills=[],fonts=[],xfs=[],style=(fill,font,bold)=>{const at=(l,v)=>{let i=l.indexOf(v);if(i<0)i=l.push(v)-1;return i;},k=at(fills,fill)+'|'+at(fonts,font+(bold?'b':''));let i=xfs.indexOf(k);if(i<0)i=xfs.push(k)-1;return i+1;};
 const cell=(c,r,v,s)=>typeof v==='number'?`<c r="${col(c)}${r}" s="${s}"><v>${v}</v></c>`:`<c r="${col(c)}${r}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
 const sheet=(rows,widths)=>`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((r,i)=>`<row r="${i+1}" ht="21" customHeight="1">${r.map(([v,s],c)=>cell(c,i+1,v,s)).join('')}</row>`).join('')}</sheetData></worksheet>`;
 const head=style('#1b2333','#ffffff',true),label=style('#e6eaf1','#101521',true),blank=style('#ffffff','#101521',false);
 const board=[[[plan.name.toUpperCase(),head],...teams.map(t=>[t.name,style(t.color,ink(t.color),true)])],...grid(plan,teams,{out:true}).map(r=>[[r.role.name.toUpperCase(),label],...r.cells.map(c=>c.p?[mark(c.p)+(r.part==='rumor'&&!c.p.rq?' ('+roleOf(plan,c.p)?.name+')':''),style(tint(STATUS[c.p.st].color,.32),'#101521',false)]:[c.empty?'?':'',blank])]),[['',blank]],[['Situações',label]],...Object.values(STATUS).map(s=>[[s.label,style(tint(s.color,.32),'#101521',false)]]),...(plan.by?[[['Feito por '+plan.by,blank]]]:[])];
 const names=new Map(plan.roles.map(r=>[r.id,r.name])),list=[['Time','Função','Nome','Situação','Veio de','Foi para','Chance','Contrato até','Observação','Fonte',...filter.metrics.map(m=>METRICS[m].label)].map(v=>[v,head])];
 for(const t of teams)for(const p of t.people){const row=statRow(people.get(p.p),comps,filter);list.push([t.name,names.get(p.role)||'',mark(p),STATUS[p.st].label,p.from||'',p.to||'',p.chance?CHANCE[p.chance]:'',p.until||'',p.note||'',p.src||'',...filter.metrics.map(m=>{const v=METRICS[m].value(row);return v===null?'':Number(v.toFixed(METRICS[m].digits));})].map((v,i)=>[v,i===3?style(tint(STATUS[p.st].color,.32),'#101521',false):blank]));}
 const sheets=[sheet(board,[16,...teams.map(()=>19)]),sheet(list,[20,12,18,16,18,18,14,14,30,30,...filter.metrics.map(()=>16)])],rgb=c=>'FF'+c.slice(1).toUpperCase(),NS='http://schemas.openxmlformats.org/';
 const border='<borders count="2"><border/><border>'+['left','right','top','bottom'].map(s=>`<${s} style="thin"><color rgb="FFC9D0DC"/></${s}>`).join('')+'</border></borders>';
 const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="${NS}spreadsheetml/2006/main"><fonts count="${fonts.length+1}"><font><sz val="11"/><name val="Calibri"/></font>${fonts.map(f=>`<font>${f.endsWith('b')&&f.length===8?'<b/>':''}<sz val="11"/><color rgb="${rgb(f.slice(0,7))}"/><name val="Calibri"/></font>`).join('')}</fonts><fills count="${fills.length+2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fills.map(f=>`<fill><patternFill patternType="solid"><fgColor rgb="${rgb(f)}"/></patternFill></fill>`).join('')}</fills>${border}<cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="${xfs.length+1}"><xf/>${xfs.map(k=>{const [a,b]=k.split('|').map(Number);return `<xf fillId="${a+2}" fontId="${b+1}" borderId="1" applyFill="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>`;}).join('')}</cellXfs></styleSheet>`;
 const names2=['Planilha','Lista'];
 return zip([['[Content_Types].xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
  ['_rels/.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${NS}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
  ['xl/workbook.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${NS}officeDocument/2006/relationships"><sheets>${names2.map((n,i)=>`<sheet name="${n}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`],
  ['xl/_rels/workbook.xml.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${NS}package/2006/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${NS}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId9" Type="${NS}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
  ['xl/styles.xml',styles],...sheets.map((s,i)=>[`xl/worksheets/sheet${i+1}.xml`,s])]);
}
/* PDF de uma página com a imagem em JPEG. */
export function asPDF(jpeg,w,h){
 const enc=new TextEncoder,parts=[],at=[];let size=0;const put=v=>{const b=typeof v==='string'?enc.encode(v):v;parts.push(b);size+=b.length;},obj=(n,...v)=>{at[n]=size;put(n+' 0 obj\n');v.forEach(put);put('\nendobj\n');};
 const k=Math.min(1,1400/Math.max(w,h)),W=(w*k).toFixed(2),H=(h*k).toFixed(2),draw=`q ${W} 0 0 ${H} 0 0 cm /I Do Q`;
 put('%PDF-1.4\n');obj(1,'<</Type/Catalog/Pages 2 0 R>>');obj(2,'<</Type/Pages/Kids[3 0 R]/Count 1>>');obj(3,`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>`);
 obj(4,`<</Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.length}>>stream\n`,jpeg,'\nendstream');obj(5,`<</Length ${draw.length}>>stream\n${draw}\nendstream`);
 const x=size;put('xref\n0 6\n0000000000 65535 f \n'+[1,2,3,4,5].map(n=>String(at[n]).padStart(10,'0')+' 00000 n \n').join('')+`trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
 return new Blob(parts,{type:'application/pdf'});
}
