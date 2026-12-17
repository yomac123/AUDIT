/* =====================================================================
   Feature 2: Automated evidence verification
   ===================================================================== */
window.Views = window.Views || {};
Views.verify = (function () {
  const { icon, esc } = UI;
  const V = { selected: null, queue: [], busy: false, live: null, tab: 'results' };
  let root = null;
  const $ = s => root && root.querySelector(s);
  const samples = () => window.SAMPLES || [];
  // is a sample's evidence type part of the selected target? (Cyber Trust tier types need that tier)
  const inTarget = s => { const t = Engine.TYPES[s.docType]; return !t.tier || (Store.isTrust() && KB.RANK[t.tier] <= Store.target().rank); };
  const STAGES = [['read', 'Read file', 'upload'], ['extract', 'Extract text', 'file'], ['classify', 'Classify document', 'layers'], ['fields', 'Extract fields', 'search'], ['evaluate', 'Evaluate checks', 'shield']];

  async function sampleFile(s) {
    try { const r = await fetch(s.file); if (!r.ok) throw new Error(r.status); return new File([await r.blob()], s.name, { type: s.mime }); }
    catch (e) { return new File([s.text], s.name, { type: s.mime }); }
  }

  function enqueue(items) { V.queue.push(...items); renderRegister(); pump(); }
  async function pump() {
    if (V.busy) return;
    const job = V.queue.shift();
    if (!job) { renderRegister(); return; }
    V.busy = true;
    const file = job.file || await sampleFile(job.sample);
    V.live = { name: file.name, stage: 'read', p: 0, msg: '', log: [] };
    V.selected = null; render();
    try {
      const rec = await Engine.analyse(file, {
        ctx: Store.ctx(), source: job.sample ? 'sample' : 'upload', fallbackText: job.sample && job.sample.text,
        onStage: (s, p, m) => {
          const L = V.live; if (!L) return;
          if (L.stage !== s && L.msg) L.log.push([L.stage, L.msg]);
          L.stage = s; L.p = p; L.msg = m;
          if (p === 1) { L.log.push([s, m]); L.msg = ''; }
          renderLive();
        },
      });
      Store.addDoc(rec);
      V.selected = rec.id;
      const issues = rec.checks.filter(c => c.r !== 'pass').length;
      UI.toast(rec.typeId ? `${rec.name}: ${rec.checks.length} checks, ${issues} need attention` : `${rec.name}: not recognised as an evidence type`, rec.typeId ? undefined : 'error');
    } catch (e) {
      UI.toast(`${file.name}: ${e.message}`, 'error');
    }
    V.live = null; V.busy = false;
    render();
    pump();
  }

  /* ------------------------------- rendering ------------------------------- */
  function sampleCards() {
    return samples().map((s, i) => {
      const d = UI.domain(s.domain);
      const done = Store.state.docs.some(x => x.name === s.name);
      const tier = Engine.TYPES[s.docType].tier, off = tier && !inTarget(s);
      return `<div class="smp${done ? ' done' : ''}${off ? ' off' : ''}">
        <div class="smp-ic ${s.kind}">${icon(s.kind === 'image' ? 'image' : 'file')}<span>${s.kind === 'image' ? 'PNG' : 'PDF'}</span></div>
        <div class="smp-b"><b title="${esc(s.name)}">${esc(s.title)}</b><small>${icon(d.icon)} ${esc(d.name)}${tier ? ' ' + UI.tierTag(tier, off ? 'Cyber Trust ' + KB.TIER_NAME[tier] + ' evidence: outside your current target, so its checks are switched off' : null) : ''}</small></div>
        <div class="smp-a"><a class="icon-btn sm" href="${esc(s.file)}" target="_blank" rel="noopener" title="Open the sample file">${icon('eye')}</a>
        <button class="btn sm ${done ? 'ghost' : 'primary'}" data-s="${i}">${done ? 'Re-run' : 'Verify'}</button></div></div>`;
    }).join('');
  }

  function renderRegister() {
    const el = $('#register'); if (!el) return;
    const docs = [...Store.state.docs].reverse();
    const queued = V.queue.map(j => (j.file ? j.file.name : j.sample.name));
    el.innerHTML = `<div class="card-h"><h3>${icon('layers')} Evidence register</h3><span class="muted small">${docs.length} file${docs.length === 1 ? '' : 's'}</span></div>
      ${!docs.length && !queued.length && !V.live ? '<p class="muted small pad">Nothing verified yet. Upload a file or run a sample.</p>' : ''}
      <ul class="reg">
        ${V.live ? `<li class="reg-i live"><span class="spin"></span><div><b>${esc(V.live.name)}</b><small>Processing…</small></div></li>` : ''}
        ${queued.map(n => `<li class="reg-i queued">${icon('clock')}<div><b>${esc(n)}</b><small>Queued</small></div></li>`).join('')}
        ${docs.map(d => {
          const p = d.checks.filter(c => c.r === 'pass').length, iss = d.checks.length - p;
          return `<li class="reg-i${V.selected === d.id ? ' sel' : ''}" data-id="${d.id}">${icon(d.kind === 'image' ? 'image' : 'file')}<div><b>${esc(d.name)}</b><small>${esc(UI.docTypeName(d))}</small></div>
            <span class="reg-c"><span class="ok">${icon('check')}${p}</span>${iss ? `<span class="bad">${icon('alert')}${iss}</span>` : ''}</span>
            <button class="icon-btn sm del" data-del="${d.id}" title="Remove">${icon('trash')}</button></li>`;
        }).join('')}
      </ul>`;
    el.querySelectorAll('.reg-i[data-id]').forEach(li => li.onclick = e => { if (e.target.closest('.del')) return; V.selected = li.dataset.id; V.tab = 'results'; render(); });
    el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { Store.removeDoc(b.dataset.del); if (V.selected === b.dataset.del) V.selected = null; render(); });
  }

  function renderLive() {
    const el = $('#live'); if (!el) return;
    const L = V.live;
    if (!L) { el.innerHTML = ''; return; }
    const idx = STAGES.findIndex(s => s[0] === L.stage);
    el.innerHTML = `<div class="card live-card"><div class="card-h"><h3><span class="spin"></span> Verifying ${esc(L.name)}</h3></div>
      <ol class="stages">${STAGES.map((s, i) => {
        const done = i < idx || (i === idx && L.p === 1);
        const msg = (L.log.filter(x => x[0] === s[0]).map(x => x[1]).pop()) || (i === idx ? L.msg : '');
        return `<li class="${done ? 'done' : i === idx ? 'now' : ''}"><span class="st-ic">${done ? icon('check') : icon(s[2])}</span><div><b>${s[1]}</b><small>${esc(msg || (i > idx ? 'Waiting' : ''))}</small>
          ${i === idx && !done && L.stage === 'extract' ? `<div class="pl-bar"><i style="width:${Math.round((L.p || 0) * 100)}%"></i></div>` : ''}</div></li>`;
      }).join('')}</ol></div>`;
  }

  function scoreBars(d) {
    if (!d.scores) return '';
    const top = Object.entries(d.scores).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const max = top[0][1] || 1;
    return `<div class="scores" aria-label="Classification scores">${top.map(([k, v]) => `<div class="sc-row${k === d.typeId ? ' best' : ''}"><span>${esc(Engine.TYPES[k].name)}</span><span class="sc-bar"><i style="width:${Math.round((v / max) * 100)}%" data-tip="Keyword evidence score: ${v}"></i></span><b>${v}</b></div>`).join('')}</div>`;
  }

  const offTarget = d => d.typeId && Engine.TYPES[d.typeId].tier && !d.checks.length && !inTarget({ docType: d.typeId });
  function detail(d) {
    const byReq = {};
    for (const c of d.checks) (byReq[c.req] = byReq[c.req] || []).push(c);
    const issues = d.checks.filter(c => c.r !== 'pass');
    const typeOpts = `<option value="">Unrecognised</option>` + Object.entries(Engine.TYPES).map(([k, t]) => `<option value="${k}" ${k === d.typeId ? 'selected' : ''}>${esc(t.name)}${t.tier ? ' (Cyber Trust ' + KB.TIER_NAME[t.tier] + ')' : ''}</option>`).join('');
    return `<div class="card doc">
      <div class="doc-head">
        ${d.thumb ? `<button class="doc-thumb" id="zoom" title="Enlarge"><img src="${d.thumb}" alt="Preview of ${esc(d.name)}"></button>` : `<div class="doc-thumb ph">${icon(d.kind === 'image' ? 'image' : 'file')}</div>`}
        <div class="doc-meta">
          <h2>${esc(d.name)}</h2>
          <div class="meta-row"><span>${icon(d.kind === 'image' ? 'image' : 'file')} ${d.kind === 'image' ? 'Screenshot' : d.kind === 'pdf' ? `PDF${d.pages ? ' · ' + d.pages + ' page' + (d.pages > 1 ? 's' : '') : ''}` : 'Text'} · ${UI.fmtSize(d.size)}</span><span>${icon('search')} ${esc(d.method)}${d.ocrConf ? ` · OCR confidence ${d.ocrConf}%` : ''}</span><span>${icon('clock')} ${UI.fmtTime(d.at)}</span></div>
          <div class="classify"><label>Detected type <select id="retype">${typeOpts}</select></label>${d.typeId ? `<span class="conf"><span class="conf-bar"><i style="width:${d.conf}%"></i></span>${d.conf}% confidence</span>` : ''}</div>
          ${scoreBars(d)}
        </div>
      </div>
      <div class="tabs"><button class="${V.tab === 'results' ? 'on' : ''}" data-tab="results">Results</button><button class="${V.tab === 'text' ? 'on' : ''}" data-tab="text">Extracted text</button></div>
      ${V.tab === 'text' ? `<pre class="rawtext">${esc(d.text)}</pre>` : `
      <div class="doc-grid">
        <div><h4>${icon('search')} Extracted fields</h4>${UI.fieldsTable(d)}</div>
        <div><h4>${icon('shield')} Requirement checks</h4>${UI.checksList(d.checks)}</div>
      </div>
      <div class="doc-grid">
        <div><h4>${icon('clipboard')} Auto-filled requirements</h4>
          ${Object.keys(byReq).length ? `<ul class="autofill">${Object.keys(byReq).map(id => { const r = Store.reqById[id]; return `<li><span class="req-id">${id}</span><span class="af-t">${esc(r.title)}</span>${UI.statusPill(Store.status(id), true)}</li>`; }).join('')}</ul><p class="muted small">Statuses also reflect cross-document checks and any answers given to the assistant.</p>` : '<p class="muted small">No requirements could be filled from this document.</p>'}</div>
        <div><h4>${icon('alert')} What’s missing</h4>
          ${issues.length ? `<ul class="missing">${issues.map(c => { const r = Store.reqById[c.req]; return `<li>${UI.resultIcon(c.r)}<div><b>${c.req} · ${esc(c.label)}</b><p>${esc(c.msg)}</p>${r ? `<p class="fix"><b>Fix:</b> ${esc(r.fix)}</p>` : ''}</div></li>`; }).join('')}</ul>
            <a class="btn sm primary" href="#/assistant/resolve/${d.id}">${icon('chat')} Resolve with the assistant</a>`
            : offTarget(d) ? `<p class="muted small">${icon('info')} This is <b>Cyber Trust ${KB.TIER_NAME[Engine.TYPES[d.typeId].tier]}</b> evidence. Your target is ${esc(Store.target().name)}, so its checks are switched off. Set the target to ${KB.TIER_NAME[Engine.TYPES[d.typeId].tier]} or above on the Overview page (or in the organisation profile) to verify it.</p>`
            : !d.typeId ? `<p class="muted small">This file wasn’t recognised as one of the ${Object.keys(Engine.TYPES).length} evidence types, so nothing could be verified. If you know what it is, choose its type under <b>Detected type</b>. Otherwise attach it to a requirement in the guided assessment, where it’s kept for assessor review.</p>`
            : `<p class="allgood">${icon('check')} Nothing missing: every check on this document passed.</p>`}</div>
      </div>`}
    </div>`;
  }

  function crossPanel() {
    const cross = Store.checks().cross;
    if (!cross.length) return Store.state.docs.length > 1 ? '' : `<div class="card muted-card"><h4>${icon('cross')} Cross-document checks</h4><p class="muted small">Upload two or more related documents (e.g. the asset register and the anti-malware console) and the engine compares them, as an assessor would.</p></div>`;
    return `<div class="card"><div class="card-h"><h3>${icon('cross')} Cross-document checks</h3><span class="muted small">${cross.length} comparison${cross.length > 1 ? 's' : ''}</span></div>
      <ul class="checks">${cross.map(x => `<li class="chk r-${x.r}">${UI.resultIcon(x.r)}<div><div class="chk-h"><span class="chk-l">${esc(x.title)}</span>${x.req ? `<span class="req-id">${x.req}</span>` : ''}</div><div class="chk-m">${esc(x.msg)}</div></div></li>`).join('')}</ul></div>`;
  }

  function empty() {
    return `<div class="card empty-card">
      <h3>How verification works</h3>
      <ol class="how">${STAGES.map(s => `<li><span class="st-ic">${icon(s[2])}</span><div><b>${s[1]}</b><small>${{
        read: 'PDFs, screenshots (PNG/JPG) and text/CSV exports are accepted. Files never leave your browser.',
        extract: 'PDF text layers are read with pdf.js; screenshots go through Tesseract OCR running in the browser.',
        classify: `Keyword signals score the text against ${Object.keys(Engine.TYPES).length} evidence types, e.g. backup report, MFA report or network security review.`,
        fields: 'Type-specific extractors pull dates, percentages, counts and settings, keeping the source line for each value.',
        evaluate: 'Values are tested against the clause thresholds and recency rules, then mapped to requirement statuses.' }[s[0]]}</small></div></li>`).join('')}</ol>
      <p class="muted small">Tip: run all the samples to see cross-document checks, e.g. asset register vs. anti-malware coverage.</p></div>`;
  }

  function render() {
    if (!root) return;
    renderRegister();
    const right = $('#right');
    const d = V.selected && Store.state.docs.find(x => x.id === V.selected);
    right.innerHTML = `<div id="live"></div>${V.live ? '' : d ? detail(d) : empty()}${crossPanel()}`;
    renderLive();
    $('#samples').innerHTML = sampleCards();
    $('#samples').querySelectorAll('[data-s]').forEach(b => b.onclick = () => enqueue([{ sample: samples()[+b.dataset.s] }]));
    const rt = $('#retype');
    if (rt) rt.onchange = () => { Store.retypeDoc(d.id, rt.value || null); render(); UI.toast('Re-evaluated as ' + (rt.value ? Engine.TYPES[rt.value].name : 'unrecognised')); };
    right.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { V.tab = b.dataset.tab; render(); });
    const z = $('#zoom');
    if (z) z.onclick = () => UI.modal(`<h3>${esc(d.name)}</h3><img class="zoom-img" src="${d.thumb}" alt="">${d.kind === 'pdf' ? '<p class="muted small">First page preview.</p>' : ''}`);
  }

  return function mount(app, args) {
    if (args && args[0]) { V.selected = args[0]; V.tab = 'results'; }
    const p = Store.profile;
    app.innerHTML = `<div class="wrap page">
      <div class="page-head">
        <div><span class="kicker">${icon('search')} Feature 2</span><h1>Automated evidence verification</h1>
        <p class="muted">Upload audit evidence. The engine extracts the facts, evaluates them against the ${Store.isTrust() ? 'Cyber Trust ' + esc(Store.target().tier) + ' statements' : 'Cyber Essentials clauses'} and fills in the requirements it can.</p></div>
        <div class="ref-chip">${icon('building')}<div><b>${esc(p.org)}</b><small>Audit reference date ${Engine.fmtDate(new Date(p.refDate + 'T00:00:00Z'))}</small></div></div>
      </div>
      <div class="verify-grid">
        <div class="vcol">
          <label class="dropzone" id="dz"><input type="file" id="vf" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv" hidden>
            <div class="dz-ic">${icon('upload')}</div><b>Drop PDFs or screenshots here</b><span>or <u>browse files</u> · PDF, PNG, JPG, TXT, CSV</span></label>
          <div class="card"><div class="card-h"><h3>${icon('file')} Sample evidence</h3><button class="btn sm ghost" id="run-all">Run all ${samples().filter(inTarget).length}</button></div>
            <p class="muted small pad">Fictional evidence for the demo company, Harbourline Telecom, one per evidence type, with deliberate gaps.${Store.profile.kind === 'demo' ? '' : ` Your profile is ${esc(Store.profile.org)}: the samples show how the checks work, and your own artefacts replace them.`} PDFs are read from their text layer; PNGs are screenshots read by OCR.${samples().some(x => !inTarget(x)) ? ' Samples tagged with a higher Cyber Trust tier than your target are skipped by “Run all”.' : ''}</p>
            <div class="smp-list" id="samples"></div></div>
          <div class="card" id="register"></div>
        </div>
        <div class="vcol" id="right"></div>
      </div>
    </div>`;
    root = app;
    const dz = $('#dz'), vf = $('#vf');
    vf.onchange = () => { enqueue([...vf.files].map(f => ({ file: f }))); vf.value = ''; };
    ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('over'); }));
    dz.addEventListener('drop', e => enqueue([...e.dataTransfer.files].map(f => ({ file: f }))));
    $('#run-all').onclick = () => {
      const todo = samples().filter(inTarget).filter(s => !Store.state.docs.some(d => d.name === s.name) && !V.queue.some(j => j.sample === s) && !(V.live && V.live.name === s.name));
      if (!todo.length) { UI.toast('Every sample is already verified or queued. Use Re-run to check one again.'); return; }
      enqueue(todo.map(s => ({ sample: s })));
    };
    render();
    const unsub = Store.subscribe(() => { if (!V.live) { renderRegister(); } });
    return () => { unsub(); root = null; };
  };
})();
