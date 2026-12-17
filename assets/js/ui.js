/* Shared UI helpers, icons and components */
window.UI = (function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // minimal inline markdown: **bold**, `code`
  const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`(.+?)`/g, '<code>$1</code>').replace(/\n/g, '<br>');

  const P = {
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/><path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3"/>',
    backup: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
    cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/>',
    bug: '<path d="m8 2 1.88 1.88M14.12 3.88 16 2M9 7.13v-1a3 3 0 1 1 6 0v1"/><path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6z"/><path d="M12 20v-9M6.53 9C4.6 8.8 3 7.1 3 5M6 13H2M3 21c0-2.1 1.7-3.9 3.8-4M20.97 5c0 2.1-1.6 3.8-3.5 4M22 13h-4M17.2 17c2.1.1 3.8 1.9 3.8 4"/>',
    key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
    alert: '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4M12 17h.01"/>',
    clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5M12 3v12"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    half: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    dot: '<circle cx="12" cy="12" r="4"/>',
    minus: '<path d="M5 12h14"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01"/>',
    spark: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
    clip: '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
    arrow: '<path d="M5 12h14M12 5l7 7-7 7"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 15v3M12 10v8M17 6v12"/>',
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5M3 21v-5h5"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
    printer: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    building: '<rect x="4" y="2" width="16" height="20" rx="1"/><path d="M9 22v-4h6v4M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01"/>',
    cross: '<path d="M16 3h5v5M8 21H3v-5M21 3l-7 7M3 21l7-7"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    network: '<rect x="9" y="2" width="6" height="6" rx="1"/><rect x="2" y="16" width="6" height="6" rx="1"/><rect x="16" y="16" width="6" height="6" rx="1"/><path d="M5 16v-3h14v3M12 8v5"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
    phone: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
    code: '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',
    scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3"/><path d="m16 16-1.9-1.9"/>',
    award: '<circle cx="12" cy="8" r="6"/><path d="M15.48 12.89 17 22l-5-3-5 3 1.52-9.11"/>',
  };
  const icon = (n, cls) => `<svg class="ic ${cls || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || P.dot}</svg>`;

  const domain = id => KB.domains.find(d => d.id === id);

  function statusPill(s, small) {
    const S = Store.STATUS[s] || Store.STATUS.todo;
    return `<span class="pill st-${S.cls}${small ? ' sm' : ''}">${icon(S.icon)}${S.label}</span>`;
  }
  const RES = { pass: ['met', 'check', 'Pass'], warn: ['partial', 'half', 'Partial'], fail: ['gap', 'x', 'Fail'], unknown: ['review', 'help', 'Unclear'], info: ['info', 'info', 'Info'] };
  function resultIcon(r) { const x = RES[r] || RES.unknown; return `<span class="res res-${x[0]}" title="${x[2]}">${icon(x[1])}</span>`; }
  // pass a requirement for a tier-aware tag (Cyber Trust statements, CE recommendations that a tier makes mandatory)
  function levelTag(x) {
    const req = typeof x === 'object' ? x : null, level = req ? req.level : x;
    if (req && req.tier) return tierTag(req.tier, 'Cyber Trust ' + KB.TIER_NAME[req.tier] + ' statement: must be answered “Yes” (or justified as not applicable) to certify at this tier');
    if (req && level === 'should' && Store.mandatory(req)) return '<span class="lvl shall" title="A Cyber Essentials recommendation. Cyber Trust Practitioner and above require all recommendations (B.x.2), so it must be met.">Required</span>';
    return level === 'shall' ? '<span class="lvl shall" title="Requirement: must be met to certify">Requirement</span>' : '<span class="lvl should" title="Recommendation: good practice">Recommended</span>';
  }
  const tierTag = (tier, title) => `<span class="lvl tier t-${tier}" title="${esc(title || 'Cyber Trust ' + KB.TIER_NAME[tier] + ' tier')}">${KB.TIER_NAME[tier]}</span>`;
  // the clause reference shown for a domain under the selected target
  const domainRef = d => Store.isTrust() ? d.ct : d.ce;

  function ring(pct, size, stroke, label) {
    size = size || 56; stroke = stroke || 6;
    const r = (size - stroke) / 2, c = 2 * Math.PI * r, off = c * (1 - pct / 100);
    return `<div class="ring" style="width:${size}px;height:${size}px" role="img" aria-label="${pct}% ${label || ''}">
      <svg viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" class="ring-bg"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" class="ring-fg" stroke-dasharray="${c}" stroke-dashoffset="${off}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>
      <span>${pct}<small>%</small></span></div>`;
  }

  // stacked status bar with hover tooltip (counts are also printed as text nearby)
  const BAR_ORDER = ['met', 'partial', 'gap', 'review', 'pending', 'todo'];
  function stackBar(counts, total, title) {
    if (!total) return '<div class="sbar empty"></div>';
    return `<div class="sbar" role="img" aria-label="${esc(title || '')}: ${BAR_ORDER.filter(k => counts[k]).map(k => counts[k] + ' ' + Store.STATUS[k].label).join(', ')}">${BAR_ORDER.filter(k => counts[k]).map(k =>
      `<span class="seg st-${k}" style="flex:${counts[k]}" data-tip="${esc(Store.STATUS[k].label)}: ${counts[k]} of ${total}"></span>`).join('')}</div>`;
  }

  function toast(msg, kind) {
    const t = document.getElementById('toast');
    t.innerHTML = `${icon(kind === 'error' ? 'alert' : 'check')}<span>${esc(msg)}</span>`;
    t.className = 'toast show ' + (kind || '');
    clearTimeout(t._t); t._t = setTimeout(() => { t.className = 'toast'; }, 3200);
  }

  function modal(html, onMount) {
    const root = document.getElementById('modal-root');
    root.innerHTML = `<div class="modal-bg"><div class="modal" role="dialog" aria-modal="true"><button class="modal-x" aria-label="Close">${icon('x')}</button>${html}</div></div>`;
    const close = () => { root.innerHTML = ''; document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    root.querySelector('.modal-bg').addEventListener('click', e => { if (e.target.classList.contains('modal-bg')) close(); });
    root.querySelector('.modal-x').addEventListener('click', close);
    onMount && onMount(root.querySelector('.modal'), close);
    return close;
  }

  // floating tooltip for [data-tip]
  let tipEl = null;
  document.addEventListener('mouseover', e => {
    const el = e.target.closest('[data-tip]');
    if (!el) { if (tipEl) tipEl.style.opacity = 0; return; }
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tip'; document.body.appendChild(tipEl); }
    tipEl.textContent = el.dataset.tip;
    const r = el.getBoundingClientRect();
    tipEl.style.opacity = 1;
    const w = tipEl.offsetWidth;
    tipEl.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    tipEl.style.top = (r.top + window.scrollY - tipEl.offsetHeight - 8) + 'px';
  });

  const fmtSize = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
  const fmtTime = t => new Date(t).toLocaleString('en-SG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  /* ---------------- evidence result rendering (shared) ---------------- */
  function docTypeName(d) { return d.typeId && Engine.TYPES[d.typeId] ? Engine.TYPES[d.typeId].name : 'Unrecognised document'; }

  function fieldsTable(d, limit) {
    const trust = Store.isTrust();
    const rows = (d.fields || []).filter(f => f.value !== undefined && (trust || !f.ct)).slice(0, limit || 99);
    if (!rows.length) return '<p class="muted small">No structured fields were extracted.</p>';
    return `<table class="fields"><tbody>${rows.map(f => {
      const missing = f.value === '—' || f.value === 'Not found' || f.value === 'None found' || f.value === 'Not shown' || f.value === 'No';
      return `<tr><th>${esc(f.label)}</th><td><span class="fv ${missing ? 'missing' : ''}">${esc(f.value)}</span>${f.snippet ? `<span class="snip" title="Source text">“${esc(f.snippet)}”</span>` : ''}</td></tr>`;
    }).join('')}</tbody></table>`;
  }

  function checksList(checks, opts) {
    const o = opts || {};
    if (!checks.length) return '<p class="muted small">No requirement checks apply to this document.</p>';
    return `<ul class="checks">${checks.map(c => {
      const req = Store.reqById[c.req];
      return `<li class="chk r-${c.r}">${resultIcon(c.r)}<div><div class="chk-h"><a class="req-id" href="#/library/${req ? req.d : ''}" title="${esc(req ? req.title : '')}">${esc(c.req)}</a><span class="chk-l">${esc(c.label)}</span>${req ? `<span class="clause">${esc(req.clause)}</span>` : ''}</div>
        <div class="chk-m">${esc(c.msg)}</div>${o.showDoc && c.docName ? `<div class="chk-src">${icon(c.cross ? 'cross' : 'file')}${esc(c.docName)}</div>` : ''}</div></li>`;
    }).join('')}</ul>`;
  }

  // a certification scope statement: plain lines are paragraphs, lines starting with • or - are list items
  function scopeHtml(text) {
    const out = []; let list = [];
    const flush = () => { if (list.length) { out.push('<ul>' + list.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>'); list = []; } };
    String(text || '').split(/\n+/).map(x => x.trim()).filter(Boolean).forEach(x => {
      const m = x.match(/^[•\-*]\s*(.+)$/);
      if (m) list.push(m[1]); else { flush(); out.push('<p>' + esc(x) + '</p>'); }
    });
    flush();
    return out.join('');
  }
  // "Role-play organisation", "Demo organisation" or just "Organisation"
  const orgKind = p => ({ roleplay: 'Role-play organisation', demo: 'Demo organisation' })[(p || Store.profile).kind] || 'Organisation';

  return { esc, md, icon, domain, scopeHtml, orgKind, statusPill, resultIcon, levelTag, tierTag, domainRef, ring, stackBar, toast, modal, fmtSize, fmtTime, docTypeName, fieldsTable, checksList, BAR_ORDER };
})();
