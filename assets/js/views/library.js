/* Evidence library: what evidence each domain needs and how to retrieve it */
window.Views = window.Views || {};
Views.library = function (app, args) {
  const { icon, esc } = UI;
  let cur = (args && KB.domains.some(d => d.id === args[0])) ? args[0] : 'TA';

  function content() {
    const d = UI.domain(cur);
    const reqs = KB.requirements.filter(r => r.d === d.id);
    const items = KB.library[d.id] || [];
    const prof = Store.profile, inT = r => KB.inTarget(r, prof);
    const WHEN = { cloud: 'If cloud', byod: 'If BYOD', pd: 'If substantive personal data', ai: 'If AI tools', dev: 'If developing software' };
    const scope = r => [r.tier ? KB.TIER_NAME[r.tier] + ' and above' : r.ceOnly ? 'Cyber Essentials only' : '', r.when ? WHEN[r.when] : ''].filter(Boolean).join(' · ') || 'Always';
    const stmts = KB.trust.filter(x => x.d === d.id);
    // OT-specific version of a statement (Annex B), shown when OT is in scope under a Cyber Trust target
    const otOn = Store.isTrust() && prof.ot;
    const otNote = r => otOn && r && r.ot ? `<div class="ot-note">${icon('cpu')}<span><b>For OT:</b> ${esc(r.ot)}</span></div>` : '';
    const ANS = { yes: 'Yes', no: 'No', na: 'N/A', open: 'Open' };
    const stmtRow = x => {
      const on = Store.isTrust() && KB.RANK[x.tier] <= Store.target().rank, r = on ? Store.stmtResult(x) : null;
      return `<tr class="${on ? '' : 'dim'}"><td class="nowrap"><b>${x.id}</b></td><td>${UI.tierTag(x.tier)}</td><td>${esc(x.title)}${x.req ? ` <span class="muted small">(${x.req})</span>` : ''}</td>
        <td>${r ? `<span class="ans-tag a-${r.ans}">${ANS[r.ans]}</span>` : '<span class="muted small">Not in target</span>'}</td></tr>`;
    };
    const offNote = KB.domainInTarget(d, prof) ? '' :
      `<div class="note-bar">${icon('info')}<span>This domain is assessed from Cyber Trust ${KB.TIER_NAME[d.tier]}. Your current target is ${esc(Store.target().name)}, so it isn’t part of your assessment yet. <a href="#/" data-totargets>Change target</a></span></div>`;
    return `
      <div class="lib-head"><div class="dom-ic lg">${icon(d.icon)}</div><div><span class="kicker">${esc(d.tier ? d.ct : d.ce + ' · Cyber Trust ' + d.ct)}</span><h2>${esc(d.name)} ${d.tier ? UI.tierTag(d.tier, 'Assessed from Cyber Trust ' + KB.TIER_NAME[d.tier]) : ''}</h2><p>${esc(d.summary)}</p></div></div>
      ${offNote}
      ${otOn && reqs.some(r => r.ot) ? `<div class="note-bar">${icon('cpu')}<span>OT is in your scope, so the OT-specific version from Annex B is shown under the statements it changes. <a href="#/annexb/ot">What changes for OT</a></span></div>` : ''}
      <div class="why"><b>${icon('info')} Why auditors care</b><p>${esc(d.why)}</p></div>
      <h3 class="lib-h3">Requirements</h3>
      <div class="tbl-wrap"><table class="tbl">
        <thead><tr><th>ID</th><th>Clause</th><th>Type</th><th>Requirement</th><th>Scope</th><th>Status</th></tr></thead>
        <tbody>${reqs.map(r => `<tr class="${Store.applicable(r) ? '' : 'dim'}"><td><span class="req-id">${r.id}</span></td><td class="nowrap">${esc(r.clause)}</td><td>${UI.levelTag(r)}</td>
          <td><b>${esc(r.title)}</b><div class="muted small">${esc(r.evidence.join(' · '))}</div>${otNote(r)}</td>
          <td class="small">${esc(scope(r))}</td>
          <td>${inT(r) ? UI.statusPill(Store.status(r.id), true) : '<span class="muted small">Not in target</span>'}</td></tr>`).join('')}</tbody></table></div>
      ${stmts.length ? `<h3 class="lib-h3">Cyber Trust preparedness statements</h3>
      <p class="muted small">How the Cyber Trust mark assesses this domain (Annex B). Each statement is answered Yes, No or Not applicable. Statements B.x.1 and B.x.2 are “Yes” when all the matching Cyber Essentials requirements (B.x.1) or recommendations (B.x.2) are met.</p>
      <div class="tbl-wrap"><table class="tbl stmts"><thead><tr><th>Statement</th><th>Tier</th><th>What it asks</th><th>Answer</th></tr></thead>
        <tbody>${stmts.map(stmtRow).join('')}</tbody></table></div>` : ''}
      <h3 class="lib-h3">Evidence and how to retrieve it</h3>
      <div class="ev-lib">${items.map(it => `
        <article class="ev-item">
          <h4>${icon('file')} ${esc(it.name)}</h4>
          <p>${esc(it.what)}</p>
          <div class="ev-cols">
            <div class="ev-retrieve"><h5>How to retrieve</h5>${it.retrieve.map(s => `<div class="howto"><b>${esc(s.p)}</b><span>${esc(s.s)}</span>${s.c ? `<div class="cmd-row"><code class="cmd">${esc(s.c)}</code><button class="icon-btn sm copy" data-c="${esc(s.c)}" title="Copy command">${icon('copy')}</button></div>` : ''}</div>`).join('')}</div>
            <div class="ev-side">
              <h5>${icon('check')} What the assessor checks</h5><ul class="dots">${it.checks.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
              <h5>${icon('x')} Commonly rejected</h5><ul class="dots bad">${it.rejects.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
            </div>
          </div>
        </article>`).join('')}</div>
      <p class="muted small">Commands are read-only queries for Windows/Active Directory environments. Run them with appropriate permissions and redact personal data before sharing exports.</p>`;
  }

  function render() {
    app.innerHTML = `<div class="wrap page">
      <div class="page-head"><div><span class="kicker">${icon('book')} Research</span><h1>Evidence library</h1>
        <p class="muted">For each of the ${KB.domains.length} areas (the 9 Cyber Essentials domains, plus ${KB.domains.length - 9} that the Cyber Trust tiers add): the requirements, the evidence assessors typically accept, how to retrieve it from common platforms, and why evidence gets rejected.</p></div></div>
      <div class="tips">${KB.auditTips.map(t => `<div class="tip-card"><b>${esc(t.t)}</b><p>${esc(t.d)}</p></div>`).join('')}</div>
      <div class="lib">
        <nav class="lib-nav">${KB.domains.map((d, i) => `${d.tier && !KB.domains[i - 1].tier ? '<span class="lib-nav-h">Cyber Trust tiers only</span>' : ''}<a href="#/library/${d.id}" class="${d.id === cur ? 'on' : ''}${KB.domainInTarget(d, Store.profile) ? '' : ' off'}">${icon(d.icon)}<span>${esc(d.name)}</span>${d.tier ? UI.tierTag(d.tier) : ''}</a>`).join('')}</nav>
        <div class="lib-main">${content()}</div>
      </div></div>`;
    wire(app);
  }
  // copy buttons, and the "change target" link (goes to the targets section on the overview)
  function wire(root) {
    root.querySelectorAll('.copy').forEach(b => b.onclick = () => { navigator.clipboard.writeText(b.dataset.c).then(() => UI.toast('Command copied')); });
    root.querySelectorAll('[data-totargets]').forEach(a => a.onclick = e => {
      e.preventDefault(); location.hash = '#/';
      setTimeout(() => { const t = document.getElementById('targets'); if (t) t.scrollIntoView(); }, 60);
    });
  }
  render();
  return Store.subscribe(() => { const m = app.querySelector('.lib-main'); if (m) { m.innerHTML = content(); wire(m); } });
};
