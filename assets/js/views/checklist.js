/* Self-assessment checklist: every Cyber Trust preparedness statement for the selected tier, grouped by
   Annex B domain, with what is checked and the evidence to prepare. Answers fill in by themselves from
   verified evidence and the guided assessment; any statement can also be answered here. The tier pass
   rule (§4.9.3) is checked live with Store.tierVerdict, the same rule the readiness report uses. */
window.Views = window.Views || {};
Views.checklist = function (app, args) {
  const { icon, esc } = UI;
  const FKEY = 'auditpilot.checklist.firm';
  let firm = localStorage.getItem(FKEY) !== '0';      // notes for the certification scope's three service lines (kb-firm.js)
  let filter = 'all', quiet = false;
  const ANS = { yes: 'Yes', no: 'No', na: 'N/A', open: 'To answer' };
  const WHEN = { cloud: 'you use cloud services', ai: 'staff use AI tools', pd: 'you hold substantive personal data', byod: 'staff use personal devices', dev: 'you develop software' };
  const SRC = { checklist: 'Your answer', assistant: 'From the guided assessment', 'follow-up': 'From the guided assessment' };
  const TO = { yes: 'met', no: 'gap', na: 'na' };                   // button → requirement status
  const BTN = { met: 'yes', gap: 'no', partial: 'no', na: 'na' };   // requirement status → highlighted button
  const tiers = KB.targets.filter(t => t.rank > 0);
  const stmtsOf = t => KB.trust.filter(s => KB.RANK[s.tier] <= t.rank);
  const bdom = s => s.id.split('.').slice(0, 2).join('.');
  const domName = id => (KB.annexB.domains.find(d => d.id === id) || {}).name || '';
  const anchor = id => 'cl-' + id.replace('.', '-');
  const pctTxt = v => (Math.round(v * 10) / 10).toString().replace(/\.0$/, '') + '%';
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  // the Cyber Essentials items behind a B.x.1 / B.x.2 statement, as Store.stmtResult counts them
  const ceItems = st => KB.requirements.filter(r => !r.tier && r.level === st.ce.level && KB.ceSecs(r).some(x => st.ce.secs.includes(x)) && KB.inTarget(r, Store.profile));

  // where a requirement's current status comes from
  function basis(reqId) {
    const req = Store.reqById[reqId];
    if (!Store.applicable(req)) return { kind: 'scope', text: req.when ? `Not applicable: only if ${WHEN[req.when]} (organisation profile)` : 'Not in your target' };
    const a = Store.state.answers[reqId], ev = Store.checksFor(reqId);
    const evAt = ev.reduce((m, c) => Math.max(m, c.at || 0), 0);
    if (a && (!ev.length || a.at >= evAt)) return { kind: a.source === 'checklist' ? 'self' : 'assistant', text: SRC[a.source] || 'Answered', note: a.note, status: a.status };
    if (ev.length) {
      const w = ev.find(c => c.r === 'fail') || ev.find(c => c.r === 'warn') || ev.find(c => c.r === 'unknown') || ev[0];
      return { kind: 'evidence', text: 'From verified evidence', note: w.msg + (w.docName ? ` (${w.docName})` : ''), r: w.r };
    }
    return { kind: 'none', text: 'Not answered yet' };
  }

  function buttons(reqId, status, opts) {
    const o = opts || {}, on = BTN[status];
    const list = o.noNA ? ['yes', 'no'] : ['yes', 'no', 'na'];
    return `<div class="cl-btns${o.mini ? ' mini' : ''}" role="group" aria-label="Answer ${esc(o.label || reqId)}">${list.map(k =>
      `<button type="button" class="cl-b b-${k}${on === k ? ' on' : ''}" data-ans="${TO[k]}" data-req="${reqId}" aria-pressed="${on === k}">${ANS[k]}</button>`).join('')}</div>`;
  }

  /* ------------------------------ one statement ------------------------------ */
  function item(st, r) {
    const fnote = firm && KB.firm && KB.firm.stmts[st.id];
    let body, side;
    if (st.req) {
      const req = Store.reqById[st.req], b = basis(st.req), scoped = b.kind === 'scope';
      const ph = { met: 'Where the evidence is, e.g. a file name or link', gap: 'What is missing, and the plan to fix it', na: 'Why it doesn’t apply (the assessor will ask)' }[b.status] || 'Note';
      body = `<p class="cl-ask">${esc(req.ask)}${req.when ? ` <span class="muted">Only if ${esc(WHEN[req.when])}.</span>` : ''}</p>
        <div class="cl-cols${fnote ? '' : ' one'}">
          <div><h5>${icon('file')} Evidence to prepare</h5><ul class="dots">${req.evidence.map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>
          ${fnote ? `<div class="cl-firm"><h5>${icon('scan')} ${esc(KB.firm.label)}</h5><p>${esc(fnote)}</p></div>` : ''}
        </div>
        ${Store.profile.ot && req.ot ? `<div class="ot-note">${icon('cpu')}<span><b>For OT:</b> ${esc(req.ot)}</span></div>` : ''}
        ${r.ans === 'no' && req.fix ? `<p class="cl-fix">${icon('arrow')}<span><b>How to fix:</b> ${esc(req.fix)}</span></p>` : ''}`;
      side = `<span class="ans-tag a-${r.ans}">${ANS[r.ans]}</span>
        <div class="cl-src s-${b.kind}">${b.kind === 'evidence' ? UI.resultIcon(b.r) : b.kind === 'self' ? icon('check') : b.kind === 'assistant' ? icon('chat') : b.kind === 'scope' ? icon('minus') : icon('dot')}<span><b>${esc(b.text)}</b>${b.kind !== 'self' && b.note ? `<em>${esc(b.note)}</em>` : ''}</span></div>
        ${scoped ? `<button type="button" class="linkish small" data-profile>Change the profile</button>` : buttons(st.req, Store.status(st.req), { label: st.id })}
        ${b.kind === 'self' ? `<input class="cl-note" data-note="${st.req}" value="${esc(b.note)}" placeholder="${esc(ph)}" aria-label="Note for ${st.id}">
          <button type="button" class="linkish small" data-clear="${st.req}">Clear my answer</button>` : ''}`;
    } else {
      const items = ceItems(st), on = items.filter(x => Store.applicable(x));
      const met = on.filter(x => Store.status(x.id) === 'met').length;
      body = `<p class="cl-ask">Yes only when every Cyber Essentials ${st.ce.level === 'shall' ? 'requirement' : 'recommendation'} below is met. Answer each one, or let the evidence you verify do it.</p>
        <ul class="cl-ce">${items.map(x => { const app_ = Store.applicable(x), s = Store.status(x.id);
          return `<li class="${app_ ? '' : 'dim'}"><span class="req-id">${x.id}</span><div><b>${esc(x.title)}</b>${x.when ? ` <span class="muted small">only if ${esc(WHEN[x.when])}</span>` : ''}<div class="muted small">${esc((x.evidence || [])[0] || '')}</div></div>
            <div class="cl-ce-side">${app_ ? `${UI.statusPill(s, true)}${buttons(x.id, s, { mini: true, noNA: true, label: x.id })}` : '<span class="muted small">Not applicable</span>'}</div></li>`; }).join('')}</ul>
        ${fnote ? `<div class="cl-firm solo"><h5>${icon('scan')} ${esc(KB.firm.label)}</h5><p>${esc(fnote)}</p></div>` : ''}`;
      side = `<span class="ans-tag a-${r.ans}">${ANS[r.ans]}</span>
        <div class="cl-src"><span class="res res-${met === on.length && on.length ? 'met' : 'review'}">${icon('layers')}</span><span><b>${met} of ${on.length} items met</b><em>Counts as Yes when all are met</em></span></div>`;
    }
    return `<article class="cl-item a-${r.ans}" id="st-${st.id.replace(/\./g, '-')}">
      <div class="cl-main"><div class="cl-h"><b class="cl-id">${st.id}</b>${UI.tierTag(st.tier)}<span>${esc(st.title)}</span></div>${body}</div>
      <div class="cl-side">${side}</div></article>`;
  }

  /* --------------------------------- page --------------------------------- */
  function verdict(T, v) {
    const c = v.counts;
    let cls = 'no', ic = 'alert', head;
    if (v.verdict === 'pass') { cls = 'yes'; ic = 'shield'; head = `Meets the ${T.tier} pass rule`; }
    else if (v.verdict === 'open') { cls = 'wait'; ic = 'clock'; head = `In progress: ${c.open} of ${v.n} statements still to answer`; }
    else {
      const why = [c.no ? `${plural(c.no, 'statement')} answered “No”` : '',
        T.rank === 1 && c.na ? `${c.na} answered “Not applicable” (Supporter allows none)` : '',
        T.rank > 1 && v.pctNa >= 20 ? `“Not applicable” is ${pctTxt(v.pctNa)} (must stay under 20%)` : ''].filter(Boolean);
      head = `Not met yet: ${why.join(' and ') || 'fewer than 80% “Yes”'}${c.open ? ` · ${c.open} still to answer` : ''}`;
    }
    const rule = T.rank === 1 ? 'Supporter needs every statement answered “Yes” (§4.9.3).'
      : `${T.tier} counts all ${v.n} statements of tiers 1–${T.rank} together: no “No” answers, fewer than 20% “Not applicable” and at least 80% “Yes” (§4.9.3).`;
    return `<div class="verdict ${cls}">${icon(ic)}<div><b>${head}</b><span>${rule} This is a readiness check: the certification body makes the decision.</span></div></div>`;
  }

  function render() {
    const T = Store.target();
    if (!T.rank) {
      app.innerHTML = `<div class="wrap page cl">
        <div class="page-head"><div><span class="kicker">${icon('clipboard')} Self-assessment checklist</span><h1>Cyber Trust self-assessment checklist</h1>
          <p class="muted">The preparedness statements an assessor checks for a Cyber Trust tier, with what is checked and the evidence to prepare. Your target is Cyber Essentials, which is assessed on its requirements instead: see the <a href="#/report">readiness report</a>.</p></div></div>
        <section class="card"><div class="card-h"><h3>${icon('award')} Choose a tier to open its checklist</h3><span class="muted small">This also sets your target</span></div>
          <div class="cl-tiers pad">${tiers.map(t => `<button type="button" class="chip" data-tier="${t.id}">${esc(t.tier)} · ${stmtsOf(t).length} statements</button>`).join('')}</div></section></div>`;
      wire();
      return;
    }
    const v = Store.tierVerdict(T.id), c = v.counts;
    const res = Object.fromEntries(v.stmts.map(s => [s.id, s]));
    const groups = [];
    for (const s of v.stmts) { const id = bdom(s); let g = groups.find(x => x.id === id); if (!g) groups.push(g = { id, list: [] }); g.list.push(s); }
    const shown = s => filter === 'all' || s.ans === filter;
    const F = [['all', 'All', v.n], ['open', 'To answer', c.open], ['no', 'No', c.no], ['na', 'N/A', c.na], ['yes', 'Yes', c.yes]];

    const p = Store.profile;
    app.innerHTML = `<div class="wrap page cl">
      <div class="page-head">
        <div><span class="kicker">${icon('clipboard')} Self-assessment checklist · ${esc(T.name)}</span><h1>${esc(T.tier)} self-assessment checklist</h1>
          <p class="muted">The ${v.n} statements an assessor checks for ${esc(T.tier)}, in ${groups.length} domains. Tiers build on each other, so this includes ${T.rank > 1 ? 'every statement of the tiers below' : 'only the Supporter statements'}. Each one shows what is checked and the evidence to prepare.</p></div>
        <div class="head-actions no-print"><a class="btn ghost" href="#/plan">${icon('clipboard')} Health plan</a><button class="btn ghost" id="cl-csv">${icon('download')} Download CSV</button><button class="btn primary" id="cl-print">${icon('printer')} Print / save PDF</button></div>
      </div>

      ${p.scope ? `<section class="card scope-box"><span>Certification scope${p.kind === 'roleplay' ? ' (role-play)' : ''}</span><div class="scope-body">${UI.scopeHtml(p.scope)}</div></section>` : ''}

      <div class="note-bar cl-how">${icon('info')}<span><b>Answers fill in by themselves.</b> A statement turns “Yes” when evidence you upload on <a href="#/verify">Evidence verification</a> passes its checks, or when you answer it in the <a href="#/assistant">Guided assessment</a>. You can also answer any statement here. The newest input wins, and the pass rule below updates as you go.</span></div>

      ${verdict(T, v)}

      <div class="kpis">
        <div class="kpi"><span>“Yes”</span><b>${c.yes}<small> / ${v.n}</small></b><em>${pctTxt(v.pctYes)} · needs ${T.rank === 1 ? '100%' : 'at least 80%'}</em></div>
        <div class="kpi"><span>“No”</span><b class="${c.no ? 'bad' : ''}">${c.no}</b><em>must be 0</em></div>
        <div class="kpi"><span>“Not applicable”</span><b>${c.na}</b><em>${pctTxt(v.pctNa)} · ${T.rank === 1 ? 'none allowed' : 'must stay under 20%'}</em></div>
        <div class="kpi"><span>Still to answer</span><b>${c.open}</b><em>answer here or in the guided assessment</em></div>
      </div>

      <div class="cl-bar no-print">
        <div class="cl-tiers" role="group" aria-label="Tier"><span class="cl-lbl">Tier</span>${tiers.map(t => `<button type="button" class="chip${t.id === T.id ? ' pri' : ''}" data-tier="${t.id}" aria-pressed="${t.id === T.id}">${esc(t.tier)} <small>${stmtsOf(t).length}</small></button>`).join('')}</div>
        <div class="cl-filter" role="group" aria-label="Show"><span class="cl-lbl">Show</span>${F.map(([k, l, n]) => `<button type="button" class="chip${filter === k ? ' pri' : ''}" data-filter="${k}" aria-pressed="${filter === k}">${l} <small>${n}</small></button>`).join('')}</div>
        <label class="cl-toggle"><input type="checkbox" id="cl-firm" ${firm ? 'checked' : ''}> ${esc(KB.firm.toggle)}</label>
      </div>

      <nav class="cl-jump no-print" aria-label="Domains">${groups.map(g => { const y = g.list.filter(s => s.ans === 'yes').length, na = g.list.filter(s => s.ans === 'na').length;
        return `<button type="button" class="cl-dchip${y + na === g.list.length ? ' done' : g.list.some(s => s.ans === 'no') ? ' bad' : ''}" data-jump="${anchor(g.id)}" title="${y} Yes${na ? `, ${na} N/A` : ''} of ${g.list.length}">${esc(g.id)} <span>${esc(domName(g.id))}</span> <small>${y + na}/${g.list.length}</small></button>`; }).join('')}</nav>

      ${groups.filter(g => g.list.some(shown)).map(g => { const y = g.list.filter(s => s.ans === 'yes').length, dn = firm && KB.firm && KB.firm.domains[g.id];
        return `<section class="card cl-dom" id="${anchor(g.id)}">
          <div class="card-h"><h3>${esc(g.id)} ${esc(domName(g.id))}</h3><span class="muted small">${y} of ${plural(g.list.length, 'statement')} “Yes” · <a href="#/library/${g.list[0].d}">Evidence library</a></span></div>
          ${dn ? `<p class="cl-dnote">${icon('scan')}<span>${esc(dn)}</span></p>` : ''}
          ${g.list.filter(shown).map(s => item(s, res[s.id])).join('')}
        </section>`; }).join('') || `<p class="allgood pad">${icon('check')} Nothing matches this filter.</p>`}

      <p class="muted small method">Statement wording is paraphrased from Annex B of the Cyber Trust mark (2025 edition); check the official document before you submit. A statement is “Yes” when its item is met, “No” when it is a gap or partly met, and still to answer while it is unanswered or waiting for evidence. B.x.1 and B.x.2 are “Yes” only when all their Cyber Essentials items are met. Your answers are kept in this browser only.</p>
    </div>`;
    wire();
  }

  function wire() {
    const root = app.firstElementChild;
    root.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const d = b.dataset;
      if (d.ans) {
        const a = Store.state.answers[d.req];
        Store.answer(d.req, d.ans, a && a.source === 'checklist' && a.status === d.ans ? a.note : '', 'checklist');
      } else if (d.clear) Store.clearAnswer(d.clear);
      else if (d.filter) { filter = d.filter; render(); }
      else if (d.tier) { if (d.tier !== Store.profile.target) { filter = 'all'; Store.setProfile({ target: d.tier }); UI.toast('Target set to Cyber Trust · ' + KB.TIER_NAME[d.tier]); } }
      else if (d.jump) { const t = document.getElementById(d.jump); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      else if ('profile' in d) Views.profileModal();
      else if (b.id === 'cl-print') window.print();
      else if (b.id === 'cl-csv') download();
    });
    root.addEventListener('change', e => {
      const t = e.target;
      if (t.id === 'cl-firm') { firm = t.checked; localStorage.setItem(FKEY, firm ? '1' : '0'); render(); }
      else if (t.dataset.note) {
        const a = Store.state.answers[t.dataset.note]; if (!a) return;
        quiet = true; Store.answer(t.dataset.note, a.status, t.value.trim(), 'checklist'); quiet = false;   // nothing else changes: keep the page as it is
      }
    });
  }

  /* ------------------------------ CSV download ------------------------------ */
  function download() {
    const T = Store.target(), v = Store.tierVerdict(T.id);
    const head = ['Statement', 'Domain', 'Tier', 'Title', 'What is checked', 'Evidence to prepare', ...(firm ? [KB.firm.label] : []), 'Answer', 'Based on', 'Note'];
    const rows = v.stmts.map(s => {
      let what, ev, based, note = '';
      if (s.req) {
        const req = Store.reqById[s.req], b = basis(s.req);
        what = req.ask + (req.when ? ` Only if ${WHEN[req.when]}.` : '');
        ev = req.evidence.join('\n');
        based = b.text; note = b.note || '';
      } else {
        const items = ceItems(s);
        what = 'All of: ' + items.map(x => `${x.id} ${x.title}${x.when ? ` (only if ${WHEN[x.when]})` : ''}: ${Store.applicable(x) ? Store.STATUS[Store.status(x.id)].label : 'Not applicable'}`).join('\n');
        ev = items.map(x => `${x.id}: ${(x.evidence || [])[0] || ''}`).join('\n');
        const on = items.filter(x => Store.applicable(x));
        based = `${on.filter(x => Store.status(x.id) === 'met').length} of ${on.length} Cyber Essentials items met`;
      }
      return [s.id, `${bdom(s)} ${domName(bdom(s))}`, KB.TIER_NAME[s.tier], s.title, what, ev, ...(firm ? [(KB.firm && KB.firm.stmts[s.id]) || ''] : []), ANS[s.ans], based, note];
    });
    const cell = x => { const t = String(x == null ? '' : x); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const csv = '﻿' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `cyber-trust-${T.id}-checklist.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  render();
  // deep link: #/checklist/B-18 scrolls to that domain once the page has laid out
  if (args && args[0]) {
    const go = () => { const t = document.getElementById('cl-' + args[0]); if (t) t.scrollIntoView({ block: 'start', behavior: 'instant' }); };
    document.readyState === 'complete' ? setTimeout(go, 0) : window.addEventListener('load', go, { once: true });
  }
  return Store.subscribe(() => { if (!quiet) render(); });
};
