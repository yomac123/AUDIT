/* Router + top bar */
(function () {
  const { icon, esc } = UI;
  const views = { home: Views.home, assistant: Views.assistant, verify: Views.verify, library: Views.library, annexb: Views.annexb, checklist: Views.checklist, plan: Views.plan, report: Views.report, guide: Views.guide };
  let current = null, cleanup = null;
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  function route() {
    const parts = (location.hash.replace(/^#\/?/, '') || '').split('/');
    const name = views[parts[0]] ? parts[0] : 'home';
    const app = document.getElementById('app');
    if (cleanup) { try { cleanup(); } catch (e) { /* ignore */ } cleanup = null; }
    document.body.dataset.route = name;
    document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('active', a.dataset.route === name));
    app.innerHTML = '';
    cleanup = views[name](app, parts.slice(1)) || null;
    if (current !== name) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    current = name;
  }

  function topbar() {
    const p = Store.profile, o = Store.overall(), T = Store.target();
    document.getElementById('brand-tag').textContent = T.rank ? 'Cyber Trust · ' + T.tier : 'Cyber Essentials';
    const v = T.rank ? Store.tierVerdict(T.id) : null;
    document.getElementById('topbar-right').innerHTML = `
      <a class="org-chip help-chip" href="#/guide" title="User guide" aria-label="User guide">${icon('help')}<span>Guide</span></a>
      <button class="org-chip" id="org-chip" title="Organisation profile">${icon('building')}<span>${esc(p.org.replace(/ Pte\.? Ltd\.?/i, ''))}</span></button>
      ${v ? `<a class="score-chip" href="#/report" title="Cyber Trust ${esc(T.tier)}: preparedness statements answered Yes">${icon('award')}<span>${v.counts.yes}/${v.n} Yes</span></a>`
        : `<a class="score-chip" href="#/report" title="Requirements met">${icon('shield')}<span>${o.counts.met}/${o.total} met</span></a>`}`;
    document.getElementById('org-chip').onclick = () => Views.profileModal();
  }

  window.addEventListener('hashchange', route);
  Store.subscribe(topbar);
  topbar();
  route();
})();
