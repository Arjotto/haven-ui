window.HavenProjectDomains = (() => {
  function open(project) {
    if (isGame(project)) return window.HavenGameDomains.open(project);
    const unpublish = project.domain ? `<div class="ports-footer-actions"><span class="fine-print">Linked hostname: <code>${esc(project.domain)}</code></span><button type="button" class="button small danger" data-action="unpublish-domain" data-id="${esc(project.id)}">Unpublish domain</button></div>` : '';
    showModal(modalHead('PROJECT DOMAIN', 'Connect your website') + unpublish + `<div class="domain-mode-tabs"><button type="button" class="button" data-domain-mode="setup" aria-pressed="true">Set up domain & tunnel</button><button type="button" class="button" data-domain-mode="existing" aria-pressed="false">Link an existing address</button></div><div id="project-domain-setup"></div><form id="project-domain-editor" data-id="${project.id}" hidden><p>Save the existing public hostname for <strong>${esc(project.name)}</strong>.</p><label for="project-domain-hostname">Website hostname</label><input id="project-domain-hostname" name="domain" value="${esc(project.domain)}" placeholder="anime.example.com" autocomplete="off"><p class="fine-print">This only saves the hostname in Haven. Choose Set up domain & tunnel to configure a new public address.</p><details><summary>Custom routing configuration locations</summary><label for="project-domain-paths">Caddyfile / cloudflared config paths (one per line, up to three)</label><textarea id="project-domain-paths" rows="3" placeholder="Absolute paths on this server"></textarea></details><div class="setup-actions"><button type="button" class="button" data-domain-scan>${icon('search')}Find existing domain</button></div><div id="project-domain-results" aria-live="polite"></div><div class="modal-actions"><button type="button" class="button" data-action="close">Cancel</button><button type="submit" class="button primary">Save domain</button></div></form>`);
    const form = $('#project-domain-editor');
    async function scan() {
      const button = form.querySelector('[data-domain-scan]'), holder = form.querySelector('#project-domain-results');
      button.disabled = true; holder.textContent = 'Checking existing Caddy and Cloudflare Tunnel routes…';
      try {
        const paths = form.querySelector('#project-domain-paths').value.split(/\r?\n/).map(p => p.trim()).filter(Boolean);
        const result = await api(`/services/${project.id}/domain-suggestions`, 'POST', { paths });
        if (!form.isConnected) return;
        holder.innerHTML = `<p class="fine-print">${esc(result.note)}</p>${result.candidates.length ? `<div class="discovered-list">${result.candidates.map((c, i) => `<button type="button" class="choice compact" data-domain-choice="${i}"><strong>${esc(c.hostname)}</strong><small>${esc(c.sources.join(' · '))}${c.remoteOnly ? ' · Confirm this tunnel runs on this server' : ''}</small>${icon('chevron')}</button>`).join('')}</div>` : '<p>No matching route found. Enter your existing hostname above, or provide a custom configuration path and scan again.</p>'}${result.warnings.map(w => `<p class="fine-print">${esc(w)}</p>`).join('')}`;
        holder.querySelectorAll('[data-domain-choice]').forEach(button => button.onclick = () => {
          form.querySelector('[name="domain"]').value = result.candidates[Number(button.dataset.domainChoice)].hostname;
          form.querySelector('[name="domain"]').focus();
        });
      } catch (error) { if (form.isConnected) holder.textContent = error.message; }
      finally { if (button.isConnected) button.disabled = false; }
    }
    form.querySelector('[data-domain-scan]').onclick = scan;
    form.addEventListener('submit', async event => {
      event.preventDefault(); const button = form.querySelector('[type="submit"]'); if (button.disabled) return; button.disabled = true;
      try {
        await api(`/services/${project.id}/domain`, 'PUT', { domain: form.querySelector('[name="domain"]').value });
        closeModal(); await refresh(); toast('Project domain saved.');
      } catch (error) { toast(error.message, true); }
      finally { if (button.isConnected) button.disabled = false; }
    });
    let scanned=false;
    document.querySelectorAll('[data-domain-mode]').forEach(button => button.onclick=()=>{
      const setup=button.dataset.domainMode==='setup'; form.hidden=setup; $('#project-domain-setup').hidden=!setup;
      document.querySelectorAll('[data-domain-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
      if(!setup&&!scanned){scanned=true;scan();}
    });
    window.HavenPublishingUI.mount($('#project-domain-setup'),project);
  }
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-project-domain-link]'); if (!button) return;
    if (button.dataset.projectDomainLink === 'haven') return window.HavenSelfUI.open('tunnel');
    const project = state.services.find(s => s.id === button.dataset.projectDomainLink); if (project) open(project);
  });
  return { open };
})();

