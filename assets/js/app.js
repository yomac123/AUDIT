/* Router + top bar */
(function () {
  const { icon, esc } = UI;
  const views = { home: Views.home, assistant: Views.assistant, verify: Views.verify, library: Views.library, report: Views.report };
  let current = null, cleanup = null;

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
    const p = Store.profile, o = Store.overall();
    document.getElementById('topbar-right').innerHTML = `
      <button class="org-chip" id="org-chip" title="Organisation profile">${icon('building')}<span>${esc(p.org.replace(/ Pte\.? Ltd\.?/i, ''))}</span></button>
      <a class="score-chip" href="#/report" title="Requirements met">${icon('shield')}<span>${o.counts.met}/${o.total} met</span></a>`;
    document.getElementById('org-chip').onclick = () => Views.profileModal();
  }

  window.addEventListener('hashchange', route);
  Store.subscribe(topbar);
  topbar();
  route();
})();
