/* User guide: how to use AuditPilot, with a worked example of collecting Promoter evidence
   for B.18 Vulnerability assessment (the domain that covers scanning and penetration testing) */
window.Views = window.Views || {};
Views.guide = function (app, args) {
  const { icon, esc } = UI;
  const A = KB.annexB;
  const tag = id => `<span class="lvl tier t-${id}">${A.TIER_LABEL[id]}</span>`;
  const req = id => KB.requirements.find(r => r.id === id);
  const B18 = A.domains.find(d => d.id === 'B.18');
  const lib = KB.library.VA || [];
  const scan = lib[1] || {};
  const r3 = req('CT-18.3'), r4 = req('CT-18.4');

  const PAGES = [
    ['#/', 'home', 'Overview', 'What AuditPilot does, your progress, and the Targets section where you pick Cyber Essentials or a Cyber Trust tier.'],
    ['#/assistant', 'chat', 'Guided assessment', 'A chat assistant that goes through every requirement for your target, asks for evidence and records your answers.'],
    ['#/verify', 'upload', 'Evidence verification', 'Upload PDFs or screenshots. AuditPilot reads them, shows what it found and which requirements they meet.'],
    ['#/library', 'layers', 'Evidence library', 'For each domain: the evidence assessors accept, how to get it from common tools, and common reasons it is rejected.'],
    ['#/annexb', 'book', 'Annex B', 'A summary of the Cyber Trust standard: what each tier and domain demands, and what changes for OT, cloud and AI.'],
    ['#/checklist', 'clipboard', 'Checklist', 'Every statement for your Cyber Trust tier, grouped by domain, with what is checked and the evidence to prepare. Answers fill in from your evidence; answer the rest here, and the pass rule is checked as you go.'],
    ['#/plan', 'clipboard', 'Health plan', 'The cybersecurity health plan a CISO-as-a-Service consultant hands over: what to fix first, owners, target dates, a summary for management and sign-off.'],
    ['#/report', 'chart', 'Readiness report', 'Your verdict, what still blocks certification, the tier scorecard and the evidence index. Print it or export it.'],
  ];
  const pages = () => `<div class="ug-pages">${PAGES.map(([h, ic, n, d]) => `<a class="ug-page" href="${h}"><div class="dom-ic">${icon(ic === 'home' ? 'shield' : ic)}</div><div><b>${n}</b><p>${d}</p></div></a>`).join('')}
      <button class="ug-page" type="button" data-profile><div class="dom-ic">${icon('building')}</div><div><b>Organisation profile</b><p>Click the company name at the top right: name, target, scope switches, audit reference date, and reset.</p></div></button></div>`;

  const STATUS = [
    ['met', 'The evidence or your answer shows it is in place.'],
    ['partial', 'Some of it is in place, or the evidence is incomplete.'],
    ['gap', 'Not in place, or the evidence shows it failing, for example out of date.'],
    ['review', 'AuditPilot could not confirm it from the file. Check it, or answer the assistant’s question.'],
    ['pending', 'You answered, and said the evidence will follow.'],
    ['todo', 'Not answered yet.'],
    ['na', 'Does not apply to your scope, or you marked it not applicable with a reason.'],
  ];

  function startSteps() {
    return `<ol class="ug-steps">
      <li><div><h3>Set up your organisation</h3>
        <p>Click the company name at the top right (on a narrow screen, the building icon) to open the <b>Organisation profile</b>. <b>Start from</b> the role-play company, School of Information Security, with the certification scope for the project, or the fictional demo company that the sample evidence belongs to. Or enter your own organisation’s name, sector, size and scope statement. Then switch on what applies: cloud services, personal devices (BYOD), substantive personal data, AI tools, software development and operational technology (OT). These switches decide which requirements apply.</p>
        <p class="muted small">The scope statement says what is certified: the services, and the people, processes and technologies behind them. It is printed on the readiness report, the health plan and the checklist, and your evidence should come from inside it.</p>
        <div class="ug-act no-print"><button class="btn ghost sm" data-profile>${icon('building')} Open the organisation profile</button></div></div></li>
      <li><div><h3>Choose your certification target</h3>
        <p>Pick <b>Cyber Essentials</b>, or a <b>Cyber Trust</b> tier: Supporter, Practitioner or Promoter. Set it in the profile, in the Targets section of the Overview page, or in the assistant’s first question, where <span class="ug-btn">Help me choose</span> suggests one. Performer and Advocate are summarised on the Annex B page but not assessed.</p>
        <div class="ug-act no-print"><a class="btn ghost sm" href="#/annexb/tiers">${icon('book')} Compare the tiers</a></div></div></li>
      <li><div><h3>Answer the guided assessment</h3>
        <p>Open <b>Guided assessment</b>. The assistant asks a few scope questions (or uses the demo profile), then works through the domains one by one. Answer each requirement with the buttons:</p>
        <p class="ug-btns"><span class="ug-btn">Yes</span><span class="ug-btn">Partially</span><span class="ug-btn">No</span><span class="ug-btn">Not applicable to us</span><span class="ug-btn">Not sure, explain</span><span class="ug-btn">Skip for now</span></p>
        <p>You can also type in your own words. Click a domain in the list on the left to jump to it, and type <b>status</b> for your progress or <b>help</b> for the options. “Not applicable” is offered for Cyber Trust statements from Practitioner up, and asks for a reason.</p>
        <div class="ug-act no-print"><a class="btn ghost sm" href="#/assistant">${icon('chat')} Open the guided assessment</a></div></div></li>
      <li><div><h3>Add your evidence</h3>
        <p>When the assistant asks for evidence, upload a file with the paperclip or drag it onto the chat. To check many files at once, use <b>Evidence verification</b>. AuditPilot works out what kind of document it is, picks out the facts it needs (each shown with the line it came from) and checks them against the requirement.</p>
        <p class="muted small">No files yet? Every domain has sample evidence from the demo company, so you can see how checking works. The Evidence library tells you what to collect.</p>
        <div class="ug-act no-print"><a class="btn ghost sm" href="#/verify">${icon('upload')} Open evidence verification</a><a class="btn ghost sm" href="#/library">${icon('layers')} Open the evidence library</a></div></div></li>
      <li><div><h3>Read your readiness report</h3>
        <p>The <b>Readiness report</b> shows the verdict, what still blocks certification, recommendations and the evidence index. For Cyber Trust it adds a scorecard for each tier, checked against the pass rule. Use <span class="ug-btn">Print / save PDF</span> to keep a copy. The <b>Health plan</b> turns the same results into a plan of action, with owners and target dates.</p>
        <div class="ug-act no-print"><a class="btn ghost sm" href="#/report">${icon('chart')} Open the readiness report</a><a class="btn ghost sm" href="#/plan">${icon('clipboard')} Open the health plan</a></div></div></li>
    </ol>
    <div class="card ug-legend"><div class="card-h"><h3>${icon('info')} What the statuses mean</h3></div>
      <div class="ug-legend-g">${STATUS.map(([s, d]) => `<div>${UI.statusPill(s)}<span>${d}</span></div>`).join('')}</div></div>`;
  }

  // the Promoter worked example: B.18 Vulnerability assessment
  function targetBtn() {
    return Store.target().id === 'promoter'
      ? `<span class="ug-ok">${icon('check')} Your target is Cyber Trust · Promoter</span>`
      : `<button class="btn primary sm" data-target="promoter">${icon('award')} Set my target to Promoter</button>`;
  }
  const li = arr => `<ul class="dots">${arr.map(x => `<li>${x}</li>`).join('')}</ul>`;

  function example() {
    const rows = [[r3, 'B.18.3'], [r4, 'B.18.4']].map(([r, ref]) => `<tr><td class="nowrap"><b>${ref}</b><div class="muted small">${esc(r.title)}</div></td><td>${esc(r.ask)}</td><td>${li(r.evidence.map(esc))}</td></tr>`).join('');
    const found = [
      ['Scan date', '15 Sep 2026', 'Scan window: 15 Sep 2026 to 19 Sep 2026'],
      ['Vulnerability assessment plan', 'Approved, with objectives and scope', 'VA plan: VA Plan v1.2, approved by the CTO; sets objectives, scope and frequency'],
      ['Scan method', 'Non-intrusive', 'Method: authenticated, non-intrusive scans; no exploitation attempted'],
      ['Findings by severity', '2 critical · 9 high · 31 medium · 54 low', 'Findings summary: Critical 2 · High 9 · Medium 31 · Low 54'],
      ['Scan frequency', 'Quarterly', 'Frequency: quarterly, and after major changes'],
    ];
    const flags = [
      ['gap', 'The last scan was more than a year ago.', 'Run a new non-intrusive scan of all in-scope systems and upload the new report.'],
      ['partial', 'The scans aren’t described as non-intrusive.', 'Upload the scan policy or settings showing non-intrusive (safe) checks, or re-run the scan with them.'],
      ['partial', 'A plan is referenced, but its approval, objectives or scope aren’t shown.', 'Upload the approved plan itself, with its version table and sign-off.'],
      ['review', 'No vulnerability assessment plan is referenced.', 'The assistant asks whether you have one. Upload it, or write and approve one (step 2).'],
      ['review', 'No scan date found.', 'Export the report again with the scan date shown, or answer the assistant’s question.'],
    ];
    return `
      <p class="muted">Domain B.18 is where Cyber Trust covers vulnerability scanning and penetration testing. It is first assessed at <b>Promoter</b>. This example shows how to collect the evidence and check it in AuditPilot, using the sample report from the demo company.</p>
      <div class="card"><div class="card-h"><h3>${icon('scan')} What Promoter asks in this domain</h3>${tag('promoter')}</div>
        <div class="tbl-wrap"><table class="tbl ug-tbl"><thead><tr><th>Statement</th><th>What it means</th><th>Evidence the assessor expects</th></tr></thead><tbody>${rows}</tbody></table></div></div>
      <div class="ug-callout"><div class="dom-ic">${icon('flag')}</div><div><b>Where penetration testing fits</b>
        <p>Penetration tests are not required until Advocate. The domain grows like this:</p>
        <ul class="ab-steps-list">${['promoter', 'performer', 'advocate'].map(t => `<li>${tag(t)}<span>${esc(B18.steps[t])}</span></li>`).join('')}</ul>
        <p class="muted small">Already run penetration tests? Keep the reports, because they are the evidence for Advocate. At Promoter the statement asks for non-intrusive scans, so the scan report stays your main evidence.</p></div></div>

      <ol class="ug-steps">
        <li><div><h3>Set your target to Promoter</h3>
          <p>The domain only appears in the assessment from Promoter up. A Promoter assessment also covers every Supporter and Practitioner statement.</p>
          <div class="ug-act no-print" id="ug-target">${targetBtn()}</div></div></li>
        <li><div><h3>Prepare your vulnerability assessment plan (B.18.3)</h3>
          <p>The plan is a short, approved document that says how you find and fix weaknesses. Make sure it covers:</p>
          ${li(['<b>Objectives</b>: why you scan and what “done” looks like.', '<b>Scope</b>: which systems are scanned (endpoints, servers, network devices, internet-facing applications, cloud). It should match your asset register.', '<b>Frequency</b>: at least once a year. Quarterly, and after major changes, is better.', '<b>Method and tools</b>: authenticated, non-intrusive scans, and the scanner used.', '<b>Roles</b>: who runs the scans and who fixes the findings.', '<b>Remediation timelines</b> by severity, for example critical in 14 days, high in 30 and medium in 90.', '<b>Approval</b>: signed off by management, with a version number and date.'])}
          <p class="ug-where">${icon('search')}<span><b>Where to get it:</b> your document management system. Export the approved version together with its version table.</span></p>
          <p class="ug-reject">${icon('x')}<span><b>Rejected:</b> a plan without remediation timelines, or one still in draft.</span></p></div></li>
        <li><div><h3>Run the scan and export the report (B.18.4)</h3>
          <p>Run a non-intrusive scan of everything in the plan’s scope, then export the report from your scanner:</p>
          <div class="ug-tools">${(scan.retrieve || []).map(x => `<div class="ug-tool"><b>${esc(x.p)}</b><span>${esc(x.s)}</span></div>`).join('')}</div>
          <p>Before you upload, check that the report shows:</p>
          ${li(['The <b>scan date</b>, within the last 12 months.', 'The <b>scope</b>: all in-scope systems, not just one server.', 'The <b>method</b>: non-intrusive, with no exploitation attempted.', 'The <b>findings by severity</b>, with their remediation status.'])}
          <p class="ug-reject">${icon('x')}<span><b>Rejected:</b> a scan of a single server presented as full coverage, or a report older than 12 months.</span></p>
          <p class="muted small">AuditPilot reads the plan reference from the scan report. If your report doesn’t mention the plan, upload the plan as well.</p></div></li>
        <li><div><h3>Upload it to AuditPilot</h3>
          <p>Open <b>Guided assessment</b> and click <b>Vulnerability assessment</b> in the domain list on the left. Choose <span class="ug-btn">Upload a file</span>, or drag the report onto the chat. You can also drop it on the <b>Evidence verification</b> page.</p>
          <p class="muted small">To try it with the demo company, choose <span class="ug-btn long">Use sample: Vulnerability_Assessment_Report_Q3_2026.pdf</span> instead.</p>
          <div class="ug-act no-print"><a class="btn ghost sm" href="#/assistant">${icon('chat')} Open the guided assessment</a><a class="btn ghost sm" href="#/verify">${icon('upload')} Open evidence verification</a></div></div></li>
        <li><div><h3>Read the result</h3>
          <p>For the sample report, AuditPilot finds these facts. Each one comes with the line of the report it was read from, so you can check it:</p>
          <div class="tbl-wrap card ug-found"><table class="tbl ug-tbl"><thead><tr><th>Fact</th><th>Value</th><th>Read from</th></tr></thead>
            <tbody>${found.map(([f, v, s]) => `<tr><td class="nowrap"><b>${f}</b></td><td>${v}</td><td class="muted">“${s}”</td></tr>`).join('')}</tbody></table></div>
          <p>Both statements come out as ${UI.statusPill('met', true)}, so they count as “Yes” in the Promoter scorecard of the readiness report.</p></div></li>
        <li><div><h3>Fix anything that is flagged</h3>
          <p>With your own report, AuditPilot may flag one of these:</p>
          <div class="tbl-wrap card"><table class="tbl ug-tbl"><thead><tr><th>Status</th><th>What AuditPilot says</th><th>What to do</th></tr></thead>
            <tbody>${flags.map(([s, m, f]) => `<tr><td class="nowrap">${UI.statusPill(s, true)}</td><td>${m}</td><td>${f}</td></tr>`).join('')}</tbody></table></div>
          <p class="muted small">Promoter asks for the plan and the scan, not for every finding to be fixed: tracking remediation is a Performer statement (B.18.7). Still, keep the remediation status of open critical and high findings ready, because the assessor will ask about them.</p></div></li>
      </ol>
      <div class="card ug-env"><div class="card-h"><h3>${icon('cpu')} If OT or cloud is in your scope</h3></div>
        ${li([`<b>OT, plan:</b> ${esc(KB.otNotes['CT-18.3'])}`, `<b>OT, scans:</b> ${esc(KB.otNotes['CT-18.4'])}`, '<b>OT at Advocate:</b> run penetration tests on replicas or during downtime, not on the live plant.', '<b>Cloud:</b> include your cloud environment in both the plan and the scans.'])}
        <p class="muted small">Turn on OT in the organisation profile and the assistant shows these notes as you answer. <a href="#/annexb/ot">What changes for OT</a></p></div>
      <p class="ug-next">${icon('arrow')}<span><b>Next:</b> finish the other Promoter domains in the guided assessment, then open the readiness report to see where you stand.</span></p>`;
  }

  const FAQ = [
    ['Is my data uploaded anywhere?', 'No. Files are read in your browser, and results are kept in this browser’s local storage. The PDF reader and the OCR engine load from a CDN the first time you use them.'],
    ['How do I start again?', 'Open the organisation profile (the company name at the top right) and choose <b>Reset all demo data</b>. <b>Restart chat</b> in the guided assessment restarts just the conversation.'],
    ['The assistant didn’t understand my reply.', 'It follows rules rather than being a free chatbot. Use the buttons, or short replies such as “yes”, “partly, only at HQ”, “no” or “skip”. Type <b>help</b> to see the options.'],
    ['My file wasn’t recognised, or shows “Needs review”.', 'AuditPilot reads PDFs that contain text, screenshots (PNG or JPG, by OCR), and TXT or CSV exports. A scanned PDF with no text may not be read: export the report straight from the tool, or upload a clear screenshot. When a layout is unfamiliar, AuditPilot flags the point for review rather than passing it.'],
    ['What is the audit reference date?', 'Recency checks, such as “a scan within the last 12 months”, count back from this date. Set it in the organisation profile.'],
    ['Does it tell me whether I pass, or do I judge that myself?', 'It tells you. The <b>Checklist</b> and the readiness report apply the tier’s pass rule automatically. Each statement is answered from the evidence you verify or from the guided assessment, and you can answer the rest yourself on the Checklist. AuditPilot can only judge the files you upload, so a “Yes” you give without evidence still needs the evidence at the audit.'],
    ['If everything is Met, am I certified?', 'No. AuditPilot is a readiness check. Certification is decided by an independent assessment from a certification body appointed by CSA.'],
  ];
  // CISO-as-a-Service: CSA's four steps, and how to do each one in AuditPilot
  const C = KB.cisoaas;
  const CIS_HOW = [
    'Set the client’s profile and target, then work through the guided assessment, upload their evidence and answer the rest on the Checklist.',
    'Open the Health plan. Fill in <b>Prepared by</b> and the start date, adjust the suggested owners and target dates, and write the summary for management.',
    'Use the fix advice and the Evidence library with the client. Re-upload evidence as it is fixed: items drop off the plan once they are met.',
    'When the plan is empty, the readiness report shows the verdict. Then plan the next tier, which the health plan’s last section outlines.',
  ];
  function cisoaas() {
    return `<p class="ug-lead">${esc(C.what)} AuditPilot follows the same four steps as CSA’s programme. A consultant can use it with each client from the first checkup to certification. <a href="${esc(C.url)}" target="_blank" rel="noopener">CSA’s CISO-as-a-Service page</a></p>
      <ol class="ug-steps">${C.steps.map((x, i) => `<li><div><h3>${esc(x.csa)}</h3><p>${esc(x.what)}</p><p>${CIS_HOW[i]}</p>
        <div class="ug-act no-print">${x.pages.map(([h, l]) => `<a class="btn ghost sm" href="${h}">${esc(l)}</a>`).join('')}</div></div></li>`).join('')}</ol>
      <div class="card ug-env"><div class="card-h"><h3>${icon('info')} Co-funding and the VAPT package</h3></div>
        <div class="pad"><p>${esc(C.funding)}</p><p>${esc(C.vapt)} The worked example below shows the evidence for B.18.</p>
        <p class="muted small">Terms change: check CSA’s page before relying on them (read ${esc(C.read)}).</p></div></div>`;
  }
  const faq = () => `<div class="ug-faq">${FAQ.map(([q, a]) => `<div class="ug-q"><b>${q}</b><p>${a}</p></div>`).join('')}</div>`;

  const SECTIONS = [['pages', 'The pages'], ['start', 'Quick start'], ['cisoaas', 'CISO-as-a-Service'], ['example', 'Worked example: Promoter'], ['faq', 'Tips and questions']];
  function render() {
    app.innerHTML = `<div class="wrap page ug">
      <div class="page-head"><div><span class="kicker">${icon('help')} User guide</span><h1>How to use AuditPilot</h1>
        <p class="muted">AuditPilot helps you get ready for CSA’s Cyber Essentials or Cyber Trust mark. It asks about your organisation, tells you what evidence you need, checks the files you upload and shows what is still missing. This guide covers the pages, a five-step quick start, how a CISO-as-a-Service consultant uses it, and a worked example for the Promoter tier.</p></div>
        <div class="head-actions no-print"><button class="btn primary" id="ug-print">${icon('printer')} Print / save PDF</button></div></div>
      <div class="ab-jump no-print">${SECTIONS.map(([id, l]) => `<button class="chip" data-jump="${id}">${l}</button>`).join('')}</div>
      <section class="ab-sec" id="ug-pages"><h2>The pages at a glance</h2>${pages()}</section>
      <section class="ab-sec" id="ug-start"><h2>Quick start in five steps</h2>${startSteps()}</section>
      <section class="ab-sec" id="ug-cisoaas"><h2>Using AuditPilot for CISO-as-a-Service</h2>${cisoaas()}</section>
      <section class="ab-sec" id="ug-example"><h2>Worked example: Promoter evidence for vulnerability assessment and penetration testing</h2>${example()}</section>
      <section class="ab-sec" id="ug-faq"><h2>Tips and common questions</h2>${faq()}</section>
    </div>`;
    wire(app);
    if (args && args[0]) {
      const go = () => setTimeout(() => jump(args[0]), 60);
      if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
    }
  }
  function jump(id) { const el = document.getElementById('ug-' + id); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  function wire(root) {
    root.querySelectorAll('[data-jump]').forEach(b => b.onclick = () => jump(b.dataset.jump));
    root.querySelectorAll('[data-profile]').forEach(b => b.onclick = () => Views.profileModal());
    root.querySelectorAll('[data-target]').forEach(b => b.onclick = () => {
      Store.setProfile({ target: b.dataset.target });
      UI.toast(`Target set to ${KB.targets.find(t => t.id === b.dataset.target).name}`);
    });
    const p = root.querySelector('#ug-print'); if (p) p.onclick = () => window.print();
  }
  render();
  // the target can change here or in the profile: keep the step-1 button in step
  return Store.subscribe(() => { const t = app.querySelector('#ug-target'); if (t) { t.innerHTML = targetBtn(); wire(t); } });
};
