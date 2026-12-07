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

  function render() {
    const p = Store.profile, o = Store.overall();
    const app_ = Store.applicableReqs();
    const shall = app_.filter(r => r.level === 'shall');
    const blockers = shall.filter(r => Store.status(r.id) !== 'met');
    const recs = app_.filter(r => r.level === 'should' && Store.status(r.id) !== 'met');
    const order = s => Store.STATUS[s].rank;
    blockers.sort((a, b) => order(Store.status(a.id)) - order(Store.status(b.id)));
    recs.sort((a, b) => order(Store.status(a.id)) - order(Store.status(b.id)));
    const shallMet = shall.length - blockers.length;
    const docs = Store.state.docs;

    app.innerHTML = `<div class="wrap page report">
      <div class="page-head">
        <div><span class="kicker">${icon('chart')} Readiness report</span><h1>${esc(p.org)}</h1>
          <p class="muted">${esc(KB.standard.name)} · ${esc(KB.standard.edition)} · reference date ${Engine.fmtDate(new Date(p.refDate + 'T00:00:00Z'))} · generated ${UI.fmtTime(Date.now())}</p></div>
        <div class="head-actions no-print"><button class="btn ghost" id="json">${icon('download')} Export JSON</button><button class="btn primary" id="print">${icon('printer')} Print / save PDF</button></div>
      </div>

      <div class="verdict ${blockers.length ? 'no' : 'yes'}">${icon(blockers.length ? 'alert' : 'shield')}<div>
        <b>${blockers.length ? `Not ready for certification yet: ${blockers.length} mandatory requirement${blockers.length > 1 ? 's' : ''} outstanding` : 'Ready to approach a certification body'}</b>
        <span>${blockers.length ? 'The Cyber Essentials mark requires every applicable “shall” requirement to be met (§4.6). Recommendations do not block certification.' : 'Every applicable mandatory requirement is met. Keep evidence current: the certificate is valid for two years.'}</span></div></div>

      <div class="kpis">
        <div class="kpi"><span>Requirements met</span><b>${o.counts.met}<small> / ${o.total}</small></b><em>${o.pct}% of applicable</em></div>
        <div class="kpi"><span>Mandatory met</span><b>${shallMet}<small> / ${shall.length}</small></b><em>${blockers.length} blocking</em></div>
        <div class="kpi"><span>Open findings</span><b>${o.counts.gap + o.counts.partial}</b><em>${o.counts.gap} gaps · ${o.counts.partial} partial</em></div>
        <div class="kpi"><span>Evidence verified</span><b>${docs.length}</b><em>${docs.reduce((n, d) => n + d.checks.length, 0)} automated checks</em></div>
      </div>

      <section class="card">
        <div class="card-h"><h3>Status by domain</h3>
          <div class="legend">${UI.BAR_ORDER.map(k => `<span><i class="sw st-${k}"></i>${icon(Store.STATUS[k].icon)}${Store.STATUS[k].label}</span>`).join('')}</div></div>
        <div class="tbl-wrap"><table class="dtable"><thead><tr><th>Domain</th><th class="bar-col">Requirements</th><th>Met</th><th>Mandatory met</th></tr></thead><tbody>
          ${KB.domains.map(d => { const s = Store.domainStats(d.id); return `<tr><td><a href="#/library/${d.id}">${icon(d.icon)} ${esc(d.name)}</a></td><td class="bar-col">${UI.stackBar(s.counts, s.total, d.name)}</td><td class="num">${s.counts.met}/${s.total}</td><td class="num ${s.shallMet < s.shallTotal ? 'bad' : 'good'}">${s.shallMet}/${s.shallTotal}</td></tr>`; }).join('')}
        </tbody></table></div>
      </section>

      <section class="card">
        <div class="card-h"><h3>${icon('alert')} Certification blockers <span class="count">${blockers.length}</span></h3><span class="muted small">Mandatory requirements not yet met</span></div>
        ${blockers.length ? findingsTable(blockers) : `<p class="allgood pad">${icon('check')} None. All mandatory requirements are met.</p>`}
      </section>

      <section class="card">
        <div class="card-h"><h3>${icon('info')} Recommendations <span class="count">${recs.length}</span></h3><span class="muted small">Good practice, not blocking</span></div>
        ${recs.length ? findingsTable(recs) : `<p class="allgood pad">${icon('check')} All recommendations met.</p>`}
      </section>

      <section class="card">
        <div class="card-h"><h3>${icon('layers')} Evidence index</h3><a class="btn sm ghost no-print" href="#/verify">${icon('upload')} Add evidence</a></div>
        ${docs.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>File</th><th>Detected type</th><th>Method</th><th>Checks</th><th>Requirements</th></tr></thead><tbody>
          ${docs.map(d => { const pass = d.checks.filter(c => c.r === 'pass').length; return `<tr><td><a href="#/verify/${d.id}">${esc(d.name)}</a></td><td>${esc(UI.docTypeName(d))}${d.typeId ? ` <span class="muted small">${d.conf}%</span>` : ''}</td><td class="small">${esc(d.method)}</td><td class="nowrap"><span class="good">${pass} pass</span> · <span class="${d.checks.length - pass ? 'bad' : 'muted'}">${d.checks.length - pass} issues</span></td><td class="small">${[...new Set(d.checks.map(c => c.req))].join(', ')}</td></tr>`; }).join('')}
        </tbody></table></div>` : '<p class="muted small pad">No evidence uploaded yet.</p>'}
      </section>

      <p class="muted small method">Method: requirement status combines automated checks on uploaded evidence (pass / partial / fail / unclear), cross-document comparisons, and answers recorded by the guided assistant. The most recent input wins. This is a readiness aid, not a certification decision; certification bodies apply professional judgement (§4.6).</p>
    </div>`;

    app.querySelector('#print').onclick = () => window.print();
    app.querySelector('#json').onclick = () => {
      const out = { organisation: p, standard: KB.standard, generated: new Date().toISOString(),
        requirements: KB.requirements.map(r => ({ id: r.id, clause: r.clause, level: r.level, title: r.title, status: Store.status(r.id), answer: Store.state.answers[r.id] || null,
          evidence: Store.checksFor(r.id).map(c => ({ result: c.r, check: c.label, detail: c.msg, source: c.docName })) })),
        evidence: docs.map(d => ({ name: d.name, type: d.typeId, confidence: d.conf, method: d.method, fields: d.fields.map(f => ({ field: f.label, value: f.value, source: f.snippet })) })) };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }));
      a.download = 'readiness-report.json'; a.click();
    };
  }

  function findingsTable(list) {
    return `<div class="tbl-wrap"><table class="tbl findings"><thead><tr><th>ID</th><th>Requirement</th><th>Status</th><th>Evidence / notes</th><th>Remediation</th></tr></thead><tbody>
      ${list.map(r => `<tr><td><span class="req-id">${r.id}</span><div class="muted small nowrap">${esc(r.clause)}</div></td><td><b>${esc(r.title)}</b><div class="muted small">${esc(UI.domain(r.d).name)}</div></td><td>${UI.statusPill(Store.status(r.id), true)}</td><td class="small">${evidenceFor(r)}</td><td class="small">${esc(r.fix)}</td></tr>`).join('')}
    </tbody></table></div>`;
  }

  render();
  return Store.subscribe(render);
};
