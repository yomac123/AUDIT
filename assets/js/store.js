/* =====================================================================
   Store: organisation profile, uploaded evidence, assistant answers.
   Requirement status is derived (evidence checks + answers), never stored.
   ===================================================================== */
window.Store = (function () {
  const KEY = 'auditpilot.state.v1';

  const DEMO_PROFILE = {
    org: 'Harbourline Telecom Pte. Ltd.',
    sector: 'Telecommunications',
    size: '250–1,000 employees',
    cloud: true, byod: false, pd: true, ai: true, ot: false,
    refDate: '2026-12-07',
    scoped: false,
  };

  const STATUS = {
    met:     { label: 'Met',              cls: 'met',     icon: 'check',  rank: 6 },
    partial: { label: 'Partially met',    cls: 'partial', icon: 'half',   rank: 2 },
    gap:     { label: 'Gap',              cls: 'gap',     icon: 'x',      rank: 1 },
    review:  { label: 'Needs review',     cls: 'review',  icon: 'eye',    rank: 3 },
    pending: { label: 'Evidence pending', cls: 'pending', icon: 'clock',  rank: 4 },
    todo:    { label: 'Not started',      cls: 'todo',    icon: 'dot',    rank: 5 },
    na:      { label: 'Not applicable',   cls: 'na',      icon: 'minus',  rank: 7 },
  };

  function fresh() { return { v: 1, profile: Object.assign({}, DEMO_PROFILE), docs: [], answers: {}, chat: null }; }
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1) return s; } catch (e) { /* ignore */ }
    return null;
  }
  let state = load() || fresh();
  const subs = new Set();
  let saveTimer = null;
  function emit() { subs.forEach(f => { try { f(); } catch (e) { console.error(e); } }); }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(KEY, JSON.stringify(state)); }
      catch (e) { // storage full: drop thumbnails/text of old docs and retry
        state.docs.forEach((d, i) => { if (i < state.docs.length - 3) { d.thumb = null; } });
        try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e2) { console.warn('Could not persist state', e2); }
      }
    }, 120);
    emit();
  }

  const reqById = Object.fromEntries(KB.requirements.map(r => [r.id, r]));
  const ref = () => new Date(state.profile.refDate + 'T00:00:00Z');
  const ctx = () => ({ profile: state.profile, ref: ref() });

  function applicable(req) { return !req.when || !!state.profile[req.when]; }
  function applicableReqs(domainId) { return KB.requirements.filter(r => (!domainId || r.d === domainId) && applicable(r)); }

  // all check results (doc checks + cross-document checks), with superseding applied
  function evidenceChecks() {
    const list = [];
    for (const d of state.docs) for (const c of (d.checks || [])) list.push(Object.assign({}, c, { doc: d.id, docName: d.name, at: d.at }));
    const cross = Engine.crossChecks(state.docs, ctx());
    const latestAt = state.docs.reduce((m, d) => Math.max(m, d.at), 0);
    for (const x of cross) {
      if (!x.supersede) continue;
      for (let i = list.length - 1; i >= 0; i--) if (list[i].key === x.supersede) list.splice(i, 1);
      list.push(Object.assign({}, x, { doc: 'cross', docName: 'Cross-document check', at: latestAt, cross: true }));
    }
    return { list, cross };
  }
  let cache = null;
  function checks() { if (!cache) cache = evidenceChecks(); return cache; }
  subs.add(() => { cache = null; });

  function checksFor(reqId) { return checks().list.filter(c => c.req === reqId); }

  function aggregate(rs) {
    if (!rs.length) return null;
    const has = r => rs.includes(r);
    if (has('fail')) return (has('pass') || has('warn')) ? 'partial' : 'gap';
    if (has('warn')) return 'partial';
    if (has('unknown')) return 'review';
    return 'met';
  }

  function status(reqId) {
    const req = reqById[reqId];
    if (!req) return 'todo';
    if (!applicable(req)) return 'na';
    const a = state.answers[reqId];
    const ev = checksFor(reqId);
    const evAt = ev.reduce((m, c) => Math.max(m, c.at || 0), 0);
    if (a && (!ev.length || a.at >= evAt)) return a.status;
    if (ev.length) return aggregate(ev.map(c => c.r));
    return 'todo';
  }

  function domainStats(domainId) {
    const reqs = applicableReqs(domainId);
    const counts = { met: 0, partial: 0, gap: 0, review: 0, pending: 0, todo: 0 };
    for (const r of reqs) { const s = status(r.id); counts[s] = (counts[s] || 0) + 1; }
    const shall = reqs.filter(r => r.level === 'shall');
    return {
      total: reqs.length, counts,
      shallTotal: shall.length,
      shallMet: shall.filter(r => status(r.id) === 'met').length,
      done: reqs.length - counts.todo,
      pct: reqs.length ? Math.round((counts.met / reqs.length) * 100) : 0,
    };
  }
  function overall() {
    const s = domainStats(null);
    const na = KB.requirements.length - s.total;
    return Object.assign(s, { na, evidence: state.docs.length });
  }

  return {
    STATUS, DEMO_PROFILE,
    get state() { return state; },
    get profile() { return state.profile; },
    ctx, applicable, applicableReqs, status, checksFor, checks, domainStats, overall, reqById,
    subscribe(f) { subs.add(f); return () => subs.delete(f); },
    setProfile(p) {
      Object.assign(state.profile, p);
      // re-evaluate evidence (applicability or reference date may have changed)
      state.docs.forEach(d => Engine.reEvaluate(d, ctx()));
      save();
    },
    // a file with the same name replaces the earlier version (keeps its id so chat cards still link to it)
    addDoc(d) {
      const old = state.docs.find(x => x.name === d.name);
      if (old) { d.id = old.id; state.docs = state.docs.filter(x => x !== old); }
      state.docs.push(d); save();
    },
    removeDoc(id) { state.docs = state.docs.filter(d => d.id !== id); save(); },
    retypeDoc(id, typeId) {
      const d = state.docs.find(x => x.id === id); if (!d) return;
      d.typeId = typeId || null; d.conf = typeId ? 100 : 0;
      if (typeId) Engine.reEvaluate(d, ctx());
      else { d.fields = []; d.checks = (d.checks || []).filter(c => /\/kw$/.test(c.key)); }   // keep only keyword matches
      d.at = Date.now(); save();
    },
    answer(reqId, status, note, source) {
      state.answers[reqId] = { status, note: note || '', source: source || 'assistant', at: Date.now() };
      save();
    },
    clearAnswer(reqId) { delete state.answers[reqId]; save(); },
    saveChat(c) { state.chat = c; save(); },
    reset() { state = fresh(); localStorage.removeItem(KEY); save(); },
  };
})();
