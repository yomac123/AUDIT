/* =====================================================================
   Feature 1: AI-guided assessment
   A conversational engine that scopes the organisation, walks through
   every applicable requirement, requests evidence, verifies uploads with
   the evidence engine and asks follow-up questions about gaps.
   ===================================================================== */
window.Views = window.Views || {};
Views.assistant = (function () {
  const { icon, esc, md } = UI;
  const CANCEL = { cancelled: true };
  const byId = Store.reqById;
  const Conv = { log: [], chips: null, pending: null, gen: 0, ctx: { type: 'intro' }, running: false, typing: false, fast: false, cursor: null, progress: null, announced: [], done: false };
  const saved = Store.state.chat;
  if (saved && Array.isArray(saved.log)) { Conv.log = saved.log; Conv.cursor = saved.cursor || null; Conv.announced = saved.announced || []; Conv.done = !!saved.done; }

  let root = null;
  const $ = s => root && root.querySelector(s);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const samples = () => window.SAMPLES || [];
  // domains of the selected certification target, in walkthrough order (Conv.cursor.d indexes this list)
  const doms = () => Store.activeDomains();
  const trust = () => Store.isTrust();
  // how binding a requirement is under the selected target, as a sentence
  function levelText(req) {
    const T = Store.target();
    if (req.tier) return `This is a **Cyber Trust ${KB.TIER_NAME[req.tier]} preparedness statement**, so for ${T.tier} it must be answered “Yes”${T.rank >= 2 ? ' (or justified as not applicable)' : ''}. A gap blocks certification.`;
    if (req.level === 'shall') return 'This is a **mandatory requirement** (“shall”), so an open gap blocks certification.';
    if (Store.mandatory(req)) return `This is a Cyber Essentials **recommendation**, but Cyber Trust ${T.tier} requires all of them (statement B.x.2), so it **blocks certification** here.`;
    return 'This is a **recommendation** (“should”). It won’t block certification, but assessors may record it as an observation.';
  }
  const mandWord = req => Store.mandatory(req) ? 'mandatory' : 'a recommendation';

  /* ---------------------------- conversation core ---------------------------- */
  function persist() { Store.saveChat({ log: Conv.log.slice(-250), cursor: Conv.cursor, announced: Conv.announced, done: Conv.done }); }
  function push(m) { m.t = Date.now(); Conv.log.push(m); persist(); if (root) appendMsg(m); }
  async function say(text, extra) {
    const g = Conv.gen;
    if (!Conv.fast) {
      Conv.typing = true; renderTyping();
      await sleep(Math.min(300 + text.length * 4, 1100));
      Conv.typing = false; renderTyping();
    }
    if (g !== Conv.gen) throw CANCEL;
    push(Object.assign({ who: 'ai', type: 'text', text }, extra || {}));
  }
  const card = (type, data) => push(Object.assign({ who: 'ai', type }, data));
  const userSay = text => push({ who: 'user', type: 'text', text });

  function ask(opts) {
    const g = Conv.gen;
    return new Promise((resolve, reject) => {
      Conv.chips = Object.assign({ options: [] }, opts);
      Conv.pending = { gen: g, reject, resolve: v => { Conv.pending = null; Conv.chips = null; renderChips(); resolve(v); } };
      renderChips();
    });
  }
  function setCtx(c) { Conv.ctx = c; renderCtx(); renderNav(); }

  const YES = { id: 'yes', label: 'Yes', icon: 'check' };
  const PARTIAL = { id: 'partial', label: 'Partially' };
  const NO = { id: 'no', label: 'No' };
  const UNSURE = { id: 'unsure', label: 'Not sure, explain', icon: 'help' };
  const SKIP = { id: 'skip', label: 'Skip for now' };
  const NA = { id: 'na', label: 'Not applicable to us', icon: 'minus' };

  function intentOf(text) {
    const t = text.toLowerCase().trim();
    // "no idea" / "don't know" are uncertainty, not a "no": test them first
    if (/^(i\s+)?(no idea|don'?t know|do not know|not sure|unsure|idk)\b/.test(t)) return 'unsure';
    if (/^(y|ya|yes|yep|yeah|yup|sure|ok(ay)?|correct|right|we do|we have|done|in place|definitely|absolutely|of course)\b/.test(t)) return 'yes';
    if (/^(n|no|nope|nah|not yet|we don'?t|don'?t|do not|none|never|not really)\b/.test(t)) return 'no';
    if (/(partial|partly|some of|somewhat|in progress|half|not all|mostly|working on)/.test(t)) return 'partial';
    if (/(not sure|unsure|don'?t know|no idea|explain|what does|what is|what are|what's|why|how do|how can|how to|meaning|\?$|idk)/.test(t)) return 'unsure';
    if (/^(skip|later|next|pass|move on)/.test(t)) return 'skip';
    return null;
  }
  function matchOption(text, options) {
    const t = text.toLowerCase().trim();
    const n = parseInt(t, 10);
    if (String(n) === t && options[n - 1]) return options[n - 1];
    const exact = options.find(o => o.label.toLowerCase() === t);
    if (exact) return exact;
    const it = intentOf(t);
    if (it) {
      // "ok" / "yes" also means "go on" when the buttons are Let’s start, Continue…, Yes, update it
      const ids = { yes: ['yes', 'go', 'cont', 'update'], no: ['no', 'keep'], unsure: ['unsure', 'why'], skip: ['skip', 'later', 'nonote'] }[it] || [it];
      for (const id of ids) { const o = options.find(x => x.id === id); if (o) return o; }
    }
    // follow-up buttons such as “Yes, covered elsewhere” / “No, not yet”
    const lead = (it === 'yes' || it === 'no') ? options.filter(x => new RegExp('^' + it + '\\b', 'i').test(x.label)) : [];
    if (lead.length === 1) return lead[0];
    // word overlap with option labels
    const words = t.split(/[^a-z0-9]+/).filter(w => w.length > 3);
    let best = null, bestN = 0, tie = false;
    for (const o of (lead.length ? lead : options)) {
      const lw = o.label.toLowerCase();
      const k = words.filter(w => lw.includes(w)).length;
      if (k > bestN) { best = o; bestN = k; tie = false; } else if (k && k === bestN) tie = true;
    }
    return bestN >= 1 && !tie ? best : (lead[0] || null);
  }

  /* ------------------------------- user input ------------------------------- */
  function onChip(o) {
    if (!Conv.pending) return;
    if (o.id === 'upload') { $('#file-in').click(); return; }
    if (o.href) { location.hash = o.href; return; }
    userSay(o.label);
    Conv.pending.resolve({ id: o.id, opt: o });
  }
  async function onText(text) {
    text = text.trim(); if (!text) return;
    const t = text.toLowerCase();
    if (/^(help|\/help|what can you do)/.test(t)) { userSay(text); await sayHelp(); return; }
    if (/^(status|progress|summary|how am i doing)/.test(t)) { userSay(text); await sayStatus(); return; }
    if (!Conv.pending) {
      userSay(text);
      if (Conv.done) await say('We’ve reached the end of the walkthrough. Pick a domain on the left to revisit it, or open the readiness report.');
      return;
    }
    const opts = (Conv.chips && Conv.chips.options) || [];
    const m = matchOption(text, opts.filter(o => o.id !== 'upload'));
    userSay(text);
    if (m) { if (m.href) { location.hash = m.href; return; } Conv.pending.resolve({ id: m.id, opt: m, text }); return; }
    if (Conv.chips.allowText) { Conv.pending.resolve({ text }); return; }
    await say('Sorry, I didn’t catch that. Pick one of the options below, or type **help**.');
  }
  async function onFile(f) {
    if (!f) return;
    if (Conv.pending && Conv.chips.allowUpload) { Conv.pending.resolve({ file: f }); return; }
    if (Conv.pending) { UI.toast('Answer the current question first, then attach the file.', 'error'); return; }
    // idle (finished): verify ad hoc
    await handleUpload(f, {});
  }
  function onJump(di) {
    if (Conv.progress) { UI.toast('Wait for the current file to finish verifying.', 'error'); return; }
    if (!Store.profile.scoped && Conv.running) { UI.toast('Answer the scope questions first: they decide which requirements apply.', 'error'); return; }
    userSay(`Go to ${doms()[di].name}`);
    if (Conv.pending && Conv.chips.allowJump) Conv.pending.resolve({ jump: di });
    else startFlow(di);   // abandon the open question and restart the flow at that domain
  }

  /* ------------------------------ helpers ------------------------------ */
  async function loadSample(s) {
    try {
      const r = await fetch(s.file); if (!r.ok) throw new Error(r.status);
      const b = await r.blob();
      return new File([b], s.name, { type: s.mime });
    } catch (e) { return new File([s.text], s.name, { type: s.mime }); }
  }
  function libraryTip(req) {
    const items = KB.library[req.d] || [];
    const words = (req.evidence.join(' ') + ' ' + req.title).toLowerCase().split(/[^a-z]+/).filter(w => w.length > 4);
    let best = items[0], bn = -1;
    for (const it of items) { const s = (it.name + ' ' + it.what).toLowerCase(); const n = words.filter(w => s.includes(w)).length; if (n > bn) { bn = n; best = it; } }
    return best;
  }
  const evAt = id => Store.checksFor(id).reduce((m, c) => Math.max(m, c.at || 0), 0);
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  // OT-specific version of a Cyber Trust statement, when OT is in scope
  const otOn = r => !!(r && r.ot && Store.profile.ot && Store.isTrust());
  // lower-case the first letter for use mid-sentence, but keep a leading acronym (IT, MFA, AI)
  const lc1 = s => /^[A-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);

  async function sayHelp() {
    await say('Here’s what I can do:\n• Answer with the buttons, or type in your own words (e.g. “yes”, “partly, only for HQ staff”).\n• Ask “what does this mean?” and I’ll explain the requirement and what auditors accept.\n• Attach evidence any time with the paperclip, or drag a PDF/screenshot onto the chat. I’ll read it and check it.\n• Type **status** for your progress, or click a domain on the left to jump to it.');
  }
  async function sayStatus() {
    const o = Store.overall();
    const blockers = Store.applicableReqs().filter(r => Store.mandatory(r) && !['met', 'na'].includes(Store.status(r.id))).length;
    await say(`Progress: **${o.counts.met} of ${o.total}** applicable ${trust() ? 'checklist items' : 'requirements'} met, ${o.counts.partial} partially met, ${plural(o.counts.gap, 'gap')}, ${o.counts.review} needing review, ${o.counts.pending} awaiting evidence and ${o.counts.todo} not started. **${blockers}** mandatory ${trust() ? 'items are' : 'requirements are'} not yet met.` + (trust() ? ' ' + tierLine() : ''));
  }
  // one-line Cyber Trust tier position (§4.9.3)
  function tierLine() {
    const T = Store.target(), v = Store.tierVerdict(T.id), c = v.counts;
    const res = v.verdict === 'pass' ? `That **meets the ${T.tier} rule**.` : v.verdict === 'open' ? `${plural(c.open, 'statement')} still open.`
      : T.rank === 1 ? 'Supporter needs every statement answered “Yes”.' : `To certify there must be no “No” answers, fewer than 20% “Not applicable” and at least 80% “Yes”.`;
    return `For **Cyber Trust ${T.tier}**: ${c.yes} of ${v.n} preparedness statements are “Yes”, ${c.no} “No”, ${c.na} “Not applicable” (${v.pctNa}%) and ${c.open} open. ${res}`;
  }

  /* ---------------------------- evidence handling ---------------------------- */
  async function handleUpload(file, o) {
    push({ who: 'user', type: 'file', name: file.name, size: file.size });
    const sample = o.sample || samples().find(s => s.name === file.name);
    Conv.progress = { stage: 'read', p: 0, msg: 'Reading file…', name: file.name }; renderProgress();
    let rec;
    try {
      rec = await Engine.analyse(file, {
        ctx: Store.ctx(), forReq: o.req && o.req.id, source: sample ? 'sample' : 'upload',
        fallbackText: sample && sample.text,
        onStage: (s, p, m) => { Conv.progress = { stage: s, p, msg: m, name: file.name }; renderProgress(); },
      });
    } catch (e) {
      Conv.progress = null; renderProgress();
      await say(`I couldn’t process **${file.name}**: ${e.message}`);
      return null;
    }
    Conv.progress = null; renderProgress();
    Store.addDoc(rec);
    card('evidence', { docId: rec.id });
    await summarise(rec, o.req);
    return rec;
  }

  async function summarise(rec, req) {
    if (!rec.typeId) {
      const kw = req && rec.checks.find(c => c.req === req.id);
      await say(`I read **${rec.name}** but couldn’t match it to one of the evidence types I can verify automatically. ` +
        (kw ? `It does mention terms relevant to **${req.id}**, so I’ve attached it and marked it **Needs review** for the assessor.` : 'If you know what it is, you can set its type on the Evidence verification page.'));
      return;
    }
    const T = Engine.TYPES[rec.typeId];
    const reqIds = [...new Set(rec.checks.map(c => c.req))];
    const met = reqIds.filter(id => Store.status(id) === 'met');
    if (!reqIds.length && T.tier && !KB.domainInTarget(UI.domain(T.domain), Store.profile)) {
      await say(`This looks like a **${lc1(T.name)}** (${rec.conf}% confidence). That’s evidence for **Cyber Trust ${KB.TIER_NAME[T.tier]}** and above, but your target is **${Store.target().name}**, so I haven’t checked it. It stays on file; change the target in the organisation profile to use it.`);
      return;
    }
    const here = Conv.cursor && doms()[Conv.cursor.d];
    let t = `This looks like a **${lc1(T.name)}** (${rec.conf}% confidence, read with ${rec.method}). I checked it against **${plural(reqIds.length, 'requirement')}**`;
    if (here && T.domain !== here.id && KB.domainInTarget(UI.domain(T.domain), Store.profile)) t += ` in ${UI.domain(T.domain).name}`;
    t += met.length ? `. Verified as met: ${met.map(x => `**${x}**`).join(', ')}.` : '.';
    await say(t);
    if (req && !reqIds.includes(req.id)) await say(`Note: this document doesn’t evidence **${req.id}** (${req.title.toLowerCase()}). For that I’d still need: ${req.evidence[0].toLowerCase()}.`);
    const crossReqs = await announceCross();
    await resolveIssues(reqIds.concat(crossReqs));
  }

  async function announceCross() {
    const reqs = [];
    for (const x of Store.checks().cross) {
      const k = x.id + ':' + x.r + ':' + x.msg.length;
      if (Conv.announced.includes(k)) continue;
      Conv.announced.push(k); persist();
      await say(`🔗 **Cross-check: ${x.title}.** ${x.msg}`);
      if (x.req) reqs.push(x.req);
    }
    return reqs;
  }

  async function resolveIssues(reqIds, force) {
    const noted = [];
    for (const id of [...new Set(reqIds)]) {
      const st = Store.status(id);
      if (st === 'met' || st === 'na') continue;
      const a = Store.state.answers[id];
      const issues = Store.checksFor(id).filter(c => c.r !== 'pass');
      if (!issues.length) continue;
      if (!force && a && a.at >= evAt(id)) continue;
      const f = issues.find(c => c.follow);
      if (f) await followUp(id, f);
      else noted.push(...issues);
    }
    if (noted.length) {
      await say('Also noted from the evidence:\n' + noted.map(c => `• **${c.req}**: ${c.msg}`).join('\n'));
    }
  }

  async function followUp(id, c) {
    const req = byId[id];
    setCtx({ type: 'req', id });
    await say(`**${id} · ${req.title}**\n${c.follow.q}`);
    const opts = c.follow.options.map((o, i) => ({ id: 'f' + i, label: o.label, o }));
    opts.push({ id: 'why', label: 'Why does this matter?', icon: 'help' });
    for (;;) {
      const r = await ask({ options: opts, allowText: true, allowUpload: true, placeholder: 'Pick an option, or explain in your own words…' });
      if (r.file) { await handleUpload(r.file, { req }); return; }
      if (r.id === 'why') { await say(whyText(req)); opts.splice(opts.findIndex(o => o.id === 'why'), 1); continue; }
      if (r.opt && r.opt.o) {
        const o = r.opt.o;
        Store.answer(id, o.status, o.note, 'follow-up');
        await say(`Recorded as **${Store.STATUS[o.status].label}**. ${o.note}`);
        return;
      }
      if (r.id === 'skip' || (r.text && intentOf(r.text) === 'skip')) { await say('Okay, I’ll leave it as the evidence shows for now.'); return; }
      if (r.text) {
        Store.answer(id, 'review', r.text, 'follow-up');
        await say('Thanks, I’ve recorded your explanation and marked this **Needs review** so the assessor sees it. Supporting evidence would let me verify it.');
        return;
      }
    }
  }
  function whyText(req) { return `${req.explain} ${levelText(req)}`; }

  /* ------------------------------ requirement Q&A ------------------------------ */
  async function askReq(req, runStart) {
    setCtx({ type: 'req', id: req.id });
    const a = Store.state.answers[req.id];
    card('req', { reqId: req.id });
    if (a && a.at < runStart && a.status !== 'pending') {
      await say(`This is currently marked **${Store.STATUS[a.status].label}**${a.note ? `: “${a.note.replace(/\.$/, '')}”` : ''}. Has anything changed?`);
      const r = await ask({ options: [{ id: 'update', label: 'Yes, update it' }, { id: 'keep', label: 'No, keep it' }], allowJump: true });
      if (r.jump != null) return r;
      if (r.id !== 'update') return;
    }
    const unk = Store.checksFor(req.id).filter(c => c.r === 'unknown');
    let q = req.ask;
    if (unk.length) q = `The evidence on file didn’t settle this one (${lc1(unk[0].msg.replace(/\.$/, ''))}). ${q}`;
    else if (a && a.status === 'pending') q = `Earlier you said evidence would follow. ${q}`;
    if (otOn(req)) q += `\n\n**For your OT environment:** ${req.ot}`;
    await say(q);
    // Cyber Trust lets a statement be "Not applicable" with a justification (validated by the certification body).
    // Supporter needs 100% "Yes", so the option is offered from Practitioner.
    const naOk = Store.canNA(req) && Store.target().rank >= 2;
    let opts = [YES, PARTIAL, NO].concat(naOk ? [NA] : [], [UNSURE, SKIP]);
    for (;;) {
      const r = await ask({ options: opts, allowText: true, allowUpload: true, allowJump: true, placeholder: 'Answer, ask a question, or attach evidence…' });
      if (r.jump != null) return r;
      if (r.file) { await handleUpload(r.file, { req }); return; }
      if (r.id === 'yes') return requestEvidence(req);
      if (r.id === 'na') {
        await say('Briefly, why doesn’t it apply to you? The certification body checks every justification, and “Not applicable” must stay under 20% of the statements.');
        const n = await ask({ options: [{ id: 'back', label: 'Actually, it does apply' }], allowText: true, placeholder: 'e.g. “We don’t develop any software or websites”' });
        if (n.id === 'back') { opts = opts.filter(o => o.id !== 'na'); await say('Okay. So, is it in place?'); continue; }
        Store.answer(req.id, 'na', n.text, 'assistant');
        const v = Store.tierVerdict(Store.target().id);
        await say(`Recorded as **Not applicable**: “${n.text.replace(/\.$/, '')}”. That’s ${v.counts.na} of ${v.n} statements (${v.pctNa}%) marked not applicable so far${v.pctNa >= 20 ? '. **That’s at or above the 20% limit**, so the tier can’t be awarded until some of them are answered “Yes”' : ''}.`);
        return;
      }
      // a typed answer with detail (“partly, only for the HQ laptops”) is kept as the note
      const detail = r.text && r.text.trim().split(/\s+/).length >= 3 ? r.text.trim() : null;
      if (r.id === 'partial') {
        let note = detail;
        if (!note) {
          await say('Which part isn’t in place yet? A short note is enough. I’ll add it to the action plan.');
          const n = await ask({ options: [{ id: 'nonote', label: 'Skip the note' }], allowText: true });
          note = n.text || 'Partially implemented';
        }
        Store.answer(req.id, 'partial', note, 'assistant');
        await say(`Recorded as **Partially met**${detail ? `: “${detail.replace(/\.$/, '')}”` : ''}. To close it: ${req.fix}`);
        return;
      }
      if (r.id === 'no') {
        Store.answer(req.id, 'gap', detail || 'Not in place', 'assistant');
        await say(`Noted as a gap${Store.mandatory(req) ? `. It’s **mandatory** for ${Store.target().short}, so it blocks certification until fixed` : ' (a recommendation, so not a blocker)'}. **To close it:** ${req.fix}`);
        return;
      }
      if (r.id === 'unsure') { await explain(req); opts = opts.filter(o => o.id !== 'unsure'); continue; }
      if (r.id === 'skip') { await say('Skipped. It stays **Not started** in the report.'); return; }
      if (r.text) {
        Store.answer(req.id, 'review', r.text, 'assistant');
        await say('Thanks, I’ve recorded that for the assessor and marked it **Needs review**. Attaching evidence would let me verify it.');
        return;
      }
    }
  }

  async function explain(req) {
    const tip = libraryTip(req);
    const step = tip && tip.retrieve[0];
    await say(`${req.explain}\n\n**Auditors usually accept:** ${req.evidence.join('; ')}.` +
      (step ? `\n\n**How to get it (${step.p}):** ${step.s}${step.c ? ` \`${step.c.length > 90 ? step.c.slice(0, 88) + '…' : step.c}\`` : ''}` : '') +
      `\n\n${Store.mandatory(req) ? 'This one is **mandatory**' + (req.level === 'should' ? ` for ${Store.target().short}` : '') + '.' : 'This one is a **recommendation**.'} So, is it in place?`);
  }

  async function requestEvidence(req) {
    const sample = samples().find(s => (req.docs || []).includes(s.docType));
    await say(`Great. Please upload evidence. Auditors usually accept:\n• ${req.evidence.join('\n• ')}`);
    const opts = [{ id: 'upload', label: 'Upload a file', icon: 'upload' }];
    if (sample) opts.push({ id: 'sample', label: `Use sample: ${sample.name}`, icon: 'file' });
    opts.push({ id: 'later', label: 'I’ll upload it later', icon: 'clock' });
    for (;;) {
      const r = await ask({ options: opts, allowUpload: true, allowText: true, allowJump: true, placeholder: 'Attach a file, or type a note…' });
      if (r.jump != null) { Store.answer(req.id, 'pending', 'Evidence to be uploaded', 'assistant'); return r; }
      if (r.file) { await handleUpload(r.file, { req }); return; }
      if (r.id === 'sample') { await handleUpload(await loadSample(sample), { req, sample }); return; }
      if (r.id === 'later') {
        Store.answer(req.id, 'pending', 'Evidence to be uploaded', 'assistant');
        await say('No problem. I’ve marked it **Evidence pending**. It will show in the report until something is uploaded.');
        return;
      }
      if (r.text) {
        Store.answer(req.id, 'review', r.text, 'assistant');
        await say('Noted. I’ve recorded that and marked it **Needs review**. You can still attach the evidence later from here or the Evidence verification page.');
        return;
      }
    }
  }

  /* --------------------------------- domains --------------------------------- */
  async function runDomain(di) {
    const d = doms()[di];
    const runStart = Date.now();
    Conv.cursor = { d: di }; persist();
    setCtx({ type: 'domain', id: d.id });
    const reqs = Store.applicableReqs(d.id);
    // in the target, but switched off by a scope answer (cloud, BYOD, …)
    const skipped = KB.requirements.filter(r => r.d === d.id && KB.inTarget(r, Store.profile) && !Store.applicable(r));
    card('domain', { domainId: d.id });
    if (!reqs.length) {   // e.g. BYOD at Promoter when staff don't use personal devices
      await say(`Nothing in **${d.name}** applies to your scope (${skipped.map(r => r.id).join(', ')} only ${skipped.length > 1 ? 'apply' : 'applies'} if ${skipped.map(r => ({ byod: 'staff use personal devices', dev: 'you develop software', cloud: 'you use cloud services', pd: 'you hold substantive personal data', ai: 'staff use AI tools' }[r.when] || 'in scope')).filter((x, i, a) => a.indexOf(x) === i).join(' or ')}). ${trust() ? 'For Cyber Trust it counts as “Not applicable”, which the certification body validates.' : ''} Skipping it.`);
      return;
    }
    await say(d.why + (skipped.length ? ` (${skipped.map(r => r.id).join(', ')} ${skipped.length > 1 ? 'don’t' : 'doesn’t'} apply to your scope.)` : ''));

    // the evidence type for this domain; domains without their own (e.g. Governance) use the one most of their items cite
    let entry = Object.entries(Engine.TYPES).find(([, t]) => t.domain === d.id);
    if (!entry) {
      const tally = {};
      reqs.forEach(r => (r.docs || []).forEach(k => { tally[k] = (tally[k] || 0) + 1; }));
      const best = Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0];
      if (best && tally[best] >= Math.ceil(reqs.length / 2)) entry = [best, Engine.TYPES[best]];
    }
    if (entry) {
      const [tid, T] = entry;
      const have = [...Store.state.docs].reverse().find(x => x.typeId === tid);
      if (have) {
        const metIds = reqs.filter(r => Store.status(r.id) === 'met').map(r => r.id);
        await say(`I already have your **${lc1(T.name)}** (${have.name}) on file${metIds.length ? `. It verifies ${metIds.map(x => `**${x}**`).join(', ')}` : ''}.`);
        await resolveIssues(reqs.map(r => r.id));
      } else {
        const n = new Set(T.checks.map(c => c.req).filter(id => reqs.some(r => r.id === id))).size;
        const sample = samples().find(s => s.docType === tid);
        await say(`Quickest route through this section: upload your **${lc1(T.name)}**. I can check up to **${plural(n, 'requirement')}** from it automatically.`);
        const opts = [{ id: 'upload', label: 'Upload a file', icon: 'upload' }];
        if (sample) opts.push({ id: 'sample', label: `Use sample: ${sample.name}`, icon: 'file' });
        opts.push({ id: 'skip', label: 'Answer questions instead' });
        const r = await ask({ options: opts, allowUpload: true, allowJump: true });
        if (r.jump != null) return r;
        if (r.file) await handleUpload(r.file, {});
        else if (r.id === 'sample') await handleUpload(await loadSample(sample), { sample });
      }
    }

    for (const req of reqs) {
      const st = Store.status(req.id);
      if (st === 'met' || st === 'na') continue;
      const a = Store.state.answers[req.id];
      if (a && a.at >= runStart) continue;                       // answered during this pass
      const ev = Store.checksFor(req.id);
      if (ev.some(c => c.r !== 'unknown') && !(a && a.at < runStart)) continue; // evidence already assessed & issues raised
      const r = await askReq(req, runStart);
      if (r && r.jump != null) return r;
    }

    setCtx({ type: 'domain', id: d.id });
    const s = Store.domainStats(d.id);
    card('dsummary', { domainId: d.id });
    const open = s.total - s.counts.met;
    await say(`That’s **${d.name}** done: ${s.counts.met} of ${s.total} met${open ? `, ${open} still open` : ''}.${s.shallTotal - s.shallMet ? ` ${plural(s.shallTotal - s.shallMet, 'mandatory requirement')} ${s.shallTotal - s.shallMet === 1 ? 'is' : 'are'} not yet met.` : ' All mandatory requirements here are met.'}`);
  }

  /* ---------------------------------- flow ---------------------------------- */
  async function intro() {
    await say(`Hi, I’m **AuditPilot**. I’ll guide you through CSA cybersecurity certification: the **Cyber Essentials mark** (9 domains) or the **Cyber Trust mark** at the Supporter, Practitioner or Promoter tier (10 to 19 domains). For each requirement I’ll explain what’s needed, ask for evidence, check what you upload and tell you what’s still missing.`);
  }
  // which mark the organisation is preparing for
  async function askTarget() {
    const cur = Store.target();
    await say(`Which certification are you preparing for? It’s currently set to **${cur.name}**.`);
    const opts = KB.targets.map(t => ({ id: 't:' + t.id, label: t.rank ? `Cyber Trust ${t.tier} (${t.domains} domains)` : `Cyber Essentials (${t.domains} domains)`, t }));
    opts.push({ id: 'why', label: 'Help me choose', icon: 'help' });
    for (;;) {
      const r = await ask({ options: opts });
      if (r.id === 'why') {
        await say(KB.targets.map(t => `• **${t.name}**: ${t.who} ${t.rule}`).join('\n') + `\n\nCyber Trust tiers are cumulative, so Practitioner includes every Supporter statement. ${KB.notModelled.map(x => x.name).join(' and ')} aren’t covered by this prototype.`);
        opts.splice(opts.findIndex(o => o.id === 'why'), 1);
        continue;
      }
      if (r.opt && r.opt.t) {
        if (r.opt.t.id !== cur.id) Store.setProfile({ target: r.opt.t.id });
        return r.opt.t;
      }
    }
  }
  async function scoping() {
    setCtx({ type: 'scope' });
    await say('First, a few quick questions to work out which requirements apply to you.');
    const T = await askTarget();
    const p = Store.profile;
    const orgNote = { roleplay: ' (the role-play company, with the certification scope for the project)', demo: ' (a fictional demo telco)' }[p.kind] || '';
    await say(`I have **${p.org}** set as the organisation${orgNote}. Is that right? You can also type your organisation’s name.`);
    let r = await ask({ options: [{ id: 'demo', label: p.kind === 'roleplay' ? 'Use the role-play profile (fast)' : 'Use the demo profile (fast)' }, { id: 'yes', label: 'Yes, answer the scope questions' }], allowText: true });
    if (r.id === 'demo') {
      // keep an OT choice made earlier (Annex B guide or profile)
      const base = Store.PROFILES[p.kind] || Store.DEMO_PROFILE, yn = k => Store.profile[k] ? '**yes**' : '**no**';
      Store.setProfile(Object.assign({}, base, { org: p.org, kind: p.kind, scope: p.scope, scoped: true, target: T.id, ot: !!p.ot }));
      await say(`Using the ${p.kind === 'roleplay' ? 'role-play' : 'demo'} scope: cloud services ${yn('cloud')}, BYOD ${yn('byod')}, substantive personal data ${yn('pd')}, AI tools ${yn('ai')}${T.rank === 3 ? ', develops software ' + yn('dev') : ''}${T.rank && p.ot ? ', operational technology (OT) **yes**' : ''}.`);
    } else {
      if (r.text && !intentOf(r.text)) { Store.setProfile({ org: r.text, sector: '' }); await say(`Thanks, I’ll use **${r.text}**.`); }
      const yn = [{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'No' }];
      const qs = [
        ['cloud', 'Do you use cloud services, e.g. Microsoft 365, Google Workspace or AWS?'],
        ['byod', 'Do employees use their own phones or laptops (BYOD) to access company email or data?'],
        ['pd', 'Do you hold a substantive amount of personal data (e.g. customer NRIC, contact or billing details) where a breach would be of significant scale?'],
        ['ai', 'Do staff use AI tools such as ChatGPT or Copilot for work?'],
      ];
      // Promoter's secure development domain applies only to organisations that build software
      if (T.rank >= 3) qs.push(['dev', 'Do you develop any software, websites, scripts or integrations in-house or through contractors?']);
      // OT security is a Cyber Trust pillar (Cyber Essentials covers IT only)
      if (T.rank) qs.push(['ot', 'Do you run operational technology (OT), such as industrial control systems, PLCs, SCADA or building automation, that should be in the scope of certification?']);
      const upd = {};
      for (const [k, q] of qs) {
        await say(q);
        const a = await ask({ options: yn });
        upd[k] = a.id === 'yes';
      }
      Store.setProfile(Object.assign(upd, { scoped: true }));
    }
    const inT = KB.requirements.filter(x => KB.inTarget(x, Store.profile)), app = Store.applicableReqs();
    const na = inT.filter(x => !Store.applicable(x));
    const mand = app.filter(Store.mandatory).length;
    card('scope', {});
    const what = trust()
      ? `For **Cyber Trust ${T.tier}**, **${app.length}** checklist items apply across ${doms().length} areas: ${mand} mandatory${app.length - mand ? ` and ${app.length - mand} recommended` : ''}. They answer **${Store.tierVerdict(T.id).n} preparedness statements**. ${T.rule}`
      : `Based on that, **${app.length} of ${inT.length}** requirements apply: ${mand} mandatory and ${app.length - mand} recommended.`;
    const otN = Store.applicableReqs().filter(x => x.ot).length;
    const otLine = Store.profile.ot
      ? (trust() ? ` **OT security is in scope**: for ${plural(otN, 'statement')} I’ll also give the OT-specific version from Annex B.` : ' OT security is assessed under the Cyber Trust mark only; Cyber Essentials covers IT.')
      : '';
    await say(`${what}${na.length ? ` I’ll skip ${na.map(x => x.id).join(', ')} because they don’t match your scope.` : ''}${otLine}\n\nWe’ll go domain by domain. You can answer in your own words, attach evidence at any point, or jump between domains on the left.`);
    r = await ask({ options: [{ id: 'go', label: 'Let’s start', icon: 'arrow' }] });
  }

  async function wrapUp() {
    Conv.done = true; persist();
    setCtx({ type: 'intro' });
    const o = Store.overall();
    const blockers = Store.applicableReqs().filter(r => Store.mandatory(r) && !['met', 'na'].includes(Store.status(r.id)));
    const items = trust() ? 'checklist item' : 'requirement';
    card('final', {});
    await say(`${o.counts.todo ? `That’s the end of the walkthrough, with ${plural(o.counts.todo, items)} not started yet.` : `That’s all ${doms().length} domains.`} **${o.counts.met} of ${o.total}** applicable ${items}s are met. ` +
      (trust() ? tierLine() + ' ' : '') +
      (blockers.length ? `**${plural(blockers.length, 'mandatory ' + items)}** still block certification: ${blockers.slice(0, 8).map(b => `**${b.id}**`).join(', ')}${blockers.length > 8 ? '…' : ''}. The readiness report lists each one with its remediation.` : `Every mandatory ${items} is met, so you’re ready to approach a certification body.`));
    return ask({ options: [{ id: 'report', label: 'Open the readiness report', icon: 'chart', href: '#/report' }, { id: 'verify', label: 'Review evidence', icon: 'search', href: '#/verify' }], allowJump: true, allowUpload: true });
  }

  async function main(at) {
    Conv.running = true; renderNav();
    try {
      if (!Conv.log.length) await intro();
      else if (at == null) await say(`Welcome back! ${Conv.done ? 'You’ve reached the end of the walkthrough. Pick a domain on the left to revisit it, or attach more evidence.' : `Let’s pick up at **${(doms()[(Conv.cursor && Conv.cursor.d) || 0] || doms()[0]).name}** (target: ${Store.target().name}).`}`);
      if (!Store.profile.scoped) await scoping();
      if (Conv.done && at == null) { Conv.running = false; renderNav(); return; }
      Conv.done = false;
      let di = at != null ? at : (Conv.cursor ? Conv.cursor.d : 0);
      if (di >= doms().length) di = 0;   // the target changed and has fewer domains
      for (;;) {
        while (di < doms().length) {
          const r = await runDomain(di);
          if (r && r.jump != null) { di = r.jump; continue; }
          di++;
          if (di >= doms().length) break;
          const nxt = doms()[di];
          Conv.cursor = { d: di }; persist();
          const r2 = await ask({ options: [{ id: 'go', label: `Continue to ${nxt.name}`, icon: 'arrow' }, { id: 'report', label: 'View readiness report', icon: 'chart', href: '#/report' }], allowJump: true, allowUpload: true });
          if (r2.jump != null) { di = r2.jump; continue; }
          if (r2.file) { await handleUpload(r2.file, {}); }
        }
        // domains the user jumped past still have unanswered requirements: offer to go back
        const D = doms();
        const unvisited = D.map((d, i) => i).filter(i => Store.applicableReqs(D[i].id).some(r => Store.status(r.id) === 'todo'));
        if (unvisited.length) {
          await say(`That was the last domain, but ${plural(unvisited.length, 'domain')} still ${unvisited.length === 1 ? 'has' : 'have'} requirements we haven’t covered: ${unvisited.map(i => `**${D[i].name}**`).join(', ')}.`);
          const r = await ask({ options: [{ id: 'back', label: `Go to ${D[unvisited[0]].name}`, icon: 'arrow' }, { id: 'finish', label: 'Finish for now' }], allowJump: true, allowUpload: true });
          if (r.file) await handleUpload(r.file, {});
          if (r.jump != null || r.id === 'back') { di = r.jump != null ? r.jump : unvisited[0]; continue; }
        }
        let w = await wrapUp();
        while (w && w.file) { await handleUpload(w.file, {}); w = await wrapUp(); }
        if (w && w.jump != null) { di = w.jump; Conv.done = false; continue; }
        break;
      }
    } catch (e) {
      if (e !== CANCEL) { console.error(e); try { push({ who: 'ai', type: 'text', text: 'Something went wrong in the assistant: ' + e.message }); } catch (e2) { /* ignore */ } }
    }
    Conv.running = false; renderNav();
  }

  // hand-off from the Evidence verification page: work through one document's open gaps
  async function resolveFlow(docId) {
    Conv.running = true; renderNav();
    let next = null;
    try {
      if (!Conv.log.length) await intro();
      const d = Store.state.docs.find(x => x.id === docId);
      if (!d) await say('That evidence file is no longer on file. Upload it again on the Evidence verification page.');
      else {
        const T = d.typeId && Engine.TYPES[d.typeId];
        const open = [...new Set(d.checks.map(c => c.req))]
          .filter(id => !['met', 'na'].includes(Store.status(id)) && Store.checksFor(id).some(c => c.r !== 'pass'));
        const di = T ? doms().findIndex(x => x.id === T.domain) : -1;
        if (di >= 0) Conv.cursor = { d: di };
        card('evidence', { docId });
        if (!open.length) await say(`Nothing is open for **${d.name}** any more. Every requirement it covers is met or already answered.`);
        else {
          await say(`Let’s close the gaps found in **${d.name}**: ${open.map(id => `**${id}** (${lc1(byId[id].title)})`).join(', ')}.`);
          await resolveIssues(open, true);
          await say('That’s everything open in this document. The statuses are updated in the readiness report.');
        }
      }
      const r = await ask({ options: [
        { id: 'cont', label: Conv.done ? 'Back to the summary' : 'Continue the guided assessment', icon: 'arrow' },
        { id: 'back', label: 'Back to evidence verification', icon: 'search', href: '#/verify/' + docId }], allowJump: true, allowUpload: true });
      if (r.file) await handleUpload(r.file, {});
      next = r.jump != null ? r.jump : (Conv.done ? null : (Conv.cursor ? Conv.cursor.d : 0));
    } catch (e) {
      if (e !== CANCEL) console.error(e);
      Conv.running = false; renderNav();
      return;
    }
    Conv.running = false;
    main(next);
  }

  function cancelFlow() {
    Conv.gen++;
    if (Conv.pending) { const p = Conv.pending; Conv.pending = null; Conv.chips = null; p.reject(CANCEL); }
    Conv.typing = false; Conv.progress = null;
    renderChips(); renderTyping();
  }
  function startFlow(at) { cancelFlow(); main(at); }
  function startResolve(docId) { cancelFlow(); resolveFlow(docId); }

  function restart() {
    if (!confirm('Restart the conversation? Your answers and uploaded evidence are kept.')) return;
    Conv.log = []; Conv.cursor = null; Conv.announced = []; Conv.done = false;
    Store.setProfile({ scoped: false });
    persist();
    if (root) $('#log').innerHTML = '';
    startFlow(null);
  }

  /* --------------------------------- rendering --------------------------------- */
  function msgHTML(m) {
    if (m.who === 'user') {
      if (m.type === 'file') return `<div class="msg user"><div class="bubble file">${icon('clip')}<span>${esc(m.name)}</span><small>${UI.fmtSize(m.size || 0)}</small></div></div>`;
      return `<div class="msg user"><div class="bubble">${esc(m.text)}</div></div>`;
    }
    const av = `<div class="avatar">${icon('spark')}</div>`;
    let body = '';
    switch (m.type) {
      case 'text': body = `<div class="bubble">${md(m.text)}</div>`; break;
      case 'req': {
        const r = byId[m.reqId]; if (!r) return '';
        body = `<div class="req-card"><div class="req-card-top"><span class="req-id">${r.id}</span><span class="clause">${esc(r.clause)}</span>${UI.levelTag(r)}</div><div class="req-card-t">${esc(r.title)}</div></div>`; break;
      }
      case 'domain': {
        const d = UI.domain(m.domainId); const s = Store.domainStats(d.id);
        body = `<div class="dom-banner"><div class="dom-ic">${icon(d.icon)}</div><div><small>${esc(UI.domainRef(d))}</small><b>${esc(d.name)}</b><span>${plural(s.total, trust() ? "item" : "requirement")} apply · ${s.shallTotal} mandatory</span></div></div>`; break;
      }
      case 'dsummary': {
        const d = UI.domain(m.domainId); const reqs = Store.applicableReqs(d.id);
        body = `<div class="sum-card"><div class="sum-h">${icon(d.icon)}<b>${esc(d.name)}</b></div>${UI.stackBar(Store.domainStats(d.id).counts, reqs.length, d.name)}
          <ul>${reqs.map(r => `<li><span class="req-id">${r.id}</span><span class="sum-t">${esc(r.title)}</span>${UI.statusPill(Store.status(r.id), true)}</li>`).join('')}</ul></div>`; break;
      }
      case 'scope': {
        const p = Store.profile;
        const f = (k, l) => `<span class="scope-f ${p[k] ? 'on' : ''}">${icon(p[k] ? 'check' : 'minus')}${l}</span>`;
        const app = Store.applicableReqs(), T = Store.target();
        const mand = app.filter(Store.mandatory).length;
        const na = KB.requirements.filter(r => KB.inTarget(r, p)).length - app.length;
        body = `<div class="sum-card"><div class="sum-h">${icon('building')}<b>${esc(p.org)}</b>${T.rank ? UI.tierTag(T.id) : '<span class="lvl ce">CE</span>'}</div>
          <div class="scope-fs"><span class="scope-f on">${icon('award')}${esc(T.name)}</span>${f('cloud', 'Cloud')}${f('byod', 'BYOD')}${f('pd', 'Substantive personal data')}${f('ai', 'AI tools')}${T.rank >= 3 ? f('dev', 'Develops software') : ''}${T.rank ? f('ot', 'OT') : ''}</div>
          <div class="scope-n"><div><b>${app.length}</b><small>apply</small></div><div><b>${mand}</b><small>mandatory</small></div><div><b>${app.length - mand}</b><small>recommended</small></div>${T.rank ? `<div><b>${Store.tierVerdict(T.id).n}</b><small>statements</small></div>` : `<div><b>${na}</b><small>not applicable</small></div>`}</div></div>`; break;
      }
      case 'final': {
        const o = Store.overall(), T = Store.target();
        const v = T.rank ? Store.tierVerdict(T.id) : null;
        body = `<div class="sum-card final">${UI.ring(v ? Math.round(v.pctYes) : o.pct, 64, 7, v ? 'statements Yes' : 'met')}<div><b>${v ? `${v.counts.yes} of ${v.n} ${esc(T.tier)} statements “Yes”` : `${o.counts.met} of ${o.total} requirements met`}</b>${UI.stackBar(o.counts, o.total, 'Overall')}<small>${v ? `${v.counts.no} No · ${v.counts.na} N/A · ${v.counts.open} open · ` : ''}${o.evidence} evidence files verified</small></div></div>`; break;
      }
      case 'evidence': body = evidenceCard(m.docId); break;
      default: return '';
    }
    return `<div class="msg ai">${av}<div class="msg-body">${body}</div></div>`;
  }

  function evidenceCard(id) {
    const d = Store.state.docs.find(x => x.id === id);
    if (!d) return '<div class="bubble muted">Evidence file removed.</div>';
    const shown = (d.fields || []).filter(f => f.value !== '—' && f.value !== 'Not found' && (trust() || !f.ct)).slice(0, 5);
    return `<div class="ev-card">
      <div class="ev-top">${d.thumb ? `<img class="ev-thumb" src="${d.thumb}" alt="">` : `<div class="ev-thumb ph">${icon(d.kind === 'image' ? 'image' : 'file')}</div>`}
        <div class="ev-meta"><b>${esc(d.name)}</b><small>${esc(UI.docTypeName(d))}${d.typeId ? ` · ${d.conf}% confidence` : ''}</small><small>${icon('search')} ${esc(d.method || '')}${d.ocrConf ? ` · OCR ${d.ocrConf}%` : ''}</small></div></div>
      ${shown.length ? `<div class="ev-fields">${shown.map(f => `<div><span>${esc(f.label)}</span><b>${esc(f.value)}</b></div>`).join('')}</div>` : ''}
      <ul class="ev-checks">${(d.checks || []).map(c => `<li>${UI.resultIcon(c.r)}<span class="req-id">${c.req}</span><span>${esc(c.label)}</span></li>`).join('')}</ul>
      <a class="ev-link" href="#/verify/${d.id}">Open in Evidence verification ${icon('arrow')}</a></div>`;
  }

  function appendMsg(m) {
    const log = $('#log'); if (!log) return;
    const div = document.createElement('div');
    div.innerHTML = msgHTML(m);
    const el = div.firstElementChild; if (!el) return;
    log.insertBefore(el, $('#log-tail'));
    scrollDown();
  }
  function scrollDown() {
    const log = $('#log'); if (!log) return;
    const go = () => { log.scrollTop = log.scrollHeight; };
    requestAnimationFrame(go); setTimeout(go, 80);   // second pass catches late layout (chips, thumbnails)
  }
  function renderLog() {
    const log = $('#log'); if (!log) return;
    log.innerHTML = Conv.log.map(msgHTML).join('') + '<div id="log-tail"><div id="typing"></div><div id="progress"></div></div>';
    log.querySelectorAll('.msg').forEach(e => e.classList.add('old'));   // history renders without the entry animation
    renderTyping(); renderProgress(); scrollDown();
  }
  function renderTyping() {
    const t = $('#typing'); if (!t) return;
    t.innerHTML = Conv.typing ? `<div class="msg ai"><div class="avatar">${icon('spark')}</div><div class="bubble typing"><i></i><i></i><i></i></div></div>` : '';
    if (Conv.typing) scrollDown();
  }
  const STAGES = [['read', 'Read file'], ['extract', 'Extract text'], ['classify', 'Classify'], ['fields', 'Extract fields'], ['evaluate', 'Evaluate']];
  function renderProgress() {
    const el = $('#progress'); if (!el) return;
    const p = Conv.progress;
    if (!p) { el.innerHTML = ''; return; }
    const idx = STAGES.findIndex(s => s[0] === p.stage);
    el.innerHTML = `<div class="msg ai"><div class="avatar">${icon('spark')}</div><div class="msg-body"><div class="pipe-live">
      <div class="pl-h">${icon('search')} Verifying <b>${esc(p.name)}</b></div>
      <ol>${STAGES.map((s, i) => `<li class="${i < idx ? 'done' : i === idx ? 'now' : ''}">${i < idx ? icon('check') : `<span>${i + 1}</span>`}${s[1]}</li>`).join('')}</ol>
      <div class="pl-bar"><i style="width:${Math.round(((idx + (p.p || 0)) / STAGES.length) * 100)}%"></i></div>
      <div class="pl-msg">${esc(p.msg || '')}</div></div></div></div>`;
    scrollDown();
  }
  function renderChips() {
    const c = $('#chips'); if (!c) return;
    const ch = Conv.chips;
    c.innerHTML = ch ? ch.options.map((o, i) => `<button class="chip${o.id === 'yes' || o.id === 'go' || o.id === 'sample' ? ' pri' : ''}" data-i="${i}">${o.icon ? icon(o.icon) : ''}${esc(o.label)}</button>`).join('') : '';
    c.querySelectorAll('.chip').forEach(b => b.onclick = () => onChip(ch.options[+b.dataset.i]));
    const inp = $('#chat-text');
    if (inp) inp.placeholder = (ch && ch.placeholder) || (ch ? 'Type a reply, or pick an option…' : (Conv.done ? 'Ask for “status”, or pick a domain to revisit…' : 'Type a message…'));
  }
  function renderNav() {
    const n = $('#asst-nav'); if (!n) return;
    const o = Store.overall(), T = Store.target();
    const v = T.rank ? Store.tierVerdict(T.id) : null;
    const cur = Conv.cursor ? Conv.cursor.d : -1;
    const sub = $('#chat-sub');   // the target can change mid-conversation (scoping, profile)
    if (sub) sub.textContent = `${T.rank ? 'CSA Cyber Trust mark · ' + T.tier : 'CSA Cyber Essentials mark'} · ${Store.profile.org}`;
    n.innerHTML = `<div class="an-score">${v ? UI.ring(Math.round(v.pctYes), 58, 6, 'statements Yes') : UI.ring(o.pct, 58, 6, 'met')}<div>${v ? `<b>${v.counts.yes} of ${v.n}</b><small>${esc(T.tier)} statements “Yes”</small>` : `<b>${o.counts.met} of ${o.total}</b><small>requirements met</small>`}<small>${o.evidence} evidence file${o.evidence === 1 ? '' : 's'}</small></div></div>
      <div class="an-h">Domains <span class="an-tgt">${T.rank ? UI.tierTag(T.id) : '<span class="lvl ce">CE</span>'}</span></div>
      <ul class="an-list">${doms().map((d, i) => {
        const s = Store.domainStats(d.id);
        return `<li><button class="an-item${i === cur ? ' cur' : ''}" data-d="${i}"><span class="an-ic">${icon(d.icon)}</span><span class="an-t">${esc(d.name)}<span class="an-bar">${UI.stackBar(s.counts, s.total, d.name)}</span></span><span class="an-n">${s.counts.met}/${s.total}</span></button></li>`;
      }).join('')}</ul>
      <div class="an-foot">
        <label class="tog sm"><input type="checkbox" id="fast" ${Conv.fast ? 'checked' : ''}><span class="tog-ui"></span><span>Fast replies</span></label>
        <button class="btn ghost sm" id="restart">${icon('refresh')} Restart chat</button>
      </div>`;
    n.querySelectorAll('.an-item').forEach(b => b.onclick = () => onJump(+b.dataset.d));
    n.querySelector('#fast').onchange = e => { Conv.fast = e.target.checked; };
    n.querySelector('#restart').onclick = restart;
  }
  function renderCtx() {
    const el = $('#asst-ctx'); if (!el) return;
    const c = Conv.ctx;
    if (c.type === 'req') {
      const r = byId[c.id]; const d = UI.domain(r.d);
      const ev = Store.checksFor(r.id);
      const a = Store.state.answers[r.id];
      const tip = libraryTip(r);
      el.innerHTML = `<div class="ctx-sec"><div class="ctx-dom">${icon(d.icon)} ${esc(d.name)}</div>
          <div class="req-card-top"><span class="req-id">${r.id}</span><span class="clause">${esc(r.clause)}</span>${UI.levelTag(r)}</div>
          <h3>${esc(r.title)}</h3>${UI.statusPill(Store.status(r.id))}</div>
        <div class="ctx-sec"><h4>In plain language</h4><p>${esc(r.explain)}</p>${otOn(r) ? `<div class="ot-note">${icon('cpu')}<span><b>For OT:</b> ${esc(r.ot)}</span></div>` : ''}</div>
        <div class="ctx-sec"><h4>Evidence auditors accept</h4><ul class="dots">${r.evidence.map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>
        ${tip ? `<div class="ctx-sec"><h4>How to retrieve it</h4><p class="small"><b>${esc(tip.name)}</b></p>${tip.retrieve.slice(0, 2).map(s => `<div class="howto"><b>${esc(s.p)}</b><span>${esc(s.s)}</span>${s.c ? `<code class="cmd">${esc(s.c)}</code>` : ''}</div>`).join('')}<a class="small" href="#/library/${r.d}">Full evidence library ${icon('arrow')}</a></div>` : ''}
        <div class="ctx-sec"><h4>On file</h4>${ev.length ? UI.checksList(ev, { showDoc: true }) : '<p class="muted small">No evidence yet.</p>'}
          ${a ? `<div class="note"><b>${a.source === 'follow-up' ? 'Follow-up answer' : 'Your answer'}:</b> ${esc(a.note || Store.STATUS[a.status].label)}</div>` : ''}</div>
        <div class="ctx-sec"><h4>If it’s a gap</h4><p class="small">${esc(r.fix)}</p></div>`;
    } else if (c.type === 'domain') {
      const d = UI.domain(c.id); const s = Store.domainStats(d.id);
      el.innerHTML = `<div class="ctx-sec"><div class="ctx-dom">${icon(d.icon)} ${esc(UI.domainRef(d))}</div><h3>${esc(d.name)}</h3><p>${esc(d.summary)}</p>${UI.stackBar(s.counts, s.total, d.name)}</div>
        <div class="ctx-sec"><h4>Requirements</h4><ul class="ctx-reqs">${KB.requirements.filter(r => r.d === d.id && KB.inTarget(r, Store.profile)).map(r => `<li><span class="req-id">${r.id}</span><span>${esc(r.title)}</span>${UI.statusPill(Store.status(r.id), true)}</li>`).join('')}</ul></div>`;
    } else if (c.type === 'scope') {
      el.innerHTML = `<div class="ctx-sec"><h3>${icon('building')} Scoping</h3><p>The target decides which standard and tier you’re assessed against. The scope questions then decide which clauses apply: cloud, BYOD, personal data and AI each switch on extra requirements, as in Annex A of the Cyber Essentials standard.</p></div>
        <div class="ctx-sec"><h4>Certification targets</h4><ul class="dots">${KB.targets.map(t => `<li><b>${esc(t.name)}</b> (${t.domains} domains): ${esc(t.rule)}</li>`).join('')}</ul></div>
        <div class="ctx-sec"><h4>What changes with scope</h4><ul class="dots"><li><b>Cloud:</b> cloud assets in the inventory, SaaS backups, cloud incident scenarios</li><li><b>BYOD:</b> protecting company data on personal devices, mobile anti-malware${Store.target().rank >= 3 ? ', and the Promoter BYOD policy' : ''}</li><li><b>Personal data:</b> data flow diagram, encryption at rest and in transit</li><li><b>AI:</b> AI hygiene guidance and AI incident scenarios</li>${Store.target().rank >= 3 ? '<li><b>Software development:</b> the Promoter secure development standard (B.14)</li>' : ''}${Store.target().rank ? '<li><b>Operational technology (OT):</b> adds the OT-specific version of the statements, e.g. safety first, passive scanning, IT/OT separation. <a href="#/annexb/ot">What changes for OT</a></li>' : ''}</ul></div>`;
    } else {
      el.innerHTML = `<div class="ctx-sec"><h3>${icon('spark')} How this works</h3><p>The assistant goes through the ${doms().length} audit domains of your target (${esc(Store.target().name)}). For each requirement it explains what’s needed, asks whether it’s in place, requests evidence and verifies uploads automatically.</p></div>
        <div class="ctx-sec"><h4>Tips</h4><ul class="dots"><li>Use the <b>sample evidence</b> buttons to see verification without your own files.</li><li>Drag PDFs or screenshots onto the chat at any time.</li><li>Type <b>status</b> for progress, or <b>help</b>.</li><li>Context for the current requirement appears in this panel.</li><li>New here? Read the <a href="#/guide">user guide</a>.</li></ul></div>`;
    }
  }

  /* ---------------------------------- mount ---------------------------------- */
  return function mount(app, args) {
    app.innerHTML = `<div class="asst">
      <aside class="asst-nav" id="asst-nav"></aside>
      <section class="asst-chat" id="chat">
        <div class="chat-head"><div><b>${icon('spark')} Guided assessment</b><small id="chat-sub">${esc(Store.target().rank ? 'CSA Cyber Trust mark · ' + Store.target().tier : 'CSA Cyber Essentials mark')} · ${esc(Store.profile.org)}</small></div><a class="btn ghost sm" href="#/report">${icon('chart')} Report</a></div>
        <div class="chat-log" id="log"></div>
        <div class="chat-chips" id="chips"></div>
        <form class="chat-input" id="chat-form" autocomplete="off">
          <button type="button" class="icon-btn" id="attach" title="Attach evidence (PDF, PNG, JPG)">${icon('clip')}</button>
          <input id="chat-text" type="text" aria-label="Message" />
          <button type="submit" class="icon-btn send" title="Send">${icon('send')}</button>
          <input type="file" id="file-in" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv" hidden />
        </form>
        <div class="drop-ov" id="drop-ov"><div>${icon('upload')}<b>Drop evidence to verify</b><small>PDF, PNG or JPG</small></div></div>
      </section>
      <aside class="asst-ctx" id="asst-ctx"></aside>
    </div>`;
    root = app;
    renderNav(); renderLog(); renderChips(); renderCtx();
    $('#chat-form').onsubmit = e => { e.preventDefault(); const v = $('#chat-text').value; $('#chat-text').value = ''; onText(v); };
    $('#attach').onclick = () => $('#file-in').click();
    $('#file-in').onchange = e => { const f = e.target.files[0]; e.target.value = ''; onFile(f); };
    const chat = $('#chat'), ov = $('#drop-ov');
    let dragN = 0;
    chat.addEventListener('dragenter', e => { e.preventDefault(); dragN++; ov.classList.add('on'); });
    chat.addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; ov.classList.remove('on'); } });
    chat.addEventListener('dragover', e => e.preventDefault());
    chat.addEventListener('drop', e => { e.preventDefault(); dragN = 0; ov.classList.remove('on'); onFile(e.dataTransfer.files[0]); });
    $('#log').addEventListener('load', scrollDown, true);   // evidence thumbnails change the height when they load
    const unsub = Store.subscribe(() => { renderNav(); renderCtx(); });
    const resolveId = args && args[0] === 'resolve' && args[1];
    if (resolveId) {
      Conv.booted = true;
      history.replaceState(null, '', '#/assistant');   // a reload should not re-run the hand-off
      startResolve(resolveId);
    } else if (!Conv.booted) { Conv.booted = true; startFlow(null); }
    setTimeout(() => $('#chat-text') && $('#chat-text').focus(), 50);
    return () => { unsub(); root = null; };
  };
})();
