window.HavenProjectPorts = (() => {
  const labels = {owned:'Started by Stuurhut',external:'Another program uses this port',mixed:'Shared with another program',idle:'Not listening',unknown:'Not checked yet',unverified:'Responds · owner unverified'};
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
  // A bot that listens (or something answers on its port) needs the full port card; other bots only connect outbound.
  const inbound = entries => entries.some(e => e.local?.length || ['external','mixed','unverified'].includes(e.status));
  const tones = {owned:'success',external:'danger',mixed:'danger',idle:'neutral',unknown:'neutral',unverified:'warning'};
  function card(project, publishStatus = '') {
    if (project.type === 'bot' && !endpoints(project).length) return '<p class="bento-muted">This bot only connects outbound, so it needs no public address or port. Check the console to confirm it is connected.</p>';
    if (project.cloudflareTunnel) return '';
    const ip = state.system.publicIp ? (state.system.publicIp.includes(':') ? `[${state.system.publicIp}]` : state.system.publicIp) : '';
    const entries = project.self ? [{key:'haven',name:'Stuurhut',port:project.port,protocol:'tcp',configured:false,status:'owned',loopback:true,local:[`127.0.0.1:${project.port}`],lan:[],publicAddress:ip ? `${ip}:${project.port}` : '',pids:[]}] : endpoints(project);
    const components = project.components || [];
    const nameOf = entry => entry.name || components.find(c => (c.componentId || c.id) === entry.key)?.label || '';
    const localText = entry => entry.local?.length ? entry.local.map(value => `<code>${esc(value)}</code>`).join(' ')
      : entry.status === 'owned' ? `Yes, on port ${esc(entry.port)}`
      : entry.status === 'unverified' ? 'Responds, owner not verified'
      : entry.status === 'unknown' ? '<span class="port-muted">Not checked yet</span>'
      : '<span class="port-muted">Not listening</span>';
    const publicText = entry => entry.publicAddress ? `<code>${esc(entry.publicAddress)}</code>` : ip ? `<code>${esc(`${ip}:${entry.port}`)}</code>` : `<span class="port-muted">${state.system.publicIpError ? 'Not available' : 'Looking up…'}</span>`;
    const portCard = entry => {
      const title = [nameOf(entry), `${String(entry.protocol || 'tcp').toUpperCase()} :${entry.port}`].filter(Boolean).join(' · ');
      const tone = tones[entry.status] || 'neutral';
      const action = entry.configured ? `<button type="button" class="text-button" data-project-port="${esc(project.id)}" data-port-key="${esc(entry.key)}" ${project.busy ? 'disabled' : ''}>${['external','mixed'].includes(entry.status) ? 'Resolve port conflict' : 'Change port'}</button>` : project.self ? '' : `<small class="port-kind">${entry.required ? 'Required game port' : 'Extra port seen while running'}</small>`;
      return `<div class="project-port ${['external','mixed'].includes(entry.status) ? 'port-conflict' : ''}"><div class="project-port-heading"><strong>${esc(title)}</strong><span class="ui-pill tone-${tone}">${esc(labels[entry.status] || labels.unknown)}${entry.pids?.length ? ` · PID ${esc(entry.pids.join(', '))}` : ''}</span></div><dl><div><dt>Listening locally${entry.loopback ? ' (this computer only)' : ''}</dt><dd>${localText(entry)}</dd></div>${entry.lan?.length ? `<div><dt>LAN address</dt><dd>${entry.lan.map(value => `<code>${esc(value)}</code>`).join(' ')}</dd></div>` : ''}<div><dt>Public address</dt><dd>${publicText(entry)}</dd></div></dl>${action ? `<div class="project-port-foot">${action}</div>` : ''}</div>`;
    };
    const note = `<details class="ports-note"><summary>${icon('info')}About these addresses</summary><p class="fine-print">LAN and public addresses are shown with the local port. Whether they can be reached depends on the listener binding, firewall and router forwarding.${entries.some(e => e.loopback) ? ' Loopback listeners accept connections only on this computer.' : ''}${project.domain ? ' Your domain may use a tunnel or a different public port.' : ''}</p></details>`;
    const firewall = !project.self && entries.length ? `<button type="button" class="button small" data-action="firewall-check" data-id="${esc(project.id)}">${icon('shield')}Check firewall</button>` : '';
    const footer = `<div class="ports-footer">${publishStatus || ''}${note}${firewall ? `<span class="ports-footer-spacer"></span>${firewall}` : ''}</div>`;
    const body = `${entries.length ? `<div class="project-port-grid">${entries.map(portCard).join('')}</div>` : '<p class="bento-muted">No listening port configured. Add one in Startup settings.</p>'}${footer}`;
    const label = `aria-label="Addresses and ports for ${esc(project.name)}"`;
    // Outbound bots need no inbound port: one plain line, with the port details behind Advanced.
    if (project.type === 'bot' && !inbound(entries)) return `<section class="project-ports ports-outbound" ${label}><p class="ports-outbound-line">${icon('check')}<span>No inbound port needed. This bot only connects outbound.</span></p><details class="ports-advanced"><summary>Advanced</summary>${body}</details></section>`;
    return `<section class="project-ports" ${label}>${body}</section>`;
  }
  async function open(id,key) {
    const project = state.services.find(s => s.id === id);
    const options = await api(`/services/${id}/ports?key=${encodeURIComponent(key)}`) || {};
    // Guard against an incomplete answer: show what is known instead of failing on a missing field.
    const current = options.current || {}, conflicts = Array.isArray(current.conflicts) ? current.conflicts.filter(Boolean) : [];
    options.modes = Array.isArray(options.modes) ? options.modes : [];
    const check = current.available === true ? ['', 'No conflicting process detected.'] : conflicts.length ? ['warning', conflicts.join(' ')] : ['warning', current.available === false ? 'Another process may be using this port.' : 'Stuurhut could not check this port for conflicts. Try again in a moment.'];
    showModal(modalHead('PORTS AND ADDRESSES',esc(project?.name || 'Project')) + `${options.port ? `<p>Current listener: <strong>${esc(String(options.protocol || 'tcp').toUpperCase())} :${esc(options.port)}</strong></p>` : ''}<div class="notice ${check[0]}">${esc(check[1])}</div>${options.warning ? `<p class="fine-print">${esc(options.warning)}</p>` : ''}${options.running ? `<p class="notice warning">This project is running. Close this dialog and stop it before changing the port.</p>` : ''}${options.modes.length ? `<form id="project-port-form"><label for="project-port-number">New local port</label><div class="inline"><input id="project-port-number" type="number" min="1" max="65535" required value="${esc(options.suggestion || '')}"><button type="button" class="button small" id="project-port-suggest">Suggest a free port</button></div><p class="fine-print">Suggestions are checked again when saved. Availability can change before startup.</p><label for="project-port-mode">Application port setting</label><select id="project-port-mode">${options.modes.map(mode => `<option value="${esc(mode.mode)}">${esc(mode.label)}</option>`).join('')}</select><div id="project-port-env"><label for="project-port-variable">Port environment variable</label><input id="project-port-variable" value="PORT" pattern="[A-Za-z_][A-Za-z0-9_]*"><p class="fine-print">Use the variable this application reads its port from. Stuurhut sets it at startup, and it overrides the same variable in a .env file. Nothing else changes. If the application ignores the variable, change its port in Startup settings.</p><label class="checkbox-row"><input id="project-port-supported" type="checkbox"> My application reads its listening port from this variable.</label></div><label class="checkbox-row"><input id="project-port-review" type="checkbox" required> I will update tunnel / proxy targets or router forwarding for the new local port.</label><p id="project-port-result" role="status"></p><div class="modal-actions"><button type="button" class="button" data-action="close">Cancel</button><button class="button primary" type="submit" ${options.running ? 'disabled' : ''}>Save port</button></div></form>` : '<p>Stuurhut cannot tell how this launch command sets its port. Change the application port and the matching monitored port in Startup settings.</p>'}`);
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
        if (!fresh.suggestion) throw new Error('No free port found nearby. Enter a port yourself. It is checked when you save.');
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
    try { await open(button.dataset.projectPort,button.dataset.portKey); } catch (error) { toast(error instanceof TypeError ? 'Could not open the port settings. Reload the page and try again.' : error.message,true); } finally { if (button.isConnected) button.disabled = false; }
  });
  return {card,conflictAction,inbound};
})();

