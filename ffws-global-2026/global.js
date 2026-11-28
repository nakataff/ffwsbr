(() => {
  'use strict';

  const CONFIG = window.FFWS_GLOBAL_2026_CONFIG || {
    teamsUrl: 'ffws-global-2026/teams.json',
    stagesUrl: 'ffws-global-2026/stages.json?v=20261128-fluxo-campeao-v1',
    playersUrl: 'ffws-global-2026/players.json?v=20261128-fluxo-campeao-v1',
    datesUrl: 'ffws-global-2026/dates.json?v=20261118-fase2-09h-v1'
  };
  const PAGE_PREFIX = 'ffws-global-2026-';
  const STAGE_MULTI_PAGES = {
    classificatoria: PAGE_PREFIX + 'classificatoria',
    segundaFase: PAGE_PREFIX + 'segunda-fase'
  };
  const PAGE_IDS = new Set([
    'ffws-global-2026-classificatoria', 'ffws-global-2026-segunda-fase', 'ffws-global-2026-final', 'ffws-global-2026-last-chance',
    'ffws-global-2026-equipes', 'ffws-global-2026-datas', 'ffws-global-2026-selecoes',
    'ffws-global-2026-stats', 'ffws-global-2026-notas', 'ffws-global-2026-comparar', 'ffws-global-2026-formato'
  ]);
  const LIVE_PAGES = new Set(['classificatoria', 'segunda-fase', 'last-chance', 'stats'].map(page => PAGE_PREFIX + page));
  const LIVE_TTL = 90000;
  const state = {
    loading: null,
    liveEvents: {},
    liveLoading: null,
    liveCheckedAt: 0,
    liveError: false,
    loaded: false,
    statsInitialStageSet: false,
    playersLoading: null,
    playersLoaded: false,
    teams: [],
    stages: null,
    players: { players: [], entries: [] },
    dates: { stages: [] },
    groups: null,
    groupsLoading: null,
    stageFilter: {
      classificatoria: { period: 'all', map: 'all', drop: 'all' },
      segundaFase: { period: ['1'], map: [], drop: [] },
      lastChance: { period: 'all', map: 'all', drop: 'all' },
      final: { period: 'all', map: 'all', drop: 'all' }
    },
    stageOpenMulti: '',
    selectionWeek: '',
    selectionWeekStage: 'segundaFase',
    selectionTab: 'torneio',
    statsFilters: { stage: 'classificatoria', days: [], maps: [] },
    statsEvolution: { metric: 'position', teams: [], view: 'day', day: '', drop: '', colors: {}, showValues: false, markers: 'dot' },
    statsEvolutionPlayers: { metric: 'kills', players: null, search: '' },
    notesFilters: { mode: 'day', stage: ['classificatoria'], team: [], role: [], day: [], map: [], drop: [], halfMatches: true },
    notesOpenMulti: '',
    notesPage: 0,
    notesRecordPages: { drops: 0, days: 0, averages: 0 },
    compareFilters: { stage: 'classificatoria', roles: [], day: 'all', map: 'all' },
    comparePlayers: { p1: '', p2: '' },
    compareNextSlot: 3,
    compareAccountPreferenceApplied: false,
    statsStage: 'segundaFase',
    dropReport: { mode: 'drop', key: '', tab: 'summary', teamSort: 'points', playerSort: 'kills', playerTeams: [], teamDetail: '' }
  };

  const S2_WEEKS = CONFIG.selectionWeeks || {};
  const S2_SECOND_PHASE_WEEKS = CONFIG.secondPhaseWeeks || {};

  const escapeHtml = value => String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
  const number = value => Number(value) || 0;
  const nullableNumber=value=>value===null||value===undefined||value===''?null:number(value);
  const addKnown=(sum,value)=>sum===null||nullableNumber(value)===null?null:sum+number(value);
  const formatKnown=value=>value===null||value===undefined?'—':number(value).toLocaleString('pt-BR');
  const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/gi, '').toUpperCase();
  const jsAttr = value => String(value || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

  async function getJson(url) {
    const response = await fetch(url, { cache: 'default' });
    if (!response.ok) throw new Error(`Falha ao carregar ${url}`);
    return response.json();
  }

  function loadData() {
    if (state.loaded) return Promise.resolve(state);
    if (state.loading) return state.loading;
    state.loading = Promise.all([
      getJson(CONFIG.teamsUrl),
      getJson(CONFIG.stagesUrl),
      getJson(CONFIG.datesUrl)
    ]).then(([teams, stages, dates]) => {
      state.teams = Array.isArray(teams?.teams) ? teams.teams : [];
      state.stages = stages || {};
      if (!state.statsInitialStageSet) {
        if (stageEvents('final').some(event => eventResults(event).length)) {
          state.statsFilters.stage = 'final';
          state.statsStage = 'final';
        }
        state.statsInitialStageSet = true;
      }
      state.dates = dates || { stages: [] };
      state.loaded = true;
      return state;
    }).finally(() => { state.loading = null; });
    return state.loading;
  }

  // The Camp publishes canonical IDs and one complete result per drop.
  // Adapt them to the public tables without treating round-level player totals as drop data.
  function liveStageEvents(records) {
    const byStage = {};
    const names = new Map(state.teams.map(team => [team.id, team.name]));
    for (const round of state.dates.rounds || []) {
      const record = records?.[round.key];
      const ids = record?.participants;
      if (!Array.isArray(ids) || ids.length !== 12 || new Set(ids).size !== 12 || ids.some(id => !names.has(id)) || !Array.isArray(record.drops)) continue;
      record.drops.forEach((drop, index) => {
        if (!drop || (round.matches && index >= round.matches)) return;
        const results = ids.map(id => {
          const position = drop.placements?.[id], kills = drop.kills?.[id], points = drop.points?.[id];
          if (!Number.isInteger(position) || position < 1 || position > 12 || !Number.isInteger(kills) || kills < 0 || !Number.isInteger(points) || points < kills) return null;
          return {team: names.get(id), position, kills, points, placementPoints: points - kills, booyah: position === 1 ? 1 : 0};
        });
        if (results.some(row => !row) || new Set(results.map(row => row.position)).size !== 12) return;
        const roundDrop = index + 1;
        // Keep each drop unique within a calendar day, even when two sessions both start at Q1.
        const dropNumber = round.stage === 'classificatoria' ? ((round.session || 1) - 1) * round.matches + roundDrop : roundDrop;
        (byStage[round.stage] ||= []).push({day: round.day, round: round.round, session: round.session, groups: round.groups, time: round.time, roundDrop, drop: dropNumber, date: round.date, map: typeof drop.map === 'string' ? drop.map : '', results});
      });
    }
    return byStage;
  }

  function loadLiveResults(force = false) {
    if (state.liveLoading) return state.liveLoading;
    if (!force && state.liveCheckedAt && Date.now() - state.liveCheckedAt < LIVE_TTL) return Promise.resolve();
    const database = String(window.CFF_CONFIG?.firebase?.databaseURL || '').replace(/\/$/, '');
    if (!database) return Promise.resolve();
    state.liveLoading = fetch(database + '/ffwsLive/global-2026/rounds.json', {cache: 'no-cache', signal: window.AbortSignal?.timeout?.(7000)})
      .then(response => { if (!response.ok) throw Error('Resultados indisponíveis'); return response.json(); })
      .then(records => {
        state.liveEvents = liveStageEvents(records);
        state.liveError = false;
        // Reports are computed from the latest results, including corrected drops.
        window.__ffwsGlobalDropReportCache = null;
      })
      .catch(() => { state.liveError = true; })
      .finally(() => { state.liveCheckedAt = Date.now(); state.liveLoading = null; });
    return state.liveLoading;
  }

  function liveStatus() {
    return state.liveError ? '<p class="ffws-global-format-intro" role="status">Não foi possível consultar os resultados agora. Os últimos dados carregados foram mantidos.</p>' : '';
  }

  function loadGroupsData() {
    if(state.groups)return Promise.resolve(state.groups);
    if(state.groupsLoading)return state.groupsLoading;
    state.groupsLoading=getJson(CONFIG.groupsUrl||'ffws-global-2026/groups.json?v=20261018')
      .then(data=>{state.groups=data;return data})
      .catch(()=>null) // A missing groups file must not block results or invent group membership.
      .finally(()=>{state.groupsLoading=null});
    return state.groupsLoading;
  }

  function loadPlayersData() {
    if (state.playersLoaded) return Promise.resolve(state.players);
    if (state.playersLoading) return state.playersLoading;
    state.playersLoading = getJson(CONFIG.playersUrl).then(players => {
      state.players = players || { players: [], entries: [] };
      state.playersLoaded = true;
      return state.players;
    }).finally(() => { state.playersLoading = null; });
    return state.playersLoading;
  }

  function hero(title, subtitle) {
    return `<section class="ffws-global-hero">
      <div class="ffws-global-brand"><img src="/ffws-global-2026/Free_Fire_World_Series_2021_icon_allmode.png" width="86" height="67" alt="Free Fire World Series" decoding="async"><div class="ffws-global-kicker">FFWS GLOBAL FINALS 2026</div></div>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(subtitle)}</p>
      <div class="ffws-global-event-meta"><span>6 a 28 de novembro de 2026</span><span>Bangkok, Tailândia</span><span>24 equipes • Presencial • Garena</span><span>Reach Your Prime</span></div>
      ${state.stages.finished?'':'<a class="ffws-global-pred-link" href="/interacoes.html#palpites" aria-label="Participar dos palpites da rodada do Mundial">🎯 Fazer meus palpites <span aria-hidden="true">↗</span></a>'}
    </section>`;
  }

  function statsIntro() {
    return `<div class="ffws-global-stats-intro">
      <a class="ffws-global-analysis-feature" href="/ffws-global-2026/stats/raio-x/" aria-labelledby="ffws-global-analysis-title" aria-describedby="ffws-global-analysis-summary">
        <span class="ffws-global-analysis-graphic" aria-hidden="true"><i></i><i></i><i></i></span>
        <h2 id="ffws-global-analysis-title">Raio-X do Mundial</h2>
        <p id="ffws-global-analysis-summary">Compare jogadores e equipes, acompanhe a evolução rodada a rodada e explore os recordes.</p>
        <span class="ffws-global-analysis-action">Abrir Raio-X <span aria-hidden="true">↗</span></span>
      </a>
      ${hero('Estatísticas Gerais', 'Indicadores e rankings das equipes da FFWS Global Finals 2026')}
    </div>`;
  }

  function stageNavigation(stageKey) {
    const stages = [
      ['classificatoria', 'Knockout • Fase 1', '/ffws-global-2026/classificatoria'],
      ['segundaFase', 'Knockout • Fase 2', '/ffws-global-2026/segunda-fase'],
      ['lastChance', 'Repescagem', '/ffws-global-2026/last-chance'],
      ['final', 'Grande Final', '/ffws-global-2026/final']
    ];
    const index = stages.findIndex(stage => stage[0] === stageKey);
    if (index < 0) return '';
    const link = (stage, direction) => {
      const page = stage[0] === 'segundaFase' ? 'segunda-fase' : stage[0] === 'lastChance' ? 'last-chance' : stage[0];
      const text = direction === 'prev' ? `← ${stage[1]}` : `${stage[1]} →`;
      return `<a class="ffws-global-phase-link is-${direction}" href="${stage[2]}" aria-label="${direction === 'prev' ? 'Voltar para' : 'Ir para'} ${stage[1]}" onclick="if(!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){navigate('ffws-global-2026-${page}');return false;}">${text}</a>`;
    };
    return `<nav class="ffws-global-phase-navigation" aria-label="Navegar entre fases">${index > 0 ? link(stages[index - 1], 'prev') : ''}${index < stages.length - 1 ? link(stages[index + 1], 'next') : ''}</nav>`;
  }

  function stageLabel(key){return {classificatoria:'Knockout • Fase 1',segundaFase:'Knockout • Fase 2',lastChance:'Repescagem • Last Chance',final:'Grande Final'}[key]||key;}

  function stageFormat(stageKey) {
    return state.stages?.format?.[stageKey] || {};
  }

  function teamByName(name) {
    const key = normalize(name);
    return state.teams.find(team => [team.name, team.abbreviation, team.id, team.wikiName].some(alias => alias && normalize(alias) === key)) || null;
  }

  function logo(teamName) {
    const localTeam = teamByName(teamName);
    const canonical = window.cffResolveGlobalTeamLogo?.(teamName) || window.CFF_GLOBAL_TEAM_LOGOS?.logos?.[normalize(teamName)];
    if (canonical) return canonical;
    const sheetLogo = window.cffFindLiveTeamLogo?.(teamName) || window.cffFindLiveTeamLogo?.(localTeam?.abbreviation);
    if (sheetLogo) return sheetLogo;
    if (localTeam?.logo && localTeam.logo !== 'escudo.webp') return localTeam.logo;
    try {
      if (typeof window.getTeamLogoByAliases === 'function') {
        const resolved = window.getTeamLogoByAliases(teamName);
        if (resolved && resolved !== 'escudo.webp') return resolved;
      }
      if (window.logos && typeof window.logos === 'object') {
        const direct = window.logos[teamName] || window.logos[String(teamName || '').toUpperCase()];
        if (direct) return direct;
      }
    } catch (_) {}
    return 'escudo.webp';
  }

  function abbreviation(teamName) {
    return teamByName(teamName)?.abbreviation || String(teamName || '—');
  }

  function rosterPlayers() {
    return Array.isArray(state.players?.players) ? state.players.players : [];
  }

  function currentRosterPlayers() {
    return rosterPlayers().filter(player => !player?.left && normalize(player?.rosterStatus) !== 'SAIU');
  }

  function playersForTeam(teamName) {
    return currentRosterPlayers()
      .filter(player => normalize(player.team) === normalize(teamName))
      .sort((a, b) => Number(b.starter) - Number(a.starter)
        || Number(b.captain) - Number(a.captain)
        || number(a.order) - number(b.order)
        || String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'));
  }

  function rosterPlayerByName(name, teamName = '') {
    const nameKey = normalize(name);
    const teamKey = normalize(teamName);
    return rosterPlayers().find(player => {
      const aliases = [player.name, player.sourceName, ...(Array.isArray(player.aliases) ? player.aliases : [])];
      const nameMatch = aliases.some(alias => normalize(alias) === nameKey);
      return nameMatch && (!teamKey || normalize(player.team) === teamKey);
    }) || null;
  }

  function playerRoleLabel(player) {
    const role = String(player?.roleShort || player?.role || '').toUpperCase();
    if (role === 'GRAN') return 'Granadeiro';
    if (role === 'SUP') return 'Suporte';
    if (role === '3') return '3º homem';
    return role === 'RUSH' ? 'Rush' : (player?.role || 'Função não informada');
  }

  function playerBadges(player) {
    const badges = [];
    if (player?.captain) badges.push('<span class="ffws-global-roster-badge captain">Capitão</span>');
    if (player?.rookie) badges.push('<span class="ffws-global-roster-badge rookie">Estreante</span>');
    if (player?.highlight) badges.push('<span class="ffws-global-roster-badge highlight">Destaque</span>');
    return badges.join('');
  }

  function playerPhoto(player, large=false) {
    const official = large ? player?.photoLarge || player?.photo : player?.photo;
    if (/^ffws-global-2026\/photos\/(?:160|480)\/[a-z0-9-]+\.webp$/.test(official || '')) return '/'+official;
    const explicit = player?.photo || player?.image || '';
    if (typeof window.cffResolvePlayerPhoto === 'function') return window.cffResolvePlayerPhoto(player?.name || player?.player, explicit);
    return explicit || 'silhueta.webp';
  }

  function teamCell(teamName, subtitle = '') {
    const team = teamByName(teamName);
    const full = team?.name || teamName || 'A definir';
    const short = team?.abbreviation || full;
    const content = `<img loading="lazy" decoding="async" src="${escapeHtml(logo(full))}" data-cff-global-team-logo="${escapeHtml(full)}" alt="" onerror="this.onerror=null;this.src='escudo.webp'">
      <span class="ffws-global-team-name"><strong><span class="ffws-global-desktop">${escapeHtml(full)}</span><span class="ffws-global-mobile">${escapeHtml(short)}</span></strong>${subtitle ? `<small>${escapeHtml(subtitle)}</small>` : ''}</span>
    `;
    return `<td class="team-col">${team ? `<a class="ffws-global-team-cell ffws-global-team-link" href="/ffws-global-2026/equipe?time=${encodeURIComponent(team.id)}" aria-label="Ver equipe ${escapeHtml(full)}">${content}</a>` : `<div class="ffws-global-team-cell">${content}</div>`}</td>`;
  }

  function formatPanel(stageKey, hideTitle=false) {
    const format=stageFormat(stageKey),stats=Array.isArray(format.stats)?format.stats:[],rules=Array.isArray(format.rules)?format.rules:[],pools=Array.isArray(format.pools)?format.pools:[],days=Array.isArray(format.matchdays)?format.matchdays:[];
    return `<section class="ffws-global-format" aria-label="Formato de ${escapeHtml(format.label||stageLabel(stageKey))}"><div>${hideTitle?'':`<h2>${escapeHtml(format.label||'Formato da fase')}</h2>`}${format.dateLabel?`<strong class="ffws-global-phase-date">${escapeHtml(format.dateLabel)}</strong>`:''}${format.timeLabel?`<span class="ffws-global-format-time">${escapeHtml(format.timeLabel)}</span>`:''}<p>${escapeHtml(format.description||'Formato e regras a confirmar.')}</p></div>
      ${stats.length?`<div class="ffws-global-format-stats">${stats.map(item=>`<div><strong>${escapeHtml(item.value)}</strong><span>${escapeHtml(item.label)}</span></div>`).join('')}</div>`:''}
      ${rules.length?`<ul class="ffws-global-format-rules">${rules.map(rule=>`<li>${escapeHtml(rule)}</li>`).join('')}</ul>`:''}
      ${pools.length?`<div class="ffws-global-format-subsection"><h3>Entrada na Fase 2</h3><div class="ffws-global-format-pools">${pools.map(pool=>`<article><small>${escapeHtml(pool.name)}</small><strong>${escapeHtml(pool.positions)}</strong><span>${escapeHtml(pool.entry)}</span></article>`).join('')}</div></div>`:''}
      ${days.length?`<div class="ffws-global-format-subsection"><h3>Como funciona cada dia</h3><div class="ffws-global-progression">${days.map(day=>`<article><header><strong>Dia ${number(day.day)}</strong><time datetime="${escapeHtml(day.date)}">${escapeHtml(day.dateLabel)} · ${escapeHtml((format.timeLabel||'').split(' •')[0])}</time></header><p>${escapeHtml(day.entrants)}</p><b>${escapeHtml(day.advance)}</b><span>${escapeHtml(day.remaining)}</span></article>`).join('')}</div></div>`:''}
      ${!hideTitle?`<div class="ffws-global-format-links"><a href="/ffws-global-2026/formato" onclick="if(!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){navigate('ffws-global-2026-formato');return false;}">Ver o formato completo</a><a href="/ffws-global-2026/datas" onclick="if(!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){navigate('ffws-global-2026-datas');return false;}">Ver calendário e confrontos →</a></div>`:''}
    </section>`;
  }

  function renderFormat(){
    const root=document.getElementById('ffws-global-2026-formato-content');if(!root)return;
    const order=['classificatoria','segundaFase','lastChance','final'];
    root.innerHTML=`<div class="ffws-global-shell">${hero('Formato do Mundial','Entenda as fases, a classificação e a disputa pelo título')}<section class="ffws-global-panel"><div class="ffws-global-panel-inner"><h2>O caminho até o título</h2><p class="ffws-global-format-intro">24 equipes começam a disputa. A Fase 2 classifica oito finalistas e a repescagem define as quatro últimas vagas. Na Grande Final, os 12 times jogam Champion Rush com ativação em 110 pontos e sem limite de quedas.</p><p class="ffws-global-timezone">Todos os horários abaixo são de Brasília (UTC−3).</p></div></section><div class="ffws-global-format-accordion">${order.map((key,i)=>`<details ${i===0?'open':''}><summary><span class="ffws-global-format-step">${i+1}</span><span><strong>${escapeHtml(stageFormat(key).label||stageLabel(key))}</strong><small>${escapeHtml(stageFormat(key).dateLabel||'')}</small></span><span aria-hidden="true">⌄</span></summary>${formatPanel(key,true)}</details>`).join('')}</div><a class="global-participants-link" href="/ffws-global-2026/datas" onclick="if(!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){navigate('ffws-global-2026-datas');return false;}">Ver calendário completo, horários e confrontos →</a></div>`;
  }

  function stageEvents(stageKey) {
    const live=state.liveEvents[stageKey]||[];
    const payload = state.stages?.[stageKey] || {};
    if(payload.finished&&payload.coverage?.collective==='totals'&&!payload.rounds?.length)return [];
    if (stageKey === 'final') {
      if(live.length&&!payload.finished)return live;
      const direct = Array.isArray(payload.days) ? payload.days : [];
      const days=direct.flatMap((day, dayIndex) => {
        if (!day || typeof day !== 'object') return [];
        const matches = Array.isArray(day?.matches) ? day.matches : (Array.isArray(day?.rounds) ? day.rounds : []);
        if (matches.length) return matches.flatMap((match, index) => match && typeof match === 'object' ? [{ ...match, day: number(match.day) || number(day.day) || dayIndex + 1, number: number(match.number) || number(match.drop) || index + 1 }] : []);
        return Array.isArray(day?.results) ? [{ ...day, day: number(day.day) || dayIndex + 1, number: number(day.number) || dayIndex + 1 }] : [];
      });
      return days.length?days:(payload.rounds||[]).filter(Boolean);
    }
    const archived=Array.isArray(payload.rounds)?payload.rounds.filter(event=>event&&typeof event==='object'):[];
    if(!archived.length)return live;
    if(!live.length)return archived;
    // Confirmed Garena drops replace their live copies; only new drops are appended.
    const key=e=>[number(e.day),number(e.round),number(e.drop??e.number)].join(':');
    const official=new Set(archived.map(key));
    return [...archived,...live.filter(e=>!official.has(key(e)))].sort((a,b)=>number(a.day)-number(b.day)||number(a.round)-number(b.round)||number(a.drop)-number(b.drop));
  }

  function eventResults(event) {
    const rows = Array.isArray(event?.results) ? event.results : (Array.isArray(event?.rows) ? event.rows : []);
    return rows.filter(row => row && typeof row === 'object');
  }

  function stageFilterValues(stageKey, type) {
    const raw = state.stageFilter?.[stageKey]?.[type];
    if (Array.isArray(raw)) return raw.map(value => String(value)).filter(value => value && value !== 'all');
    if (raw === undefined || raw === null || raw === '' || raw === 'all') return [];
    return [String(raw)];
  }

  function filteredStageEvents(stageKey) {
    const periods = stageFilterValues(stageKey, 'period');
    const maps = stageFilterValues(stageKey, 'map');
    const drops = stageFilterValues(stageKey, 'drop');
    return stageEvents(stageKey).filter((event, index) => {
      const periodValue = stageKey === 'final' ? (number(event.day) || 1) : stageKey === 'segundaFase' && stageFormat(stageKey).resetEachDay ? (number(event.day) || number(event.round) || number(event.number) || index + 1) : (number(event.round) || number(event.number) || index + 1);
      const eventMap = String(event.map || event.mapa || '').trim();
      const eventDrop = number(event.roundDrop || event.drop) || number(event.queda) || number(event.number) || index + 1;
      return (!periods.length || periods.includes(String(periodValue)))
        && (!maps.length || maps.some(map => normalize(map) === normalize(eventMap)))
        && (!drops.length || drops.includes(String(eventDrop)));
    });
  }

  function stagePenalties(stageKey, events) {
    return (state.stages?.[stageKey]?.penalties || []).filter(penalty => events.some(event =>
      event.round === penalty.round && event.roundDrop === penalty.afterDrop));
  }

  function aggregateStageRows(stageKey, events, overall = isOverallStageFilter(stageKey), includePenalties = true) {
    const payload = state.stages?.[stageKey] || {};
    const baseRows = Array.isArray(payload.rows) ? payload.rows : [];
    const map = new Map();
    const addTeam = (name, extra = {}) => {
      if (!name) return null;
      const key = normalize(name);
      if (!map.has(key)) map.set(key, { team: name, position: null, points: 0, booyahs: 0, kills: 0, placementPoints: 0, matches: 0, bonus: 0, ...extra });
      return map.get(key);
    };
    if (stageKey === 'classificatoria' && !stageFilterValues(stageKey, 'period').length) state.teams.forEach(team => addTeam(team.name));
    else if(!(stageKey==='segundaFase'&&stageFormat(stageKey).resetEachDay)) baseRows.forEach(row => addTeam(row.team, { bonus: number(row.bonus), placeholder: Boolean(row.placeholder) }));
    events.forEach(event => eventResults(event).forEach(result => {
      const row = addTeam(result.team || result.equipe);
      if (!row) return;
      row.points += number(result.points ?? result.pontos ?? (number(result.placementPoints) + number(result.kills)));
      row.booyahs += number(result.booyahs ?? result.booyah ?? (number(result.position || result.posicao) === 1 ? 1 : 0));
      row.kills += number(result.kills ?? result.abates);
      row.placementPoints += number(result.placementPoints ?? result.pontosColocacao ?? result.pp);
      row.matches += number(result.matches || 1);
      row.lastPlace = number(result.position || result.posicao) || 99;
      row.lastPoints = number(result.points ?? result.pontos);
      if (stageKey === 'segundaFase') row.bonus = number(result.bonus ?? row.bonus);
      if (result.worldQualified) row.worldQualified = true;
    }));
    if (includePenalties) for (const penalty of stagePenalties(stageKey, events)) {
      const row = map.get(normalize(penalty.team));
      if (row?.matches) row.points += penalty.points;
    }
    const rows = [...map.values()];
    const hasEvents = events.some(event => eventResults(event).length);
    if (stageKey === 'segundaFase' && hasEvents && overall) rows.forEach(row => { row.points += number(row.bonus); });
    if (hasEvents) {
      rows.sort((a, b) => Boolean(b.matches) - Boolean(a.matches) || b.points - a.points || b.booyahs - a.booyahs || b.kills - a.kills || (a.lastPlace || 99) - (b.lastPlace || 99) || (b.lastPoints || 0) - (a.lastPoints || 0) || a.team.localeCompare(b.team, 'pt-BR'));
      rows.forEach((row, index) => { row.position = row.matches ? index + 1 : null; });
    }
    return rows;
  }

  function statsTeamStandings({stage, days}) {
    if (stage === 'geral') return {};
    const daily = stage === 'segundaFase' && stageFormat(stage).resetEachDay;
    if (daily && days.length !== 1) return {};
    const payload = state.stages?.[stage] || {};
    const official = Array.isArray(payload.rows) ? payload.rows : [];
    if (stage === 'final' && !official.length) return {};
    const fullDays = stageEvents(stage).filter(event => !daily || String(event.day || event.round || event.number) === days[0]);
    const rows = (stage === 'final' || !fullDays.length) && official.length
      ? official.filter(row => !daily || String(row.day || payload.day) === days[0])
      : aggregateStageRows(stage, fullDays, !daily);
    const label = daily ? 'Fase 2 · Dia ' + days[0] : stageLabel(stage).replace('Knockout • ', '');
    return Object.fromEntries(rows.filter(row => !row.placeholder && number(row.position) > 0)
      .map(row => [normalize(row.team), {position:number(row.position), label}]));
  }

  function isOverallStageFilter(stageKey) {
    return !stageFilterValues(stageKey, 'period').length
      && !stageFilterValues(stageKey, 'map').length
      && !stageFilterValues(stageKey, 'drop').length;
  }

  function isFullRoundFilter(stageKey) {
    return !stageFilterValues(stageKey, 'map').length && !stageFilterValues(stageKey, 'drop').length;
  }

  function filterStageRows(stageKey) {
    const payload = state.stages?.[stageKey] || {};
    const events = filteredStageEvents(stageKey);
    const rawRows = Array.isArray(payload.rows) ? payload.rows : [];
    // Na final, preservar a classificação oficial cadastrada.
    // O provider já coloca o campeão oficial em 1º mesmo quando outra equipe somou mais pontos.
    if ((stageKey === 'final' || (stageKey==='classificatoria'&&payload.finished)) && isOverallStageFilter(stageKey) && rawRows.length) return rawRows.map(row => ({ ...row }));
    if (stageEvents(stageKey).length) return aggregateStageRows(stageKey, events, isOverallStageFilter(stageKey), isFullRoundFilter(stageKey));
    if (rawRows.length){if(stageKey==='segundaFase'&&stageFormat(stageKey).resetEachDay){const periods=stageFilterValues(stageKey,'period');if(periods.length)return rawRows.filter(row=>periods.includes(String(row.day||payload.day||''))).map(row=>({...row}));}return rawRows.map(row=>({...row}));}
    if (stageKey === 'classificatoria') {
      return state.teams.map(team => ({ team: team.name, position: null, points: 0, booyahs: 0, kills: 0, placementPoints: 0, matches: 0 }));
    }
    const total = number(stageFormat(stageKey).teams);
    const prefix = stageKey === 'segundaFase' ? 'FASE 1' : 'VAGA';
    return Array.from({ length: total }, (_, index) => ({ team: `${prefix} #${index + 1}`, position: null, points: 0, booyahs: 0, kills: 0, placementPoints: 0, matches: 0, bonus: 0, placeholder: true }));
  }

  // These are qualification bands for the overall standings, not for an isolated round.
  const PHASE_ONE_BANDS = [
    {key:'pool-1', from:1, to:12, label:'Pool 1', detail:'Fase 2 · Dia 1'},
    {key:'pool-2', from:13, to:14, label:'Pool 2', detail:'Fase 2 · Dia 2'},
    {key:'pool-3', from:15, to:16, label:'Pool 3', detail:'Fase 2 · Dia 3'},
    {key:'pool-4', from:17, to:18, label:'Pool 4', detail:'Fase 2 · Dia 4'},
    {key:'repechage', from:19, to:20, label:'Repescagem', detail:''},
    {key:'eliminated', from:21, to:24, label:'Eliminação', detail:''}
  ];
  function phaseOneLegend() {
    return `<div class="ffws-global-pool-legend"><strong>Faixas da classificação geral</strong>
      <ul aria-label="Legenda de classificação">${PHASE_ONE_BANDS.map(band=>`<li class="ffws-global-pool-band ffws-global-band-${band.key}">
        <span class="ffws-global-pool-swatch" aria-hidden="true"></span><span><b>${band.from}º–${band.to}º · ${band.label}</b>${band.detail?`<small>${band.detail}</small>`:''}</span>
      </li>`).join('')}</ul>
    </div>`;
  }

  function rowClass(stageKey,row){
    if(stageKey==='final'&&isOverallStageFilter('final')&&normalize(state.stages?.final?.champion||'')===normalize(row.team))return 'ffws-global-row-champion';
    if(stageKey==='classificatoria'){
      if(!isOverallStageFilter(stageKey))return '';
      const position=number(row.position),band=PHASE_ONE_BANDS.find(item=>position>=item.from&&position<=item.to);
      return band?`ffws-global-pool-band ffws-global-band-${band.key}`:'';
    }
    const format=stageFormat(stageKey);
    if(stageKey==='segundaFase'&&format.resetEachDay&&stageFilterValues(stageKey,'period').length!==1)return '';
    const advance=number(format.advance),position=number(row.position);
    return advance&&position&&position<=advance?'ffws-global-row-advance':'';
  }

  function stageTable(stageKey) {
    const rows = filterStageRows(stageKey);
    const showBonus = Boolean(stageFormat(stageKey).bonusConfirmed) && isOverallStageFilter(stageKey);
    return `<div class="ffws-global-table-wrap"><table class="ffws-global-table"><thead><tr>
      <th>#</th><th class="team-col"><span class="ffws-global-desktop">Equipe</span><span class="ffws-global-mobile">Eqp</span></th>
      <th class="ffws-global-points-col">PTS</th><th class="ffws-global-booyah-col">B!</th><th class="ffws-global-kills-col">K</th><th class="hide-mobile ffws-global-placement-col">PP</th><th class="ffws-global-matches-col">Q</th>${showBonus ? '<th class="ffws-global-bonus-col">BÔNUS</th>' : ''}
    </tr></thead><tbody>${rows.map((row, index) => {
      const hasData = number(row.matches) > 0 || number(row.points) > 0 || number(row.position) > 0;
      const rank = number(row.position) || '—';
      const subtitle = row.placeholder ? 'Vaga a definir' : (hasData ? '' : 'Aguardando resultados');
      return `<tr class="${rowClass(stageKey, row)}">
        <td class="ffws-global-rank">${rank}</td>${teamCell(row.team, subtitle)}
        <td class="ffws-global-points-col">${hasData ? number(row.points) : '—'}</td><td class="ffws-global-booyah-col">${hasData ? number(row.booyahs) : '—'}</td><td class="ffws-global-kills-col">${hasData ? number(row.kills) : '—'}</td>
        <td class="hide-mobile ffws-global-placement-col">${hasData ? number(row.placementPoints) : '—'}</td><td class="ffws-global-matches-col">${hasData ? number(row.matches) : '—'}</td>
        ${showBonus ? `<td class="ffws-global-bonus-col">${hasData ? number(row.bonus) : '—'}</td>` : ''}
      </tr>`;
    }).join('')}</tbody></table></div>`;
  }

  function stageFilters(stageKey) {
    const total = number(stageFormat(stageKey).rounds) || 1;
    const label = stageKey === 'classificatoria' ? 'Rodada' : 'Dia';
    const selected = state.stageFilter[stageKey] || { period: 'all', map: 'all', drop: 'all' };
    const events = stageEvents(stageKey);
    const maps = [...new Set(events.map(event => String(event.map || event.mapa || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const drops = [...new Set(events.map((event, index) => number(event.roundDrop || event.drop) || number(event.queda) || number(event.number) || index + 1).filter(Boolean))].sort((a, b) => a - b);

    if (STAGE_MULTI_PAGES[stageKey]) {
      const phaseOne = stageKey === 'classificatoria';
      const periodsSelected = stageFilterValues(stageKey, 'period');
      const mapsSelected = stageFilterValues(stageKey, 'map');
      const dropsSelected = stageFilterValues(stageKey, 'drop');
      const periodOptions = Array.from({ length: total }, (_, index) => ({ value: String(index + 1), label: `${label} ${index + 1}` }));
      const mapOptions = maps.map(map => ({ value: map, label: map }));
      const dropOptions = drops.map(drop => ({ value: String(drop), label: `Queda ${drop}` }));
      const multi = (type, title, values, options) => {
        const key = `${stageKey}:${type}`;
        const menuId = `ffws-global-stage-multi-${stageKey}-${type}`;
        const allLabel = phaseOne && type === 'period' ? 'Geral' : 'Todos';
        const buttonLabel = values.length ? (values.length === 1 ? (options.find(option => option.value === values[0])?.label || values[0]) : `${values.length} selecionados`) : allLabel;
        return `<div class="ffws-global-filter"><span>${escapeHtml(title)}:</span><div class="ffws-global-multi ffws-global-stage-multi" data-global-stage-multi="${escapeHtml(type)}">
          <button type="button" onclick="toggleFFWSGlobalStageMulti('${stageKey}','${type}')" aria-label="${escapeHtml(title + ': ' + buttonLabel)}" aria-controls="${menuId}" aria-expanded="${state.stageOpenMulti === key ? 'true' : 'false'}"${phaseOne && !options.length ? ' disabled' : ''}><b>${escapeHtml(buttonLabel)}</b><span aria-hidden="true">⌄</span></button>
          <div class="ffws-global-multi-menu" id="${menuId}"${state.stageOpenMulti === key ? '' : ' hidden'}>
            <label><input type="checkbox" value="" ${values.length === 0 ? 'checked' : ''} onchange="clearFFWSGlobalStageMulti('${stageKey}','${type}')"> ${allLabel}</label>
            ${options.map(option => `<label><input type="checkbox" value="${escapeHtml(option.value)}" ${values.includes(String(option.value)) ? 'checked' : ''} onchange="setFFWSGlobalStageMulti('${stageKey}','${type}',this.value,this.checked)"> ${escapeHtml(option.label)}</label>`).join('')}
          </div>
        </div></div>`;
      };
      const summaryParts = [];
      if (periodsSelected.length) summaryParts.push(phaseOne
        ? `${periodsSelected.length === 1 ? 'Rodada' : 'Rodadas'} ${[...periodsSelected].sort((a, b) => Number(a) - Number(b)).join(', ')}`
        : periodsSelected.length === 1 ? `Dia ${periodsSelected[0]}` : `${periodsSelected.length} dias`);
      if (mapsSelected.length) summaryParts.push(mapsSelected.length === 1 ? mapsSelected[0] : `${mapsSelected.length} mapas`);
      if (dropsSelected.length) summaryParts.push(dropsSelected.length === 1 ? `Queda ${dropsSelected[0]}` : `${dropsSelected.length} quedas`);
      return `<div class="ffws-global-filters ffws-global-stage-multi-filters">
        ${multi('period', label, periodsSelected, periodOptions)}
        ${multi('map', 'Mapa', mapsSelected, mapOptions)}
        ${multi('drop', 'Queda', dropsSelected, dropOptions)}
      </div><div class="ffws-global-filter-summary">${summaryParts.length ? escapeHtml(summaryParts.join(' • ')) : phaseOne ? 'Classificação geral' : 'Totais estatísticos • sem classificação acumulada'}${stageFormat(stageKey).resetEachDay&&periodsSelected.length!==1?' Os pontos zeram entre os dias. Selecione um único dia para ver sua classificação.':''}.</div>`;
    }

    return `<div class="ffws-global-filters">
      <label class="ffws-global-filter"><span>${label}:</span><select onchange="setFFWSGlobalStageFilter('${stageKey}','period',this.value)"><option value="all">Geral</option>${Array.from({ length: total }, (_, index) => `<option value="${index + 1}"${String(selected.period) === String(index + 1) ? ' selected' : ''}>${label} ${index + 1}</option>`).join('')}</select></label>
      <label class="ffws-global-filter"><span>Mapa:</span><select onchange="setFFWSGlobalStageFilter('${stageKey}','map',this.value)"${maps.length ? '' : ' disabled title="Disponível após o início da etapa"'}><option value="all">Todos os mapas</option>${maps.map(map => `<option value="${escapeHtml(map)}"${normalize(selected.map) === normalize(map) ? ' selected' : ''}>${escapeHtml(map)}</option>`).join('')}</select></label>
      <label class="ffws-global-filter"><span>Queda:</span><select onchange="setFFWSGlobalStageFilter('${stageKey}','drop',this.value)"${drops.length ? '' : ' disabled title="Disponível após o início da etapa"'}><option value="all">Todas as quedas</option>${drops.map(drop => `<option value="${drop}"${String(selected.drop) === String(drop) ? ' selected' : ''}>Queda ${drop}</option>`).join('')}</select></label>
    </div><div class="ffws-global-filter-summary">${selected.period === 'all' ? 'Classificação geral' : `${label} ${selected.period}`}${selected.map !== 'all' ? ` • ${escapeHtml(selected.map)}` : ''}${selected.drop !== 'all' ? ` • Queda ${escapeHtml(selected.drop)}` : ''}.</div>`;
  }


  function renderClassificatoria(rootId){
    const root=document.getElementById(rootId);if(!root)return;
    const events=filteredStageEvents('classificatoria');
    const notice=isFullRoundFilter('classificatoria')?stagePenalties('classificatoria',events).map(penalty=>{
      const date=penalty.date.slice(5).split('-').reverse().join('/');
      return `<p class="ffws-global-penalty-note"><strong>Punição em ${escapeHtml(date)}.</strong> A ${escapeHtml(penalty.team)} perdeu ${Math.abs(penalty.points)} pontos por ${escapeHtml(penalty.reason)}.</p>`;
    }).join(''):'';
    root.innerHTML=`<div class="ffws-global-shell">${hero('Knockout • Fase 1','FFWS Global Finals 2026')}${stageNavigation('classificatoria')}<section class="ffws-global-panel ffws-global-classification-panel"><div class="ffws-global-panel-inner"><div class="ffws-global-panel-head"><h2>Classificação${state.stages?.classificatoria?.finished?" final":""}</h2><button type="button" class="ffws-global-badge" onclick="refreshFFWSGlobalResults('classificatoria')">↻ Atualizar</button></div>${liveStatus()}${stageFilters('classificatoria')}${events.length ? (isOverallStageFilter('classificatoria') ? phaseOneLegend() : '') + notice + stageTable('classificatoria') : '<p class="ffws-global-format-intro">Nenhuma queda publicada para este recorte.</p>'}</div></section>${phaseOneGroups()}${formatPanel('classificatoria')}</div>`;
  }

  function renderStage(stageKey, rootId, title, subtitle) {
    if (stageKey === 'classificatoria') return renderClassificatoria(rootId);
    const root = document.getElementById(rootId);
    if (!root) return;
    const rows = filterStageRows(stageKey);
    const pageId = rootId.replace(/-content$/, '');
    const live = LIVE_PAGES.has(pageId);
    const finalResult=stageKey==='final'&&state.stages.final?.finished;
    const winner=finalResult?teamByName(state.stages.final.rows?.[0]?.team):null;
    const finalMvp=finalResult?((state.players.players||[]).find(p=>p.id===state.stages.final.mvp?.playerId)||{id:state.stages.final.mvp?.playerId,name:state.stages.final.mvp?.name}):null;
    const resultBanner=winner?`<section class="ffws-global-panel global-champion-banner"><div class="ffws-global-panel-inner"><img src="${escapeHtml(logo(winner.name))}" alt="" width="80" height="80"><div><span>CAMPEÃO MUNDIAL 2026</span><h2>${escapeHtml(winner.name)}</h2><p>Título confirmado na 10ª queda pelo Champion Rush.${finalMvp?` MVP da Grande Final: <a href="/ffws-global-2026/jogador?id=${encodeURIComponent(finalMvp.id)}&etapa=final">${escapeHtml(finalMvp.name)}</a>.`:''}</p></div></div></section>`:'';
    const totalsOnly=state.stages[stageKey]?.coverage?.collective==='totals'&&!stageEvents(stageKey).length;
    root.innerHTML = `<div class="ffws-global-shell">${hero(title, subtitle)}${stageNavigation(stageKey)}${resultBanner}${stageParticipants(stageKey)}${formatPanel(stageKey)}
      <section class="ffws-global-panel"><div class="ffws-global-panel-inner">
        <div class="ffws-global-panel-head"><div><h2>Classificação${state.stages[stageKey]?.finished?' final':''}</h2><p>${totalsOnly?'Resultado oficial · 10 quedas · Top 4 classificado para a final':'Resultados atualizados por rodada, mapa e queda.'}</p></div>${live?`<button type="button" class="ffws-global-badge" onclick="refreshFFWSGlobalResults('${pageId.slice(PAGE_PREFIX.length)}')">↻ Atualizar</button>`:`<span class="ffws-global-badge">${rows.length} equipes</span>`}</div>
        ${live?liveStatus():''}
        ${totalsOnly?'<p class="ffws-global-coverage-note">Totais oficiais por equipe. Os dados por queda e individuais da repescagem serão adicionados quando estiverem disponíveis.</p>':stageFilters(stageKey)}${stageTable(stageKey)}
      </div></section></div>`;
  }

  function allPlayerEntries() {
    return Array.isArray(state.players?.entries) ? state.players.entries : [];
  }

  const compareRoleOptions = [{value:'RUSH',label:'Rush'},{value:'SUP',label:'Suporte / Sniper'},{value:'GRAN',label:'Granadeiro'}];

  function renderTeams(){window.CFFGlobalTeams?.boot();}

  function scheduleStart(item) {
    const time = String(item?.time24 || '13:00');
    const parsed = Date.parse(`${String(item?.date || '')}T${time}:00-03:00`);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function scheduleStageMeta(stageKey){const f=stageFormat(stageKey);return {title:stageLabel(stageKey),description:f.description||'',badge:stageKey==='classificatoria'?f.rounds+' rodadas':f.days===1?'1 dia':f.days+' dias'};}

  function renderScheduleSection(stageKey, rounds, nextKey) {
    const meta=scheduleStageMeta(stageKey),rows=rounds.filter(item=>item.stage===stageKey);if(!rows.length)return '';
    return `<section class="ffws-global-panel ffws-global-calendar-stage"><div class="ffws-global-panel-inner"><div class="ffws-global-panel-head"><div><h2>${escapeHtml(meta.title)}</h2><p>${escapeHtml(meta.description)}</p></div><span class="ffws-global-badge">${escapeHtml(meta.badge)}</span></div><div class="ffws-global-calendar-list">${rows.map(item=>{
      const past=scheduleStart(item)<Date.now(),next=item.key===nextKey,status=next?'PRÓXIMA':past?'DATA PASSADA':'AGENDADA';
      const detail=stageKey==='classificatoria'?`<b>Grupos ${Array.isArray(item.groups)?item.groups.map(escapeHtml).join(' × '):'a definir'}</b> · ${number(item.matches)} quedas`:stageKey==='segundaFase'?`${escapeHtml(item.entrants||'12 equipes')}<small>${number(item.matches)} quedas · ${escapeHtml(item.advance||'')}</small>`:stageKey==='final'?'Champion Rush · 110 pontos · sem limite de quedas':`${number(item.teamCount)} equipes · ${number(item.matches)} quedas · Top 4 na final`;
      return `<article class="ffws-global-calendar-row${next?' is-next':''}${past?' is-past':''}" data-schedule-key="${escapeHtml(item.key)}"><span class="ffws-global-calendar-status">${status}</span><strong>${escapeHtml(item.label)}</strong><time datetime="${escapeHtml(item.date)}T${escapeHtml(item.time24)}:00-03:00">${escapeHtml(item.dateLabel)} · ${escapeHtml(item.time)}</time><span class="ffws-global-calendar-rest">${detail}</span></article>`;
    }).join('')}</div></div></section>`;
  }

  function renderDates(){
    const root=document.getElementById('ffws-global-2026-datas-content');if(!root)return;
    const stages=Array.isArray(state.dates?.stages)?state.dates.stages:[],rounds=Array.isArray(state.dates?.rounds)?state.dates.rounds:[];
    const sorted=[...rounds].sort((a,b)=>scheduleStart(a)-scheduleStart(b)),next=sorted.find(r=>scheduleStart(r)>=Date.now())?.key||'';
    root.innerHTML=`<div class="ffws-global-shell">${hero('Datas e horários','Calendário da FFWS Global Finals 2026')}<section class="ffws-global-panel"><div class="ffws-global-panel-inner"><div class="ffws-global-panel-head"><h2>Calendário do Mundial</h2></div><p class="ffws-global-timezone">Todos os horários são de Brasília (UTC−3). A Fase 1 tem duas rodadas por dia; confira abaixo os horários de cada fase.</p><div class="ffws-global-dates">${stages.map(p=>`<article class="ffws-global-date-card"><h3>${escapeHtml(p.name)}</h3><b>${escapeHtml(p.date)}</b><p>${escapeHtml(p.time||'')}</p></article>`).join('')}</div></div></section>${['classificatoria','segundaFase','lastChance','final'].map(key=>renderScheduleSection(key,rounds,next)).join('')}<a class="global-participants-link" href="/ffws-global-2026/formato" onclick="if(!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){navigate('ffws-global-2026-formato');return false;}">Entenda o formato completo →</a></div>`;
  }

  function selectionEntryDay(entry) {
    return number(entry?.day ?? entry?.dia ?? entry?.round ?? entry?.rodada);
  }

  function selectionEntryIsClassificatoria(entry) {
    const stage = normalize(entry?.stage || entry?.etapa || 'classificatoria');
    return !stage || stage === 'CLASSIFICATORIA' || stage === 'CLASSIFICATORIA1';
  }

  function selectionRowsForWeek(week) {
    return selectionRowsForDays(S2_WEEKS[String(week)] || []);
  }

  function selectionRowsForDays(days = []) {
    const aggregate = new Map();
    allPlayerEntries().filter(entry => selectionEntryIsClassificatoria(entry) && (!days.length || days.includes(selectionEntryDay(entry)))).forEach(entry => {
      const name = entry.name || entry.player || entry.jogador;
      if (!name) return;
      const team = entry.team || entry.equipe || '';
      const key = `${normalize(name)}__${normalize(team)}`;
      const meta = rosterPlayerByName(name, team);
      if (!aggregate.has(key)) aggregate.set(key, { name, team, meta, kills: 0, damage: 0, assists: 0, matches: 0, mvps: 0 });
      const row = aggregate.get(key);
      row.kills += number(entry.kills ?? entry.abates);
      row.damage = addKnown(row.damage, entry.damage ?? entry.dano);
      row.assists += number(entry.assists ?? entry.assistencias);
      row.matches += number(entry.matches ?? entry.quedas) || 1;
      row.mvps += number(entry.mvp ?? entry.mvps);
    });
    return [...aggregate.values()].sort((a, b) => b.kills - a.kills || b.damage - a.damage || b.assists - a.assists);
  }

  function selectionRole(row) {
    const raw = String(row?.meta?.roleShort || row?.meta?.role || row?.roleShort || row?.role || 'RUSH').toUpperCase();
    if (raw.includes('GRAN')) return 'GRAN';
    if (raw.includes('SUP')) return 'SUP';
    if (raw === '3' || raw.includes('3º')) return '3';
    return 'RUSH';
  }

  function buildWeeklySelection(rows) {
    const used = new Set();
    const take = (roles, amount) => rows.filter(row => !used.has(row) && roles.includes(selectionRole(row))).slice(0, amount).map(row => (used.add(row), row));
    let lineup = [...take(['RUSH', '3'], 2), ...take(['GRAN'], 1), ...take(['SUP'], 1)];
    if (lineup.length < 4) lineup = lineup.concat(rows.filter(row => !used.has(row)).slice(0, 4 - lineup.length));
    return lineup;
  }

  function selectionScheduleLabel(week) {
    const days = S2_WEEKS[String(week)] || [];
    const rounds = Array.isArray(state.dates?.rounds) ? state.dates.rounds : [];
    const labels = rounds.filter(item => item.stage === 'classificatoria' && days.includes(number(item.round))).map(item => item.dateLabel);
    return labels.length ? labels.join(' e ') : `Rodadas ${days.join(' e ')}`;
  }

  const S2_SELECTION_PHASES = {
    semanal: { label: 'TIMES DA SEMANA', short: 'SEMANA', color: '#ff0000', panelClass: 'week', title: 'Times da semana' },
    classificatoria: { label: 'CLASSIFICATÓRIA', short: 'CLASSIF.', color: '#00c8ff', panelClass: 'classificatoria', title: 'Seleção da classificatória' },
    segundaFase: { label: 'SEGUNDA FASE', short: '2ª FASE', color: '#21c778', panelClass: 'segunda-fase', title: 'Seleção da segunda fase' },
    final: { label: 'FINAL', short: 'FINAL', color: '#ffd166', panelClass: 'final', title: 'Seleção da final' },
    torneio: { label: 'TORNEIO', short: 'TORNEIO', color: '#a855f7', panelClass: 'torneio', title: 'Seleção do torneio' }
  };

  function selectionPhaseConfig(key = 'semanal') {
    return S2_SELECTION_PHASES[key] || S2_SELECTION_PHASES.semanal;
  }

  function selectionFinalComplete() {
    return state.stages?.final?.finished === true;
  }

  function availableSelectionWeeks() {
    const entries = allPlayerEntries().filter(selectionEntryIsClassificatoria);
    return Object.keys(S2_WEEKS).filter(key => {
      const days = S2_WEEKS[key] || [];
      return entries.some(entry => days.includes(selectionEntryDay(entry)));
    });
  }

  function secondPhaseSelectionEntries() {
    return allPlayerEntries().filter(entry => normalize(entry?.stage || entry?.etapa) === 'SEGUNDAFASE');
  }

  function secondPhaseSelectionRows() {
    const aggregate = new Map();
    secondPhaseSelectionEntries().forEach(entry => {
      const name = entry.name || entry.player || entry.jogador;
      const sourceTeam = entry.team || entry.equipe || '';
      if (!name) return;
      const meta = rosterPlayerByName(name, sourceTeam) || rosterPlayerByName(name);
      const team = sourceTeam || meta?.team || meta?.equipe || '';
      const key = `${normalize(name)}__${normalize(team)}`;
      if (!aggregate.has(key)) aggregate.set(key, { name, team, meta, kills: 0, damage: 0, assists: 0, matches: 0, mvps: 0 });
      const row = aggregate.get(key);
      row.kills += number(entry.kills ?? entry.abates);
      row.damage = addKnown(row.damage, entry.damage ?? entry.dano);
      row.assists += number(entry.assists ?? entry.assistencias);
      row.matches += number(entry.matches ?? entry.quedas) || 1;
      row.mvps += number(entry.mvp ?? entry.mvps);
    });
    return [...aggregate.values()].sort((a, b) => b.kills - a.kills || b.damage - a.damage || b.assists - a.assists);
  }

  function secondPhaseSelectionRowsForDays(days = []) {
    const aggregate = new Map();
    secondPhaseSelectionEntries()
      .filter(entry => !days.length || days.includes(selectionEntryDay(entry)))
      .forEach(entry => {
        const name = entry.name || entry.player || entry.jogador;
        const sourceTeam = entry.team || entry.equipe || '';
        if (!name) return;
        const meta = rosterPlayerByName(name, sourceTeam) || rosterPlayerByName(name);
        const team = sourceTeam || meta?.team || meta?.equipe || '';
        const key = `${normalize(name)}__${normalize(team)}`;
        if (!aggregate.has(key)) aggregate.set(key, { name, team, meta, kills: 0, damage: 0, assists: 0, matches: 0, mvps: 0 });
        const row = aggregate.get(key);
        row.kills += number(entry.kills ?? entry.abates);
        row.damage = addKnown(row.damage, entry.damage ?? entry.dano);
        row.assists += number(entry.assists ?? entry.assistencias);
        row.matches += number(entry.matches ?? entry.quedas) || 1;
        row.mvps += number(entry.mvp ?? entry.mvps);
      });
    return [...aggregate.values()].sort((a, b) => b.kills - a.kills || b.damage - a.damage || b.assists - a.assists);
  }

  function availableSecondPhaseSelectionWeeks() {
    const entries = secondPhaseSelectionEntries();
    return Object.keys(S2_SECOND_PHASE_WEEKS).filter(key => {
      const days = S2_SECOND_PHASE_WEEKS[key] || [];
      return entries.some(entry => days.includes(selectionEntryDay(entry)));
    });
  }

  function selectionTabsHtml() {
    const finalUnlocked = selectionFinalComplete();
    const secondPhaseStarted = secondPhaseSelectionEntries().length > 0;
    return Object.entries(S2_SELECTION_PHASES).map(([key, config]) => {
      const unlocked = key === 'semanal' || key === 'classificatoria' || (key === 'segundaFase' && secondPhaseStarted) || ((key === 'final' || key === 'torneio') && finalUnlocked);
      const active = state.selectionTab === key;
      return `<button type="button" class="season-selection-tab ${active ? 'active' : ''} ${unlocked ? '' : 'locked'}" style="--selection-color:${config.color}" ${unlocked ? `onclick="setFFWSGlobalSelectionTab('${key}')"` : 'disabled aria-disabled="true"'}>
        <span>${config.label}</span>${unlocked ? '' : '<small>EM BREVE</small>'}
      </button>`;
    }).join('');
  }

  function selectionGlow(color) {
    if (color === '#00c8ff') return 'rgba(0,200,255,.48)';
    if (color === '#21c778') return 'rgba(33,199,120,.44)';
    if (color === '#ffd166') return 'rgba(255,209,102,.45)';
    if (color === '#a855f7') return 'rgba(168,85,247,.45)';
    return 'rgba(255,0,0,.50)';
  }

  function selectionBackdrop(color) {
    if (color === '#00c8ff') return '#06283a';
    if (color === '#21c778') return '#063524';
    if (color === '#ffd166') return '#3b2d05';
    if (color === '#a855f7') return '#2b123e';
    return '#400';
  }

  function selectionCard(row, phaseKey = 'semanal') {
    if (!row) return '';
    const config = selectionPhaseConfig(phaseKey);
    const meta = row.meta || rosterPlayerByName(row.name, row.team) || rosterPlayerByName(row.name) || { name: row.name };
    const rowTeam = String(row.team || '').trim();
    const metaTeam = String(meta?.team || meta?.equipe || '').trim();
    const resolvedTeam = teamByName(rowTeam)?.name || teamByName(metaTeam)?.name || metaTeam || rowTeam;
    const role = selectionRole(row);
    const photo = playerPhoto(meta,true);
    const teamLogo = logo(resolvedTeam);
    const damage = `${(row.damage / 1000).toFixed(1)}K`;
    const glow = selectionGlow(config.color);
    const backdrop = selectionBackdrop(config.color);
    return `<div class="ffws-global-s1-selection-card" role="button" tabindex="0" aria-label="Abrir perfil de ${escapeHtml(row.name)}" onclick="openFFWSGlobalPlayer('${jsAttr(row.name)}','${jsAttr(resolvedTeam)}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openFFWSGlobalPlayer('${jsAttr(row.name)}','${jsAttr(resolvedTeam)}')}">
      <div style="cursor:pointer;width:280px;height:420px;background:#000;border:4px solid ${config.color};border-radius:15px;position:relative;overflow:hidden;box-shadow:0 0 25px ${glow};margin:0 auto;box-sizing:border-box;">
        <div style="position:absolute;inset:0;background:radial-gradient(circle at 30% 30%,${backdrop},#000);opacity:.95;"></div>
        <div style="position:absolute;top:15px;left:15px;z-index:10;background:${config.color};color:#fff;padding:4px 12px;border-radius:4px;font-size:.75em;font-weight:900;text-transform:uppercase;letter-spacing:1px;">${config.short}</div>
        <div style="position:absolute;top:50px;left:25px;z-index:4;text-align:center;color:${config.color};">
          <div style="font-size:22px;font-weight:900;">${escapeHtml(role)}</div>
          <div style="margin:8px auto;width:35px;height:3px;background:${config.color};"></div>
          <img src="${escapeHtml(teamLogo)}" alt="${escapeHtml(resolvedTeam)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='escudo.webp'" style="width:50px;height:50px;object-fit:contain;margin-top:5px;filter:drop-shadow(0 0 5px ${glow});">
        </div>
        <img src="${escapeHtml(photo)}" alt="${escapeHtml(row.name)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='silhueta.webp'" style="position:absolute;top:20px;right:-35px;height:270px;max-width:245px;object-fit:contain;object-position:right bottom;z-index:2;filter:drop-shadow(5px 5px 15px #000);-webkit-mask-image:linear-gradient(to bottom,#000 75%,transparent 100%);">
        <div style="position:absolute;bottom:0;width:100%;height:170px;background:linear-gradient(transparent,#000 45%);z-index:3;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding-bottom:20px;box-sizing:border-box;">
          <div style="color:#fff;font-size:24px;font-weight:900;text-transform:uppercase;padding:6px 10px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;box-sizing:border-box;">${escapeHtml(row.name)}</div>
          <div style="display:flex;justify-content:space-around;width:90%;color:#fff;border-top:1px solid color-mix(in srgb,${config.color} 38%,transparent);padding-top:10px;">
            <div style="text-align:center;"><div style="font-size:.65em;color:#888;">KILLS</div><div style="font-size:1.1em;font-weight:900;color:${config.color};">${row.kills}</div></div>
            <div style="text-align:center;"><div style="font-size:.65em;color:#888;">DANO</div><div style="font-size:1.1em;font-weight:900;">${damage}</div></div>
            <div style="text-align:center;"><div style="font-size:.65em;color:#888;">QUEDAS</div><div style="font-size:1.1em;font-weight:900;">${row.matches}</div></div>
          </div>
        </div>
      </div>
    </div>`;
  }

  function selectionLockedHtml(phaseKey) {
    const config = selectionPhaseConfig(phaseKey);
    return `<div class="season-selection-locked" style="--selection-color:${config.color}"><div class="season-selection-lock-icon">🔒</div><h3>${config.title} em breve</h3></div>`;
  }

  function selectionEmptyHtml(phaseKey, week = '') {
    const config = selectionPhaseConfig(phaseKey);
    const text = phaseKey === 'semanal' ? `Nenhum dado disponível para a Semana ${week}.` : 'Ainda não há dados suficientes para montar essa seleção.';
    return `<div class="season-selection-empty" style="--selection-color:${config.color}"><p>${text}</p></div>`;
  }

  function renderSelections() {
    const root = document.getElementById('ffws-global-2026-selecoes-content');
    if (!root) return;
    // O seletor novo respeita as funções da planilha, inclui o técnico e agrupa por dia/semana.
    // Fallback para a seleção anterior somente se o módulo compartilhado não estiver disponível.
    if (window.CFFGlobalSelections?.renderPage(root, state.players, state.teams, state.stages)) return;
    const phaseKey = state.selectionTab || 'semanal';
    const config = selectionPhaseConfig(phaseKey);
    const finalUnlocked = selectionFinalComplete();

    let rows = [];
    let title = config.title;
    let filters = '';
    let notice = '';
    let content = '';

    if (phaseKey === 'semanal') {
      const secondPhaseStarted = secondPhaseSelectionEntries().length > 0;
      const weeklyStage = state.selectionWeekStage === 'segundaFase' && secondPhaseStarted ? 'segundaFase' : 'classificatoria';
      const weekMap = weeklyStage === 'segundaFase' ? S2_SECOND_PHASE_WEEKS : S2_WEEKS;
      const stageWeeks = weeklyStage === 'segundaFase' ? availableSecondPhaseSelectionWeeks() : availableSelectionWeeks();
      const weekKeys = Object.keys(weekMap);
      const latestWeek = stageWeeks[stageWeeks.length - 1] || weekKeys[0] || '1';
      if (!stageWeeks.includes(String(state.selectionWeek))) state.selectionWeek = latestWeek;
      const selectedWeek = String(state.selectionWeek || latestWeek);
      const selectedDays = weekMap[selectedWeek] || [];
      const weekUnlocked = stageWeeks.includes(selectedWeek);
      rows = weekUnlocked
        ? (weeklyStage === 'segundaFase' ? secondPhaseSelectionRowsForDays(selectedDays) : selectionRowsForWeek(selectedWeek))
        : [];
      const lineup = buildWeeklySelection(rows);
      title = weeklyStage === 'segundaFase' ? 'Times da Semana — Knockout • Fase 2' : 'Times da Semana';
      const phaseFilter = `<div class="season-selection-week-stage-filter"><span>Fase:</span><button type="button" class="${weeklyStage === 'classificatoria' ? 'active' : ''}" onclick="setFFWSGlobalSelectionWeekStage('classificatoria')">Knockout • Fase 1</button><button type="button" class="${weeklyStage === 'segundaFase' ? 'active' : ''} ${secondPhaseStarted ? '' : 'is-locked'}" ${secondPhaseStarted ? `onclick="setFFWSGlobalSelectionWeekStage('segundaFase')"` : 'disabled aria-disabled="true"'}>Knockout • Fase 2${secondPhaseStarted ? '' : ' <small>EM BREVE</small>'}</button></div>`;
      const weekButtons = weekKeys.map(key => {
        const unlocked = stageWeeks.includes(key);
        const active = unlocked && selectedWeek === key;
        return `<button type="button" class="btn-day season-selection-week-btn ${active ? 'active' : ''} ${unlocked ? '' : 'is-locked'}" ${unlocked ? `onclick="setFFWSGlobalSelectionWeek('${key}')"` : 'disabled aria-disabled="true"'} style="${active ? 'background:#ff0000;border-color:#ff0000;color:#fff;' : ''}">SEMANA ${key}${unlocked ? '' : '<small>EM BREVE</small>'}</button>`;
      }).join('');
      filters = `${phaseFilter}<div class="season-selection-filters">${weekButtons}</div>`;
      content = lineup.length ? lineup.map(row => selectionCard(row, phaseKey)).join('') : selectionEmptyHtml(phaseKey, selectedWeek);
    } else if (phaseKey === 'classificatoria') {
      rows = selectionRowsForDays([]);
      const lineup = buildWeeklySelection(rows);
      notice = state.stages?.classificatoria?.finished ? '<div class="season-selection-disclaimer"><strong>CLASSIFICATÓRIA ENCERRADA</strong></div>' : '';
      content = lineup.length ? lineup.map(row => selectionCard(row, phaseKey)).join('') : selectionEmptyHtml(phaseKey);
    } else if (phaseKey === 'segundaFase') {
      rows = secondPhaseSelectionRows();
      const lineup = buildWeeklySelection(rows);
      notice = state.stages?.segundaFase?.finished ? '<div class="season-selection-disclaimer"><strong>SEGUNDA FASE ENCERRADA</strong></div>' : '';
      content = lineup.length ? lineup.map(row => selectionCard(row, phaseKey)).join('') : selectionLockedHtml(phaseKey);
    } else if (!finalUnlocked) {
      content = selectionLockedHtml(phaseKey);
    } else {
      notice = `<div class="season-selection-disclaimer"><strong>${phaseKey === 'final' ? 'FINAL ENCERRADA' : 'TORNEIO ENCERRADO'}</strong></div>`;
      const targetStage = phaseKey === 'final' ? 'FINAL' : '';
      const phaseEntries = allPlayerEntries().filter(entry => !targetStage || normalize(entry?.stage || entry?.etapa) === targetStage);
      const aggregate = new Map();
      phaseEntries.forEach(entry => {
        const name = entry.name || entry.player || entry.jogador;
        const team = entry.team || entry.equipe || '';
        if (!name) return;
        const key = `${normalize(name)}__${normalize(team)}`;
        if (!aggregate.has(key)) aggregate.set(key, { name, team, meta: rosterPlayerByName(name, team), kills: 0, damage: 0, assists: 0, matches: 0, mvps: 0 });
        const row = aggregate.get(key);
        row.kills += number(entry.kills ?? entry.abates);
        row.damage = addKnown(row.damage, entry.damage ?? entry.dano);
        row.assists += number(entry.assists ?? entry.assistencias);
        row.matches += number(entry.matches ?? entry.quedas) || 1;
        row.mvps += number(entry.mvp ?? entry.mvps);
      });
      const lineup = buildWeeklySelection([...aggregate.values()].sort((a, b) => b.kills - a.kills || b.damage - a.damage));
      content = lineup.length ? lineup.map(row => selectionCard(row, phaseKey)).join('') : selectionEmptyHtml(phaseKey);
    }

    root.innerHTML = `<div class="ffws-global-selection-page">
      <div class="season-selection-hero">
        <div class="season-selection-kicker">FFWS Global Finals 2026</div>
        <h1>SELEÇÕES DA SEASON</h1>
      </div>
      <div class="season-selection-tabs">${selectionTabsHtml()}</div>
      <section class="season-selection-panel season-selection-panel-${config.panelClass}">
        <div class="season-selection-section-head"><div><span class="season-selection-tag">${escapeHtml(config.label)}</span><h2>${escapeHtml(title)}</h2></div></div>
        ${notice}
        ${filters}
        <div class="selection-grid season-selection-grid">${content}</div>
      </section>
    </div>`;
  }

  function statsStageEvents(stageValue = state.statsFilters.stage) {
    const keys = stageValue === 'geral' ? ['classificatoria', 'segundaFase', 'lastChance', 'final'] : [stageValue];
    return keys.flatMap(stage => stageEvents(stage).map((event, index) => ({ ...event, _stage: stage, _day: number(event.day || event.round || event.number) || index + 1 })));
  }

  function statsFilterOptions() {
    const events = statsStageEvents();
    const days = [...new Set(events.map(event => event._day).filter(Boolean))].sort((a, b) => a - b);
    const maps = [...new Set(events.map(event => String(event.map || event.mapa || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    return { days: days.map(day => ({ value: String(day), label: `Dia ${day}` })), maps: maps.map(map => ({ value: map, label: map })) };
  }

  function statsMultiFilter(key, title, options) {
    const selected = state.statsFilters[key] || [];
    const label = selected.length === 0 ? 'Todos' : selected.length === 1 ? (options.find(option => String(option.value) === String(selected[0]))?.label || selected[0]) : `${selected.length} selecionados`;
    return `<div class="ffws-global-filter"><span>${escapeHtml(title)}:</span><div class="ffws-global-multi" data-global-multi="stats-${escapeHtml(key)}"><button type="button" onclick="toggleFFWSGlobalStatsMulti('${key}')"><b>${escapeHtml(label)}</b><span>⌄</span></button><div class="ffws-global-multi-menu" id="ffws-global-stats-multi-${escapeHtml(key)}" hidden><label><input type="checkbox" ${selected.length === 0 ? 'checked' : ''} onchange="clearFFWSGlobalStatsMulti('${key}')"> Todos</label>${options.map(option => `<label><input type="checkbox" value="${escapeHtml(option.value)}" ${selected.includes(String(option.value)) ? 'checked' : ''} onchange="setFFWSGlobalStatsMulti('${key}',this.value,this.checked)"> ${escapeHtml(option.label)}</label>`).join('')}</div></div></div>`;
  }

  function filteredStatsEvents() {
    const filters = state.statsFilters;
    return statsStageEvents().filter(event => {
      const map = String(event.map || event.mapa || '');
      return (!filters.days.length || filters.days.includes(String(event._day)))
        && (!filters.maps.length || filters.maps.some(value => normalize(value) === normalize(map)));
    });
  }

  function aggregateStatsTeams(events) {
    const rows = new Map();
    events.forEach(event => eventResults(event).forEach(result => {
      const team = result.team || result.equipe;
      if (!team) return;
      const key = normalize(team);
      if (!rows.has(key)) rows.set(key, { team, points: 0, booyahs: 0, kills: 0, placementPoints: 0, matches: 0, positionSum: 0, top3: 0, top12: 0, days: new Set() });
      const row = rows.get(key);
      const position = number(result.position || result.posicao);
      row.points += number(result.points ?? result.pontos ?? (number(result.placementPoints) + number(result.kills)));
      row.booyahs += number(result.booyahs ?? result.booyah ?? (position === 1 ? 1 : 0));
      row.kills += number(result.kills ?? result.abates);
      row.placementPoints += number(result.placementPoints ?? result.pontosColocacao ?? result.pp);
      row.matches += 1;
      row.positionSum += position;
      row.top3 += position > 0 && position <= 3 ? 1 : 0;
      row.top12 += position === 12 ? 1 : 0;
      row.days.add(event._day);
    }));
    return [...rows.values()].map(row => ({ ...row, days: row.days.size, avgPoints: row.matches ? row.points / row.matches : 0, avgKills: row.matches ? row.kills / row.matches : 0, avgPosition: row.matches ? row.positionSum / row.matches : 0, top3Rate: row.matches ? row.top3 / row.matches : 0 }));
  }

  function filteredStatsPlayerEntries(events) {
    const allowed = new Set(events.map(event => `${event._stage}:${event._day}:${number(event.drop || event.queda || event.number)}:${normalize(event.map || event.mapa)}`));
    return allPlayerEntries().filter(entry => allowed.has(`${entry.stage || 'classificatoria'}:${number(entry.day)}:${number(entry.drop)}:${normalize(entry.map)}`));
  }

  function aggregateStatsPlayers(entries) {
    const rows = new Map();
    entries.forEach(entry => {
      const key = `${normalize(entry.name)}__${normalize(entry.team)}`;
      if (!rows.has(key)) rows.set(key, { name: entry.name, team: entry.team, kills: 0, damage: 0, assists: 0, matches: 0, mvps: 0 });
      const row = rows.get(key);
      row.kills += number(entry.kills); row.damage = addKnown(row.damage, entry.damage); row.assists += number(entry.assists); row.matches += 1; row.mvps += number(entry.mvp);
    });
    return [...rows.values()].map(row => ({ ...row, avgKills: row.matches ? row.kills / row.matches : 0, avgDamage: row.damage===null?null:row.matches ? row.damage / row.matches : 0, avgAssists: row.matches ? row.assists / row.matches : 0 }));
  }

  function s2StatsPageState() {
    if (!window.__ffwsGlobalStatsPages) window.__ffwsGlobalStatsPages = {};
    return window.__ffwsGlobalStatsPages;
  }

  function s2StatsRankColor(index) {
    return index === 0 ? '#ffd700' : index === 1 ? '#c0c0c0' : index === 2 ? '#cd7f32' : '#888';
  }

  function s2StatsPaginatedList(key, rows, renderRow, headerHtml, pageSize = 4) {
    const pages = s2StatsPageState();
    let page = number(pages[key]);
    const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
    if (page >= totalPages) page = 0;
    if (page < 0) page = 0;
    pages[key] = page;
    const visible = rows.slice(page * pageSize, page * pageSize + pageSize);
    const listHtml = visible.length
      ? visible.map((row, index) => renderRow(row, page * pageSize + index)).join('')
      : '<div style="padding: 14px 10px; color: #888; font-size: 0.85em; text-align:center;">Sem resultados neste recorte.</div>';
    const hasPagination = rows.length > pageSize;
    const prevButton = page === 0
      ? '<button disabled style="background:rgba(255,255,255,0.02); border:1px solid #222; color:#333; border-radius:50%; width:26px; height:26px; cursor:default; font-size:1em; display:flex; align-items:center; justify-content:center;">&#8249;</button>'
      : `<button onclick="event.stopPropagation(); ffwsS2StatsPageNav('${key}', -1)" style="background:rgba(255,255,255,0.07); border:1px solid #333; color:#aaa; border-radius:50%; width:26px; height:26px; cursor:pointer; font-size:1em; display:flex; align-items:center; justify-content:center;">&#8249;</button>`;
    const nextButton = page >= totalPages - 1
      ? `<button onclick="event.stopPropagation(); ffwsS2StatsPageNav('${key}', 'reset')" title="Voltar ao início" style="background:rgba(255,255,255,0.07); border:1px solid #333; color:var(--accent); border-radius:50%; width:26px; height:26px; cursor:pointer; font-size:0.85em; display:flex; align-items:center; justify-content:center;">&#8635;</button>`
      : `<button onclick="event.stopPropagation(); ffwsS2StatsPageNav('${key}', 1)" style="background:rgba(255,255,255,0.07); border:1px solid #333; color:#aaa; border-radius:50%; width:26px; height:26px; cursor:pointer; font-size:1em; display:flex; align-items:center; justify-content:center;">&#8250;</button>`;
    return headerHtml + listHtml + (hasPagination ? `
            <div style="display:flex; align-items:center; justify-content:center; gap:8px; margin-top:10px; padding-top:8px; border-top:1px solid #222;">
                ${prevButton}
                <span style="font-size:0.75em; color:#666;">Top ${page * pageSize + 1}&#8211;${Math.min((page + 1) * pageSize, rows.length)}</span>
                ${nextButton}
            </div>` : '');
  }

  function s2StatsTeamValueCard(key, rows, valueGetter, formatter, valueLabel) {
    const ordered = rows.filter(row=>valueGetter(row)!=null).sort((a, b) => number(valueGetter(b)) - number(valueGetter(a)) || b.kills - a.kills || b.points - a.points);
    const header = `<div style="display: grid; grid-template-columns: 1fr 0.5fr; padding: 0 10px 8px 10px; font-size: 0.7em; color: #666; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;"><div>Equipe</div><div style="text-align: right;">${escapeHtml(valueLabel)}</div></div>`;
    return s2StatsPaginatedList(key, ordered, (row, rankIndex) => `<div style="display: grid; grid-template-columns: 1fr 0.5fr; align-items: center; margin-bottom: 6px; padding: 8px 10px; background: rgba(255,255,255,0.02); border-radius: 4px; border-left: 3px solid ${s2StatsRankColor(rankIndex)}; font-size: 0.85em;">
                <div class="clickable" onclick="openFFWSGlobalTeam('${jsAttr(row.team)}')" style="display: flex; align-items: center; gap: 6px; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;"><span style="font-weight:bold; color: #555; margin-right: 4px;">${rankIndex + 1}º</span><img src="${escapeHtml(logo(row.team))}" data-cff-global-team-logo="${escapeHtml(row.team)}" style="width:16px; height:16px; object-fit: contain;" onerror="this.onerror=null;this.src='escudo.webp'"><span style="font-size: 0.95em; font-weight:bold;">${escapeHtml(abbreviation(row.team))}</span></div>
                <div style="font-weight: bold; color: var(--accent); text-align: right;">${escapeHtml(formatter(valueGetter(row)))}</div>
            </div>`, header, 4);
  }

  function s2StatsTeamDualValueCard(key, rows, primaryGetter, primaryFormatter, secondaryGetter, primaryLabel, secondaryLabel) {
    const ordered = [...rows].sort((a, b) => number(primaryGetter(b)) - number(primaryGetter(a)) || b.kills - a.kills || b.points - a.points);
    const header = `<div style="display: grid; grid-template-columns: 1fr 0.5fr 0.4fr; padding: 0 10px 8px 10px; font-size: 0.7em; color: #666; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;"><div>Equipe</div><div style="text-align: right;">${escapeHtml(primaryLabel)}</div><div style="text-align: right; color:#444;">${escapeHtml(secondaryLabel)}</div></div>`;
    return s2StatsPaginatedList(key, ordered, (row, rankIndex) => `<div style="display: grid; grid-template-columns: 1fr 0.5fr 0.4fr; align-items: center; margin-bottom: 6px; padding: 8px 10px; background: rgba(255,255,255,0.02); border-radius: 4px; border-left: 3px solid ${s2StatsRankColor(rankIndex)}; font-size: 0.85em;">
                <div class="clickable" onclick="openFFWSGlobalTeam('${jsAttr(row.team)}')" style="display: flex; align-items: center; gap: 6px; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;"><span style="font-weight:bold; color: #555; margin-right: 4px;">${rankIndex + 1}º</span><img src="${escapeHtml(logo(row.team))}" data-cff-global-team-logo="${escapeHtml(row.team)}" style="width:16px; height:16px; object-fit: contain;" onerror="this.onerror=null;this.src='escudo.webp'"><span style="font-size: 0.95em; font-weight:bold;">${escapeHtml(abbreviation(row.team))}</span></div>
                <div style="font-weight: bold; color: var(--accent); text-align: right;">${escapeHtml(primaryFormatter(primaryGetter(row)))}</div>
                <div style="color: #555; font-size: 0.9em; text-align: right;">${escapeHtml(String(secondaryGetter(row)))}</div>
            </div>`, header, 4);
  }

  function s2StatsTeamPositionCard(key, rows) {
    const ordered = [...rows].sort((a, b) => a.avgPosition - b.avgPosition || b.kills - a.kills || b.points - a.points);
    const header = '<div style="display: grid; grid-template-columns: 1fr 0.5fr; padding: 0 10px 8px 10px; font-size: 0.7em; color: #666; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;"><div>Equipe</div><div style="text-align: right;">Pos</div></div>';
    return s2StatsPaginatedList(key, ordered, (row, rankIndex) => `<div style="display: grid; grid-template-columns: 1fr 0.5fr; align-items: center; margin-bottom: 6px; padding: 8px 10px; background: rgba(255,255,255,0.02); border-radius: 4px; border-left: 3px solid ${s2StatsRankColor(rankIndex)}; font-size: 0.85em;">
                <div class="clickable" onclick="openFFWSGlobalTeam('${jsAttr(row.team)}')" style="display: flex; align-items: center; gap: 6px; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;"><span style="font-weight:bold; color: #555; margin-right: 4px;">${rankIndex + 1}º</span><img src="${escapeHtml(logo(row.team))}" data-cff-global-team-logo="${escapeHtml(row.team)}" style="width:16px; height:16px; object-fit: contain;" onerror="this.onerror=null;this.src='escudo.webp'"><span style="font-size: 0.95em; font-weight:bold;">${escapeHtml(abbreviation(row.team))}</span></div>
                <div style="font-weight: bold; color: var(--accent); text-align: right;">${row.avgPosition.toFixed(2)}º</div>
            </div>`, header, 4);
  }

  function s2StatsPlayerCard(key, rows, valueGetter, formatter, valueLabel) {
    const ordered = rows.filter(row=>valueGetter(row)!=null).sort((a, b) => number(valueGetter(b)) - number(valueGetter(a)) || b.kills - a.kills || b.damage - a.damage);
    const header = `<div style="display: grid; grid-template-columns: 1.2fr 1fr 0.7fr; padding: 0 10px 8px 10px; font-size: 0.7em; color: #666; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;"><div>Jogador</div><div>Equipe</div><div style="text-align: right;">${escapeHtml(valueLabel)}</div></div>`;
    return s2StatsPaginatedList(key, ordered, (row, rankIndex) => `<div style="display: grid; grid-template-columns: 1.2fr 1fr 0.7fr; align-items: center; margin-bottom: 6px; padding: 8px 10px; background: rgba(255,255,255,0.02); border-radius: 4px; border-left: 3px solid ${s2StatsRankColor(rankIndex)}; font-size: 0.85em;">
                <div style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;"><span style="font-weight:bold; color: #555; margin-right: 4px;">${rankIndex + 1}º</span><span class="clickable" onclick="openFFWSGlobalPlayer('${jsAttr(row.name)}','${jsAttr(row.team)}')" title="${escapeHtml(row.name)}">${escapeHtml(row.name)}</span></div>
                <div class="clickable" onclick="openFFWSGlobalTeam('${jsAttr(row.team)}')" style="display: flex; align-items: center; gap: 6px; color: #9aa0a6; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;"><img src="${escapeHtml(logo(row.team))}" data-cff-global-team-logo="${escapeHtml(row.team)}" style="width:14px; height:14px; object-fit: contain;" onerror="this.onerror=null;this.src='escudo.webp'"><span style="font-size: 0.9em;">${escapeHtml(abbreviation(row.team))}</span></div>
                <div style="font-weight: bold; color: var(--accent); text-align: right;">${escapeHtml(formatter(valueGetter(row)))}</div>
            </div>`, header, 4);
  }

  function s2StatsStageLabel(stage) {
    return stage === 'classificatoria' ? 'Knockout • Fase 1' : stage === 'segundaFase' ? 'Knockout • Fase 2' : stage === 'lastChance' ? 'Last Chance' : stage === 'final' ? 'Grande Final' : String(stage || '');
  }

  function s2StatsStageShortLabel(stage) {
    return stage === 'classificatoria' ? 'Knockout 1' : stage === 'segundaFase' ? 'Knockout 2' : stage === 'lastChance' ? 'Last Chance' : stage === 'final' ? 'Grande Final' : String(stage || '');
  }

  function s2StatsMapShortLabel(map) {
    const raw = String(map || '').trim();
    const key = normalize(raw);
    if (key === 'NOVATERRA') return 'Nova T.';
    if (key === 'PURGATORIO') return 'Purg.';
    if (key === 'KALAHARI') return 'Kalah.';
    return raw;
  }

  function s2StatsDropNumber(event) {
    return number(event?.roundDrop || event?.drop || event?.queda || event?.number);
  }

  function s2StatsDropLabel(event, short = false) {
    const session = number(event?.session);
    const drop = s2StatsDropNumber(event);
    return short ? `${session ? `R${session} • ` : ''}Q${drop}` : `${session ? `Rodada ${session} • ` : ''}Queda ${drop}`;
  }

  function s2StatsRecordContext(row, daily = false) {
    const parts = [s2StatsStageShortLabel(row.stage)];
    if (row.day) parts.push(`D${row.day}`);
    if (!daily && row.drop) parts.push(s2StatsDropLabel(row, true));
    if (!daily && row.map) parts.push(s2StatsMapShortLabel(row.map));
    if (daily && row.matches) parts.push(`${row.matches}Q`);
    return parts.filter(Boolean).join(' • ');
  }

  function s2StatsRecordPlayerCard(key, rows, valueGetter, formatter, valueLabel, daily = false) {
    const ordered = rows.filter(row=>valueGetter(row)!=null).sort((a, b) => number(valueGetter(b)) - number(valueGetter(a)) || number(b.kills) - number(a.kills) || number(b.damage) - number(a.damage));
    const header = `<div style="display:grid;grid-template-columns:1.58fr .72fr .62fr;padding:0 10px 8px;font-size:.7em;color:#666;font-weight:bold;text-transform:uppercase;letter-spacing:1px"><div>Jogador</div><div>Equipe</div><div style="text-align:right">${escapeHtml(valueLabel)}</div></div>`;
    return s2StatsPaginatedList(key, ordered, (row, rankIndex) => `<div style="display:grid;grid-template-columns:1.58fr .72fr .62fr;align-items:center;margin-bottom:6px;padding:8px 10px;background:rgba(255,255,255,.02);border-radius:4px;border-left:3px solid ${s2StatsRankColor(rankIndex)};font-size:.85em">
      <div style="min-width:0"><div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><span style="font-weight:bold;color:#555;margin-right:4px">${rankIndex + 1}º</span><span class="clickable" onclick="openFFWSGlobalPlayer('${jsAttr(row.name)}','${jsAttr(row.team)}')" title="${escapeHtml(row.name)}">${escapeHtml(row.name)}</span></div><small style="display:block;color:#56606d;margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(s2StatsRecordContext(row, daily))}</small></div>
      <div class="clickable" onclick="openFFWSGlobalTeam('${jsAttr(row.team)}')" style="display:flex;align-items:center;gap:6px;color:#9aa0a6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><img src="${escapeHtml(logo(row.team))}" data-cff-global-team-logo="${escapeHtml(row.team)}" style="width:14px;height:14px;object-fit:contain" onerror="this.onerror=null;this.src='escudo.webp'"><span style="font-size:.9em">${escapeHtml(abbreviation(row.team))}</span></div>
      <div style="font-weight:bold;color:var(--accent);text-align:right">${escapeHtml(formatter(valueGetter(row)))}</div>
    </div>`, header, 4);
  }

  function s2StatsRecordTeamCard(key, rows, valueGetter, formatter, valueLabel, daily = false) {
    const ordered = rows.filter(row=>valueGetter(row)!=null).sort((a, b) => number(valueGetter(b)) - number(valueGetter(a)) || number(b.kills) - number(a.kills) || number(b.points) - number(a.points));
    const header = `<div style="display:grid;grid-template-columns:1.35fr .62fr;padding:0 10px 8px;font-size:.7em;color:#666;font-weight:bold;text-transform:uppercase;letter-spacing:1px"><div>Equipe</div><div style="text-align:right">${escapeHtml(valueLabel)}</div></div>`;
    return s2StatsPaginatedList(key, ordered, (row, rankIndex) => `<div style="display:grid;grid-template-columns:1.35fr .62fr;align-items:center;margin-bottom:6px;padding:8px 10px;background:rgba(255,255,255,.02);border-radius:4px;border-left:3px solid ${s2StatsRankColor(rankIndex)};font-size:.85em">
      <div class="clickable" onclick="openFFWSGlobalTeam('${jsAttr(row.team)}')" style="min-width:0"><div style="display:flex;align-items:center;gap:6px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><span style="font-weight:bold;color:#555;margin-right:4px">${rankIndex + 1}º</span><img src="${escapeHtml(logo(row.team))}" data-cff-global-team-logo="${escapeHtml(row.team)}" style="width:16px;height:16px;object-fit:contain" onerror="this.onerror=null;this.src='escudo.webp'"><span style="font-size:.95em;font-weight:bold">${escapeHtml(abbreviation(row.team))}</span></div><small style="display:block;color:#56606d;margin-top:3px;margin-left:26px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(s2StatsRecordContext(row, daily))}</small></div>
      <div style="font-weight:bold;color:var(--accent);text-align:right">${escapeHtml(formatter(valueGetter(row)))}</div>
    </div>`, header, 4);
  }

  function statsRecordRows(events, playerEntries) {
    const eventByDrop = new Map(events.map(event => [s2DropReportEventKey(event), event]));
    const playerDrop = playerEntries.map(entry => {
      const event = eventByDrop.get(s2DropReportEventKey({ ...entry, _stage: entry.stage }));
      return {
      name: entry.name, team: entry.team, stage: entry.stage || 'classificatoria', day: number(entry.day), drop: number(entry.drop), map: entry.map || '',
      roundDrop: event?.roundDrop, session: event?.session,
      kills: number(entry.kills), damage: nullableNumber(entry.damage), assists: number(entry.assists), matches: 1
    }; });

    const playerDayMap = new Map();
    playerDrop.forEach(row => {
      const key = `${row.stage}:${row.day}:${normalize(row.name)}:${normalize(row.team)}`;
      if (!playerDayMap.has(key)) playerDayMap.set(key, { name: row.name, team: row.team, stage: row.stage, day: row.day, kills: 0, damage: 0, assists: 0, matches: 0 });
      const out = playerDayMap.get(key);
      out.kills += row.kills; out.damage = addKnown(out.damage, row.damage); out.assists += row.assists; out.matches += 1;
    });

    const damageByTeamDrop = new Map();
    playerDrop.forEach(row => {
      const key = `${row.stage}:${row.day}:${row.drop}:${normalize(row.team)}`;
      const totals = damageByTeamDrop.get(key) || { damage: 0, players: new Set() };
      totals.damage = addKnown(totals.damage, row.damage);
      totals.players.add(normalize(row.name));
      damageByTeamDrop.set(key, totals);
    });

    const teamDrop = [];
    events.forEach(event => {
      const stage = event._stage || 'classificatoria';
      const day = number(event._day);
      const drop = number(event.drop || event.queda || event.number);
      const map = String(event.map || event.mapa || '');
      eventResults(event).forEach(result => {
        const team = result.team || result.equipe;
        if (!team) return;
        const coverage = damageByTeamDrop.get(`${stage}:${day}:${drop}:${normalize(team)}`);
        teamDrop.push({
          team, stage, day, drop, map, roundDrop: event.roundDrop, session: event.session, matches: 1,
          points: number(result.points ?? result.pontos ?? (number(result.placementPoints) + number(result.kills))),
          kills: number(result.kills ?? result.abates),
          booyahs: number(result.booyahs ?? result.booyah ?? (number(result.position ?? result.posicao) === 1 ? 1 : 0)),
          damage: coverage?.players.size === 4 ? coverage.damage : null
        });
      });
    });

    const teamDayMap = new Map();
    teamDrop.forEach(row => {
      const key = `${row.stage}:${row.day}:${normalize(row.team)}`;
      if (!teamDayMap.has(key)) teamDayMap.set(key, { team: row.team, stage: row.stage, day: row.day, points: 0, kills: 0, booyahs: 0, damage: 0, matches: 0 });
      const out = teamDayMap.get(key);
      out.points += row.points; out.kills += row.kills; out.booyahs += row.booyahs; out.damage = out.damage === null || row.damage === null ? null : out.damage + row.damage; out.matches += 1;
    });

    return { playerDrop, playerDay: [...playerDayMap.values()], teamDrop, teamDay: [...teamDayMap.values()] };
  }

  function s2DropReportCache() {
    if (!window.__ffwsGlobalDropReportCache) window.__ffwsGlobalDropReportCache = { drops: new Map(), days: new Map(), context: {} };
    const cache = window.__ffwsGlobalDropReportCache;
    if (!cache.drops) cache.drops = new Map();
    if (!cache.days) cache.days = new Map();
    if (!cache.context || typeof cache.context !== 'object') cache.context = {};
    return cache;
  }

  function s2DropReportEventKey(event) {
    return `${event?._stage || 'classificatoria'}:${number(event?._day || event?.day || event?.round)}:${number(event?.drop || event?.queda || event?.number)}`;
  }

  function s2DropReportDayKey(stage, day) {
    return `day:${String(stage || 'classificatoria')}:${number(day)}`;
  }

  function s2DropReportAllEvents() {
    return statsStageEvents('geral');
  }

  function s2DropReportFindEvent(key) {
    return s2DropReportAllEvents().find(event => s2DropReportEventKey(event) === String(key || '')) || null;
  }

  function s2DropReportFindDay(stage, day, sourceEvents = null) {
    const events = Array.isArray(sourceEvents) ? sourceEvents : s2DropReportAllEvents();
    return events.filter(event => String(event._stage || 'classificatoria') === String(stage || 'classificatoria') && number(event._day) === number(day));
  }

  function s2DropReportBuild(event) {
    if (!event) return null;
    const cache = s2DropReportCache();
    const key = s2DropReportEventKey(event);
    if (cache.drops.has(key)) return cache.drops.get(key);
    const stage = event._stage || 'classificatoria';
    const day = number(event._day || event.day || event.round);
    const drop = number(event.drop || event.queda || event.number);
    const map = String(event.map || event.mapa || '');
    const rawPlayers = allPlayerEntries().filter(entry => String(entry.stage || 'classificatoria') === stage
      && number(entry.day) === day
      && number(entry.drop) === drop)
      .map(entry => ({
        name: entry.name || entry.player || '—', team: entry.team || entry.equipe || '',
        kills: number(entry.kills ?? entry.abates), damage: nullableNumber(entry.damage ?? entry.dano),
        assists: number(entry.assists ?? entry.assistencias), mvp: number(entry.mvp ?? entry.mvps), matches: 1
      }));
    const playerTeamTotals = new Map();
    rawPlayers.forEach(player => {
      const teamKey = normalize(player.team);
      if (!playerTeamTotals.has(teamKey)) playerTeamTotals.set(teamKey, { damage: 0, assists: 0, playerKills: 0 });
      const out = playerTeamTotals.get(teamKey);
      out.damage = addKnown(out.damage, player.damage); out.assists += player.assists; out.playerKills += player.kills;
    });
    const teams = eventResults(event).map(result => {
      const team = result.team || result.equipe || '';
      const extras = playerTeamTotals.get(normalize(team)) || { damage: 0, assists: 0, playerKills: 0 };
      const position = number(result.position || result.posicao);
      const placementPoints = number(result.placementPoints ?? result.pontosColocacao ?? result.pp);
      const kills = number(result.kills ?? result.abates);
      const points = number(result.points ?? result.pontos ?? (placementPoints + kills));
      return { team, position, placementPoints, kills, points, booyah: number(result.booyah ?? result.booyahs) || (position === 1 ? 1 : 0), damage: extras.damage, assists: extras.assists, matches: 1 };
    });
    const positionByTeam = new Map(teams.map(row => [normalize(row.team), row.position]));
    const players = rawPlayers.map(player => ({
      ...player,
      note: calculateS2CffNote(player.kills, player.damage, player.assists, player.mvp, positionByTeam.get(normalize(player.team)) || 0)
    }));
    const booyah = teams.find(row => row.booyah || row.position === 1) || null;
    const topBy = (rows, getter, asc = false) => rows.filter(row=>getter(row)!=null).sort((a, b) => asc ? number(getter(a)) - number(getter(b)) : number(getter(b)) - number(getter(a)))[0] || null;
    const report = {
      mode: 'drop', key, event, stage, day, drop, map, roundDrop: event.roundDrop, session: event.session, maps: map ? [map] : [], dropsCount: 1, teams, players, booyah, booyahs: booyah ? [{ team: booyah.team, drop, map }] : [],
      totals: {
        kills: teams.reduce((sum, row) => sum + row.kills, 0),
        points: teams.reduce((sum, row) => sum + row.points, 0),
        placementPoints: teams.reduce((sum, row) => sum + row.placementPoints, 0),
        damage: players.reduce((sum, row) => addKnown(sum, row.damage), 0),
        assists: players.reduce((sum, row) => sum + row.assists, 0)
      },
      leaders: {
        playerKills: topBy(players, row => row.kills), playerDamage: topBy(players, row => row.damage), playerAssists: topBy(players, row => row.assists),
        teamPoints: topBy(teams, row => row.points), teamKills: topBy(teams, row => row.kills), teamDamage: topBy(teams, row => row.damage)
      }
    };
    cache.drops.set(key, report);
    return report;
  }

  function s2DropReportDayBuild(stage, day, sourceEvents = null) {
    const cache = s2DropReportCache();
    const key = s2DropReportDayKey(stage, day);
    if (!sourceEvents && cache.days.has(key)) return cache.days.get(key);
    const dayEvents = s2DropReportFindDay(stage, day, sourceEvents);
    if (!dayEvents.length) return null;
    const reports = dayEvents.sort((a, b) => number(a.drop || a.number) - number(b.drop || b.number)).map(s2DropReportBuild).filter(Boolean);
    const teamMap = new Map();
    const playerMap = new Map();
    reports.forEach(report => {
      report.teams.forEach(row => {
        const teamKey = normalize(row.team);
        if (!teamMap.has(teamKey)) teamMap.set(teamKey, { team: row.team, points: 0, placementPoints: 0, kills: 0, damage: 0, assists: 0, booyah: 0, matches: 0, position: 0 });
        const out = teamMap.get(teamKey);
        out.points += row.points; out.placementPoints += row.placementPoints; out.kills += row.kills; out.damage = addKnown(out.damage, row.damage); out.assists += row.assists; out.booyah += row.booyah; out.matches += 1;
      });
      report.players.forEach(row => {
        const playerKey = `${normalize(row.name)}__${normalize(row.team)}`;
        if (!playerMap.has(playerKey)) playerMap.set(playerKey, { name: row.name, team: row.team, kills: 0, damage: 0, assists: 0, mvp: 0, matches: 0, noteSum: 0 });
        const out = playerMap.get(playerKey);
        out.kills += row.kills; out.damage = addKnown(out.damage, row.damage); out.assists += row.assists; out.mvp += row.mvp; out.matches += 1; out.noteSum += number(row.note);
      });
    });
    const rankedTeams = [...teamMap.values()].sort((a, b) => b.points - a.points || b.booyah - a.booyah || b.kills - a.kills || b.damage - a.damage || a.team.localeCompare(b.team, 'pt-BR'));
    rankedTeams.forEach((row, index) => { row.position = index + 1; });
    const minDailyMatches = Math.max(1, Math.ceil(reports.length / 2));
    const players = [...playerMap.values()].map(row => {
      const dropAverageNote = row.damage===null?null:row.matches ? row.noteSum / row.matches : 0;
      return {
        ...row,
        dropAverageNote,
        note: row.damage===null?null:row.matches >= minDailyMatches ? calculateS2DailyCffNote(row.kills, row.damage, row.mvp, row.matches, stage) : dropAverageNote
      };
    });
    const topBy = (rows, getter) => rows.filter(row=>getter(row)!=null).sort((a, b) => number(getter(b)) - number(getter(a)))[0] || null;
    const maps = [];
    reports.forEach(report => { if (report.map && !maps.some(map => normalize(map) === normalize(report.map))) maps.push(report.map); });
    const booyahs = reports.map(report => report.booyah ? { team: report.booyah.team, drop: report.drop, map: report.map } : null).filter(Boolean);
    const fullDayCount = s2DropReportFindDay(stage, day).length;
    const report = {
      mode: 'day', key, stage: String(stage || 'classificatoria'), day: number(day), drop: 0, map: '', maps, dropsCount: reports.length, reports, teams: rankedTeams, players, booyah: null, booyahs, isPartialDay: Boolean(sourceEvents && reports.length < fullDayCount),
      totals: {
        kills: reports.reduce((sum, row) => sum + row.totals.kills, 0),
        points: reports.reduce((sum, row) => sum + row.totals.points, 0),
        placementPoints: reports.reduce((sum, row) => sum + row.totals.placementPoints, 0),
        damage: reports.reduce((sum, row) => addKnown(sum, row.totals.damage), 0),
        assists: reports.reduce((sum, row) => sum + row.totals.assists, 0)
      },
      leaders: {
        playerKills: topBy(players, row => row.kills), playerDamage: topBy(players, row => row.damage), playerAssists: topBy(players, row => row.assists),
        teamPoints: topBy(rankedTeams, row => row.points), teamKills: topBy(rankedTeams, row => row.kills), teamDamage: topBy(rankedTeams, row => row.damage)
      }
    };
    if (!sourceEvents) cache.days.set(key, report);
    return report;
  }

  function s2DropReportResolveCurrent() {
    if (state.dropReport?.mode === 'day') {
      const match = String(state.dropReport.key || '').match(/^day:([^:]+):(\d+)$/);
      return match ? s2DropReportDayBuild(match[1], number(match[2]), filteredStatsEvents()) : null;
    }
    return s2DropReportBuild(s2DropReportFindEvent(state.dropReport?.key));
  }

  function s2DropReportSplitContext(mode = 'drop') {
    const cache = s2DropReportCache();
    if (cache.context[mode]) return cache.context[mode];
    let reports;
    if (mode === 'day') {
      const groups = new Map();
      s2DropReportAllEvents().forEach(event => {
        const key = `${event._stage}:${event._day}`;
        if (!groups.has(key)) groups.set(key, { stage: event._stage, day: event._day });
      });
      reports = [...groups.values()].map(group => s2DropReportDayBuild(group.stage, group.day)).filter(Boolean);
    } else reports = s2DropReportAllEvents().map(s2DropReportBuild).filter(Boolean);
    const values = getter => reports.map(report => number(getter(report))).filter(value => Number.isFinite(value));
    const playerValues = metric => reports.flatMap(report => report.players.map(row => number(row[metric])));
    const teamValues = metric => reports.flatMap(report => report.teams.map(row => number(row[metric])));
    cache.context[mode] = {
      totalKills: values(report => report.totals.kills), totalPoints: values(report => report.totals.points), totalDamage: values(report => report.totals.damage),
      playerKills: playerValues('kills'), playerDamage: playerValues('damage'), playerAssists: playerValues('assists'),
      teamPoints: teamValues('points'), teamKills: teamValues('kills'), teamDamage: teamValues('damage')
    };
    return cache.context[mode];
  }

  function s2DropReportRank(value, values) {
    const unique = [...new Set((values || []).map(number))].sort((a, b) => b - a);
    const index = unique.indexOf(number(value));
    return index < 0 ? 0 : index + 1;
  }

  function s2DropReportBadge(rank) {
    if (rank === 1) return '<span class="ffws-global-drop-record-badge is-record">🔥 RECORDE DO SPLIT</span>';
    if (rank === 2) return '<span class="ffws-global-drop-record-badge">🥈 TOP 2 DO SPLIT</span>';
    if (rank === 3) return '<span class="ffws-global-drop-record-badge">🥉 TOP 3 DO SPLIT</span>';
    return '';
  }

  function s2DropReportMetricCard(label, value, sub = '', rank = 0) {
    return `<article class="ffws-global-drop-summary-card"><small>${escapeHtml(label)}</small><strong>${escapeHtml(String(value))}</strong>${sub ? `<span>${escapeHtml(sub)}</span>` : ''}${s2DropReportBadge(rank)}</article>`;
  }

  function s2DropReportHighlightCard(label, row, metric, formatter, rank = 0, isTeam = false) {
    if (!row) return '';
    const name = isTeam ? row.team : row.name;
    const team = row.team || '';
    const action = isTeam ? `showFFWSGlobalDropReportTeam('${jsAttr(team)}')` : `openFFWSGlobalPlayer('${jsAttr(name)}','${jsAttr(team)}')`;
    return `<article class="ffws-global-drop-highlight-card"><small>${escapeHtml(label)}</small><button type="button" onclick="${action}"><span>${isTeam ? `<img src="${escapeHtml(logo(team))}" data-cff-global-team-logo="${escapeHtml(team)}" onerror="this.onerror=null;this.src='escudo.webp'">` : ''}<strong>${escapeHtml(name)}</strong>${!isTeam && team ? `<em>${escapeHtml(abbreviation(team))}</em>` : ''}</span><b>${escapeHtml(formatter(row[metric]))}</b></button>${s2DropReportBadge(rank)}</article>`;
  }

  function s2DropReportBooyahHtml(report) {
    if (report.mode === 'drop') {
      const booyah = report.booyah;
      if (!booyah) return '';
      return `<button type="button" class="ffws-global-drop-booyah" onclick="showFFWSGlobalDropReportTeam('${jsAttr(booyah.team)}')"><small>BOOYAH</small><span><img src="${escapeHtml(logo(booyah.team))}" data-cff-global-team-logo="${escapeHtml(booyah.team)}" onerror="this.onerror=null;this.src='escudo.webp'"><strong>${escapeHtml(booyah.team)}</strong></span></button>`;
    }
    const counts = new Map();
    report.booyahs.forEach(item => { const key = normalize(item.team); if (!counts.has(key)) counts.set(key, { team: item.team, count: 0 }); counts.get(key).count += 1; });
    const rows = [...counts.values()].sort((a, b) => b.count - a.count || a.team.localeCompare(b.team, 'pt-BR'));
    return `<div class="ffws-global-day-booyahs"><small>BOOYAHS DO DIA</small><div>${rows.map(row => `<button type="button" onclick="showFFWSGlobalDropReportTeam('${jsAttr(row.team)}')"><img src="${escapeHtml(logo(row.team))}" data-cff-global-team-logo="${escapeHtml(row.team)}" onerror="this.onerror=null;this.src='escudo.webp'"><span>${escapeHtml(abbreviation(row.team))}</span><b>${row.count}</b></button>`).join('')}</div></div>`;
  }

  function s2DropReportSummaryHtml(report) {
    const isDay = report.mode === 'day';
    const context = s2DropReportSplitContext(isDay ? 'day' : 'drop');
    const leaders = report.leaders;
    const rankOf = (value, values) => report.isPartialDay||value==null ? 0 : s2DropReportRank(value, values);
    const period = isDay ? (report.isPartialDay ? 'no recorte do dia' : 'no dia') : 'na queda';
    const heroTitle = isDay ? `${report.dropsCount} quedas disputadas` : (report.map || 'Mapa não informado');
    const heroMeta = isDay ? `${s2StatsStageLabel(report.stage)} • Dia ${report.day}` : `${s2StatsStageLabel(report.stage)} • Dia ${report.day} • ${s2StatsDropLabel(report)}`;
    const mapLine = isDay && report.maps.length ? `<div class="ffws-global-day-map-list">${report.maps.map(map => `<span>${escapeHtml(map)}</span>`).join('')}</div>` : '';
    return `<div class="ffws-global-drop-report-overview">
      <div class="ffws-global-drop-report-hero"><div><span>${escapeHtml(heroMeta)}</span><h3>${escapeHtml(heroTitle)}</h3>${mapLine}</div>${s2DropReportBooyahHtml(report)}</div>
      <div class="ffws-global-drop-summary-grid">
        ${s2DropReportMetricCard('Total de abates', report.totals.kills, period, rankOf(report.totals.kills, context.totalKills))}
        ${s2DropReportMetricCard('Total de pontos', report.totals.points, 'somando as equipes', rankOf(report.totals.points, context.totalPoints))}
        ${report.players.length ? s2DropReportMetricCard('Dano total', formatKnown(report.totals.damage), 'dos jogadores', rankOf(report.totals.damage, context.totalDamage)) : ''}
        ${report.players.length ? s2DropReportMetricCard('Assistências', report.totals.assists, period) : ''}
        ${s2DropReportMetricCard('Equipes', report.teams.length, 'participantes')}
        ${s2DropReportMetricCard('Pontos de colocação', report.totals.placementPoints, 'distribuídos')}
      </div>
      <div class="ffws-global-drop-report-subhead"><h4>Destaques ${isDay ? 'do dia' : 'da queda'}</h4><p>Comparação automática com ${isDay ? 'os outros dias' : 'todas as quedas'} já cadastrados no split.</p></div>
      <div class="ffws-global-drop-highlight-grid">
        ${report.players.length ? s2DropReportHighlightCard('Mais abates', leaders.playerKills, 'kills', value => `${value} K`, rankOf(leaders.playerKills?.kills, context.playerKills)) : ''}
        ${report.players.length ? s2DropReportHighlightCard('Mais dano', leaders.playerDamage, 'damage', value => number(value).toLocaleString('pt-BR'), rankOf(leaders.playerDamage?.damage, context.playerDamage)) : ''}
        ${report.players.length ? s2DropReportHighlightCard('Mais assistências', leaders.playerAssists, 'assists', value => `${value} AST`, rankOf(leaders.playerAssists?.assists, context.playerAssists)) : ''}
        ${s2DropReportHighlightCard('Time com mais pontos', leaders.teamPoints, 'points', value => `${value} PTS`, rankOf(leaders.teamPoints?.points, context.teamPoints), true)}
        ${s2DropReportHighlightCard('Time com mais abates', leaders.teamKills, 'kills', value => `${value} K`, rankOf(leaders.teamKills?.kills, context.teamKills), true)}
        ${report.players.length ? s2DropReportHighlightCard('Time com mais dano', leaders.teamDamage, 'damage', value => number(value).toLocaleString('pt-BR'), rankOf(leaders.teamDamage?.damage, context.teamDamage), true) : ''}
      </div>
    </div>`;
  }

  function s2DropReportTeamSort(rows, sortKey) {
    const getters = { points: row => row.points, kills: row => row.kills, placementPoints: row => row.placementPoints, damage: row => row.damage, assists: row => row.assists, position: row => row.position };
    const getter = getters[sortKey] || getters.points;
    return [...rows].sort((a, b) => sortKey === 'position'
      ? getter(a) - getter(b)
      : getter(b) - getter(a) || a.position - b.position || b.kills - a.kills);
  }

  function s2DropReportTeamDetailHtml(report, teamName) {
    const team = report.teams.find(row => normalize(row.team) === normalize(teamName));
    if (!team) return '';
    const players = report.players.filter(row => normalize(row.team) === normalize(team.team)).sort((a, b) => b.kills - a.kills || b.damage - a.damage || b.assists - a.assists);
    const posLabel = report.mode === 'day' ? 'Posição no dia' : 'Posição na queda';
    return `<section class="ffws-global-drop-team-detail">
      <div class="ffws-global-drop-team-detail-head"><div><img src="${escapeHtml(logo(team.team))}" data-cff-global-team-logo="${escapeHtml(team.team)}" onerror="this.onerror=null;this.src='escudo.webp'"><span><small>${escapeHtml(report.mode === 'day' ? `DIA ${report.day}` : `DIA ${report.day} • ${s2StatsDropLabel(report, true)}`)}</small><strong>${escapeHtml(team.team)}</strong></span></div><button type="button" onclick="hideFFWSGlobalDropReportTeam()">Fechar</button></div>
      <div class="ffws-global-team-detail-metrics">
        ${s2DropReportMetricCard(posLabel, `${team.position || '—'}º`)}
        ${s2DropReportMetricCard('Pontos', team.points)}
        ${s2DropReportMetricCard('Pontos colocação', team.placementPoints)}
        ${s2DropReportMetricCard('Abates', team.kills)}
        ${report.players.length ? s2DropReportMetricCard('Dano', formatKnown(team.damage)) : ''}
        ${report.players.length ? s2DropReportMetricCard('Assistências', team.assists) : ''}
        ${s2DropReportMetricCard('Booyahs', team.booyah || 0)}
      </div>
      <div class="ffws-global-drop-report-subhead"><h4>Jogadores da equipe</h4><p>${players.length} jogadores com dados neste recorte.</p></div>
      <div class="ffws-global-team-detail-player-head"><span>JOGADOR</span><span>K</span><span>DANO</span><span>AST</span><span>CFF</span></div>
      <div class="ffws-global-team-detail-players">${players.map(row => `<button type="button" onclick="openFFWSGlobalPlayer('${jsAttr(row.name)}','${jsAttr(row.team)}')"><strong>${escapeHtml(row.name)}</strong><b>${row.kills}</b><span>${formatKnown(row.damage)}</span><span>${row.assists}</span><em class="ffws-global-note-badge ${noteBadgeClass(row.note)}">${row.note===null?'—':number(row.note).toFixed(1)}</em></button>`).join('')}</div>
    </section>`;
  }

  function s2DropReportTeamsHtml(report) {
    const sortKey = String(state.dropReport?.teamSort || 'points');
    const rows = s2DropReportTeamSort(report.teams, sortKey);
    const isDay = report.mode === 'day';
    const options = [['points','Pontos'],['kills','Abates'],['placementPoints','Pontos por colocação'],['damage','Dano'],['assists','Assistências'],['position',isDay ? 'Posição no dia' : 'Posição na queda']];
    const detail = state.dropReport.teamDetail ? s2DropReportTeamDetailHtml(report, state.dropReport.teamDetail) : '';
    return `<div class="ffws-global-drop-report-list-page">${detail}<div class="ffws-global-drop-report-toolbar"><div><strong>Relatório das equipes</strong><span>${isDay ? 'A posição à esquerda é o ranking acumulado do dia por pontos.' : 'O número à esquerda é a posição real da equipe na queda.'}</span></div><label>Ordenar por <select onchange="setFFWSGlobalDropReportTeamSort(this.value)">${options.map(([value,label]) => `<option value="${value}"${sortKey===value?' selected':''}>${label}</option>`).join('')}</select></label></div>
      <div class="ffws-global-drop-place-legend">${isDay ? '<span class="p1">1º do dia</span><span class="p2">2º</span><span class="p3">3º</span><span>Ranking acumulado neste dia</span>' : '<span class="p1">1º Booyah</span><span class="p2">2º</span><span class="p3">3º</span><span>4º–12º colocação na queda</span>'}</div>
      <div class="ffws-global-drop-team-head"><span>POS</span><span>EQUIPE</span><span>PTS</span><span>PC</span><span>K</span><span>DANO</span><span>AST</span></div>
      <div class="ffws-global-drop-team-list">${rows.map(row => `<div class="ffws-global-drop-team-row place-${Math.min(row.position || 12,12)}">
        <span class="ffws-global-drop-place">${row.position || '—'}º</span>
        <button type="button" class="ffws-global-drop-team-name" onclick="showFFWSGlobalDropReportTeam('${jsAttr(row.team)}')"><img src="${escapeHtml(logo(row.team))}" data-cff-global-team-logo="${escapeHtml(row.team)}" onerror="this.onerror=null;this.src='escudo.webp'"><span><strong>${escapeHtml(abbreviation(row.team))}</strong><small>${escapeHtml(abbreviation(row.team))}</small></span></button>
        <strong class="ffws-global-drop-primary">${row.points}</strong><span class="ffws-global-drop-desktop-stat">${row.placementPoints}</span><strong>${row.kills}</strong><span class="ffws-global-drop-desktop-stat">${report.players.length ? formatKnown(row.damage) : '—'}</span><span class="ffws-global-drop-desktop-stat">${report.players.length ? row.assists : '—'}</span>
        <div class="ffws-global-drop-mobile-extra"><span>PC <b>${row.placementPoints}</b></span>${report.players.length ? `<span>Dano <b>${formatKnown(row.damage)}</b></span><span>Ast <b>${row.assists}</b></span>` : ''}${row.booyah ? `<span>B! <b>${row.booyah}</b></span>` : ''}</div>
      </div>`).join('')}</div></div>`;
  }

  function s2DropReportPlayerSort(rows, sortKey) {
    const getter = sortKey === 'damage' ? row => row.damage : sortKey === 'assists' ? row => row.assists : sortKey === 'note' ? row => row.note : row => row.kills;
    return [...rows].sort((a, b) => getter(b) - getter(a) || b.kills - a.kills || b.damage - a.damage || a.name.localeCompare(b.name, 'pt-BR'));
  }

  function s2DropReportPlayerTeamFiltersHtml(report) {
    const teams = [...new Map(report.players.filter(row => row.team).map(row => [normalize(row.team), row.team])).values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const selected = new Set(state.dropReport.playerTeams || []);
    return `<div class="ffws-global-player-team-filters"><div class="ffws-global-player-team-filter-head"><span>Filtrar por equipe</span><button type="button" onclick="clearFFWSGlobalDropReportPlayerTeams()" ${selected.size ? '' : 'disabled'}>LIMPAR TUDO</button></div><div class="ffws-global-player-team-filter-logos">${teams.map(team => `<button type="button" class="${selected.has(normalize(team)) ? 'active' : ''}" title="${escapeHtml(team)}" aria-pressed="${selected.has(normalize(team)) ? 'true' : 'false'}" onclick="toggleFFWSGlobalDropReportPlayerTeam('${jsAttr(team)}')"><img src="${escapeHtml(logo(team))}" data-cff-global-team-logo="${escapeHtml(team)}" alt="${escapeHtml(abbreviation(team))}" onerror="this.onerror=null;this.src='escudo.webp'"></button>`).join('')}</div></div>`;
  }

  function s2DropReportCompactMetric(value) {
    const n = Math.max(0, number(value));
    if (n < 1000) return String(Math.round(n));
    const compact = Math.floor(n / 100) / 10;
    return `${compact.toFixed(1).replace('.', ',')}k`;
  }

  function s2DropReportPlayersHtml(report) {
    const sortKey = String(state.dropReport?.playerSort || 'kills');
    const selectedTeams = new Set(state.dropReport.playerTeams || []);
    const allRows = s2DropReportPlayerSort(report.players, sortKey);
    const rows = selectedTeams.size ? allRows.filter(row => selectedTeams.has(normalize(row.team))) : allRows;
    const options = [['kills','Abates'],['damage','Dano'],['assists','Assistências'],['note','Nota CFF']];
    return `<div class="ffws-global-drop-report-list-page"><div class="ffws-global-drop-report-toolbar"><div><strong>Relatório dos jogadores</strong><span>${rows.length}${selectedTeams.size ? ` de ${allRows.length}` : ''} jogadores neste ${report.mode === 'day' ? 'dia' : 'recorte'}.</span></div><label>Ordenar por <select onchange="setFFWSGlobalDropReportPlayerSort(this.value)">${options.map(([value,label]) => `<option value="${value}"${sortKey===value?' selected':''}>${label}</option>`).join('')}</select></label></div>
      ${s2DropReportPlayerTeamFiltersHtml(report)}
      <div class="ffws-global-drop-player-head"><span class="ffws-global-drop-rank-head">#</span><span class="ffws-global-drop-player-label"><span class="ffws-global-desktop">JOGADOR</span><span class="ffws-global-mobile">J</span></span><span><span class="ffws-global-desktop">EQP</span><span class="ffws-global-mobile">E</span></span><span><span class="ffws-global-desktop">KILLS</span><span class="ffws-global-mobile">K</span></span><span><span class="ffws-global-desktop">ASSIT.</span><span class="ffws-global-mobile">AST.</span></span><span><span class="ffws-global-desktop">DANO</span><span class="ffws-global-mobile">DMG</span></span><span>CFF</span></div>
      <div class="ffws-global-drop-player-list">${rows.length ? rows.map((row,index) => `<div class="ffws-global-drop-player-row">
        <span class="ffws-global-drop-player-rank">${index + 1}º</span><button type="button" class="ffws-global-drop-player-name" onclick="openFFWSGlobalPlayer('${jsAttr(row.name)}','${jsAttr(row.team)}')"><strong>${escapeHtml(row.name)}</strong><small>${escapeHtml(abbreviation(row.team))}</small></button>
        <button type="button" class="ffws-global-drop-player-team" title="${escapeHtml(row.team)}" onclick="toggleFFWSGlobalDropReportPlayerTeam('${jsAttr(row.team)}')"><img src="${escapeHtml(logo(row.team))}" data-cff-global-team-logo="${escapeHtml(row.team)}" alt="${escapeHtml(abbreviation(row.team))}" onerror="this.onerror=null;this.src='escudo.webp'"></button>
        <strong class="ffws-global-drop-primary ffws-global-drop-player-kills">${row.kills}</strong><span class="ffws-global-drop-player-assists">${row.assists}</span><span class="ffws-global-drop-player-damage"><span class="ffws-global-desktop">${formatKnown(row.damage)}</span><span class="ffws-global-mobile">${s2DropReportCompactMetric(row.damage)}</span></span><span class="ffws-global-drop-player-cff"><em class="ffws-global-note-badge ${noteBadgeClass(row.note)}">${row.note===null?'—':number(row.note).toFixed(1)}</em></span>
      </div>`).join('') : '<div class="ffws-global-drop-filter-empty">Nenhum jogador das equipes selecionadas.</div>'}</div></div>`;
  }

  function s2DropReportTabsHtml(tab) {
    return `<div class="ffws-global-drop-report-tabs" role="tablist"><button type="button" class="${tab==='summary'?'active':''}" onclick="setFFWSGlobalDropReportTab('summary')">Resumo</button><button type="button" class="${tab==='teams'?'active':''}" onclick="setFFWSGlobalDropReportTab('teams')">Equipes</button><button type="button" class="${tab==='players'?'active':''}" onclick="setFFWSGlobalDropReportTab('players')">Jogadores</button></div>`;
  }

  function s2DropReportNavigation(report) {
    const events = [...filteredStatsEvents()].sort((a, b) => String(a._stage || '').localeCompare(String(b._stage || '')) || number(a._day) - number(b._day) || number(a.drop || a.number) - number(b.drop || b.number));
    const days = [];
    const seenDays = new Set();
    events.forEach(event => {
      const key = s2DropReportDayKey(event._stage, event._day);
      if (!seenDays.has(key)) { seenDays.add(key); days.push({ key, stage: event._stage, day: number(event._day) }); }
    });
    const currentDayKey = s2DropReportDayKey(report.stage, report.day);
    const dayIndex = days.findIndex(item => item.key === currentDayKey);
    const nextDay = dayIndex >= 0 && dayIndex < days.length - 1 ? days[dayIndex + 1] : null;
    let nextDrop = null;
    if (report.mode === 'day') {
      nextDrop = events.find(event => s2DropReportDayKey(event._stage, event._day) === currentDayKey) || null;
    } else {
      const dropIndex = events.findIndex(event => s2DropReportEventKey(event) === report.key);
      nextDrop = dropIndex >= 0 && dropIndex < events.length - 1 ? events[dropIndex + 1] : null;
    }
    return { nextDrop, nextDay };
  }

  function ensureFFWSGlobalDropReportModal() {
    let modal = document.getElementById('ffws-global-drop-report-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'ffws-global-drop-report-modal';
      modal.className = 'ffws-global-drop-report-modal';
      modal.hidden = true;
      modal.setAttribute('onclick', 'if(event.target===this)closeFFWSGlobalDropReport()');
      modal.innerHTML = '<div class="ffws-global-drop-report-dialog" role="dialog" aria-modal="true" aria-label="Relatório do dia ou da queda"><div id="ffws-global-drop-report-body"></div></div>';
      document.body.appendChild(modal);
    } else if (modal.parentElement !== document.body) {
      document.body.appendChild(modal);
    }
    return modal;
  }

  function renderFFWSGlobalDropReportModal() {
    const modal = document.getElementById('ffws-global-drop-report-modal');
    const body = document.getElementById('ffws-global-drop-report-body');
    if (!modal || !body || !state.dropReport?.key) return;
    const report = s2DropReportResolveCurrent();
    if (!report) return;
    const tab = state.dropReport.tab || 'summary';
    const nav = s2DropReportNavigation(report);
    const nextDropLabel = nav.nextDrop ? `D${number(nav.nextDrop._day)} • ${s2StatsDropLabel(nav.nextDrop, true)}` : 'Última queda';
    const nextDayLabel = nav.nextDay ? `D${number(nav.nextDay.day)}` : 'Último dia';
    const nextDropAction = nav.nextDrop ? `openFFWSGlobalDropReport('${s2DropReportEventKey(nav.nextDrop)}')` : '';
    const nextDayAction = nav.nextDay ? `openFFWSGlobalDayReport('${jsAttr(nav.nextDay.stage)}',${number(nav.nextDay.day)})` : '';
    const topTitle = report.mode === 'day' ? `DIA ${report.day} • ${report.dropsCount} QUEDAS` : `DIA ${report.day} • ${s2StatsDropLabel(report).toUpperCase()}`;
    const topSub = report.mode === 'day' ? `${report.maps.length} mapa${report.maps.length === 1 ? '' : 's'} no recorte` : (report.map || '');
    body.innerHTML = `<div class="ffws-global-drop-report-top"><div class="ffws-global-drop-report-title"><small>${escapeHtml(s2StatsStageLabel(report.stage))}</small><strong>${escapeHtml(topTitle)}</strong><span>${escapeHtml(topSub)}</span></div><button type="button" class="ffws-global-drop-report-close" onclick="closeFFWSGlobalDropReport()" aria-label="Fechar relatório">×</button></div><div class="ffws-global-drop-report-nav-v11"><button type="button" class="ffws-global-drop-report-navbtn" ${nav.nextDrop?'':'disabled'} onclick="${nextDropAction}" aria-label="Ir para ${escapeHtml(nextDropLabel)}"><span class="ffws-global-drop-report-navcopy"><small>PRÓX. QUEDA</small><strong>${escapeHtml(nextDropLabel)}</strong></span><span class="ffws-global-drop-report-navarrow" aria-hidden="true">→</span></button><button type="button" class="ffws-global-drop-report-navbtn" ${nav.nextDay?'':'disabled'} onclick="${nextDayAction}" aria-label="Ir para ${escapeHtml(nextDayLabel)}"><span class="ffws-global-drop-report-navcopy"><small>PRÓX. DIA</small><strong>${escapeHtml(nextDayLabel)}</strong></span><span class="ffws-global-drop-report-navarrow" aria-hidden="true">→</span></button></div>${s2DropReportTabsHtml(tab)}<div class="ffws-global-drop-report-tabbody">${tab === 'teams' ? s2DropReportTeamsHtml(report) : tab === 'players' ? s2DropReportPlayersHtml(report) : s2DropReportSummaryHtml(report)}</div>`;
  }

  function s2DropReportSelectorHtml(events) {
    const groups = new Map();
    events.forEach(event => {
      const key = `${event._stage}:${event._day}`;
      if (!groups.has(key)) groups.set(key, { stage: event._stage, day: event._day, events: [] });
      groups.get(key).events.push(event);
    });
    const recordContext = s2DropReportSplitContext();
    const dropButton = event => {
      const bestPlayer = s2DropReportBuild(event)?.leaders?.playerKills;
      const fire = bestPlayer && s2DropReportRank(bestPlayer.kills, recordContext.playerKills) <= 3;
      return `<button type="button" aria-label="${escapeHtml(s2StatsDropLabel(event))}" onclick="openFFWSGlobalDropReport('${s2DropReportEventKey(event)}')"><span>Q${s2StatsDropNumber(event)}</span>${fire ? '<i aria-label="Top 3 do split">🔥</i>' : ''}<small>${escapeHtml(s2StatsMapShortLabel(event.map || event.mapa))}</small></button>`;
    };
    const roundList = group => {
      const rounds = new Map();
      group.events.forEach(event => {
        const session = number(event.session);
        if (!rounds.has(session)) rounds.set(session, []);
        rounds.get(session).push(event);
      });
      return [...rounds].sort(([a], [b]) => a - b).map(([session, events]) => {
        const first = events[0];
        const context = [Array.isArray(first.groups) ? `Grupos ${first.groups.join(' × ')}` : '', first.time].filter(Boolean).join(' • ');
        const buttons = `<div class="ffws-global-drop-buttons">${events.sort((a, b) => s2StatsDropNumber(a) - s2StatsDropNumber(b)).map(dropButton).join('')}</div>`;
        return session ? `<section class="ffws-global-drop-round"><h3>Rodada ${session}${context ? `<small>${escapeHtml(context)}</small>` : ''}</h3>${buttons}</section>` : buttons;
      }).join('');
    };
    return `<section id="anchor-s2-relatorio" class="ffws-global-panel ffws-global-drop-report-section"><div class="ffws-global-panel-inner"><div class="ffws-global-panel-head"><div><h2>Relatório de Quedas</h2><p>Veja o resumo do dia ou abra uma queda na rodada correspondente.</p></div><span class="ffws-global-badge">${events.length} quedas no recorte</span></div>
      <div class="ffws-global-drop-day-list">${[...groups.values()].map(group => `<div class="ffws-global-drop-day-row"><button type="button" class="ffws-global-drop-day-label" onclick="openFFWSGlobalDayReport('${jsAttr(group.stage)}',${number(group.day)})"><span><small>${escapeHtml(s2StatsStageShortLabel(group.stage))}</small><strong>DIA ${group.day}</strong></span><em>VER DIA ›</em></button><div class="ffws-global-drop-rounds">${roundList(group)}</div></div>`).join('')}</div>
    </div></section>`;
  }

  let s2StatsEvolutionChart = null;
  let s2StatsEvolutionObserver = null;
  let s2StatsEvolutionDrawVersion = 0;
  let s2StatsPlayerEvolutionChart = null;
  let s2StatsPlayerEvolutionObserver = null;
  let s2StatsEvolutionPlayerOptions = [];
  let s2StatsPlayerEvolutionDrawVersion = 0;

  function s2StatsStickyNavHtml(hasTeams, hasPlayers) {
    const items = [
      ['anchor-s2-resumo','Resumo'], ['anchor-s2-filtros','Filtros'], ['anchor-s2-totais-equipe','Totais Equipe'],
      ['anchor-s2-medias-equipe','Médias Equipe'], ['anchor-s2-top3-equipe','Equipes/Queda'], ['anchor-s2-totais-jogador','Totais Jog.'],
      ['anchor-s2-medias-jogador','Médias Jog.'], ['anchor-s2-participacao','Participação'],
      ['anchor-s2-rec-drop-player','Rec. Q Jog.'], ['anchor-s2-rec-day-player','Rec. Dia Jog.'], ['anchor-s2-rec-drop-team','Rec. Q Times'],
      ['anchor-s2-rec-day-team','Rec. Dia Times'], ['anchor-s2-relatorio','Relatório'], ['anchor-s2-evolucao','Evolução'],
      ['anchor-s2-evolucao-jogadores','Evol. Jog.'], ['anchor-s2-ranking-medias','Médias'], ['anchor-s2-ranking-totais','Totais']
    ];
    const playerOnly = new Set(['anchor-s2-totais-jogador','anchor-s2-medias-jogador','anchor-s2-participacao','anchor-s2-rec-drop-player','anchor-s2-rec-day-player']);
    const visible = items.filter(([id]) => id === 'anchor-s2-filtros' || (hasTeams && (hasPlayers || !playerOnly.has(id))));
    return `<nav class="cff-stats-sticky-nav ffws-global-shortcuts" data-stats-sticky-nav="s2" aria-label="Atalhos das estatísticas">
      <span aria-hidden="true">Ir para:</span>
      <button class="ffws-global-shortcuts-toggle" type="button" aria-expanded="false" aria-controls="ffws-global-shortcut-links">Atalhos das estatísticas <span aria-hidden="true">⌄</span></button>
      <div id="ffws-global-shortcut-links" class="cff-stats-sticky-row">${visible.map(([id,label]) => `<button type="button" data-stats-anchor="${id}">${escapeHtml(label)}</button>`).join('')}</div>
    </nav>`;
  }

  function s2StatsEvolutionPeriods(events) {
    const order = { classificatoria: 0, segundaFase: 1, lastChance: 2, final: 3 };
    const map = new Map();
    events.forEach(event => {
      const key = `${event._stage}:${event._day}`;
      if (!map.has(key)) map.set(key, { stage: event._stage, day: event._day, events: [] });
      map.get(key).events.push(event);
    });
    return [...map.values()].sort((a,b) => (order[a.stage] ?? 9) - (order[b.stage] ?? 9) || number(a.day) - number(b.day));
  }

  function s2StatsEvolutionTeamList(events) {
    const ranking = aggregateStatsTeams(events).sort((a,b) => b.points - a.points || b.kills - a.kills);
    const scores = new Map(ranking.map((row,index) => [normalize(row.team), { score:row.points, rank:index }]));
    // The old selector only showed squads that already had results in this
    // filter. Show the entire official 24-team roster, plus any valid aliases
    // seen in the results, even before their first match.
    const byTeam = new Map();
    for (const team of state.teams || []) if (team?.name) byTeam.set(normalize(team.name),team.name);
    for (const row of ranking) {
      const local = teamByName(row.team);
      const officialName = local?.name || row.team;
      byTeam.set(normalize(officialName),officialName);
    }
    const available = [...byTeam.values()].sort((a,b) => {
      const aa=scores.get(normalize(a)),bb=scores.get(normalize(b));
      if (aa && bb) return aa.rank-bb.rank;
      if (aa || bb) return aa?-1:1;
      return a.localeCompare(b,'pt-BR');
    });
    const allowed = new Set(available.map(normalize));
    state.statsEvolution.teams = (state.statsEvolution.teams || []).filter(team => allowed.has(normalize(team)));
    if (!state.statsEvolution.teams.length) state.statsEvolution.teams = ranking.slice(0,5).map(row => teamByName(row.team)?.name || row.team);
    return available;
  }

  function s2StatsEvolutionHtml(events) {
    const teams = s2StatsEvolutionTeamList(events);
    const selected = new Set((state.statsEvolution.teams || []).map(normalize));
    syncEvolutionDropFilters(events);
    return `<section id="anchor-s2-evolucao" class="ffws-global-panel ffws-global-stats-evolution"><div class="ffws-global-panel-inner">
      <div class="ffws-global-panel-head"><div><h2>Comparação de Evolução das Equipes</h2><p>Compare as equipes no recorte selecionado.</p></div>
        <details class="ffws-global-evolution-settings"><summary aria-label="Configurações da evolução" title="Configurações da evolução"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M10 3h4l.6 2.5 1.7 1 2.5-.7 2 3.4-1.9 1.8v2l1.9 1.8-2 3.4-2.5-.7-1.7 1L14 21h-4l-.6-2.5-1.7-1-2.5.7-2-3.4 1.9-1.8v-2L3.2 9.2l2-3.4 2.5.7 1.7-1z"/><circle cx="12" cy="12" r="3"/></svg></summary>
          <div class="ffws-global-evolution-settings-panel"><strong>Cor das equipes</strong><div id="ffws-global-evolution-colors">${s2StatsEvolutionColorsHtml()}</div>
          <label class="ffws-global-evolution-values"><input id="ffws-global-evolution-values" type="checkbox" onchange="setFFWSGlobalEvolutionValues(this.checked)"${state.statsEvolution.showValues||state.statsEvolution.markers==='above'?' checked':''}${state.statsEvolution.markers==='above'?' disabled':''}> Mostrar valores no gráfico</label>
          <label class="ffws-global-evolution-markers"><span>Marcadores do gráfico</span><select onchange="setFFWSGlobalEvolutionMarkers(this.value)">${Object.entries(evolutionMarkerOptions).map(([value,label])=>`<option value="${value}"${state.statsEvolution.markers===value?' selected':''}>${label}</option>`).join('')}</select></label></div>
        </details>
      </div>
      <div id="ffws-global-evolution-filters" class="ffws-global-evolution-filters">${s2StatsEvolutionFiltersHtml(events)}</div>
      <div class="ffws-global-evolution-team-wrap"><span>Equipes (máx. 5):</span><div class="ffws-global-evolution-team-carousel"><button type="button" class="ffws-global-evolution-arrow" data-direction="-1" onclick="scrollFFWSGlobalEvolutionTeams(-1)" aria-label="Ver equipes anteriores" title="Equipes anteriores" disabled>&#8249;</button><div class="ffws-global-evolution-team-buttons" id="ffws-global-evolution-team-buttons" role="group" aria-label="Selecione até cinco equipes" onscroll="updateFFWSGlobalEvolutionTeamArrows()">${teams.map(team => `<button type="button" class="${selected.has(normalize(team)) ? 'active' : ''}" aria-pressed="${selected.has(normalize(team))}" onclick="toggleFFWSGlobalStatsEvolutionTeam('${jsAttr(team)}')" title="${escapeHtml(team)}"><img src="${escapeHtml(logo(team))}" data-cff-global-team-logo="${escapeHtml(team)}" alt="" onerror="this.onerror=null;this.src='escudo.webp'"><b>${escapeHtml(abbreviation(team))}</b></button>`).join('')}</div><button type="button" class="ffws-global-evolution-arrow" data-direction="1" onclick="scrollFFWSGlobalEvolutionTeams(1)" aria-label="Ver próximas equipes" title="Próximas equipes">&#8250;</button></div></div>
      <div class="ffws-global-evolution-scroll" role="region" aria-label="Gráfico de evolução das equipes"><div class="ffws-global-evolution-canvas-wrap"><canvas id="ffws-global-stats-evolution-chart"></canvas></div><div id="ffws-global-stats-evolution-empty" class="ffws-global-empty" hidden>Selecione ao menos uma equipe com resultados no recorte.</div></div>
    </div></section>`;
  }


  function s2StatsEvolutionPlayerCatalog(entries) {
  const standing=aggregateStatsPlayers(entries).sort((a,b)=>b.kills-a.kills||b.damage-a.damage);
  const points=new Map(standing.map(x=>[normalize(x.name)+'__'+normalize(x.team),x.kills]));
  const roster=new Map();
  for(const player of rosterPlayers()){
    if(!player.name||!player.team)continue;
    const id=normalize(player.name)+'__'+normalize(player.team);
    if(!roster.has(id))roster.set(id,{id,name:player.name,team:player.team});
  }
  for(const player of standing){
    const id=normalize(player.name)+'__'+normalize(player.team);
    if(!roster.has(id))roster.set(id,{id,name:player.name,team:player.team});
  }
  return [...roster.values()].sort((a,b)=>(points.get(b.id)||0)-(points.get(a.id)||0)
   ||a.name.localeCompare(b.name,'pt-BR')||a.team.localeCompare(b.team,'pt-BR'));
}

  function s2StatsEvolutionPlayerSearchHtml(query) {
  const q=normalize(query||'');
  if(!q)return '';
  const items=s2StatsEvolutionPlayerOptions.filter(p=>normalize(p.name+' '+p.team).includes(q)).slice(0,12);
  if(!items.length)return '<p class="ffws-global-evolution-hint">Nenhum jogador encontrado. Tente outro nome.</p>';
  const selected=new Set(state.statsEvolutionPlayers.players||[]);
  const full=selected.size>=5;
  return items.map(p=>{
    const active=selected.has(p.id);
    return `<button type="button" class="ffws-global-evolution-player-result${active?' is-active':''}" onclick="toggleFFWSGlobalStatsEvolutionPlayer('${jsAttr(p.id)}')" ${!active&&full?'disabled':''} aria-pressed="${active}"><span><strong>${escapeHtml(p.name)}</strong><small>${escapeHtml(p.team)}</small></span><b>${active?'✓ Selecionado':full?'Máximo 5':'+ Adicionar'}</b></button>`;
  }).join('');
}

  function s2StatsEvolutionPlayerSelectionsHtml() {
  const selected=(state.statsEvolutionPlayers.players||[]).slice(0,5);
  const names=new Map(s2StatsEvolutionPlayerOptions.map(p=>[p.id,p]));
  const colors=['#00c8ff','#ffd34d','#7fe29a','#ff7a90','#b68cff'];
  return selected.length?selected.map((id,i)=>{
    const p=names.get(id);
    return `<button type="button" class="ffws-global-evolution-player-chip" style="--chip-color:${colors[i]}" onclick="toggleFFWSGlobalStatsEvolutionPlayer('${jsAttr(id)}')" aria-label="Remover ${escapeHtml(p?.name||id)} da comparação"><span>${escapeHtml(p?.name||id)}</span><small>${escapeHtml(p?.team||'')}</small><b aria-hidden="true">×</b></button>`;
  }).join(''):'<span class="ffws-global-evolution-hint">Escolha até cinco jogadores para comparar.</span>';
}

  function s2StatsEvolutionPlayerPickerUpdate() {
  const list=document.getElementById('ffws-global-evolution-player-results');
  const chosen=document.getElementById('ffws-global-evolution-player-selected');
  const count=document.getElementById('ffws-global-evolution-player-count');
  if(list)list.innerHTML=s2StatsEvolutionPlayerSearchHtml(state.statsEvolutionPlayers.search);
  if(chosen)chosen.innerHTML=s2StatsEvolutionPlayerSelectionsHtml();
  if(count)count.textContent=(state.statsEvolutionPlayers.players||[]).length+' de 5 selecionados';
}

  function s2StatsEvolutionPlayerHtml() {
  const metric=state.statsEvolutionPlayers.metric||'kills';
  const labels=[
    ['kills','Abates por dia'],['damage','Dano por dia'],['assists','Assistências por dia'],
    ['mvps','MVPs por dia'],['avgKills','Abates por queda'],['avgDamage','Dano por queda'],
    ['avgAssists','Assistências por queda'],['avgPartKills','Participação nos abates (%)'],
    ['avgPartDamage','Participação no dano (%)'],['avgPartAssists','Participação nas assistências (%)']
  ];
  return `<section id="anchor-s2-evolucao-jogadores" class="ffws-global-panel ffws-global-stats-evolution ffws-global-player-evolution"><div class="ffws-global-panel-inner">
    <div class="ffws-global-panel-head"><div><h2>Comparação de Evolução dos Jogadores</h2><p>Compare as atuações por dia, usando a etapa, os dias e os mapas escolhidos acima.</p></div><span class="ffws-global-badge">até 5 jogadores</span></div>
    <div class="ffws-global-evolution-player-controls"><label class="ffws-global-filter"><span>Métrica do gráfico:</span><select onchange="setFFWSGlobalStatsEvolutionPlayerMetric(this.value)">${labels.map(([id,text])=>`<option value="${id}"${metric===id?' selected':''}>${text}</option>`).join('')}</select></label>
    <div class="ffws-global-evolution-player-picker"><label for="ffws-global-evolution-player-search">Pesquisar jogador</label><input id="ffws-global-evolution-player-search" type="search" placeholder="Nome do jogador ou equipe..." value="${escapeHtml(state.statsEvolutionPlayers.search||'')}" autocomplete="off" oninput="searchFFWSGlobalStatsEvolutionPlayer(this.value)" aria-controls="ffws-global-evolution-player-results">
    <small id="ffws-global-evolution-player-count">${(state.statsEvolutionPlayers.players||[]).length} de 5 selecionados</small><div class="ffws-global-evolution-player-results" id="ffws-global-evolution-player-results">${s2StatsEvolutionPlayerSearchHtml(state.statsEvolutionPlayers.search)}</div></div></div>
    <div class="ffws-global-evolution-player-selected" id="ffws-global-evolution-player-selected" aria-label="Jogadores selecionados">${s2StatsEvolutionPlayerSelectionsHtml()}</div>
    <div class="ffws-global-evolution-canvas-wrap"><canvas id="ffws-global-stats-player-evolution-chart"></canvas><div id="ffws-global-stats-player-evolution-empty" class="ffws-global-empty" hidden><div><strong>Sem dados suficientes</strong>Selecione jogadores que disputaram partidas neste recorte.</div></div></div>
    <p class="ffws-global-evolution-footnote">As médias são calculadas por queda do dia. Participação = percentual do atleta sobre os totais de jogadores da própria equipe no período. Dias sem resultados ficam sem ponto no gráfico.</p>
  </div></section>`;
}

  const evolutionPalette = ['#00c8ff','#ffd34d','#7fe29a','#ff7a90','#b68cff'];
  const evolutionMarkerOptions = {dot:'Bolinha normal',crest:'Bolinha com escudo',above:'Bolinha + escudo acima do valor'};
  const evolutionColor = (team,index) => state.statsEvolution.colors[normalize(team)] || evolutionPalette[index];

  function s2StatsEvolutionColorsHtml() {
    return state.statsEvolution.teams.map((team,index) => `<label><span>${escapeHtml(team)}</span><input type="color" aria-label="Cor de ${escapeHtml(team)}" value="${evolutionColor(team,index)}" data-team="${escapeHtml(team)}" oninput="setFFWSGlobalEvolutionColor(this.dataset.team,this.value)"></label>`).join('')
      || '<small>Selecione uma equipe para trocar a cor.</small>';
  }

  function s2StatsEvolutionDrops(events) {
    return s2StatsEvolutionPeriods(events).flatMap(period => [...period.events].sort((a,b) =>
      number(a.round)-number(b.round)||number(a.drop??a.number)-number(b.drop??b.number))
      .map(event => ({...period,
        drop:number(event.drop??event.number??event.roundDrop), roundDrop:number(event.roundDrop??event.drop??event.number), session:number(event.session),
        events:[event]})));
  }

  function syncEvolutionDropFilters(events) {
    const filter = state.statsEvolution;
    const drops = s2StatsEvolutionDrops(events);
    const inDay = period => period.stage+':'+period.day===filter.day;
    if (filter.day && !drops.some(inDay)) filter.day = '';
    if (filter.drop && !drops.some(period => (!filter.day || inDay(period)) && String(period.drop)===filter.drop)) filter.drop = '';
  }

  function s2StatsEvolutionFiltersHtml(events) {
    const {view,metric,day,drop} = state.statsEvolution;
    const select = (field,label,choices,active) => `<label class="ffws-global-filter"><span>${label}</span><select data-evolution-field="${field}" onchange="setFFWSGlobalEvolutionFilter('${field}',this.value)">${choices.map(([value,name]) =>
      `<option value="${escapeHtml(value)}"${String(value)===active?' selected':''}>${escapeHtml(name)}</option>`).join('')}</select></label>`;
    const drops = s2StatsEvolutionDrops(events);
    const stagePrefix = state.statsFilters.stage === 'geral';
    const dayLabel = p => (stagePrefix ? s2StatsStageShortLabel(p.stage)+' · ' : '')+'Dia '+p.day;
    const days = new Map(drops.map(p => [p.stage+':'+p.day,dayLabel(p)]));
    const numbers = new Map();
    drops.filter(p => !day || day===p.stage+':'+p.day).forEach(p => {
      if (p.drop) numbers.set(p.drop,day && p.session ? 'Rodada '+p.session+' · Queda '+p.roundDrop : 'Queda '+p.drop);
    });
    return select('view','Visualização',[['day','Por dia'],['drop','Por queda']],view)
      + select('metric','Métrica',[['position',view==='drop'?'Colocação na queda':'Posição geral (acumulada)'],['points','Pontos'],['kills','Abates']],metric)
      + (view==='drop' ? select('day','Dia',[['','Todos os dias'],...days],day)
        + select('drop','Queda',[['','Todas as quedas'],...[...numbers].sort(([a],[b])=>a-b)],drop) : '');
  }

  function s2StatsEvolutionSeries(periods, teamName, metric, byDrop) {
    const target = normalize(teamName);
    const values = [];
    const cumulative = new Map();
    periods.forEach(period => {
      if (byDrop && metric === 'position') {
        const result = eventResults(period.events[0]).find(row => normalize(row.team||row.equipe)===target);
        values.push(number(result?.position||result?.posicao)||null);
        return;
      }
      const daily = new Map();
      period.events.forEach(event => eventResults(event).forEach(result => {
        const team = result.team || result.equipe;
        if (!team) return;
        const key = normalize(team);
        if (!daily.has(key)) daily.set(key, { team, points:0, kills:0, booyahs:0 });
        const row = daily.get(key);
        const pos = number(result.position || result.posicao);
        row.points += number(result.points ?? result.pontos ?? (number(result.placementPoints) + number(result.kills)));
        row.kills += number(result.kills ?? result.abates);
        row.booyahs += number(result.booyahs ?? result.booyah ?? (pos === 1 ? 1 : 0));
      }));
      daily.forEach((row,key) => {
        if (!cumulative.has(key)) cumulative.set(key,{ team:row.team, points:0, kills:0, booyahs:0 });
        const total = cumulative.get(key); total.points += row.points; total.kills += row.kills; total.booyahs += row.booyahs;
      });
      if (metric === 'position') {
        const ordered = [...cumulative.values()].sort((a,b)=>b.points-a.points || b.booyahs-a.booyahs || b.kills-a.kills || a.team.localeCompare(b.team,'pt-BR'));
        const pos = ordered.findIndex(row => normalize(row.team) === target);
        values.push(pos >= 0 ? pos + 1 : null);
      } else {
        const row = daily.get(target);
        values.push(row ? (metric === 'kills' ? row.kills : row.points) : null);
      }
    });
    return values;
  }

  function s2StatsEvolutionValue(value, metric) {
    return value + ({position:'º',points:' PTS',kills:' ABATES'}[metric]||'');
  }

  function drawEvolutionCrest(ctx,img,x,y,size,color) {
    ctx.save();
    if (color) {
      ctx.beginPath();
      ctx.arc(x,y,size/2,0,2*Math.PI);
      ctx.fillStyle='#0a1220';
      ctx.fill();
      ctx.strokeStyle=color;
      ctx.lineWidth=1.5;
      ctx.stroke();
    } else {
      ctx.shadowColor='rgba(0,0,0,.8)';
      ctx.shadowBlur=4;
    }
    const scale=(size-(color?4:0))/Math.max(img.naturalWidth,img.naturalHeight);
    const width=img.naturalWidth*scale, height=img.naturalHeight*scale;
    ctx.drawImage(img,x-width/2,y-height/2,width,height);
    ctx.restore();
  }

  function evolutionLabelTop(point,height,area,occupied,beside) {
    const gap=4, above=point.y-point.radius-6-height, below=point.y+point.radius+6;
    const min=area.top+2, max=area.bottom-2-height;
    const candidates=[...(beside?[point.y-height/2]:[above,below]),min,max,...occupied.flatMap(box=>[box.top-gap-height,box.bottom+gap])];
    const distance=top=>Math.max(top-point.y,point.y-top-height,0)+Math.abs(top+height/2-point.y)*.01;
    return candidates.filter(top=>top>=min&&top<=max&&occupied.every(box=>top+height+gap<=box.top||top>=box.bottom+gap))
      .sort((a,b)=>distance(a)-distance(b))[0];
  }

  function s2StatsEvolutionLabels(metric,showValues,mode,images) {
    return {id:'cffTeamEvolutionValues', afterDatasetsDraw(chart) {
      const {ctx,chartArea:area} = chart;
      const columns=new Map();
      chart.data.datasets.forEach((dataset,i) => {
        if (!chart.isDatasetVisible(i)) return;
        chart.getDatasetMeta(i).data.forEach(({x,y,skip},index) => {
          const value=dataset.data[index];
          if (value==null || skip || !Number.isFinite(x+y)) return;
          const image=images[i];
          if (!columns.has(index)) columns.set(index,[]);
          columns.get(index).push({x,y,value,color:dataset.borderColor,crest:image?.complete&&image.naturalWidth>0?image:null});
        });
      });
      ctx.save();
      ctx.font='700 11px system-ui,sans-serif';
      ctx.textAlign='center';
      ctx.textBaseline='middle';
      const groups=[...columns].sort(([a],[b])=>a-b).map(([,points])=>points);
      groups.forEach((points,index)=>{
        const columnX=points[0].x, previous=groups[index-1]?.[0].x, next=groups[index+1]?.[0].x;
        const left=previous===undefined?area.left:(previous+columnX)/2;
        const right=next===undefined?area.right:(next+columnX)/2;
        const occupied=points.map(point=>{
          point.close=points.some(other=>other!==point&&Math.abs(other.y-point.y)<24);
          point.crestOnPoint=mode==='crest'&&point.crest&&!point.close;
          point.radius=point.crestOnPoint?10:5;
          return {left:point.x-point.radius,right:point.x+point.radius,top:point.y-point.radius,bottom:point.y+point.radius};
        });
        const labels=[];
        for (const point of points.sort((a,b)=>a.y-b.y)) {
          const icon=mode==='above'||mode==='crest'&&point.close?point.crest:null;
          const iconSize=icon?(mode==='above'?24:18):0;
          const text=showValues?s2StatsEvolutionValue(point.value,metric):'';
          if (!text&&!icon) continue;
          const height=iconSize+(text?14:0)+(icon&&text?4:0)+2;
          const halfWidth=Math.max(iconSize,text?ctx.measureText(text).width:0)/2+4;
          const center=Math.max(left+halfWidth,Math.min(right-halfWidth,point.x));
          const shift=point.radius+8+halfWidth;
          const centers=point.close?[center,point.x-shift,point.x+shift]:[center];
          const options=centers.flatMap(x=>{
            const x0=x-halfWidth,x1=x+halfWidth;
            if(x0<left-0.01||x1>right+0.01)return [];
            const beside=x!==center;
            const blockers=occupied.filter(box=>x0<box.right+2&&x1>box.left-2);
            const top=evolutionLabelTop(point,height,area,blockers,beside);
            if(top===undefined)return [];
            const bottom=top+height;
            const toX=Math.max(x0,Math.min(x1,point.x));
            const toY=Math.max(top,Math.min(bottom,point.y));
            return [{x,top,bottom,left:x0,right:x1,toX,toY,distance:Math.hypot(toX-point.x,toY-point.y)}];
          }).sort((a,b)=>a.distance-b.distance);
          const box=options[0];
          if(!box)continue;
          occupied.push(box);
          labels.push({point,icon,iconSize,text,...box});
        }
        for (const {point,toX,toY,distance} of labels) {
          if (!point.close&&distance<=point.radius+10) continue;
          ctx.globalAlpha=.55;
          ctx.strokeStyle=point.color;
          ctx.lineWidth=1;
          ctx.beginPath();
          ctx.moveTo(point.x,point.y);
          ctx.lineTo(toX,toY);
          ctx.stroke();
        }
        ctx.globalAlpha=1;
        for (const point of points) if (point.crestOnPoint) drawEvolutionCrest(ctx,point.crest,point.x,point.y,18,point.color);
        for (const {point,icon,iconSize,text,x,top,bottom} of labels) {
          if (icon) drawEvolutionCrest(ctx,icon,x,top+1+iconSize/2,iconSize,mode==='crest'?point.color:null);
          if (!text) continue;
          ctx.fillStyle=point.color;
          ctx.strokeStyle='#0a1220';
          ctx.lineWidth=4;
          ctx.strokeText(text,x,bottom-8);
          ctx.fillText(text,x,bottom-8);
        }
      });
      ctx.restore();
    }};
  }

  function renderS2StatsEvolutionChart() {
    const canvas = document.getElementById('ffws-global-stats-evolution-chart');
    if (!canvas) return;
    const version = ++s2StatsEvolutionDrawVersion;
    if (s2StatsEvolutionObserver) { s2StatsEvolutionObserver.disconnect(); s2StatsEvolutionObserver = null; }
    const events = filteredStatsEvents();
    const {teams:selected,metric,view,day,drop,markers} = state.statsEvolution;
    const showValues = state.statsEvolution.showValues || markers==='above';
    const byDrop = view==='drop';
    const periods = byDrop ? s2StatsEvolutionDrops(events).filter(period =>
      (!day || day===period.stage+':'+period.day) && (!drop || drop===String(period.drop))) : s2StatsEvolutionPeriods(events);
    const empty = document.getElementById('ffws-global-stats-evolution-empty');
    const wrap = canvas.parentElement, scroll = wrap.parentElement;
    const data = selected.map(team => ({team,values:s2StatsEvolutionSeries(periods,team,metric,byDrop)}));
    const hasData = periods.length && data.some(item => item.values.some(value => value !== null));
    wrap.hidden = !hasData; canvas.hidden = !hasData; empty.hidden = !!hasData;
    if (!hasData) {
      if(s2StatsEvolutionChart) { try { s2StatsEvolutionChart.destroy(); } catch (_) {} s2StatsEvolutionChart=null; }
      return;
    }
    const annotated = showValues || markers==='crest';
    const spacing = showValues ? (metric==='kills'?98:78) : byDrop||markers==='crest' ? 48 : 0;
    wrap.style.minWidth = (periods.length*spacing+(spacing?76:0))+'px';
    scroll.tabIndex = wrap.offsetWidth > scroll.clientWidth ? 0 : -1;
    const draw = () => {
      if (!window.Chart || !canvas.isConnected || version!==s2StatsEvolutionDrawVersion) return;
      if (s2StatsEvolutionChart) { try { s2StatsEvolutionChart.destroy(); } catch (_) {} s2StatsEvolutionChart = null; }
      const labels = periods.map(period => {
        const dayLabel = (state.statsFilters.stage==='geral'?s2StatsStageShortLabel(period.stage)+' · ':'')+'Dia '+period.day;
        if (!byDrop) return dayLabel;
        const dropLabel = period.session ? 'R'+period.session+' · Q'+period.roundDrop : 'Queda '+period.drop;
        return day ? dropLabel : [dayLabel,dropLabel];
      });
      const teamButtons = document.querySelectorAll('#ffws-global-evolution-team-buttons button[aria-pressed="true"]');
      const images = markers==='dot'?[]:selected.map(team => [...teamButtons].find(button=>button.title===team)?.querySelector('img'));
      s2StatsEvolutionChart = new window.Chart(canvas.getContext('2d'), {
        type:'line',
        data:{ labels, datasets:data.map(({team,values},index)=>{
          const color=evolutionColor(team,index);
          return {label:abbreviation(team),data:values,borderColor:color,backgroundColor:color,pointBackgroundColor:color,pointBorderColor:color,tension:.2,borderWidth:2.25,pointRadius:3,pointHoverRadius:5,spanGaps:false};
        }) },
        plugins:annotated?[s2StatsEvolutionLabels(metric,showValues,markers,images)]:[],
        options:{ responsive:true, maintainAspectRatio:false, devicePixelRatio:wrap.offsetWidth>1800?1:undefined, interaction:{mode:'index',intersect:false,axis:'x'},
          plugins:{legend:{labels:{color:'#dcecff',boxWidth:14,boxHeight:3}},
            tooltip:{callbacks:{label:item=>item.dataset.label+': '+s2StatsEvolutionValue(item.parsed.y,metric)}}},
          layout:{padding:annotated?{top:10,right:12}:0},
          scales:{x:{offset:annotated||periods.length===1,ticks:{color:'#7893b5',maxRotation:0,autoSkip:!showValues},grid:{color:'rgba(120,147,181,.10)'}},y:{reverse:metric==='position',beginAtZero:metric!=='position',grace:showValues?'12%':0,ticks:{color:'#7893b5',precision:0,stepSize:metric==='position'?1:undefined,callback:value=>metric==='position'?`${value}º`:value},grid:{color:'rgba(120,147,181,.10)'}}} }
      });
      for (const image of images) if (image&&!image.complete) image.addEventListener('load',()=>{
        if (version===s2StatsEvolutionDrawVersion&&canvas.isConnected) s2StatsEvolutionChart?.draw();
      },{once:true});
    };
    const loadAndDraw = () => (typeof window.cffLoadChartJS === 'function' ? window.cffLoadChartJS() : Promise.resolve(window.Chart)).then(draw).catch(()=>{});
    if ('IntersectionObserver' in window) {
      if (s2StatsEvolutionObserver) s2StatsEvolutionObserver.disconnect();
      const observer = new IntersectionObserver(entries => { if (entries.some(entry=>entry.isIntersecting)) { observer.disconnect(); if (s2StatsEvolutionObserver===observer) s2StatsEvolutionObserver=null; loadAndDraw(); } }, { rootMargin:'180px' });
      s2StatsEvolutionObserver = observer;
      s2StatsEvolutionObserver.observe(canvas);
    } else loadAndDraw();
  }

  function s2StatsEvolutionPlayerDayData(events) {
 const periods=s2StatsEvolutionPeriods(events);
 const byDay=new Map(periods.map(p=>[p.stage+':'+p.day,{players:new Map(),teams:new Map()}]));
 for(const entry of filteredStatsPlayerEntries(events)){
  const stage=entry.stage||'classificatoria',key=stage+':'+number(entry.day);
  const day=byDay.get(key);if(!day)continue;
  const name=String(entry.name||''),team=String(entry.team||'');
  if(!name||!team)continue;
  const personKey=normalize(name)+'__'+normalize(team),teamKey=normalize(team);
  if(!day.players.has(personKey))day.players.set(personKey,{name,team,matches:0,kills:0,damage:0,assists:0,mvps:0});
  if(!day.teams.has(teamKey))day.teams.set(teamKey,{kills:0,damage:0,assists:0});
  const p=day.players.get(personKey),t=day.teams.get(teamKey);
  p.matches++;
  for(const metric of ['kills','damage','assists']){
   const value=number(entry[metric]);
   p[metric]=metric==='damage'?addKnown(p[metric],entry[metric]):p[metric]+value;t[metric]=metric==='damage'?addKnown(t[metric],entry[metric]):t[metric]+value;
  }
  p.mvps+=number(entry.mvp??entry.mvps);
 }
 return periods.map(period=>({period,...byDay.get(period.stage+':'+period.day)}));
}

  function s2StatsEvolutionPlayerSeries(days,id,metric) {
 return days.map(day=>{
  const row=day.players.get(id);
  if(!row)return null;
  if(['kills','damage','assists','mvps'].includes(metric))return row[metric];
  if(['avgKills','avgDamage','avgAssists'].includes(metric)){
   const source={avgKills:'kills',avgDamage:'damage',avgAssists:'assists'}[metric];
   return row[source]!==null&&row.matches?Number((row[source]/row.matches).toFixed(2)):null;
  }
  const source={avgPartKills:'kills',avgPartDamage:'damage',avgPartAssists:'assists'}[metric];
  if(source){
   const total=day.teams.get(normalize(row.team))?.[source];
   return row[source]!==null&&total>0?Number((row[source]/total*100).toFixed(2)):null;
  }
  return null;
 });
}

  function renderS2StatsEvolutionPlayerChart(){
 const canvas=document.getElementById('ffws-global-stats-player-evolution-chart');
 if(!canvas)return;
 const events=filteredStatsEvents(),days=s2StatsEvolutionPlayerDayData(events);
 const chosen=(state.statsEvolutionPlayers.players||[]).slice(0,5);
 const options=new Map(s2StatsEvolutionPlayerOptions.map(p=>[p.id,p]));
 const metric=state.statsEvolutionPlayers.metric||'kills';
 const datasets=chosen.map((id,index)=>{
  const person=options.get(id);
  const colors=['#00c8ff','#ffd34d','#7fe29a','#ff7a90','#b68cff'];
  const color=colors[index];
  return {label:person?person.name+' · '+abbreviation(person.team):id,
   data:s2StatsEvolutionPlayerSeries(days,id,metric),
   borderColor:color,backgroundColor:color,tension:.2,borderWidth:2.25,
   pointRadius:3,pointHoverRadius:5,spanGaps:false};
 });
 const empty=document.getElementById('ffws-global-stats-player-evolution-empty');
 const hasData=days.length&&datasets.some(d=>d.data.some(v=>v!==null));
 if(!hasData){
  canvas.hidden=true;if(empty)empty.hidden=false;
  if(s2StatsPlayerEvolutionObserver){s2StatsPlayerEvolutionObserver.disconnect();s2StatsPlayerEvolutionObserver=null;}
  if(s2StatsPlayerEvolutionChart){s2StatsPlayerEvolutionChart.destroy();s2StatsPlayerEvolutionChart=null;}
  return;
 }
 canvas.hidden=false;if(empty)empty.hidden=true;
 const current=++s2StatsPlayerEvolutionDrawVersion;
 const draw=()=>{
  if(current!==s2StatsPlayerEvolutionDrawVersion||!window.Chart||!canvas.isConnected)return;
  if(s2StatsPlayerEvolutionChart){try{s2StatsPlayerEvolutionChart.destroy();}catch(_){ }s2StatsPlayerEvolutionChart=null;}
  const percentage=metric.startsWith('avgPart');
  const labels=days.map(day=>`${s2StatsStageShortLabel(day.period.stage)} D${day.period.day}`);
  s2StatsPlayerEvolutionChart=new window.Chart(canvas.getContext('2d'),{
   type:'line',data:{labels,datasets},
   options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'nearest',intersect:false},
    plugins:{legend:{labels:{color:'#dcecff',boxWidth:14,boxHeight:3}}},
    scales:{x:{ticks:{color:'#7893b5',maxRotation:0,autoSkip:true},grid:{color:'rgba(120,147,181,.10)'}},
     y:{beginAtZero:true,ticks:{color:'#7893b5',callback:value=>percentage?`${value}%`:value},
      grid:{color:'rgba(120,147,181,.10)'}}}}
  });
 };
 const load=()=> (typeof window.cffLoadChartJS==='function'?window.cffLoadChartJS():Promise.resolve(window.Chart))
  .then(draw).catch(()=>{});
 if(s2StatsPlayerEvolutionObserver){s2StatsPlayerEvolutionObserver.disconnect();s2StatsPlayerEvolutionObserver=null;}
 if('IntersectionObserver' in window){
  s2StatsPlayerEvolutionObserver=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting)){
    s2StatsPlayerEvolutionObserver?.disconnect();s2StatsPlayerEvolutionObserver=null;load();
   }
  },{rootMargin:'180px'});
  s2StatsPlayerEvolutionObserver.observe(canvas);
 }else load();
}

  function s2StatsBackTopButtonHtml() {
    return '<button type="button" class="cff-stats-back-top" data-stats-back-top="s2" onclick="window.scrollTo({top:0,behavior:\'smooth\'})" aria-label="Voltar ao topo" title="Voltar ao topo">↑</button>';
  }

  function statsRankingTable(rows, averages) {
    return `<div class="ffws-global-table-wrap"><table class="ffws-global-table ffws-global-compact-table"><thead><tr><th>#</th><th>Eqp</th><th>PTS</th><th>K</th><th>${averages ? 'POS' : 'B!'}</th><th class="hide-mobile">Q</th></tr></thead><tbody>${rows.map((row,index)=>`<tr><td class="ffws-global-rank">${index+1}º</td>${teamCell(row.team)}<td>${averages ? row.avgPoints.toFixed(2) : row.points}</td><td>${averages ? row.avgKills.toFixed(2) : row.kills}</td><td>${averages ? `${row.avgPosition.toFixed(2)}º` : row.booyahs}</td><td class="hide-mobile">${row.matches}</td></tr>`).join('')}</tbody></table></div>`;
  }

  // A single lightweight share studio is fetched only when someone visits /stats.
  // No extra read of players/stages/Firebase: all card models come from renderStats().
  let globalStatsShareLoader=null;
  let globalStatsShareLatest=null;
  function attachGlobalStatsShare(root, model) {
    globalStatsShareLatest={root,model};
    if (window.CFFGlobalStatsShare) {
      window.CFFGlobalStatsShare.mount(root,model);
      return;
    }
    if (!globalStatsShareLoader) {
      if (!document.querySelector('link[data-cff-stats-share-css]')) {
        const link=document.createElement('link');
        link.rel='stylesheet';
        link.href='/css/global-stats-share.css?v=20261114-team-cards-v1';
        link.dataset.cffStatsShareCss='1';
        document.head.append(link);
      }
      globalStatsShareLoader=new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.src='/js/global-stats-share.js?v=20261114-team-cards-v1';
        script.async=true;
        script.onload=()=>resolve();
        script.onerror=()=>reject(Error('Não foi possível carregar o editor de cards'));
        document.head.append(script);
      }).catch(error=>{
        globalStatsShareLoader=null;
        console.warn('[CFF Global] Compartilhamento indisponível',error);
      });
    }
    globalStatsShareLoader.then(()=>{
      const snapshot=globalStatsShareLatest;
      if (!snapshot || !window.CFFGlobalStatsShare || !snapshot.root.isConnected) return;
      window.CFFGlobalStatsShare.mount(snapshot.root,snapshot.model);
    });
  }

  function renderStats() {
    const root = document.getElementById('ffws-global-2026-stats-content');
    if (!root) return;
    if (s2StatsEvolutionChart) { try { s2StatsEvolutionChart.destroy(); } catch (_) {} s2StatsEvolutionChart = null; }
    if (s2StatsEvolutionObserver) { try { s2StatsEvolutionObserver.disconnect(); } catch (_) {} s2StatsEvolutionObserver = null; }
    s2StatsPlayerEvolutionDrawVersion++;
    if (s2StatsPlayerEvolutionChart) { try { s2StatsPlayerEvolutionChart.destroy(); } catch (_) {} s2StatsPlayerEvolutionChart = null; }
    if (s2StatsPlayerEvolutionObserver) { try { s2StatsPlayerEvolutionObserver.disconnect(); } catch (_) {} s2StatsPlayerEvolutionObserver = null; }
    const options = statsFilterOptions();
    const events = filteredStatsEvents();
    const teams = aggregateStatsTeams(events);
    const playerEntries = filteredStatsPlayerEntries(events);
    const players = aggregateStatsPlayers(playerEntries);
    s2StatsEvolutionPlayerOptions=s2StatsEvolutionPlayerCatalog(playerEntries);
    if (state.statsEvolutionPlayers.players===null && playerEntries.length) state.statsEvolutionPlayers.players =
      s2StatsEvolutionPlayerOptions.filter(player=>playerEntries.some(entry=>
        normalize(entry.name)+'__'+normalize(entry.team)===player.id)).slice(0,3).map(player=>player.id);
    const totalResults = teams.reduce((sum, row) => sum + row.matches, 0);
    const totalPoints = teams.reduce((sum, row) => sum + row.points, 0);
    const totalKills = teams.reduce((sum, row) => sum + row.kills, 0);
    const totalBooyahs = teams.reduce((sum, row) => sum + row.booyahs, 0);
    const avgPosition = totalResults ? teams.reduce((sum, row) => sum + row.positionSum, 0) / totalResults : 0;
    const totalRanking = [...teams].sort((a, b) => b.points - a.points || b.booyahs - a.booyahs || b.kills - a.kills);
    const avgRanking = [...teams].sort((a, b) => b.avgPoints - a.avgPoints || b.avgKills - a.avgKills || a.avgPosition - b.avgPosition);
    const stageOptions = [['classificatoria','Fase 1'],['segundaFase','Fase 2'],['lastChance','Last Chance'],['final','Grande Final'],['geral','Todas as fases']];

    const teamTotals = new Map();
    playerEntries.forEach(entry => {
      const key = normalize(entry.team);
      if (!teamTotals.has(key)) teamTotals.set(key, { kills: 0, damage: 0, assists: 0 });
      const row = teamTotals.get(key);
      row.kills += number(entry.kills);
      row.damage = addKnown(row.damage, entry.damage);
      row.assists += number(entry.assists);
    });
    const playerShareRows = players.filter(row => row.matches >= 3).map(row => {
      const total = teamTotals.get(normalize(row.team)) || { kills: 0, damage: 0, assists: 0 };
      return { ...row,
        avgPartKills: total.kills ? (row.kills / total.kills) * 100 : 0,
        avgPartDamage: row.damage===null||total.damage===null?null:total.damage ? (row.damage / total.damage) * 100 : 0,
        avgPartAssists: total.assists ? (row.assists / total.assists) * 100 : 0
      };
    });
    const records = statsRecordRows(events, playerEntries);

    const summaryBlock = events.length ? `<section id="anchor-s2-resumo" class="ffws-global-panel"><div class="ffws-global-panel-inner"><div class="ffws-global-panel-head"><div><h2>Resumo do recorte</h2><p>Visão rápida do recorte atualmente selecionado.</p></div><span class="ffws-global-badge">${events.length} quedas</span></div>
      <div class="ffws-global-stats-grid">${[['Quedas disputadas',events.length],['Total de pontos',totalPoints],['Total de abates',totalKills],['Total de booyahs',totalBooyahs],['Média de pontos',totalResults ? (totalPoints / totalResults).toFixed(2) : '0.00'],['Colocação média',avgPosition ? `${avgPosition.toFixed(2)}º` : '—']].map(([label, value]) => `<div class="ffws-global-stat-card"><small>${label}</small><strong>${value}</strong></div>`).join('')}</div></div></section>` : '';

    const filterBlock = `<section id="anchor-s2-filtros" class="ffws-global-panel ffws-global-stats-filter-panel"><div class="ffws-global-panel-inner"><div class="ffws-global-panel-head"><h2>Filtros</h2><span class="ffws-global-badge">${events.length} ${events.length === 1 ? 'queda' : 'quedas'}</span><button type="button" class="ffws-global-badge ffws-global-stats-refresh" onclick="refreshFFWSGlobalResults('stats')">↻ Atualizar</button></div>
      <div class="ffws-global-filters"><label class="ffws-global-filter"><span>Fase</span><select id="ffws-global-stats-stage" onchange="setFFWSGlobalStatsStage(this.value)">${stageOptions.map(([value,label]) => `<option value="${value}"${state.statsFilters.stage === value ? ' selected' : ''}>${label}</option>`).join('')}</select></label>${statsMultiFilter('days','Dias',options.days)}${statsMultiFilter('maps','Mapa',options.maps)}</div>${liveStatus()}</div></section>`;

    const statsBlocks = events.length ? `<div class="ffws-global-stats-body" style="margin-top: 4px;">
        <h4 id="anchor-s2-totais-equipe" style="color:#66b3ff; margin: 0 0 15px 0; text-transform: uppercase; border-bottom: 1px solid #333; padding-bottom: 5px;">Totais por Equipe</h4>
        <div class="grid-cards" style="grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 20px; margin-bottom: 40px;">
            <div class="card"><div class="card-top-border"></div><h3>Top Pontos</h3>${s2StatsTeamValueCard('eq-pts', teams, row => row.points, value => String(value), 'Pts')}</div>
            <div class="card"><div class="card-top-border"></div><h3>Top Abates</h3>${s2StatsTeamValueCard('eq-kills', teams, row => row.kills, value => String(value), 'Kills')}</div>
            <div class="card"><div class="card-top-border"></div><h3>Top Booyahs</h3>${s2StatsTeamValueCard('eq-booyah', teams, row => row.booyahs, value => String(value), 'B!')}</div>
        </div>

        <h4 id="anchor-s2-medias-equipe" style="color:#66b3ff; margin: 0 0 15px 0; text-transform: uppercase; border-bottom: 1px solid #333; padding-bottom: 5px;">Médias por Equipe</h4>
        <div class="grid-cards" style="grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 20px; margin-bottom: 40px;">
            <div class="card"><div class="card-top-border"></div><h3>Média Pontos</h3>${s2StatsTeamValueCard('eq-avgpts', teams, row => row.avgPoints, value => number(value).toFixed(2), 'Média')}</div>
            <div class="card"><div class="card-top-border"></div><h3>Média Abates</h3>${s2StatsTeamValueCard('eq-avgkills', teams, row => row.avgKills, value => number(value).toFixed(2), 'Média')}</div>
            <div class="card"><div class="card-top-border"></div><h3>Colocação Média</h3>${s2StatsTeamPositionCard('eq-avgpos', teams)}</div>
        </div>

        <h4 id="anchor-s2-top3-equipe" style="color:#66b3ff; margin: 0 0 15px 0; text-transform: uppercase; border-bottom: 1px solid #333; padding-bottom: 5px;">Top 3 &amp; Último Lugar por Equipe <span style="font-size:0.55em; color:#888; text-transform:none; font-weight:normal;">(número de quedas ao lado)</span></h4>
        <div class="grid-cards" style="grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 20px; margin-bottom: 40px;">
            <div class="card"><div class="card-top-border"></div><h3>+ Vezes no Top 3</h3>${s2StatsTeamDualValueCard('eq-top3-count', teams, row => row.top3, value => String(value), row => row.matches, 'Top3', 'Q')}</div>
            <div class="card"><div class="card-top-border"></div><h3>Maior Média Top 3</h3>${s2StatsTeamDualValueCard('eq-top3-avg', teams, row => row.top3Rate, value => `${(number(value) * 100).toFixed(1)}%`, row => `${row.top3} x`, '% Top3', 'N')}</div>
            <div class="card"><div class="card-top-border"></div><h3>+ Vezes em Último (12º)</h3>${s2StatsTeamDualValueCard('eq-top12-count', teams, row => row.top12, value => String(value), row => row.matches, '12º', 'Q')}</div>
        </div>

        ${playerEntries.length ? `        <h4 id="anchor-s2-totais-jogador" style="color:var(--accent); margin: 0 0 15px 0; text-transform: uppercase; border-bottom: 1px solid #333; padding-bottom: 5px;">Totais por Jogador</h4>
        <div class="grid-cards" style="grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 20px; margin-bottom: 40px;">
            <div class="card"><div class="card-top-border"></div><h3>Top Abates</h3>${s2StatsPlayerCard('pl-totkills', players, row => row.kills, value => String(value), 'Kills')}</div>
            <div class="card"><div class="card-top-border"></div><h3>Top Dano</h3>${s2StatsPlayerCard('pl-totdano', players, row => row.damage, value => number(value).toLocaleString('pt-BR'), 'Dano')}</div>
            <div class="card"><div class="card-top-border"></div><h3>Top Assistências</h3>${s2StatsPlayerCard('pl-totast', players, row => row.assists, value => String(value), 'Ast')}</div>
        </div>

        <h4 id="anchor-s2-medias-jogador" style="color:var(--accent); margin: 0 0 15px 0; text-transform: uppercase; border-bottom: 1px solid #333; padding-bottom: 5px;">Médias por Jogador</h4>
        <div class="grid-cards" style="grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 20px; margin-bottom: 40px;">
            <div class="card"><div class="card-top-border"></div><h3>Média Abates</h3>${s2StatsPlayerCard('pl-avgkills', players, row => row.avgKills, value => number(value).toFixed(2), 'Média')}</div>
            <div class="card"><div class="card-top-border"></div><h3>Média Dano</h3>${s2StatsPlayerCard('pl-avgdano', players, row => row.avgDamage, value => number(value).toFixed(0), 'Média')}</div>
            <div class="card"><div class="card-top-border"></div><h3>Média Assistências</h3>${s2StatsPlayerCard('pl-avgast', players, row => row.avgAssists, value => number(value).toFixed(2), 'Média')}</div>
        </div>

        <h4 id="anchor-s2-participacao" style="color:var(--accent); margin: 0 0 15px 0; text-transform: uppercase; border-bottom: 1px solid #333; padding-bottom: 5px;">Participação Relativa à Equipe <span style="font-size:0.6em; color:#666; text-transform: none; font-weight: normal;">(média % de contribuição por queda — min. 3 quedas)</span></h4>
        <div class="grid-cards" style="grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 20px; margin-bottom: 40px;">
            <div class="card"><div class="card-top-border"></div><h3>Part. Kills</h3>${s2StatsPlayerCard('pl-partkills', playerShareRows, row => row.avgPartKills, value => `${number(value).toFixed(1)}%`, '%')}</div>
            <div class="card"><div class="card-top-border"></div><h3>Part. Dano</h3>${s2StatsPlayerCard('pl-partdano', playerShareRows, row => row.avgPartDamage, value => `${number(value).toFixed(1)}%`, '%')}</div>
            <div class="card"><div class="card-top-border"></div><h3>Part. Assists</h3>${s2StatsPlayerCard('pl-partast', playerShareRows, row => row.avgPartAssists, value => `${number(value).toFixed(1)}%`, '%')}</div>
        </div>

        <h4 id="anchor-s2-rec-drop-player" style="color:var(--accent); margin: 0 0 15px 0; text-transform: uppercase; border-bottom: 1px solid #333; padding-bottom: 5px;">Recordes por Queda - Jogadores</h4>
        <div class="grid-cards" style="grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 20px; margin-bottom: 40px;">
            <div class="card"><div class="card-top-border"></div><h3>Mais Abates em uma Queda</h3>${s2StatsRecordPlayerCard('rec-pl-drop-kills', records.playerDrop, row => row.kills, value => String(value), 'Kills')}</div>
            <div class="card"><div class="card-top-border"></div><h3>Mais Assist. em uma Queda</h3>${s2StatsRecordPlayerCard('rec-pl-drop-assists', records.playerDrop, row => row.assists, value => String(value), 'Ast')}</div>
            <div class="card"><div class="card-top-border"></div><h3>Mais Dano em uma Queda</h3>${s2StatsRecordPlayerCard('rec-pl-drop-damage', records.playerDrop, row => row.damage, value => number(value).toLocaleString('pt-BR'), 'Dano')}</div>
        </div>

        <h4 id="anchor-s2-rec-day-player" style="color:var(--accent); margin: 0 0 15px 0; text-transform: uppercase; border-bottom: 1px solid #333; padding-bottom: 5px;">Recordes por Dia - Jogadores</h4>
        <div class="grid-cards" style="grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 20px; margin-bottom: 40px;">
            <div class="card"><div class="card-top-border"></div><h3>Mais Abates em um Dia</h3>${s2StatsRecordPlayerCard('rec-pl-day-kills', records.playerDay, row => row.kills, value => String(value), 'Kills', true)}</div>
            <div class="card"><div class="card-top-border"></div><h3>Mais Assist. em um Dia</h3>${s2StatsRecordPlayerCard('rec-pl-day-assists', records.playerDay, row => row.assists, value => String(value), 'Ast', true)}</div>
            <div class="card"><div class="card-top-border"></div><h3>Mais Dano em um Dia</h3>${s2StatsRecordPlayerCard('rec-pl-day-damage', records.playerDay, row => row.damage, value => number(value).toLocaleString('pt-BR'), 'Dano', true)}</div>
        </div>

` : '<p class="ffws-global-format-intro">As estatísticas individuais serão exibidas quando houver dados de jogadores neste recorte.</p>'}
        <h4 id="anchor-s2-rec-drop-team" style="color:#66b3ff; margin: 0 0 15px 0; text-transform: uppercase; border-bottom: 1px solid #333; padding-bottom: 5px;">Recordes por Queda - Times</h4>
        <div class="grid-cards" style="grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 20px; margin-bottom: 40px;">
            <div class="card"><div class="card-top-border"></div><h3>Mais Pontos em uma Queda</h3>${s2StatsRecordTeamCard('rec-eq-drop-points', records.teamDrop, row => row.points, value => String(value), 'Pts')}</div>
            <div class="card"><div class="card-top-border"></div><h3>Mais Abates em uma Queda</h3>${s2StatsRecordTeamCard('rec-eq-drop-kills', records.teamDrop, row => row.kills, value => String(value), 'Kills')}</div>
            ${playerEntries.length ? `<div class="card"><div class="card-top-border"></div><h3>Mais Dano em uma Queda</h3>${s2StatsRecordTeamCard('rec-eq-drop-damage', records.teamDrop.filter(row => row.damage !== null), row => row.damage, value => number(value).toLocaleString('pt-BR'), 'Dano')}</div>` : ''}
        </div>

        <h4 id="anchor-s2-rec-day-team" style="color:#66b3ff; margin: 0 0 15px 0; text-transform: uppercase; border-bottom: 1px solid #333; padding-bottom: 5px;">Recordes por Dia - Times</h4>
        <div class="grid-cards" style="grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 20px; margin-bottom: 40px;">
            <div class="card"><div class="card-top-border"></div><h3>Mais Pontos em um Dia</h3>${s2StatsRecordTeamCard('rec-eq-day-points', records.teamDay, row => row.points, value => String(value), 'Pts', true)}</div>
            <div class="card"><div class="card-top-border"></div><h3>Mais Abates em um Dia</h3>${s2StatsRecordTeamCard('rec-eq-day-kills', records.teamDay, row => row.kills, value => String(value), 'Kills', true)}</div>
            ${playerEntries.length ? `<div class="card"><div class="card-top-border"></div><h3>Mais Dano em um Dia</h3>${s2StatsRecordTeamCard('rec-eq-day-damage', records.teamDay.filter(row => row.damage !== null), row => row.damage, value => number(value).toLocaleString('pt-BR'), 'Dano', true)}</div>` : ''}
        </div>
      </div>
      ${s2DropReportSelectorHtml(events)}
      ${s2StatsEvolutionHtml(events)}
      ${s2StatsEvolutionPlayerHtml()}
      <section class="ffws-global-panel"><div class="ffws-global-panel-inner"><div class="ffws-global-ranking-columns"><div id="anchor-s2-ranking-medias"><div class="ffws-global-panel-head"><div><h2>Ranking de Médias</h2><p>Desempenho por queda.</p></div></div>${statsRankingTable(avgRanking, true)}</div><div id="anchor-s2-ranking-totais"><div class="ffws-global-panel-head"><div><h2>Ranking de Totais</h2><p>Desempenho acumulado.</p></div></div>${statsRankingTable(totalRanking, false)}</div></div></div></section>
    ` : `<section class="ffws-global-panel"><div class="ffws-global-panel-inner"><div class="ffws-global-empty"><div><strong>Etapa ainda sem resultados</strong>As estatísticas aparecerão após o cadastro das quedas.</div></div></div></section>`;

    root.innerHTML = `<div class="ffws-global-shell">${statsIntro()}
      ${s2StatsStickyNavHtml(events.length, playerEntries.length)}
      <div id="cff-stats-share-gallery-slot" class="cff-stats-gallery-slot" aria-hidden="true"></div>
      ${summaryBlock}
      ${filterBlock}
      ${statsBlocks}
      ${s2StatsBackTopButtonHtml()}
    </div>`;
    const shortcuts = root.querySelector('.ffws-global-shortcuts');
    const shortcutToggle = shortcuts.querySelector('.ffws-global-shortcuts-toggle');
    function closeShortcuts() {
      if (shortcutToggle.getAttribute('aria-expanded') !== 'true') return false;
      shortcutToggle.setAttribute('aria-expanded','false');
      return true;
    }
    shortcuts.addEventListener('click', event => {
      if (event.target.closest('.ffws-global-shortcuts-toggle')) {
        shortcutToggle.setAttribute('aria-expanded', String(shortcutToggle.getAttribute('aria-expanded') !== 'true'));
        return;
      }
      const id = event.target.closest('[data-stats-anchor]')?.dataset.statsAnchor;
      const target = id ? document.getElementById(id) : null;
      if (!target) return;
      closeShortcuts();
      target.tabIndex = -1;
      target.focus({preventScroll:true});
      target.scrollIntoView({behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start'});
    });
    shortcuts.addEventListener('keydown', event => {
      if (event.key === 'Escape' && closeShortcuts()) shortcutToggle.focus({preventScroll:true});
    });
    const standings = statsTeamStandings(state.statsFilters);
    attachGlobalStatsShare(root, {
      teams, players, playerShareRows, records, events,
      standingForTeam: name => standings[normalize(name)],
      summary: {drops:events.length,points:totalPoints,kills:totalKills,booyahs:totalBooyahs,
        avgPoints:totalResults?totalPoints/totalResults:0,avgPosition:avgPosition},
      filters: {stage:state.statsFilters.stage,days:[...state.statsFilters.days],maps:[...state.statsFilters.maps]},
      logoForTeam: teamName => teamByName(teamName)?.logo || logo(teamName),
      photoForPlayer: (playerName,teamName) => {
        const item=rosterPlayerByName(playerName,teamName);
        const path=item?.photoLarge || item?.photo || '';
        return path ? (path.startsWith('/') ? path : '/' + path) : '';
      }
    });
    requestAnimationFrame(() => { renderS2StatsEvolutionChart(); renderS2StatsEvolutionPlayerChart(); updateFFWSGlobalEvolutionTeamArrows(); updateGlobalStatsBackTopVisibility(); });
  }
  function calculateS2CffNote(kills, damage, assists, mvp, position) {
    if(nullableNumber(damage)===null)return null;
    kills = number(kills); damage = number(damage); assists = number(assists); position = number(position);
    if (!(kills >= 1 || damage >= 200)) {
      if (damage === 0 && assists === 0) return 3;
      let note = 3;
      if (damage > 0 && damage < 200) note += 0.8 + (damage / 199) * 0.5;
      note += 0.15 * assists;
      return Number(Math.min(note, 5.9).toFixed(1));
    }
    let note = 6 + 0.9 * Math.sqrt(kills);
    if (kills === 0) note += Math.min(Math.sqrt(0.25 * damage) / 55, 0.65);
    else {
      const expected = 620 * kills;
      const base = Math.min(damage, expected);
      const extra = Math.max(0, damage - expected);
      note += Math.min(Math.sqrt(base) / 90, 0.88);
      note += Math.min(Math.sqrt(extra) / 300, 0.1);
    }
    note += Math.min(0.08 * assists, 0.35);
    if (mvp) note += 0.25;
    if (note < 7.5) {
      if (position === 1) note += 0.2;
      else if (position <= 3) note += 0.1;
      else if (position <= 6) note += 0.06;
    }
    return Number(Math.min(note, 10).toFixed(1));
  }


  const s2DailyNoteContextCache = new Map();

  function s2Percentile(values, percentile) {
    const sorted = (values || []).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
    if (!sorted.length) return 0;
    const position = (sorted.length - 1) * percentile;
    const lower = Math.floor(position);
    const upper = Math.ceil(position);
    if (lower === upper) return sorted[lower];
    return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
  }

  function s2DailyNoteContext(stage = 'classificatoria') {
    const stageKey = String(stage || 'classificatoria');
    if (s2DailyNoteContextCache.has(stageKey)) return s2DailyNoteContextCache.get(stageKey);
    const daily = new Map();
    allPlayerEntries().forEach(entry => {
      if (stageKey !== 'geral' && String(entry.stage) !== stageKey) return;
      const key = `${normalize(entry.name || entry.player)}__${normalize(entry.team)}__${entry.stage}__${number(entry.day)}`;
      if (!daily.has(key)) daily.set(key, { kills: 0, damage: 0, mvp: 0, matches: 0 });
      const row = daily.get(key);
      row.kills += number(entry.kills);
      row.damage = addKnown(row.damage, entry.damage);
      row.mvp += number(entry.mvp || entry.mvps);
      row.matches += number(entry.matches || 1);
    });
    const rows = [...daily.values()].filter(row => row.matches > 0);
    const kills = rows.map(row => row.kills);
    const damage = rows.map(row => row.damage);
    const mean = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
    const context = {
      avgKills: Math.max(mean(kills), 5),
      avgDamage: Math.max(mean(damage), 6500),
      p20Kills: s2Percentile(kills, 0.2) || 2,
      p20Damage: s2Percentile(damage, 0.2) || 3500,
      p80Kills: s2Percentile(kills, 0.8) || 12,
      p80Damage: s2Percentile(damage, 0.8) || 14000,
      maxKills: Math.max(30, ...kills),
      maxDamage: Math.max(24000, ...damage)
    };
    s2DailyNoteContextCache.set(stageKey, context);
    return context;
  }

  function calculateS2DailyCffNote(kills, damage, mvps, matches = 6, stage = 'classificatoria') {
    if(nullableNumber(damage)===null)return null;
    kills = number(kills); damage = number(damage); mvps = number(mvps); matches = Math.max(1, number(matches) || 6);
    const context = s2DailyNoteContext(stage);
    const paceFactor = 6 / matches;
    const normalizedKills = kills * paceFactor;
    const normalizedDamage = damage * paceFactor;

    if (kills <= 1 && damage < 3500 && mvps === 0) {
      const lowNote = 3.6 + 0.25 * kills + 0.25 * Math.min(damage / 3500, 1);
      return Number(Math.max(3.5, Math.min(lowNote, 4.2)).toFixed(1));
    }

    let impact = (normalizedKills / Math.max(context.avgKills, 1)) * 0.7
      + (normalizedDamage / Math.max(context.avgDamage, 1)) * 0.25
      + 0.2 * (context.maxKills ? normalizedKills / context.maxKills : 0);
    impact += Math.min(0.05 * mvps, 0.2);
    impact = Math.max(impact, 0.2);

    let note = 6.35 + 1.75 * Math.log2(impact);
    if (normalizedKills <= context.p20Kills && normalizedDamage <= context.p20Damage) note -= 0.35;
    if (normalizedKills >= context.p80Kills || normalizedDamage >= context.p80Damage) note += 0.25;
    if (kills >= 3 && damage >= 5000) note = Math.max(note, 4.9);
    if (kills >= 5 || damage >= 7500) note = Math.max(note, 5.8);
    if (kills >= Math.max(8, Math.round(context.avgKills)) || damage >= Math.max(10000, 1.25 * context.avgDamage)) note = Math.max(note, 6.3);
    if (kills >= 18 || damage >= 18000) note = Math.max(note, 8);
    if (kills >= 24 || damage >= 23000) note = Math.max(note, 9);
    if (kills >= 30) note = 10;
    note += Math.min(0.1 * mvps, 0.3);
    return Number(Math.max(3.5, Math.min(note, 10)).toFixed(1));
  }

  function s2EventLookup() {
    const lookup = new Map();
    ['classificatoria','segundaFase','lastChance','final'].forEach(stage => stageEvents(stage).forEach((event,index) => {
      const day = number(event.day || event.round || event.number) || index + 1;
      const drop = number(event.drop || event.queda || event.number) || index + 1;
      lookup.set(`${stage}:${day}:${drop}`, event);
    }));
    return lookup;
  }

  function notesFilterMatch(list, value, normalizer = String) {
    const selected = Array.isArray(list) ? list : [];
    if (!selected.length) return true;
    const target = normalizer(value);
    return selected.some(item => normalizer(item) === target);
  }

  function notesFilteredEntries() {
    const f = state.notesFilters;
    return allPlayerEntries().filter(entry => {
      const meta = rosterPlayerByName(entry.name, entry.team);
      const role = String(entry.roleShort || meta?.roleShort || '').toUpperCase();
      return notesFilterMatch(f.stage, entry.stage)
        && notesFilterMatch(f.team, entry.team, normalize)
        && notesFilterMatch(f.role, role, value => String(value || '').toUpperCase())
        && notesFilterMatch(f.day, String(entry.day))
        && notesFilterMatch(f.map, entry.map, normalize)
        && notesFilterMatch(f.drop, String(entry.drop));
    });
  }

  function notesParticipationEvents() {
    const f = state.notesFilters;
    return s2DropReportAllEvents().filter(event => {
      const stage = String(event._stage || 'classificatoria');
      const day = String(number(event._day));
      const drop = String(number(event.drop || event.queda || event.number));
      const map = String(event.map || event.mapa || '');
      return notesFilterMatch(f.stage, stage)
        && notesFilterMatch(f.day, day)
        && notesFilterMatch(f.map, map, normalize)
        && notesFilterMatch(f.drop, drop);
    });
  }

  function notesTeamMatchCounts() {
    const counts = new Map();
    const seen = new Set();
    notesParticipationEvents().forEach(event => {
      eventResults(event).forEach(result => {
        const team = result.team || result.equipe;
        const teamKey = normalize(team);
        if (!teamKey) return;
        const matchKey = `${teamKey}__${s2DropReportEventKey(event)}`;
        if (seen.has(matchKey)) return;
        seen.add(matchKey);
        counts.set(teamKey, (counts.get(teamKey) || 0) + 1);
      });
    });
    return counts;
  }

  function notesDailyTeamMatchCounts() {
    const counts = new Map();
    const seen = new Set();
    notesParticipationEvents().forEach(event => {
      eventResults(event).forEach(result => {
        const team = result.team || result.equipe;
        const teamKey = normalize(team);
        if (!teamKey) return;
        const dayKey = `${event._stage}__${number(event._day)}__${teamKey}`;
        const matchKey = `${dayKey}__${number(event.drop || event.queda || event.number)}`;
        if (seen.has(matchKey)) return;
        seen.add(matchKey);
        counts.set(dayKey, (counts.get(dayKey) || 0) + 1);
      });
    });
    return counts;
  }

  function resetNotesPagination() {
    state.notesPage = 0;
    state.notesRecordPages = { drops: 0, days: 0, averages: 0 };
  }

  function noteBadgeClass(note) {
    if (note >= 9) return 'elite';
    if (note >= 8) return 'great';
    if (note >= 7) return 'good';
    if (note >= 6) return 'average';
    return 'low';
  }

  function renderNotes() {
    const root = document.getElementById('ffws-global-2026-notas-content');
    if (!root) return;
    const f = state.notesFilters;
    const mode = f.mode === 'drop' ? 'drop' : 'day';
    const entries = notesFilteredEntries().filter(entry=>nullableNumber(entry.damage)!==null);
    const events = s2EventLookup();
    const detailed = entries.map(entry => {
      const event = events.get(`${entry.stage}:${number(entry.day)}:${number(entry.drop)}`);
      const result = eventResults(event).find(row => normalize(row.team || row.equipe) === normalize(entry.team));
      const position = number(result?.position || result?.posicao);
      const note = calculateS2CffNote(entry.kills, entry.damage, entry.assists, entry.mvp, position);
      return { ...entry, position, note };
    });

    const aggregate = new Map();
    detailed.forEach(entry => {
      const key = `${normalize(entry.name)}__${normalize(entry.team)}`;
      if (!aggregate.has(key)) aggregate.set(key,{key,name:entry.name,team:entry.team,sum:0,bestDropNote:0,kills:0,damage:0,assists:0,mvps:0,matches:0});
      const row=aggregate.get(key);
      row.sum+=entry.note;
      row.bestDropNote=Math.max(row.bestDropNote,entry.note);
      row.kills+=number(entry.kills);
      row.damage = addKnown(row.damage, entry.damage);
      row.assists+=number(entry.assists);
      row.mvps+=number(entry.mvp);
      row.matches+=1;
    });

    const dailyMap = new Map();
    detailed.forEach(entry => {
      const playerKey = `${normalize(entry.name)}__${normalize(entry.team)}`;
      const key = `${playerKey}__${entry.stage}__${number(entry.day)}`;
      if (!dailyMap.has(key)) dailyMap.set(key,{key,playerKey,name:entry.name,team:entry.team,stage:entry.stage,day:number(entry.day),kills:0,damage:0,assists:0,mvp:0,notes:0,matches:0});
      const row=dailyMap.get(key);
      row.kills+=number(entry.kills);
      row.damage = addKnown(row.damage, entry.damage);
      row.assists+=number(entry.assists);
      row.mvp+=number(entry.mvp);
      row.notes+=entry.note;
      row.matches+=1;
    });

    const dailyTeamMatchCounts = notesDailyTeamMatchCounts();

    let dailyRows = [...dailyMap.values()].map(row => ({
      ...row,
      dropAverageNote: row.matches ? row.notes / row.matches : 0,
      note: calculateS2DailyCffNote(row.kills,row.damage,row.mvp,row.matches,row.stage)
    }));
    if (f.halfMatches !== false) {
      dailyRows = dailyRows.filter(row => {
        const teamMatches = dailyTeamMatchCounts.get(`${row.stage}__${number(row.day)}__${normalize(row.team)}`) || row.matches;
        return row.matches >= Math.ceil(teamMatches / 2);
      });
    }

    const dailyByPlayer = new Map();
    dailyRows.forEach(day => {
      if (!dailyByPlayer.has(day.playerKey)) dailyByPlayer.set(day.playerKey,{sum:0,best:0,days:0});
      const row=dailyByPlayer.get(day.playerKey);
      row.sum+=day.note;
      row.best=Math.max(row.best,day.note);
      row.days+=1;
    });

    const teamMatchCounts = notesTeamMatchCounts();
    let rows=[...aggregate.values()].map(row=>{
      const dropAverageNote = row.matches ? row.sum / row.matches : 0;
      const dayStats = dailyByPlayer.get(row.key) || {sum:0,best:0,days:0};
      const dailyAverageNote = dayStats.days ? dayStats.sum / dayStats.days : 0;
      return {
        ...row,
        dropAverageNote,
        dailyAverageNote,
        dayCount:dayStats.days,
        note:mode==='day'?dailyAverageNote:dropAverageNote,
        best:mode==='day'?dayStats.best:row.bestDropNote
      };
    });
    if (f.halfMatches !== false) {
      rows = rows.filter(row => {
        const teamMatches = teamMatchCounts.get(normalize(row.team)) || row.matches;
        const hasOverallParticipation = row.matches >= Math.ceil(teamMatches / 2);
        return hasOverallParticipation && (mode !== 'day' || row.dayCount > 0);
      });
    }
    rows.sort((a,b)=>b.note-a.note||b.kills-a.kills||b.damage-a.damage);

    const eligibleKeys = new Set(rows.map(row => row.key));
    const visibleDetailed = f.halfMatches === false ? detailed : detailed.filter(entry => eligibleKeys.has(`${normalize(entry.name)}__${normalize(entry.team)}`));
    const allEntries = allPlayerEntries();
    const stageScopedEntries = allEntries.filter(entry => notesFilterMatch(f.stage, entry.stage));
    const teams=[...new Set(allEntries.map(entry=>entry.team).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
    const days=[...new Set(stageScopedEntries.map(entry=>number(entry.day)).filter(Boolean))].sort((a,b)=>a-b);
    const maps=[...new Set(stageScopedEntries.map(entry=>entry.map).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
    const drops=!f.day.length?[]:[...new Set(stageScopedEntries.filter(entry=>notesFilterMatch(f.day,String(entry.day))).map(entry=>number(entry.drop)).filter(Boolean))].sort((a,b)=>a-b);

    const eligibleDailyRows = f.halfMatches === false ? dailyRows : dailyRows.filter(row => eligibleKeys.has(row.playerKey));
    const topDrops=[...visibleDetailed].sort((a,b)=>b.note-a.note||b.kills-a.kills||b.damage-a.damage);
    const topDays=[...eligibleDailyRows].sort((a,b)=>b.note-a.note||b.kills-a.kills||b.damage-a.damage);
    const generalAverageRows=[...rows].sort((a,b)=>b.note-a.note||b.kills-a.kills||b.damage-a.damage);
    const noteRecord=(key,title,list,subtitle,action)=>{
      const pageSize=4;
      const pageCount=Math.max(1,Math.ceil(list.length/pageSize));
      const current=Math.max(0,Math.min(number(state.notesRecordPages?.[key]),pageCount-1));
      state.notesRecordPages[key]=current;
      const start=current*pageSize;
      const pageRows=list.slice(start,start+pageSize);
      const end=Math.min(start+pageRows.length,list.length);
      const pager=list.length>pageSize?`<div class="ffws-global-mvp-pager ffws-global-note-record-pager"><button type="button" aria-label="Página anterior" ${current<=0?'disabled':''} onclick="setFFWSGlobalNotesRecordPage('${key}',${current-1})">‹</button><span>${start+1}–${end} de ${list.length}</span><button type="button" aria-label="Próxima página" ${current>=pageCount-1?'disabled':''} onclick="setFFWSGlobalNotesRecordPage('${key}',${current+1})">›</button></div>`:'';
      return `<article class="ffws-global-top-card"><h3>${title}</h3>${pageRows.length?pageRows.map((row,index)=>`<button type="button" class="ffws-global-note-record" onclick="${action(row)}"><b>${start+index+1}º</b><span><strong>${escapeHtml(row.name)}</strong><small>${escapeHtml(subtitle(row))}</small></span><em class="ffws-global-note-badge ${noteBadgeClass(row.note)}">${row.note.toFixed(1)}</em></button>`).join(''):'<div class="ffws-global-empty-mini">Nenhum resultado neste recorte.</div>'}${pager}</article>`;
    };

    const pageSize=10;
    const pageCount=Math.max(1,Math.ceil(rows.length/pageSize));
    state.notesPage=Math.max(0,Math.min(number(state.notesPage),pageCount-1));
    const pageStart=state.notesPage*pageSize;
    const pageRows=rows.slice(pageStart,pageStart+pageSize);
    const pageEnd=Math.min(pageStart+pageRows.length,rows.length);
    const pager=rows.length>pageSize?`<div class="ffws-global-mvp-pager ffws-global-notes-pager"><button type="button" aria-label="Ranking anterior" ${state.notesPage<=0?'disabled':''} onclick="setFFWSGlobalNotesPage(${state.notesPage-1})">‹</button><span>${pageStart+1}–${pageEnd} de ${rows.length}</span><button type="button" aria-label="Próximo ranking" ${state.notesPage>=pageCount-1?'disabled':''} onclick="setFFWSGlobalNotesPage(${state.notesPage+1})">›</button></div>`:'';
    const rankingDescription=mode==='day'
      ? 'Por dia, a nota geral é a média das Notas do Dia, calculadas pelo desempenho acumulado de cada dia. Esse é o modo padrão.'
      : 'Por queda, a nota geral é a média direta das avaliações de cada queda.';
    const bestLabel=mode==='day'?'Melhor dia':'Melhor queda';

    root.innerHTML = `<div class="ffws-global-shell">${hero('Notas CFF', 'Avaliações por queda e por dia da Central Free Fire')}
      <section class="ffws-global-panel"><div class="ffws-global-panel-inner"><div class="ffws-global-panel-head"><div><h2>Ranking de Notas</h2><p>${rankingDescription}</p></div><span class="ffws-global-badge">${visibleDetailed.length} atuações</span></div>
      ${notesFilteredEntries().some(entry=>nullableNumber(entry.damage)===null)?'<p class="ffws-global-timezone">As atuações sem dados de dano não recebem Nota CFF.</p>':''}${notesModeControl()}
      <div class="ffws-global-filters ffws-global-notes-filters">${notesMultiFilter('stage','Etapa',[{value:'classificatoria',label:'Knockout • Fase 1'},{value:'segundaFase',label:'Knockout • Fase 2'},{value:'lastChance',label:'Last Chance'},{value:'final',label:'Grande Final'}])}${notesMultiFilter('team','Equipe',teams.map(v=>({value:v,label:v})))}${notesMultiFilter('role','Posição',[{value:'RUSH',label:'Rush'},{value:'GRAN',label:'Granadeiro'},{value:'SUP',label:'Suporte'},{value:'3',label:'3º homem'}])}${notesMultiFilter('day','Dia',days.map(v=>({value:String(v),label:`Dia ${v}`})))}${notesMultiFilter('drop','Queda',drops.map(v=>({value:String(v),label:`Queda ${v}`})),{disabled:!f.day.length,title:'Escolha ao menos um dia para liberar o filtro de queda',disabledLabel:'Selecione um dia'})}${notesMultiFilter('map','Mapa',maps.map(v=>({value:v,label:v})))}${notesHalfMatchesControl()}</div>
      ${rows.length?`<div class="ffws-global-table-wrap"><table class="ffws-global-table"><thead><tr><th>#</th><th>Jogador</th><th>Eqp</th><th>Nota</th><th>K</th><th class="hide-mobile">Dano</th><th class="hide-mobile">Ast.</th><th>Q</th><th class="hide-mobile" title="${bestLabel}">${bestLabel}</th></tr></thead><tbody>${pageRows.map((row,index)=>`<tr><td class="ffws-global-rank">${pageStart+index+1}º</td><td><button type="button" class="ffws-global-inline-link" onclick="openFFWSGlobalPlayer('${jsAttr(row.name)}','${jsAttr(row.team)}')">${escapeHtml(row.name)}</button></td>${teamCell(row.team)}<td><span class="ffws-global-note-badge ${noteBadgeClass(row.note)}">${row.note.toFixed(1)}</span></td><td>${row.kills}</td><td class="hide-mobile">${formatKnown(row.damage)}</td><td class="hide-mobile">${row.assists}</td><td>${row.matches}</td><td class="hide-mobile">${row.best.toFixed(1)}</td></tr>`).join('')}</tbody></table></div>${pager}`:'<div class="ffws-global-empty"><div><strong>Nenhuma nota neste recorte</strong>Altere os filtros para consultar as atuações disponíveis.</div></div>'}</div></section>
      <section class="ffws-global-panel"><div class="ffws-global-panel-inner"><div class="ffws-global-panel-head"><div><h2>Recordes de avaliação</h2><p>Melhores atuações individuais por queda, dia e média do recorte. Use as setas para ver as próximas posições.</p></div></div><div class="ffws-global-top-grid">${noteRecord('drops','Top Quedas',topDrops,row=>`Dia ${row.day} • Q${row.drop} • ${row.kills} K`,row=>`openFFWSGlobalNoteDropReport('${jsAttr(row.stage)}',${number(row.day)},${number(row.drop)})`)}${noteRecord('days','Top Dias',topDays,row=>`Dia ${row.day} • ${row.kills} K • ${formatKnown(row.damage)} dano`,row=>`openFFWSGlobalNoteDayReport('${jsAttr(row.stage)}',${number(row.day)})`)}${noteRecord('averages','Médias Gerais',generalAverageRows,row=>mode==='day'?`${row.dayCount} dia${row.dayCount===1?'':'s'} • ${row.matches} quedas`:`${row.matches} quedas • ${row.kills} K`,row=>`openFFWSGlobalPlayer('${jsAttr(row.name)}','${jsAttr(row.team)}')`)}</div></div></section>
      ${s2NotesBackTopButtonHtml()}
    </div>`;
    requestAnimationFrame(() => window.updateGlobalStatsBackTopVisibility?.());
  }

  function notesModeControl() {
    const selected = state.notesFilters.mode === 'drop' ? 'drop' : 'day';
    return `<div class="ffws-global-notes-mode-row"><label class="ffws-global-filter ffws-global-notes-mode-filter"><span>Cálculo do ranking:</span><select onchange="setFFWSGlobalNotesFilter('mode',this.value)"><option value="day"${selected==='day'?' selected':''}>Por dia</option><option value="drop"${selected==='drop'?' selected':''}>Por queda</option></select></label></div>`;
  }

  function s2NotesBackTopButtonHtml() {
    return '<button type="button" class="cff-stats-back-top" data-stats-back-top="notes" onclick="window.scrollTo({top:0,behavior:\'smooth\'})" aria-label="Voltar ao topo" title="Voltar ao topo">↑</button>';
  }

  function notesMultiFilter(key, label, options, config = {}) {
    const selected = Array.isArray(state.notesFilters[key]) ? state.notesFilters[key] : [];
    const disabled = Boolean(config.disabled);
    const buttonLabel = disabled && config.disabledLabel
      ? config.disabledLabel
      : selected.length ? `${selected.length} selecionado${selected.length > 1 ? 's' : ''}` : 'Todos';
    const open = !disabled && state.notesOpenMulti === key;
    return `<div class="ffws-global-filter"><span>${escapeHtml(label)}:</span><div class="ffws-global-multi ffws-global-notes-multi" data-global-notes-multi="${escapeHtml(key)}">
      <button type="button" onclick="toggleFFWSGlobalNotesMulti('${key}')"${disabled?' disabled':''}${config.title?` title="${escapeHtml(config.title)}"`:''}><b>${escapeHtml(buttonLabel)}</b><span>⌄</span></button>
      <div class="ffws-global-multi-menu" id="ffws-global-notes-multi-${escapeHtml(key)}"${open?'':' hidden'}>
        <label><input type="checkbox" ${selected.length===0?'checked ':''}onchange="clearFFWSGlobalNotesMulti('${key}')"> Todos</label>
        ${options.map(option=>`<label><input type="checkbox" value="${escapeHtml(option.value)}" ${selected.includes(String(option.value))?'checked ':''}onchange="setFFWSGlobalNotesMulti('${key}',this.value,this.checked)"> ${escapeHtml(option.label)}</label>`).join('')}
      </div>
    </div></div>`;
  }

  function notesHalfMatchesControl() {
    const checked = state.notesFilters.halfMatches !== false;
    return `<div class="ffws-global-filter ffws-global-notes-half-filter"><span>Participação:</span><label class="ffws-global-notes-half-check" title="Exibe somente jogadores que disputaram pelo menos 50% das quedas realizadas pela própria equipe em todo o recorte atual"><input type="checkbox" ${checked?'checked ':''}onchange="setFFWSGlobalNotesHalfMatches(this.checked)"><b>50% das quedas</b></label></div>`;
  }

  function compareFilteredEntries() {
    const f = state.compareFilters;
    return allPlayerEntries().filter(entry => {
      const meta = rosterPlayerByName(entry.name || entry.player, entry.team);
      const role = String(entry.roleShort || entry.role || meta?.roleShort || meta?.role || '').toUpperCase();
      return (f.stage === 'geral' || entry.stage === f.stage)
        && (!f.roles.length || f.roles.includes(role))
        && (f.day === 'all' || String(entry.day) === String(f.day))
        && (f.map === 'all' || normalize(entry.map) === normalize(f.map));
    });
  }

  function compareAggregate(entries) {
    const rows = new Map();
    entries.forEach(entry => {
      const key = `${normalize(entry.name)}__${normalize(entry.team)}`;
      if (!rows.has(key)) rows.set(key,{key,name:entry.name,team:entry.team,kills:0,damage:0,assists:0,matches:0,mvps:0,bestDrop:0});
      const row=rows.get(key);row.kills+=number(entry.kills);row.damage = addKnown(row.damage, entry.damage);row.assists+=number(entry.assists);row.matches+=1;row.mvps+=number(entry.mvp);row.bestDrop=Math.max(row.bestDrop,number(entry.kills));
    });
    return [...rows.values()].map(row=>({...row,avgKills:row.matches?row.kills/row.matches:0,avgDamage:row.damage===null?null:row.matches?row.damage/row.matches:0,avgAssists:row.matches?row.assists/row.matches:0})).sort((a,b)=>b.kills-a.kills||b.damage-a.damage);
  }

  function compareHero(row, side) {
    const meta=rosterPlayerByName(row?.name,row?.team)||{};
    return `<article class="ffws-global-player-compare-hero ${side}"><img class="ffws-global-compare-photo" src="${escapeHtml(playerPhoto(meta,true))}" alt="${escapeHtml(row?.name||'Jogador')}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='silhueta.webp'"><div><img class="ffws-global-compare-team-logo" src="${escapeHtml(logo(row?.team))}" data-cff-global-team-logo="${escapeHtml(row?.team)}" alt=""><strong>${escapeHtml(row?.name||'—')}</strong><span>${escapeHtml(row?.team?abbreviation(row.team):'Sem equipe')}</span></div>${row?`<div class="cff-compare-favorites"><button type="button" title="Favoritar jogador" aria-label="Favoritar ${escapeHtml(row.name)}" onclick="window.CFFGlobalCompare.favorite('${escapeHtml(jsAttr(row.key))}','player')">☆</button><button type="button" title="Favoritar equipe" aria-label="Favoritar ${escapeHtml(abbreviation(row.team))}" onclick="window.CFFGlobalCompare.favorite('${escapeHtml(jsAttr(row.key))}','team')">♧</button></div>`:''}</article>`;
  }

  function compareMetric(label, a, b, lowerBetter = false, formatter = value => String(value)) {
    const av=number(a),bv=number(b);const aWin=lowerBetter?av<bv:av>bv;const bWin=lowerBetter?bv<av:bv>av;
    return `<div class="ffws-global-compare-metric"><strong class="${aWin?'winner':''}">${escapeHtml(formatter(a))}</strong><span>${escapeHtml(label)}</span><strong class="${bWin?'winner':''}">${escapeHtml(formatter(b))}</strong></div>`;
  }

  function comparePlayerPicker(side, rows, selectedRow, label) {
    const used = new Set(Object.entries(state.comparePlayers).filter(([slot])=>slot!==side).map(([,key])=>key));
    const ordered = rows.filter(row=>!used.has(row.key)).sort((a, b) => String(a.name).localeCompare(String(b.name), 'pt-BR') || String(a.team).localeCompare(String(b.team), 'pt-BR'));
    const selectedText = selectedRow ? `${selectedRow.name} • ${abbreviation(selectedRow.team)}` : '';
    return `<label class="ffws-global-compare-picker-label"><span>${escapeHtml(label)}</span><div class="ffws-global-compare-picker" data-compare-picker="${side}">
      <div class="ffws-global-compare-search-box"><span aria-hidden="true">⌕</span><input id="ffws-global-compare-search-${side}" type="search" value="${escapeHtml(selectedText)}" placeholder="Pesquisar jogador..." autocomplete="off" spellcheck="false" onfocus="this.select();openFFWSGlobalComparePicker('${side}')" oninput="filterFFWSGlobalComparePicker('${side}',this.value)" onkeydown="handleFFWSGlobalComparePickerKey(event,'${side}')"></div>
      <div class="ffws-global-compare-picker-menu" id="ffws-global-compare-picker-${side}" hidden>
        <div class="ffws-global-compare-picker-hint">Digite o nome do jogador</div>
        <div class="ffws-global-compare-picker-options">${ordered.map(row => `<button type="button" class="ffws-global-compare-picker-option${selectedRow?.key === row.key ? ' is-selected' : ''}" data-compare-search="${escapeHtml(`${row.name} ${row.team} ${abbreviation(row.team)}`)}" onclick="chooseFFWSGlobalComparePlayer('${side}','${jsAttr(row.key)}')"><img src="${escapeHtml(logo(row.team))}" data-cff-global-team-logo="${escapeHtml(row.team)}" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='escudo.webp'"><span><strong>${escapeHtml(row.name)}</strong><small>${escapeHtml(abbreviation(row.team))}</small></span>${selectedRow?.key === row.key ? '<b>✓</b>' : ''}</button>`).join('')}</div>
        <div class="ffws-global-compare-picker-empty" hidden>Nenhum jogador encontrado.</div>
      </div>
    </div></label>`;
  }

  function compareMetrics() {
    return [
      ['Abates','kills',v=>String(number(v))],['Dano','damage',v=>formatKnown(v)],
      ['Assistências','assists',v=>String(number(v))],['Quedas','matches',v=>String(number(v))],
      ['MVPs','mvps',v=>String(number(v))],['K / queda','avgKills',v=>number(v).toFixed(2)],
      ['Dano / queda','avgDamage',v=>v==null?'—':Math.round(number(v)).toLocaleString('pt-BR')],
      ['Assist. / queda','avgAssists',v=>number(v).toFixed(2)],['Recorde em queda','bestDrop',v=>String(number(v))]
    ];
  }

  function compareManyTable(players) {
    return `<div class="ffws-global-compare-table-scroll" role="region" aria-label="Estatísticas dos jogadores comparados" tabindex="0"><table class="ffws-global-compare-table">
      <caption class="ffws-global-compare-caption">Comparação de ${players.length} jogadores</caption>
      <thead><tr><th scope="col">Estatística</th>${players.map((row,index)=>`<th scope="col">${compareHero(row,index%2?'right':'left')}</th>`).join('')}</tr></thead>
      <tbody>${compareMetrics().map(([label,key,format])=>{
        const values=players.filter(Boolean).map(row=>number(row[key])),best=Math.max(...values),distinct=Math.min(...values)<best;
        return `<tr><th scope="row">${escapeHtml(label)}</th>${players.map(row=>`<td class="${row&&distinct&&number(row[key])===best?'winner':''}">${row?escapeHtml(format(row[key])):'—'}</td>`).join('')}</tr>`;
      }).join('')}</tbody></table></div>`;
  }

  function renderCompare() {
    const root = document.getElementById('ffws-global-2026-comparar-content');
    if (!root) return;
    const rows=compareAggregate(compareFilteredEntries()),slots=Object.keys(state.comparePlayers),used=new Set();
    slots.forEach(slot=>{
      let key=state.comparePlayers[slot];
      if(!key||used.has(key)||!rows.some(row=>row.key===key))key=rows.find(row=>!used.has(row.key))?.key||'';
      state.comparePlayers[slot]=key;if(key)used.add(key);
    });
    const players=slots.map(slot=>rows.find(row=>row.key===state.comparePlayers[slot])||null),[p1,p2]=players;
    const days=[...new Set(allPlayerEntries().filter(e=>state.compareFilters.stage==='geral'||e.stage===state.compareFilters.stage).map(e=>number(e.day)).filter(Boolean))].sort((a,b)=>a-b);
    const maps=[...new Set(allPlayerEntries().filter(e=>state.compareFilters.stage==='geral'||e.stage===state.compareFilters.stage).map(e=>e.map).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
    const roleOptions=compareRoleOptions;
    const selectors=slots.map((slot,index)=>`<div class="ffws-global-compare-slot">${comparePlayerPicker(slot,rows,players[index],`Jogador ${index+1}`)}${slots.length>2?`<button type="button" class="ffws-global-compare-remove" onclick="removeFFWSGlobalComparePlayer('${slot}')" aria-label="Remover jogador ${index+1}" title="Remover jogador">×</button>`:''}</div>`).join(slots.length===2?'<b>VS</b>':'');
    root.innerHTML = `<div class="ffws-global-shell">${hero('Comparar jogadores', 'Compare os jogadores da FFWS Global Finals 2026')}
      <section class="ffws-global-panel"><div class="ffws-global-panel-inner"><div class="ffws-global-panel-head"><div><h2>Escolha os jogadores</h2><p>Pesquise pelo nome e filtre por posição, etapa, dia ou mapa.</p></div><span class="ffws-global-badge">${rows.length} jogadores ativos</span></div>
      <div class="ffws-global-filters">${compareSelect('stage','Etapa',[['classificatoria','Knockout • Fase 1'],['segundaFase','Knockout • Fase 2'],['lastChance','Last Chance'],['final','Grande Final'],['geral','Geral']])}${compareMultiFilter('roles','Posição',roleOptions)}${compareSelect('day','Dia',[['all','Todos'],...days.map(v=>[String(v),`Dia ${v}`])])}${compareSelect('map','Mapa',[['all','Todos'],...maps.map(v=>[v,v])])}</div>
      ${rows.length?`<div class="ffws-global-compare-selectors${slots.length>2?' is-multiple':''}">${selectors}</div>
      <div class="ffws-global-compare-controls"><button type="button" class="ffws-global-compare-add" onclick="addFFWSGlobalComparePlayer()"${slots.length>=rows.length?' disabled':''}>+ Adicionar jogador</button>${slots.length>2?'<span>Deslize a tabela para ver todos os jogadores.</span>':''}<button type="button" class="ffws-global-compare-add cff-account-save-compare" onclick="window.CFFGlobalCompare.save()">Salvar comparação na minha conta</button></div>
      ${slots.length===2?`<div class="ffws-global-player-compare-grid">${compareHero(p1,'left')}<div class="ffws-global-compare-metrics">${compareMetrics().map(([label,key,format])=>p1&&p2?compareMetric(label,p1[key],p2[key],false,format):`<div class="ffws-global-compare-metric"><strong>${p1?escapeHtml(format(p1[key])):'—'}</strong><span>${escapeHtml(label)}</span><strong>${p2?escapeHtml(format(p2[key])):'—'}</strong></div>`).join('')}</div>${compareHero(p2,'right')}</div>`:compareManyTable(players)}`:'<div class="ffws-global-empty"><div><strong>Nenhum jogador neste recorte</strong>Altere a posição, etapa, dia ou mapa para comparar os jogadores disponíveis.</div></div>'}</div></section></div>`;
  }

  function compareSelect(key,label,options){const selected=String(state.compareFilters[key]);return `<label class="ffws-global-filter"><span>${escapeHtml(label)}:</span><select onchange="setFFWSGlobalCompareFilter('${key}',this.value)">${options.map(([value,text])=>`<option value="${escapeHtml(value)}"${selected===String(value)?' selected':''}>${escapeHtml(text)}</option>`).join('')}</select></label>`;}

  function compareMultiFilter(key, title, options) {
    const selected = state.compareFilters[key] || [];
    const label = selected.length ? `${selected.length} selecionado${selected.length > 1 ? 's' : ''}` : 'Todos';
    return `<div class="ffws-global-filter"><span>${escapeHtml(title)}:</span><div class="ffws-global-multi" data-global-compare-multi="${escapeHtml(key)}">
      <button type="button" onclick="toggleFFWSGlobalCompareMulti('${key}')"><b>${escapeHtml(label)}</b><span>⌄</span></button>
      <div class="ffws-global-multi-menu" id="ffws-global-compare-multi-${escapeHtml(key)}" hidden>
        <label><input type="checkbox" ${selected.length === 0 ? 'checked' : ''} onchange="clearFFWSGlobalCompareMulti('${key}')"> Todos</label>
        ${options.map(option => `<label><input type="checkbox" value="${escapeHtml(option.value)}" ${selected.includes(String(option.value)) ? 'checked' : ''} onchange="setFFWSGlobalCompareMulti('${key}',this.value,this.checked)"> ${escapeHtml(option.label)}</label>`).join('')}
      </div>
    </div></div>`;
  }

  function phaseOneGroups() {
    const groups=state.groups?.groups||{};
    const ids=['A','B','C','D'].flatMap(group=>Array.isArray(groups[group])?groups[group]:[]);
    const teamsById=new Map(state.teams.map(team=>[team.id,team]));
    const complete=ids.length===24&&new Set(ids).size===24&&['A','B','C','D'].every(group=>groups[group]?.length===6)&&ids.every(id=>teamsById.has(id));
    return `<section class="ffws-global-panel global-knockout-groups"><div class="ffws-global-panel-inner"><div class="ffws-global-panel-head"><div><h2>Grupos da Fase 1</h2><p>24 equipes · 4 grupos de 6</p></div><a class="global-participants-link" href="/ffws-global-2026/equipes">Ver todos os elencos <span aria-hidden="true">↗</span></a></div><p class="global-knockout-help">Toque em uma equipe para ver seus jogadores e o desempenho no Mundial.</p>${complete?`<div class="global-knockout-group-grid">${['A','B','C','D'].map(group=>`<article class="global-knockout-group" aria-labelledby="global-knockout-group-${group}"><header><h3 id="global-knockout-group-${group}">Grupo ${group}</h3><span>6 equipes</span></header><ul>${groups[group].map(id=>{const team=teamsById.get(id);return `<li><a class="global-knockout-team" href="/ffws-global-2026/equipe?time=${encodeURIComponent(team.id)}"><img loading="lazy" decoding="async" src="${escapeHtml(logo(team.name))}" data-cff-global-team-logo="${escapeHtml(team.name)}" data-team-date="2026-11-06" width="34" height="34" alt="" onerror="this.onerror=null;this.src='/escudo.webp'"><span class="global-knockout-team-name">${escapeHtml(team.name)}</span><svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" focusable="false"><path d="M4 12 12 4M4 4h8v8"/></svg></a></li>`}).join('')}</ul></article>`).join('')}</div>`:'<p class="global-knockout-help">Não foi possível mostrar os grupos agora. A página de equipes continua disponível no botão acima.</p>'}</div></section>`;
  }
  function fixtureTeamIds(rows) {
    return [...new Set(rows.map(row=>teamByName(row.team||row.equipe)?.id).filter(Boolean))];
  }

  function stageParticipants(stageKey) {
    if(stageKey==='final'){
      const qualified=state.stages.final?.qualifiedTeams||[];
      if(!qualified.length)return '';
      return `<section class="ffws-global-panel global-finalists-panel"><div class="ffws-global-panel-inner"><div class="ffws-global-panel-head"><div><h2>Os 12 finalistas</h2><p>28 de novembro · 07h (Brasília) · BITEC LIVE, Bangkok</p></div><span class="ffws-global-badge">Champion Rush · 110 pontos</span></div><p>${state.stages.final.finished?'Final encerrada. O Fluxo W7M conquistou o título na décima queda.':'Todos começam com zero pontos. Alcance 110 para ficar elegível; um Booyah a partir da queda seguinte garante o título.'}</p><ul class="global-phase-fixture-teams">${qualified.map(item=>{const team=state.teams.find(t=>t.id===item.id);return team?`<li><a class="global-knockout-team" href="/ffws-global-2026/equipe?time=${encodeURIComponent(team.id)}"><img src="${escapeHtml(logo(team.name))}" alt="" width="40" height="40" loading="lazy"><span><strong>${escapeHtml(team.name)}</strong><small class="global-finalist-source">${escapeHtml(item.source)}</small></span></a></li>`:'';}).join('')}</ul></div></section>`;
    }
    if (stageKey!=='segundaFase'&&stageKey!=='lastChance') return '';
    const calendar=state.dates.rounds||[];
    const rounds=calendar.filter(round=>round.stage===stageKey&&round.seededTeams?.length);
    if(!rounds.length)return '';
    const lastChance=stageKey==='lastChance';
    const teams=new Map(state.teams.map(team=>[team.id,team]));
    const phaseTwo=calendar.filter(round=>round.stage==='segundaFase');
    const phaseTwoEvents=stageEvents('segundaFase');
    const currentEvents=lastChance?stageEvents('lastChance'):phaseTwoEvents;
    const fromDay=(events,day)=>events.filter(event=>number(event.day||event.round)===day);
    const rosterForRound=round=>{
      const seeds=round.seededTeams.filter(id=>teams.has(id));
      if(seeds.length===round.teamCount)return seeds;
      const confirmed=fromDay(currentEvents,round.day).map(drop=>fixtureTeamIds(eventResults(drop)))
        .find(ids=>ids.length===round.teamCount&&seeds.every(id=>ids.includes(id)));
      if(confirmed)return [...new Set([...seeds,...confirmed])];
      const previous=lastChance?phaseTwo.at(-1):phaseTwo.find(item=>item.day===round.day-1);
      if(!previous)return seeds;
      const drops=fromDay(phaseTwoEvents,previous.day);
      if(drops.length!==previous.matches)return seeds;
      const standings=aggregateStageRows('segundaFase',drops,false);
      if(standings.length!==previous.teamCount||standings.some(row=>row.matches!==previous.matches))return seeds;
      const next=[...new Set([...seeds,...fixtureTeamIds(standings.slice(stageFormat('segundaFase').advancePerDay))])];
      return next.length===round.teamCount?next:seeds;
    };
    return `<section class="ffws-global-panel global-knockout-groups"><div class="ffws-global-panel-inner">
      <div class="ffws-global-panel-head"><div><h2>${lastChance?'Equipes da Repescagem':'Equipes por rodada'}</h2><p>${lastChance?'4 vagas na Grande Final':'2 vagas na Grande Final por rodada'}</p></div></div>
      <div class="global-phase-fixtures">${rounds.map(round=>{
        const ids=rosterForRound(round),pending=round.teamCount-ids.length;
        const date=round.date.slice(5).split('-').reverse().join('/');
        const pendingInfo=pending>0?(lastChance?`${pending} vagas serão definidas no Dia ${phaseTwo.at(-1)?.day||4} da Fase 2.`:`${pending} equipes vêm da Rodada ${round.day-1}.`):'';
        return `<article class="global-knockout-group global-phase-fixture" data-fixture="${escapeHtml(round.key)}"><header><h3>${lastChance?`${ids.length} de ${round.teamCount} confirmadas`:`Rodada ${round.round}`}</h3><span>${escapeHtml(date)} · ${escapeHtml(round.time24)} BRT</span></header>
          <ul class="global-phase-fixture-teams" aria-label="Equipes participantes">
            ${ids.map(id=>{
              const team=teams.get(id);
              return `<li><a class="global-knockout-team" href="/ffws-global-2026/equipe?time=${encodeURIComponent(id)}"><img loading="lazy" decoding="async" src="${escapeHtml(logo(team.name))}" alt="" onerror="this.onerror=null;this.src='/escudo.webp'"><span class="global-knockout-team-name">${escapeHtml(team.name)}</span></a></li>`;
            }).join('')}
            ${lastChance?Array.from({length:pending},(_,index)=>`<li class="global-phase-fixture-tbd" aria-label="Vaga ${ids.length+index+1} a definir">TBD</li>`).join(''):''}
          </ul>${pendingInfo?`<p class="global-phase-fixture-note">${escapeHtml(pendingInfo)}</p>`:''}</article>`;
      }).join('')}</div></div></section>`;
  }
  function globalEmptyStage(pageId){
    const section=pageId.slice(PAGE_PREFIX.length),key=section==='segunda-fase'?'segundaFase':section==='last-chance'?'lastChance':section,root=document.getElementById(pageId+'-content');if(!root)return;
    const title=stageLabel(key);
    root.innerHTML=`<div class="ffws-global-shell">${hero(title,'FFWS Global Finals 2026')}${stageNavigation(key)}${stageParticipants(key)}${formatPanel(key)}<section class="ffws-global-panel"><div class="ffws-global-panel-inner"><div class="global-awaiting"><strong>Aguardando resultados</strong><p>As pontuações desta fase aparecerão aqui conforme as partidas forem cadastradas.</p>${LIVE_PAGES.has(pageId)?`<button type="button" class="ffws-global-badge" onclick="refreshFFWSGlobalResults('${section}')">↻ Atualizar resultados</button>`:'<a class="global-participants-link" href="/ffws-global-2026/equipes">Conhecer as equipes do Mundial →</a>'}</div>${LIVE_PAGES.has(pageId)?liveStatus():''}</div></section>${key==='classificatoria'?phaseOneGroups():''}</div>`;
  }
  window.openFFWSGlobalTeam=function(name){const t=teamByName(name);const url=new URL(location.href);if(t)url.searchParams.set('time',t.id);else url.searchParams.delete('time');if(typeof window.navigate==='function'){history.replaceState(null,'',url);window.navigate(t?'ffws-global-2026-equipe':'ffws-global-2026-equipes');}else location.href=t?'/ffws-global-2026/equipe?time='+encodeURIComponent(t.id):'/ffws-global-2026/equipes';};
  window.openFFWSGlobalPlayer=function(name,team){const target=teamByName(team);const person=(state.players.players||[]).find(p=>normalize(p.name)===normalize(name)&&(target?teamByName(p.team)?.id===target.id:normalize(p.team)===normalize(team)));location.href=person?.id?'/ffws-global-2026/jogador?id='+encodeURIComponent(person.id):'/ffws-global-2026/jogadores?q='+encodeURIComponent(name);};
  function renderPage(pageId) {
    if (!state.loaded) return;
    const suffix=pageId.slice(PAGE_PREFIX.length),stageKey=suffix==='segunda-fase'?'segundaFase':suffix==='last-chance'?'lastChance':suffix;
    if(['classificatoria','segundaFase','lastChance','final'].includes(stageKey)&&!stageEvents(stageKey).some(e=>eventResults(e).length)&&!(state.stages[stageKey]?.coverage?.collective==='totals'&&state.stages[stageKey]?.rows?.length)){globalEmptyStage(pageId);return;}
    if(suffix==='selecoes'&&!allPlayerEntries().length){const root=document.getElementById(pageId+'-content');root.innerHTML=`<div class="ffws-global-shell">${hero('Seleções da season','FFWS Global Finals 2026')}<section class="ffws-global-panel"><div class="ffws-global-panel-inner"><div class="global-awaiting"><strong>Aguardando desempenho dos jogadores</strong><p>As seleções serão exibidas após o cadastro dos resultados de cada fase.</p></div></div></section></div>`;return;}
    switch (pageId) {
      case 'ffws-global-2026-classificatoria': renderStage('classificatoria', 'ffws-global-2026-classificatoria-content', 'Knockout • Fase 1', 'Resultados do Knockout • Fase 1'); break;
      case 'ffws-global-2026-segunda-fase': renderStage('segundaFase', 'ffws-global-2026-segunda-fase-content', 'Knockout • Fase 2', 'Resultados do Knockout • Fase 2'); break;
      case 'ffws-global-2026-last-chance': renderStage('lastChance', 'ffws-global-2026-last-chance-content', 'Repescagem • Last Chance', 'As quatro últimas vagas na Grande Final'); break;
      case 'ffws-global-2026-final': renderStage('final', 'ffws-global-2026-final-content', 'Grande Final', 'Resultados da Final'); break;
      case 'ffws-global-2026-equipes': renderTeams(); break;
      case 'ffws-global-2026-datas': renderDates(); break;
      case 'ffws-global-2026-formato': renderFormat(); break;
      case 'ffws-global-2026-selecoes': renderSelections(); break;
      case 'ffws-global-2026-stats': renderStats(); break;
      case 'ffws-global-2026-notas': renderNotes(); break;
      case 'ffws-global-2026-comparar': renderCompare(); break;
    }
  }

  function activate(pageId) {
    if (!PAGE_IDS.has(pageId)) return;
    // Equipes has its own compact static snapshot; never start the full data loaders.
    if(pageId==='ffws-global-2026-equipes'){window.CFFGlobalTeams?.boot();return;}
    if (pageId !== 'ffws-global-2026-stats' && state.dropReport?.bodyOverflow !== undefined) {
      const modal = document.getElementById('ffws-global-drop-report-modal');
      if (modal) modal.hidden = true;
      document.body.style.overflow = state.dropReport.bodyOverflow ?? '';
      delete state.dropReport.bodyOverflow;
    }
    const root = document.getElementById(`${pageId}-content`);
    if (root && !root.dataset.s2Loading) {
      root.dataset.s2Loading = '1';
      root.innerHTML = '<div class="ffws-global-empty"><div><strong>Carregando FFWS Global Finals 2026...</strong></div></div>';
    }
    if(pageId==='ffws-global-2026-selecoes'&&window.CFFGlobalSelections?.bootPage){
      window.CFFGlobalSelections.bootPage(root);
      return;
    }
    const needsPlayers = new Set(['ffws-global-2026-equipes', 'ffws-global-2026-selecoes', 'ffws-global-2026-stats', 'ffws-global-2026-notas', 'ffws-global-2026-comparar']).has(pageId);
    const needsPhotos = new Set(['ffws-global-2026-equipes', 'ffws-global-2026-selecoes']).has(pageId);
    loadData()
      .then(() => pageId === 'ffws-global-2026-classificatoria' ? loadGroupsData() : null)
      .then(() => {
        const hasRelevantLiveResults=pageId!==PAGE_PREFIX+'last-chance'||(state.dates.rounds||[])
          .some(round=>round.key==='segundaFase-4'&&Date.now()>=scheduleStart(round));
        return Promise.all([LIVE_PAGES.has(pageId)&&hasRelevantLiveResults ? loadLiveResults() : null, needsPlayers ? loadPlayersData().catch(error => { if (!LIVE_PAGES.has(pageId)) throw error; }) : null]);
      })
      .then(() => needsPhotos && typeof window.cffLoadPlayerPhotoMap === 'function' ? window.cffLoadPlayerPhotoMap().catch(() => null) : null)
      .then(() => renderPage(pageId))
      .catch(error => {
        if (root) root.innerHTML = `<div class="ffws-global-empty"><div><strong>Não foi possível exibir esta página</strong>Tente novamente em instantes.</div></div>`;
      });
  }

  window.setFFWSGlobalStageFilter = (stageKey, type, value) => {
    const pageMap = { classificatoria: 'ffws-global-2026-classificatoria', segundaFase: 'ffws-global-2026-segunda-fase', lastChance: 'ffws-global-2026-last-chance', final: 'ffws-global-2026-final' };
    if (stageKey === 'segundaFase') {
      state.stageFilter.segundaFase = state.stageFilter.segundaFase || { period: [], map: [], drop: [] };
      state.stageFilter.segundaFase[type] = value === 'all' ? [] : [String(value)];
      state.stageOpenMulti = '';
      renderPage(pageMap[stageKey]);
      return;
    }
    state.stageFilter[stageKey] = state.stageFilter[stageKey] || { period: 'all', map: 'all', drop: 'all' };
    if (type === 'drop' && state.stageFilter[stageKey].period === 'all') return;
    state.stageFilter[stageKey][type] = value;
    if (type === 'period') state.stageFilter[stageKey].drop = 'all';
    renderPage(pageMap[stageKey]);
  };
  window.toggleFFWSGlobalStageMulti = (stageKey, type) => {
    const key = `${stageKey}:${type}`;
    state.stageOpenMulti = state.stageOpenMulti === key ? '' : key;
    document.querySelectorAll('.ffws-global-stage-multi > button').forEach(button => {
      const menu = document.getElementById(button.getAttribute('aria-controls'));
      if (!menu) return;
      const open = state.stageOpenMulti === key && menu.id === `ffws-global-stage-multi-${stageKey}-${type}`;
      menu.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
    });
  };
  function updateStageMulti(stageKey, type, values, focusValue) {
    const menuId = `ffws-global-stage-multi-${stageKey}-${type}`;
    const scrollTop = document.getElementById(menuId)?.scrollTop || 0;
    state.stageFilter[stageKey][type] = values;
    state.stageOpenMulti = `${stageKey}:${type}`;
    renderPage(STAGE_MULTI_PAGES[stageKey]);
    const menu = document.getElementById(menuId);
    if (!menu) return;
    menu.scrollTop = scrollTop;
    Array.from(menu.querySelectorAll('input')).find(input => input.value === focusValue)?.focus({ preventScroll: true });
  }
  window.clearFFWSGlobalStageMulti = (stageKey, type) => {
    if (!STAGE_MULTI_PAGES[stageKey]) return;
    updateStageMulti(stageKey, type, [], '');
  };
  window.setFFWSGlobalStageMulti = (stageKey, type, value, checked) => {
    if (!STAGE_MULTI_PAGES[stageKey]) return;
    const selected = new Set(stageFilterValues(stageKey, type));
    checked ? selected.add(String(value)) : selected.delete(String(value));
    updateStageMulti(stageKey, type, [...selected], String(value));
  };
  window.setFFWSGlobalSelectionWeek = week => { state.selectionTab = 'semanal'; state.selectionWeek = String(week || '1'); renderSelections(); };
  window.setFFWSGlobalSelectionWeekStage = stage => {
    state.selectionTab = 'semanal';
    state.selectionWeekStage = stage === 'segundaFase' ? 'segundaFase' : 'classificatoria';
    state.selectionWeek = '';
    renderSelections();
  };
  window.setFFWSGlobalSelectionTab = tab => { state.selectionTab = S2_SELECTION_PHASES[tab] ? tab : 'semanal'; renderSelections(); };
  window.setFFWSGlobalStatsStage = value => {
    const restoreFocus = document.activeElement?.id === 'ffws-global-stats-stage';
    state.statsStage = value;
    state.statsFilters = { stage: String(value || 'classificatoria'), days: [], maps: [] };
    renderStats();
    if (restoreFocus) document.getElementById('ffws-global-stats-stage')?.focus({ preventScroll:true });
  };
  window.refreshFFWSGlobalResults = page => {
    const pageId = PAGE_PREFIX + page;
    if (!LIVE_PAGES.has(pageId) || state.liveLoading) return;
    if (page === 'stats') state.playersLoaded = false;
    Promise.all([loadLiveResults(true), page === 'stats' ? loadPlayersData().catch(() => {}) : null]).then(() => renderPage(pageId));
  };
  window.refreshFFWSGlobalStats = () => window.refreshFFWSGlobalResults('stats');
  window.toggleFFWSGlobalStatsMulti = key => { document.querySelectorAll('.ffws-global-multi-menu').forEach(menu => { if (menu.id !== `ffws-global-stats-multi-${key}`) menu.hidden = true; }); const menu = document.getElementById(`ffws-global-stats-multi-${key}`); if (menu) menu.hidden = !menu.hidden; };
  window.clearFFWSGlobalStatsMulti = key => { state.statsFilters[key] = []; renderStats(); };
  window.setFFWSGlobalStatsMulti = (key, value, checked) => { const selected = new Set(state.statsFilters[key] || []); checked ? selected.add(String(value)) : selected.delete(String(value)); state.statsFilters[key] = [...selected]; renderStats(); };
  window.ffwsS2StatsPageNav = (key, delta) => { const pages = s2StatsPageState(); pages[key] = delta === 'reset' ? 0 : number(pages[key]) + number(delta); renderStats(); };
  window.setFFWSGlobalEvolutionFilter = (field,value) => {
    const filter = state.statsEvolution;
    const holder = document.getElementById('ffws-global-evolution-filters');
    if (!holder || !['view','metric','day','drop'].includes(field)) return;
    const control = holder.querySelector(`select[data-evolution-field="${field}"]`);
    if (!control || ![...control.options].some(option => option.value===value)) return;
    filter[field] = value;
    if (field==='day') filter.drop = '';
    const events = filteredStatsEvents();
    syncEvolutionDropFilters(events);
    holder.innerHTML = s2StatsEvolutionFiltersHtml(events);
    holder.querySelector(`select[data-evolution-field="${field}"]`)?.focus({preventScroll:true});
    renderS2StatsEvolutionChart();
  };
  window.setFFWSGlobalEvolutionValues = checked => {
    state.statsEvolution.showValues = checked;
    renderS2StatsEvolutionChart();
  };
  window.setFFWSGlobalEvolutionMarkers = mode => {
    if (!Object.hasOwn(evolutionMarkerOptions,mode)) return;
    state.statsEvolution.markers = mode;
    const values = document.getElementById('ffws-global-evolution-values');
    if (values) {
      values.disabled = mode==='above';
      values.checked = values.disabled || state.statsEvolution.showValues;
    }
    renderS2StatsEvolutionChart();
  };
  window.setFFWSGlobalEvolutionColor = (team,color) => {
    const index = state.statsEvolution.teams.indexOf(team);
    if (index<0 || !/^#[0-9a-f]{6}$/i.test(color)) return;
    state.statsEvolution.colors[normalize(team)] = color;
    const series = s2StatsEvolutionChart?.data.datasets[index];
    if (!series || series.label!==abbreviation(team)) { renderS2StatsEvolutionChart(); return; }
    series.borderColor = color;
    series.backgroundColor = color;
    s2StatsEvolutionChart.update('none');
  };
  window.updateFFWSGlobalEvolutionTeamArrows = () => {
    const row = document.getElementById('ffws-global-evolution-team-buttons');
    if (!row) return;
    const prev = row.parentElement.querySelector('[data-direction="-1"]');
    const next = row.parentElement.querySelector('[data-direction="1"]');
    const end = Math.max(0, row.scrollWidth - row.clientWidth);
    if (prev) prev.disabled = row.scrollLeft <= 2;
    if (next) next.disabled = row.scrollLeft >= end - 2;
  };
  window.scrollFFWSGlobalEvolutionTeams = direction => {
    const row = document.getElementById('ffws-global-evolution-team-buttons');
    if (!row) return;
    const step = Math.max(row.clientWidth * 0.8, row.querySelector('button')?.offsetWidth || 60);
    row.scrollBy({ left: (direction > 0 ? 1 : -1) * step, behavior: 'smooth' });
  };
  window.addEventListener('resize', window.updateFFWSGlobalEvolutionTeamArrows, { passive: true });
  window.toggleFFWSGlobalStatsEvolutionTeam = team => {
    const selected = new Set(state.statsEvolution.teams || []);
    const current = [...selected].find(item => normalize(item) === normalize(team));
    if (current) selected.delete(current); else if (selected.size < 5) selected.add(String(team));
    state.statsEvolution.teams = [...selected];
    document.querySelectorAll('.ffws-global-evolution-team-buttons button').forEach(button => {
      const text = button.getAttribute('title') || '';
      const active = state.statsEvolution.teams.some(item => normalize(item) === normalize(text));
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    const colors = document.getElementById('ffws-global-evolution-colors');
    if (colors) colors.innerHTML = s2StatsEvolutionColorsHtml();
    renderS2StatsEvolutionChart();
  };
  window.setFFWSGlobalStatsEvolutionPlayerMetric = metric => {
    const allowed=['kills','damage','assists','mvps','avgKills','avgDamage','avgAssists',
      'avgPartKills','avgPartDamage','avgPartAssists'];
    state.statsEvolutionPlayers.metric=allowed.includes(metric)?metric:'kills';
    renderS2StatsEvolutionPlayerChart();
  };
  window.searchFFWSGlobalStatsEvolutionPlayer = text => {
    state.statsEvolutionPlayers.search=String(text||'').slice(0,80);
    s2StatsEvolutionPlayerPickerUpdate();
  };
  window.toggleFFWSGlobalStatsEvolutionPlayer = id => {
    if(!s2StatsEvolutionPlayerOptions.some(player=>player.id===id))return;
    const selected=state.statsEvolutionPlayers.players||[];
    state.statsEvolutionPlayers.players=selected.includes(id)?selected.filter(key=>key!==id)
      :selected.length<5?[...selected,id]:selected;
    s2StatsEvolutionPlayerPickerUpdate();
    renderS2StatsEvolutionPlayerChart();
  };
  window.updateGlobalStatsBackTopVisibility = () => {
    document.querySelectorAll('.cff-stats-back-top').forEach(button => {
      const owner = button.dataset.statsBackTop;
      const active = owner === 's2'
        ? document.getElementById('ffws-global-2026-stats')?.classList.contains('active')
        : owner === 'notes'
          ? document.getElementById('ffws-global-2026-notas')?.classList.contains('active')
          : document.getElementById('stats')?.classList.contains('active');
      button.classList.toggle('is-visible', Boolean(active && window.scrollY > 520));
    });
  };
  window.openFFWSGlobalDropReport = key => {
    const event = s2DropReportFindEvent(key);
    if (!event) return;
    state.dropReport.mode = 'drop';
    state.dropReport.key = String(key);
    state.dropReport.teamDetail = '';
    state.dropReport.playerTeams = [];
    if (!state.dropReport.tab) state.dropReport.tab = 'summary';
    const modal = ensureFFWSGlobalDropReportModal();
    renderFFWSGlobalDropReportModal();
    const reportBody = document.getElementById('ffws-global-drop-report-body');
    if (reportBody) reportBody.scrollTop = 0;
    modal.hidden = false;
    if (state.dropReport.bodyOverflow === undefined) state.dropReport.bodyOverflow = document.body.style.overflow || '';
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => modal.querySelector('.ffws-global-drop-report-close')?.focus({ preventScroll: true }));
  };
  window.openFFWSGlobalDayReport = (stage, day) => {
    const report = s2DropReportDayBuild(stage, day, filteredStatsEvents());
    if (!report) return;
    state.dropReport.mode = 'day';
    state.dropReport.key = report.key;
    state.dropReport.teamDetail = '';
    state.dropReport.playerTeams = [];
    if (!state.dropReport.tab) state.dropReport.tab = 'summary';
    const modal = ensureFFWSGlobalDropReportModal();
    renderFFWSGlobalDropReportModal();
    const reportBody = document.getElementById('ffws-global-drop-report-body');
    if (reportBody) reportBody.scrollTop = 0;
    modal.hidden = false;
    if (state.dropReport.bodyOverflow === undefined) state.dropReport.bodyOverflow = document.body.style.overflow || '';
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => modal.querySelector('.ffws-global-drop-report-close')?.focus({ preventScroll: true }));
  };
  window.closeFFWSGlobalDropReport = () => {
    const modal = document.getElementById('ffws-global-drop-report-modal');
    if (modal) modal.hidden = true;
    document.body.style.overflow = state.dropReport.bodyOverflow ?? '';
    delete state.dropReport.bodyOverflow;
    state.dropReport.teamDetail = '';
  };
  window.setFFWSGlobalDropReportTab = tab => {
    state.dropReport.tab = ['summary','teams','players'].includes(String(tab)) ? String(tab) : 'summary';
    if (state.dropReport.tab !== 'teams') state.dropReport.teamDetail = '';
    renderFFWSGlobalDropReportModal();
    const reportBody = document.getElementById('ffws-global-drop-report-body');
    if (reportBody) reportBody.scrollTop = 0;
  };
  window.setFFWSGlobalDropReportTeamSort = value => { state.dropReport.teamSort = String(value || 'points'); renderFFWSGlobalDropReportModal(); };
  window.setFFWSGlobalDropReportPlayerSort = value => { state.dropReport.playerSort = String(value || 'kills'); renderFFWSGlobalDropReportModal(); };
  window.showFFWSGlobalDropReportTeam = team => { state.dropReport.tab = 'teams'; state.dropReport.teamDetail = String(team || ''); renderFFWSGlobalDropReportModal(); document.querySelector('.ffws-global-drop-team-detail')?.scrollIntoView({ block: 'start' }); };
  window.hideFFWSGlobalDropReportTeam = () => { state.dropReport.teamDetail = ''; renderFFWSGlobalDropReportModal(); };
  window.toggleFFWSGlobalDropReportPlayerTeam = team => {
    const key = normalize(team);
    const selected = new Set(state.dropReport.playerTeams || []);
    selected.has(key) ? selected.delete(key) : selected.add(key);
    state.dropReport.playerTeams = [...selected];
    renderFFWSGlobalDropReportModal();
  };
  window.clearFFWSGlobalDropReportPlayerTeams = () => { state.dropReport.playerTeams = []; renderFFWSGlobalDropReportModal(); };
  window.setFFWSGlobalNotesFilter = (key, value) => {
    if (key !== 'mode') return;
    state.notesFilters.mode = String(value) === 'drop' ? 'drop' : 'day';
    resetNotesPagination();
    renderNotes();
  };
  window.toggleFFWSGlobalNotesMulti = key => {
    if (key === 'drop' && !state.notesFilters.day.length) return;
    const nextOpen = state.notesOpenMulti === key ? '' : key;
    state.notesOpenMulti = nextOpen;
    document.querySelectorAll('.ffws-global-multi-menu').forEach(menu => {
      menu.hidden = menu.id !== `ffws-global-notes-multi-${key}` || !nextOpen;
    });
  };
  window.clearFFWSGlobalNotesMulti = key => {
    if (!Array.isArray(state.notesFilters[key])) return;
    state.notesFilters[key] = [];
    if (key === 'stage') { state.notesFilters.day = []; state.notesFilters.map = []; state.notesFilters.drop = []; }
    if (key === 'day') state.notesFilters.drop = [];
    state.notesOpenMulti = key;
    resetNotesPagination();
    renderNotes();
  };
  window.setFFWSGlobalNotesMulti = (key, value, checked) => {
    if (!Array.isArray(state.notesFilters[key])) return;
    if (key === 'drop' && !state.notesFilters.day.length) return;
    const selected = new Set(state.notesFilters[key]);
    checked ? selected.add(String(value)) : selected.delete(String(value));
    state.notesFilters[key] = [...selected];
    if (key === 'stage') { state.notesFilters.day = []; state.notesFilters.map = []; state.notesFilters.drop = []; }
    if (key === 'day') state.notesFilters.drop = [];
    state.notesOpenMulti = key;
    resetNotesPagination();
    renderNotes();
  };
  window.setFFWSGlobalNotesHalfMatches = checked => { state.notesFilters.halfMatches = Boolean(checked); resetNotesPagination(); renderNotes(); };
  window.setFFWSGlobalNotesPage = page => { state.notesPage = Math.max(0, number(page)); renderNotes(); };
  window.setFFWSGlobalNotesRecordPage = (key, page) => {
    if (!['drops','days','averages'].includes(String(key))) return;
    state.notesRecordPages[key] = Math.max(0, number(page));
    renderNotes();
  };
  function openS2StatsReportFromNotes(mode, stage, day, drop = 0) {
    const targetStage = ['classificatoria','segundaFase','lastChance','final'].includes(String(stage)) ? String(stage) : 'classificatoria';
    state.statsStage = targetStage;
    state.statsFilters.stage = targetStage;
    state.statsFilters.days = [];
    state.statsFilters.maps = [];
    ensureFFWSGlobalDropReportModal();
    if (mode === 'day') {
      window.openFFWSGlobalDayReport(targetStage, number(day));
      return;
    }
    const event = s2DropReportAllEvents().find(item => String(item._stage) === targetStage && number(item._day) === number(day) && number(item.drop || item.queda || item.number) === number(drop));
    if (event) window.openFFWSGlobalDropReport(s2DropReportEventKey(event));
  }
  window.openFFWSGlobalNoteDropReport = (stage, day, drop) => openS2StatsReportFromNotes('drop', stage, day, drop);
  window.openFFWSGlobalNoteDayReport = (stage, day) => openS2StatsReportFromNotes('day', stage, day, 0);
  window.setFFWSGlobalCompareFilter = (key, value) => { state.compareFilters[key] = String(value); if (key === 'stage') { state.compareFilters.day = 'all'; state.compareFilters.map = 'all'; } renderCompare(); };
  window.toggleFFWSGlobalCompareMulti = key => {
    document.querySelectorAll('.ffws-global-multi-menu').forEach(menu => { if (menu.id !== `ffws-global-compare-multi-${key}`) menu.hidden = true; });
    const menu = document.getElementById(`ffws-global-compare-multi-${key}`);
    if (menu) menu.hidden = !menu.hidden;
  };
  window.clearFFWSGlobalCompareMulti = key => { if (Array.isArray(state.compareFilters[key])) state.compareFilters[key] = []; renderCompare(); };
  window.setFFWSGlobalCompareMulti = (key, value, checked) => {
    if (!Array.isArray(state.compareFilters[key])) return;
    const selected = new Set(state.compareFilters[key]);
    checked ? selected.add(String(value)) : selected.delete(String(value));
    state.compareFilters[key] = [...selected];
    renderCompare();
  };
  window.addFFWSGlobalComparePlayer = () => {
    const rows=compareAggregate(compareFilteredEntries()),selected=new Set(Object.values(state.comparePlayers));
    const next=rows.find(row=>!selected.has(row.key));if(!next)return;
    const slot='p'+state.compareNextSlot++;state.comparePlayers[slot]=next.key;renderCompare();
    document.getElementById('ffws-global-compare-search-'+slot)?.focus();
  };
  window.removeFFWSGlobalComparePlayer = side => {
    if(Object.keys(state.comparePlayers).length<=2||!Object.hasOwn(state.comparePlayers,side))return;
    delete state.comparePlayers[side];renderCompare();
  };
  window.setFFWSGlobalComparePlayer = (side, value) => {
    if(!Object.hasOwn(state.comparePlayers,side))return;
    if(Object.entries(state.comparePlayers).some(([slot,key])=>slot!==side&&key===String(value)))return;
    state.comparePlayers[side]=String(value);renderCompare();
  };
  window.openFFWSGlobalComparePicker = side => {
    document.querySelectorAll('.ffws-global-compare-picker-menu').forEach(menu => { menu.hidden = menu.id !== `ffws-global-compare-picker-${side}`; });
    const menu = document.getElementById(`ffws-global-compare-picker-${side}`);
    if (menu) menu.hidden = false;
    window.filterFFWSGlobalComparePicker(side, '');
  };
  window.filterFFWSGlobalComparePicker = (side, term) => {
    const menu = document.getElementById(`ffws-global-compare-picker-${side}`);
    if (!menu) return;
    menu.hidden = false;
    const query = normalize(term);
    let visible = 0;
    menu.querySelectorAll('.ffws-global-compare-picker-option').forEach(option => {
      const match = !query || normalize(option.dataset.compareSearch).includes(query);
      option.hidden = !match;
      if (match) visible += 1;
    });
    const empty = menu.querySelector('.ffws-global-compare-picker-empty');
    if (empty) empty.hidden = visible > 0;
  };
  window.chooseFFWSGlobalComparePlayer = (side, value) => {
    window.setFFWSGlobalComparePlayer(side,value);
  };
  window.handleFFWSGlobalComparePickerKey = (event, side) => {
    const menu = document.getElementById(`ffws-global-compare-picker-${side}`);
    if (!menu) return;
    if (event.key === 'Escape') { menu.hidden = true; event.currentTarget.blur(); return; }
    if (event.key === 'Enter') {
      const first = [...menu.querySelectorAll('.ffws-global-compare-picker-option')].find(option => !option.hidden);
      if (first) { event.preventDefault(); first.click(); }
    }
  };
  document.addEventListener('click', event => {
    if (!event.target.closest('.ffws-global-multi')) {
      document.querySelectorAll('.ffws-global-multi-menu').forEach(menu => { menu.hidden = true; });
      document.querySelectorAll('.ffws-global-stage-multi > button[aria-expanded="true"]').forEach(button => button.setAttribute('aria-expanded', 'false'));
      state.notesOpenMulti = '';
      state.stageOpenMulti = '';
    }
    if (!event.target.closest('.ffws-global-compare-picker')) document.querySelectorAll('.ffws-global-compare-picker-menu').forEach(menu => { menu.hidden = true; });
  });

  window.addEventListener('scroll', () => window.updateGlobalStatsBackTopVisibility?.(), { passive: true });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (!document.getElementById('ffws-global-drop-report-modal')?.hidden) closeFFWSGlobalDropReport();
    if (state.stageOpenMulti) {
      const [stageKey, type] = state.stageOpenMulti.split(':');
      const button = document.querySelector(`[aria-controls="ffws-global-stage-multi-${stageKey}-${type}"]`);
      window.toggleFFWSGlobalStageMulti(stageKey, type);
      button?.focus();
    }
  });

  function wrapNavigate() {
    const original = window.navigate;
    if (typeof original !== 'function' || original.__ffwsGlobalWrapped) return false;
    const wrapped = function(pageId) {
      const result = original.apply(this, arguments);
      activate(String(pageId || ''));
      return result;
    };
    wrapped.__ffwsGlobalWrapped = true;
    window.navigate = wrapped;
    return true;
  }

  window.CFFGlobalCompare={
    snapshot(){const rows=compareAggregate(compareFilteredEntries());return {version:1,tournament:'ffws-global-2026',filters:{...state.compareFilters,roles:[...state.compareFilters.roles]},players:Object.values(state.comparePlayers).map(key=>rows.find(row=>row.key===key)).filter(Boolean).map(({key,name,team})=>({key,name,team}))};},
    async save(){try{if(!window.CFF_ACCOUNT)return alert('A área pessoal está carregando. Tente novamente em instantes.');await window.CFF_ACCOUNT.saveComparison(this.snapshot());}catch(error){window.CFF_ACCOUNT?.toast('Não foi possível salvar a comparação. Tente novamente.');}},
    async favorite(key,kind){const row=compareAggregate(compareFilteredEntries()).find(row=>row.key===key);if(!row)return;try{if(!window.CFF_ACCOUNT)return alert('A área pessoal está carregando.');await window.CFF_ACCOUNT.saveFavorite(kind,kind==='team'?row.team:row.name,kind==='team'?'':row.team);}catch(error){window.CFF_ACCOUNT?.toast('Não foi possível salvar o favorito.');}},
    async restore(snapshot){
      if(!snapshot||snapshot.version!==1||!Array.isArray(snapshot.players)||snapshot.players.length<2||snapshot.players.length>100)return;
      await loadData();await loadPlayersData();const f=snapshot.filters||{};
      state.compareFilters={stage:['classificatoria','segundaFase','lastChance','final','geral'].includes(f.stage)?f.stage:'classificatoria',roles:Array.isArray(f.roles)?f.roles.filter(x=>['RUSH','SUP','GRAN','3'].includes(x)):[],day:String(f.day||'all').slice(0,10),map:String(f.map||'all').slice(0,40)};
      state.comparePlayers=Object.fromEntries(snapshot.players.map((row,index)=>['p'+(index+1),String(row.key||'').slice(0,200)]));state.compareNextSlot=snapshot.players.length+1;renderCompare();
    }
  };
  function restoreAccountCompare(){
    if(!document.getElementById('ffws-global-2026-comparar')?.classList.contains('active'))return;
    try{const raw=sessionStorage.getItem('cff_global_2026_compare_restore');if(raw){sessionStorage.removeItem('cff_global_2026_compare_restore');state.compareAccountPreferenceApplied=true;window.CFFGlobalCompare.restore(JSON.parse(raw)).catch(()=>window.CFF_ACCOUNT?.toast('Não foi possível abrir esta comparação. Tente novamente.'));}else if(!state.compareAccountPreferenceApplied&&window.CFF_ACCOUNT?.preferences.stage){state.compareAccountPreferenceApplied=true;state.compareFilters.stage=window.CFF_ACCOUNT.preferences.stage;renderCompare();}}catch(_){}
  }
  window.addEventListener('cff:account-preferences',restoreAccountCompare);

  function readGlobalStatsLinkFilters() {
    const query=new URLSearchParams(location.search);
    if (![...query.keys()].some(key=>key==='statsStage'||key==='statsDays'||key==='statsMaps')) return;
    const rawStage=query.get('statsStage');
    if (['classificatoria','segundaFase','lastChance','final','geral'].includes(rawStage)) {
      state.statsFilters.stage=rawStage;
      state.statsInitialStageSet=true;
    }
    const split=(value,limit,maxLength)=>String(value||'').split(',').map(part=>part.trim()).filter(x=>x&&x.length<=maxLength).slice(0,limit);
    state.statsFilters.days=split(query.get('statsDays'),8,2).filter(day=>/^\d{1,2}$/.test(day)&&Number(day)>0&&Number(day)<=15);
    state.statsFilters.maps=split(query.get('statsMaps'),8,38);
  }
  function init() {
    readGlobalStatsLinkFilters();
    wrapNavigate();
    const hash = window.CFF_SEASON_ROUTES?.pageFromLocation() || String(location.hash || '').replace(/^#/, '');
    if (PAGE_IDS.has(hash)) {activate(hash);if(hash==='ffws-global-2026-comparar')loadData().then(loadPlayersData).then(restoreAccountCompare).catch(()=>{});}
    // Observe somente a troca de página da própria S2.
    // Antes o observer ficava no body inteiro e qualquer mudança de classe
    // (menu, busca, widgets etc.) podia reativar/renderizar a Stats e destruir
    // um Relatório de Quedas que estivesse aberto.
    let observedActivePage = document.querySelector(`.page.active[id^="${PAGE_PREFIX}"]`)?.id || '';
    const observer = new MutationObserver(mutations => {
      let nextActivePage = '';
      for (const mutation of mutations) {
        const target = mutation.target;
        if (!(target instanceof Element)) continue;
        if (!PAGE_IDS.has(target.id) || !target.classList.contains('active')) continue;
        nextActivePage = target.id;
        break;
      }
      if (!nextActivePage || nextActivePage === observedActivePage) return;
      observedActivePage = nextActivePage;
      activate(nextActivePage);
    });
    document.querySelectorAll(`.page[id^="${PAGE_PREFIX}"]`).forEach(page => {
      observer.observe(page, { attributes: true, attributeFilter: ['class'] });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();





