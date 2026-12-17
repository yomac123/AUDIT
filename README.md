# AuditPilot: Cyber Essentials and Cyber Trust audit assistant (FYP demo)

A demonstration website for automating evidence collection and checking for the
**CSA Cyber Essentials mark (2025 edition)** and the first three tiers of the
**CSA Cyber Trust mark (2025 edition)**: Supporter, Practitioner and Promoter.
It showcases two features:

1. **AI-guided assessment** (`#/assistant`): a conversational assistant that asks for the
   certification target, scopes the organisation, then walks through every applicable
   requirement and Cyber Trust statement in the target's domains. It explains each clause,
   asks for specific evidence, verifies uploads on the spot, asks follow-up questions about
   gaps and records the answer and remediation. Under Practitioner and Promoter it also accepts
   "Not applicable" for Cyber Trust statements, with a justification.
2. **Automated evidence verification** (`#/verify`): upload PDFs or screenshots. The engine
   extracts the text (pdf.js text layer, or Tesseract OCR for images), classifies the document,
   extracts fields (dates, percentages, counts, settings, each with its source line), evaluates
   them against the clause thresholds and recency rules, and cross-checks documents against each
   other, e.g. the asset register's endpoint count vs. the anti-malware console.

Supporting pages:

- **User guide** (`#/guide`, the **?** button at the top right): what each page is for, a five-step
  quick start, what the statuses mean, and a worked example. The example collects the Promoter
  evidence for B.18 Vulnerability assessment, the domain that covers scanning and penetration
  testing: the plan, the scan report, how to export it from common scanners, what AuditPilot
  reads from the sample report, and how to fix what it flags. The guide prints cleanly to PDF.
- **Evidence library** (`#/library`): for each domain, the evidence auditors typically accept, how to
  retrieve it (including PowerShell commands), what assessors check, and common rejections.
- **Annex B guide** (`#/annexb`): a summary of Annex B of the Cyber Trust standard, made with Claude.
  It covers:
  - how compliance is decided;
  - what each of the five tiers demands, as a list of must-haves;
  - what each of the 22 domains asks at each tier, with a filter "show what is needed up to tier X";
  - what changes when **operational technology (OT)** is in scope (see below);
  - cloud and AI security in brief.

  `#/annexb/ot` links straight to the OT section.
- **Self-assessment checklist** (`#/checklist`): every preparedness statement for the selected
  Cyber Trust tier (13 for Supporter, 38 for Practitioner, 75 for Promoter), grouped by Annex B
  domain. Each one shows what is checked and the evidence to prepare. A switch adds notes for a
  cybersecurity services provider, written for the certification scope (`kb-firm.js`).
  - **Answers fill in automatically** from verified evidence and from the guided assessment.
  - Any statement can also be answered by hand (Yes / No / N/A, with a note). For B.x.1 and
    B.x.2 you answer each Cyber Essentials item instead.
  - The tier's §4.9.3 pass rule is checked live, and the checklist downloads as CSV.
  - `#/checklist/B-18` opens a domain directly.
- **Cybersecurity health plan** (`#/plan`): the deliverable of a CISO-as-a-Service engagement (see
  below), built from the checkup. It has three phases:
  1. fix what blocks certification (mandatory items that are a gap or partly met);
  2. finish the checkup (mandatory items with no evidence or answer yet);
  3. good practice (recommendations the target doesn't require).

  Each item has the action, what the checkup found, the evidence that shows it is done, an owner
  and a target date. Owners and dates are suggested by domain and phase (30 / 60 / 90 days) and
  can be edited. The plan also has:
  - health by domain;
  - a summary for management;
  - the step to the next tier;
  - CSA's co-funding note;
  - sign-off lines.

  Items drop off as evidence shows they are met. It prints to PDF and downloads as CSV.
- **Readiness report** (`#/report`): verdict, certification blockers, recommendations, and the evidence index.
  Under a Cyber Trust target it adds a tier scorecard (Yes / No / N/A / open per tier against the
  §4.9.3 rule) and the statement list. You can print it or export it as JSON.

## Role-play company and certification scope

A first visit starts with the project's role-play company, **School of Information Security**, set
for Cyber Trust Promoter. Its certification scope statement is:

> Cybersecurity services and solutions within the School of Information Security, encompassing the following:
> - Provision of information security consultancy and implementation.
> - Provision of licensed cybersecurity services - Penetration testing.
> - Provision of security assessments and testing, solution design and implementation, and advisory services.
>
> These services are supported by the people, processes and technologies necessary to ensure effective service delivery.

The scope is shown on the Overview page and printed on the readiness report, the health plan and
the checklist. The checklist's notes (`kb-firm.js`) say what each statement means for these three
service lines. The evidence artefacts for the role-play company are prepared within this scope.

The organisation profile (top-right chip) has a **Start from** choice: the role-play company, or the
demo company below. You can also enter your own organisation and scope statement.

## Demo company and sample evidence

The sample evidence belongs to **Harbourline Telecom Pte. Ltd., a fictional company**. It has 14
sample documents with deliberate gaps: nine for Cyber Essentials (a missing deepfake module,
overdue restore tests, admins without MFA, 8-character passwords, ...) and five more for the
Cyber Trust tiers (WPS left on at two outlet routers, a billing system with no disaster
recovery, CCTV only during business hours, a policy still in draft, high-severity
vulnerabilities still open). Pick it under **Start from** in the organisation profile to see the
samples with their own company.

## CISO-as-a-Service context

CSA's **CISO-as-a-Service** (SG Cyber Safe programme) lets organisations without in-house security
expertise, mainly SMEs, engage a CSA-onboarded consultant as an outsourced Chief Information Security
Officer. AuditPilot is framed as that consultant's toolkit and follows CSA's four steps:

| CSA step | In AuditPilot |
|---|---|
| Cyber health checkup against the Cyber Essentials / Cyber Trust measures | Guided assessment, Evidence verification, Checklist |
| Cybersecurity health plan | Health plan |
| Help close the gaps | Fix advice, Evidence library, re-verifying evidence |
| Prepare for certification (at least Cyber Essentials, then Cyber Trust) | Readiness report, Annex B |

CSA's page lists three packages: Cyber Essentials, Cyber Trust and VAPT (vulnerability assessment and
penetration testing). Eligible SMEs can get up to 70% co-funding through IMDA's SMEs Go Digital
platform. The VAPT package links to B.18 (scans from Promoter, penetration tests at Advocate).
The programme text is paraphrased in `assets/js/kb-cisoaas.js` (read December 2026). Funding terms
change, so the site links to
[CSA's page](https://www.csa.gov.sg/our-programmes/support-for-enterprises/sg-cyber-safe-programme/cybersecurity-certification-for-organisations/ciso-as-a-service-to-develop-cybersecurity-health-plan/)
for the current terms.

## Targets and tiers

Pick the target on the Overview page (**Targets** section), in the organisation profile or
in the assistant's first question. Everything else (domains, requirements, evidence checks,
the assistant's flow and the report verdict) follows the target.

| Target | Domains | What is assessed | Sample evidence | Pass rule |
|---|---|---|---|---|
| Cyber Essentials | 9 | 61 requirements (44 "shall", 17 "should") | 9 files | every applicable "shall" met (§4.6) |
| Cyber Trust · Supporter | 10 | 13 statements | 10 files (+ policy register) | 100% "Yes" (§4.9.3a) |
| Cyber Trust · Practitioner | 13 | 38 statements (tiers 1–2) | 13 files (+ physical, network, BCP/DR) | no "No", N/A under 20%, "Yes" at least 80% (§4.9.3b–d) |
| Cyber Trust · Promoter | 19 | 75 statements (tiers 1–3) | 14 files (+ vulnerability assessment) | same as Practitioner, over tiers 1–3 |

- Tiers are cumulative: a Promoter assessment answers the Supporter and Practitioner statements too.
- The Cyber Essentials sections map to Cyber Trust "composite" statements: B.x.1 needs every
  "shall" of that section, B.x.2 every "should". So from Practitioner up, the Cyber Essentials
  recommendations become mandatory.
- The site shows 9 / 12 / 18 areas for the three tiers, because risk management (B.3) and
  the regulatory part of B.5 are shown together.
- Performer (21 domains) and Advocate (22 domains) are summarised in the Annex B guide but not assessed.

## Operational technology (OT)

Under Cyber Trust, OT security is a separate pillar that an organisation names in its scope
statement (§4.3.3), alongside classical cybersecurity, cloud and AI. Annex B then adds an
OT-specific version of 59 statements (4 / 5 / 16 / 21 / 13 across the five tiers); everywhere
else the classical statement applies unchanged.

The Annex B guide sets out the differences:

- the priority order (safety and availability first, confidentiality last);
- eight recurring themes, such as compensating controls for systems that can't be patched,
  passive testing in maintenance windows, IT/OT segmentation and manual backups;
- a per-domain table of what changes;
- the ten OT risk scenarios in CSA's template.

Turn on **Operational technology (OT)** in the organisation profile, during the assistant's
scope questions, or from the Annex B page. Then, at a Cyber Trust target:

- the assistant adds the OT version to the 25 affected statements from Supporter to Promoter;
- the evidence library and the context panel show the same notes;
- the report lists OT as an in-scope pillar.

Scoring doesn't change: the classical statements still decide the tier.

## Run it

Requires Node.js (any recent version). No install step.

```powershell
node server.js
```

Then open <http://localhost:5173>.

The pages need to be served over http, because loading the samples and pdf.js does not work from `file://`.
pdf.js and Tesseract.js load from a CDN on first use. Offline, the sample files fall back to
cached text, and your own uploads need a connection.

All processing happens in the browser and nothing is uploaded to a server. State is kept
in `localStorage`; use **Organisation profile → Reset all demo data** to start over.

## Structure

```
index.html                 app shell (top bar + router outlet)
server.js                  dependency-free static server
assets/css/styles.css      design system and page styles
assets/js/kb.js            knowledge base: 9 domains, 61 requirements mapped to CE clauses,
                           evidence library, retrieval steps, audit tips
assets/js/kb-trust.js      Cyber Trust targets, 9 extra domains, 59 statements, composite
                           mapping to the CE sections, library additions
assets/js/kb-annexb.js     Annex B summary: 22 domains x 5 tiers (counts and paraphrased
                           must-haves), OT / cloud / AI counts, OT themes, risks and notes
assets/js/kb-firm.js       checklist notes for the scope's three service lines (75 statements)
assets/js/kb-cisoaas.js    CSA's CISO-as-a-Service steps, packages and co-funding (paraphrased)
assets/js/engine.js        extraction (pdf.js / OCR), classification, field extraction,
                           checks per document type, cross-document checks
assets/js/store.js         state, requirement status (evidence + assistant answers), scoring
assets/js/ui.js            shared UI helpers (icons, pills, bars, modal, toast)
assets/js/samples.js       generated: sample manifest + cached text (offline fallback)
assets/js/views/*.js       home, assistant, verify, library, annexb, guide, checklist, plan, report
samples/                   generated fictional evidence (PDF + PNG)
tools/samples-src/         HTML sources of the sample evidence
tools/build-samples.mjs    renders the samples with headless Edge/Chrome
```

## Regenerating the samples

Edit the HTML in `tools/samples-src/`, then run:

```powershell
npm install --prefix tools pdfjs-dist@4
```

```powershell
node tools/build-samples.mjs
```

The script prints PDFs and takes screenshots with headless Edge or Chrome. It then re-extracts the PDF text with
the same line-rebuilding logic as the app, and rewrites `assets/js/samples.js`.

## How requirement status is decided

- Each evidence check returns *pass*, *warn*, *fail* or *unknown*. For each requirement:
  - all pass → **Met**
  - any fail → **Gap**, or **Partial** if other checks pass
  - warn → **Partial**
  - unknown → **Needs review**
- An answer given in the assistant (Yes / Partially / No / Not sure, or a follow-up option) also sets the status.
  When both exist, the more recent one wins.
- Cross-document checks can override a single-document check. For example, end-of-support assets are
  covered by a risk acceptance in the risk register, as allowed by A.2.4(g).
- A Cyber Trust statement is answered from its requirements: all met → **Yes**, any gap or partial
  → **No**, otherwise **open**. A composite with no applicable requirement counts as **N/A**, and so does a
  statement marked not applicable in the assistant.
- A tier passes when its rule holds over all statements of that tier and the tiers below it. When
  nothing has failed yet but some statements are still open, the report says the assessment is not finished.

## Scope and limitations

- The assistant is a rule-based conversational engine driven by the knowledge base, so it runs
  without an API key. An LLM could later replace the free-text understanding and explanations.
  The verification rules would stay deterministic, so every result can be traced to a source line.
- Field extraction is tuned to common report layouts, including the samples. Unfamiliar layouts may
  only be partly understood. Those requirements are flagged for review instead of being passed.
- Only Supporter, Practitioner and Promoter are assessed. Performer and Advocate appear in the
  Annex B guide only.
- The Annex B guide is a paraphrased summary produced with Claude from the standard. The
  statement counts come from the standard; the wording is ours. Cloud and AI are summarised
  but are not added to the assessment.
- This is not affiliated with or endorsed by the Cyber Security Agency of Singapore. Requirement
  wording is paraphrased from the public Cyber Essentials and Cyber Trust documents. Check the
  current CSA publications before relying on them.

## Sources

- CSA, *Cyber Essentials* (2025 edition preview, March 2025):
  <https://isomer-user-content.by.gov.sg/36/822679b6-320b-4dc2-8f07-3f694f9a53f7/20250307%20Cyber%20Essentials%20V202503.pdf>
- CSA, Certification for the Cyber Essentials mark:
  <https://www.csa.gov.sg/our-programmes/support-for-enterprises/sg-cyber-safe-programme/cybersecurity-certification-for-organisations/cyber-essentials/certification-for-the-cyber-essentials-mark/>
- CSA, *Cyber Trust* (2025 edition):
  <https://isomer-user-content.by.gov.sg/36/2cff8d23-0f79-4477-9629-377d3bccbcaf/cyber-trust-v202504.pdf>
- CSA, Cyber Trust mark:
  <https://www.csa.gov.sg/our-programmes/support-for-enterprises/sg-cyber-safe-programme/cybersecurity-certification-for-organisations/cyber-trust/>
- CSA, CISO as-a-Service to develop Cybersecurity Health Plan:
  <https://www.csa.gov.sg/our-programmes/support-for-enterprises/sg-cyber-safe-programme/cybersecurity-certification-for-organisations/ciso-as-a-service-to-develop-cybersecurity-health-plan/>
