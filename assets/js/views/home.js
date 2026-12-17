window.Views = window.Views || {};

/* ------------------------------ Overview ------------------------------ */
Views.home = function (app) {
  const { icon, esc } = UI;
  const C = KB.cisoaas;
  const o = Store.overall();
  const T = Store.target(), trust = T.rank > 0;
  const active = Store.activeDomains(), later = KB.domains.filter(d => !active.includes(d));
  const inScopeN = KB.requirements.filter(r => KB.inTarget(r, Store.profile)).length;
  const typesFor = rank => Object.values(Engine.TYPES).filter(t => !t.tier || KB.RANK[t.tier] <= rank).length;

  function domainCards() {
    return active.map(d => {
      const s = Store.domainStats(d.id);
      return `<a class="dom-card" href="#/library/${d.id}">
        <div class="dom-ic">${icon(d.icon)}</div>
        <div class="dom-body">
          <h4>${esc(d.name)}${d.tier ? ' ' + UI.tierTag(d.tier) : ''}</h4>
          <p class="dom-ce">${esc(UI.domainRef(d))}</p>
          <p class="dom-sum">${esc(d.summary)}</p>
          <div class="dom-foot">${UI.stackBar(s.counts, s.total, d.name)}<span class="dom-n">${s.counts.met}/${s.total} met</span></div>
        </div></a>`;
    }).join('') + (later.length ? `<div class="dom-later"><b>${icon('layers')} Added by higher Cyber Trust tiers</b>
      <div>${later.map(d => `<a href="#/library/${d.id}">${icon(d.icon)} ${esc(d.name)} ${UI.tierTag(d.tier)}</a>`).join('')}</div></div>` : '');
  }

  // one card per certification target, with what AuditPilot covers for it
  function targetCards() {
    return KB.targets.map(t => {
      const on = t.id === T.id;
      const stmts = KB.trust.filter(s => KB.RANK[s.tier] <= t.rank);
      const own = KB.trust.filter(s => s.tier === t.id);
      const reqs = KB.requirements.filter(r => KB.inTarget(r, { target: t.id }));
      const samples = SAMPLES.filter(x => { const ty = Engine.TYPES[x.docType]; return !ty.tier || KB.RANK[ty.tier] <= t.rank; }).length;
      const newDom = KB.domains.filter(d => d.tier === t.id).map(d => d.name);
      const adds = t.rank === 0 ? `${reqs.filter(r => r.level === 'shall').length} requirements and ${reqs.filter(r => r.level === 'should').length} recommendations across 9 domains.`
        : t.rank === 1 ? `${own.filter(x => x.ce).length} statements require all Cyber Essentials requirements; ${own.filter(x => x.req).length} more cover risk, compliance, breach reporting and encryption.`
        : `Adds ${own.length} statements${t.rank === 2 ? ', including all Cyber Essentials recommendations' : ''}, and the ${newDom.join(', ')} domain${newDom.length > 1 ? 's' : ''}.`;
      return `<div class="tgt${on ? ' on' : ''}">
        <div class="tgt-h">${t.rank ? UI.tierTag(t.id) : '<span class="lvl ce">CE</span>'}<b>${esc(t.rank ? t.tier : t.name)}</b><small>${esc(t.mark)}</small></div>
        <div class="tgt-n"><div><b>${t.domains}</b><small>domains</small></div><div><b>${t.rank ? stmts.length : reqs.length}</b><small>${t.rank ? 'statements' : 'requirements'}</small></div><div><b>${samples}</b><small>sample files</small></div></div>
        <p>${esc(adds)}</p>
        <p class="tgt-rule">${icon('shield')}<span>${esc(t.rule)}</span></p>
        <button class="btn sm ${on ? 'primary' : 'ghost'}" data-target="${t.id}" ${on ? 'aria-pressed="true"' : ''}>${on ? icon('check') + ' Current target' : 'Set as target'}</button>
      </div>`;
    }).join('');
  }

  app.innerHTML = `
  <section class="hero">
    <div class="hero-inner">
      <div class="hero-copy">
        <span class="eyebrow">${icon('shield')} ${trust ? `CSA Cyber Trust mark · ${esc(T.tier)} tier` : 'CSA Cyber Essentials mark'} · 2025 edition</span>
        <h1>${trust ? 'Cyber Trust' : 'Cyber Essentials'} audits,<br><span class="grad">guided end to end.</span></h1>
        <p class="lead">AuditPilot walks your team, or your CISO-as-a-Service consultant, through every applicable CSA ${trust ? 'preparedness statement' : 'requirement'} and asks for the evidence auditors accept. It reads the PDFs and screenshots you upload, fills in what it can and explains what is still missing.</p>
        <div class="cta-row">
          <a class="btn primary lg" href="#/assistant">${icon('chat')} Start guided assessment</a>
          <a class="btn ghost-light lg" href="#/verify">${icon('upload')} Try evidence verification</a>
        </div>
        <p class="hero-note">${icon('building')} ${UI.orgKind()}: <strong>${esc(Store.profile.org)}</strong>${Store.profile.kind === 'demo' ? ' (fictional)' : ''} · <button class="linkish" id="edit-profile">change</button> · ${icon('award')} Target: <a class="linkish" href="#targets" id="to-targets">${esc(T.name)}</a> · ${icon('help')} New here? <a class="linkish" href="#/guide">Read the user guide</a></p>
      </div>
      <div class="hero-visual" aria-hidden="true">
        <div class="hv-card hv-chat">
          <div class="hv-head"><span class="ai-dot">${icon('spark')}</span> AuditPilot assistant <span class="hv-tag">A.1.4(a)</span></div>
          <div class="hv-msg">Your training report shows <b>412 of 448</b> employees completed (92%). <b>36 are still outstanding.</b> Who are they?</div>
          <div class="hv-chips"><span>New joiners still in onboarding</span><span>Overdue: we’ll chase them</span><span>Contractors without IT access</span></div>
        </div>
        <div class="hv-card hv-ev">
          <div class="hv-file">${icon('file')}<div><b>Backup_Job_Summary_Nov2026.pdf</b><small>Backup job report · 98% confidence · pdf.js</small></div></div>
          <ul>
            <li class="ok">${icon('check')} Daily schedule; last success 30 Nov 2026</li>
            <li class="ok">${icon('check')} AES-256 encryption enabled</li>
            <li class="ok">${icon('check')} Offsite immutable copy</li>
            <li class="bad">${icon('x')} Last restore test 14 Apr 2026 (8 months ago)</li>
          </ul>
        </div>
        <div class="hv-card hv-score">${UI.ring(Math.max(o.pct, 0), 64, 7, 'met')}<div><b>${o.counts.met} of ${o.total}</b><small>applicable requirements met</small></div></div>
      </div>
    </div>
  </section>

  <section class="band">
    <div class="wrap">
      <div class="section-head center">
        <span class="kicker">The problem</span>
        <h2>Audit preparation is mostly chasing and guessing</h2>
      </div>
      <div class="grid3 pains">
        <div class="pain"><div class="pain-ic">${icon('book')}</div><h3>Requirements are written for assessors</h3><p>Clauses such as “shall be configured to automatically scan files upon access” don’t tell an SME what to export, from where, or what “good” looks like.</p></div>
        <div class="pain"><div class="pain-ic">${icon('layers')}</div><h3>Evidence arrives as a pile of files</h3><p>PDF reports, console screenshots and spreadsheets get emailed around and then checked by hand against dozens of clauses.</p></div>
        <div class="pain"><div class="pain-ic">${icon('clock')}</div><h3>Gaps surface too late</h3><p>Outdated restore tests, an admin without MFA or a missing scenario in the incident plan are often found during the assessment, not before it.</p></div>
      </div>
    </div>
  </section>

  <section class="wrap feature">
    <div class="feature-copy">
      <span class="kicker">${icon('chat')} Feature 1</span>
      <h2>AI-guided assessment</h2>
      <p class="lead-sm">A conversational assistant that behaves like an experienced assessor sitting next to you.</p>
      <ul class="ticks">
        <li><b>Scopes first.</b> It asks which mark you’re aiming for (Cyber Essentials or a Cyber Trust tier) and about cloud, BYOD, personal data and AI use, then only covers what applies to you.</li>
        <li><b>Explains each requirement</b> in plain language, with the clause reference and whether it is mandatory.</li>
        <li><b>Requests specific evidence</b> (“an LMS completion report showing completed vs. total”) and says how to export it.</li>
        <li><b>Asks follow-up questions</b> when evidence is incomplete, and records your answer and the remediation.</li>
        <li><b>Explains what is missing</b> and why it matters, so gaps are closed before the assessor arrives.</li>
      </ul>
      <a class="btn primary" href="#/assistant">Open the assistant ${icon('arrow')}</a>
    </div>
    <div class="feature-visual">
      <div class="flow">
        ${[['building', 'Scope', `Target and profile decide which of the ${inScopeN} ${trust ? 'items' : 'requirements'} apply`],
           ['help', 'Ask', '“Do all employees in scope complete awareness training?”'],
           ['upload', 'Request evidence', 'Upload, use a sample, or flag as pending'],
           ['search', 'Verify', 'The evidence engine reads the file and checks the clause'],
           ['chat', 'Follow up', 'Targeted question about the gap that was found'],
           ['clipboard', 'Record', 'Status, note and remediation go to the readiness report']]
          .map((s, i) => `<div class="flow-step"><span class="flow-n">${i + 1}</span><div class="flow-ic">${icon(s[0])}</div><div><b>${s[1]}</b><small>${s[2]}</small></div></div>`).join('')}
      </div>
    </div>
  </section>

  <section class="wrap feature rev">
    <div class="feature-copy">
      <span class="kicker">${icon('search')} Feature 2</span>
      <h2>Automated evidence verification</h2>
      <p class="lead-sm">Upload PDFs and screenshots. The engine extracts the facts and evaluates them against the clauses.</p>
      <ul class="ticks">
        <li><b>Reads any evidence</b>: PDF text layers via pdf.js, screenshots via in-browser OCR (Tesseract).</li>
        <li><b>Classifies the document</b> (backup report, AV console, MFA report…) with a confidence score.</li>
        <li><b>Extracts fields</b> such as completion rates, dates, device counts and settings, showing the source text for each.</li>
        <li><b>Evaluates recency and thresholds</b> from the standard: 12-character passphrases, 60-day dormant accounts, 6-monthly restore tests.</li>
        <li><b>Cross-checks documents</b>: e.g. the asset register’s 452 endpoints against the 438 the AV console protects.</li>
      </ul>
      <a class="btn primary" href="#/verify">Verify evidence ${icon('arrow')}</a>
    </div>
    <div class="feature-visual">
      <div class="pipeline">
        ${[['upload', 'Upload', 'PDF · PNG · JPG · CSV'], ['file', 'Extract text', 'pdf.js / OCR'], ['layers', 'Classify', `${typesFor(T.rank)} evidence types`], ['search', 'Extract fields', 'dates, %, counts, settings'], ['shield', 'Evaluate', 'clause thresholds'], ['cross', 'Cross-check', 'across documents']]
          .map(s => `<div class="pipe"><div class="pipe-ic">${icon(s[0])}</div><b>${s[1]}</b><small>${s[2]}</small></div>`).join('<div class="pipe-arrow">' + icon('chevron') + '</div>')}
      </div>
      <div class="mini-fields">
        <div><span>Completion rate</span><b>92.0%</b><em>“Completion rate: 92.0%”</em></div>
        <div><span>Admins with MFA</span><b>11 of 12</b><em>“Admins with MFA enforced: 11 / 12”</em></div>
        <div><span>Minimum password length</span><b class="bad">8</b><em>“Password minimum length: 8 characters”</em></div>
      </div>
    </div>
  </section>

  <section class="wrap targets-sec" id="targets">
    <div class="section-head">
      <span class="kicker">${icon('award')} Certification targets</span>
      <h2>Cyber Essentials and three Cyber Trust tiers</h2>
      <p class="muted">Pick the mark you’re preparing for. The assistant, the evidence checks and the readiness report all follow that target’s rules. Cyber Trust tiers are cumulative: each tier includes every statement of the tiers below it.</p>
    </div>
    <div class="tgt-grid">${targetCards()}</div>
    <p class="muted small tgt-note">${icon('info')} AuditPilot combines Cyber Trust’s Risk management (B.3) and Compliance (B.5) domains in one area, so Supporter shows 9 areas for its 10 domains. ${KB.notModelled.map(x => `${x.name} (${x.domains} domains)`).join(' and ')} are not modelled in this prototype.</p>
  </section>

  <section class="wrap scope-sec" id="scope">
    <div class="scope-card">
      <div class="scope-h"><div><span class="kicker">${icon('layers')} Certification scope</span><h2>${esc(Store.profile.org)}</h2>
        <p class="muted small">${UI.orgKind()}${Store.profile.sector ? ' · ' + esc(Store.profile.sector) : ''} · Target: ${esc(T.name)}</p></div>
        <button class="btn ghost sm" id="edit-scope">${icon('building')} Edit the profile and scope</button></div>
      <div class="scope-body">${Store.profile.scope ? UI.scopeHtml(Store.profile.scope) : '<p class="muted">No scope statement yet. Add one in the organisation profile: which services, sites, people, processes and technologies are certified.</p>'}</div>
      ${Store.profile.kind === 'roleplay' ? `<p class="scope-note">${icon('info')}<span>Prepare the evidence artefacts within this scope. The <a href="#/checklist">Checklist</a> explains what each statement means for these three service lines, and the <a href="#/library">Evidence library</a> lists what assessors accept. The sample evidence on the Evidence page belongs to the fictional demo company, Harbourline Telecom.</span></p>` : ''}
    </div>
  </section>

  <section class="band">
    <div class="wrap">
      <div class="section-head">
        <span class="kicker">Coverage</span>
        <h2>${active.length} audit domains, mapped to the CSA clauses</h2>
        <p class="muted">Each domain lists its ${trust ? 'statements and requirements' : 'requirements'}, the evidence auditors typically accept and how to retrieve it. Bars show the live status of ${esc(Store.profile.org)} for the ${esc(T.name)} target.</p>
      </div>
      <div class="dom-grid">${domainCards()}</div>
    </div>
  </section>

  <section class="wrap cis-sec" id="cisoaas">
    <div class="section-head">
      <span class="kicker">${icon('users')} ${esc(C.name)}</span>
      <h2>Built for CISO-as-a-Service consultants</h2>
      <p class="muted">${esc(C.what)} AuditPilot follows the same four steps as CSA’s programme, so a consultant can run the checkup, hand over the health plan and take the organisation to certification.</p>
    </div>
    <div class="cis-grid">${C.steps.map((s, i) => `<div class="cis-step"><span class="cis-n">${i + 1}</span><div class="flow-ic">${icon(s.icon)}</div><b>${esc(s.csa)}</b><p>${esc(s.what)}</p>
      <div class="cis-links">${s.pages.map(([h, l]) => `<a href="${h}">${esc(l)} ${icon('arrow')}</a>`).join('')}</div></div>`).join('')}</div>
    <p class="cis-fund">${icon('info')}<span><b>Co-funding.</b> ${esc(C.funding)} ${esc(C.vapt)} Terms change, so check <a href="${esc(C.url)}" target="_blank" rel="noopener">CSA’s CISO-as-a-Service page</a>.</span></p>
  </section>

  <section class="wrap journey">
    <div class="section-head center">
      <span class="kicker">Where it fits</span>
      <h2>From self-assessment to certification</h2>
    </div>
    <ol class="steps">
      <li><b>Define scope</b><span>Business units, network boundary, devices, locations, pillars (§4.3)</span></li>
      <li class="hl"><b>Guided self-assessment</b><span>The assistant covers every applicable requirement (§4.5)</span></li>
      <li class="hl"><b>Verified evidence pack</b><span>Uploads checked and gaps closed before submission</span></li>
      <li><b>Independent assessment</b><span>Desktop review by a CSA-appointed certification body (§4.6)</span></li>
      <li><b>Certified</b><span>${trust ? 'Tier rule met (§4.9.3); valid for 3 years with a yearly surveillance audit' : 'All requirements met; mark valid for 2 years (§4.7)'}</span></li>
    </ol>
  </section>

  <footer class="foot">
    <div class="wrap foot-inner">
      <div><b>AuditPilot</b>: Final Year Project prototype. Not affiliated with or endorsed by the Cyber Security Agency of Singapore.</div>
      <div class="muted small">Requirements are paraphrased from the CSA Cybersecurity Certification “Cyber Essentials mark”, second edition (03-2025 preview), and the “Cyber Trust mark”, 2025 edition. The sample evidence and its company, Harbourline Telecom, are fictional. The School of Information Security profile is a role-play certification scope for a school project. Evidence is processed in your browser and stored only in this browser’s local storage.</div>
    </div>
  </footer>`;

  app.querySelector('#edit-profile').onclick = () => Views.profileModal();
  app.querySelector('#edit-scope').onclick = () => Views.profileModal();
  app.querySelector('#to-targets').onclick = e => { e.preventDefault(); app.querySelector('#targets').scrollIntoView({ behavior: 'smooth' }); };
  app.querySelectorAll('[data-target]').forEach(b => b.onclick = () => {
    if (b.dataset.target === T.id) return;
    Store.setProfile({ target: b.dataset.target });
    UI.toast('Target set to ' + KB.target(Store.profile).name);
    window.dispatchEvent(new HashChangeEvent('hashchange'));   // re-render with the new target
    const sec = document.getElementById('targets'); if (sec) sec.scrollIntoView();
  });
  const unsub = Store.subscribe(() => { const g = app.querySelector('.dom-grid'); if (g) g.innerHTML = domainCards(); });
  return unsub;
};

/* --------------------------- Profile modal --------------------------- */
Views.profileModal = function () {
  const { esc, icon } = UI;
  const p = Store.profile;
  const tog = (k, label, hint) => `<label class="tog"><input type="checkbox" name="${k}" ${p[k] ? 'checked' : ''}><span class="tog-ui"></span><span><b>${label}</b><small>${hint}</small></span></label>`;
  UI.modal(`
    <h3>${icon('building')} Organisation profile</h3>
    <p class="muted small">The target and profile decide which requirements apply. Changing them re-evaluates all uploaded evidence.</p>
    <div class="pf-presets"><span>Start from</span>
      ${Object.values(Store.PROFILES).map(x => `<button type="button" class="pf-preset${x.kind === p.kind ? ' on' : ''}" data-preset="${x.kind}"><b>${esc(x.org)}</b><small>${x.kind === 'roleplay' ? 'Role-play company, with the certification scope for the project' : 'Fictional demo company that the sample evidence belongs to'}</small></button>`).join('')}
    </div>
    <form id="pf" class="form">
      <input type="hidden" name="kind" value="${esc(p.kind || '')}">
      <label>Organisation name<input name="org" value="${esc(p.org)}" required></label>
      <div class="row2">
        <label>Sector<input name="sector" value="${esc(p.sector)}"></label>
        <label>Size<select name="size">${['Under 50 employees', '50–250 employees', '250–1,000 employees', 'Over 1,000 employees'].map(s => `<option ${s === p.size ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      </div>
      <label>Certification scope statement <small class="muted">(what is certified: services, sites, people, processes and technologies; start a line with • for a list item)</small><textarea name="scope" rows="6">${esc(p.scope || '')}</textarea></label>
      <label>Certification target<select name="target">${KB.targets.map(t => `<option value="${t.id}" ${t.id === (p.target || 'ce') ? 'selected' : ''}>${esc(t.name)} (${t.domains} domains)</option>`).join('')}</select></label>
      <fieldset><legend>Certification scope</legend>
        ${tog('cloud', 'Cloud services', 'SaaS such as Microsoft 365, or IaaS/PaaS')}
        ${tog('byod', 'Personal devices (BYOD)', 'Staff use their own phones/laptops for work')}
        ${tog('pd', 'Substantive personal data', 'A breach could be of significant scale')}
        ${tog('ai', 'AI tools in use', 'Staff use public or enterprise AI services')}
        ${tog('dev', 'Develops software or websites', 'In-house code, scripts or integrations (Cyber Trust Promoter)')}
        ${tog('ot', 'Operational technology (OT)', 'Control systems, PLCs, building automation: adds OT-specific guidance (Cyber Trust)')}
      </fieldset>
      <label>Audit reference date <small class="muted">(used for recency checks)</small><input type="date" name="refDate" value="${esc(p.refDate)}"></label>
      <div class="modal-actions">
        <button type="button" class="btn danger-ghost" id="pf-reset">${icon('trash')} Reset all demo data</button>
        <span class="spacer"></span>
        <button type="submit" class="btn primary">Save profile</button>
      </div>
    </form>`, (m, close) => {
    m.querySelector('#pf').onsubmit = e => {
      e.preventDefault();
      const f = new FormData(e.target);
      const org = f.get('org').trim() || p.org, kind = f.get('kind');
      Store.setProfile({ org, kind: kind && Store.PROFILES[kind] && Store.PROFILES[kind].org === org ? kind : '', scope: f.get('scope').trim(),
        sector: f.get('sector'), size: f.get('size'), refDate: f.get('refDate') || p.refDate,
        cloud: !!f.get('cloud'), byod: !!f.get('byod'), pd: !!f.get('pd'), ai: !!f.get('ai'), dev: !!f.get('dev'), ot: !!f.get('ot'), target: f.get('target') || 'ce' });
      close(); UI.toast('Profile saved: applicable requirements updated');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    };
    // a preset fills in the form; nothing changes until Save
    m.querySelectorAll('[data-preset]').forEach(b => b.onclick = () => {
      const x = Store.PROFILES[b.dataset.preset], form = m.querySelector('#pf');
      for (const k of ['kind', 'org', 'sector', 'size', 'scope', 'target', 'refDate']) if (form.elements[k]) form.elements[k].value = x[k];
      for (const k of ['cloud', 'byod', 'pd', 'ai', 'dev', 'ot']) form.elements[k].checked = !!x[k];
      m.querySelectorAll('[data-preset]').forEach(y => y.classList.toggle('on', y === b));
    });
    m.querySelector('#pf-reset').onclick = () => {
      if (!confirm('Clear all answers, uploaded evidence and the conversation?')) return;
      Store.reset(); close(); UI.toast('Demo data reset');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    };
  });
};
