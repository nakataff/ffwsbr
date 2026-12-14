(function () {
  'use strict';
  const clone = value => JSON.parse(JSON.stringify(value));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const lists = ['tasks', 'templates', 'notes', 'usefulLinks', 'dailyPosts', 'services', 'columns', 'platforms', 'tags', 'projects', 'projectCompanies', 'projectNetworks', 'projectFields', 'projectPosts', 'projectPurged', 'projectGoals', 'taskDeleted'];
  // Realtime Database omits empty arrays. Repair older board payloads before validation.
  function decode(payload) {
    if (!payload) return null;
    const state = typeof payload.stateJson === 'string' ? JSON.parse(payload.stateJson) : clone(payload.state || payload);
    if (!state || ![1, 2, 3, 4, 5].includes(state.version)) throw Error('Quadro da nuvem inválido');
    lists.forEach(key => { if (state[key] == null) state[key] = key === 'services' ? clone(window.CFF_TASKS_DEFAULT_SERVICES || []) : []; });
    state.tasks.forEach(task => {
      ['platforms', 'tags', 'links', 'subtasks', 'attachments', 'history', 'copies'].forEach(key => { if (task[key] == null) task[key] = []; });
    });
    return state;
  }
  function fields(base, local, remote) {
    const result = clone(remote || {});
    for (const key of new Set([...Object.keys(base || {}), ...Object.keys(local || {})])) {
      if (same(base?.[key], local?.[key])) continue;
      if (local?.[key] === undefined) delete result[key];
      else if (key === 'copies' && Array.isArray(local[key])) result[key] = mergeCopies(base?.[key] || [], local[key], remote?.[key] || []);
      else if (key === 'completedDates') result[key] = fields(base?.[key], local[key], remote?.[key]);
      else result[key] = clone(local[key]);
    }
    return result;
  }
  function mergeCopies(base, local, remote) {
    const before=new Map(base.map(c=>[c.id,c])),after=new Map(local.map(c=>[c.id,c])),current=new Map(remote.map(c=>[c.id,clone(c)]));
    for(const [id,item] of before)if(!after.has(id)&&(!current.has(id)||same(item,current.get(id))))current.delete(id);
    for(const [id,item] of after){const previous=before.get(id);if(!previous)current.set(id,clone(item));else if(!same(previous,item))current.set(id,fields(previous,item,current.get(id)||previous));}
    return [...current.values()];
  }
  function reconcileDeleted(state,...sources){const ids=new Set([state,...sources].flatMap(s=>(s?.taskDeleted||[]).map(r=>r.id)));state.taskDeleted=[...ids].map(id=>({id}));state.tasks=(state.tasks||[]).filter(t=>!ids.has(t.id));return state;}
  // Apply only this device's edits to the latest server state, preserving other edits.
  function merge(base, local, remote) {
    if (!base) {const result=reconcileDeleted(clone(local),remote);window.CFF_TASKS_PROJECT_DELIVERIES?.purge(result);return result;}
    const result = fields(base, local, remote);
    lists.forEach(key => {
      const before = new Map((base[key] || []).map(item => [item.id, item]));
      const after = new Map((local[key] || []).map(item => [item.id, item]));
      const current = new Map((remote[key] || []).map(item => [item.id, clone(item)]));
      before.forEach((item, id) => { if (!after.has(id) && !(key==='tasks' && current.has(id) && !same(item,current.get(id)))) current.delete(id); });
      after.forEach((item, id) => {
        // Two devices may initialise the same supplied project at once.
        // Compare against its original defaults so untouched seed data cannot erase edits.
        const previous = before.get(id) || (current.has(id) && window.CFF_TASKS_PROJECTS?.keys.includes(key)
          ? window.CFF_TASKS_PROJECTS.seedBaseline(key, id) : undefined);
        if (!previous) current.set(id, clone(item));
        else if (!same(previous, item)) current.set(id, fields(previous, item, current.get(id) || previous));
      });
      // Reordering columns is an explicit edit; otherwise preserve the remote order.
      const ordered = key === 'columns' && !same((base[key] || []).map(x => x.id), (local[key] || []).map(x => x.id));
      result[key] = ordered ? [...after.keys(), ...[...current.keys()].filter(id => !after.has(id))].filter(id => current.has(id)).map(id => current.get(id)) : [...current.values()];
    });
    result.settings = fields(base.settings, local.settings, remote.settings);
    // Permanent tombstones prevent stale offline edits and built-in seeds from resurrecting purged content.
    result.projectPurged=[...new Map([...(remote.projectPurged||[]),...(local.projectPurged||[])].map(r=>[r.id,r])).values()];
    reconcileDeleted(result,base,local,remote);
    window.CFF_TASKS_PROJECT_DELIVERIES?.purge(result);
    return result;
  }
  window.CFF_TASKS_SYNC = { decode, merge, same, reconcileDeleted };
})();

