window.HavenBotUI = (() => {
  let result = null, busy = false, error = '', attempted = false;
  function panel() {
    if (!attempted) { attempted = true; queueMicrotask(scan); }
    const projects = (result?.projects || []).filter(p => !state.services.some(s => (s.automation?.deploy?.configurationRoot || s.storagePath || s.cwd).toLowerCase() === p.storagePath.toLowerCase()));
    return `<section class="panel domain-panel" aria-label="Bot discovery"><div class="panel-heading"><div><h2>${icon('bot')}Find existing bots</h2><p class="fine-print">Checks running Node/Python processes and bot projects in Documents. Review a bot before adding it.</p></div><button class="button small" data-bot-scan ${busy ? 'disabled' : ''}>${icon('search')}${busy ? 'Scanning…' : 'Scan again'}</button></div><div role="status">${error || result?.error || state.bots?.error ? `<p class="notice warning">${esc(error || result?.error || state.bots?.error)}</p>` : ''}${busy ? '<p class="fine-print">Looking for bots on this computer…</p>' : projects.length ? `<div class="discovered-list">${projects.map((p,i) => `<button class="choice compact" data-bot-discovered="${i}"><span><strong>${esc(p.name)}</strong><small>${p.detectedRunning?.length ? `Already running · PID ${p.detectedRunning.map(p => p.pid).join(', ')}` : 'Bot project found'}</small><code>${esc(p.cwd)}</code></span><span class="text-button">Review & add ${icon('chevron')}</span></button>`).join('')}</div>` : attempted && result ? '<p class="fine-print">No additional recognized bots found. Add a folder or GitHub repository, or use Manual setup for a custom command.</p>' : ''}</div><p class="fine-print">Running processes stay under their current launcher until you review ownership. Process status does not verify a Discord or Telegram login.</p></section>`;
  }
  async function scan() {
    if (busy) return;
    busy = true; error = ''; if (page === 'bots') window.render();
    try { result = await api('/bots/discover','POST',{}); }
    catch (e) { error = e.message; }
    finally { busy = false; if (page === 'bots') window.render(); }
  }
  document.addEventListener('click',event => {
    if (event.target.closest('[data-bot-scan]')) { scan(); return; }
    const button = event.target.closest('[data-bot-discovered]');
    if (!button) return;
    const projects = (result?.projects || []).filter(p => !state.services.some(s => (s.automation?.deploy?.configurationRoot || s.storagePath || s.cwd).toLowerCase() === p.storagePath.toLowerCase()));
    const project = projects[Number(button.dataset.botDiscovered)];
    if (project) serviceForm(project);
  });
  return {panel,scan};
})();

