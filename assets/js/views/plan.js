/* Cybersecurity health plan: the deliverable of a CISO-as-a-Service engagement (CSA). It is built from the
   health checkup, i.e. the requirement statuses that come from verified evidence and answers:
     1. fix what blocks certification   (mandatory items that are a gap or partly met)
     2. finish the checkup              (mandatory items with no evidence or answer yet)
     3. good practice                   (recommendations that don't block the target)
     4. the next tier
   Owners, target dates, "prepared by" and notes are editable and kept in Store.plan. The plan updates
   itself as evidence comes in: an item drops off once it is met. */
window.Views = window.Views || {};
Views.plan = function (app) {
  const { icon, esc } = UI;
  const C = KB.cisoaas, A = KB.annexB;
  let quiet = false;
  const OWNER = { TA: 'HR / training lead', AM: 'IT lead', DP: 'Data protection officer', BK: 'IT lead', SS: 'IT lead', AV: 'IT lead', AC: 'IT lead',
    IR: 'Management', RM: 'Management', PH: 'Office / facilities manager', NW: 'IT lead', BC: 'Management', GV: 'Management', PP: 'Management',
    BY: 'IT lead', SD: 'Development lead', TP: 'Procurement', VA: 'IT lead' };
  const ROLES = [...new Set(Object.values(OWNER)), 'CISO-as-a-Service consultant'];
  const PHASES = [
    { id: 'fix', days: 30, icon: 'alert', title: 'Fix what blocks certification', sub: 'Mandatory items the checkup found missing or only partly in place.' },
    { id: 'check', days: 60, icon: 'search', title: 'Finish the checkup', sub: 'Mandatory items with no evidence or answer yet. Confirm each one is in place and keep the evidence; if it isn’t, fix it.' },
    { id: 'good', days: 90, icon: 'info', title: 'Good practice', sub: 'Recommendations that don’t block {T}, but are required from Cyber Trust Practitioner.' },
  ];
  const DAY = 864e5;
  const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
  const fmt = iso => Engine.fmtDate(new Date(iso + 'T00:00:00Z'));
  const domIdx = id => KB.domains.findIndex(d => d.id === id);
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  const start = () => Store.plan.start || Store.profile.refDate;
  const owner = r => ((Store.plan.items || {})[r.id] || {}).owner || OWNER[r.d] || 'IT lead';
  const due = (r, ph) => ((Store.plan.items || {})[r.id] || {}).due || addDays(start(), ph.days);

  // sort the open items of the checkup into the plan's phases
  function phases() {
    const out = { fix: [], check: [], good: [] };
    for (const r of Store.applicableReqs()) {
      const s = Store.status(r.id);
      if (s === 'met' || s === 'na') continue;
      const m = Store.mandatory(r);
      out[m && (s === 'gap' || s === 'partial') ? 'fix' : m ? 'check' : 'good'].push(r);
    }
    const rank = r => Store.STATUS[Store.status(r.id)].rank;
    out.fix.sort((a, b) => rank(a) - rank(b) || domIdx(a.d) - domIdx(b.d));
    out.check.sort((a, b) => domIdx(a.d) - domIdx(b.d));
    out.good.sort((a, b) => domIdx(a.d) - domIdx(b.d));
    return out;
  }

  // the Cyber Trust statement an item counts towards
  function stmtOf(r) {
    if (!Store.isTrust()) return '';
    if (r.tier) return r.clause;
    const st = KB.trust.find(s => s.ce && s.ce.level === r.level && KB.ceSecs(r).some(x => s.ce.secs.includes(x)));
    return st ? st.id : '';
  }
  // what the checkup found: the user's answer, or the weakest evidence check
  function found(r) {
    const a = Store.state.answers[r.id], ev = Store.checksFor(r.id);
    const evAt = ev.reduce((m, c) => Math.max(m, c.at || 0), 0);
    if (a && (!ev.length || a.at >= evAt)) return a.note || '';
    const w = ev.find(c => c.r === 'fail') || ev.find(c => c.r === 'warn') || ev.find(c => c.r === 'unknown');
    return w ? w.msg : '';
  }
  function action(r, ph) {
    const f = found(r);
    if (ph.id === 'check') return { main: 'Confirm it is in place and keep the evidence.', more: `If it isn’t: ${r.fix}`, found: f };
    return { main: r.fix, found: f };
  }

  function row(r, ph) {
    const a = action(r, ph), st = stmtOf(r);
    return `<tr>
      <td><span class="req-id">${r.id}</span><div class="muted small nowrap">${esc(r.clause)}</div>${st ? `<div class="small nowrap hp-st">Cyber Trust ${esc(st)}</div>` : ''}</td>
      <td><b>${esc(r.title)}</b><div class="muted small">${esc(UI.domain(r.d).name)}</div><div class="hp-pill">${UI.statusPill(Store.status(r.id), true)}</div></td>
      <td class="small">${esc(a.main)}${a.more ? `<div class="muted">${esc(a.more)}</div>` : ''}${a.found ? `<div class="hp-found">${icon('search')}<span><b>Found:</b> ${esc(a.found)}</span></div>` : ''}</td>
      <td class="small"><ul class="dots">${(r.evidence || []).slice(0, 2).map(e => `<li>${esc(e)}</li>`).join('')}</ul></td>
      <td><input class="hp-in no-print" list="hp-roles" data-owner="${r.id}" value="${esc(owner(r))}" aria-label="Owner of ${r.id}"><span class="hp-pr">${esc(owner(r))}</span></td>
      <td><input class="hp-in no-print" type="date" data-due="${r.id}" value="${due(r, ph)}" aria-label="Target date for ${r.id}"><span class="hp-pr nowrap">${fmt(due(r, ph))}</span></td>
    </tr>`;
  }

  function phaseCard(ph, n, list, T) {
    if (!list.length) return '';
    return `<section class="card hp-phase p-${ph.id}">
      <div class="card-h"><h3><span class="hp-n">${n}</span>${esc(ph.title)} <span class="count">${list.length}</span></h3><span class="muted small">Target: within ${ph.days} days, by ${fmt(addDays(start(), ph.days))}</span></div>
      <p class="muted small pad">${esc(ph.sub.replace('{T}', T.name))}</p>
      <div class="tbl-wrap"><table class="tbl hp-tbl"><thead><tr><th>ID</th><th>Item</th><th>Action</th><th>Evidence that shows it’s done</th><th>Owner</th><th>Target date</th></tr></thead>
        <tbody>${list.map(r => row(r, ph)).join('')}</tbody></table></div>
    </section>`;
  }

  // the tier after the current target (Performer is summarised from Annex B; it is not assessed here)
  function nextTier(T) {
    const order = A.TIERS;   // supporter … advocate
    const nextId = T.rank === 0 ? 'supporter' : order[order.indexOf(T.id) + 1];
    if (!nextId) return '';
    const name = A.TIER_LABEL[nextId], modelled = KB.targets.some(t => t.id === nextId);
    const doms = A.domains.filter(d => d.steps[nextId]);
    return `<section class="card hp-next">
      <div class="card-h"><h3><span class="hp-n">${icon('arrow')}</span>After certification: Cyber Trust ${esc(name)}</h3>
        ${modelled ? `<button type="button" class="btn sm ghost no-print" data-target="${nextId}">${icon('award')} Set ${esc(name)} as target</button>` : `<a class="btn sm ghost no-print" href="#/annexb/tiers">${icon('book')} Read about ${esc(name)}</a>`}</div>
      <p class="muted small pad">${T.rank === 0 ? 'Once the Cyber Essentials basics are in place, CSA suggests moving on to the Cyber Trust mark, which takes a risk-based approach.' : `What ${esc(name)} adds on top of ${esc(T.tier)}, by domain.`}${modelled ? '' : ' AuditPilot summarises this tier but does not assess it.'}</p>
      <ul class="hp-next-l">${doms.map(d => `<li><b>${esc(d.id)} ${esc(d.name)}</b><span>${esc(d.steps[nextId])}</span></li>`).join('')}</ul>
    </section>`;
  }

  function render() {
    const p = Store.profile, T = Store.target(), trust = T.rank > 0, P = Store.plan;
    const ph = phases(), n = PHASES.map(x => ph[x.id].length);
    const all = Store.applicableReqs().filter(r => Store.status(r.id) !== 'na');
    const met = all.filter(r => Store.status(r.id) === 'met').length;
    const v = trust ? Store.tierVerdict(T.id) : null;
    const blocking = n[0] + n[1];
    const applyBy = n[1] ? addDays(start(), 60) : n[0] ? addDays(start(), 30) : null;
    const showVapt = T.rank >= 3 || all.some(r => r.d === 'VA');
    const doms = Store.activeDomains();
    const byDom = d => ({ fix: ph.fix.filter(r => r.d === d.id).length, check: ph.check.filter(r => r.d === d.id).length });

    app.innerHTML = `<div class="wrap page hp">
      <div class="page-head">
        <div><span class="kicker">${icon('clipboard')} ${esc(C.name)} · Cybersecurity health plan</span><h1>Cybersecurity health plan</h1>
          <p class="muted">For <b>${esc(p.org)}</b>, built from the cyber health checkup against ${esc(trust ? `Cyber Trust ${T.tier}` : 'Cyber Essentials')}. It lists what to fix first, who does it and by when. Items drop off as evidence shows they are done.</p></div>
        <div class="head-actions no-print"><button class="btn ghost" id="hp-csv">${icon('download')} Download CSV</button><button class="btn primary" id="hp-print">${icon('printer')} Print / save PDF</button></div>
      </div>

      <section class="card hp-meta">
        <div class="hp-fields">
          <div><span>Organisation</span><b>${esc(p.org)}</b><small>${esc([p.sector, p.size].filter(Boolean).join(' · '))}</small></div>
          <div><span>Target</span><b>${esc(T.name)}</b><small>${esc(T.mark)}</small></div>
          <div><span>Checkup date</span><b>${fmt(p.refDate)}</b><small><button type="button" class="linkish no-print" data-profile>Change in the profile</button></small></div>
          <label><span>Plan starts</span><input class="hp-in no-print" type="date" data-plan="start" value="${esc(start())}"><b class="hp-pr">${fmt(start())}</b></label>
          <label class="wide"><span>Prepared by</span><input class="hp-in no-print" data-plan="by" value="${esc(P.by || '')}" placeholder="CISO-as-a-Service consultant or company"><b class="hp-pr">${esc(P.by || '')}</b></label>
        </div>
      </section>

      ${p.scope ? `<section class="card scope-box"><span>Certification scope${p.kind === 'roleplay' ? ' (role-play)' : ''}</span><div class="scope-body">${UI.scopeHtml(p.scope)}</div></section>` : ''}

      <div class="verdict ${blocking ? (n[0] ? 'no' : 'wait') : 'yes'}">${icon(blocking ? (n[0] ? 'alert' : 'clock') : 'shield')}<div>
        <b>${blocking ? `${n[0] ? plural(n[0], 'gap') + ' to fix' : ''}${n[0] && n[1] ? ' and ' : ''}${n[1] ? plural(n[1], 'item') + ' still to check' : ''} before applying for ${esc(T.name)}` : `Ready to apply for ${esc(T.name)}`}</b>
        <span>${blocking ? `Following this plan, the organisation can apply for certification after ${fmt(applyBy)}.` : 'Every mandatory item is met. Keep the evidence current, and see the readiness report for the full picture.'}
        ${trust ? ` Cyber Trust statements now: ${v.counts.yes} Yes, ${v.counts.no} No, ${v.counts.na} N/A, ${v.counts.open} still to answer, out of ${v.n}.` : ''}</span></div></div>

      <div class="kpis">
        <div class="kpi"><span>Met</span><b>${met}<small> / ${all.length}</small></b><em>items in place</em></div>
        <div class="kpi"><span>1 · Fix first</span><b class="${n[0] ? 'bad' : ''}">${n[0]}</b><em>gaps and partly met</em></div>
        <div class="kpi"><span>2 · Still to check</span><b>${n[1]}</b><em>no evidence or answer yet</em></div>
        <div class="kpi"><span>3 · Good practice</span><b>${n[2]}</b><em>not required for this target</em></div>
      </div>

      <section class="card hp-domcard">
        <div class="card-h"><h3>${icon('chart')} Health by domain</h3><span class="muted small">From the checkup<span class="no-print"> · <a href="#/checklist">Checklist</a> · <a href="#/report">Readiness report</a></span></span></div>
        <div class="tbl-wrap"><table class="tbl hp-dom"><thead><tr><th>Domain</th><th class="bar-col">Status</th><th class="num">Met</th><th class="num">Fix</th><th class="num">Check</th><th>Default owner</th></tr></thead><tbody>
          ${doms.map(d => { const s = Store.domainStats(d.id), b = byDom(d); return `<tr><td>${icon(d.icon)} ${esc(d.name)}${d.tier ? ' ' + UI.tierTag(d.tier) : ''}</td><td class="bar-col">${UI.stackBar(s.counts, s.total, d.name)}</td><td class="num">${s.counts.met}/${s.total}</td><td class="num ${b.fix ? 'bad' : ''}">${b.fix}</td><td class="num">${b.check}</td><td class="small">${esc(OWNER[d.id] || 'IT lead')}</td></tr>`; }).join('')}
        </tbody></table></div>
      </section>

      <section class="card hp-notes${P.notes ? '' : ' no-print'}">
        <div class="card-h"><h3>${icon('chat')} Summary for management</h3><span class="muted small">Written by the consultant; printed with the plan</span></div>
        <div class="pad"><div class="hp-pr hp-notes-pr">${esc(P.notes || '')}</div><textarea class="hp-in no-print" data-plan="notes" rows="4" placeholder="The main risks the checkup found, what the plan fixes first, and any decisions management needs to make.">${esc(P.notes || '')}</textarea></div>
      </section>

      ${PHASES.map((x, i) => phaseCard(x, i + 1, ph[x.id], T)).join('')}
      ${!blocking && !n[2] ? `<p class="allgood pad">${icon('check')} Nothing to fix: every item for ${esc(T.name)} is met or not applicable.</p>` : ''}

      ${nextTier(T)}

      <section class="card hp-csa">
        <div class="card-h"><h3>${icon('info')} Support through CSA’s ${esc(C.name)}</h3><a class="small no-print" href="${esc(C.url)}" target="_blank" rel="noopener">CSA’s page ${icon('link')}</a></div>
        <div class="pad"><p>${esc(C.what)} ${esc(C.funding)}</p>
          ${showVapt ? `<p>${icon('scan')} ${esc(C.vapt)}</p>` : ''}
          <p class="muted small">Funding terms change: check CSA’s page before relying on them (read ${esc(C.read)}). CSA does not endorse individual consultants.</p></div>
      </section>

      <section class="card hp-sign">
        <div class="card-h"><h3>${icon('file')} Sign-off</h3></div>
        <div class="hp-sign-g pad">
          <div><span>Prepared by</span><b>${esc(P.by || '')}</b><i></i><small>Name, signature and date</small></div>
          <div><span>Accepted for ${esc(p.org)}</span><b></b><i></i><small>Name, role, signature and date</small></div>
        </div>
      </section>

      <datalist id="hp-roles">${ROLES.map(r => `<option value="${esc(r)}">`).join('')}</datalist>
      <p class="muted small method">The plan is generated from the requirement statuses: evidence checks and answers, the newest input winning. Mandatory means a Cyber Essentials requirement or, under Cyber Trust, an item the tier requires. Owners and target dates are suggestions to adjust; they are kept in this browser only. This is a readiness aid, not a certification decision.</p>
    </div>`;
    wire();
  }

  function wire() {
    const root = app.firstElementChild;
    root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'hp-print') window.print();
      else if (b.id === 'hp-csv') download();
      else if ('profile' in b.dataset) Views.profileModal();
      else if (b.dataset.target) { Store.setProfile({ target: b.dataset.target }); UI.toast('Target set to Cyber Trust · ' + KB.TIER_NAME[b.dataset.target]); window.scrollTo({ top: 0, behavior: 'instant' }); }
    });
    root.addEventListener('change', e => {
      const t = e.target, d = t.dataset, val = t.value.trim();
      if (d.plan === 'start') { Store.setPlan({ start: val || undefined }); return; }   // due dates move with it: re-render
      const reset = !val && (d.owner || d.due);   // cleared: re-render to show the suggestion again
      quiet = !reset;   // otherwise the field already shows the value: keep the page as it is
      if (d.plan) Store.setPlan({ [d.plan]: val || undefined });
      else if (d.owner) Store.setPlanItem(d.owner, { owner: val || undefined });
      else if (d.due) Store.setPlanItem(d.due, { due: val || undefined });
      quiet = false;
      if (reset) return;
      const pr = t.parentElement.querySelector('.hp-pr');
      if (pr) pr.textContent = d.due ? (val ? fmt(val) : '') : val;
      if (d.plan === 'by') { const s = root.querySelector('.hp-sign-g b'); if (s) s.textContent = val; }
      if (d.plan === 'notes') root.querySelector('.hp-notes').classList.toggle('no-print', !val);
    });
  }

  function download() {
    const T = Store.target(), ph = phases();
    const head = ['Phase', 'ID', 'Clause', 'Cyber Trust statement', 'Domain', 'Item', 'Status', 'Action', 'Found in the checkup', 'Evidence that shows it is done', 'Owner', 'Target date'];
    const rows = [];
    PHASES.forEach((x, i) => ph[x.id].forEach(r => { const a = action(r, x);
      rows.push([`${i + 1}. ${x.title}`, r.id, r.clause, stmtOf(r), UI.domain(r.d).name, r.title, Store.STATUS[Store.status(r.id)].label, a.main + (a.more ? ' ' + a.more : ''), a.found, (r.evidence || []).join('\n'), owner(r), due(r, x)]); }));
    const cell = x => { const t = String(x == null ? '' : x); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const csv = '﻿' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `health-plan-${T.id}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  render();
  return Store.subscribe(() => { if (!quiet) render(); });
};
