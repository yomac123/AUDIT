/* Evidence library: what evidence each domain needs and how to retrieve it */
window.Views = window.Views || {};
Views.library = function (app, args) {
  const { icon, esc } = UI;
  let cur = (args && KB.domains.some(d => d.id === args[0])) ? args[0] : 'TA';

  function content() {
    const d = UI.domain(cur);
    const reqs = KB.requirements.filter(r => r.d === d.id);
    const items = KB.library[d.id] || [];
    return `
      <div class="lib-head"><div class="dom-ic lg">${icon(d.icon)}</div><div><span class="kicker">${esc(d.ce)}</span><h2>${esc(d.name)}</h2><p>${esc(d.summary)}</p></div></div>
      <div class="why"><b>${icon('info')} Why auditors care</b><p>${esc(d.why)}</p></div>
      <h3 class="lib-h3">Requirements</h3>
      <div class="tbl-wrap"><table class="tbl">
        <thead><tr><th>ID</th><th>Clause</th><th>Type</th><th>Requirement</th><th>Scope</th><th>Status</th></tr></thead>
        <tbody>${reqs.map(r => `<tr class="${Store.applicable(r) ? '' : 'dim'}"><td><span class="req-id">${r.id}</span></td><td class="nowrap">${esc(r.clause)}</td><td>${UI.levelTag(r.level)}</td>
          <td><b>${esc(r.title)}</b><div class="muted small">${esc(r.evidence.join(' · '))}</div></td>
          <td class="nowrap small">${r.when ? { cloud: 'If cloud', byod: 'If BYOD', pd: 'If substantive personal data', ai: 'If AI tools' }[r.when] : 'Always'}</td>
          <td>${UI.statusPill(Store.status(r.id), true)}</td></tr>`).join('')}</tbody></table></div>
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
        <p class="muted">For each of the nine domains: the requirements, the evidence assessors typically accept, how to retrieve it from common platforms, and why evidence gets rejected.</p></div></div>
      <div class="tips">${KB.auditTips.map(t => `<div class="tip-card"><b>${esc(t.t)}</b><p>${esc(t.d)}</p></div>`).join('')}</div>
      <div class="lib">
        <nav class="lib-nav">${KB.domains.map(d => `<a href="#/library/${d.id}" class="${d.id === cur ? 'on' : ''}">${icon(d.icon)}<span>${esc(d.name)}</span></a>`).join('')}</nav>
        <div class="lib-main">${content()}</div>
      </div></div>`;
    app.querySelectorAll('.copy').forEach(b => b.onclick = () => { navigator.clipboard.writeText(b.dataset.c).then(() => UI.toast('Command copied')); });
  }
  render();
  return Store.subscribe(() => { const m = app.querySelector('.lib-main'); if (m) { m.innerHTML = content(); m.querySelectorAll('.copy').forEach(b => b.onclick = () => navigator.clipboard.writeText(b.dataset.c).then(() => UI.toast('Command copied'))); } });
};
