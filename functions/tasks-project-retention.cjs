(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CFF_TASKS_PROJECT_DELIVERIES=api;})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
const TTL=7*24*60*60*1000;
const expired=(r,now)=>!!r.deletedAt&&Number.isFinite(Date.parse(r.deletedAt))&&Date.parse(r.deletedAt)+TTL<=now;
const activeProject=(s,id)=>s.projects?.some(p=>p.id===id&&!p.deletedAt);
const activeCompany=(s,id)=>s.projectCompanies?.some(c=>c.id===id&&!c.deletedAt&&activeProject(s,c.projectId));
function purge(s,now=Date.now()){
 const tombstones=s.projectPurged|| (s.projectPurged=[]),ids=new Set(tombstones.map(r=>r.id)),add=(kind,id)=>{const key=kind+':'+id;if(!ids.has(key)){ids.add(key);tombstones.push({id:key});}};
 for(const p of s.projects||[])if(expired(p,now))add('project',p.id);
 for(const c of s.projectCompanies||[])if(expired(c,now)||ids.has('project:'+c.projectId))add('company',c.id);
 const before=JSON.stringify([s.projects,s.projectCompanies,s.projectNetworks,s.projectFields,s.projectPosts,s.tasks?.map(t=>[t.projectId,t.companyId]),s.templates?.map(t=>[t.projectId,t.companyId])]);
 s.projects=(s.projects||[]).filter(p=>!ids.has('project:'+p.id));
 s.projectCompanies=(s.projectCompanies||[]).filter(c=>!ids.has('company:'+c.id)&&!ids.has('project:'+c.projectId));
 const companies=new Set(s.projectCompanies.map(c=>c.id));
 s.projectNetworks=(s.projectNetworks||[]).filter(n=>companies.has(n.companyId));
 const networks=new Set(s.projectNetworks.map(n=>n.id));
 s.projectFields=(s.projectFields||[]).filter(f=>networks.has(f.networkId));
 s.projectPosts=(s.projectPosts||[]).filter(p=>companies.has(p.companyId));
 for(const t of [...(s.tasks||[]),...(s.templates||[])]){if(ids.has('project:'+t.projectId)){t.projectId='';t.companyId='';}else if(ids.has('company:'+t.companyId))t.companyId='';}
 return before!==JSON.stringify([s.projects,s.projectCompanies,s.projectNetworks,s.projectFields,s.projectPosts,s.tasks?.map(t=>[t.projectId,t.companyId]),s.templates?.map(t=>[t.projectId,t.companyId])]);
}
function totals(rows){const planned=rows.reduce((n,r)=>n+r.planned,0),done=rows.reduce((n,r)=>n+r.done,0);return {planned,done,pending:planned-done,percent:planned?Math.round(done/planned*100):0}}
function validDate(v){return /^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v}
function validatePost(r){const title=String(r.title||'').trim(),account=String(r.account||'').trim().replace(/^@+/,'').toLowerCase(),date=String(r.date||''),planned=Number(r.planned),done=Number(r.done);if(!title||title.length>200||!account||!/^[a-z0-9._]{1,30}$/.test(account)||!validDate(date)||!Number.isInteger(planned)||planned<1||planned>10000||!Number.isInteger(done)||done<0||done>planned)throw Error('Informe data, post, @ do Instagram e quantidades válidas (concluídos até o previsto).');return {title,account,date,planned,done};}
function trash(s,now=Date.now()){return [...(s.projects||[]).filter(p=>p.deletedAt).map(p=>({...p,kind:'project'})),...(s.projectCompanies||[]).filter(c=>c.deletedAt).map(c=>({...c,kind:'company',parent:s.projects.find(p=>p.id===c.projectId)?.name||''}))].filter(r=>!expired(r,now)).sort((a,b)=>Date.parse(b.deletedAt)-Date.parse(a.deletedAt));}
return {TTL,expired,activeProject,activeCompany,purge,totals,validatePost,trash};
});
