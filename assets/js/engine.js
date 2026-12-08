/* =====================================================================
   Evidence verification engine
   1. read file  2. extract text (pdf.js / Tesseract OCR / plain text)
   3. classify document  4. extract fields  5. evaluate checks
   6. cross-check across documents
   ===================================================================== */
window.Engine = (function () {
  const LIBS = {
    pdfjs: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
    pdfWorker: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
    tesseract: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
  };
  const loaded = {};
  function loadScript(src) {
    if (!loaded[src]) {
      loaded[src] = new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = src; s.async = true;
        s.onload = res; s.onerror = () => { delete loaded[src]; rej(new Error('Could not load ' + src)); };
        document.head.appendChild(s);
      });
    }
    return loaded[src];
  }

  /* ------------------------- text extraction ------------------------- */
  async function pdfExtract(buf, progress) {
    await loadScript(LIBS.pdfjs);
    const lib = window.pdfjsLib;
    lib.GlobalWorkerOptions.workerSrc = LIBS.pdfWorker;
    const pdf = await lib.getDocument({ data: buf }).promise;
    const lines = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      progress && progress(i / pdf.numPages, `Reading page ${i} of ${pdf.numPages}`);
      const page = await pdf.getPage(i);
      const tc = await page.getTextContent();
      // group text items by baseline into lines
      const rows = [];
      for (const it of tc.items) {
        if (!it.str || !it.str.trim()) continue;   // whitespace items can span the gap between table cells
        const y = Math.round(it.transform[5]);
        let row = rows.find(r => Math.abs(r.y - y) <= 2);
        if (!row) { row = { y, items: [] }; rows.push(row); }
        row.items.push({ x: it.transform[4], w: it.width || it.str.length * 4.2, s: it.str });
      }
      rows.sort((a, b) => b.y - a.y);
      for (const r of rows) {
        r.items.sort((a, b) => a.x - b.x);
        let line = '', lastX = null;
        for (const it of r.items) {
          if (lastX !== null && it.x - lastX > 7) line += ' | ';
          else if (lastX !== null && it.x - lastX > 1.2 && !line.endsWith(' ') && !it.s.startsWith(' ')) line += ' ';
          line += it.s; lastX = it.x + it.w;
        }
        lines.push(line.replace(/\s+/g, ' ').trim());
      }
    }
    let thumb = null;
    try {
      const p1 = await pdf.getPage(1);
      const vp = p1.getViewport({ scale: 1 });
      const scale = 420 / vp.width;
      const v = p1.getViewport({ scale });
      const c = document.createElement('canvas');
      c.width = v.width; c.height = v.height;
      // intent 'print' renders without requestAnimationFrame, which never fires in a background tab;
      // the timeout keeps a slow thumbnail from blocking verification
      const task = p1.render({ canvasContext: c.getContext('2d'), viewport: v, intent: 'print' });
      const done = await Promise.race([task.promise.then(() => true), new Promise(r => setTimeout(() => r(false), 5000))]);
      if (done) thumb = c.toDataURL('image/jpeg', 0.72); else task.cancel();
    } catch (e) { /* thumbnail is optional */ }
    return { text: lines.filter(Boolean).join('\n'), pages: pdf.numPages, thumb, method: 'pdf.js text layer' };
  }

  async function ocrExtract(file, progress) {
    await loadScript(LIBS.tesseract);
    const worker = await Tesseract.createWorker('eng', 1, {
      logger: m => {
        if (!progress) return;
        if (m.status === 'recognizing text') progress(m.progress, `Recognising text ${Math.round(m.progress * 100)}%`);
        else progress(0.05, m.status.charAt(0).toUpperCase() + m.status.slice(1));
      },
    });
    const { data } = await worker.recognize(file);
    await worker.terminate();
    return { text: data.text, confidence: Math.round(data.confidence), method: 'OCR (Tesseract)' };
  }

  function imageThumb(file) {
    return new Promise(res => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const w = 420, h = Math.round(img.height * (w / img.width));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        res(c.toDataURL('image/jpeg', 0.75));
      };
      img.onerror = () => res(null);
      img.src = url;
    });
  }

  function kindOf(file) {
    const n = (file.name || '').toLowerCase();
    if (file.type === 'application/pdf' || n.endsWith('.pdf')) return 'pdf';
    if ((file.type || '').startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif)$/.test(n)) return 'image';
    if (/\.(txt|csv|md|log|json)$/.test(n) || (file.type || '').startsWith('text/')) return 'text';
    return 'unknown';
  }

  /* ------------------------- parsing helpers ------------------------- */
  const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
  const MONTH_RE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const DATE_RES = [
    new RegExp('\\b(\\d{4})-(\\d{1,2})-(\\d{1,2})\\b'),
    new RegExp('\\b(\\d{1,2})[\\s\\-]+' + MONTH_RE + '\\.?[\\s\\-,]+(\\d{4})\\b', 'i'),
    new RegExp('\\b' + MONTH_RE + '\\.?\\s+(\\d{1,2}),?\\s+(\\d{4})\\b', 'i'),
    new RegExp('\\b(\\d{1,2})[/.](\\d{1,2})[/.](\\d{4})\\b'),
    new RegExp('\\b' + MONTH_RE + '\\.?\\s+(\\d{4})\\b', 'i'),
  ];
  function parseDate(s) {
    if (!s) return null;
    let m;
    if ((m = s.match(DATE_RES[0]))) return mk(+m[1], +m[2] - 1, +m[3]);
    if ((m = s.match(DATE_RES[1]))) return mk(+m[3], MON[m[2].slice(0, 3).toLowerCase()], +m[1]);
    if ((m = s.match(DATE_RES[2]))) return mk(+m[3], MON[m[1].slice(0, 3).toLowerCase()], +m[2]);
    if ((m = s.match(DATE_RES[3]))) return mk(+m[3], +m[2] - 1, +m[1]); // dd/mm/yyyy (Singapore)
    if ((m = s.match(DATE_RES[4]))) return mk(+m[2], MON[m[1].slice(0, 3).toLowerCase()], 1);
    return null;
    function mk(y, mo, d) {
      if (mo == null || mo < 0 || mo > 11 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
      return new Date(Date.UTC(y, mo, d));
    }
  }
  function allDates(s) {
    const out = []; let rest = s;
    for (let i = 0; i < 6 && rest; i++) {
      let best = null;
      for (const re of DATE_RES.slice(0, 4)) {
        const m = rest.match(re);
        if (m && (best === null || m.index < best.index)) best = m;
      }
      if (!best) break;
      const d = parseDate(best[0]); if (d) out.push(d);
      rest = rest.slice(best.index + best[0].length);
    }
    return out;
  }
  const MON_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmtDate = d => d ? `${d.getUTCDate()} ${MON_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}` : '—';
  const num = s => s == null ? null : parseFloat(String(s).replace(/,/g, ''));

  function makeDoc(text) {
    const lines = text.split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
    return { text, lines, lc: text.toLowerCase() };
  }
  // find the first line matching `label`, then look for `value` after the label (same line + next lines)
  function grab(doc, label, value, span = 2) {
    for (let i = 0; i < doc.lines.length; i++) {
      const l = doc.lines[i];
      const m = l.match(label);
      if (!m) continue;
      const after = l.slice(m.index + m[0].length);
      const next = doc.lines.slice(i + 1, i + span).join(' ');
      const hay = after + ' ' + next;
      const v = typeof value === 'function' ? value(hay) : hay.match(value);
      if (v) return { m: v, snippet: trimSnip(after.trim() ? l : (l + ' ' + next)) };
    }
    return null;
  }
  // prefer "label ...:" so that numbers inside the label (e.g. "> 60 days") are skipped
  function grabC(doc, label, value, span) {
    const withColon = new RegExp(label.source + '[^:|]{0,40}:', label.flags);
    return grab(doc, withColon, value, span) || grab(doc, label, value, span);
  }
  function firstDate(s) {
    const ds = allDates(s);
    if (ds.length) return [ds[0]];
    const m = s.match(DATE_RES[4]);
    const d = m && parseDate(m[0]);
    return d ? [d] : null;
  }
  function line(doc, re) {
    const l = doc.lines.find(x => re.test(x));
    return l ? trimSnip(l) : null;
  }
  const trimSnip = s => (s.length > 150 ? s.slice(0, 147) + '…' : s);

  const RX = {
    date: /(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[\s\-]+[a-z]{3,9}\.?[\s\-,]+\d{4}|[a-z]{3,9}\.?\s+\d{1,2},?\s+\d{4}|\d{1,2}[/.]\d{1,2}[/.]\d{4}|[a-z]{3,9}\.?\s+\d{4})/i,
    pct: /(\d{1,3}(?:\.\d+)?)\s*%/,
    num: /(\d[\d,]*)/,
    ratio: /(\d[\d,]*)\s*(?:of|\/|out of)\s*(\d[\d,]*)/i,
    onoff: /\b(on|off|enabled|disabled|blocked|allowed|active|inactive|yes|no|not configured)\b/i,
  };
  function gDate(doc, label) { const g = grab(doc, label, firstDate); return g ? { d: g.m[0], snippet: g.snippet } : null; }
  function gNum(doc, label) { const g = grabC(doc, label, RX.num); return g ? { n: num(g.m[1]), snippet: g.snippet } : null; }
  function gPct(doc, label) { const g = grabC(doc, label, RX.pct); return g ? { n: num(g.m[1]), snippet: g.snippet } : null; }
  function gRatio(doc, label) { const g = grabC(doc, label, RX.ratio); return g ? { a: num(g.m[1]), b: num(g.m[2]), snippet: g.snippet } : null; }
  function gOn(doc, label) {
    const g = grab(doc, label, RX.onoff, 1);
    if (!g) return null;
    const v = g.m[1].toLowerCase();
    return { on: ['on', 'enabled', 'active', 'yes'].includes(v), off: ['off', 'disabled', 'blocked', 'inactive', 'no'].includes(v), raw: g.m[1], snippet: g.snippet };
  }

  function ageDays(d, ref) { return Math.round((ref - d) / 86400000); }
  function ago(days) {
    if (days < 0) return 'in the future';
    if (days === 0) return 'today';
    if (days < 45) return `${days} day${days === 1 ? '' : 's'} ago`;
    const m = Math.round(days / 30.4);
    return m < 24 ? `${m} months ago` : `${Math.round(days / 365)} years ago`;
  }

  /* --------------------------- field helper -------------------------- */
  function F() {
    const list = [];
    const api = {
      list,
      add(k, label, value, snippet, extra) { list.push(Object.assign({ k, label, value, snippet: snippet || null }, extra || {})); return api; },
      get(k) { return list.find(f => f.k === k); },
    };
    return api;
  }
  const P = (r, msg, follow) => ({ r, msg, follow: follow || null });

  /* ------------------------- document types -------------------------- */
  const TRAIN_TOPICS = [
    { k: 'Phishing & social engineering', re: /phish|social engineering/i },
    { k: 'AI-enabled scams & deepfakes', re: /deepfake|ai[- ]enabled|voice clon|synthetic media/i },
    { k: 'Passphrases & MFA', re: /passphrase|password|mfa|multi-factor/i },
    { k: 'Device security / BYOD', re: /byod|personal device|laptop|mobile device|device security/i },
    { k: 'Personal data handling (PDPA)', re: /pdpa|personal data/i },
    { k: 'Secure remote working', re: /remote|from home|public wi-?fi/i },
    { k: 'Incident & suspicious email reporting', re: /report(ing)?\s+(incidents?|suspicious|phishing)|incident reporting/i },
  ];

  const TYPES = {
    /* ---------------------------------------------------------------- */
    training_report: {
      name: 'Security awareness training report', domain: 'TA',
      signals: [/training/g, /completion|completed/g, /awareness/g, /course|module/g, /learner|enrol/g, /phishing/g, /refresher/g],
      extract(doc) {
        const f = F();
        const rep = gDate(doc, /(report generated|generated on|generated|report date|as at|as of)/i);
        const period = grab(doc, /(training period|programme dates|period)/i, /.+/, 1);
        let periodEnd = null;
        if (period) { const ds = allDates(period.m[0]); if (ds.length) periodEnd = { d: ds[ds.length - 1], snippet: period.snippet }; }
        const ratio = gRatio(doc, /(completed|completion)\s*[:\-]/i) || gRatio(doc, /(completed|completion)/i);
        const rate = gPct(doc, /completion rate/i);
        const pop = gNum(doc, /(in-scope employees|total employees|headcount|enrolled|population)/i);
        const ack = gRatio(doc, /(hygiene|acceptable use).*(acknowledg)/i) || gRatio(doc, /(hygiene|acceptable use)/i);
        f.add('date', 'Report / training date', fmtDate((periodEnd || rep || {}).d), (periodEnd || rep || {}).snippet, { d: (periodEnd || rep || {}).d });
        if (ratio) f.add('ratio', 'Employees completed', `${ratio.a} of ${ratio.b}`, ratio.snippet, { a: ratio.a, b: ratio.b });
        else if (pop) f.add('pop', 'In-scope employees', pop.n, pop.snippet);
        const pct = rate ? rate.n : ratio ? Math.round((ratio.a / ratio.b) * 1000) / 10 : null;
        if (pct != null) f.add('rate', 'Completion rate', pct + '%', rate ? rate.snippet : ratio.snippet, { n: pct });
        const covered = TRAIN_TOPICS.filter(t => t.re.test(doc.text));
        const missing = TRAIN_TOPICS.filter(t => !t.re.test(doc.text));
        f.add('topics', 'Topics covered', `${covered.length} of ${TRAIN_TOPICS.length}`, covered.map(t => t.k).join(' · '), { covered: covered.map(t => t.k), missing: missing.map(t => t.k) });
        const lead = line(doc, /(leadership|senior management|executive|\bboard\b)/i);
        const pdh = line(doc, /(personal data handlers?|data handlers?|pdpc e-?learning)/i);
        f.add('roles', 'Role-based tracks', [lead && 'Leadership', pdh && 'Personal-data handlers'].filter(Boolean).join(', ') || 'None found', lead || pdh, { lead: !!lead, pdh: !!pdh });
        if (ack) f.add('ack', 'Hygiene guideline acknowledged', `${ack.a} of ${ack.b}`, ack.snippet, { a: ack.a, b: ack.b });
        else { const g = line(doc, /(hygiene|acceptable use)/i); if (g) f.add('ack', 'Hygiene guideline', 'Referenced', g, {}); }
        const ai = line(doc, /(generative ai|ai tools?|chatgpt|copilot|shadow ai)/i);
        f.add('ai', 'Safe use of AI tools', ai ? 'Covered' : 'Not found', ai, { ok: !!ai });
        return f.list;
      },
      checks: [
        { key: 'TA-1/completion', req: 'TA-1', label: 'All in-scope employees trained', run(F, x) {
          const r = F.get('ratio'), rate = F.get('rate');
          if (!r && !rate) return P('unknown', 'No completion figure (completed vs. total employees) was found in this document.', {
            q: 'I couldn’t find how many employees completed the training. Is that figure in a separate report?',
            options: [{ label: 'Yes, I’ll upload it', status: 'pending', note: 'Completion figures to be provided in a separate report.' },
                      { label: 'We don’t track completion', status: 'gap', note: 'Completion is not tracked: auditors need proof all in-scope employees were trained.' }] });
          const pct = rate ? rate.n : Math.round((r.a / r.b) * 1000) / 10;
          const done = r ? `${r.value} employees completed (${pct}%)` : `Completion rate ${pct}%`;
          if (pct >= 99.5) return P('pass', `${done}.`);
          const outstanding = r ? r.b - r.a : null;
          return P('warn', `${done}${outstanding ? `: ${outstanding} still outstanding` : ''}. The clause covers all in-scope employees.`, {
            q: `${outstanding ? (outstanding === 1 ? '1 employee hasn’t' : outstanding + ' employees haven’t') : 'Some employees haven’t'} completed the training. Who ${outstanding === 1 ? 'is it' : 'are they'}?`,
            options: [
              { label: 'New joiners still in onboarding', status: 'met', note: 'Non-completers are new joiners within their onboarding window. Keep the onboarding schedule as supporting evidence.' },
              { label: 'Overdue: we’ll chase them', status: 'partial', note: 'Overdue completions to be chased; re-export the report before the audit.' },
              { label: 'Contractors without IT access', status: 'met', note: 'Non-completers are outside the certification scope. Document this exclusion in the scope statement.' }] });
        } },
        { key: 'TA-2/ack', req: 'TA-2', label: 'Cyber hygiene guideline in place', run(F) {
          const a = F.get('ack');
          if (!a) return P('unknown', 'The report doesn’t mention a cyber hygiene guideline or acceptable-use policy.', {
            q: 'Do you have a separate cyber hygiene guideline or acceptable-use policy?',
            options: [{ label: 'Yes, I’ll upload it', status: 'pending', note: 'Guideline to be uploaded.' }, { label: 'No', status: 'gap', note: 'No documented cyber hygiene guideline.' }] });
          if (a.a && a.b) return P('pass', `Guideline acknowledged by ${a.value} employees (${Math.round(a.a / a.b * 100)}%).`);
          return P('pass', 'A cyber hygiene guideline is referenced in the training material.');
        } },
        { key: 'TA-3/topics', req: 'TA-3', label: 'Human-factor topics covered', run(F) {
          const t = F.get('topics');
          if (!t.missing.length) return P('pass', 'All recommended human-factor topics are covered.');
          return P('warn', `Not covered: ${t.missing.join(', ')}.`, {
            q: `The syllabus doesn’t mention ${t.missing.join(' or ')}. Is it covered somewhere else, e.g. a newsletter or briefing?`,
            options: [{ label: 'Yes, covered elsewhere', status: 'met', note: `Topic(s) covered outside the LMS (${t.missing.join(', ')}). Attach that material as supporting evidence.` },
                      { label: 'No, we’ll add it', status: 'partial', note: `Add training content on: ${t.missing.join(', ')}.` }] });
        } },
        { key: 'TA-4/roles', req: 'TA-4', label: 'Role-based training', run(F) {
          const r = F.get('roles');
          if (r.lead && r.pdh) return P('pass', 'Separate tracks for leadership and personal-data handlers.');
          if (r.lead || r.pdh) return P('warn', `Only a ${r.lead ? 'leadership' : 'personal-data handler'} track was found.`);
          return P('fail', 'No role-differentiated training found.');
        } },
        { key: 'TA-5/recency', req: 'TA-5', label: 'Training within the last 12 months', run(F, x) {
          const d = F.get('date');
          if (!d || !d.d) return P('unknown', 'No date found in the document, so recency can’t be confirmed.');
          const a = ageDays(d.d, x.ref);
          return a <= 365 ? P('pass', `Training dated ${d.value} (${ago(a)}).`) : P('fail', `Most recent training is dated ${d.value} (${ago(a)}), more than 12 months ago.`);
        } },
        { key: 'TA-6/ai', req: 'TA-6', label: 'Safe use of AI tools covered', run(F) {
          if (F.get('ai').ok) return P('pass', 'Guidance on using AI tools is included.');
          return P('fail', 'Nothing on safe use of AI tools (what data may be entered into public or enterprise AI services).', {
            q: 'There’s no module on safe use of AI tools. Is there a separate AI acceptable-use guideline?',
            options: [{ label: 'Yes, I’ll upload it', status: 'pending', note: 'AI acceptable-use guideline to be uploaded.' }, { label: 'Not yet', status: 'gap', note: 'Create an AI acceptable-use guideline (approved tools, prohibited data).' }] });
        } },
        { key: 'AV-6/report', req: 'AV-6', label: 'Staff know to report suspicious email', run(F) {
          const t = F.get('topics');
          return t.covered.includes('Incident & suspicious email reporting') ? P('pass', 'Training includes reporting suspicious emails and incidents.') : P('unknown', 'Reporting of suspicious emails is not mentioned in the training.');
        } },
      ],
    },

    /* ---------------------------------------------------------------- */
    asset_register: {
      name: 'IT asset register', domain: 'AM',
      signals: [/asset/g, /inventory|register/g, /serial/g, /hostname/g, /model/g, /end[- ]of[- ]support|\beos\b/g, /laptop|desktop|server/g],
      extract(doc) {
        const f = F();
        const asof = gDate(doc, /(as at|as of|generated|report date|last updated)/i);
        const rev = gDate(doc, /(last reviewed|reviewed on|review date)/i);
        const total = gNum(doc, /(total endpoints|endpoints|total devices|total assets)/i);
        f.add('asof', 'Register date', fmtDate(asof && asof.d), asof && asof.snippet, { d: asof && asof.d });
        f.add('reviewed', 'Last reviewed', fmtDate(rev && rev.d), rev && rev.snippet, { d: rev && rev.d });
        if (total) f.add('endpoints', 'Endpoints in register', total.n, total.snippet, { n: total.n });
        const COLS = { model: /\bmodel\b/i, serial: /serial/i, owner: /\bowner\b/i, location: /location/i, publisher: /publisher/i, version: /version|os \/ firmware|\bos\b/i, approval: /approv/i, licence: /licen[cs]e/i };
        const header = doc.lines.filter(l => (l.match(/\|/g) || []).length >= 3 || /asset tag|software/i.test(l)).join(' ');
        const have = Object.keys(COLS).filter(k => COLS[k].test(header));
        f.add('columns', 'Columns detected', have.join(', ') || 'None', null, { have, missing: Object.keys(COLS).filter(k => !have.includes(k)) });
        const eosLines = doc.lines.filter(l => /\b(eos|end[- ]of[- ](support|life)|unsupported)\b/i.test(l) && /[A-Z]{2,}-?[A-Z0-9]*-?\d{2,}/.test(l) && !/summary|policy|note|see /i.test(l));
        const hosts = eosLines.map(l => (l.match(/\b([A-Z]{2,}[A-Z0-9]*-\d{2,})\b/g) || []).slice(-1)[0]).filter(Boolean);
        f.add('eos', 'End-of-support assets', eosLines.length, eosLines[0], { n: eosLines.length, hosts, sample: eosLines.slice(0, 3) });
        const diag = line(doc, /(network diagram|topology)/i);
        f.add('diagram', 'Network diagram', diag ? 'Referenced' : 'Not found', diag, { ok: !!diag });
        const appr = line(doc, /(approved via|approval|change request|authoris)/i);
        f.add('approval', 'Approval process', appr ? 'Documented' : 'Not found', appr, { ok: !!appr });
        const cloud = line(doc, /(saas|cloud services|microsoft 365|subscription)/i);
        f.add('cloud', 'Cloud services listed', cloud ? 'Yes' : 'No', cloud, { ok: !!cloud });
        return f.list;
      },
      checks: [
        { key: 'AM-1/inventory', req: 'AM-1', label: 'Current inventory with network diagram', run(F, x) {
          const asof = F.get('asof'), dg = F.get('diagram');
          const issues = [];
          if (asof.d && ageDays(asof.d, x.ref) > 92) issues.push(`register is dated ${asof.value} (${ago(ageDays(asof.d, x.ref))})`);
          if (!dg.ok) issues.push('no network diagram is referenced');
          if (!issues.length) return P('pass', `Register dated ${asof.value}${F.get('endpoints') ? ` covering ${F.get('endpoints').value} endpoints` : ''}, with network diagram referenced.`);
          return P('warn', 'Inventory found, but ' + issues.join(' and ') + '.');
        } },
        { key: 'AM-2/columns', req: 'AM-2', label: 'Required asset details recorded', run(F) {
          const c = F.get('columns');
          const need = ['model', 'serial', 'owner', 'location', 'publisher', 'version', 'approval'];
          const miss = need.filter(k => !c.have.includes(k));
          if (!miss.length) return P('pass', 'Hardware and software columns include model, serial, owner, location, publisher, version and approval date.');
          return P('warn', `Missing columns: ${miss.join(', ')}.`);
        } },
        { key: 'AM-3/review', req: 'AM-3', label: 'Reviewed in the last 6 months', run(F, x) {
          const r = F.get('reviewed');
          if (!r.d) return P('unknown', 'No review date found on the register.', {
            q: 'When was the asset register last reviewed?', options: [{ label: 'Within 6 months', status: 'met', note: 'Reviewed within 6 months (per user). Add a dated sign-off to the register.' }, { label: 'Longer ago / never', status: 'gap', note: 'Review the inventory at least twice a year.' }] });
          const a = ageDays(r.d, x.ref);
          return a <= 183 ? P('pass', `Last reviewed ${r.value} (${ago(a)}).`) : P('fail', `Last reviewed ${r.value} (${ago(a)}): longer than six months.`);
        } },
        { key: 'AM-4/eos', req: 'AM-4', label: 'No unmanaged end-of-support assets', run(F) {
          const e = F.get('eos');
          if (!e.n) return P('pass', 'No end-of-support assets found in the register.');
          return P('fail', `${e.n} asset${e.n > 1 ? 's are' : ' is'} past end of support${e.hosts.length ? ` (${e.hosts.join(', ')})` : ''}, with no risk acceptance in this document.`, {
            q: `${e.n} asset${e.n > 1 ? 's are' : ' is'} past end of support${e.hosts.length ? ` (${e.hosts.join(', ')})` : ''}. Have ${e.n > 1 ? 'they' : 'it'} been replaced, or has senior management formally accepted the risk?`,
            options: [
              { label: 'Risk accepted: I’ll upload the risk register', status: 'pending', note: 'Risk acceptance for EOS assets to be provided (A.2.4(g)).' },
              { label: 'Replacement scheduled', status: 'partial', note: 'EOS assets scheduled for replacement. Until then a documented risk acceptance is required.' },
              { label: 'Not addressed yet', status: 'gap', note: 'Remove/upgrade EOS assets or document risk acceptance approved by senior management.' }] });
        } },
        { key: 'AM-5/approval', req: 'AM-5', label: 'Approval process & dates recorded', run(F) {
          const a = F.get('approval'), c = F.get('columns');
          if (a.ok && c.have.includes('approval')) return P('pass', 'Onboarding approval process documented and approval dates recorded per asset.');
          if (a.ok || c.have.includes('approval')) return P('warn', a.ok ? 'Approval process mentioned, but no approval-date column.' : 'Approval dates recorded, but the approval process isn’t described.');
          return P('fail', 'No evidence of an approval process for new assets.');
        } },
        { key: 'AM-7/cloud', req: 'AM-7', label: 'Cloud services in the inventory', run(F) {
          return F.get('cloud').ok ? P('pass', 'Cloud / SaaS subscriptions are listed in the inventory.') : P('fail', 'No cloud subscriptions (SaaS/IaaS) are listed, but cloud is in scope.');
        } },
      ],
    },

    /* ---------------------------------------------------------------- */
    data_inventory: {
      name: 'Data inventory register', domain: 'DP',
      signals: [/data inventory|data register|record of processing/g, /classification/g, /retention/g, /personal data/g, /confidential|restricted/g, /data flow/g],
      extract(doc) {
        const f = F();
        const rev = gDate(doc, /(last reviewed|reviewed on|review date)/i);
        f.add('reviewed', 'Last reviewed', fmtDate(rev && rev.d), rev && rev.snippet, { d: rev && rev.d });
        const head = doc.lines.find(l => /classification/i.test(l) && /retention/i.test(l)) || '';
        const COLS = { description: /description|data set/i, classification: /classification/i, location: /location/i, retention: /retention/i };
        const have = Object.keys(COLS).filter(k => COLS[k].test(head));
        f.add('columns', 'Required columns', have.length + ' of 4', head ? trimSnip(head) : null, { have, missing: Object.keys(COLS).filter(k => !have.includes(k)) });
        // table rows: lines that start with a row id (D-01), else classified lines with cell separators
        const CLS = /\b(confidential|restricted|internal|public)\b/i;
        let rows = doc.lines.filter(l => /^[A-Z]{1,4}-?\d{1,3}\b/.test(l) && CLS.test(l));
        if (!rows.length) rows = doc.lines.filter(l => CLS.test(l) && /\|/.test(l));
        const rowName = l => l.includes('|') ? l.split('|').slice(0, 2).join(' ').replace(/\s+/g, ' ').trim() : l.split(/\s+/).slice(0, 4).join(' ');
        const tbd = rows.filter(l => /\b(tbd|tbc|unknown|not defined|n\/a)\b/i.test(l));
        f.add('entries', 'Data sets listed', rows.length, rows[0], { n: rows.length });
        f.add('tbd', 'Entries missing retention', tbd.length, tbd[0], { n: tbd.length, rows: tbd.map(rowName) });
        const dfd = line(doc, /(data flow|dfd)/i);
        f.add('dfd', 'Personal data flow diagram', dfd ? 'Referenced' : 'Not found', dfd, { ok: !!dfd });
        const rest = line(doc, /(at rest|aes|bitlocker|tde)/i), transit = line(doc, /(in transit|tls)/i);
        f.add('enc', 'Encryption', [rest && 'at rest', transit && 'in transit'].filter(Boolean).join(' + ') || 'Not found', rest || transit, { rest: !!rest, transit: !!transit });
        const leak = doc.lines.filter(l => /(usb|dlp|data loss|confidentiality clause|non-disclosure)/i.test(l));
        f.add('leak', 'Leakage controls', leak.length ? 'Documented' : 'Not found', leak[0], { ok: leak.length > 0 });
        return f.list;
      },
      checks: [
        { key: 'DP-1/inventory', req: 'DP-1', label: 'Description, classification, location & retention', run(F) {
          const c = F.get('columns'), t = F.get('tbd'), e = F.get('entries');
          if (c.missing.length) return P('warn', `Inventory is missing column(s): ${c.missing.join(', ')}.`);
          if (t.n) return P('warn', `${e.value} data sets listed, but ${t.n} ha${t.n > 1 ? 've' : 's'} no retention period (${t.rows.join('; ')}).`, {
            q: `${t.n} data set${t.n > 1 ? 's have' : ' has'} retention marked “TBD” (${t.rows.join('; ')}). Is there a retention rule you can apply?`,
            options: [{ label: 'Yes, I’ll update the register', status: 'partial', note: `Fill in retention for: ${t.rows.join('; ')}.` },
                      { label: 'Needs a decision from legal / HR', status: 'partial', note: 'Retention periods pending a decision from data owners. Track to closure before audit.' }] });
          return P('pass', `${e.value} data sets listed with all four required attributes.`);
        } },
        { key: 'DP-2/dfd', req: 'DP-2', label: 'Personal data flow diagram', run(F) {
          return F.get('dfd').ok ? P('pass', 'A personal data flow diagram is referenced.') : P('fail', 'No personal data flow diagram is referenced.');
        } },
        { key: 'DP-3/review', req: 'DP-3', label: 'Reviewed in the last 12 months', run(F, x) {
          const r = F.get('reviewed');
          if (!r.d) return P('unknown', 'No review date found.');
          const a = ageDays(r.d, x.ref);
          return a <= 365 ? P('pass', `Last reviewed ${r.value} (${ago(a)}).`) : P('fail', `Last reviewed ${r.value} (${ago(a)}).`);
        } },
        { key: 'DP-4/enc', req: 'DP-4', label: 'Encryption at rest and in transit', run(F, x) {
          const e = F.get('enc');
          if (e.rest && e.transit) return P('pass', 'Encryption at rest and in transit is documented.');
          if (e.rest || e.transit) return P(x.profile.pd ? 'fail' : 'warn', `Only encryption ${e.rest ? 'at rest' : 'in transit'} is documented${x.profile.pd ? '. Both are required for substantive personal data.' : '.'}`);
          return P('unknown', 'No data protection measures are described.');
        } },
        { key: 'DP-5/leak', req: 'DP-5', label: 'Leakage prevention measures', run(F) {
          return F.get('leak').ok ? P('pass', 'USB/DLP or contractual confidentiality controls are documented.') : P('unknown', 'No leakage controls mentioned.');
        } },
      ],
    },

    /* ---------------------------------------------------------------- */
    backup_report: {
      name: 'Backup job report', domain: 'BK',
      signals: [/backup/g, /restore/g, /job/g, /repositor|snapshot|retention/g, /immutable|offsite|off-site/g],
      extract(doc) {
        const f = F();
        const last = gDate(doc, /(last successful|last backup|latest successful)/i);
        f.add('last', 'Last successful backup', fmtDate(last && last.d), last && last.snippet, { d: last && last.d });
        const jobs = gRatio(doc, /(successful|success)/i);
        const rate = gPct(doc, /success rate/i);
        if (rate) f.add('rate', 'Job success rate', rate.n + '%', rate.snippet, { n: rate.n });
        const sys = grab(doc, /(protected systems|systems protected|workloads|backup scope)/i, /.+/, 1);
        f.add('systems', 'Protected systems', sys ? trimSnip(sys.m[0].replace(/^[:\s]+/, '')) : 'Not listed', sys && sys.snippet, { ok: !!sys, text: sys ? sys.m[0] : '' });
        const sched = line(doc, /\b(daily|weekly|hourly|nightly)\b/i);
        f.add('schedule', 'Schedule', sched ? (sched.match(/\b(daily|weekly|hourly|nightly)\b/gi) || []).join(' / ') : 'Not found', sched, { ok: !!sched, auto: /automat|schedul/i.test(doc.text) });
        const enc = line(doc, /(encrypt|aes)/i);
        f.add('enc', 'Encryption', enc ? 'Enabled' : 'Not found', enc, { ok: !!enc && !/not encrypted|encryption: (off|disabled|no)/i.test(enc) });
        const sep = line(doc, /(offsite|off-site|immutable|air[- ]?gap|offline copy|object lock)/i);
        f.add('sep', 'Separate / offsite copy', sep ? 'Yes' : 'Not found', sep, { ok: !!sep });
        const rt = gDate(doc, /(last restore test|restore test|test restore|recovery test)/i);
        f.add('restore', 'Last restore test', fmtDate(rt && rt.d), rt && rt.snippet, { d: rt && rt.d });
        const cloud = line(doc, /(microsoft 365|m365|exchange online|sharepoint|google workspace|saas)/i);
        f.add('cloud', 'Cloud workloads backed up', cloud ? 'Yes' : 'No', cloud, { ok: !!cloud });
        if (jobs) f.add('jobs', 'Successful jobs', `${jobs.a} of ${jobs.b}`, jobs.snippet);
        return f.list;
      },
      checks: [
        { key: 'BK-1/systems', req: 'BK-1', label: 'Critical systems backed up', run(F) {
          const s = F.get('systems');
          return s.ok ? P('pass', `Protected systems listed: ${s.value}`) : P('unknown', 'The report doesn’t list which systems are protected.', {
            q: 'Which business-critical systems does this backup cover?', options: [{ label: 'All critical systems', status: 'met', note: 'User confirms all critical systems are covered. Attach the job list as evidence.' }, { label: 'Only some', status: 'partial', note: 'Not all critical systems are backed up.' }] });
        } },
        { key: 'BK-2/regular', req: 'BK-2', label: 'Regular automated backups', run(F, x) {
          const l = F.get('last'), s = F.get('schedule');
          if (!l.d) return P(s.ok ? 'warn' : 'unknown', s.ok ? `Schedule found (${s.value}) but no last-successful date.` : 'No schedule or last-successful date found.');
          const a = ageDays(l.d, x.ref);
          if (a <= 8 && s.ok) return P('pass', `${s.value} schedule; last successful backup ${l.value} (${ago(a)})${F.get('rate') ? `, ${F.get('rate').value} job success` : ''}.`);
          return P('warn', `Last successful backup was ${l.value} (${ago(a)}).`);
        } },
        { key: 'BK-3/enc', req: 'BK-3', label: 'Backups protected', run(F) {
          return F.get('enc').ok ? P('pass', 'Backup encryption is enabled.') : P('fail', 'No evidence that backups are encrypted or access-restricted.');
        } },
        { key: 'BK-4/sep', req: 'BK-4', label: 'Stored separately / offsite', run(F) {
          return F.get('sep').ok ? P('pass', 'An offsite / immutable copy is kept separate from production.') : P('fail', 'No separate, offsite or immutable copy is mentioned.');
        } },
        { key: 'BK-5/restore', req: 'BK-5', label: 'Restore tested in the last 6 months', run(F, x) {
          const r = F.get('restore');
          if (!r.d) return P('unknown', 'No restore test is recorded.', {
            q: 'Have you tested restoring from these backups?', options: [{ label: 'Yes, I’ll upload the record', status: 'pending', note: 'Restore test record to be uploaded.' }, { label: 'Not yet', status: 'gap', note: 'Schedule a restore test at least twice a year.' }] });
          const a = ageDays(r.d, x.ref);
          if (a <= 183) return P('pass', `Last restore test ${r.value} (${ago(a)}).`);
          return P('fail', `Last restore test was ${r.value} (${ago(a)}). CSA recommends testing at least twice a year.`, {
            q: `The last recorded restore test was ${r.value}. Has a restore been done since, even an ad-hoc one?`,
            options: [{ label: 'Yes, but not recorded', status: 'partial', note: 'Ad-hoc restores performed but not recorded. Log restores as tests going forward.' },
                      { label: 'No, we’ll schedule one', status: 'gap', note: 'Restore test overdue. Schedule one and repeat every 6 months.' }] });
        } },
        { key: 'BK-6/cloud', req: 'BK-6', label: 'Cloud data backed up', run(F) {
          return F.get('cloud').ok ? P('pass', 'Cloud workloads (e.g. Microsoft 365) are in the backup scope.') : P('fail', 'Cloud workloads are not in the backup scope.');
        } },
      ],
    },

    /* ---------------------------------------------------------------- */
    config_report: {
      name: 'Configuration & patch compliance report', domain: 'SS',
      signals: [/patch|update/g, /complian/g, /baseline|benchmark|cis/g, /smb|autorun|autoplay/g, /password|lockout/g, /inactivity|screen lock/g, /audit/g],
      extract(doc) {
        const f = F();
        const dt = gDate(doc, /(report date|as of|as at|generated|last updated)/i);
        f.add('date', 'Report date', fmtDate(dt && dt.d), dt && dt.snippet, { d: dt && dt.d });
        const dev = gNum(doc, /(devices assessed|devices|endpoints)/i);
        if (dev) f.add('devices', 'Devices assessed', dev.n, dev.snippet, { n: dev.n });
        const pc = gPct(doc, /patch compliance|update compliance/i);
        if (pc) f.add('patch', 'Patch compliance', pc.n + '%', pc.snippet, { n: pc.n });
        const od = gNum(doc, /(critical updates? overdue|overdue critical|missing critical)/i);
        f.add('overdue', 'Devices with overdue critical updates', od ? od.n : '—', od && od.snippet, { n: od ? od.n : null });
        const au = gOn(doc, /automatic updates?|auto-?update/i);
        f.add('auto', 'Automatic updates', au ? au.raw : '—', au && au.snippet, { on: au && au.on });
        const bl = gPct(doc, /(baseline|benchmark|cis)/i);
        f.add('baseline', 'Security baseline compliance', bl ? bl.n + '%' : '—', bl && bl.snippet, { n: bl ? bl.n : null });
        const smb = gOn(doc, /smb ?v?[1lI|]/i), ftp = gOn(doc, /ftp/i), mac = gOn(doc, /macros?/i);
        f.add('proto', 'SMBv1 / FTP / macros', [smb && 'SMBv1 ' + smb.raw, ftp && 'FTP ' + ftp.raw, mac && 'Macros ' + mac.raw].filter(Boolean).join(' · ') || '—', (smb || ftp || mac || {}).snippet, { ok: (smb ? smb.off : true) && (ftp ? ftp.off : true) && !!(smb || ftp) });
        const ar = gOn(doc, /auto ?run|auto ?play/i), wifi = gOn(doc, /(open wi-?fi|open networks?)/i);
        f.add('autorun', 'AutoRun / open Wi-Fi auto-connect', [ar && 'AutoRun ' + ar.raw, wifi && 'Open Wi-Fi ' + wifi.raw].filter(Boolean).join(' · ') || '—', (ar || wifi || {}).snippet, { ok: ar && ar.off, wifi: wifi ? wifi.off : null });
        const lg = gOn(doc, /audit log/i);
        f.add('logging', 'Audit logging', lg ? lg.raw : '—', lg && lg.snippet, { on: lg && lg.on });
        const lock = gNum(doc, /(screen lock|inactivity|session time ?out)/i);
        f.add('lock', 'Inactivity lock (minutes)', lock ? lock.n : '—', lock && lock.snippet, { n: lock ? lock.n : null });
        const pw = gNum(doc, /(minimum password length|password minimum length|min(imum)? length)/i);
        f.add('pwlen', 'Minimum password length', pw ? pw.n : '—', pw && pw.snippet, { n: pw ? pw.n : null });
        const lo = gNum(doc, /lockout threshold|account lockout/i);
        f.add('lockout', 'Lockout threshold (attempts)', lo ? lo.n : '—', lo && lo.snippet, { n: lo ? lo.n : null });
        return f.list;
      },
      checks: [
        { key: 'SS-1/baseline', req: 'SS-1', label: 'Configuration baseline enforced', run(F) {
          const b = F.get('baseline');
          if (b.n == null) return P('unknown', 'No baseline compliance figure found.');
          return b.n >= 80 ? P('pass', `Security baseline compliance at ${b.value}.`) : P('warn', `Baseline compliance is only ${b.value}.`);
        } },
        { key: 'SS-2/proto', req: 'SS-2', label: 'Insecure protocols / services disabled', run(F) {
          const p = F.get('proto');
          if (p.value === '—') return P('unknown', 'Protocol settings not shown.');
          return p.ok ? P('pass', `${p.value}.`) : P('fail', `Insecure protocol still enabled: ${p.value}.`);
        } },
        { key: 'SS-3/autorun', req: 'SS-3', label: 'AutoRun & open Wi-Fi auto-connect disabled', run(F) {
          const a = F.get('autorun');
          if (a.value === '—') return P('unknown', 'AutoRun setting not shown.');
          if (a.ok && a.wifi !== false) return P('pass', `${a.value}.`);
          return P('fail', `${a.value}.`);
        } },
        { key: 'SS-4/logging', req: 'SS-4', label: 'Audit logging enabled', run(F) {
          const l = F.get('logging');
          if (l.value === '—') return P('unknown', 'Audit logging status not shown.');
          return l.on ? P('pass', 'Audit logging is enabled.') : P('fail', 'Audit logging is not enabled.');
        } },
        { key: 'SS-5/lock', req: 'SS-5', label: 'Screen lock ≤ 15 minutes', run(F) {
          const l = F.get('lock');
          if (l.n == null) return P('unknown', 'Inactivity lock setting not shown.');
          return l.n <= 15 ? P('pass', `Devices lock after ${l.n} minutes of inactivity.`) : P('fail', `Devices lock after ${l.n} minutes (recommended: 15).`);
        } },
        { key: 'SS-6/patch', req: 'SS-6', label: 'Critical updates applied promptly', run(F) {
          const o = F.get('overdue'), p = F.get('patch');
          if (o.n == null && !p) return P('unknown', 'No patch compliance data found.');
          if (!o.n) return P('pass', `Patch compliance ${p ? p.value : ''} with no overdue critical updates.`);
          return P('warn', `${o.n} device${o.n > 1 ? 's have' : ' has'} critical updates overdue${p ? ` (overall compliance ${p.value})` : ''}.`, {
            q: `${o.n} device${o.n > 1 ? 's have' : ' has'} overdue critical updates. Is there a plan to remediate ${o.n > 1 ? 'them' : 'it'}?`,
            options: [{ label: 'Yes, being patched this month', status: 'partial', note: `${o.n} devices with overdue critical updates being remediated. Re-export the report once complete.` },
                      { label: 'They are offline / spare devices', status: 'partial', note: 'Overdue devices reported as offline/spare. Retire them or remove them from scope, and update the inventory.' },
                      { label: 'No plan yet', status: 'gap', note: 'Define a patch SLA for critical updates and remediate overdue devices.' }] });
        } },
        { key: 'SS-7/auto', req: 'SS-7', label: 'Automatic updates enabled', run(F) {
          const a = F.get('auto');
          if (a.value === '—') return P('unknown', 'Automatic update setting not shown.');
          return a.on ? P('pass', `Automatic updates: ${a.value}.`) : P('fail', 'Automatic updates are disabled.');
        } },
        { key: 'AC-5/pwlen', req: 'AC-5', label: 'Passphrases of 12+ characters', run(F) {
          const p = F.get('pwlen');
          if (p.n == null) return P('unknown', 'Password length policy not shown.');
          if (p.n >= 12) return P('pass', `Minimum password length is ${p.n} characters.`);
          return P('fail', `Minimum password length is ${p.n} characters, below the 12-character passphrase CSA expects.`, {
            q: `The minimum password length is ${p.n}. Is a longer length enforced somewhere else, e.g. in Entra ID or a fine-grained policy?`,
            options: [{ label: 'Yes, enforced elsewhere', status: 'review', note: 'A longer length is reportedly enforced elsewhere. Upload evidence of the effective policy.' },
                      { label: 'No, we’ll raise it to 12', status: 'gap', note: 'Raise minimum password length to at least 12 characters.' }] });
        } },
        { key: 'AC-6/lockout', req: 'AC-6', label: 'Lock-out after failed log-ins', run(F) {
          const l = F.get('lockout');
          if (l.n == null) return P('unknown', 'Lockout policy not shown.');
          if (l.n === 0) return P('fail', 'Account lockout is disabled (threshold 0).');
          return l.n <= 10 ? P('pass', `Accounts lock after ${l.n} failed attempts.`) : P('warn', `Lockout after ${l.n} attempts (CSA example: 10).`);
        } },
      ],
    },

    /* ---------------------------------------------------------------- */
    av_console: {
      name: 'Endpoint protection (anti-malware) console', domain: 'AV',
      signals: [/real[- ]?time/g, /antivirus|anti-?malware|endpoint protection|defender/g, /threat|quarantin|malware/g, /security intelligence|signature|definition/g, /firewall/g, /protected devices/g],
      extract(doc) {
        const f = F();
        const dt = gDate(doc, /(report time|as of|as at|generated|report date)/i);
        f.add('date', 'Report date', fmtDate(dt && dt.d), dt && dt.snippet, { d: dt && dt.d });
        const cov = gRatio(doc, /(protected devices|devices protected|onboarded|coverage)/i);
        if (cov) f.add('coverage', 'Protected devices', `${cov.a} of ${cov.b}`, cov.snippet, { a: cov.a, b: cov.b });
        const rt = gOn(doc, /real[- ]?time protection|on-access/i);
        f.add('rt', 'Real-time protection', rt ? rt.raw : '—', rt && rt.snippet, { on: rt && rt.on });
        const upd = gDate(doc, /(last updated|signatures? updated|definitions? updated|intelligence updated)/i);
        f.add('sig', 'Signatures last updated', fmtDate(upd && upd.d), upd && upd.snippet, { d: upd && upd.d });
        const au = gOn(doc, /automatic updates?|auto-?update/i);
        f.add('auto', 'Automatic signature updates', au ? au.raw : '—', au && au.snippet, { on: au && au.on });
        const fw = gOn(doc, /(host firewall|windows firewall|firewall status|firewall)/i);
        f.add('fw', 'Host firewall', fw ? fw.raw : '—', fw && fw.snippet, { on: fw && fw.on });
        const rr = gDate(doc, /(rule review|firewall review)/i);
        f.add('review', 'Firewall rule review', fmtDate(rr && rr.d), rr && rr.snippet, { d: rr && rr.d });
        const tamper = gOn(doc, /tamper protection/i);
        if (tamper) f.add('tamper', 'Tamper protection', tamper.raw, tamper.snippet);
        return f.list;
      },
      checks: [
        { key: 'AV-1/coverage', req: 'AV-1', label: 'Anti-malware on all endpoints', run(F) {
          const c = F.get('coverage');
          if (!c) return P('unknown', 'The screenshot doesn’t show how many devices are protected out of the total.', {
            q: 'Does your console show protected devices out of the total? A coverage figure is what auditors compare with the asset register.',
            options: [{ label: 'I’ll upload a coverage report', status: 'pending', note: 'Coverage report to be provided.' }, { label: 'All devices are protected', status: 'review', note: 'Coverage claimed as 100%. Assessor will compare against the asset inventory.' }] });
          if (c.a >= c.b) return P('pass', `All ${c.b} devices report protection.`);
          const gap = c.b - c.a;
          return P('warn', `${c.value} devices protected: ${gap} device${gap > 1 ? 's' : ''} not reporting.`, {
            q: `${gap} device${gap > 1 ? 's aren’t' : ' isn’t'} reporting to the anti-malware console. Do you know what ${gap > 1 ? 'they are' : 'it is'}?`,
            options: [{ label: 'Lost / retired, not yet removed', status: 'partial', note: `${gap} devices to be retired from the inventory and console.` },
                      { label: 'Active devices without the agent', status: 'gap', note: `${gap} active devices without anti-malware. Onboard them immediately.` },
                      { label: 'Protected by another product', status: 'review', note: 'Remaining devices reportedly protected by a different product. Upload that console’s evidence.' }] });
        } },
        { key: 'AV-2/rt', req: 'AV-2', label: 'Real-time scanning on', run(F) {
          const r = F.get('rt');
          if (r.value === '—') return P('unknown', 'Real-time protection status not visible.');
          return r.on ? P('pass', 'Real-time protection is on.') : P('fail', 'Real-time protection is off.');
        } },
        { key: 'AV-3/sig', req: 'AV-3', label: 'Signatures updated automatically', run(F, x) {
          const s = F.get('sig'), a = F.get('auto');
          if (!s.d) return P(a.on ? 'pass' : 'unknown', a.on ? 'Automatic updates are on.' : 'Signature update date not visible.');
          const age = ageDays(s.d, x.ref);
          if (age <= 7 && a.on !== false) return P('pass', `Signatures updated ${s.value} (${ago(age)})${a.on ? ', automatic updates on' : ''}.`);
          return P('fail', `Signatures last updated ${s.value} (${ago(age)}).`);
        } },
        { key: 'AV-4/fw', req: 'AV-4', label: 'Firewall enabled', run(F) {
          const f = F.get('fw');
          if (f.value === '—') return P('unknown', 'Firewall status not visible.');
          return f.on ? P('pass', `Host firewall is on (${(f.snippet || f.value).replace(/^.*?:\s*/, '')}).`) : P('fail', 'Host firewall is off.');
        } },
        { key: 'AV-5/review', req: 'AV-5', label: 'Firewall rules reviewed annually', run(F, x) {
          const r = F.get('review');
          if (!r.d) return P('unknown', 'No firewall rule review date shown.');
          const a = ageDays(r.d, x.ref);
          return a <= 365 ? P('pass', `Firewall rules reviewed ${r.value} (${ago(a)}).`) : P('fail', `Firewall rules last reviewed ${r.value} (${ago(a)}).`);
        } },
      ],
    },

    /* ---------------------------------------------------------------- */
    identity_console: {
      name: 'Identity & access report', domain: 'AC',
      signals: [/mfa|multi-?factor/g, /account/g, /admin/g, /inactive|dormant|last sign-?in|last logon/g, /access review/g, /username/g],
      extract(doc) {
        const f = F();
        const dt = gDate(doc, /(as of|as at|report date|generated)/i);
        f.add('date', 'Report date', fmtDate(dt && dt.d), dt && dt.snippet, { d: dt && dt.d });
        const tot = gNum(doc, /total accounts/i);
        if (tot) f.add('total', 'Total accounts', tot.n, tot.snippet);
        const types = ['user', 'admin', 'service', 'third-party'].filter(t => new RegExp(t.replace('-', '[- ]?'), 'i').test(doc.text));
        const colsLine = line(doc, /(columns|fields)/i) || '';
        const cols = ['name', 'username', 'department', 'role', 'created', 'last sign'].filter(c => colsLine.toLowerCase().includes(c));
        f.add('cols', 'Inventory columns', cols.length ? cols.length + ' of 6' : 'Not shown', colsLine || null, { n: cols.length, types });
        const mfa = gRatio(doc, /(admins? with mfa|mfa .*admin|admin.*mfa)/i);
        if (mfa) f.add('mfa', 'Admins with MFA', `${mfa.a} of ${mfa.b}`, mfa.snippet, { a: mfa.a, b: mfa.b });
        const noMfa = grab(doc, /without mfa/i, /([a-z0-9._-]{4,})/i);
        if (noMfa) f.add('nomfa', 'Admin without MFA', noMfa.m[1], noMfa.snippet, { name: noMfa.m[1] });
        const sep = gRatio(doc, /separate admin/i);
        if (sep) f.add('sep', 'Separate admin accounts', `${sep.a} of ${sep.b}`, sep.snippet, { a: sep.a, b: sep.b });
        const ina = gNum(doc, /(inactive|dormant|no sign-?in)/i);
        f.add('inactive', 'Accounts inactive > 60 days', ina ? ina.n : '—', ina && ina.snippet, { n: ina ? ina.n : null });
        const rev = gDate(doc, /(access review|account review)/i);
        f.add('review', 'Last access review', fmtDate(rev && rev.d), rev && rev.snippet, { d: rev && rev.d });
        const req = line(doc, /(access requests?|leavers?|joiners?)/i);
        f.add('jml', 'Joiner / leaver process', req ? 'Evidenced' : 'Not shown', req, { ok: !!req });
        return f.list;
      },
      checks: [
        { key: 'AC-1/inv', req: 'AC-1', label: 'Account inventory with required fields', run(F) {
          const c = F.get('cols');
          if (c.n >= 6) return P('pass', `Inventory export includes all six fields across ${c.types.join(', ')} accounts.`);
          if (c.n > 0) return P('warn', `Only ${c.n} of the 6 required fields are shown.`);
          return P('unknown', 'Account inventory fields not visible.');
        } },
        { key: 'AC-2/jml', req: 'AC-2', label: 'Access approval process', run(F) {
          return F.get('jml').ok ? P('pass', `Access changes go through an approval process: ${F.get('jml').snippet}`) : P('unknown', 'No access approval evidence shown.');
        } },
        { key: 'AC-3/inactive', req: 'AC-3', label: 'No accounts inactive > 60 days', run(F) {
          const i = F.get('inactive');
          if (i.n == null) return P('unknown', 'Inactive account figure not shown.');
          if (i.n === 0) return P('pass', 'No accounts inactive for more than 60 days.');
          const accts = `${i.n} account${i.n > 1 ? 's' : ''}`;
          return P('fail', `${accts} ${i.n > 1 ? 'have' : 'has'} been inactive for more than 60 days.`, {
            q: `${accts} ${i.n > 1 ? 'have' : 'has'} had no sign-in for over 60 days. ${i.n > 1 ? 'Are any of them' : 'Is it'} still needed?`,
            options: [{ label: 'No, we’ll disable them now', status: 'partial', note: `Disable ${i.n} dormant account${i.n > 1 ? 's' : ''} and re-export the report.` },
                      { label: 'Some are non-interactive service accounts', status: 'review', note: 'Some dormant accounts are reportedly service accounts. Document their owners and purpose.' },
                      { label: 'Need to investigate', status: 'gap', note: `${i.n} dormant accounts to be investigated and removed.` }] });
        } },
        { key: 'AC-4/sep', req: 'AC-4', label: 'Separate admin accounts', run(F) {
          const s = F.get('sep');
          if (!s) return P('unknown', 'No information on separate admin accounts.');
          return s.a >= s.b ? P('pass', `All ${s.b} admins use separate admin accounts.`) : P('fail', `${s.b - s.a} admin${s.b - s.a > 1 ? 's use their' : ' uses their'} daily account for admin work.`);
        } },
        { key: 'AC-7/mfa', req: 'AC-7', label: 'MFA on every admin account', run(F) {
          const m = F.get('mfa'), n = F.get('nomfa');
          if (!m) return P('unknown', 'MFA coverage for admin accounts not shown.');
          if (m.a >= m.b) return P('pass', `All ${m.b} admin accounts have MFA enforced.`);
          const who = n ? n.value : `${m.b - m.a} account(s)`;
          return P('warn', `${m.value} admin accounts have MFA. ${who} does not.`, {
            q: `Admin account “${who}” has no MFA. What is it used for?`,
            options: [{ label: 'Break-glass emergency account', status: 'partial', note: 'Break-glass account without MFA: acceptable only if credentials are vaulted, use is alerted on and the exclusion is documented.' },
                      { label: 'Legacy integration, will migrate', status: 'gap', note: `Migrate ${who} to MFA or a managed identity.` },
                      { label: 'Old account, will delete', status: 'partial', note: `Delete ${who} and re-export the MFA report.` }] });
        } },
        { key: 'AC-8/review', req: 'AC-8', label: 'Quarterly access review', run(F, x) {
          const r = F.get('review');
          if (!r.d) return P('unknown', 'No access review date shown.');
          const a = ageDays(r.d, x.ref);
          return a <= 95 ? P('pass', `Last access review ${r.value} (${ago(a)}).`) : P('fail', `Last access review ${r.value} (${ago(a)}): more than a quarter ago.`);
        } },
      ],
    },

    /* ---------------------------------------------------------------- */
    ir_plan: {
      name: 'Incident response plan', domain: 'IR',
      signals: [/incident response/g, /escalat/g, /contain/g, /ransomware/g, /playbook|scenario/g, /post-incident|lessons/g, /severity/g],
      extract(doc) {
        const f = F();
        const ver = grab(doc, /version/i, /(\d+(?:\.\d+)*)/);
        if (ver) f.add('version', 'Version', ver.m[1], ver.snippet);
        const rev = gDate(doc, /(last reviewed|reviewed on|review date)/i) || gDate(doc, /(approved|effective)/i);
        f.add('reviewed', 'Last reviewed', fmtDate(rev && rev.d), rev && rev.snippet, { d: rev && rev.d });
        const ROLES = [/incident manager|incident lead/i, /technical lead|it lead|it operations/i, /communications? lead|corporate communications|\bpr\b/i, /data protection officer|dpo/i, /executive|ceo|senior management/i];
        const roles = ROLES.filter(r => r.test(doc.text)).length;
        f.add('roles', 'Roles defined', roles + ' roles', line(doc, /roles/i), { n: roles });
        const SC = { Ransomware: /ransomware/i, 'Phishing / social engineering': /phishing|social engineering/i, 'Data breach': /data breach/i, DDoS: /ddos|denial[- ]of[- ]service/i };
        const sc = Object.keys(SC).filter(k => SC[k].test(doc.text));
        f.add('scenarios', 'Scenarios covered', sc.join(', ') || 'None', null, { have: sc, missing: Object.keys(SC).filter(k => !sc.includes(k)) });
        const comms = line(doc, /(escalat|notify|notification|regulator|pdpc)/i);
        f.add('comms', 'Escalation & notification', comms ? 'Defined' : 'Not found', comms, { ok: !!comms });
        const pub = line(doc, /(intranet|all staff|all employees|onboarding|briefed)/i);
        f.add('comm2', 'Communicated to staff', pub ? 'Yes' : 'Not found', pub, { ok: !!pub });
        const pir = line(doc, /(post-incident|lessons learn)/i);
        f.add('pir', 'Post-incident review', pir ? 'Defined' : 'Not found', pir, { ok: !!pir });
        const cloud = line(doc, /(cloud|microsoft 365|sharepoint|csp|tenant)/i);
        f.add('cloud', 'Cloud scenario', cloud ? 'Included' : 'Not found', cloud, { ok: !!cloud });
        const ai = line(doc, /(ai tool|generative ai|artificial intelligence|chatgpt|copilot|\bai\b)/i);
        f.add('ai', 'AI scenario', ai ? 'Included' : 'Not found', ai, { ok: !!ai });
        return f.list;
      },
      checks: [
        { key: 'IR-1/content', req: 'IR-1', label: 'Roles, scenarios and communication plan', run(F) {
          const r = F.get('roles'), s = F.get('scenarios'), c = F.get('comms');
          const issues = [];
          if (r.n < 3) issues.push('fewer than three response roles defined');
          if (s.missing.length) issues.push('no playbook for ' + s.missing.join(', '));
          if (!c.ok) issues.push('no escalation / notification timeline');
          if (!issues.length) return P('pass', `${r.value}, playbooks for ${s.have.join(', ')}, and an escalation & notification plan.`);
          return P(issues.length > 1 ? 'fail' : 'warn', 'Plan found but ' + issues.join('; ') + '.');
        } },
        { key: 'IR-2/comm', req: 'IR-2', label: 'Communicated to all employees', run(F) {
          return F.get('comm2').ok ? P('pass', `Plan communicated to staff: ${F.get('comm2').snippet}`) : P('unknown', 'No evidence the plan was communicated to employees.');
        } },
        { key: 'IR-3/pir', req: 'IR-3', label: 'Post-incident review process', run(F) {
          return F.get('pir').ok ? P('pass', 'Post-incident review and lessons-learnt process defined.') : P('fail', 'No post-incident review process.');
        } },
        { key: 'IR-4/review', req: 'IR-4', label: 'Reviewed in the last 12 months', run(F, x) {
          const r = F.get('reviewed');
          if (!r.d) return P('unknown', 'No review date in the document-control table.');
          const a = ageDays(r.d, x.ref);
          if (a <= 365) return P('pass', `Last reviewed ${r.value} (${ago(a)}).`);
          return P('fail', `Last reviewed ${r.value} (${ago(a)}), more than 12 months ago.`, {
            q: `The plan was last reviewed on ${r.value}. Has it been reviewed since without the document being updated?`,
            options: [{ label: 'Reviewed, document not updated', status: 'partial', note: 'Plan reviewed but document control not updated. Record the review in the version table.' },
                      { label: 'Not reviewed', status: 'gap', note: 'Review the incident response plan (contacts, scenarios) and re-approve it.' }] });
        } },
        { key: 'IR-5/cloud', req: 'IR-5', label: 'Cloud incident scenario', run(F) {
          return F.get('cloud').ok ? P('pass', 'Includes a cloud data-exposure scenario and provider contacts.') : P('fail', 'No cloud-specific scenario.');
        } },
        { key: 'IR-6/ai', req: 'IR-6', label: 'AI incident scenario', run(F) {
          if (F.get('ai').ok) return P('pass', 'Includes an AI-related incident scenario.');
          return P('fail', 'No AI-related incident scenario, which is required when AI is in scope.', {
            q: 'There’s no AI scenario, e.g. an employee pasting customer data into a public AI tool. Is it covered by another playbook?',
            options: [{ label: 'Covered by the data-breach playbook', status: 'partial', note: 'Make AI disclosure an explicit trigger in the data-breach playbook.' },
                      { label: 'No, we’ll add one', status: 'gap', note: 'Add an AI data-disclosure playbook to the incident response plan.' }] });
        } },
      ],
    },

    /* ---------------------------------------------------------------- */
    risk_register: {
      name: 'Risk register & scope document', domain: 'RM',
      signals: [/risk register|risk/g, /likelihood/g, /impact/g, /treatment|mitigat/g, /owner/g, /scope/g, /accept/g],
      extract(doc) {
        const f = F();
        const rev = gDate(doc, /(last reviewed|reviewed on|review date)/i);
        f.add('reviewed', 'Last reviewed', fmtDate(rev && rev.d), rev && rev.snippet, { d: rev && rev.d });
        const scope = line(doc, /statement of scope|scope of certification/i);
        const pillars = line(doc, /pillar/i);
        f.add('scope', 'Statement of scope', scope ? 'Defined' : 'Not found', scope, { ok: !!scope, pillars });
        const sa = gDate(doc, /self-?assessment/i);
        f.add('sa', 'Self-assessment completed', sa ? fmtDate(sa.d) : (line(doc, /self-?assessment/i) ? 'Mentioned' : 'Not found'), sa ? sa.snippet : line(doc, /self-?assessment/i), { ok: !!(sa || line(doc, /self-?assessment.*complet/i)) });
        const risks = doc.lines.filter(l => /^R-?\d+/i.test(l));
        f.add('risks', 'Risks recorded', risks.length, risks[0], { n: risks.length });
        const eosIdx = doc.lines.findIndex((l, i) => /(end[- ]of[- ]support|\beos\b|windows 10|unsupported)/i.test(l) && !/summary/i.test(l) && /(accept|approv)/i.test(doc.lines.slice(Math.max(0, i - 2), i + 4).join(' ')));
        const eosText = eosIdx >= 0 ? doc.lines.slice(Math.max(0, eosIdx - 2), eosIdx + 4).join(' ') : '';
        let rowId = null;
        for (let i = eosIdx; i >= 0 && i > eosIdx - 4; i--) { const m = doc.lines[i].match(/^(R-?\d+)/i); if (m) { rowId = m[1]; break; } }
        const APR = '(cto|ceo|cfo|coo|cio|ciso|managing director|director|board|senior management|risk committee)';
        let approver = (eosText.match(new RegExp('(?:accepted|approved|signed off)\\s+by\\s+(?:the\\s+)?' + APR, 'i')) || eosText.match(new RegExp('\\b' + APR + '\\b', 'i')) || [])[1];
        if (approver && /^(cto|ceo|cfo|coo|cio|ciso)$/i.test(approver)) approver = approver.toUpperCase();
        f.add('eos', 'EOS risk acceptance', eosIdx >= 0 ? (approver ? `Accepted by ${approver}` : 'Accepted') : 'Not found', eosIdx >= 0 ? trimSnip(doc.lines[eosIdx]) : null, { ok: eosIdx >= 0, approver, id: rowId });
        const nda = grab(doc, /\bndas?\b|non-disclosure/i, /.+/, 1);
        const ndaR = nda ? (nda.snippet.match(RX.ratio) || null) : null;
        f.add('nda', 'NDAs for third parties', nda ? (ndaR ? `${ndaR[1]} of ${ndaR[2]}` : /all/i.test(nda.snippet) ? 'All signed' : 'Referenced') : 'Not found', nda && nda.snippet, { ok: !!nda, a: ndaR && num(ndaR[1]), b: ndaR && num(ndaR[2]), all: nda && /all/i.test(nda.snippet) });
        const vq = gRatio(doc, /(questionnaire|vendor assessment|vendors assessed|supplier assessment)/i);
        f.add('vendors', 'Vendors assessed', vq ? `${vq.a} of ${vq.b}` : (line(doc, /(vendor|supplier)/i) ? 'Mentioned' : 'Not found'), vq ? vq.snippet : line(doc, /(vendor|supplier)/i), { a: vq && vq.a, b: vq && vq.b, ok: !!line(doc, /(vendor|supplier)/i) });
        const owners = /owner/i.test(doc.text) && /likelihood|impact|rating/i.test(doc.text);
        f.add('owners', 'Owners & ratings', owners ? 'Yes' : 'No', line(doc, /likelihood|rating/i), { ok: owners });
        return f.list;
      },
      checks: [
        { key: 'RM-1/scope', req: 'RM-1', label: 'Scope & statement of scope', run(F) {
          const s = F.get('scope');
          return s.ok ? P('pass', `Statement of scope defined${s.pillars ? '; ' + s.pillars : ''}.`) : P('unknown', 'No statement of scope found.');
        } },
        { key: 'RM-2/sa', req: 'RM-2', label: 'Self-assessment completed', run(F) {
          const s = F.get('sa');
          return s.ok ? P('pass', `Self-assessment completed (${s.value}).`) : P('unknown', 'No record of the self-assessment.');
        } },
        { key: 'RM-3/eos', req: 'RM-3', label: 'EOS risk accepted by senior management', run(F) {
          const e = F.get('eos');
          if (!e.ok) return P('unknown', 'No end-of-support risk acceptance found in this register.');
          return e.approver ? P('pass', `EOS risk ${e.id ? '(' + e.id + ') ' : ''}accepted by ${e.approver.length <= 3 ? e.approver.toUpperCase() : e.approver}, with compensating controls.`) : P('warn', 'EOS risk recorded as accepted, but no senior approver is named.');
        } },
        { key: 'RM-4/nda', req: 'RM-4', label: 'NDAs for third parties', run(F) {
          const n = F.get('nda');
          if (!n.ok) return P('unknown', 'No NDA information found.');
          if (n.a != null && n.b != null && n.a < n.b) return P('fail', `Only ${n.a} of ${n.b} third parties have signed NDAs.`);
          return P('pass', `NDAs in place: ${n.value}.`);
        } },
        { key: 'RM-5/vendors', req: 'RM-5', label: 'Vendor security reviews', run(F) {
          const v = F.get('vendors');
          if (v.a != null && v.b != null) {
            if (v.a >= v.b) return P('pass', `All ${v.b} vendors assessed.`);
            return P('warn', `${v.value} vendors have completed the security questionnaire.`, {
              q: `Only ${v.value} vendors have been assessed. Do the remaining ${v.b - v.a} handle sensitive data?`,
              options: [{ label: 'No, low-risk vendors', status: 'met', note: 'Unassessed vendors are low-risk (no sensitive data). Document the vendor tiering.' },
                        { label: 'Yes, we’re chasing them', status: 'partial', note: `${v.b - v.a} vendors handling sensitive data still to be assessed.` }] });
          }
          return v.ok ? P('warn', 'Vendors are mentioned, but no assessment coverage is shown.') : P('unknown', 'No vendor information.');
        } },
        { key: 'RM-6/register', req: 'RM-6', label: 'Risk register maintained', run(F, x) {
          const r = F.get('reviewed'), o = F.get('owners');
          if (!o.ok) return P('warn', 'Risks listed without owners or ratings.');
          if (r.d && ageDays(r.d, x.ref) <= 365) return P('pass', `${F.get('risks').value} risks with owners and ratings; reviewed ${r.value}.`);
          return P('warn', 'Risk register found but not reviewed in the last 12 months.');
        } },
      ],
    },
  };

  /* ============== Cyber Trust mark (Supporter → Promoter) ============== */
  // Extra fields and checks for the tier statements. Fields marked ct:true are shown
  // only when a Cyber Trust tier is selected; checks run only when their statement
  // applies (see evaluate). A check that returns null has nothing to report.
  const tierRef = id => { const r = KB.requirements.find(x => x.id === id); return r ? `${KB.TIER_NAME[r.tier]}, ${r.clause}` : id; };
  const ctf = (f, k, label, snip, extra) => f.add(k, label, snip ? 'Found' : 'Not found', snip, Object.assign({ ok: !!snip, ct: true }, extra || {}));
  const ask2 = (q, yes, no, req) => ({ q, options: [{ label: 'Yes, I’ll upload it', status: 'pending', note: yes }, { label: 'No, not yet', status: 'gap', note: `${no} (${tierRef(req)}).` }] });
  function extend(typeId, extra, checks) {
    const t = TYPES[typeId], base = t.extract;
    t.extract = doc => { const f = F(); base(doc).forEach(x => f.list.push(x)); extra(doc, f); return f.list; };
    t.checks.push(...checks);
  }

  extend('training_report', (doc, f) => {
    ctf(f, 'dept', 'Completion tracked by department', line(doc, /(by department|per department|by business unit)/i));
    ctf(f, 'quiz', 'End-of-course assessment', line(doc, /(quiz|pass mark|passing score|assessment score|end-of-course assessment)/i));
  }, [
    { key: 'CT-7.3/metrics', req: 'CT-7.3', label: 'Completion tracked with metrics', run(F) {
      const r = F.get('ratio'), rate = F.get('rate');
      if (!r && !rate) return null;   // TA-1 already asks for the completion figure
      return P('pass', `Completion is measured (${r ? r.value + ' employees' : 'completion rate ' + rate.value})${F.get('dept').ok ? ' and broken down by department' : ''}.`);
    } },
    { key: 'CT-7.4/assess', req: 'CT-7.4', label: 'End-of-course assessment with a pass mark', run(F) {
      if (F.get('quiz').ok) return P('pass', 'Employees are assessed at the end of the course.');
      return P('unknown', 'The report shows completion, but no end-of-course assessment or pass mark.', {
        q: 'Does the training end with a quiz or assessment that employees must pass?',
        options: [{ label: 'Yes, there’s a pass mark', status: 'pending', note: 'Assessment results or the LMS pass-mark setting to be uploaded.' },
                  { label: 'No assessment yet', status: 'gap', note: `Add an end-of-course quiz with a pass mark and retakes (${tierRef('CT-7.4')}).` }] });
    } },
  ]);

  extend('backup_report', (doc, f) => {
    ctf(f, 'product', 'Dedicated backup solution', line(doc, /(backup server|backup software|backup appliance|veeam|acronis|commvault|veritas|rubrik|cohesity|synology|azure backup|aws backup)/i));
  }, [
    { key: 'CT-10.3/auto', req: 'CT-10.3', label: 'Backups run automatically', run(F) {
      const s = F.get('schedule');
      if (s.ok && s.auto) return P('pass', `Backups run as automated, scheduled jobs (${s.value}).`);
      if (s.ok) return P('warn', `A ${s.value} schedule is listed, but the report doesn’t say the jobs run automatically.`);
      return P('unknown', 'No backup schedule was found, so it isn’t clear the backups are automated.');
    } },
    { key: 'CT-10.5/product', req: 'CT-10.5', label: 'Recognised backup technology', run(F) {
      return F.get('product').ok ? P('pass', 'The report comes from a dedicated backup solution with encryption and job reporting.') : null;
    } },
  ]);

  extend('config_report', (doc, f) => {
    ctf(f, 'rings', 'Updates tested before broad release', line(doc, /(pilot ring|test ring|update rings?|staged rollout|\bpilot\b)/i));
  }, [
    { key: 'CT-12.3/monitor', req: 'CT-12.3', label: 'Installed updates monitored', run(F) {
      const p = F.get('patch'), od = F.get('overdue');
      if (!p) return null;
      return P('pass', `Update status is monitored: ${p.value} patch compliance${od && od.n != null ? `, with ${od.n} devices flagged for overdue critical updates` : ''}.`);
    } },
    { key: 'CT-12.6/rings', req: 'CT-12.6', label: 'Updates tested before broad release', run(F) {
      return F.get('rings').ok ? P('pass', 'Updates go to a pilot ring before the broad ring.') : null;
    } },
  ]);

  extend('av_console', (doc, f) => {
    ctf(f, 'email', 'Email protection / DMARC', line(doc, /(dmarc|email protection|email filtering|anti-?phishing|safe attachments|mail filter)/i));
    ctf(f, 'web', 'Web filtering', line(doc, /(web filter|web protection|url filter|dns filter|smartscreen|web content filtering)/i));
  }, [
    { key: 'CT-13.3/email', req: 'CT-13.3', label: 'Real-time detection and email protection', run(F) {
      const rt = F.get('rt'), em = F.get('email');
      if (rt.on && em.ok) return P('pass', 'Real-time protection is on and email protection is configured.');
      if (!rt.on) return P('fail', 'Real-time protection isn’t shown as on.');
      return P('warn', 'Real-time protection is on, but nothing shows email protection (filtering or DMARC).', {
        q: 'The console shows real-time protection, but no email protection. How is email protected?',
        options: [{ label: 'Filtering and DMARC in place', status: 'pending', note: 'Email filtering settings and the DMARC record to be uploaded.' },
                  { label: 'Filtering, but no DMARC', status: 'partial', note: 'Publish a DMARC record (with SPF and DKIM) for the company domain.' },
                  { label: 'No email protection', status: 'gap', note: `Turn on email filtering and publish SPF, DKIM and DMARC (${tierRef('CT-13.3')}).` }] });
    } },
    { key: 'CT-13.4/web', req: 'CT-13.4', label: 'Web filtering', run(F) {
      if (F.get('web').ok) return P('pass', 'Web filtering is turned on.');
      return P('unknown', 'This console doesn’t show web filtering.', ask2('Do you block malicious websites with web filtering (firewall, DNS filter or the endpoint agent)?',
        'Web filtering configuration to be uploaded.', 'Turn on web filtering for malicious and phishing categories', 'CT-13.4'));
    } },
  ]);

  extend('identity_console', (doc, f) => {
    ctf(f, 'roles', 'Role matrix review', line(doc, /(role matrix|role review|rbac review|role-based access review)/i));
    ctf(f, 'signoff', 'Access review signed off', line(doc, /(signed off|sign-off)/i));
  }, [
    { key: 'CT-15.3/roles', req: 'CT-15.3', label: 'Role matrix reviewed annually', run(F) {
      if (F.get('roles').ok) return P('pass', 'A review of the role matrix is recorded.');
      return P('unknown', 'The report shows account reviews, but not a review of the role matrix itself.', ask2(
        'Besides the quarterly account review, do you review the role matrix (which roles exist and what each may do) at least once a year?',
        'Role matrix review with sign-off to be uploaded.', 'Document the role matrix and have system owners review it every year', 'CT-15.3'));
    } },
    { key: 'CT-15.4/signoff', req: 'CT-15.4', label: 'Access reviews approved and signed off', run(F) {
      const r = F.get('review');
      return r.d && F.get('signoff').ok ? P('pass', `The ${r.value} access review was signed off.`) : null;
    } },
  ]);

  extend('ir_plan', (doc, f) => {
    ctf(f, 'breach', 'Data breach notification steps', line(doc, /(pdpc|breach.*notif|notif.*breach)/i));
    ctf(f, 'isolate', 'Malware isolation steps', line(doc, /\b(isolate|isolation)\b/i));
    ctf(f, 'contacts', 'Contacts verified', line(doc, /(call[- ]tree|contacts? (were |last )?verified|contact details verified)/i));
    const ex = grab(doc, /(tabletop|cyber exercise|drill|simulation exercise)/i, firstDate);
    f.add('exercise', 'Last cyber exercise', ex ? fmtDate(ex.m[0]) : 'Not found', ex ? ex.snippet : null, { d: ex ? ex.m[0] : null, ct: true });
  }, [
    { key: 'CT-9.2/breach', req: 'CT-9.2', label: 'Data breach reporting process', run(F) {
      return F.get('breach').ok ? P('pass', 'The plan sets out how data breaches are assessed and notified, including to the PDPC.') : null;
    } },
    { key: 'CT-13.5/contain', req: 'CT-13.5', label: 'Malware isolation and containment', run(F) {
      return F.get('isolate').ok ? P('pass', 'The plan includes steps to isolate and contain infected systems.') : null;
    } },
    { key: 'CT-21.3/contacts', req: 'CT-21.3', label: 'Incident contacts verified', run(F) {
      if (F.get('contacts').ok) return P('pass', 'Incident contacts are verified.');
      return P('unknown', 'The contact list doesn’t record when the contacts were last verified.', {
        q: 'When were the incident response contacts last checked, for example with a call-tree test?',
        options: [{ label: 'In the last quarter', status: 'pending', note: 'Call-tree test or contact verification record to be uploaded.' },
                  { label: 'Not checked regularly', status: 'gap', note: `Verify the contact list and test the call tree every quarter (${tierRef('CT-21.3')}).` }] });
    } },
    { key: 'CT-21.4/exercise', req: 'CT-21.4', label: 'Cyber exercise in the last 12 months', run(F, x) {
      const e = F.get('exercise');
      if (e.d) {
        const a = ageDays(e.d, x.ref);
        return a <= 365 ? P('pass', `Last cyber exercise ${e.value} (${ago(a)}).`) : P('warn', `The last recorded exercise was ${e.value} (${ago(a)}).`);
      }
      return P('unknown', 'The plan doesn’t record any cyber exercise, such as a tabletop.', {
        q: 'Have you run a cyber exercise, such as a tabletop, in the last 12 months?',
        options: [{ label: 'Yes, I’ll upload the report', status: 'pending', note: 'Exercise report to be uploaded.' },
                  { label: 'Not yet', status: 'gap', note: `Run a tabletop exercise with management and IT at least once a year (${tierRef('CT-21.4')}).` }] });
    } },
  ]);

  extend('data_inventory', (doc, f) => {
    const algs = [...new Set((doc.text.match(/\b(aes-?\s?(?:128|192|256)|tls\s?1\.[23](?: or higher| or above|\+)?)/ig) || [])
      .map(s => s.replace(/\s+/g, ' ').replace(/^aes/i, 'AES').replace(/^tls/i, 'TLS')))];
    f.add('crypto', 'Encryption standards named', algs.join(', ') || 'Not found', line(doc, /\b(aes|tls)\b/i), { ok: algs.length > 0, ct: true });
    const dfd = line(doc, /(data flow|dfd)/i);
    const personalOnly = !!dfd && /personal data/i.test(dfd) && !/business-critical|all (critical )?data/i.test(dfd);
    f.add('dfdScope', 'Data flow diagram covers', dfd ? (personalOnly ? 'Personal data only' : 'Business-critical data') : 'Not found', dfd, { ok: !!dfd, personalOnly, ct: true });
  }, [
    { key: 'CT-9.3/crypto', req: 'CT-9.3', label: 'Encryption protocols and key lengths defined', run(F) {
      const c = F.get('crypto');
      return c.ok ? P('pass', `Approved encryption is specified: ${c.value}.`) : null;
    } },
    { key: 'CT-9.6/dfd', req: 'CT-9.6', label: 'Data flow diagram of all business-critical data', run(F) {
      const d = F.get('dfdScope');
      if (!d.ok) return P('unknown', 'No data flow diagram is referenced.', ask2('Do you have a data flow diagram for your business-critical data?',
        'Data flow diagram to be uploaded.', 'Document how business-critical data flows through your systems', 'CT-9.6'));
      if (d.personalOnly) return P('warn', 'The data flow diagram covers personal data only. Promoter needs every business-critical data set (e.g. billing, network configurations) and the controls that keep it in.', {
        q: 'The diagram on file covers personal data. Do you have flow diagrams for your other business-critical data, such as billing and network configurations?',
        options: [{ label: 'Yes, I’ll upload them', status: 'pending', note: 'Data flow diagrams for the remaining business-critical data sets to be uploaded.' },
                  { label: 'Only personal data so far', status: 'partial', note: `Extend the data flow diagram to all business-critical data sets (${tierRef('CT-9.6')}).` }] });
      return P('pass', 'A data flow diagram of business-critical data is referenced.');
    } },
  ]);

  extend('risk_register', (doc, f) => {
    const head = doc.lines.find(l => /(likelihood|impact|rating)/i.test(l) && /owner/i.test(l)) || '';
    const COLS = { priority: /rating|priority|score/i, treatment: /treatment|mitigation|action/i, owner: /owner/i, timeline: /\bdue\b|target date|deadline|timeline/i };
    const have = Object.keys(COLS).filter(k => COLS[k].test(head));
    f.add('regCols', 'Register columns (Cyber Trust)', have.length + ' of 4', head ? trimSnip(head) : null, { have, missing: Object.keys(COLS).filter(k => !have.includes(k)), ct: true });
    ctf(f, 'method', 'Risk assessment methodology', line(doc, /(methodology|risk criteria|risk assessment process)/i));
  }, [
    { key: 'CT-3.1/identify', req: 'CT-3.1', label: 'Cybersecurity risks identified', run(F) {
      const n = F.get('risks').n;
      return n ? P('pass', `${n} cybersecurity risks are recorded in the register.`) : P('unknown', 'No individual risks could be read from the register.');
    } },
    { key: 'CT-3.2/prioritise', req: 'CT-3.2', label: 'Risks analysed and prioritised', run(F) {
      return F.get('regCols').have.includes('priority') ? P('pass', 'Every risk is rated for likelihood and impact, with an overall rating.') : P('warn', 'Risks are listed without a rating or priority.');
    } },
    { key: 'CT-3.3/treat', req: 'CT-3.3', label: 'Treatment decision for each risk', run(F) {
      return F.get('regCols').have.includes('treatment') ? P('pass', 'Every risk has a treatment and a decision (treat or accept).') : P('warn', 'No treatment decision is recorded for each risk.');
    } },
    { key: 'CT-3.4/annual', req: 'CT-3.4', label: 'Risks reviewed in the last 12 months', run(F, x) {
      const r = F.get('reviewed');
      if (!r.d) return P('unknown', 'The register has no review date.');
      const a = ageDays(r.d, x.ref);
      return a <= 365 ? P('pass', `Register last reviewed ${r.value} (${ago(a)}).`) : P('fail', `The register was last reviewed ${r.value} (${ago(a)}); risks must be re-identified at least once a year.`);
    } },
    { key: 'CT-3.5/method', req: 'CT-3.5', label: 'Risk assessment methodology', run(F) {
      return F.get('method').ok ? P('pass', 'A risk assessment methodology is referenced.') : null;
    } },
    { key: 'CT-3.6/register', req: 'CT-3.6', label: 'Priority, treatment, timeline and owner per risk', run(F) {
      const c = F.get('regCols');
      if (!c.missing.length) return P('pass', 'The register records priority, treatment, target date and owner for each risk.');
      const miss = c.missing.map(m => ({ priority: 'priority', treatment: 'treatment', owner: 'owner', timeline: 'target date' }[m]));
      return P('warn', `The register has no ${miss.join(' or ')} column, so treatments can’t be tracked to a deadline.`.replace(' column, so treatments can’t be tracked to a deadline', c.missing.includes('timeline') ? ' column, so treatments can’t be tracked to a deadline' : ' column'),
        c.missing.includes('timeline') ? {
          q: 'The register doesn’t show target dates for its treatments. Are they tracked somewhere else?',
          options: [{ label: 'Yes, in a separate tracker', status: 'pending', note: 'Treatment tracker with target dates to be uploaded.' },
                    { label: 'No target dates yet', status: 'partial', note: `Add a target date and owner to every open treatment (${tierRef('CT-3.6')}).` }] } : null);
    } },
  ]);

  /* --------------------- Cyber Trust evidence types --------------------- */
  // policy register: one document that evidences many Promoter statements
  const POL_STATUS = /\b(approved|in force|published|draft|under review|not applicable|n\/a|retired|superseded)\b/i;
  const POLICIES = [
    { k: 'risk', label: 'Risk assessment methodology', re: /risk (assessment )?methodology|risk assessment (process|procedure)/i },
    { k: 'regs', label: 'Regulatory compliance register', re: /(regulatory|legal) (compliance )?register|compliance register/i },
    { k: 'asset', label: 'Asset management and disposal standard', re: /asset management|disposal standard/i },
    { k: 'data', label: 'Data classification and handling policy', re: /data classification|data handling/i },
    { k: 'backup', label: 'Backup plan', re: /backup (and|&) recovery plan|backup plan|backup standard/i },
    { k: 'config', label: 'Secure configuration standard', re: /secure configuration|hardening standard/i },
    { k: 'logs', label: 'Log management standard', re: /log management|logging standard/i },
    { k: 'patch', label: 'Patch management procedure', re: /patch management/i },
    { k: 'access', label: 'Access control and secure log-on policy', re: /access control|secure log-?on/i },
    { k: 'vendor', label: 'Third-party security requirements', re: /third[- ]party security|vendor security|supplier security/i },
    { k: 'sdlc', label: 'Secure software development standard', re: /secure (software )?development|secure coding standard/i },
    { k: 'byod', label: 'BYOD policy', re: /\bbyod\b|bring your own device/i },
    { k: 'sandbox', label: 'Sandboxing procedure', re: /sandbox|software intake/i },
  ];
  const COMMS = [
    { k: 'news', label: 'Regular staff security updates', re: /(newsletter|monthly (security )?updates?|security bulletin)/i },
    { k: 'stake', label: 'Security communicated to stakeholders', re: /(ceo|management|leadership)\b.*\b(customers?|partners?|stakeholders?)|security page|customer[- ]facing security/i },
    { k: 'champ', label: 'Cybersecurity champions', re: /champions?\b/i },
    { k: 'lawcomm', label: 'Laws communicated to staff', re: /(brief|communicat|train)\w*\b.{0,30}\b(laws?|regulations?|pdpa)\b/i },
    { k: 'compchk', label: 'Compliance checks', re: /compliance (checks?|reviews?|self-?reviews?|monitoring)/i },
    { k: 'regwatch', label: 'Regulatory change monitoring', re: /(regulatory|legal) changes?|changes? (to|in) (laws?|regulations?)|reviewed for (regulatory )?changes/i },
  ];
  function policyRow(doc, re) {
    const row = doc.lines.find(l => re.test(l) && POL_STATUS.test(l) && !/^[A-Z]{2,5}-?\d{1,3}:/.test(l));
    if (!row) return null;
    const s = row.match(POL_STATUS)[1].toLowerCase();
    const status = /draft|under review/.test(s) ? 'draft' : /not applicable|n\/a/.test(s) ? 'na' : /retired|superseded/.test(s) ? 'retired' : 'approved';
    const ds = allDates(row);
    const id = (row.match(/^([A-Z]{2,5}-?\d{1,3})\b/) || [])[1];
    const notes = id ? doc.lines.filter(l => l.startsWith(id + ':')).join(' ') : '';
    const name = (row.split(/\s*\|\s*/).find(c => re.test(c)) || (row.match(re) || [''])[0]).trim();
    return { row, status, d: ds.length ? ds[0] : null, notes, name };
  }
  const polCheck = (req, k, label, need, needMsg, naMsg) => ({ key: req + '/policy', req, label, run(F, x) {
    const p = F.get('pol:' + k);
    if (!p || !p.status) return P('unknown', `The policy register doesn’t list a ${label.toLowerCase()}.`, ask2(`I couldn’t find a ${label.toLowerCase()} in the register. Do you have one?`,
      `${label} to be uploaded.`, `Write and approve a ${label.toLowerCase()}`, req));
    const nm = p.name || label;
    if (p.status === 'draft') return P('warn', `${nm} is still a draft, so it isn’t in force yet.`, {
      q: `${nm} is listed as a draft. Has it been approved since?`,
      options: [{ label: 'Yes, I’ll upload it', status: 'pending', note: 'Approved version to be uploaded.' },
                { label: 'Still in draft', status: 'partial', note: `Approve and roll out the ${label.toLowerCase()} before the assessment (${tierRef(req)}).` }] });
    if (p.status === 'na') return P('warn', naMsg || `The register marks the ${label.toLowerCase()} as not applicable. Record the justification for the assessor.`);
    if (p.status === 'retired') return P('fail', `${nm} is marked as retired or superseded.`);
    if (need && p.notes && !need.test(p.notes)) return P('warn', `${nm} is approved, but its summary doesn’t mention ${needMsg}.`);
    const age = p.d ? ageDays(p.d, x.ref) : null;
    if (age != null && age > 400) return P('warn', `${nm} was last approved ${fmtDate(p.d)} (${ago(age)}), so its yearly review is overdue.`);
    return P('pass', `${nm} approved${p.d ? ' ' + fmtDate(p.d) : ''}${need && p.notes ? `, covering ${needMsg}` : ''}.`);
  } });
  const comCheck = (req, k, label, okMsg) => ({ key: req + '/comms', req, label, run(F) { return F.get('com:' + k).ok ? P('pass', okMsg) : null; } });

  Object.assign(TYPES, {
    policy_register: {
      name: 'Information security policy register', domain: 'PP', tier: 'supporter',   // also evidences CT-5.1 (Supporter)
      signals: [/policy register|policy framework|policies and standards/g, /\bpol-?\d{1,3}\b/g, /\bpolicies\b/g, /\bprocedure\b/g, /\b(draft|in force)\b/g, /next review/g, /champions?|newsletter/g],
      extract(doc) {
        const f = F();
        const rev = gDate(doc, /(register last reviewed|last reviewed|reviewed on)/i);
        f.add('reviewed', 'Register last reviewed', fmtDate(rev && rev.d), rev && rev.snippet, { d: rev && rev.d });
        for (const p of POLICIES) {
          const r = policyRow(doc, p.re);
          const v = !r ? 'Not listed' : r.status === 'approved' ? 'Approved' + (r.d ? ' ' + fmtDate(r.d) : '') : r.status === 'draft' ? 'Draft (not approved)' : r.status === 'na' ? 'Not applicable' : 'Retired';
          f.add('pol:' + p.k, p.label, v, r ? trimSnip(r.row) : null, r ? { status: r.status, d: r.d, notes: r.notes, name: r.name } : { status: null });
        }
        for (const c of COMMS) { const l = line(doc, c.re); f.add('com:' + c.k, c.label, l ? 'Yes' : 'Not found', l, { ok: !!l }); }
        const laws = [...new Set((doc.text.match(/\b(PDPA|Personal Data Protection Act|Cybersecurity Act(?: 2018)?|Telecommunications Act|Computer Misuse Act)\b/g) || []))];
        f.add('laws', 'Laws and regulations listed', laws.join(', ') || 'Not found', line(doc, /(pdpa|cybersecurity act|telecommunications act|computer misuse act)/i), { list: laws });
        return f.list;
      },
      checks: [
        { key: 'CT-5.1/laws', req: 'CT-5.1', label: 'Applicable laws and regulations identified', run(F) {
          const r = F.get('pol:regs'), l = F.get('laws');
          if (r.status && r.status !== 'retired' && l.list.length) return P('pass', `A regulatory register identifies the applicable laws (${l.list.join(', ')}).`);
          if (l.list.length) return P('pass', `Applicable laws are identified (${l.list.join(', ')}).`);
          return null;
        } },
        { key: 'CT-5.2/compliance', req: 'CT-5.2', label: 'Compliance with those laws checked', run(F) {
          return F.get('com:compchk').ok ? P('pass', 'Compliance with the regulatory register is checked periodically.') : null;
        } },
        comCheck('CT-5.3', 'lawcomm', 'Laws communicated to employees', 'Employees are briefed on the cybersecurity laws and regulations that apply to them.'),
        { key: 'CT-5.4/changes', req: 'CT-5.4', label: 'Regulatory changes tracked', run(F) {
          return F.get('com:regwatch').ok ? P('pass', 'The regulatory register is reviewed for changes in laws and regulations.') : null;
        } },
        polCheck('CT-3.5', 'risk', 'Risk assessment methodology', /(depend|control|criteria|scale)/i, 'rating criteria, dependencies and existing controls'),
        comCheck('CT-7.5', 'champ', 'Cybersecurity champion appointed', 'Cybersecurity champions are appointed to promote awareness.'),
        polCheck('CT-8.3', 'asset', 'Asset management and disposal standard', /dispos/i, 'secure disposal'),
        polCheck('CT-8.4', 'asset', 'Asset management and disposal standard', /classif|criticality/i, 'classifying assets by criticality'),
        polCheck('CT-8.5', 'asset', 'Asset management and disposal standard', /owner|responsib/i, 'asset owner responsibilities'),
        polCheck('CT-9.5', 'data', 'Data classification and handling policy', /classif|levels?/i, 'classification levels with handling rules'),
        polCheck('CT-9.7', 'data', 'Data classification and handling policy', /dispos|lifecycle|retention/i, 'the data lifecycle through to disposal'),
        polCheck('CT-10.4', 'backup', 'Backup plan', /(types?|frequen|retention|storage)/i, 'backup types, frequency and storage'),
        polCheck('CT-11.3', 'byod', 'BYOD policy', /(segregat|separat|work profile|container)/i, 'separating work and personal data',
          'The register says BYOD isn’t permitted, but your profile has BYOD in scope. Update the policy or the profile.'),
        polCheck('CT-12.4', 'config', 'Secure configuration standard', /(server|network)/i, 'servers and network devices'),
        polCheck('CT-12.5', 'logs', 'Log management standard', /(retention|storage|siem)/i, 'log retention and protected storage'),
        polCheck('CT-12.6', 'patch', 'Patch management procedure', /(test|pilot)/i, 'testing updates before deployment'),
        polCheck('CT-13.6', 'sandbox', 'Sandboxing procedure', /(isolat|sandbox|test)/i, 'testing unknown code in isolation'),
        polCheck('CT-14.3', 'sdlc', 'Secure software development standard', /(coding|api|open[- ]source)/i, 'secure coding, API keys and open-source review'),
        polCheck('CT-15.5', 'access', 'Access control policy', /least privilege[\s\S]*segregation|segregation[\s\S]*least privilege/i, 'least privilege and segregation of duties'),
        polCheck('CT-15.6', 'access', 'Secure log-on policy', /(privileged|mfa|log-?on)/i, 'privileged and sensitive access'),
        polCheck('CT-17.3', 'vendor', 'Third-party security requirements', /(service level|\bsla\b|contract)/i, 'security commitments in vendor contracts'),
        comCheck('CT-1.3', 'stake', 'Importance of security communicated to stakeholders', 'Management communicates the importance of cybersecurity to staff, customers and partners.'),
        comCheck('CT-2.3', 'news', 'Employees regularly updated on security', 'Employees get regular updates on security processes, best practices and standards.'),
      ],
    },

    network_review: {
      name: 'Network security review', domain: 'NW', tier: 'practitioner',
      signals: [/network security|network review|network architecture/g, /\bvlan|segment/g, /802\.1x|allow-?list|network access control/g, /stateful|packet[- ]filter|next-generation|ngfw/g, /\bwps\b|wpa[23]|ssid/g, /rule base|rule review|obsolete/g],
      extract(doc) {
        const f = F();
        const rev = gDate(doc, /(review date|reviewed on|last reviewed|date of review)/i);
        f.add('reviewed', 'Network review date', fmtDate(rev && rev.d), rev && rev.snippet, { d: rev && rev.d });
        const nac = line(doc, /(802\.1x|allow-?list|whitelist|network access control|\bnac\b|mac filtering)/i);
        f.add('nac', 'Network access control', nac ? 'Enforced' : 'Not found', nac, { ok: !!nac });
        const fw = line(doc, /(stateful|next-generation|ngfw)/i), pf = line(doc, /packet[- ]filter/i);
        f.add('fw', 'Firewall type', fw ? 'Stateful / next-generation' : pf ? 'Packet filtering' : 'Not found', fw || pf, { stateful: !!fw, packet: !!pf && !fw });
        const obs = line(doc, /(obsolete|unused rules|rules removed|disabled on all)/i);
        f.add('cleanup', 'Obsolete rules / protocols removed', obs ? 'Yes' : 'Not found', obs, { ok: !!obs });
        const wifi = line(doc, /\bwpa[23]/i);
        f.add('wifi', 'Wi-Fi security', wifi ? (wifi.match(/wpa[23](-enterprise|-personal|-psk)?/i) || ['WPA'])[0] : 'Not found', wifi, { ok: !!wifi });
        const wpsLine = doc.lines.find(l => /\bwps\b|wi-?fi protected setup/i.test(l));
        const on = wpsLine ? wpsLine.split(/[;·]/).find(p => /\b(enabled|on|active)\b/i.test(p) && !/\b(disabled|off)\b/i.test(p)) : null;
        f.add('wps', 'WPS (Wi-Fi Protected Setup)', wpsLine ? (on ? 'Still enabled on some devices' : 'Disabled') : 'Not found', wpsLine ? trimSnip(wpsLine) : null,
          { found: !!wpsLine, on: !!on, where: on ? on.replace(/^.*?\b(enabled|on|active)\b\s*(on\s+)?/i, '').replace(/[.\s]+$/, '') : '' });
        const segs = doc.lines.filter(l => /^vlan\s*\d+/i.test(l) || /^(zone|segment)\s*[:\d]/i.test(l));
        const iso = doc.lines.find(l => /(no internet|no direct internet|not internet[- ]facing|isolated from the internet)/i.test(l) && /(server|business-critical|critical data|erp|crm|database)/i.test(l));
        f.add('seg', 'Network segments', segs.length ? String(segs.length) : 'Not found', segs[0] ? trimSnip(segs[0]) : null, { n: segs.length });
        f.add('iso', 'Critical-data zone has no internet access', iso ? 'Yes' : 'Not found', iso ? trimSnip(iso) : null, { ok: !!iso });
        return f.list;
      },
      checks: [
        { key: 'CT-20.2/nac', req: 'CT-20.2', label: 'Network access control enforced', run(F) {
          return F.get('nac').ok ? P('pass', 'Unknown devices are kept off the network (port authentication or allow-listing).')
            : P('unknown', 'The review doesn’t mention network access control.', ask2('Do you use 802.1X, MAC allow-lists or similar to keep unknown devices off the network?',
              'Network access control configuration to be uploaded.', 'Turn on 802.1X or allow-listing on wired ports and Wi-Fi', 'CT-20.2'));
        } },
        { key: 'CT-20.3/stateful', req: 'CT-20.3', label: 'Stateful firewall at the perimeter', run(F) {
          const w = F.get('fw');
          if (w.stateful) return P('pass', 'The perimeter firewall does stateful inspection.');
          if (w.packet) return P('fail', 'The perimeter relies on packet filtering only; the standard asks for a stateful firewall.');
          return P('unknown', 'The review doesn’t state the firewall type.');
        } },
        { key: 'CT-20.4/review', req: 'CT-20.4', label: 'Network reviewed in the last 12 months', run(F, x) {
          const r = F.get('reviewed');
          if (!r.d) return P('unknown', 'No review date found.');
          const a = ageDays(r.d, x.ref);
          if (a > 365) return P('fail', `The last network review was ${r.value} (${ago(a)}); it’s needed at least once a year.`);
          return P('pass', `Network architecture and rules reviewed ${r.value} (${ago(a)})${F.get('cleanup').ok ? ', with obsolete rules and protocols removed' : ''}.`);
        } },
        { key: 'CT-20.5/wifi', req: 'CT-20.5', label: 'Secure Wi-Fi, WPS disabled', run(F) {
          const w = F.get('wifi'), s = F.get('wps');
          if (s.on) return P('fail', `WPS is still enabled on ${s.where || 'some devices'}. The standard requires it to be disabled everywhere.`, {
            q: `WPS is still on for ${s.where || 'some devices'}. What’s the plan?`,
            options: [{ label: 'Disabled since the review', status: 'pending', note: 'Updated router configuration showing WPS disabled to be uploaded.' },
                      { label: 'Fix not done yet', status: 'gap', note: `Disable WPS on the remaining routers before the assessment (${tierRef('CT-20.5')}).` }] });
          if (!w.ok) return P('unknown', 'Wi-Fi authentication and encryption aren’t described.');
          if (!s.found) return P('warn', `Wi-Fi uses ${w.value}, but the review doesn’t say whether WPS is disabled.`);
          return P('pass', `Wi-Fi uses ${w.value} and WPS is disabled.`);
        } },
        { key: 'CT-20.6/seg', req: 'CT-20.6', label: 'Critical data isolated from the internet', run(F) {
          const s = F.get('seg'), i = F.get('iso');
          if (s.n && i.ok) return P('pass', `The network has ${s.n} segments, and the zone holding business-critical data has no internet access.`);
          if (s.n) return P('warn', `The network is segmented (${s.n} segments), but it isn’t clear that the critical-data zone has no internet access.`);
          return P('unknown', 'No network segmentation is described.');
        } },
      ],
    },

    bcdr_plan: {
      name: 'Business continuity / DR plan', domain: 'BC', tier: 'practitioner',
      signals: [/business continuity|continuity plan/g, /disaster recovery|\bdr\b/g, /\brto\b|recovery time objective/g, /\brpo\b|recovery point objective/g, /business impact|\bbia\b/g, /failover|redundan|high availability/g],
      extract(doc) {
        const f = F();
        const rev = gDate(doc, /(last reviewed|reviewed on|review date)/i);
        f.add('reviewed', 'Plan last reviewed', fmtDate(rev && rev.d), rev && rev.snippet, { d: rev && rev.d });
        const biaL = line(doc, /business impact analysis|\bbia\b/i), bia = gDate(doc, /business impact analysis|\bbia\b/i);
        f.add('bia', 'Business impact analysis', bia ? fmtDate(bia.d) : biaL ? 'Referenced' : 'Not found', bia ? bia.snippet : biaL, { ok: !!biaL, d: bia && bia.d });
        // BIA rows: a system plus a recovery target such as "4 hours"
        const rows = doc.lines.filter(l => /\|/.test(l) && /\b\d+\s*(hours?|hrs?|minutes?|mins?|days?)\b/i.test(l) && !/(test|exercise)/i.test(l));
        const noRed = rows.filter(l => /\b(none|no redundancy|single server|single point|not redundant)\b/i.test(l));
        const name = l => l.split(/\s*\|\s*/)[0].replace(/\(.*?\)/g, '').trim();
        f.add('targets', 'Critical systems with RTO / RPO', rows.length ? String(rows.length) : 'Not found', rows[0] ? trimSnip(rows[0]) : null,
          { n: rows.length, rto: /\brto\b|recovery time/i.test(doc.text), rpo: /\brpo\b|recovery point/i.test(doc.text) });
        f.add('nored', 'Critical systems without redundancy', noRed.length ? noRed.map(name).join(', ') : 'None', noRed[0] ? trimSnip(noRed[0]) : null, { n: noRed.length });
        const test = gDate(doc, /(failover test|dr test|dr exercise|disaster recovery test|recovery test)/i);
        f.add('test', 'Last failover / DR test', fmtDate(test && test.d), test && test.snippet, { d: test && test.d });
        const proc = line(doc, /(redundancy procedure|failover procedure|tested (quarterly|monthly|annually|every))/i);
        f.add('proc', 'Redundancy process', proc ? 'Defined' : 'Not found', proc, { ok: !!proc });
        return f.list;
      },
      checks: [
        { key: 'CT-22.2/redundancy', req: 'CT-22.2', label: 'Redundancy for critical assets', run(F) {
          const t = F.get('targets'), n = F.get('nored');
          if (!t.n) return P('unknown', 'No list of critical systems was found.');
          if (!n.n) return P('pass', `All ${t.n} critical systems have a redundancy arrangement.`);
          const one = n.n === 1;
          return P('warn', `${n.n} of ${t.n} critical systems ${one ? 'has' : 'have'} no redundancy: ${n.value}.`, {
            q: `${n.value} ${one ? 'is' : 'are'} critical but ${one ? 'has' : 'have'} no redundancy. How is that handled?`,
            options: [{ label: 'Risk accepted by management', status: 'review', note: `No redundancy for ${n.value}: show the signed risk acceptance and how the restore time compares with the RTO.` },
                      { label: 'Redundancy is planned', status: 'partial', note: `Add redundancy for ${n.value} (${tierRef('CT-22.2')}).` }] });
        } },
        { key: 'CT-22.3/bia', req: 'CT-22.3', label: 'BIA with RTOs and RPOs', run(F) {
          const b = F.get('bia'), t = F.get('targets');
          if (b.ok && t.rto && t.rpo && t.n) return P('pass', `The business impact analysis${b.d ? ' (' + b.value + ')' : ''} sets an RTO and RPO for ${t.n} critical systems.`);
          if (b.ok) return P('warn', 'A business impact analysis is referenced, but RTOs and RPOs aren’t both defined.');
          return P('unknown', 'No business impact analysis found.');
        } },
        { key: 'CT-22.4/process', req: 'CT-22.4', label: 'Redundancy maintained and tested', run(F, x) {
          const p = F.get('proc'), t = F.get('test');
          const a = t.d ? ageDays(t.d, x.ref) : null;
          if (p.ok && a != null && a <= 365) return P('pass', `Redundancy is maintained under a defined process; last DR test ${t.value} (${ago(a)}).`);
          if (p.ok) return P('warn', `A redundancy process is defined, but ${a == null ? 'no test is recorded' : 'the last test was ' + t.value + ' (' + ago(a) + ')'}.`);
          return P('unknown', 'No redundancy or failover process is described.');
        } },
      ],
    },

    physical_console: {
      name: 'Physical security overview', domain: 'PH', tier: 'practitioner',
      signals: [/physical/g, /cctv|camera/g, /visitor/g, /perimeter|turnstile|fence|security guard/g, /sensors?\b|alarms?\b|smoke detect|water[- ]leak/g, /cable lock|locked rack|racks? locked/g, /courier|physical media|backup tapes?/g],
      extract(doc) {
        const f = F();
        const dt = gDate(doc, /(as of|as at|report date|generated)/i);
        f.add('date', 'Report date', fmtDate(dt && dt.d), dt && dt.snippet, { d: dt && dt.d });
        const risk = line(doc, /(physical|environmental) risks?/i), det = line(doc, /(sensor|alarm|smoke|water[- ]leak|detector)/i);
        f.add('risk', 'Physical risks identified', risk ? 'Yes' : 'Not found', risk, { ok: !!risk });
        f.add('detect', 'Detective measures', det ? 'Sensors / alarms' : 'Not found', det, { ok: !!det });
        const lock = line(doc, /(cable locks?|locked racks?|racks? locked|tamper)/i);
        f.add('locks', 'Equipment locks', lock ? 'In place' : 'Not found', lock, { ok: !!lock });
        const per = line(doc, /(perimeter|turnstile|fence|security guard|shutter)/i);
        f.add('perimeter', 'Perimeter controls', per ? 'In place' : 'Not found', per, { ok: !!per });
        const vis = line(doc, /visitor/i);
        const visOk = !!vis && /(register|approv|sign[- ]?in|host|id check)/i.test(vis);
        f.add('visitors', 'Visitor management', vis ? (visOk ? 'Registered and approved' : 'Mentioned') : 'Not found', vis, { ok: visOk, found: !!vis });
        const cctv = doc.lines.filter(l => /cctv|camera/i.test(l));
        const gap = cctv.find(l => /(business hours|office hours|opening hours|not 24|daytime only)/i.test(l));
        const all = !gap && cctv.some(l => /24\s*\/\s*7|24x7|24 hours|round the clock/i.test(l));
        f.add('cctv', 'CCTV monitoring', cctv.length ? (gap ? 'Not 24/7 at every site' : all ? '24/7' : 'In place') : 'Not found', gap || cctv[0] || null, { found: cctv.length > 0, all, gap: gap ? trimSnip(gap) : null });
        const media = line(doc, /(media|tapes?|removable drives?|courier)/i);
        f.add('media', 'Physical media handling', media ? 'Defined' : 'Not found', media, { ok: !!media && /(locked|courier|sign-?out|encrypt)/i.test(media), found: !!media });
        return f.list;
      },
      checks: [
        { key: 'CT-19.2/detect', req: 'CT-19.2', label: 'Physical risks identified, with alerts', run(F) {
          const r = F.get('risk'), d = F.get('detect');
          if (r.ok && d.ok) return P('pass', 'Physical and environmental risks are identified, and sensors and alarms alert staff.');
          if (d.ok) return P('warn', 'Sensors and alarms are in place, but no list of physical risks is shown.');
          return P('unknown', 'No detective physical controls are shown.');
        } },
        { key: 'CT-19.3/locks', req: 'CT-19.3', label: 'Equipment protected from theft and tampering', run(F) {
          return F.get('locks').ok ? P('pass', 'Equipment is secured with locks (cable locks, locked racks).') : P('unknown', 'No equipment locks or tamper protection are shown.');
        } },
        { key: 'CT-19.4/perimeter', req: 'CT-19.4', label: 'Perimeter security', run(F) {
          return F.get('perimeter').ok ? P('pass', 'Perimeter controls are in place.') : P('unknown', 'No perimeter controls are shown.');
        } },
        { key: 'CT-19.5/visitors', req: 'CT-19.5', label: 'Visitors registered and authorised', run(F) {
          const v = F.get('visitors');
          if (v.ok) return P('pass', 'Visitors are registered and approved before entry.');
          return v.found ? P('warn', 'Visitors are mentioned, but registration and approval aren’t shown.') : P('unknown', 'No visitor management is shown.');
        } },
        { key: 'CT-19.6/cctv', req: 'CT-19.6', label: 'Premises monitored 24/7', run(F) {
          const c = F.get('cctv');
          if (c.gap) return P('warn', `Not every site is monitored around the clock: “${c.gap}”.`, {
            q: 'CCTV at some sites only covers business hours. Is there other after-hours monitoring there, such as a monitored alarm?',
            options: [{ label: 'Yes, a monitored alarm', status: 'review', note: 'After hours, those sites rely on a monitored alarm instead of CCTV. Upload the monitoring contract for the assessor.' },
                      { label: 'No after-hours monitoring', status: 'gap', note: `Extend CCTV recording or alarm monitoring to 24/7 at every site (${tierRef('CT-19.6')}).` }] });
          if (c.all) return P('pass', 'Premises are monitored 24/7.');
          return c.found ? P('warn', 'CCTV is in place, but 24/7 monitoring isn’t shown.') : P('unknown', 'No CCTV or monitoring information is shown.');
        } },
        { key: 'CT-19.7/media', req: 'CT-19.7', label: 'Physical media stored and moved securely', run(F) {
          const m = F.get('media');
          if (m.ok) return P('pass', 'Physical media is stored and transported under control (locked containers, courier, sign-out).');
          return m.found ? P('warn', 'Physical media is mentioned, but secure storage and transport aren’t shown.') : P('unknown', 'No physical media handling is shown.');
        } },
      ],
    },

    va_report: {
      name: 'Vulnerability assessment report', domain: 'VA', tier: 'promoter',
      signals: [/vulnerabilit/g, /\bscan/g, /\bcve-\d{4}/g, /cvss/g, /non-intrusive|authenticated scan|credentialed/g, /remediat/g],
      extract(doc) {
        const f = F();
        const dt = gDate(doc, /(scan window|scan date|scanned on|scan period|assessment date)/i) || gDate(doc, /(report date|generated)/i);
        f.add('date', 'Scan date', fmtDate(dt && dt.d), dt && dt.snippet, { d: dt && dt.d });
        const plan = line(doc, /(vulnerability assessment plan|va plan|scanning plan)/i);
        const full = !!plan && /approved/i.test(plan) && /(objective|scope)/i.test(plan);
        f.add('plan', 'Vulnerability assessment plan', plan ? (full ? 'Approved, with objectives and scope' : 'Referenced') : 'Not found', plan, { ok: !!plan, full });
        const meth = line(doc, /(non-intrusive|no exploitation|authenticated|credentialed)/i);
        const nonint = !!meth && /non-intrusive|no exploitation/i.test(meth);
        f.add('method', 'Scan method', meth ? (nonint ? 'Non-intrusive' : 'Authenticated') : 'Not found', meth, { ok: nonint });
        const sum = line(doc, /(findings summary|findings by severity|severity summary)/i) || '';
        const cnt = k => { const m = sum.match(new RegExp(k + '\\D{0,4}(\\d+)', 'i')); return m ? num(m[1]) : null; };
        const sv = { critical: cnt('critical'), high: cnt('high'), medium: cnt('medium'), low: cnt('low') };
        f.add('findings', 'Findings by severity', sum ? ['critical', 'high', 'medium', 'low'].map(k => `${sv[k] == null ? '?' : sv[k]} ${k}`).join(' · ') : 'Not found', sum || null, sv);
        const freq = line(doc, /\b(quarterly|monthly|annually|yearly|every \d+ months)\b/i);
        f.add('freq', 'Scan frequency', freq ? (freq.match(/\b(quarterly|monthly|annually|yearly|every \d+ months)\b/i) || [''])[0] : 'Not found', freq, { ok: !!freq });
        return f.list;
      },
      checks: [
        { key: 'CT-18.3/plan', req: 'CT-18.3', label: 'Vulnerability assessment plan', run(F) {
          const p = F.get('plan');
          if (p.full) return P('pass', 'An approved vulnerability assessment plan sets the objectives and scope.');
          if (p.ok) return P('warn', 'A VA plan is referenced, but its approval, objectives or scope aren’t shown.');
          return P('unknown', 'No vulnerability assessment plan is referenced.', ask2('Do you have a written vulnerability assessment plan (objectives, scope, frequency)?',
            'VA plan to be uploaded.', 'Write and approve a vulnerability assessment plan', 'CT-18.3'));
        } },
        { key: 'CT-18.4/scan', req: 'CT-18.4', label: 'Non-intrusive scan in the last 12 months', run(F, x) {
          const d = F.get('date'), m = F.get('method'), fd = F.get('findings');
          if (!d.d) return P('unknown', 'No scan date found.');
          const a = ageDays(d.d, x.ref);
          if (a > 365) return P('fail', `The last scan was ${d.value} (${ago(a)}); scans are needed at least once a year.`);
          const sev = fd && fd.critical != null ? ` Findings: ${fd.value}.` : '';
          return P(m.ok ? 'pass' : 'warn', `Scanned ${d.value} (${ago(a)})${m.ok ? ' with non-intrusive scans' : ', but the scans aren’t described as non-intrusive'}.${sev}`);
        } },
      ],
    },
  });

  /* ----------------------------- classify ---------------------------- */
  function classify(text) {
    const lc = text.toLowerCase();
    const scores = {};
    for (const [id, t] of Object.entries(TYPES)) {
      let s = 0;
      for (const re of t.signals) { const m = lc.match(re); if (m) s += Math.min(m.length, 6) + 2; }
      scores[id] = s;
    }
    const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
    const [best, bs] = ranked[0];
    const second = ranked[1][1];
    if (bs < 8) return { typeId: null, conf: 0, scores };
    const conf = Math.min(98, Math.round(55 + 45 * ((bs - second) / bs) + Math.min(bs, 30) / 3));
    return { typeId: best, conf, scores };
  }

  function evaluate(typeId, text, ctx) {
    const t = TYPES[typeId];
    const doc = makeDoc(text);
    const fields = t.extract(doc);
    const Fx = { get: k => fields.find(f => f.k === k) };
    const checks = [];
    for (const c of t.checks) {
      const req = KB.requirements.find(r => r.id === c.req);
      if (req && !KB.applies(req, ctx.profile)) continue; // not applicable to this scope / certification target
      let res;
      try { res = c.run(Fx, ctx); } catch (e) { res = P('unknown', 'Could not evaluate: ' + e.message); }
      if (!res) continue;   // supporting evidence only: nothing to report when the document is silent
      checks.push(Object.assign({ key: c.key, req: c.req, label: c.label }, res));
    }
    // strip non-serialisable props
    return { fields: fields.map(f => JSON.parse(JSON.stringify(f, (k, v) => (v instanceof Date ? v.toISOString() : v)))), checks };
  }

  // generic keyword verification for requirements without a dedicated document type
  function keywordCheck(req, text) {
    const lc = text.toLowerCase();
    const hits = (req.kw || []).filter(k => lc.includes(k));
    if (!hits.length) return null;
    return { key: req.id + '/kw', req: req.id, label: 'Relevant content found', r: 'unknown',
      msg: `Mentions ${hits.map(h => '“' + h + '”').join(', ')}. This document type can’t be verified automatically, so it’s flagged for assessor review.` };
  }

  /* --------------------------- cross-checks -------------------------- */
  function fieldOf(docs, typeId, k) {
    const d = [...docs].reverse().find(x => x.typeId === typeId);
    if (!d) return undefined;
    return d.fields.find(f => f.k === k) || null;
  }
  function crossChecks(docs, ctx) {
    const out = [];
    const inv = fieldOf(docs, 'asset_register', 'endpoints');
    const av = fieldOf(docs, 'av_console', 'coverage');
    if (inv && av) {
      const unprotected = inv.n - av.a;
      if (unprotected > 0) out.push({ id: 'inv-av', title: 'Asset register vs anti-malware console', r: 'warn', req: 'AV-1', supersede: 'AV-1/coverage', key: 'AV-1/coverage', label: 'Anti-malware on all endpoints',
        msg: `The asset register lists ${inv.n} endpoints but only ${av.a} report anti-malware protection. ${unprotected} endpoint${unprotected > 1 ? 's are' : ' is'} unaccounted for.`,
        follow: { q: `Cross-checking documents: your register has ${inv.n} endpoints but the console protects ${av.a}. Are the ${unprotected} missing devices still in use?`,
          options: [{ label: 'Retired, register not updated', status: 'partial', note: `Reconcile the asset register: ${unprotected} retired devices still listed.` },
                    { label: 'In use without protection', status: 'gap', note: `${unprotected} in-use endpoints lack anti-malware. Onboard them.` },
                    { label: 'Protected by another product', status: 'review', note: 'Upload evidence from the other anti-malware product.' }] } });
      else out.push({ id: 'inv-av', title: 'Asset register vs anti-malware console', r: 'pass', msg: `All ${inv.n} endpoints in the register report anti-malware protection.` });
    }
    const patch = fieldOf(docs, 'config_report', 'devices');
    if (inv && patch) {
      out.push(patch.n >= inv.n
        ? { id: 'inv-patch', title: 'Asset register vs patch report', r: 'pass', msg: `Patch report covers ${patch.n} devices, matching the ${inv.n} endpoints in the register.` }
        : { id: 'inv-patch', title: 'Asset register vs patch report', r: 'warn', msg: `Patch report covers ${patch.n} devices but the register lists ${inv.n}. ${inv.n - patch.n} endpoints have no patch status.` });
    }
    const eos = fieldOf(docs, 'asset_register', 'eos');
    const acc = fieldOf(docs, 'risk_register', 'eos');
    if (eos && eos.n > 0 && acc !== undefined) {
      if (acc && acc.ok) out.push({ id: 'eos-risk', title: 'EOS assets vs risk register', r: 'pass', req: 'AM-4', supersede: 'AM-4/eos', key: 'AM-4/eos', label: 'No unmanaged end-of-support assets',
        msg: `The ${eos.n} end-of-support asset${eos.n > 1 ? 's' : ''} in the register ${eos.n > 1 ? 'are' : 'is'} covered by risk acceptance ${acc.id || ''} ${acc.approver ? 'approved by ' + (acc.approver.length <= 3 ? acc.approver.toUpperCase() : acc.approver) : ''}, as allowed by A.2.4(g).`.replace(/\s+/g, ' ') });
      else out.push({ id: 'eos-risk', title: 'EOS assets vs risk register', r: 'fail', req: 'RM-3', supersede: 'RM-3/eos', key: 'RM-3/eos', label: 'EOS risk accepted by senior management',
        msg: `The asset register has ${eos.n} end-of-support asset${eos.n > 1 ? 's' : ''}, but the risk register has no acceptance for ${eos.n > 1 ? 'them' : 'it'}.` });
    }
    const trn = fieldOf(docs, 'training_report', 'ratio');
    const idn = fieldOf(docs, 'identity_console', 'total');
    if (trn && idn && trn.b && idn.value) {
      out.push({ id: 'trn-id', title: 'Training population vs user accounts', r: 'info', msg: `Training covers ${trn.b} employees; the directory has ${idn.value} accounts in total (including admin, service and third-party accounts).` });
    }
    return out;
  }

  /* ------------------------------ pipeline --------------------------- */
  async function analyse(file, opts) {
    const o = opts || {};
    const stage = o.onStage || (() => {});
    const ctx = o.ctx;
    const kind = kindOf(file);
    const rec = { id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: file.name, size: file.size, kind, source: o.source || 'upload', at: Date.now() };
    stage('read', 1, `${kind === 'pdf' ? 'PDF document' : kind === 'image' ? 'Image / screenshot' : kind === 'text' ? 'Text file' : 'Unknown file type'} · ${(file.size / 1024).toFixed(0)} KB`);
    if (kind === 'unknown') throw new Error('Unsupported file type. Upload a PDF, PNG/JPG screenshot or a text/CSV export.');

    stage('extract', 0, kind === 'image' ? 'Loading OCR engine…' : 'Reading text layer…');
    let ex;
    try {
      if (kind === 'pdf') ex = await pdfExtract(await file.arrayBuffer(), (p, m) => stage('extract', p, m));
      else if (kind === 'image') { ex = await ocrExtract(file, (p, m) => stage('extract', p, m)); ex.thumb = await imageThumb(file); }
      else ex = { text: await file.text(), method: 'plain text' };
    } catch (e) {
      if (o.fallbackText) ex = { text: o.fallbackText, method: 'cached extraction (offline)', thumb: o.fallbackThumb || null };
      else throw new Error('Text extraction failed: ' + e.message + '. Check your internet connection (the PDF/OCR libraries load from a CDN).');
    }
    if ((!ex.text || ex.text.trim().length < 40) && o.fallbackText) ex = Object.assign(ex, { text: o.fallbackText, method: ex.method + ' + cached text' });
    rec.text = ex.text; rec.method = ex.method; rec.pages = ex.pages; rec.thumb = ex.thumb || null; rec.ocrConf = ex.confidence;
    const words = (ex.text.match(/\S+/g) || []).length;
    stage('extract', 1, `${words} words extracted via ${ex.method}${ex.confidence ? ` (OCR confidence ${ex.confidence}%)` : ''}`);
    if (words < 5) throw new Error('No readable text found. If this is a scanned document, try a clearer image.');

    stage('classify', 0, 'Matching against known evidence types…');
    const cls = classify(ex.text);
    rec.typeId = o.forceType || cls.typeId; rec.conf = o.forceType ? 100 : cls.conf; rec.scores = cls.scores;
    stage('classify', 1, rec.typeId ? `${TYPES[rec.typeId].name} (${rec.conf}% confidence)` : 'Unrecognised document type');

    stage('fields', 0, 'Extracting fields…');
    if (rec.typeId) {
      const ev = evaluate(rec.typeId, ex.text, ctx);
      rec.fields = ev.fields; rec.checks = ev.checks;
    } else { rec.fields = []; rec.checks = []; }
    // keyword fallback for requirements with no automated document type
    if (o.forReq) {
      const req = KB.requirements.find(r => r.id === o.forReq);
      if (req && !rec.checks.some(c => c.req === req.id)) { const k = keywordCheck(req, ex.text); if (k) rec.checks.push(k); }
    }
    stage('fields', 1, `${rec.fields.filter(f => f.value && f.value !== '—' && f.value !== 'Not found').length} fields extracted`);
    stage('evaluate', 1, `${rec.checks.length} checks evaluated across ${new Set(rec.checks.map(c => c.req)).size} requirements`);
    return rec;
  }

  function reEvaluate(rec, ctx) {
    if (!rec.typeId || !TYPES[rec.typeId]) return rec;
    const ev = evaluate(rec.typeId, rec.text, ctx);
    // keep keyword matches recorded for a requirement the document type doesn't cover
    const kw = (rec.checks || []).filter(c => /\/kw$/.test(c.key) && !ev.checks.some(x => x.req === c.req));
    rec.fields = ev.fields; rec.checks = ev.checks.concat(kw);
    return rec;
  }

  return { analyse, reEvaluate, classify, crossChecks, TYPES, fmtDate, parseDate, kindOf, loadScript, LIBS };
})();
