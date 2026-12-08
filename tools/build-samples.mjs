// Builds the fictional sample evidence used by the demo.
//  - PDFs are printed from HTML with headless Microsoft Edge / Chrome
//  - PNG "console screenshots" are captured the same way
//  - the text of each sample is cached in assets/js/samples.js so the demo
//    still works offline (the live app extracts text itself with pdf.js / OCR)
//
// Usage (from the project folder):
//   npm install --prefix tools pdfjs-dist@4
//   node tools/build-samples.mjs
// Optional env: BROWSER=<path to msedge.exe or chrome.exe>, PDFJS=<path to pdfjs-dist folder>,
//   ONLY=<comma-separated sample names> to rebuild just those (the others keep their cached entry)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'tools', 'samples-src');
const OUT = path.join(ROOT, 'samples');
fs.mkdirSync(OUT, { recursive: true });

const SAMPLES = [
  { src: 'Training_Completion_Report_2026', kind: 'pdf', docType: 'training_report', domain: 'TA', title: 'Training completion report' },
  { src: 'IT_Asset_Register_Q4_2026', kind: 'pdf', docType: 'asset_register', domain: 'AM', title: 'IT asset register' },
  { src: 'Data_Inventory_Register_2026', kind: 'pdf', docType: 'data_inventory', domain: 'DP', title: 'Data inventory register' },
  { src: 'Backup_Job_Summary_Nov2026', kind: 'pdf', docType: 'backup_report', domain: 'BK', title: 'Backup job summary' },
  { src: 'Patch_and_Baseline_Compliance', kind: 'image', docType: 'config_report', domain: 'SS', title: 'Patch & baseline compliance', h: 1050 },
  { src: 'Endpoint_Protection_Console', kind: 'image', docType: 'av_console', domain: 'AV', title: 'Anti-malware console', h: 950 },
  { src: 'Identity_MFA_and_Accounts', kind: 'image', docType: 'identity_console', domain: 'AC', title: 'Identity & MFA report', h: 900 },
  { src: 'Incident_Response_Plan_v3.1', kind: 'pdf', docType: 'ir_plan', domain: 'IR', title: 'Incident response plan' },
  { src: 'Cyber_Risk_Register_2026', kind: 'pdf', docType: 'risk_register', domain: 'RM', title: 'Risk register & scope' },
  // Cyber Trust tiers (Practitioner and Promoter evidence)
  { src: 'Physical_Security_Overview', kind: 'image', docType: 'physical_console', domain: 'PH', title: 'Physical security overview', h: 1130 },
  { src: 'Network_Security_Review_2026', kind: 'pdf', docType: 'network_review', domain: 'NW', title: 'Network security review' },
  { src: 'BCP_DR_Plan_2026', kind: 'pdf', docType: 'bcdr_plan', domain: 'BC', title: 'Business continuity / DR plan' },
  { src: 'Information_Security_Policy_Register_2026', kind: 'pdf', docType: 'policy_register', domain: 'PP', title: 'Security policy register' },
  { src: 'Vulnerability_Assessment_Report_Q3_2026', kind: 'pdf', docType: 'va_report', domain: 'VA', title: 'Vulnerability assessment report' },
];

const candidates = [process.env.BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean);
const BROWSER = candidates.find(p => fs.existsSync(p));
if (!BROWSER) throw new Error('No Edge/Chrome found. Set BROWSER=<path>.');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ap-headless-'));
const base = ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`];

const pdfjsDir = process.env.PDFJS || path.join(ROOT, 'tools', 'node_modules', 'pdfjs-dist');
const { getDocument } = await import(pathToFileURL(path.join(pdfjsDir, 'legacy', 'build', 'pdf.mjs')).href);

// same line reconstruction as assets/js/engine.js (pdfExtract)
async function pdfText(file) {
  const pdf = await getDocument({ data: new Uint8Array(fs.readFileSync(file)), useSystemFonts: true }).promise;
  const lines = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const tc = await (await pdf.getPage(i)).getTextContent();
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
  return { text: lines.filter(Boolean).join('\n'), pages: pdf.numPages };
}

function htmlText(file) {
  return fs.readFileSync(file, 'utf8')
    .replace(/<head>[\s\S]*?<\/head>/i, '')
    .replace(/<\/(div|h1|h2|p|li|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ')
    .split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}

const ONLY = process.env.ONLY ? process.env.ONLY.split(',').map(x => x.trim()) : null;
const SJS = path.join(ROOT, 'assets', 'js', 'samples.js');
const prev = {};
if (ONLY && fs.existsSync(SJS)) {   // reuse the cached entries of samples that are not rebuilt
  const w = {}; new Function('window', fs.readFileSync(SJS, 'utf8'))(w);
  for (const e of w.SAMPLES || []) prev[e.name.replace(/.(pdf|png)$/, '')] = e;
}
const manifest = [];
for (const s of SAMPLES) {
  if (ONLY && !ONLY.includes(s.src)) {
    if (!prev[s.src]) throw new Error(`${s.src} has no cached entry: rebuild it too`);
    manifest.push(prev[s.src]); continue;
  }
  const src = path.join(SRC, s.src + '.html');
  const url = pathToFileURL(src).href;
  if (s.kind === 'pdf') {
    const out = path.join(OUT, s.src + '.pdf');
    execFileSync(BROWSER, [...base, '--no-pdf-header-footer', `--print-to-pdf=${out}`, url], { stdio: 'ignore' });
    const { text, pages } = await pdfText(out);
    manifest.push({ file: `samples/${s.src}.pdf`, name: `${s.src}.pdf`, mime: 'application/pdf', kind: 'pdf', docType: s.docType, domain: s.domain, title: s.title, pages, text });
    console.log('pdf', s.src, pages, 'pages,', text.length, 'chars');
  } else {
    const out = path.join(OUT, s.src + '.png');
    execFileSync(BROWSER, [...base, '--hide-scrollbars', '--force-device-scale-factor=1.5', `--window-size=1200,${s.h}`, `--screenshot=${out}`, url], { stdio: 'ignore' });
    const text = htmlText(src);
    manifest.push({ file: `samples/${s.src}.png`, name: `${s.src}.png`, mime: 'image/png', kind: 'image', docType: s.docType, domain: s.domain, title: s.title, text });
    console.log('png', s.src, fs.statSync(out).size, 'bytes');
  }
}
fs.writeFileSync(SJS,
  '/* Generated by tools/build-samples.mjs: fictional sample evidence + cached text (offline fallback) */\n' +
  'window.SAMPLES = ' + JSON.stringify(manifest, null, 1) + ';\n');
fs.rmSync(profile, { recursive: true, force: true });
console.log('wrote assets/js/samples.js');
