window.HavenGameDomains = (() => {
  function address(project) {
    if (!project.domain) return '';
    const saved = project.gameDomain?.hostname === project.domain ? project.gameDomain : null;
    const port = saved?.port || project.port;
    return project.type === 'minecraft' && (saved?.srv || port === 25565) ? project.domain : `${project.domain}${port ? `:${port}` : ''}`;
  }
  function connection(project) {
    const join = address(project);
    const endpoint = publicEndpoint(project);
    return join ? `<span class="game-addresses"><code class="game-join-address">${esc(join)}</code>${endpoint ? `<span class="game-public-endpoint"><span>Public IP &amp; port:</span> <code>${esc(endpoint)}</code><button type="button" class="text-button" data-game-copy-ip="${esc(project.id)}" aria-label="Copy public IP and port for ${esc(project.name)}">Copy IP</button></span>` : ''}</span><button type="button" class="text-button" data-game-copy="${esc(project.id)}" aria-label="Copy join address for ${esc(project.name)}">Copy address</button>` : `<span class="muted address-text">${esc(portsText(project))}</span>`;
  }
  function publicEndpoint(project) {
    const saved = project.gameDomain?.hostname === project.domain ? project.gameDomain : null;
    if (!saved?.publicIp || !saved.port) return '';
    return `${saved.publicIp.includes(':') ? `[${saved.publicIp}]` : saved.publicIp}:${saved.port}`;
  }
  function open(project) {
    const saved = project.gameDomain?.hostname === project.domain ? project.gameDomain : {};
    const unpublish = project.domain ? `<div class="ports-footer-actions"><span class="fine-print">Linked join address: <code>${esc(address(project))}</code></span><button type="button" class="button small danger" data-action="unpublish-game-domain" data-id="${esc(project.id)}">Unpublish domain</button></div>` : '';
    showModal(modalHead('GAME SERVER DOMAIN', 'Set up a join address') + `<p>Give players a join address for <strong>${esc(project.name)}</strong>.</p>` + unpublish + `<div class="domain-mode-tabs"><button type="button" class="button" data-game-domain-mode="setup" aria-pressed="true">Set up domain & DNS</button><button type="button" class="button" data-game-domain-mode="existing" aria-pressed="false">Link an existing address</button></div><p class="notice"><strong>Game server ports must be open in your router.</strong> Allow the game’s ports in your router and firewall. Behind an IPv4 router, forward them to this computer’s local IP address. Game traffic goes straight to this computer, not through Cloudflare. A domain does not open ports or bypass CGNAT.</p><div id="game-domain-setup">${skeleton('rows',2)}</div><form id="game-domain-existing" hidden><label for="game-existing-host">Game hostname</label><input id="game-existing-host" value="${esc(project.domain)}" placeholder="play.example.com" autocomplete="off"><label for="game-existing-port">Public game port</label><input id="game-existing-port" type="number" min="1" max="65535" value="${esc(saved.port || project.port || '')}">${project.type === 'minecraft' ? `<label class="setup-check"><input id="game-existing-srv" type="checkbox" ${saved.srv ? 'checked' : ''}><span>This hostname already has a Minecraft Java SRV record</span></label>` : ''}<p class="fine-print">Save an address you already set up at any DNS provider. Enter a hostname without https:// or :port. Leave the hostname empty to unlink it in Stuurhut. DNS records stay in place.</p><div class="modal-actions"><button class="button" type="button" data-action="close">Cancel</button><button class="button primary" type="submit">Save domain</button></div></form>`);
    const holder = $('#game-domain-setup'), existing = $('#game-domain-existing');
    document.querySelectorAll('[data-game-domain-mode]').forEach(button => button.onclick = () => {
      const setup = button.dataset.gameDomainMode === 'setup';
      holder.hidden = !setup; existing.hidden = setup;
      document.querySelectorAll('[data-game-domain-mode]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    });
    existing.onsubmit = async event => {
      event.preventDefault(); event.stopPropagation();
      const button = existing.querySelector('[type="submit"]'); if (button.disabled) return; button.disabled = true;
      try {
        await api(`/services/${project.id}/game-domain/existing`, 'POST', { domain: $('#game-existing-host').value, port: $('#game-existing-port').value, srv: !!$('#game-existing-srv')?.checked });
        closeModal(); await refresh(); toast('Game server domain saved.');
      } catch (error) { toast(error.message, true); }
      finally { if (button.isConnected) button.disabled = false; }
    };
    mount(holder, project);
  }
  async function mount(holder, project) {
    try {
      const options = await api(`/services/${project.id}/game-domain`) || {}; if (!holder.isConnected) return;
      const zones = (Array.isArray(options.zones) ? options.zones : []).filter(z => z?.id && z.name && z.status === 'active');
      if (!zones.length) {
        holder.innerHTML = '<p>No active Cloudflare domains found. Connect Cloudflare under Domains & DNS, then open this dialog again. You can also link an existing address from any DNS provider.</p><button type="button" class="button" data-action="connect-cf">Connect Cloudflare</button>'; return;
      }
      const selected = zones.filter(z => project.domain === z.name || project.domain?.endsWith('.' + z.name)).sort((a, b) => b.name.length - a.name.length)[0] || zones[0];
      const subdomain = project.domain?.endsWith('.' + selected.name) ? project.domain.slice(0, -selected.name.length - 1) : project.domain === selected.name ? '' : 'play';
      holder.innerHTML = `<form id="game-domain-form"><div class="modal-bento-section"><div class="plan-section-title"><h3>Join address &amp; public IP</h3><span class="subtle-pill">DNS only</span></div><div class="form-grid"><div><label for="game-domain-zone">Your domain</label><select id="game-domain-zone">${zones.map(z => `<option value="${esc(z.id)}" ${z.id === selected.id ? 'selected' : ''}>${esc(z.name)}</option>`).join('')}</select></div><div><label for="game-domain-subdomain">Subdomain</label><input id="game-domain-subdomain" value="${esc(subdomain)}" placeholder="play" maxlength="63" autocomplete="off"></div><div><label for="game-domain-ip">Server public IP</label><input id="game-domain-ip" value="${esc(options.publicIp)}" placeholder="Public IPv4 or IPv6 address" required autocomplete="off"></div><div><label for="game-domain-port">Public game port</label><input id="game-domain-port" type="number" min="1" max="65535" value="${esc(options.port || '')}" required></div></div><div class="hostname-preview" id="game-domain-address" aria-live="polite"></div><p class="fine-print">Use the port players reach from the internet. If your router translates ports, forward it to the server’s local port ${esc(project.port || '')}. Some games need extra ports, such as a query port.</p>${project.type === 'minecraft' ? '<p class="fine-print">A Minecraft Java SRV record is included so players can join without typing the port.</p>' : '<p class="fine-print">Players join with hostname:port, or enter the two separately if the game asks. Not every game client accepts a domain.</p>'}</div><p class="fine-print">Existing DNS records are kept. If your public IP changes, update the DNS record. With an IPv6 address, players need IPv6 too.</p><div class="modal-actions"><button class="button" type="button" data-action="close">Cancel</button><button class="button primary" type="submit">Review setup</button></div></form><div id="game-domain-review" aria-live="polite"></div>`;
      const form = holder.querySelector('form'), review = holder.querySelector('#game-domain-review');
      const values = () => ({ zone: $('#game-domain-zone').value, subdomain: $('#game-domain-subdomain').value, publicIp: $('#game-domain-ip').value, port: Number($('#game-domain-port').value) });
      const update = () => {
        review.innerHTML = '';
        const input = values(), zone = zones.find(z => z.id === input.zone), hostname = `${input.subdomain.trim() ? input.subdomain.trim().toLowerCase() + '.' : ''}${zone.name}`;
        $('#game-domain-address').textContent = project.type === 'minecraft' ? hostname : `${hostname}${input.port ? ':' + input.port : ''}`;
      };
      form.oninput = update; form.onchange = update; update();
      form.onsubmit = async event => {
        event.preventDefault(); event.stopPropagation();
        const button = form.querySelector('[type="submit"]'); if (button.disabled) return; button.disabled = true;
        try {
          const preview = await api(`/services/${project.id}/game-domain/preview`, 'POST', values()); if (!form.isConnected) return;
          form.hidden = true;
          review.innerHTML = `<div class="modal-bento-section"><div class="plan-section-title"><h3>Review game domain setup</h3><span class="subtle-pill">DNS records</span></div><div class="hostname-preview">${esc(preview.joinAddress)}</div><ul class="publish-change-list">${(preview.records ?? []).map(r => `<li>${esc(r.type)} <code>${esc(r.name)}</code> → ${esc(r.type === 'SRV' ? `${r.data?.target}:${r.data?.port}` : r.content)} · DNS only</li>`).join('')}</ul><p>Creates missing records, reuses matching ones and saves the join address. Forward public ${esc(preview.protocol)} port ${esc(preview.port)} to this game server, plus any other ports the game needs.</p><p class="fine-print">This only sets up DNS. Test joining from another network once DNS has updated.</p></div><div id="game-domain-error" role="alert"></div><div class="modal-actions"><button class="button" type="button" id="game-domain-back">Back</button><button class="button primary" type="button" id="game-domain-apply">Apply game domain</button></div>`;
          $('#game-domain-back').onclick = () => { form.hidden = false; review.innerHTML = ''; };
          $('#game-domain-apply').onclick = async () => {
            const apply = $('#game-domain-apply'), back = $('#game-domain-back'); apply.disabled = true; back.disabled = true;
            try {
              const result = await api(`/services/${project.id}/game-domain/apply`, 'POST', { previewId: preview.previewId });
              await refresh(); if (!review.isConnected) return;
              review.innerHTML = `<div class="notice"><strong>Join address: ${esc(result.joinAddress)}</strong><p>${esc(result.message)}</p><button class="button" type="button" data-game-copy="${esc(project.id)}" aria-label="Copy join address for ${esc(project.name)}">Copy address</button></div><div class="modal-actions"><span></span><button class="button primary" type="button" data-action="close">Done</button></div>`;
            } catch (error) { if (review.isConnected) { $('#game-domain-error').textContent = error.message; back.disabled = false; } }
          };
        } catch (error) { toast(error instanceof TypeError ? 'Could not prepare the DNS changes. Try again.' : error.message, true); }
        finally { if (button.isConnected) button.disabled = false; }
      };
    } catch (error) { if (holder.isConnected) holder.textContent = `${error instanceof TypeError ? 'Stuurhut could not load your Cloudflare domains.' : error.message} You can still link an existing address.`; }
  }
  document.addEventListener('click', async event => {
    const button = event.target.closest('[data-game-copy], [data-game-copy-ip]'); if (!button) return;
    const project = state.services.find(s => s.id === (button.dataset.gameCopy || button.dataset.gameCopyIp)); if (!project?.domain) return;
    const value = button.hasAttribute('data-game-copy-ip') ? publicEndpoint(project) : address(project);
    if (!value) return;
    try { await navigator.clipboard.writeText(value); toast(button.hasAttribute('data-game-copy-ip') ? 'Public IP and port copied.' : 'Join address copied.'); }
    catch { toast(`Could not copy. Address: ${value}`); }
  });
  return { open, address, connection };
})();

