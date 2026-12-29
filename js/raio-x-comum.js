// Partes comuns do Raio-X de jogador e de equipe: filtro com caixinhas e comparador com a posição.
(function(root){
"use strict";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const valid=v=>typeof v==="number"&&Number.isFinite(v);
const fmt=v=>valid(v)?v.toLocaleString("pt-BR",{maximumFractionDigits:2}):"—";
const pct=v=>valid(v)?v.toLocaleString("pt-BR",{maximumFractionDigits:1})+"%":"—";
// Fases com nomes diferentes nas fontes, mas que são a mesma etapa para o público.
const same={groups:"grupos",survival:"repescagem",lastChance:"repescagem"},phase=v=>same[v]||v;
const phaseOrder=["classificatoria","grupos","segundaFase","repescagem","final"];
const phaseList=keys=>[...new Set(keys.map(phase))].sort((a,b)=>phaseOrder.indexOf(a)-phaseOrder.indexOf(b));
// Seleção vazia (ou "all") significa tudo.
const list=v=>v==null||v==="all"?[]:Array.isArray(v)?v:[v];
const pick=(selected,v)=>{const s=list(selected);return !s.length||s.includes(v)};
const pickPhase=(selected,v)=>pick(list(selected).map(phase),phase(v));
const fromURL=v=>[...new Set(String(v||"").split(",").filter(x=>x&&x!=="all"))];

/* Filtro com caixinhas de seleção */
function multi(host,{label,all,many,options,selected}){
 const signature=JSON.stringify(options);let button=host.querySelector(".rxm-button");
 if(!button){
  host.classList.add("rxm");
  host.innerHTML='<span class="rxm-label" id="'+host.id+'-label">'+esc(label)+'</span><button type="button" class="rxm-button" id="'+host.id+'-button" aria-haspopup="true" aria-expanded="false" aria-controls="'+host.id+'-list" aria-labelledby="'+host.id+'-label '+host.id+'-button"><span></span></button><div class="rxm-list" id="'+host.id+'-list" role="group" aria-label="'+esc(label)+'" hidden></div>';
  button=host.querySelector(".rxm-button");
  const box=host.querySelector(".rxm-list"),toggle=open=>{box.hidden=!open;button.setAttribute("aria-expanded",String(open))};
  button.addEventListener("click",e=>{e.stopPropagation();const open=box.hidden;host.ownerDocument.querySelectorAll(".rxm-list").forEach(x=>{x.hidden=true;x.parentNode.querySelector(".rxm-button").setAttribute("aria-expanded","false")});toggle(open)});
  host.ownerDocument.addEventListener("click",e=>{if(!host.contains(e.target))toggle(false)});
  host.addEventListener("keydown",e=>{if(e.key==="Escape"&&!box.hidden){e.stopPropagation();toggle(false);button.focus()}});
  host.addEventListener("change",e=>{
   const checks=[...box.querySelectorAll("input")];
   const values=e.target.value===""?[]:checks.filter(x=>x.value&&x.checked).map(x=>x.value);
   e.stopPropagation();
   host.dispatchEvent(new (host.ownerDocument.defaultView.CustomEvent)("rx-filter",{bubbles:true,detail:values}));
  });
 }
 const box=host.querySelector(".rxm-list");
 if(host.dataset.options!==signature){host.dataset.options=signature;box.innerHTML=[["",all],...options].map(([v,l])=>'<label><input type="checkbox" value="'+esc(v)+'"><span>'+esc(l)+'</span></label>').join("")}
 box.querySelectorAll("input").forEach(x=>{x.checked=x.value?selected.includes(x.value):!selected.length});
 const names=options.filter(([v])=>selected.includes(v)).map(([,l])=>l);
 button.firstChild.textContent=!names.length?all:names.length<=2?names.join(" + "):names.length+" "+many;
 button.classList.toggle("is-active",names.length>0);
}
// Filtros ativos em etiquetas que podem ser removidas uma a uma.
const chips=groups=>groups.flatMap(([key,selected,name])=>selected.map(v=>'<button type="button" class="rx-chip" data-unfilter="'+esc(key)+'" data-value="'+esc(v)+'" aria-label="Remover filtro '+esc(name(v))+'">'+esc(name(v))+' <b aria-hidden="true">×</b></button>')).join("");

/* Comparador */
function merge(scopes,events,phases){
 const out=new Map;
 for(const [key,rows] of Object.entries(scopes)){const [e,ph]=key.split("|");if(!pick(events,e)||!pickPhase(phases,ph))continue;
  for(const [id,row] of Object.entries(rows)){const old=out.get(id);out.set(id,old?old.map((v,i)=>v+row[i]):row.slice())}}
 return out;
}
// Mínimo de quedas para entrar na comparação: cresce com o tamanho do recorte, de 3 a 20.
const minimum=entries=>Math.max(3,Math.min(20,Math.ceil(.2*Math.max(0,...entries.map(e=>e.row[0])))));
function rank(metric,self,entries,min){
 const own=metric.value(self.row);if(!valid(own))return null;
 const others=entries.filter(e=>e.id!==self.id&&metric.n(e.row)>=min).map(e=>({id:e.id,name:e.name,v:metric.value(e.row)})).filter(e=>valid(e.v));
 const better=(a,b)=>metric.lower?a<b:a>b,all=[...others,{id:self.id,name:self.name,v:own}];
 const ahead=others.filter(e=>better(e.v,own)).length,ties=others.filter(e=>e.v===own).length;
 return {own,others,total:all.length,place:ahead+1,percent:others.length?100*(others.length-ahead-ties+.5*ties)/others.length:null,leader:all.reduce((a,b)=>better(b.v,a.v)?b:a),low:Math.min(...all.map(e=>e.v)),high:Math.max(...all.map(e=>e.v))};
}
/* config: {title, self, entries, groups, controls:[{key,label,options}], state, who, only, small, empty, onSide} */
/* Aspectos escolhidos no comparador: de 1 a 8, guardados neste aparelho por página e tipo de número. */
const MAX=8,saved=new Map,storeKey=k=>"cff-rx-aspectos-"+k;
function aspects(key,metrics){
 const labels=metrics.map(m=>m.label),standard=metrics.filter(m=>!m.extra).map(m=>m.label).slice(0,MAX);
 if(!saved.has(key)){let own=null;try{own=JSON.parse(root.localStorage.getItem(storeKey(key)))}catch{}saved.set(key,Array.isArray(own)?own:null)}
 const own=(saved.get(key)||[]).filter(l=>labels.includes(l)).slice(0,MAX);return {chosen:own.length?own:standard,standard};
}
function setAspects(key,list){saved.set(key,list);try{list?root.localStorage.setItem(storeKey(key),JSON.stringify(list)):root.localStorage.removeItem(storeKey(key))}catch{}}
function comparator(host,build){
 const paint=()=>{
  const c=build(),s=c.state,min=minimum(c.entries),byName=(a,b)=>a.name.localeCompare(b.name,"pt-BR"),inside=new Set(c.entries.filter(e=>e.row[0]>=min).map(e=>e.id)),everyone=c.everyone.filter(e=>e.id!==c.self.id&&e.row[0]>0).sort(byName);
  // O rival pode ser de fora do grupo comparado (outra posição ou nacionalidade): aparece no gráfico, mas não muda as colocações.
  const rivals=[[c.plural[0].toUpperCase()+c.plural.slice(1),everyone.filter(e=>inside.has(e.id))],[c.others,everyone.filter(e=>!inside.has(e.id))]].filter(([,l])=>l.length);
  const rival=everyone.find(e=>e.id===s.rival)||null;
  const {chosen,standard}=aspects(c.picker,c.groups.flatMap(([,m])=>m)),on=m=>chosen.includes(m.label);
  const ranked=c.groups.map(([name,metrics])=>[name,metrics.map(m=>({m,r:rank(m,c.self,c.entries,min)}))]),ready=x=>x.r&&x.r.others.length&&valid(x.r.percent);
  const groups=ranked.map(([name,r])=>[name,r.filter(x=>x.r&&on(x.m))]).filter(([,r])=>r.length),missing=ranked.flatMap(([,r])=>r).filter(x=>on(x.m)&&!ready(x)).map(x=>x.m.label);
  const rows=groups.flatMap(([,r])=>r).filter(ready),sorted=[...rows].sort((a,b)=>b.r.percent-a.r.percent);
  const x=(r,v,lower)=>{const at=r.high===r.low?50:100*(v-r.low)/(r.high-r.low);return (lower?100-at:at).toFixed(2)};
  const controls='<div class="rxc-controls">'+c.controls.map(k=>'<div class="rxc-switch" role="group" aria-label="'+esc(k.label)+'">'+k.options.map(([v,l])=>'<button type="button" data-rxc="'+esc(k.key)+'" data-value="'+esc(v)+'" aria-pressed="'+(s[k.key]===v)+'">'+esc(l)+'</button>').join("")+'</div>').join("")+'<label class="rxc-rival">Comparar com<select data-rxc-rival><option value="">Ninguém</option>'+rivals.map(([name,list])=>'<optgroup label="'+esc(name)+'">'+list.map(e=>'<option value="'+esc(e.id)+'"'+(rival?.id===e.id?" selected":"")+'>'+esc(e.name+(e.tag?" · "+e.tag:""))+'</option>').join("")+'</optgroup>').join("")+'</select></label>'+(rival?'<button type="button" data-rxc-side="'+esc(rival.id)+'">Ver lado a lado</button>':"")+'</div>';
  const line=({m,r:base})=>{
   const f=m.format||fmt,value=rival?m.value(rival.row):null,other=valid(value)?{id:rival.id,name:rival.name,v:value}:null,r=other?{...base,low:Math.min(base.low,value),high:Math.max(base.high,value)}:base;
   const dots=r.others.filter(e=>e.id!==rival?.id).map(e=>'<i data-rxc-dot="'+esc(e.id)+'" style="left:'+x(r,e.v,m.lower)+'%" title="'+esc(e.name+": "+f(e.v))+'"></i>').join("");
   return '<div class="rxc-row"><div class="rxc-name"><b>'+esc(m.label)+'</b><small>1º '+esc(r.leader.name)+' ('+esc(f(r.leader.v))+')</small></div><div class="rxc-value"><strong>'+esc(f(r.own))+'</strong>'+(rival?'<small>'+esc(other?f(other.v):"—")+'</small>':"")+'</div><div class="rxc-strip" aria-hidden="true">'+dots+(other?'<i class="is-rival" style="left:'+x(r,other.v,m.lower)+'%" title="'+esc(other.name+": "+f(other.v))+'"></i>':"")+'<i class="is-self" style="left:'+x(r,r.own,m.lower)+'%" title="'+esc(c.self.name+": "+f(r.own))+'"></i></div><div class="rxc-percent" style="--p:'+Math.round(r.percent??0)+'%">'+(valid(r.percent)?Math.round(r.percent)+"%":"—")+'</div><div class="rxc-place">'+r.place+'º <small>de '+r.total+'</small></div></div>';
  };
  const isStandard=chosen.length===standard.length&&standard.every(l=>chosen.includes(l));
  const picker='<div class="rxc-mosaic-head"><span>Do melhor para o pior</span><button type="button" data-rxc-pick aria-expanded="'+!!s.picking+'">Escolher aspectos <b>'+chosen.length+' de '+MAX+'</b></button></div>'+(s.picking?'<div class="rxc-picker" role="group" aria-label="Aspectos comparados"><p>Marque de 1 a '+MAX+' aspectos.'+(chosen.length===MAX?" Para trocar, desmarque um antes.":"")+'</p><div class="rxc-picker-groups">'+ranked.map(([name,r])=>'<fieldset><legend>'+esc(name)+'</legend>'+r.map(x=>{const checked=on(x.m),locked=checked?chosen.length===1:chosen.length>=MAX;return '<label'+(locked?' class="is-locked"':"")+'><input type="checkbox" data-rxc-aspect="'+esc(x.m.label)+'"'+(checked?" checked":"")+(locked?" disabled":"")+'><span>'+esc(x.m.label)+(ready(x)?"":' <small>sem dados neste filtro</small>')+'</span></label>'}).join("")+'</fieldset>').join("")+'</div><div class="rxc-picker-foot"><button type="button" data-rxc-standard'+(isStandard?" disabled":"")+'>Voltar ao padrão</button><button type="button" data-rxc-pick>Pronto</button></div></div>':"");
  const n=sorted.length,columns=n<6||n===7?n:n/2;
  host.innerHTML='<section class="trx-section rxc"><header><h2>'+esc(c.title)+'</h2><p>'+esc(c.who)+'</p></header>'+controls+(ranked.some(([,r])=>r.some(ready))?picker:"")+(!rows.length?'<div class="trx-empty">'+esc(ranked.some(([,r])=>r.some(ready))?"Os aspectos marcados não têm dados neste filtro. Escolha outros.":c.empty)+'</div>':
   '<div class="rxc-mosaic" data-n="'+n+'" style="--c:'+columns+'">'+sorted.map(({m,r})=>'<div style="--p:'+Math.round(r.percent)+'%"><small>'+esc(m.short||m.label)+'</small><strong>'+esc((m.format||fmt)(r.own))+'</strong><span>'+r.place+'º de '+r.total+'</span></div>').join("")+'</div>'+
   '<div class="rxc-legend"><span><i></i>cada ponto é '+esc(c.each)+'</span><span><i class="is-self"></i>'+esc(c.self.name)+'</span>'+(rival?'<span><i class="is-rival"></i>'+esc(rival.name+(rival.tag?" · "+rival.tag:""))+'</span>':"")+'</div><div class="rxc-table"><div class="rxc-row rxc-head" aria-hidden="true"><div>Indicador</div><div class="rxc-value">Número</div><div>Pior <span>Melhor</span></div><div class="rxc-percent">Melhor que</div><div class="rxc-place">Posição</div></div>'+groups.map(([name,r])=>'<h3>'+esc(name)+'</h3>'+r.map(line).join("")).join("")+'</div>')+
   '<p class="rxc-note">Entram '+esc(c.plural)+' com pelo menos '+min+' quedas no filtro escolhido.'+(c.self.row[0]<min?" "+esc(c.self.name)+" jogou só "+fmt(c.self.row[0])+", então a comparação é uma amostra pequena.":"")+(rows.length&&missing.length?" Sem dados neste filtro: "+esc(missing.join(", "))+".":"")+(c.note?" "+esc(c.note):"")+'</p></section>';
 };
 host.onclick=e=>{
  const b=e.target.closest("[data-rxc],[data-rxc-dot],[data-rxc-side],[data-rxc-pick],[data-rxc-standard]");if(!b)return;const c=build();e.stopPropagation();
  if("rxcPick" in b.dataset){c.state.picking=!c.state.picking;paint();host.querySelector("[data-rxc-pick]")?.focus({preventScroll:true});return}
  if("rxcStandard" in b.dataset){setAspects(c.picker,null);paint();host.querySelector("[data-rxc-pick]")?.focus({preventScroll:true});return}
  if(b.dataset.rxcSide)return c.onSide(b.dataset.rxcSide);
  if(b.dataset.rxcDot)c.state.rival=b.dataset.rxcDot;else c.state[b.dataset.rxc]=b.dataset.value;
  paint();if(b.dataset.rxc)host.querySelector('[data-rxc="'+b.dataset.rxc+'"][aria-pressed=true]')?.focus({preventScroll:true});
 };
 host.onchange=e=>{
  if(e.target.matches("[data-rxc-aspect]")){
   e.stopPropagation();const c=build(),label=e.target.dataset.rxcAspect,all=c.groups.flatMap(([,m])=>m),now=aspects(c.picker,all).chosen,next=e.target.checked?[...now,label]:now.filter(l=>l!==label);
   if(next.length&&next.length<=MAX)setAspects(c.picker,next);paint();[...host.querySelectorAll("[data-rxc-aspect]")].find(i=>i.dataset.rxcAspect===label)?.focus({preventScroll:true});return;
  }
  if(!e.target.matches("[data-rxc-rival]"))return;e.stopPropagation();build().state.rival=e.target.value;paint();host.querySelector("[data-rxc-rival]")?.focus({preventScroll:true})};
 paint();
}
const short={"Abates por queda": "Abates / Q", "Dano por queda": "Dano / Q", "Assistências por queda": "Assist. / Q", "Participação nos abates da equipe": "Part. nos abates", "Quedas com 3 ou mais abates": "Quedas com 3+", "Quedas com pelo menos 1 abate": "Quedas com abate", "Taxa de Booyah em jogo": "Taxa de Booyah", "Booyahs em jogo": "Booyahs", "Quedas disputadas": "Quedas", "Pontos por queda": "Pontos / Q", "Quedas no Top 3": "Top 3", "Quedas no Top 3 em jogo": "Top 3", "Quedas no Top 5": "Top 5", "Quedas com 5 ou mais abates": "Quedas com 5+", "Quedas com 10 ou mais abates": "Quedas com 10+", "Participação no dano da equipe": "Part. no dano", "Participação nas assistências da equipe": "Part. nas assist.", "Abates + assistências por queda": "Abates + assist. / Q", "Pontos da equipe por queda em jogo": "Pontos da equipe / Q", "Pontos da equipe em jogo": "Pontos da equipe", "Pontos de colocação por queda": "Pts de colocação / Q", "Pontos de colocação": "Pts de colocação"};
// Notas do topo. Com Overall, cada nota diz quantos % do cenário o jogador ou a equipe supera.
const score=(items,overall)=>'<div class="rx-hero-notes"><dl>'+items.map(([l,v])=>'<div><dt>'+esc(l)+'</dt><dd>'+esc(v)+'</dd></div>').join("")+'</dl>'+(valid(overall)?'<small>Nota de 0 a 100: quanto do cenário supera</small>':"")+'</div>'+(valid(overall)?'<div class="rx-overall"><strong>'+Math.round(overall)+'</strong>Overall</div>':"");
root.CFF_RX_UI={short,score,multi,chips,merge,minimum,rank,comparator,phase,phaseList,list,pick,pickPhase,fromURL,fmt,pct};
})(typeof window!=="undefined"?window:globalThis);
