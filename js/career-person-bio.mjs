/* Nome completo e idade do Cadastro. Do texto copiado da Liquipedia só saem o nome e o nascimento. */
const BIO_MONTHS=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const pad2=n=>String(n).padStart(2,'0');
function bioDate(y,m,d){
 const iso=`${y}-${pad2(m)}-${pad2(d)}`,time=new Date(iso+'T12:00:00Z');
 return m&&!Number.isNaN(+time)&&time.toISOString().slice(0,10)===iso?`${pad2(d)}/${pad2(m)}/${y}`:'';
}
function readBirth(value){
 let m=value.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);if(m)return bioDate(m[1],+m[2],+m[3]);
 const month=name=>BIO_MONTHS.indexOf(name.slice(0,3).toLowerCase())+1;
 m=value.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/);if(m)return bioDate(m[3],month(m[1]),+m[2]);
 m=value.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})\b/);if(m)return bioDate(m[3],month(m[2]),+m[1]);
 return '';
}
/* Aceita "Name:" com o valor na mesma linha ou na de baixo, e também "|name=" do código da página. */
export function parseLiquipediaBio(text){
 const lines=String(text||'').replace(/\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/[*_\u200b]/g,'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
 const field=label=>{
  for(let i=0;i<lines.length;i++){
   const m=lines[i].match(new RegExp(`^\\|?\\s*(?:${label})\\s*[:=]\\s*(.*)$`,'i'));if(!m)continue;
   if(m[1])return m[1].trim();
   const next=lines[i+1]||'';return /^[^:]{2,30}:(?:\s|$)|^\|/.test(next)?'':next;
  }
  return '';
 };
 return {name:(field('romanized[ _]name')||field('name')).slice(0,100),birth:readBirth(field('born|birth[ _]?date'))};
}
export function birthInput(birth){return birth?.date?birth.date.split('-').reverse().join('/'):birth?.age?String(birth.age):'';}
export function mountPersonBio(form){
 const box=form.querySelector('[data-career-bio-paste]'),status=form.querySelector('[data-career-bio-status]');
 box?.addEventListener('input',()=>{
  if(!box.value.trim()){status.textContent='';return;}
  const found=parseLiquipediaBio(box.value);
  if(found.name)form.elements.realName.value=found.name;
  if(found.birth)form.elements.birth.value=found.birth;
  status.textContent=found.name&&found.birth?'Nome e nascimento preenchidos. Confira e clique em Salvar cadastro.':found.name?'Nome preenchido. Não encontrei a data de nascimento completa no texto.':found.birth?'Nascimento preenchido. Não encontrei o nome no texto.':'Não encontrei o nome nem o nascimento nesse texto.';
 });
}
