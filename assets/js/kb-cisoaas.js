/* =====================================================================
   CISO-as-a-Service (CSA, SG Cyber Safe programme): CSA-onboarded
   consultants act as an outsourced Chief Information Security Officer
   for organisations, mainly SMEs. They run a cyber health checkup
   against the Cyber Essentials or Cyber Trust measures, write a
   cybersecurity health plan, help close the gaps, and prepare the
   organisation for certification. AuditPilot follows the same steps.
   Paraphrased from CSA's CISO-as-a-Service page (read December 2026).
   Funding terms change: the page links to CSA for the current terms.
   ===================================================================== */
(function (KB) {
  KB.cisoaas = {
    name: 'CISO-as-a-Service',
    url: 'https://www.csa.gov.sg/our-programmes/support-for-enterprises/sg-cyber-safe-programme/cybersecurity-certification-for-organisations/ciso-as-a-service-to-develop-cybersecurity-health-plan/',
    read: 'December 2026',
    what: 'CSA-onboarded cybersecurity consultants act as an outsourced Chief Information Security Officer (CISO) for organisations without in-house expertise, mainly SMEs.',
    // CSA's steps, and the AuditPilot pages that do each one
    steps: [
      { icon: 'search', csa: 'Cyber health checkup', what: 'Check the organisation against the Cyber Essentials or Cyber Trust measures.',
        pages: [['#/assistant', 'Guided assessment'], ['#/verify', 'Evidence verification'], ['#/checklist', 'Checklist']] },
      { icon: 'clipboard', csa: 'Cybersecurity health plan', what: 'A plan made for the organisation: what to fix first, who does it and by when.',
        pages: [['#/plan', 'Health plan']] },
      { icon: 'refresh', csa: 'Close the gaps', what: 'Help fix what the checkup found, and collect the evidence that shows it is fixed.',
        pages: [['#/library', 'Evidence library'], ['#/verify', 'Evidence verification']] },
      { icon: 'award', csa: 'Prepare for certification', what: 'At least Cyber Essentials, then a Cyber Trust tier when the basics are in place.',
        pages: [['#/report', 'Readiness report'], ['#/annexb', 'Annex B']] },
    ],
    // packages listed on CSA's page that the co-funding covers
    packages: ['Cyber Essentials', 'Cyber Trust', 'VAPT (vulnerability assessment and penetration testing)'],
    funding: 'Eligible SMEs can get up to 70% co-funding for the Cyber Essentials, Cyber Trust and VAPT packages when they sign up with a CSA-onboarded consultant through IMDA’s SMEs Go Digital platform. Other organisations can engage a consultant directly.',
    vapt: 'Vulnerability scans (B.18, from Promoter) and penetration tests (Advocate) can be bought as CISO-as-a-Service’s co-funded VAPT package.',
  };
})(window.KB);
