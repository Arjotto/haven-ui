window.HavenProjectPorts = (() => {
  const labels = {owned:'Haven process',external:'Other / unverified process',mixed:'Port shared with another process',idle:'Configured · not listening',unknown:'Listener check unavailable',unverified:'Local port responds · ownership unverified'};
  function endpoints(project) {
    if (project.endpoints) return project.endpoints;
    // Preview/older snapshot compatibility; never imply an unobserved listener.
    return (project.components || [project]).filter(p => p.port).map(p => ({key:p.componentId || p.id,name:p.label || p.name,port:p.port,protocol:p.protocol || 'tcp',configured:true,status:'unknown',local:[],pids:[]}));
  }
  function conflictAction(project,message='') {
    if (project.self || project.cloudflareTunnel || !/\bport\b[^\n]*(?:already|in use|occupied)|\bEADDRINUSE\b/i.test(message)) return '';
    const entries=endpoints(project), configured=entries.filter(entry=>entry.configured);
    const port=Number(message.match(/\bport\s*:?\s*(\d+)/i)?.[1]);
    const reported=entries.find(entry=>entry.port===port);
    const endpoint=configured.find(entry=>entry.key===reported?.key) || configured.find(entry=>['external','mixed'].includes(entry.status)) || (configured.length===1 ? configured[0] : null);
    if (!endpoint) return '';
    return `<button type="button" class="text-button" data-project-port="${esc(project.id)}" data-port-key="${esc(endpoint.key)}" ${project.busy ? 'disabled' : ''}>Change port</button>`;
  }
  function card(project) {
    if (project.type === 'bot' && !endpoints(project).length) return '<p class="bento-muted">This bot connects outbound and needs no public address or listening port. Check the console to confirm its platform connection.</p>';
    if (project.cloudflareTunnel) return '';
    const entries = project.self ? [{key:'haven',name:'Haven',port:project.port,protocol:'tcp',configured:false,status:'owned',loopback:true,local:[`127.0.0.1:${project.port}`],lan:[],publicAddress:state.system.publicIp ? `${state.system.publicIp.includes(':') ? `[${state.system.publicIp}]` : state.system.publicIp}:${project.port}` : '',pids:[]}] : endpoints(project);
    return `<section class="project-ports" aria-label="Addresses and ports for ${esc(project.name)}">${entries.length ? entries.map(entry => `<div class="project-port ${['external','mixed'].includes(entry.status) ? 'port-conflict' : ''}"><div class="project-port-heading"><strong>${esc(entry.name)} · ${esc(entry.protocol.toUpperCase())} :${entry.port}</strong><span>${esc(labels[entry.status] || labels.unknown)}${entry.pids?.length ? ` · PID ${esc(entry.pids.join(', '))}` : ''}</span></div><dl><div><dt>Listening locally${entry.loopback ? ' (this computer only)' : ''}</dt><dd>${entry.local?.length ? entry.local.map(value => `<code>${esc(value)}</code>`).join(' ') : entry.status === 'unverified' ? 'Accepting connections; owner not verified' : entry.status === 'unknown' ? 'Not verified' : 'Not listening'}</dd></div>${entry.lan?.length ? `<div><dt>Server LAN IP</dt><dd>${entry.lan.map(value => `<code>${esc(value)}</code>`).join(' ')}</dd></div>` : ''}<div><dt>Public IP</dt><dd>${entry.publicAddress ? `<code>${esc(entry.publicAddress)}</code>` : esc(state.system.publicIpError || 'Looking up…')}</dd></div></dl>${entry.configured ? `<button class="text-button" data-project-port="${esc(project.id)}" data-port-key="${esc(entry.key)}" ${project.busy ? 'disabled' : ''}>${['external','mixed'].includes(entry.status) ? 'Resolve port conflict' : 'Change port'}</button>` : project.self ? '' : `<small>${entry.required ? 'Required game port' : 'Additional observed listener'}</small>`}</div>`).join('') : '<p>No listening port configured. Add one in Startup settings.</p>'}${!project.self && entries.length ? `<div class="ports-footer-actions"><button type="button" class="button small" data-action="firewall-check" data-id="${esc(project.id)}">${icon('shield')}Windows Firewall</button></div>` : ''}<p class="fine-print">LAN and public IPs show this server with the local port; access depends on the listener binding, firewall and router forwarding.${entries.some(e => e.loopback) ? ' Loopback listeners accept connections only on this computer.' : ''}${project.domain ? ' Your domain may use a tunnel or a different public port.' : ''}</p></section>`;
  }
  async function open(id,key) {
    const project = state.services.find(s => s.id === id);
    const options = await api(`/services/${id}/ports?key=${encodeURIComponent(key)}`);
    showModal(modalHead('PORTS AND ADDRESSES',esc(project?.name || 'Project')) + `<p>Current listener: <strong>${esc(options.protocol.toUpperCase())} :${options.port}</strong></p><div class="notice ${options.current.available ? '' : 'warning'}">${options.current.available ? 'No conflicting process detected. A verified project listener belongs to this project.' : esc(options.current.conflicts.join(' '))}</div><p class="fine-print">${esc(options.warning)}</p>${options.running ? `<p class="notice warning">This project is running under Haven. Close this dialog and stop it before saving a port change.</p>` : ''}${options.modes.length ? `<form id="project-port-form"><label for="project-port-number">New local port</label><div class="inline"><input id="project-port-number" type="number" min="1" max="65535" required value="${options.suggestion || ''}"><button type="button" class="button small" id="project-port-suggest">Suggest available port</button></div><p class="fine-print">Suggestions are checked again when saved. Availability can change before startup.</p><label for="project-port-mode">Application port setting</label><select id="project-port-mode">${options.modes.map(mode => `<option value="${esc(mode.mode)}">${esc(mode.label)}</option>`).join('')}</select><div id="project-port-env"><label for="project-port-variable">Port environment variable</label><input id="project-port-variable" value="PORT" pattern="[A-Za-z_][A-Za-z0-9_]*"><p class="fine-print">Use the variable this application supports. Haven passes this explicit port override at startup; it takes precedence over the same variable in a conventional .env loader. Other configuration stays unchanged. Applications that ignore it need their own Startup settings.</p><label class="checkbox-row"><input id="project-port-supported" type="checkbox"> My application reads its listening port from this variable.</label></div><label class="checkbox-row"><input id="project-port-review" type="checkbox" required> I will update tunnel / proxy targets or router forwarding for the new local port.</label><p id="project-port-result" role="status"></p><div class="modal-actions"><button type="button" class="button" data-action="close">Cancel</button><button class="button primary" type="submit" ${options.running ? 'disabled' : ''}>Save port</button></div></form>` : '<p>Haven cannot safely identify a supported port setting for this launch command. Edit the application port and its matching monitored port in Startup settings.</p>'}`);
    const form = $('#project-port-form'); if (!form) return;
    if (options.unverified) $('#project-port-review').parentElement.append(' I checked the listed PID and it belongs to a different application.');
    const mode = $('#project-port-mode'), variable = $('#project-port-variable'), supported = $('#project-port-supported');
    const updateMode = () => { $('#project-port-env').hidden = mode.value !== 'env'; supported.required = mode.value === 'env'; variable.required = mode.value === 'env'; };
    mode.onchange = updateMode; updateMode();
    $('#project-port-suggest').onclick = async event => {
      const button = event.currentTarget; button.disabled = true;
      try {
        const fresh = await api(`/services/${id}/ports?key=${encodeURIComponent(key)}`);
        if (fresh.revision !== options.revision) throw new Error('Project settings changed. Reopen Ports and addresses.');
        if (!fresh.suggestion) throw new Error('No free port found nearby. Enter another port to check when saving.');
        $('#project-port-number').value = fresh.suggestion;
      } catch (error) { toast(error.message,true); } finally { if (button.isConnected) button.disabled = false; }
    };
    form.onsubmit = async event => {
      event.preventDefault(); event.stopImmediatePropagation();
      const submit = form.querySelector('[type="submit"]'); submit.disabled = true;
      try {
        const result = await api(`/services/${id}/ports`,'PUT',{key,revision:options.revision,port:Number($('#project-port-number').value),mode:mode.value,variable:variable.value,confirmedVariable:supported.checked,confirmedExternal:options.unverified === true && $('#project-port-review').checked});
        closeModal(); await window.refresh(); toast(result.message);
      } catch (error) { $('#project-port-result').textContent = error.message; } finally { if (submit.isConnected) submit.disabled = !!options.running; }
    };
  }
  document.addEventListener('click',async event => {
    const button = event.target.closest('[data-project-port]'); if (!button || button.disabled) return;
    button.disabled = true;
    try { await open(button.dataset.projectPort,button.dataset.portKey); } catch (error) { toast(error.message,true); } finally { if (button.isConnected) button.disabled = false; }
  });
  return {card,conflictAction};
})();

