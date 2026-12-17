/* Readiness report */
window.Views = window.Views || {};
Views.report = function (app) {
  const { icon, esc } = UI;

  function evidenceFor(r) {
    const ev = Store.checksFor(r.id);
    const a = Store.state.answers[r.id];
    const bits = [];
    if (a && a.at >= ev.reduce((m, c) => Math.max(m, c.at || 0), 0)) bits.push(`<span class="ans">${icon('chat')} ${esc(a.note || Store.STATUS[a.status].label)}</span>`);
    const worst = ev.find(c => c.r === 'fail') || ev.find(c => c.r === 'warn') || ev.find(c => c.r === 'unknown') || ev[0];
    if (worst) bits.push(`<span class="evm">${UI.resultIcon(worst.r)} ${esc(worst.msg)} <em>${esc(worst.docName || '')}</em></span>`);
    return bits.join('') || '<span class="muted">No evidence or answer yet</span>';
  }

  const ANS = { yes: 'Yes', no: 'No', na: 'N/A', open: 'Open' };
  const pctTxt = v => (Math.round(v * 10) / 10).toString().replace(/\.0$/, '') + '%';

  // Cyber Trust: verdict per §4.9.3, from the preparedness statements of every tier up to the target
  function trustVerdict(T, v) {
    const c = v.counts;
    const head = v.verdict === 'pass' ? `Meets the Cyber Trust ${T.tier} tier rule`
      : v.verdict === 'open' ? `Assessment not finished: ${c.open} of ${v.n} statements still open`
      : `Not ready for ${T.tier} yet: ${c.no ? `${c.no} statement${c.no > 1 ? 's' : ''} answered “No”` : ''}${c.no && (T.rank === 1 ? c.na : v.pctNa >= 20) ? ' and ' : ''}${T.rank === 1 && c.na ? `${c.na} answered “Not applicable”` : T.rank > 1 && v.pctNa >= 20 ? `${pctTxt(v.pctNa)} “Not applicable”` : ''}`;
    const rule = T.rank === 1 ? 'Supporter requires every preparedness statement to be answered “Yes” (100%, §4.9.3).'
      : `${T.tier} counts the statements of tiers 1–${T.rank} together: no “No” answers, fewer than 20% “Not applicable” and at least 80% “Yes” (§4.9.3).`;
    const got = Store.achievedTier();
    return `<div class="verdict ${v.verdict === 'pass' ? 'yes' : v.verdict === 'open' ? 'wait' : 'no'}">${icon(v.verdict === 'pass' ? 'shield' : v.verdict === 'open' ? 'clock' : 'alert')}<div>
      <b>${head}</b>
      <span>${rule}${got && got.id !== T.id ? ` The rule for <b>${esc(got.tier)}</b> is already met.` : ''} ${v.verdict === 'pass' ? 'The certificate is valid for 3 years, with a yearly surveillance audit.' : ''}</span></div></div>`;
  }

  function tierScorecard(T) {
    const tiers = KB.targets.filter(t => t.rank > 0 && t.rank <= T.rank);
    return `<section class="card">
      <div class="card-h"><h3>${icon('award')} Cyber Trust tier scorecard</h3><span class="muted small">Statements are cumulative: each tier includes the tiers below it</span></div>
      <div class="tbl-wrap"><table class="tbl tiers"><thead><tr><th>Tier</th><th class="num">Statements</th><th class="num">Yes</th><th class="num">No</th><th class="num">N/A</th><th class="num">Open</th><th>Rule</th><th>Result</th></tr></thead><tbody>
      ${tiers.map(t => { const v = Store.tierVerdict(t.id), c = v.counts;
        const rule = t.rank === 1 ? `All Yes (now ${pctTxt(v.pctYes)})` : `No “No” · N/A under 20% (now ${pctTxt(v.pctNa)}) · Yes at least 80% (now ${pctTxt(v.pctYes)})`;
        const res = v.verdict === 'pass' ? `<span class="pill st-met sm">${icon('check')}Met</span>` : v.verdict === 'open' ? `<span class="pill st-todo sm">${icon('clock')}In progress</span>` : `<span class="pill st-gap sm">${icon('x')}Not met</span>`;
        return `<tr><td>${UI.tierTag(t.id)}</td><td class="num">${v.n}</td><td class="num">${c.yes}</td><td class="num ${c.no ? 'bad' : ''}">${c.no}</td><td class="num">${c.na}</td><td class="num">${c.open}</td><td class="small">${rule}</td><td>${res}</td></tr>`; }).join('')}
      </tbody></table></div>
    </section>`;
  }

  function statementList(T, v) {
    const order = { no: 0, open: 1, na: 2, yes: 3 };
    const list = v.stmts.slice().sort((a, b) => order[a.ans] - order[b.ans]);
    return `<section class="card">
      <div class="card-h"><h3>${icon('clipboard')} Preparedness statements <span class="count">${v.n}</span></h3><span class="muted small">Annex B statements for ${esc(T.tier)}, worst first</span></div>
      <div class="tbl-wrap"><table class="tbl stmts"><thead><tr><th>Statement</th><th>Tier</th><th>What it asks</th><th>Answer</th><th>Based on</th></tr></thead><tbody>
      ${list.map(s => `<tr><td class="nowrap"><b>${s.id}</b><div class="muted small">${esc(UI.domain(s.d).short || UI.domain(s.d).name)}</div></td><td>${UI.tierTag(s.tier)}</td><td>${esc(s.title)}</td>
        <td><span class="ans-tag a-${s.ans}">${ANS[s.ans]}</span></td>
        <td class="small">${s.req ? `${s.req} · ${UI.statusPill(s.status, true)}` : s.reqs.map(r => `<span class="nowrap" title="${esc(r.title)}">${r.id} ${UI.resultIcon({ met: 'pass', gap: 'fail', partial: 'warn' }[Store.status(r.id)] || 'unknown')}</span>`).join(' ')}</td></tr>`).join('')}
      </tbody></table></div>
    </section>`;
  }

  function render() {
    const p = Store.profile, o = Store.overall(), T = Store.target(), trust = T.rank > 0;
    const v = trust ? Store.tierVerdict(T.id) : null;
    const app_ = Store.applicableReqs().filter(r => Store.status(r.id) !== 'na');
    const shall = app_.filter(Store.mandatory);
    const blockers = shall.filter(r => Store.status(r.id) !== 'met');
    const recs = app_.filter(r => !Store.mandatory(r) && Store.status(r.id) !== 'met');
    const naAnswered = Store.applicableReqs().filter(r => Store.status(r.id) === 'na');
    const order = s => Store.STATUS[s].rank;
    blockers.sort((a, b) => order(Store.status(a.id)) - order(Store.status(b.id)));
    recs.sort((a, b) => order(Store.status(a.id)) - order(Store.status(b.id)));
    const shallMet = shall.length - blockers.length;
    const docs = Store.state.docs;
    const domains = Store.activeDomains();

    const ceVerdict = `<div class="verdict ${blockers.length ? 'no' : 'yes'}">${icon(blockers.length ? 'alert' : 'shield')}<div>
        <b>${blockers.length ? `Not ready for certification yet: ${blockers.length} mandatory requirement${blockers.length > 1 ? 's' : ''} outstanding` : 'Ready to approach a certification body'}</b>
        <span>${blockers.length ? 'The Cyber Essentials mark requires every applicable “shall” requirement to be met (§4.6). Recommendations do not block certification.' : 'Every applicable mandatory requirement is met. Keep evidence current: the certificate is valid for two years.'}</span></div></div>`;

    app.innerHTML = `<div class="wrap page report">
      <div class="page-head">
        <div><span class="kicker">${icon('chart')} Readiness report · ${esc(T.name)}</span><h1>${esc(p.org)}</h1>
          <p class="muted">${trust ? `CSA Cyber Trust mark · ${esc(T.edition)} · ${esc(T.tier)} tier (${T.domains} domains)${p.ot ? ' · pillars: classical cybersecurity and OT security' : ''}` : `${esc(KB.standard.name)} · ${esc(KB.standard.edition)}`} · reference date ${Engine.fmtDate(new Date(p.refDate + 'T00:00:00Z'))} · generated ${UI.fmtTime(Date.now())}</p></div>
        <div class="head-actions no-print"><a class="btn ghost" href="#/plan">${icon('clipboard')} Health plan</a><button class="btn ghost" id="json">${icon('download')} Export JSON</button><button class="btn primary" id="print">${icon('printer')} Print / save PDF</button></div>
      </div>

      ${p.scope ? `<section class="card scope-box"><span>Certification scope${p.kind === 'roleplay' ? ' (role-play)' : ''}</span><div class="scope-body">${UI.scopeHtml(p.scope)}</div></section>` : ''}

      ${trust ? trustVerdict(T, v) : ceVerdict}

      <div class="kpis">
        ${trust ? `<div class="kpi"><span>Statements “Yes”</span><b>${v.counts.yes}<small> / ${v.n}</small></b><em>${pctTxt(v.pctYes)} (needs ${T.rank === 1 ? '100%' : '≥ 80%'})</em></div>
        <div class="kpi"><span>“No” / “N/A”</span><b>${v.counts.no}<small> / ${v.counts.na}</small></b><em>N/A ${pctTxt(v.pctNa)} (${T.rank === 1 ? 'none allowed' : 'must stay < 20%'})</em></div>`
        : `<div class="kpi"><span>Requirements met</span><b>${o.counts.met}<small> / ${o.total}</small></b><em>${o.pct}% of applicable</em></div>
        <div class="kpi"><span>Mandatory met</span><b>${shallMet}<small> / ${shall.length}</small></b><em>${blockers.length} blocking</em></div>`}
        <div class="kpi"><span>Open findings</span><b>${o.counts.gap + o.counts.partial}</b><em>${o.counts.gap} gaps · ${o.counts.partial} partial</em></div>
        <div class="kpi"><span>Evidence verified</span><b>${docs.length}</b><em>${docs.reduce((n, d) => n + d.checks.length, 0)} automated checks</em></div>
      </div>

      ${trust ? tierScorecard(T) : ''}

      <section class="card">
        <div class="card-h"><h3>Status by domain</h3>
          <div class="legend">${UI.BAR_ORDER.map(k => `<span><i class="sw st-${k}"></i>${icon(Store.STATUS[k].icon)}${Store.STATUS[k].label}</span>`).join('')}</div></div>
        <div class="tbl-wrap"><table class="dtable"><thead><tr><th>Domain</th><th class="bar-col">${trust ? 'Checklist items' : 'Requirements'}</th><th>Met</th><th>Mandatory met</th></tr></thead><tbody>
          ${domains.map(d => { const s = Store.domainStats(d.id); return `<tr><td><a href="#/library/${d.id}">${icon(d.icon)} ${esc(d.name)}</a>${d.tier ? ' ' + UI.tierTag(d.tier) : ''}${trust ? `<div class="muted small">${esc(d.ct)}</div>` : ''}</td><td class="bar-col">${UI.stackBar(s.counts, s.total, d.name)}</td><td class="num">${s.counts.met}/${s.total}</td><td class="num ${s.shallMet < s.shallTotal ? 'bad' : 'good'}">${s.shallMet}/${s.shallTotal}</td></tr>`; }).join('')}
        </tbody></table></div>
      </section>

      ${trust ? statementList(T, v) : ''}

      <section class="card">
        <div class="card-h"><h3>${icon('alert')} ${trust ? 'What to fix' : 'Certification blockers'} <span class="count">${blockers.length}</span></h3><span class="muted small">${trust ? `Items behind a “No” or open statement for ${esc(T.tier)}` : 'Mandatory requirements not yet met'}</span></div>
        ${blockers.length ? findingsTable(blockers) : `<p class="allgood pad">${icon('check')} None. All mandatory ${trust ? 'items' : 'requirements'} are met.</p>`}
      </section>

      <section class="card">
        <div class="card-h"><h3>${icon('info')} Recommendations <span class="count">${recs.length}</span></h3><span class="muted small">Good practice, not blocking${trust && T.rank === 1 ? ' at Supporter (required from Practitioner)' : ''}</span></div>
        ${recs.length ? findingsTable(recs) : `<p class="allgood pad">${icon('check')} ${T.rank >= 2 ? 'None: from Practitioner, every Cyber Essentials recommendation is mandatory.' : 'All recommendations met.'}</p>`}
      </section>

      ${naAnswered.length ? `<section class="card">
        <div class="card-h"><h3>${icon('minus')} Marked not applicable <span class="count">${naAnswered.length}</span></h3><span class="muted small">The certification body validates each justification</span></div>
        ${findingsTable(naAnswered)}
      </section>` : ''}

      <section class="card">
        <div class="card-h"><h3>${icon('layers')} Evidence index</h3><a class="btn sm ghost no-print" href="#/verify">${icon('upload')} Add evidence</a></div>
        ${docs.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>File</th><th>Detected type</th><th>Method</th><th>Checks</th><th>Requirements</th></tr></thead><tbody>
          ${docs.map(d => { const pass = d.checks.filter(c => c.r === 'pass').length; return `<tr><td><a href="#/verify/${d.id}">${esc(d.name)}</a></td><td>${esc(UI.docTypeName(d))}${d.typeId ? ` <span class="muted small">${d.conf}%</span>` : ''}</td><td class="small">${esc(d.method)}</td><td class="nowrap">${d.checks.length ? `<span class="good">${pass} pass</span> · <span class="${d.checks.length - pass ? 'bad' : 'muted'}">${d.checks.length - pass} issues</span>` : '<span class="muted">Not in target</span>'}</td><td class="small">${[...new Set(d.checks.map(c => c.req))].join(', ')}</td></tr>`; }).join('')}
        </tbody></table></div>` : '<p class="muted small pad">No evidence uploaded yet.</p>'}
      </section>

      <p class="muted small method">Method: requirement status combines automated checks on uploaded evidence (pass / partial / fail / unclear), cross-document comparisons, and answers recorded by the guided assistant. The most recent input wins.${trust ? ' A Cyber Trust statement is “Yes” when its item is met, “No” when it is a gap or partly met, and open while it is unanswered or awaiting evidence; B.x.1 and B.x.2 are “Yes” only when all their Cyber Essentials items are met.' : ''} This is a readiness aid, not a certification decision; certification bodies apply professional judgement.</p>
    </div>`;

    app.querySelector('#print').onclick = () => window.print();
    app.querySelector('#json').onclick = () => {
      const out = { organisation: p, target: { id: T.id, name: T.name, rule: T.rule }, standard: trust ? { name: 'CSA Cyber Trust mark', edition: T.edition } : KB.standard, generated: new Date().toISOString(),
        tierVerdict: trust ? { verdict: v.verdict, statements: v.n, counts: v.counts, pctYes: v.pctYes, pctNa: v.pctNa,
          statementAnswers: v.stmts.map(s => ({ id: s.id, tier: s.tier, title: s.title, answer: s.ans, basedOn: s.reqs.map(r => r.id) })) } : undefined,
        requirements: KB.requirements.filter(r => KB.inTarget(r, p)).map(r => ({ id: r.id, clause: r.clause, level: r.level, tier: r.tier || undefined, mandatory: Store.mandatory(r), title: r.title, status: Store.status(r.id), answer: Store.state.answers[r.id] || null,
          evidence: Store.checksFor(r.id).map(c => ({ result: c.r, check: c.label, detail: c.msg, source: c.docName })) })),
        evidence: docs.map(d => ({ name: d.name, type: d.typeId, confidence: d.conf, method: d.method, fields: d.fields.filter(f => trust || !f.ct).map(f => ({ field: f.label, value: f.value, source: f.snippet })) })) };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }));
      a.download = `readiness-report-${T.id}.json`; a.click();
    };
  }

  function findingsTable(list) {
    return `<div class="tbl-wrap"><table class="tbl findings"><thead><tr><th>ID</th><th>Requirement</th><th>Status</th><th>Evidence / notes</th><th>Remediation</th></tr></thead><tbody>
      ${list.map(r => `<tr><td><span class="req-id">${r.id}</span><div class="muted small nowrap">${esc(r.clause)}</div>${r.tier ? UI.tierTag(r.tier) : ''}</td><td><b>${esc(r.title)}</b><div class="muted small">${esc(UI.domain(r.d).name)}</div></td><td>${UI.statusPill(Store.status(r.id), true)}</td><td class="small">${evidenceFor(r)}</td><td class="small">${esc(r.fix)}</td></tr>`).join('')}
    </tbody></table></div>`;
  }

  render();
  return Store.subscribe(render);
};
