window.HavenBotUI = (() => {
  // Bot discovery runs from the "Add a bot" dialog and shows its results there, like Search Documents does for projects.
  let projects = [], problem = '';
  const key = v => String(v || '').toLowerCase();
  const known = () => new Set((state?.services || []).map(s => key(s.automation?.deploy?.configurationRoot || s.storagePath || s.cwd)).filter(Boolean));
  const fresh = list => { const taken = known(); return (Array.isArray(list) ? list : []).filter(p => p && (p.storagePath || p.cwd) && !taken.has(key(p.storagePath || p.cwd))); };
  const searchButton = () => document.querySelector('#detect-form [data-action="discover-bots"]');
  function show() {
    if (!document.querySelector('#discovered') || !searchButton()) importDialog('bot');
    const box = document.querySelector('#discovered'), button = searchButton(); if (!box) return;
    if (button) { button.disabled = false; button.textContent = 'Find existing bots'; }
    box.innerHTML = (problem ? `<div class="notice warning">${esc(problem)} <button type="button" class="text-button" data-action="discover-bots">Try again</button></div>` : '') + (projects.length
      ? `<div class="discovered-list">${projects.map((p,i) => { const running = Array.isArray(p.detectedRunning) ? p.detectedRunning.map(r => r?.pid).filter(Boolean) : []; return `<button type="button" class="choice compact" data-bot-discovered="${i}"><span><strong>${esc(p.name || 'Unnamed bot')}</strong><small>${running.length ? `Already running · PID ${esc(running.join(', '))}` : 'Bot project found'}</small><code>${esc(p.cwd || p.storagePath)}</code></span>${icon('chevron')}</button>`; }).join('')}</div><p class="fine-print">A running bot stays under its current launcher until you use Take ownership.</p>`
      : problem ? '' : '<p class="fine-print">No other bots found in running Node/Python processes or Documents. Choose a folder above, or use Manual setup.</p>');
    (box.querySelector('button') || button)?.focus();
  }
  async function scan() {
    if (!document.querySelector('#discovered') || !searchButton()) importDialog('bot');
    const button = searchButton();
    if (button) { button.disabled = true; button.textContent = 'Searching…'; }
    document.querySelector('#discovered').innerHTML = skeleton('rows', 2);
    try { const result = await api('/bots/discover','POST',{}); projects = fresh(result?.projects); problem = typeof result?.error === 'string' ? result.error : ''; }
    catch (e) { projects = []; problem = friendlyError(e, 'Stuurhut could not search for bots. Choose a folder above, or use Manual setup.'); }
    // The dialog may have been closed or moved on while searching.
    if ($('#modal').open && searchButton()) show();
  }
  document.addEventListener('click',event => {
    const button = event.target.closest('[data-bot-discovered]');
    if (!button) return;
    const project = projects[Number(button.dataset.botDiscovered)];
    if (project) addStep(show, project, 'Back to results');
  });
  return {scan};
})();
