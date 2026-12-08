/* Annex B guide: what each Cyber Trust tier demands, domain by domain, and what changes for OT, cloud and AI */
window.Views = window.Views || {};
Views.annexb = function (app, args) {
  const { icon, esc } = UI;
  const A = KB.annexB;
  const tag = id => `<span class="lvl tier t-${id}">${A.TIER_LABEL[id]}</span>`;
  // filter for the domain section: show what each domain asks up to this tier (defaults to the current Cyber Trust target)
  let upto = Store.target().rank ? Store.target().id : 'advocate';

  const kpis = () => `<div class="kpis ab-kpis">
      <div class="kpi"><span>Domains</span><b>${A.domains.length}</b><em>in ${A.categories.length} groups</em></div>
      <div class="kpi"><span>Preparedness statements</span><b>${A.total}</b><em>across ${A.tiers.length} tiers</em></div>
      <div class="kpi"><span>Tiers you can assess here</span><b>${A.tiers.filter(t => t.modelled).length}<small> of ${A.tiers.length}</small></b><em>Supporter to Promoter</em></div>
      <div class="kpi"><span>OT-specific statements</span><b>${A.otTotal}</b><em>added when OT is in scope</em></div>
    </div>`;

  const steps = () => `<ol class="ab-steps">
      <li><b>Set the scope</b><p>Write a statement of scope that names the business area and the pillars: classical cybersecurity, plus cloud, OT or AI security if you use them.</p><small>§4.3</small></li>
      <li><b>Assess your risks</b><p>Work through CSA’s risk assessment template. Each risk scenario points to the domains that reduce it.</p><small>§4.7</small></li>
      <li><b>Answer the statements</b><p>For each domain, start at the lowest tier and answer every statement Yes, No or Not applicable (with a justification). A “No” ends that domain’s climb.</p><small>§4.8</small></li>
      <li><b>Independent assessment</b><p>A certification body checks your evidence and every “Not applicable” justification.</p><small>§4.9</small></li>
      <li><b>Pass the tier rule</b><p>Supporter needs 100% “Yes”. Every higher tier counts its statements together with the tiers below: no “No”, under 20% “Not applicable”, at least 80% “Yes”. The mark lasts 3 years, with a yearly surveillance audit.</p><small>§4.9.3–4.9.4</small></li>
    </ol>`;

  function tierCards() {
    const cur = Store.target();
    return A.tiers.map((t, i) => {
      const on = cur.id === t.id;
      const rule = i === 0 ? 'All 13 statements “Yes”' : `No “No” · N/A under 20% · Yes at least 80%, over all ${t.total} statements`;
      return `<article class="ab-tier${on ? ' on' : ''}${t.modelled ? '' : ' sum'}">
        <div class="ab-tier-h">${tag(t.id)}${on ? '<span class="ab-cur">Your target</span>' : ''}</div>
        <div class="ab-tier-n"><b>${t.domains}</b> domains · <b>${t.total}</b> statements${i ? ` <span class="muted">(+${t.own})</span>` : ''}</div>
        <p class="ab-who">${esc(t.who)}</p>
        <p class="ab-adds"><span>${i ? 'Adds' : 'Covers'}</span> ${esc(t.adds)}</p>
        <h4>${i ? 'On top of the tier below, you need' : 'You need'}</h4>
        <ul class="dots">${t.must.map(m => `<li>${esc(m)}</li>`).join('')}</ul>
        <div class="ab-tier-f"><span class="ab-rule">${icon('award')} ${rule}</span>
          ${t.modelled ? (on ? `<a class="btn ghost sm" href="#/assistant">${icon('chat')} Start the assessment</a>` : `<button class="btn ghost sm" data-target="${t.id}">Assess at this tier</button>`)
            : '<span class="muted small">Summarised only: AuditPilot assesses up to Promoter</span>'}</div>
      </article>`;
    }).join('');
  }

  function domainCards() {
    const k = A.TIERS.indexOf(upto);
    return A.categories.map(c => `<h3 class="ab-cat">${esc(c.name)}</h3><div class="ab-doms">${A.domains.filter(d => d.cat === c.id).map(d => {
      const fromI = A.TIERS.indexOf(d.from), inside = fromI <= k;
      const site = d.key ? UI.domain(d.key) : null;
      const shown = A.TIERS.filter((t, i) => i <= k && d.steps[t]);
      return `<article class="ab-dom${inside ? '' : ' off'}">
        <div class="ab-dom-h"><div class="dom-ic">${icon(site ? site.icon : 'flag')}</div><div><small>${d.id} · from ${A.TIER_LABEL[d.from]}</small><b>${esc(d.name)}</b><p>${esc(d.purpose)}</p></div></div>
        <div class="ab-count" role="img" aria-label="Statements per tier: ${A.TIERS.map((t, i) => `${A.TIER_LABEL[t]} ${d.n[i]}`).join(', ')}">${A.TIERS.map((t, i) => `<span class="${d.n[i] ? 't-' + t : 'zero'}${i > k ? ' over' : ''}" title="${A.TIER_LABEL[t]}: ${d.n[i]} statement${d.n[i] === 1 ? '' : 's'}"><i>${A.TIER_LABEL[t].slice(0, 3)}</i>${d.n[i] || '–'}</span>`).join('')}</div>
        ${inside ? `<ul class="ab-steps-list">${shown.map(t => `<li>${tag(t)}<span>${esc(d.steps[t])}</span></li>`).join('')}</ul>`
          : `<p class="muted small">Not assessed until ${A.TIER_LABEL[d.from]}.</p>`}
        <div class="ab-dom-f">${d.otChange ? `<span class="ab-ot-chip" title="${esc(d.otChange)}">${icon('cpu')} ${d.ot.reduce((a, b) => a + b, 0)} OT</span>` : ''}
          ${site ? `<a class="small" href="#/library/${d.key}">Evidence library ${icon('arrow')}</a>` : '<span class="muted small">Summary only</span>'}</div>
      </article>`;
    }).join('')}</div>`).join('');
  }

  function otCta() {
    const p = Store.profile, trust = Store.isTrust();
    return `<div class="ab-cta${p.ot ? ' on' : ''}">
      <div class="dom-ic">${icon('cpu')}</div>
      <div><b>${p.ot ? 'OT is in your assessment scope' : 'Assess with OT in scope'}</b>
        <p>${p.ot
          ? (trust ? `The guided assessment and the evidence library now show the OT version of ${Object.keys(KB.otNotes).length} statements (Supporter to Promoter) as you answer them.`
            : 'OT security is a Cyber Trust pillar, so the OT guidance appears once your target is a Cyber Trust tier. Cyber Essentials covers IT only.')
          : `Adds the OT version of ${Object.keys(KB.otNotes).length} statements (Supporter to Promoter) to the guided assessment and the evidence library. Scoring doesn’t change: the classical statements still decide the tier.`}</p></div>
      <div class="ab-cta-a">${p.ot && !trust ? `<button class="btn ghost sm" data-target="practitioner">Set target to Practitioner</button>` : ''}
        <button class="btn ${p.ot ? 'ghost' : 'primary'} sm" id="ab-ot-tog">${p.ot ? 'Remove OT from scope' : `${icon('check')} Add OT to my scope`}</button></div>
    </div>`;
  }

  function otSection() {
    const O = A.ot, P = O.priority;
    const order = (arr, cls) => arr.map((x, i) => `<span class="ab-pr ${cls}${i === 0 ? ' first' : ''}"><i>${i + 1}</i>${x}</span>`).join(`<span class="ab-arrow">${icon('chevron')}</span>`);
    return `
      <div class="ab-ot-intro">
        <p>Operational technology is equipment that monitors or controls physical processes: PLCs, SCADA and control systems, building automation, industrial sensors and robots. Under the Cyber Trust mark, <b>OT security is a separate pillar</b> that you name in your statement of scope. The classical statements still apply in full. Where OT needs something different, Annex B adds an OT-specific version of the statement; everywhere else (marked “#” in the standard), the classical statement applies unchanged.</p>
      </div>
      <div class="ab-prio card">
        <h4>${icon('alert')} The biggest difference: what you protect first</h4>
        <div class="ab-prio-row"><span class="ab-prio-l">IT (classical)</span><div class="ab-prio-seq">${order(P.it, 'it')}</div></div>
        <div class="ab-prio-row"><span class="ab-prio-l">OT</span><div class="ab-prio-seq">${order(P.ot, 'ot')}</div></div>
        <p class="muted small">In OT a security failure can hurt people or damage equipment, and stopping the process to apply a fix can be a risk in itself. That is why so many OT statements accept a compensating control or ask for work to be done in maintenance windows.</p>
      </div>
      <div class="tbl-wrap card"><table class="tbl ab-ot-n">
        <thead><tr><th>OT-specific statements</th>${A.tiers.map(t => `<th class="num">${tag(t.id)}</th>`).join('')}<th class="num">Total</th></tr></thead>
        <tbody><tr><td>Added at this tier</td>${A.tiers.map(t => `<td class="num">${t.otOwn}</td>`).join('')}<td class="num"><b>${A.otTotal}</b></td></tr>
          <tr><td class="muted">Running total</td>${A.tiers.map((t, i) => `<td class="num muted">${A.tiers.slice(0, i + 1).reduce((a, x) => a + x.otOwn, 0)}</td>`).join('')}<td></td></tr></tbody></table></div>
      <h3 class="ab-h3">What is distinctly different for OT</h3>
      <div class="ab-themes">${O.themes.map(t => `<div class="ab-theme"><div class="ab-theme-h">${icon(t.icon)}<b>${esc(t.t)}</b></div><p>${esc(t.d)}</p><small>${esc(t.refs)}</small></div>`).join('')}</div>
      <h3 class="ab-h3">What changes, domain by domain</h3>
      <p class="muted small">${A.domains.filter(d => d.otChange).length} of the ${A.domains.length} domains have OT-specific statements. Bring your own device is the only one without.</p>
      <div class="tbl-wrap card"><table class="tbl ab-ot-tbl"><thead><tr><th>Domain</th><th>OT from</th><th class="num">OT statements</th><th>What changes for OT</th></tr></thead>
        <tbody>${A.domains.filter(d => d.otChange).map(d => {
          const fi = d.ot.findIndex(x => x > 0);
          return `<tr><td class="nowrap"><b>${esc(d.name)}</b><div class="muted small">${d.id}</div></td><td>${tag(A.TIERS[fi])}</td><td class="num">${d.ot.reduce((a, b) => a + b, 0)}</td><td>${esc(d.otChange)}</td></tr>`;
        }).join('')}</tbody></table></div>
      <h3 class="ab-h3">OT risk scenarios in CSA’s template</h3>
      <p class="muted small">The risk assessment template lists these OT scenarios. Note how many of them start in IT, or with a vendor, and end in OT.</p>
      <ol class="ab-risks">${O.risks.map(r => `<li><span>${esc(r.t)}</span><small>${esc(r.p)}</small></li>`).join('')}</ol>
      <div id="ab-cta">${otCta()}</div>`;
  }

  const pillars = () => `<div class="ab-pillars">${A.pillars.map(p => `<div class="card ab-pillar"><div class="ab-theme-h">${icon(p.icon)}<b>${esc(p.name)}</b><span class="muted small">${p.n} specific statements</span></div>
      <ul class="dots">${p.points.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div>`;

  const SECTIONS = [['how', 'How it’s decided'], ['tiers', 'The five tiers'], ['domains', 'Domain by domain'], ['ot', 'OT environments'], ['pillars', 'Cloud and AI']];
  function render() {
    app.innerHTML = `<div class="wrap page ab">
      <div class="page-head"><div><span class="kicker">${icon('book')} Cyber Trust · Annex B</span><h1>What it takes to be certified</h1>
        <p class="muted">Annex B of the Cyber Trust mark lists ${A.total} preparedness statements across ${A.domains.length} domains and ${A.tiers.length} tiers. This page condenses it: what each tier demands, what each domain asks as you climb, and what is different when operational technology (OT), cloud or AI is in scope.</p>
        <p class="ab-src">${icon('spark')}<span>Summarised with Claude from <a href="${A.source.url}" target="_blank" rel="noopener">${esc(A.source.name)}</a>. Statement counts are taken from the standard; the wording is a paraphrase, so check the official document before relying on it.</span></p></div></div>
      <div class="ab-jump">${SECTIONS.map(([id, l]) => `<button class="chip" data-jump="${id}">${l}</button>`).join('')}</div>
      ${kpis()}
      <section class="ab-sec" id="ab-how"><h2>How compliance is decided</h2>${steps()}</section>
      <section class="ab-sec" id="ab-tiers"><h2>What each tier demands</h2>
        <p class="muted">Tiers are cumulative: a Promoter answers every Supporter and Practitioner statement as well. The highlights below are what a company must have in place; the domain section shows the detail.</p>
        <div class="ab-tier-grid" id="ab-tier-grid">${tierCards()}</div></section>
      <section class="ab-sec" id="ab-domains"><h2>Domain by domain</h2>
        <div class="ab-filter"><span class="muted small">Show what is needed up to</span>${A.TIERS.map(t => `<button class="chip${t === upto ? ' pri' : ''}" data-upto="${t}">${A.TIER_LABEL[t]}</button>`).join('')}</div>
        <div id="ab-dom-list">${domainCards()}</div></section>
      <section class="ab-sec" id="ab-ot"><h2>When operational technology (OT) is in scope</h2>${otSection()}</section>
      <section class="ab-sec" id="ab-pillars"><h2>Cloud and AI in brief</h2>
        <p class="muted">Cloud and AI security are pillars too, and work the same way: extra, technology-specific statements on top of the classical ones.</p>${pillars()}</section>
    </div>`;
    wire();
    if (args && args[0]) {
      const go = () => setTimeout(() => jump(args[0]), 60);
      if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
    }
  }
  function jump(id) { const el = document.getElementById('ab-' + id); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  function wire(root) {
    root = root || app;
    root.querySelectorAll('[data-jump]').forEach(b => b.onclick = () => jump(b.dataset.jump));
    root.querySelectorAll('[data-target]').forEach(b => b.onclick = () => {
      Store.setProfile({ target: b.dataset.target });
      UI.toast(`Target set to ${KB.targets.find(t => t.id === b.dataset.target).name}`);
    });
    root.querySelectorAll('[data-upto]').forEach(b => b.onclick = () => {
      upto = b.dataset.upto;
      app.querySelectorAll('[data-upto]').forEach(x => x.classList.toggle('pri', x.dataset.upto === upto));
      app.querySelector('#ab-dom-list').innerHTML = domainCards();
    });
    const t = root.querySelector('#ab-ot-tog');
    if (t) t.onclick = () => {
      const on = !Store.profile.ot;
      Store.setProfile({ ot: on });
      UI.toast(on ? 'OT added to your scope' : 'OT removed from your scope');
    };
  }
  render();
  // target or OT changed (here or in the profile): refresh the parts that depend on them
  return Store.subscribe(() => {
    const g = app.querySelector('#ab-tier-grid'); if (g) { g.innerHTML = tierCards(); wire(g); }
    const c = app.querySelector('#ab-cta'); if (c) { c.innerHTML = otCta(); wire(c); }
  });
};
