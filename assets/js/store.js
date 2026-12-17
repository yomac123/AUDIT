/* =====================================================================
   Store: organisation profile, uploaded evidence, assistant answers.
   Requirement status is derived (evidence checks + answers), never stored.
   ===================================================================== */
window.Store = (function () {
  const KEY = 'auditpilot.state.v1';

  // Two starting profiles. kind: 'roleplay' = the project's role-play company and its certification scope;
  // 'demo' = the fictional company the sample evidence belongs to. A profile the user types in has no kind.
  const ROLEPLAY_SCOPE = [
    'Cybersecurity services and solutions within the School of Information Security, encompassing the following:',
    '• Provision of information security consultancy and implementation.',
    '• Provision of licensed cybersecurity services - Penetration testing.',
    '• Provision of security assessments and testing, solution design and implementation, and advisory services.',
    'These services are supported by the people, processes and technologies necessary to ensure effective service delivery.',
  ].join('\n');
  const PROFILES = {
    roleplay: {
      kind: 'roleplay',
      org: 'School of Information Security',
      sector: 'Cybersecurity services (role-play)',
      size: '50–250 employees',
      scope: ROLEPLAY_SCOPE,
      cloud: true, byod: false, pd: true, ai: true, ot: false, dev: true,
      target: 'promoter',      // 'ce' = Cyber Essentials; 'supporter' | 'practitioner' | 'promoter' = Cyber Trust tier
      refDate: '2026-12-07',
      scoped: false,
    },
    demo: {
      kind: 'demo',
      org: 'Harbourline Telecom Pte. Ltd.',
      sector: 'Telecommunications',
      size: '250–1,000 employees',
      scope: 'The whole organisation: head office, retail outlets and network operations, with their staff, endpoints, servers, network devices and cloud services.',
      cloud: true, byod: false, pd: true, ai: true, ot: false, dev: true,
      target: 'ce',
      refDate: '2026-12-07',
      scoped: false,
    },
  };
  const DEMO_PROFILE = PROFILES.roleplay;   // what a first visit starts with

  const STATUS = {
    met:     { label: 'Met',              cls: 'met',     icon: 'check',  rank: 6 },
    partial: { label: 'Partially met',    cls: 'partial', icon: 'half',   rank: 2 },
    gap:     { label: 'Gap',              cls: 'gap',     icon: 'x',      rank: 1 },
    review:  { label: 'Needs review',     cls: 'review',  icon: 'eye',    rank: 3 },
    pending: { label: 'Evidence pending', cls: 'pending', icon: 'clock',  rank: 4 },
    todo:    { label: 'Not started',      cls: 'todo',    icon: 'dot',    rank: 5 },
    na:      { label: 'Not applicable',   cls: 'na',      icon: 'minus',  rank: 7 },
  };

  // plan: the health plan's settings (prepared by, start date, notes) and per-item owner / due date
  function fresh() { return { v: 1, profile: Object.assign({}, DEMO_PROFILE), docs: [], answers: {}, chat: null, plan: {} }; }
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.v === 1) {
        s.profile = Object.assign({ target: 'ce', dev: true }, s.profile);   // saved before tiers existed
        if (!s.profile.kind && s.profile.org === PROFILES.demo.org) s.profile = Object.assign({ kind: 'demo', scope: PROFILES.demo.scope }, s.profile);   // saved before the role-play profile
        s.plan = s.plan || {}; return s;
      }
    } catch (e) { /* ignore */ }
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

  /* ------------------- certification target (CE or Cyber Trust tier) ------------------- */
  const target = () => KB.target(state.profile);
  const isTrust = () => target().rank > 0;
  // in the selected target and the profile's scope (cloud, BYOD, …)
  function applicable(req) { return KB.applies(req, state.profile); }
  function applicableReqs(domainId) { return KB.requirements.filter(r => (!domainId || r.d === domainId) && applicable(r)); }
  const activeDomains = () => KB.domains.filter(d => KB.domainInTarget(d, state.profile));
  // must be met to certify at the selected target:
  //  - Cyber Essentials: every "shall" (§4.6)
  //  - Cyber Trust: tier statements, CE "shall" items (B.x.1) and, from Practitioner, CE "should" items (B.x.2)
  function mandatory(req) {
    if (req.tier || req.level === 'shall') return true;
    return target().rank >= 2 && KB.ceSecs(req).length > 0;
  }
  // Cyber Trust allows "Not applicable" with a justification (§4.9.3); Cyber Essentials uses the scope questions instead
  const canNA = req => !!req.tier;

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
    const all = applicableReqs(domainId);
    const reqs = all.filter(r => status(r.id) !== 'na');   // answered "Not applicable" (Cyber Trust)
    const counts = { met: 0, partial: 0, gap: 0, review: 0, pending: 0, todo: 0 };
    for (const r of reqs) { const s = status(r.id); counts[s] = (counts[s] || 0) + 1; }
    const shall = reqs.filter(mandatory);
    return {
      total: reqs.length, counts, naAnswered: all.length - reqs.length,
      shallTotal: shall.length,
      shallMet: shall.filter(r => status(r.id) === 'met').length,
      done: reqs.length - counts.todo,
      pct: reqs.length ? Math.round((counts.met / reqs.length) * 100) : 0,
    };
  }
  function overall() {
    const s = domainStats(null);
    const na = KB.requirements.filter(r => KB.inTarget(r, state.profile)).length - s.total;
    return Object.assign(s, { na, evidence: state.docs.length });
  }

  /* --------------------- Cyber Trust tier verdict (§4.9.3) --------------------- */
  const ANS = { met: 'yes', na: 'na', gap: 'no', partial: 'no', review: 'open', pending: 'open', todo: 'open' };
  // a preparedness statement: Yes / No / N/A / open, from its requirement or (B.x.1, B.x.2) its Cyber Essentials items
  function stmtResult(st) {
    if (st.req) { const s = status(st.req); return { ans: ANS[s], status: s, reqs: [reqById[st.req]] }; }
    const reqs = KB.requirements.filter(r => !r.tier && r.level === st.ce.level && KB.ceSecs(r).some(x => st.ce.secs.includes(x)) && applicable(r));
    const sts = reqs.map(r => status(r.id)).filter(x => x !== 'na');
    if (!sts.length) return { ans: 'na', status: 'na', reqs };
    const has = x => sts.includes(x);
    if (sts.every(x => x === 'met')) return { ans: 'yes', status: 'met', reqs };
    if (has('gap') || has('partial')) return { ans: 'no', status: sts.every(x => x === 'gap') ? 'gap' : 'partial', reqs };
    return { ans: 'open', status: has('review') ? 'review' : has('pending') ? 'pending' : 'todo', reqs };
  }
  function tierVerdict(tierId) {
    const t = KB.targets.find(x => x.id === tierId);
    const stmts = KB.trust.filter(s => KB.RANK[s.tier] <= t.rank).map(s => Object.assign({}, s, stmtResult(s)));
    const n = stmts.length, c = { yes: 0, no: 0, na: 0, open: 0 };
    stmts.forEach(s => { c[s.ans]++; });
    const pct = k => n ? Math.round((c[k] / n) * 1000) / 10 : 0;
    let verdict;
    if (t.rank === 1) verdict = c.yes === n ? 'pass' : (c.no || c.na) ? 'fail' : 'open';   // Supporter: 100% Yes
    else if (c.no || c.na / n >= 0.2) verdict = 'fail';                                     // any No, or N/A of 20% or more
    else if (c.open) verdict = 'open';
    else verdict = c.yes / n >= 0.8 ? 'pass' : 'fail';
    return { tier: t, stmts, n, counts: c, pctYes: pct('yes'), pctNa: pct('na'), verdict };
  }
  // highest Cyber Trust tier, up to the selected target, whose rule is satisfied
  function achievedTier() {
    let best = null;
    for (const t of KB.targets) if (t.rank > 0 && t.rank <= target().rank && tierVerdict(t.id).verdict === 'pass') best = t;
    return best;
  }

  return {
    STATUS, DEMO_PROFILE, PROFILES,
    get state() { return state; },
    get profile() { return state.profile; },
    get plan() { return state.plan; },
    ctx, applicable, applicableReqs, status, checksFor, checks, domainStats, overall, reqById,
    target, isTrust, activeDomains, mandatory, canNA, stmtResult, tierVerdict, achievedTier,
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
    setPlan(patch) { state.plan = Object.assign({}, state.plan, patch); save(); },
    setPlanItem(id, patch) {
      const items = Object.assign({}, state.plan.items);
      items[id] = Object.assign({}, items[id], patch);
      state.plan = Object.assign({}, state.plan, { items }); save();
    },
    reset() { state = fresh(); localStorage.removeItem(KEY); save(); },
  };
})();
