(() => {
  'use strict';
  const keys = ['projects','projectCompanies','projectNetworks','projectFields','projectPosts','projectPurged','projectGoals'];
  const delivery=()=>window.CFF_TASKS_PROJECT_DELIVERIES;
  const NFA_DAILY_ID = 'nfa-legends-daily';
  const nfaToday = () => window.CFF_TASKS_DAILY?.today() || new Date().toISOString().slice(0,10);
  const statuses = {todo:'A fazer',doing:'Em andamento',info:'Falta informação',approval:'Aguardando aprovação',done:'Concluído',rejected:'Recusado'};
  const escape = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const slug = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-');
  const stamp = () => new Date().toISOString();
  const identifier = () => crypto.randomUUID();
  function str(value,max=10000) { if(typeof value!=='string'||value.length>max)throw Error('Texto de projeto inválido');return value; }
  function url(value) { if(!value)return '';const u=new URL(/^[a-z][a-z\d+.-]*:/i.test(value)?value:'https://'+value);if(!['https:','http:'].includes(u.protocol)||!u.hostname||u.username||u.password)throw Error('Use um link http ou https.');return u.href; }
  function normalise(data) {
    const list = (key,parse) => {
      const rows=data[key]??[];if(!Array.isArray(rows)||rows.length>10000)throw Error('Lista de projetos inválida');
      const ids=new Set();return rows.map(row=>{const id=str(row.id,150);if(!id||ids.has(id))throw Error('ID de projeto inválido');ids.add(id);return {id,...parse(row)};});
    };
    const dates = row => ({updatedAt:str(row.updatedAt||'',50),completedAt:str(row.completedAt||'',50)});
    const deleted = r=>{const deletedAt=str(r.deletedAt||'',50);if(deletedAt&&!Number.isFinite(Date.parse(deletedAt)))throw Error('Data de exclusão inválida');return {deletedAt};};
    const projects=list('projects',r=>{
      const dailyDate=str(r.dailyDate||'',10);
      if(dailyDate && !/^\d{4}-\d{2}-\d{2}$/.test(dailyDate))throw Error('Data do checklist inválida');
      const dailyHistory=(Array.isArray(r.dailyHistory)?r.dailyHistory:[]).slice(-60).map(row=>{
        const date=str(row.date||'',10),completed=Number(row.completed),total=Number(row.total);
        if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isInteger(completed)||!Number.isInteger(total)||completed<0||total<0||completed>total)throw Error('Histórico do checklist inválido');
        return {date,completed,total};
      });
      return {name:str(r.name,160),description:str(r.description||'',1000),dailyDate,dailyHistory,...deleted(r),...dates(r)};
    });
    const projectIds=new Set(projects.map(r=>r.id));
    const projectCompanies=list('projectCompanies',r=>({projectId:str(r.projectId,150),name:str(r.name,160),...deleted(r),...dates(r)}));
    const companyIds=new Set(projectCompanies.map(r=>r.id));
    const projectNetworks=list('projectNetworks',r=>{if(!statuses[r.status])throw Error('Status de projeto inválido');return {companyId:str(r.companyId,150),name:str(r.name,80),status:r.status,url:url(str(r.url||'',2000)),note:str(r.note||'',4000),...dates(r)};});
    const networkIds=new Set(projectNetworks.map(r=>r.id));
    const projectFields=list('projectFields',r=>({networkId:str(r.networkId,150),label:str(r.label,80),original:str(r.original??r.text),text:str(r.text),done:!!r.done,...dates(r)}));
    if(projectCompanies.some(r=>!projectIds.has(r.projectId))||projectNetworks.some(r=>!companyIds.has(r.companyId))||projectFields.some(r=>!networkIds.has(r.networkId)))throw Error('Referência de projeto inválida');
    const projectPosts=list('projectPosts',r=>({companyId:str(r.companyId,150),...delivery().validatePost(r),...dates(r)}));
    const projectPurged=list('projectPurged',r=>({}));
    const projectGoals=list('projectGoals',r=>({companyId:str(r.companyId,150),...delivery().validateGoal(r),...dates(r)}));
    if([...projectPosts,...projectGoals].some(r=>!companyIds.has(r.companyId)))throw Error('Empresa da entrega inválida');
    return {projects,projectCompanies,projectNetworks,projectFields,projectPosts,projectPurged,projectGoals};
  }
  function seed(state) {
    keys.forEach(k=>state[k]??=[]);
    let created=false;
    for(const source of [window.CFF_TASKS_PROJECTS_SEED,window.CFF_TASKS_PROJECTS_DAILY_SEED].filter(Boolean)){
      if(state.projects.some(p=>p.id===source.id)||state.projectPurged.some(p=>p.id==='project:'+source.id))continue;
      const at=stamp();
      state.projects.push({id:source.id,name:source.name,description:source.description,dailyDate:'',dailyHistory:[],updatedAt:at,completedAt:''});
      for(const c of source.companies){
        const companyId=source.id+'-'+c.id;
        state.projectCompanies.push({id:companyId,projectId:source.id,name:c.name,updatedAt:at,completedAt:''});
        for(const n of c.networks){
          const networkId=companyId+'-'+slug(n.name);
          state.projectNetworks.push({id:networkId,companyId,name:n.name,status:'todo',url:'',note:'',updatedAt:at,completedAt:''});
          n.fields.forEach((f,i)=>state.projectFields.push({id:networkId+'-'+i,networkId,label:f.label,original:f.text,text:f.text,done:false,updatedAt:at,completedAt:''}));
        }
      }
      created=true;
    }
    return created;
  }
  function mount(api) {
    const root=document.getElementById('projects-view');if(!root)return;
    const $=id=>document.getElementById(id);
    let projectId=api.getState().projects.find(p=>!p.deletedAt)?.id||'',companyId='',view='tasks',search='',status='',platform='',pending=false,timer=null;
    const expanded=new Set(),visitedCompanies=new Set();
    const state=()=>api.getState();
    const isNfaDaily=()=>projectId===NFA_DAILY_ID;
    const fields=id=>state().projectFields.filter(f=>f.networkId===id);
    const networks=id=>state().projectNetworks.filter(n=>n.companyId===id);
    const companies=()=>state().projectCompanies.filter(c=>c.projectId===projectId&&!c.deletedAt&&delivery().activeProject(state(),projectId));
    const related=()=>{const ids=new Set(companies().map(c=>c.id));return state().projectNetworks.filter(n=>ids.has(n.companyId));};
    const matches=n=>(!status||status==='pending'&&n.status!=='done'||n.status===status)&&(!platform||n.name===platform)&&(!search||[n.name,...fields(n.id).map(f=>f.text),state().projectCompanies.find(c=>c.id===n.companyId)?.name].join(' ').toLocaleLowerCase('pt-BR').includes(search));
    let quickTimer=null;
    const history=window.CFF_TASKS_PROJECT_HISTORY.create({getState:state,keys:keys.filter(k=>k!=='projectPurged'),validate:normalise,
      onUpdate:info=>{$('project-undo').disabled=!info.undo;$('project-redo').disabled=!info.redo;$('project-undo').title=info.last?'Desfazer nesta sessão: '+info.last:'Nenhuma alteração para desfazer nesta sessão';$('project-action-notice').hidden=true;},
      onApplied:result=>{if(result.applied){clearTimeout(timer);delivery().purge(state());api.save();pickProject();render();api.toast(result.conflicts?'Algumas alterações já mudaram em outro dispositivo.':result.direction==='undo'?'Alteração desfeita':'Alteração refeita');}else if(result.conflicts)api.toast('Essa alteração já mudou em outro dispositivo.');}
    });
    function undo(){const result=history.undo();if(!result.applied&&result.conflicts)api.toast('Não foi possível desfazer: há alterações mais recentes relacionadas.');}
    function persist(immediate=false,label='Alteração no projeto'){
      const active=document.activeElement,group=active?.dataset.fieldText?'text:'+active.dataset.fieldText:active?.dataset.networkNote?'note:'+active.dataset.networkNote:'';
      history.record(group.startsWith('text:')?'Editar texto':group.startsWith('note:')?'Editar observações':label,group);
      clearTimeout(timer);if(immediate)api.save();else timer=setTimeout(()=>api.save(),300);
    }
    function updateNetwork(id,patch){const n=state().projectNetworks.find(n=>n.id===id);if(!n)return;Object.assign(n,patch,{updatedAt:stamp()});persist();}
    function setStatus(id,value){const n=state().projectNetworks.find(n=>n.id===id);if(!n||!statuses[value])return;
      n.status=value;n.updatedAt=stamp();n.completedAt=value==='done'?n.updatedAt:'';
      if(value==='done')fields(id).forEach(f=>{f.done=true;f.completedAt=n.updatedAt;f.updatedAt=n.updatedAt;});
      persist(true,'Alterar andamento');render();
    }
    function toggleField(id,done){const f=state().projectFields.find(f=>f.id===id);if(!f)return;f.done=done;f.updatedAt=stamp();f.completedAt=done?f.updatedAt:'';
      const n=state().projectNetworks.find(n=>n.id===f.networkId),fs=fields(f.networkId);
      if(n){n.status=fs.every(x=>x.done)?'done':fs.some(x=>x.done)?'doing':'todo';n.completedAt=n.status==='done'?f.updatedAt:'';n.updatedAt=f.updatedAt;}
      persist(true,'Marcar campo');render();
    }
    function quickComplete(id){const n=state().projectNetworks.find(n=>n.id===id);if(!n)return;
      if(n.status==='done'){fields(id).forEach(f=>{f.done=false;f.completedAt='';f.updatedAt=stamp();});setStatus(id,'todo');api.toast('Rede reaberta');return;}
      const name=n.name;setStatus(id,'done');clearTimeout(quickTimer);$('project-action-notice-text').textContent=name+' concluído.';$('project-action-notice').hidden=false;quickTimer=setTimeout(()=>$('project-action-notice').hidden=true,8000);
    }
    async function copyText(text){
      try{await navigator.clipboard.writeText(text);api.toast('Texto copiado');}
      catch{const a=document.createElement('textarea');a.value=text;a.style.cssText='position:fixed;top:0;opacity:0';document.body.append(a);a.select();const ok=document.execCommand('copy');a.remove();api.toast(ok?'Texto copiado':'Não foi possível copiar. Selecione o texto.');}
    }
    function progress(ns){return `${ns.filter(n=>n.status==='done').length}/${ns.length}`;}
    function nfaProject(){return state().projects.find(p=>p.id===NFA_DAILY_ID);}
    function nfaFields(){
      const ids=new Set(related().map(n=>n.id));
      return state().projectFields.filter(f=>ids.has(f.networkId));
    }
    function startNfaDay(){
      const p=nfaProject();if(!p)return;
      const date=nfaToday();
      if(p.dailyDate===date && !window.confirm('Reiniciar todas as 12 tarefas da NFA Legends de hoje?'))return;
      const fs=nfaFields(),at=stamp();
      if(p.dailyDate && p.dailyDate!==date){
        p.dailyHistory=[...(p.dailyHistory||[]).filter(x=>x.date!==p.dailyDate),{
          date:p.dailyDate,completed:fs.filter(f=>f.done).length,total:fs.length
        }].slice(-60);
      }
      fs.forEach(f=>{f.done=false;f.completedAt='';f.updatedAt=at;});
      related().forEach(n=>{n.status='todo';n.completedAt='';n.updatedAt=at;});
      p.dailyDate=date;p.updatedAt=at;p.completedAt='';
      persist(true,'Iniciar novo dia da NFA Legends');render();
      api.toast('Checklist do dia iniciado');
    }
    function renderNfa(){
      $('project-delivery-summary').hidden=true;const p=nfaProject();if(!p)return;
      const date=nfaToday();
      if(!p.dailyDate){p.dailyDate=date;p.updatedAt=stamp();persist(true,'Iniciar checklist NFA Legends');}
      const locked=p.dailyDate!==date,fs=nfaFields(),done=fs.filter(f=>f.done).length;
      const displayDate=d=>d?d.split('-').reverse().join('/'):'—';
      $('projects-summary').innerHTML=`<div><strong>${done}<span> / ${fs.length}</span></strong><small>tarefas concluídas</small></div><div><strong>${fs.length-done}</strong><small>tarefas pendentes</small></div><div><strong>${locked?escape(displayDate(p.dailyDate).slice(0,5)):'Hoje'}</strong><small>dia do checklist</small></div><div class="project-total-progress"><span>${fs.length?Math.round(done/fs.length*100):0}% concluído</span><progress value="${done}" max="${fs.length||1}"></progress></div>`;
      $('project-pending-summary').innerHTML=locked?`<div class="nfa-day-alert"><strong>Checklist de ${escape(displayDate(p.dailyDate))}</strong><span>Inicie o dia de hoje para limpar as marcações anteriores e continuar a rotina.</span><button type="button" class="primary" data-nfa-new-day>Iniciar dia ${escape(displayDate(date))}</button></div>`:'';
      const cards=companies().map((c,index)=>{
        const tasks=networks(c.id).flatMap(n=>fields(n.id));
        const completed=tasks.filter(f=>f.done).length;
        return `<section class="nfa-stage"><div class="nfa-stage-head"><span class="nfa-stage-number">0${index+1}</span><div><h3>${escape(c.name)}</h3><p>${completed} de ${tasks.length} concluídas</p><button type="button" class="small-btn project-delete-btn" data-delete-company="${escape(c.id)}">Excluir empresa</button></div><progress value="${completed}" max="${tasks.length||1}"></progress></div><div class="nfa-stage-tasks">${tasks.map(f=>{
          const time=/18h40/i.test(f.label)?'18:40':/12h/i.test(f.label)?'12:00':'';
          const link=/^https:\/\//i.test(f.text)?`<a href="${escape(f.text)}" target="_blank" rel="noopener noreferrer">${escape(f.text)}</a>`:escape(f.text);
          return `<label class="nfa-check-item ${f.done?'is-done':''} ${locked?'is-locked':''}"><input type="checkbox" data-field-done="${escape(f.id)}" ${f.done?'checked':''} ${locked?'disabled':''}><span class="nfa-check-copy"><span class="nfa-task-title">${escape(f.label)} ${time?`<em class="nfa-time">${time}</em>`:''}</span>${f.text?`<span class="nfa-task-note">${link}</span>`:''}</span></label>`;
        }).join('')}</div></section>`;
      }).join('');
      const recent=(p.dailyHistory||[]).slice(-7).reverse();
      $('nfa-daily-board').innerHTML=`<div class="nfa-checklist-bar"><div><strong>Rotina do dia · ${escape(displayDate(p.dailyDate))}</strong><p>Marque as entregas conforme concluir. O progresso fica salvo no seu quadro.</p></div><button type="button" class="small-btn" data-nfa-new-day>${locked?'Iniciar hoje':'Reiniciar dia'}</button></div><div class="nfa-stage-grid">${cards}</div>${recent.length?`<details class="nfa-history"><summary>Histórico dos últimos dias</summary><div>${recent.map(row=>`<span>${escape(displayDate(row.date))} · ${row.completed}/${row.total} tarefas</span>`).join('')}</div></details>`:''}`;
    }
    function renderSummary(){const postCompanies=new Set(companies().map(c=>c.id)),postTotals=delivery().totals(state().projectPosts.filter(r=>postCompanies.has(r.companyId)));const ns=related(),done=ns.filter(n=>n.status==='done').length,ids=new Set(ns.map(n=>n.id)),fs=state().projectFields.filter(f=>ids.has(f.networkId));
      $('projects-summary').innerHTML=`<div><strong>${done}<span> / ${ns.length}</span></strong><small>redes concluídas</small></div><div><strong>${ns.filter(n=>n.status!=='done').length}</strong><small>redes pendentes</small></div><div><strong>${fs.filter(f=>f.done).length}<span> / ${fs.length}</span></strong><small>campos atualizados</small></div><div class="project-total-progress"><span>${ns.length?Math.round(done/ns.length*100):0}% concluído</span><progress value="${done}" max="${ns.length||1}"></progress></div>`;
      const postSummary=$('project-delivery-summary');if(postSummary){postSummary.hidden=!postTotals.planned;postSummary.textContent='Posts do projeto (todos os períodos): '+postTotals.done+' / '+postTotals.planned+' concluídos · '+postTotals.pending+' pendentes';}
      $('project-pending-summary').innerHTML=['todo','doing','info','approval','rejected'].map(s=>`<button type="button" class="project-pending-chip status-${s}" data-pending-status="${s}" aria-pressed="${status===s}">${statuses[s]} <strong>${ns.filter(n=>n.status===s).length}</strong></button>`).join('');
    }
    function renderNavigation(){const cs=companies().filter(c=>c.id===companyId||networks(c.id).some(matches)||!networks(c.id).length&&!search&&!status&&!platform);
      if(!cs.some(c=>c.id===companyId))companyId=cs[0]?.id||'';
      $('project-company-select').innerHTML=cs.map(c=>`<option value="${escape(c.id)}">${escape(c.name)} · ${progress(networks(c.id))}</option>`).join('');$('project-company-select').value=companyId;
      $('project-company-list').innerHTML=cs.map(c=>{const ns=networks(c.id);return `<button class="project-company ${c.id===companyId?'selected':''}" data-company="${escape(c.id)}" aria-pressed="${c.id===companyId}"><span>${escape(c.name)}</span><small>${progress(ns)} redes concluídas</small><progress value="${ns.filter(n=>n.status==='done').length}" max="${ns.length||1}"></progress></button>`;}).join('')||'<p class="hint">Nenhuma empresa neste filtro.</p>';
    }
    function fieldHtml(f){return `<div class="project-field" data-field-id="${escape(f.id)}"><div class="project-field-head"><label class="project-field-check"><input type="checkbox" data-field-done="${escape(f.id)}" ${f.done?'checked':''}><span>${escape(f.label)}</span></label><button class="small-btn" data-copy-field="${escape(f.id)}">Copiar</button></div><label class="sr-only" for="project-text-${escape(f.id)}">${escape(f.label)} — texto editável</label><textarea id="project-text-${escape(f.id)}" data-field-text="${escape(f.id)}" maxlength="10000" rows="${Math.min(9,Math.max(2,f.text.split('\n').length+1))}">${escape(f.text)}</textarea><div class="project-field-meta"><span data-counter="${escape(f.id)}">${Array.from(f.text).length} caracteres</span><span data-field-edit="${escape(f.id)}">${f.text!==f.original?'Texto ajustado':'Texto recebido'}</span></div><details class="project-original"><summary>Ver texto original</summary><p>${escape(f.original)}</p></details></div>`;}
    function networkHtml(n,index){const fs=fields(n.id),open=expanded.has(n.id);const at=n.completedAt||n.updatedAt;
      return `<article class="project-network" data-network="${escape(n.id)}"><div class="project-network-header"><button type="button" class="project-quick-complete ${n.status==='done'?'is-done':''}" data-quick-complete="${escape(n.id)}" aria-pressed="${n.status==='done'}" aria-label="${n.status==='done'?'Reabrir':'Concluir'} ${escape(n.name)}" title="${n.status==='done'?'Reabrir pendência':'Concluir rede'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 12 4 4 8-8"/></svg></button><button class="project-network-toggle" aria-expanded="${open}" aria-controls="project-network-${escape(n.id)}" data-expand="${escape(n.id)}"><span class="project-network-symbol">${escape(n.name.slice(0,2))}</span><span><strong>${escape(n.name)}</strong><small>${fs.filter(f=>f.done).length}/${fs.length} campos atualizados</small></span><span class="project-chevron">${open?'−':'+'}</span></button><label class="project-status-wrap"><span class="sr-only">Status de ${escape(n.name)}</span><select class="project-status status-${escape(n.status)}" data-project-status="${escape(n.id)}">${Object.entries(statuses).map(([k,v])=>`<option value="${k}" ${n.status===k?'selected':''}>${v}</option>`).join('')}</select></label></div><div class="project-network-body" id="project-network-${escape(n.id)}" ${open?'':'hidden'}><div class="project-network-tools"><label class="field">Link da rede social<input data-network-url="${escape(n.id)}" value="${escape(n.url)}" maxlength="2000" placeholder="https://…" type="text" inputmode="url"></label><div class="project-link-actions">${n.url?`<a class="small-btn" href="${escape(n.url)}" target="_blank" rel="noopener noreferrer">Abrir rede ↗</a><button class="small-btn" data-copy-url="${escape(n.id)}">Copiar link</button>`:''}<button class="small-btn" data-copy-network="${escape(n.id)}">Copiar textos da rede</button></div></div><div class="project-fields">${fs.map(fieldHtml).join('')}</div><button type="button" class="small-btn project-add-field" data-add-field="${escape(n.id)}">+ Campo</button><label class="field project-note">${n.status==='info'?'O que falta?':n.status==='rejected'?'Motivo da recusa':'Observações'}<textarea data-network-note="${escape(n.id)}" maxlength="4000" rows="2" placeholder="Pendência, aprovação ou orientação…">${escape(n.note)}</textarea></label><p class="project-last-update">${n.completedAt?'Concluído':'Última atualização'}: ${at?escape(new Date(at).toLocaleString('pt-BR')):'—'}</p></div></article>`;
    }
    function renderContent(){const c=companies().find(c=>c.id===companyId);if(!c){$('project-company-content').innerHTML='<div class="project-empty"><h3>Nenhum resultado</h3><p>Mude os filtros ou adicione uma empresa.</p></div>';return;}
      const ns=networks(c.id).filter(matches);
      if(!visitedCompanies.has(c.id)){if(!ns.some(n=>expanded.has(n.id))&&ns.length)expanded.add(ns[0].id);visitedCompanies.add(c.id);}
      $('project-company-content').innerHTML=`<div class="project-company-heading"><div><p class="project-eyebrow">EMPRESA</p><h2>${escape(c.name)}</h2><p>${progress(networks(c.id))} redes concluídas</p></div><div><button class="small-btn" data-copy-company="${escape(c.id)}">Copiar empresa</button><button class="small-btn" id="project-add-network">+ Rede</button><button type="button" class="small-btn project-delete-btn" data-delete-company="${escape(c.id)}">Excluir empresa</button></div></div><div id="project-posts-mount"></div>${ns.map(networkHtml).join('')||(networks(c.id).length?'<p class="hint">Nenhuma rede desta empresa corresponde aos filtros.</p>':'<p class="hint">Adicione uma rede social para começar.</p>')}`;
    }

    function updateTrashCount(){const b=$('project-trash-open');if(b)b.textContent='Lixeira ('+delivery().trash(state()).length+')';}
    function moveToTrash(kind,id){
      const item=(kind==='project'?state().projects:state().projectCompanies).find(r=>r.id===id);
      if(!item||item.deletedAt)return;
      if(!window.confirm('Mover '+item.name+' para a lixeira por 7 dias? '+(kind==='project'?'As empresas e entregas do projeto serão incluídas.':'As redes e entregas da empresa serão incluídas.')+' Tarefas vinculadas serão preservadas.'))return;
      item.deletedAt=stamp();item.updatedAt=item.deletedAt;persist(true,'Mover '+item.name+' para lixeira');companyId='';pickProject();render();api.toast('Enviado à lixeira · 7 dias para restaurar');
    }
    function renderTrash(){
      const rows=delivery().trash(state()),host=$('project-trash-list');
      host.innerHTML=rows.length?rows.map(r=>{const remaining=Math.max(1,Math.ceil((Date.parse(r.deletedAt)+delivery().TTL-Date.now())/86400000));return '<div class="project-trash-row"><div><strong>'+escape(r.name)+'</strong><small>'+ (r.kind==='project'?'Projeto':'Empresa · '+escape(r.parent))+' · '+remaining+' dia(s) restantes</small></div><button type="button" class="small-btn" data-restore-kind="'+r.kind+'" data-restore-id="'+escape(r.id)+'">Restaurar</button></div>'}).join(''):'<p class="hint">A lixeira está vazia.</p>';
    }
    $('project-delete').onclick=()=>moveToTrash('project',projectId);
    $('project-trash-open').onclick=()=>{renderTrash();$('project-trash-dialog').showModal()};
    $('project-trash-close').onclick=()=>$('project-trash-dialog').close();
    $('project-trash-list').onclick=e=>{
      const b=e.target.closest('[data-restore-id]');if(!b)return;
      const item=(b.dataset.restoreKind==='project'?state().projects:state().projectCompanies).find(r=>r.id===b.dataset.restoreId);
      if(!item?.deletedAt||delivery().expired(item,Date.now())){renderTrash();return;}
      if(b.dataset.restoreKind==='company'&&!delivery().activeProject(state(),item.projectId)){api.toast('Restaure primeiro o projeto desta empresa.');return;}
      item.deletedAt='';item.updatedAt=stamp();persist(true,'Restaurar '+item.name);pickProject();render();renderTrash();api.toast('Restaurado');
    };
    let postsMonth='',postsAccount='',postsCompany='',postEdit='',postCopy=null,postView='list';
    const postFormats={feed:'Feed',stories:'Stories',reels:'Reels',carrossel:'Carrossel',outro:'Outro'},postApprovals={none:'Sem aprovação',pending:'Aguardando',approved:'Aprovado',changes:'Ajustes solicitados'};
    const options=(items,value)=>Object.entries(items).map(([k,v])=>'<option value="'+k+'" '+(k===value?'selected':'')+'>'+v+'</option>').join('');
    const postToday=()=>nfaToday();
    const companyPosts=c=>state().projectPosts.filter(r=>r.companyId===c.id);
    function renderPosts(c){
      const host=$('project-posts-mount');if(!host)return;
      if(postsCompany!==c.id){postsCompany=c.id;postsMonth=postToday().slice(0,7);postsAccount='';postEdit='';postCopy=null;postView='list';}
      const all=companyPosts(c),accounts=[...new Set([...all.map(r=>r.account),...state().projectGoals.filter(g=>g.companyId===c.id&&g.account).map(g=>g.account)])].sort(),rows=all.filter(r=>(!postsMonth||r.date.startsWith(postsMonth))&&(!postsAccount||r.account===postsAccount)).sort((a,b)=>b.date.localeCompare(a.date)||a.title.localeCompare(b.title,'pt-BR')),t=delivery().totals(rows),edit=all.find(r=>r.id===postEdit)||postCopy,goals=state().projectGoals.filter(g=>g.companyId===c.id&&g.month===postsMonth),goal=goals.find(g=>g.account===postsAccount),monthName=postsMonth?new Date(postsMonth+'-15T12:00:00').toLocaleDateString('pt-BR',{month:'long',year:'numeric'}):'Todo o período';
      host.innerHTML='<section class="project-posts"><div class="project-posts-head"><div><h3>Controle de posts · Instagram</h3><p class="hint">Registre a entrega e acompanhe o previsto e o concluído.</p></div><button type="button" class="small-btn" data-post-export>Exportar CSV</button><button type="button" class="small-btn" data-post-report>Copiar relatório</button></div><div class="project-post-totals"><div><small>Previstos</small><strong>'+t.planned+'</strong></div><div><small>Concluídos</small><strong>'+t.done+'</strong></div><div><small>Pendentes</small><strong>'+t.pending+'</strong></div><div><small>Progresso</small><strong>'+t.percent+'%</strong><progress value="'+t.done+'" max="'+(t.planned||1)+'"></progress></div></div>'+
      '<form class="project-post-form"><label>Data<input type="date" name="date" required value="'+escape(edit?.date||postToday())+'"></label><label>Post / entrega<input name="title" required maxlength="200" placeholder="Ex.: Post de anúncio" value="'+escape(edit?.title||'')+'"></label><label>Instagram<input name="account" list="project-post-accounts" required maxlength="31" placeholder="@perfil" value="'+escape(edit?'@'+edit.account:postsAccount?'@'+postsAccount:'')+'"><datalist id="project-post-accounts">'+accounts.map(a=>'<option value="@'+escape(a)+'">').join('')+'</datalist></label><label>Previstos<input name="planned" type="number" min="1" max="10000" required value="'+(edit?.planned||1)+'"></label><label>Concluídos<input name="done" type="number" min="0" max="10000" required value="'+(edit?.done||0)+'"></label><button class="primary" type="submit">'+(postEdit?'Salvar':'Adicionar')+'</button>'+ (edit?'<button type="button" class="small-btn" data-post-cancel>Cancelar</button>':'')+'<details class="project-post-extra" '+(edit?'open':'')+'><summary>Formato, aprovação e link (opcional)</summary><div><label>Formato<select name="format">'+options(postFormats,edit?.format||'feed')+'</select></label><label>Aprovação<select name="approval">'+options(postApprovals,edit?.approval||'none')+'</select></label><label>Link da publicação<input name="link" type="url" maxlength="2000" placeholder="https://…" value="'+escape(edit?.link||'')+'"></label></div></details></form>'+
      '<div class="project-post-filters"><label>Mês<input type="month" data-post-month value="'+escape(postsMonth)+'"></label><button type="button" class="small-btn" data-post-all>Todo o período</button><label>Instagram<select data-post-account><option value="">Todos os perfis</option>'+accounts.map(a=>'<option value="'+escape(a)+'" '+(a===postsAccount?'selected':'')+'>@'+escape(a)+'</option>').join('')+'</select></label><button type="button" class="small-btn" data-post-view="list" aria-pressed="'+(postView==='list')+'">Lista</button><button type="button" class="small-btn" data-post-view="calendar" aria-pressed="'+(postView==='calendar')+'">Calendário</button></div>'+
      (postsMonth?'<div class="project-post-goal"><div><strong>Meta mensal · '+escape(postsAccount?'@'+postsAccount:'Todos os perfis')+'</strong><small>'+(goal?t.done+' / '+goal.target+' concluídos · '+Math.max(0,goal.target-t.done)+' faltam':'Defina uma meta para este mês')+'</small>'+(goal?'<progress value="'+Math.min(t.done,goal.target)+'" max="'+goal.target+'"></progress>':'')+'</div><form data-post-goal><label>Meta<input name="target" type="number" min="1" max="100000" required value="'+(goal?.target||'')+'"></label><button type="submit" class="small-btn">Salvar meta</button>'+(goal?'<button type="button" class="small-btn" data-goal-remove>Remover</button>':'')+'</form></div>':'')+
      (postView==='calendar'&&postsMonth?'<div class="project-post-calendar">'+['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map(d=>'<small>'+d+'</small>').join('')+delivery().calendar(postsMonth).map(date=>date?'<div><b>'+Number(date.slice(-2))+'</b>'+rows.filter(r=>r.date===date).map(r=>'<button type="button" class="post-calendar-event" data-post-edit="'+escape(r.id)+'">'+escape(r.title)+' · '+r.done+'/'+r.planned+'</button>').join('')+'</div>':'<div class="empty-day"></div>').join('')+'</div>':'')+
      '<div class="project-post-rows" '+(postView==='calendar'&&postsMonth?'hidden':'')+'>'+(rows.length?rows.map(r=>'<article class="project-post-row"><div class="project-post-info"><strong>'+escape(r.title)+'</strong><small>'+escape(r.date.split('-').reverse().join('/'))+' · @'+escape(r.account)+' · '+escape(postFormats[r.format]||'Feed')+'</small><small>'+escape(postApprovals[r.approval]||'Sem aprovação')+(r.link?' · <a href="'+escape(r.link)+'" target="_blank" rel="noopener noreferrer">Publicação</a>':'')+'</small></div><div class="project-post-progress"><strong>'+r.done+'/'+r.planned+'</strong><progress value="'+r.done+'" max="'+r.planned+'"></progress></div><div class="project-post-actions"><button type="button" class="small-btn" data-post-plus="'+escape(r.id)+'" '+(r.done>=r.planned?'disabled':'')+' title="Registrar mais uma entrega">+1</button><button type="button" class="small-btn" data-post-edit="'+escape(r.id)+'">Editar</button><button type="button" class="small-btn" data-post-duplicate="'+escape(r.id)+'">Duplicar</button><button type="button" class="small-btn project-delete-btn" data-post-delete="'+escape(r.id)+'">Excluir</button></div></article>').join(''):'<p class="hint">Nenhuma entrega neste período.</p>')+'</div></section>';
      host.querySelector('.project-post-form').onsubmit=e=>{
        e.preventDefault();if(!delivery().activeCompany(state(),c.id))return;
        try{const raw=Object.fromEntries(new FormData(e.target)),values=delivery().validatePost(raw),at=stamp(),current=companyPosts(c).find(r=>r.id===postEdit);if(current)Object.assign(current,values,{updatedAt:at,completedAt:values.done===values.planned?at:''});else state().projectPosts.push({id:identifier(),companyId:c.id,...values,updatedAt:at,completedAt:values.done===values.planned?at:''});postEdit='';postCopy=null;if(postsMonth&&!values.date.startsWith(postsMonth))postsMonth=values.date.slice(0,7);if(postsAccount&&postsAccount!==values.account)postsAccount='';persist(true,'Salvar entrega Instagram');renderPosts(c);renderSummary();api.toast('Entrega registrada');}catch(error){api.toast(error.message)}
      };
      host.querySelector('[data-post-month]').onchange=e=>{postsMonth=e.target.value;renderPosts(c)};
      host.querySelector('[data-post-account]').onchange=e=>{postsAccount=e.target.value;renderPosts(c)};
      host.querySelector('[data-post-all]').onclick=()=>{postsMonth='';postView='list';renderPosts(c)};
      const goalForm=host.querySelector('[data-post-goal]');if(goalForm)goalForm.onsubmit=e=>{e.preventDefault();if(!delivery().activeCompany(state(),c.id))return;try{const values=delivery().validateGoal({month:postsMonth,account:postsAccount,target:new FormData(e.target).get('target')}),at=stamp(),id=c.id+':'+postsMonth+':'+(postsAccount||'*'),current=state().projectGoals.find(g=>g.id===id);if(current)Object.assign(current,values,{updatedAt:at});else state().projectGoals.push({id,companyId:c.id,...values,updatedAt:at,completedAt:''});persist(true,'Salvar meta mensal');renderPosts(c);}catch(error){api.toast(error.message)}};
      host.onclick=e=>{
        const b=e.target.closest('button');if(!b||!delivery().activeCompany(state(),c.id))return;
        if(b.hasAttribute('data-post-cancel')){postEdit='';postCopy=null;renderPosts(c);return;}
        if(b.dataset.postView){postView=b.dataset.postView;if(postView==='calendar'&&!postsMonth)postsMonth=postToday().slice(0,7);renderPosts(c);return;}
        if(b.hasAttribute('data-goal-remove')&&goal){state().projectGoals=state().projectGoals.filter(g=>g.id!==goal.id);persist(true,'Remover meta');renderPosts(c);return;}
        if(b.hasAttribute('data-post-report')){const lines=['RELATÓRIO DE ENTREGAS — '+c.name,monthName,postsAccount?'@'+postsAccount:'Todos os perfis','Previstos: '+t.planned+' | Concluídos: '+t.done+' | Pendentes: '+t.pending,'Progresso: '+t.percent+'%',...(goal?['Meta: '+goal.target+' | Faltam: '+Math.max(0,goal.target-t.done)]:[]),'',...accounts.filter(a=>!postsAccount||a===postsAccount).map(a=>{const x=delivery().totals(rows.filter(r=>r.account===a));return '@'+a+': '+x.done+'/'+x.planned+' concluídos'}),'',...rows.map(r=>r.date.split('-').reverse().join('/')+' | @'+r.account+' | '+r.title+' | '+(postFormats[r.format]||'Feed')+' | '+r.done+'/'+r.planned+' | '+(postApprovals[r.approval]||'Sem aprovação')+(r.link?' | '+r.link:''))];copyText(lines.join('\n'));return;}
        if(b.hasAttribute('data-post-export')){const quote=v=>'"'+String(v??'').replace(/^[=+\-@\t\r]/,"'    function renderLinkedTasks(c)").replace(/"/g,'""')+'"',csv=[['Data','Post','Instagram','Formato','Aprovação','Previstos','Concluídos','Pendentes','Link'],...rows.map(r=>[r.date,r.title,'@'+r.account,postFormats[r.format]||'Feed',postApprovals[r.approval]||'Sem aprovação',r.planned,r.done,r.planned-r.done,r.link||''])].map(r=>r.map(quote).join(';')).join('\r\n'),href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=href;a.download='posts-'+slug(c.name)+'-'+(postsMonth||'todos')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(href),1500);return;}
        const id=b.dataset.postPlus||b.dataset.postEdit||b.dataset.postDelete||b.dataset.postDuplicate,r=companyPosts(c).find(x=>x.id===id);if(!r)return;
        if(b.dataset.postDuplicate){postCopy={...r,done:0,approval:'none',link:''};postEdit='';renderPosts(c);host.querySelector('[name=account]').focus();return;}
        if(b.dataset.postEdit){postCopy=null;postEdit=id;renderPosts(c);host.querySelector('[name=title]').focus();return;}
        if(b.dataset.postDelete){if(!window.confirm('Excluir esta entrega? Você pode desfazer nesta sessão.'))return;state().projectPosts=state().projectPosts.filter(x=>x.id!==id);if(postEdit===id)postEdit='';}
        else if(b.dataset.postPlus&&r.done<r.planned){r.done++;r.updatedAt=stamp();r.completedAt=r.done===r.planned?r.updatedAt:'';}else return;
        persist(true,b.dataset.postDelete?'Excluir entrega':'Concluir mais um post');renderPosts(c);renderSummary();
      };
    }

    function renderLinkedTasks(c){const host=document.createElement('section');host.className='project-linked-tasks';const h=document.createElement('h3');h.textContent='Tarefas desta empresa';host.append(h);const tasks=api.linkedTasks?.(c.id)||[];for(const t of tasks){const b=document.createElement('button');b.type='button';b.className='small-btn';b.textContent=(t.status==='done'?'✓ ':'')+t.title+(t.date?' · '+t.date.split('-').reverse().join('/'):'');b.onclick=()=>api.openTask?.(t);host.append(b);}if(!tasks.length){const p=document.createElement('p');p.className='hint';p.textContent='Vincule as entregas desta empresa a uma tarefa.';host.append(p);}const b=document.createElement('button');b.type='button';b.className='small-btn';b.textContent='+ Nova tarefa';b.onclick=()=>api.newTask?.(c.projectId,c.id);host.append(b);$('project-company-content').querySelector('.project-company-heading').after(host);}
    function render(){updateTrashCount();if(isNfaDaily()){renderNfa();return;}const y=window.scrollY,active=document.activeElement;const selector=active?.dataset.projectStatus?`[data-project-status="${CSS.escape(active.dataset.projectStatus)}"]`:active?.dataset.quickComplete?`[data-quick-complete="${CSS.escape(active.dataset.quickComplete)}"]`:active?.dataset.fieldDone?`[data-field-done="${CSS.escape(active.dataset.fieldDone)}"]`:null;renderSummary();renderNavigation();renderContent();const company=companies().find(c=>c.id===companyId);if(company){renderLinkedTasks(company);renderPosts(company);}pending=false;if(selector)root.querySelector(selector)?.focus({preventScroll:true});window.scrollTo({top:y,left:window.scrollX,behavior:'instant'});}
    function refresh(){if(!root.contains(document.activeElement)||!document.activeElement.matches('input,textarea'))render();else pending=true;}
    function pickProject(){const ps=state().projects.filter(p=>!p.deletedAt);if(!ps.some(p=>p.id===projectId))projectId=ps[0]?.id||'';
      $('project-select').innerHTML=ps.map(p=>`<option value="${escape(p.id)}">${escape(p.name)}</option>`).join('');$('project-select').value=projectId;
      $('project-description').textContent=ps.find(p=>p.id===projectId)?.description||'';
      $('project-delete').disabled=!projectId;$('project-add-company').disabled=!projectId;$('project-report-open').disabled=!projectId;updateTrashCount();
      const daily=isNfaDaily();
      $('projects-heading').textContent=daily?'Rotina de transmissão':'Redes sociais, organizadas.';
      $('projects-layout').hidden=daily;
      $('project-filters').hidden=daily;
      $('nfa-daily-board').hidden=!daily;
      const names=[...new Set(related().map(n=>n.name))].sort();$('project-platform-filter').innerHTML='<option value="">Todas as redes</option>'+names.map(n=>`<option>${escape(n)}</option>`).join('');if(!names.includes(platform))platform='';$('project-platform-filter').value=platform;
    }
    function switchView(next){if(!['tasks','projects','missions','locator'].includes(next))return;if(view==='locator'&&next!==view&&window.CFF_TASKS_LOCATOR_UI?.beforeLeave()===false)return;view=next;document.querySelectorAll('[data-workspace-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.workspaceView===view)));$('tasks-view').hidden=view!=='tasks';root.hidden=view!=='projects';const locator=$('locator-view');if(locator)locator.hidden=view!=='locator';window.CFF_TASKS_LOCATOR_UI?.setVisible(view==='locator');const missions=$('ffcp-missions-view');if(missions)missions.hidden=view!=='missions';$('new-card').hidden=view!=='tasks';$('manage-columns').hidden=view!=='tasks';document.getElementById('ffcp-side-shortcut')?.setAttribute('aria-pressed',String(view==='missions'));if(view==='projects'){pickProject();render();}if(view==='missions')window.CFF_TASKS_MISSIONS_UI?.render();}
    const dialog=$('project-add-dialog'),form=$('project-add-form');let addKind='',addNetworkId='';
    function add(kind){if(kind!=='project'&&!delivery().activeProject(state(),projectId))return;addKind=kind;$('project-add-title').textContent={project:'Novo projeto',company:'Nova empresa',network:'Nova rede social',field:'Novo campo'}[kind];$('project-add-name').value='';$('project-add-extra').value='';$('project-add-extra-label').hidden=kind!=='project';dialog.showModal();$('project-add-name').focus();}
    form.addEventListener('submit',e=>{e.preventDefault();const name=$('project-add-name').value.trim();if(!name)return;const at=stamp(),id=identifier();
      if(addKind==='project'){state().projects.push({id,name,description:$('project-add-extra').value.trim(),updatedAt:at,completedAt:''});projectId=id;companyId='';}
      if(addKind==='company'&&delivery().activeProject(state(),projectId)){state().projectCompanies.push({id,projectId,name,updatedAt:at,completedAt:''});companyId=id;}
      if(addKind==='network'&&delivery().activeCompany(state(),companyId)){state().projectNetworks.push({id,companyId,name,status:'todo',url:'',note:'',updatedAt:at,completedAt:''});state().projectFields.push({id:id+'-description',networkId:id,label:'Descrição',original:'',text:'',done:false,updatedAt:at,completedAt:''});expanded.add(id);}
      if(addKind==='field'&&addNetworkId&&delivery().activeCompany(state(),state().projectNetworks.find(n=>n.id===addNetworkId)?.companyId)){state().projectFields.push({id,networkId:addNetworkId,label:name,original:'',text:'',done:false,updatedAt:at,completedAt:''});const n=state().projectNetworks.find(n=>n.id===addNetworkId);if(n?.status==='done'){n.status='doing';n.completedAt='';n.updatedAt=at;}expanded.add(addNetworkId);}
      search='';status='';platform='';$('project-search').value='';$('project-status-filter').value='';persist(true,'Adicionar '+{project:'projeto',company:'empresa',network:'rede',field:'campo'}[addKind]);dialog.close();pickProject();render();api.toast('Adicionado ao projeto');
    });
    $('project-add-close').addEventListener('click',()=>dialog.close());$('project-add-cancel').addEventListener('click',()=>dialog.close());
    document.querySelectorAll('[data-workspace-view]').forEach(b=>b.addEventListener('click',()=>switchView(b.dataset.workspaceView)));
    $('project-select').addEventListener('change',e=>{projectId=e.target.value;companyId='';platform='';pickProject();render();});
    $('project-new').addEventListener('click',()=>add('project'));$('project-add-company').addEventListener('click',()=>add('company'));
    $('project-search').addEventListener('input',e=>{search=e.target.value.trim().toLocaleLowerCase('pt-BR');render();});
    $('project-status-filter').addEventListener('change',e=>{status=e.target.value;render();});$('project-platform-filter').addEventListener('change',e=>{platform=e.target.value;render();});
    $('project-company-select').addEventListener('change',e=>{companyId=e.target.value;render();});
    root.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
      if(b.dataset.deleteCompany){moveToTrash('company',b.dataset.deleteCompany);return;}
      if(b.hasAttribute('data-nfa-new-day')){startNfaDay();return;}
      if(b.dataset.quickComplete)quickComplete(b.dataset.quickComplete);
      if(b.dataset.pendingStatus){status=status===b.dataset.pendingStatus?'':b.dataset.pendingStatus;$('project-status-filter').value=status;render();}
      if(b.dataset.company){companyId=b.dataset.company;render();}
      if(b.dataset.expand){expanded.has(b.dataset.expand)?expanded.delete(b.dataset.expand):expanded.add(b.dataset.expand);const body=$('project-network-'+b.dataset.expand);body.hidden=!expanded.has(b.dataset.expand);b.setAttribute('aria-expanded',String(!body.hidden));b.querySelector('.project-chevron').textContent=body.hidden?'+':'−';}
      if(b.dataset.copyField)copyText(state().projectFields.find(f=>f.id===b.dataset.copyField)?.text||'');
      if(b.dataset.copyNetwork)copyText(fields(b.dataset.copyNetwork).map(f=>`${f.label}\n${f.text}`).join('\n\n'));
      if(b.dataset.copyCompany)copyText(networks(b.dataset.copyCompany).map(n=>`${n.name}\n\n${fields(n.id).map(f=>`${f.label}\n${f.text}`).join('\n\n')}`).join('\n\n────────\n\n'));
      if(b.dataset.copyUrl)copyText(state().projectNetworks.find(n=>n.id===b.dataset.copyUrl)?.url||'');
      if(b.id==='project-add-network')add('network');
      if(b.dataset.addField){addNetworkId=b.dataset.addField;add('field');}
    });
    root.addEventListener('change',e=>{const t=e.target;if(t.dataset.projectStatus)setStatus(t.dataset.projectStatus,t.value);if(t.dataset.fieldDone)toggleField(t.dataset.fieldDone,t.checked);});
    root.addEventListener('input',e=>{const t=e.target;
      if(t.dataset.fieldText){const f=state().projectFields.find(f=>f.id===t.dataset.fieldText);if(!f)return;f.text=t.value;f.updatedAt=stamp();if(f.done){f.done=false;f.completedAt='';t.closest('.project-field').querySelector('input[type=checkbox]').checked=false;const n=state().projectNetworks.find(n=>n.id===f.networkId);if(n?.status==='done'){n.status='doing';n.completedAt='';n.updatedAt=f.updatedAt;pending=true;}}
        root.querySelector(`[data-counter="${CSS.escape(f.id)}"]`).textContent=Array.from(f.text).length+' caracteres';root.querySelector(`[data-field-edit="${CSS.escape(f.id)}"]`).textContent=f.text!==f.original?'Texto ajustado':'Texto recebido';
        const card=t.closest('.project-network'),fs=fields(f.networkId),n=state().projectNetworks.find(n=>n.id===f.networkId);
        card.querySelector('.project-network-toggle small').textContent=fs.filter(f=>f.done).length+'/'+fs.length+' campos atualizados';
        if(n){n.updatedAt=f.updatedAt;const select=card.querySelector('.project-status');select.value=n.status;select.className='project-status status-'+n.status;}
        persist();renderSummary();}
      if(t.dataset.networkNote)updateNetwork(t.dataset.networkNote,{note:t.value});
      if(t.dataset.networkUrl)t.setCustomValidity('');
    });
    root.addEventListener('focusout',e=>{const t=e.target;
      if(t.dataset.networkUrl){try{const value=url(t.value.trim());updateNetwork(t.dataset.networkUrl,{url:value});t.value=value;
        const actions=t.closest('.project-network-tools').querySelector('.project-link-actions');actions.querySelectorAll('a,[data-copy-url]').forEach(x=>x.remove());
        if(value){const a=document.createElement('a');a.className='small-btn';a.href=value;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Abrir rede ↗';const b=document.createElement('button');b.className='small-btn';b.type='button';b.dataset.copyUrl=t.dataset.networkUrl;b.textContent='Copiar link';actions.prepend(a,b);}
      }catch(error){t.setCustomValidity(error.message);t.reportValidity();return;}}
      setTimeout(()=>{if(pending&&!root.contains(document.activeElement))refresh();},0);
    });
    $('project-undo').addEventListener('click',undo);
    $('project-redo').addEventListener('click',()=>{const result=history.redo();if(!result.applied&&result.conflicts)api.toast('Não foi possível refazer: há alterações mais recentes relacionadas.');});
    $('project-quick-undo').addEventListener('click',undo);
    document.addEventListener('keydown',e=>{
      if(view!=='projects'||!(e.ctrlKey||e.metaKey)||e.altKey||e.target.closest('input,textarea,[contenteditable="true"]')||document.querySelector('dialog[open]'))return;
      if(e.key.toLowerCase()==='z'){e.preventDefault();if(e.shiftKey)history.redo();else undo();}
      else if(e.key.toLowerCase()==='y'){e.preventDefault();history.redo();}
    });
    const reportDialog=$('project-report-dialog');
    function reportData(){return window.CFF_TASKS_PROJECT_REPORTS.report({state:state(),projectId,companyId,scope:$('project-report-scope').value,matches,filters:{search,status,platform}});}
    function reportPreview(){const data=reportData(),includeTexts=$('project-report-texts').checked,format=$('project-report-format').value;
      $('project-report-preview').value=format==='json'?JSON.stringify(data,null,2):window.CFF_TASKS_PROJECT_REPORTS.text(data,includeTexts);
      $('project-report-count').textContent=`${data.summary.companies} empresas · ${data.summary.networks} redes · ${data.summary.fields} campos${format==='xlsx'?' · Abas: Resumo, Redes e Campos':''}`;
    }
    $('project-report-open').addEventListener('click',()=>{reportPreview();reportDialog.showModal();});
    $('project-report-close').addEventListener('click',()=>reportDialog.close());
    ['project-report-scope','project-report-format','project-report-texts'].forEach(id=>$(id).addEventListener('change',reportPreview));
    $('project-report-copy').addEventListener('click',()=>copyText(window.CFF_TASKS_PROJECT_REPORTS.text(reportData(),$('project-report-texts').checked)));
    $('project-report-download').addEventListener('click',()=>{
      const data=reportData(),format=$('project-report-format').value,includeTexts=$('project-report-texts').checked;
      const blob=format==='xlsx'?window.CFF_TASKS_PROJECT_REPORTS.workbook(data,includeTexts):new Blob([format==='json'?JSON.stringify(data,null,2):window.CFF_TASKS_PROJECT_REPORTS.text(data,includeTexts)],{type:format==='json'?'application/json;charset=utf-8':'text/plain;charset=utf-8'});
      const href=URL.createObjectURL(blob),a=document.createElement('a');a.href=href;a.download=`relatorio-${slug(data.project?.name||'projeto')}-${data.scope}-${data.generatedAt.slice(0,10)}.${{text:'txt',json:'json',xlsx:'xlsx'}[format]}`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),1500);api.toast('Relatório gerado');
    });
    window.addEventListener('pagehide',()=>{if(timer){clearTimeout(timer);api.save();}});
    pickProject();render();
    return {refresh:()=>{history.sync();pickProject();if($('project-trash-dialog').open)renderTrash();refresh();},refreshTasks:()=>{if(view!=='projects')return;root.querySelector('.project-linked-tasks')?.remove();const c=companies().find(c=>c.id===companyId);if(c)renderLinkedTasks(c);},switchView};
  }
  let baseline=null;
  function seedBaseline(key,id){if(!baseline){baseline={};seed(baseline);}return baseline[key]?.find(row=>row.id===id);}
  window.CFF_TASKS_PROJECTS = {keys,normalise,seed,seedBaseline,mount};
})();
