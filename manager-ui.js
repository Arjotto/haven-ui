window.HavenManagerUI = (() => {
  let selectedTab = 'startup', mounting = 0;
  try { const saved = sessionStorage.getItem('haven-restart-settings-tab'); if (['startup','updates','notifications','monitoring','advanced'].includes(saved)) selectedTab = saved; sessionStorage.removeItem('haven-restart-settings-tab'); } catch {}
  const quote = value => `'${String(value).replace(/'/g,"''")}'`;
  const installer = action => `powershell.exe -NoProfile -ExecutionPolicy Bypass -File ${quote(state.root.replace(/[\\/]$/,'')+'\\scripts\\updater.ps1')} -Action ${action} -DataDirectory ${quote(state.dataDir)}`;
  const toggle = (id, title, description, checked = false, disabled = false) => `<div class="preference-row"><div><label for="${id}">${title}</label><p id="${id}-help">${description}</p></div><input class="preference-switch" id="${id}" type="checkbox" role="switch" aria-describedby="${id}-help" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}></div>`;
  const panel = (id, html) => `<div id="settings-${id}" role="tabpanel" aria-labelledby="settings-tab-${id}" ${selectedTab !== id ? 'hidden' : ''}>${html}</div>`;
  const WEBHOOK_LABELS = [
    ['crash', 'Unexpected crashes & restarts'],
    ['deploy', 'Website & bot Git deployments'],
    ['update', 'Game server updates'],
    ['backup', 'Backups & restores'],
    ['restart', 'Scheduled restarts'],
    ['threshold', 'CPU & memory threshold alerts'],
  ];
  // Raw updater phases become plain labels; the badge, task row and button reason all read from updater().
  const PHASES = { current:'Up to date', 'up-to-date':'Up to date', idle:'Up to date', ready:'Ready', checking:'Checking for updates', queued:'Update queued', 'update-found':'Update available', available:'Update available', downloading:'Downloading update', building:'Building update', installing:'Installing update', updating:'Updating', restarting:'Restarting', skipped:'Automatic update paused', paused:'Automatic update paused', failed:'Update failed', error:'Update failed', 'rolled-back':'Update rolled back' };
  const phaseLabel = phase => PHASES[phase] || (phase ? String(phase).charAt(0).toUpperCase() + String(phase).slice(1).replace(/[-_]+/g,' ') : 'Ready');
  function updater() {
    const update = state.managerUpdate || {}, installed = !!update.installed, task = update.scheduler || null;
    const taskText = !task ? '' : task.installed === false ? 'Missing' : task.state || (task.error ? `Unavailable · ${task.error}` : 'Not reported yet');
    const badge = !installed ? 'Setup needed' : task?.installed === false ? 'Updater task missing' : task?.state === 'Disabled' ? 'Updater task disabled' : task?.error && !task.state ? 'Updater task unavailable' : 'Updater installed';
    const m = update.maintenance, busy = m && typeof m === 'object' ? !!(m.active ?? Object.keys(m).length) : !!m;
    const reason = !state.serviceMode ? 'Run Stuurhut as a Windows service to update from here.' : !installed ? 'Install the updater first (see below).' : busy ? 'Wait for the current Stuurhut maintenance to finish.' : '';
    return { installed, task, taskText, badge, reason };
  }
  function settings() {
    const update = state.managerUpdate || {}, config = update.settings || {}, scan = state.settings?.storageScanMinutes ?? 5, upd = updater();
    const wh = state.webhooks || { configured: false, enabled: false, events: ['crash','deploy','backup','restart','threshold','update'] };
    const activeEvents = new Set(wh.events || []);
    const vaultLocked = !!state.integrations?.locked;
    return `<div class="settings-workspace"><div class="settings-tabs" role="tablist" aria-label="Settings categories">${[['startup','Startup & app'],['updates','Stuurhut updates'],['notifications','Notifications'],['monitoring','Monitoring'],['advanced','Advanced']].map(([id,name]) => `<button type="button" class="settings-tab ${selectedTab === id ? 'active' : ''}" id="settings-tab-${id}" role="tab" aria-controls="settings-${id}" aria-selected="${selectedTab === id}" tabindex="${selectedTab === id ? 0 : -1}" data-settings-tab="${id}">${name}</button>`).join('')}</div>
    ${panel('startup', `<section class="panel settings-panel"><div class="settings-section-heading"><div><h2>Windows startup</h2><p>Choose when Stuurhut runs and when its window opens.</p></div><span class="subtle-pill">${state.serviceMode ? 'Windows service' : 'After sign-in'}</span></div>${state.serviceMode ? `<div class="preference-row"><div><strong>Run before Windows sign-in</strong><p>The Windows service manages your enabled projects in the background.</p></div><span class="settings-enabled">Service running</span></div>` : toggle('pref-background','Run Stuurhut after sign-in','Starts Stuurhut in the background when this Windows account signs in.',false,true)}${toggle('pref-window','Open app after sign-in','Opens the Stuurhut window. Closing it leaves your projects running.',false,true)}<p class="fine-print" id="startup-feedback" role="status">Reading startup preferences…</p><details><summary>Service setup & old launchers</summary><p>Use a Windows service to run projects before anyone signs in. Each project has its own startup setting.</p><button class="button" data-action="service-setup">Service setup</button><div id="startup-items" class="startup-items"></div></details></section><section class="panel settings-panel"><h2>Windows app</h2><div class="preference-row"><div><strong>Desktop & Start menu shortcuts</strong><p>Shortcuts do not change the startup settings.</p></div><button class="button" data-manager-action="desktop-install">Install shortcuts</button></div><p id="desktop-install-status" class="fine-print" role="status"></p></section>`)}
    ${panel('updates', `<section class="panel settings-panel"><div class="settings-section-heading"><div><h2>Stuurhut updates</h2><p>Update Stuurhut itself. Website and game updates are in Updates & backups.</p></div><span id="updater-install-status" class="subtle-pill">${esc(upd.badge)}</span></div>${toggle('pref-updates','Automatic Stuurhut updates','Install new commits from the saved branch. Stuurhut restarts briefly and running projects keep running.',!!config.automatic)}<p class="fine-print">${update.installed && state.serviceMode ? 'Automatic checks use the Windows updater task. Its status and timing are shown below.' : 'To turn on automatic checks, install the updater and run Stuurhut as a Windows service.'}</p><form id="manager-update-editor"><div class="form-grid"><div class="full"><label for="manager-repository">Trusted GitHub repository</label><input id="manager-repository" name="repository" type="url" value="${esc(config.repository || 'https://github.com/knetto/custom_server_dashboard')}" required></div><div><label for="manager-branch">Deployment branch</label><input id="manager-branch" name="branch" value="${esc(config.branch || 'main')}" required></div><div><label for="manager-interval">Check interval (minutes)</label><input id="manager-interval" name="intervalMinutes" type="number" min="5" max="1440" value="${esc(config.intervalMinutes || 5)}" required></div></div><div class="settings-form-actions"><button class="button primary" type="submit">Save update settings</button></div></form><div id="manager-update-status" role="status"></div><div class="settings-form-actions"><button class="button" data-manager-action="refresh">Refresh status</button><button class="button" data-manager-action="update" aria-describedby="manager-update-reason" ${upd.reason ? 'disabled' : ''}>Check & update now</button><p class="fine-print manager-update-reason" id="manager-update-reason" ${upd.reason ? '' : 'hidden'}>${esc(upd.reason)}</p></div><details ${!update.installed ? 'open' : ''}><summary>Install the updater</summary><p>Install Git, save your branch above, then run this command in administrator PowerShell using the same Windows account as the Stuurhut service.</p><pre>${esc(installer('Install'))}</pre><p class="fine-print">To ship an update, push commits to GitHub. Updates run code from the repository and keep the data directory.</p></details></section>`)}
    ${panel('notifications', window.HavenPushUI ? window.HavenPushUI.renderSettingsPanel() : '')}
    ${panel('monitoring', `<section class="panel settings-panel"><h2>Monitoring</h2><p>Shorter intervals give fresher numbers but put more load on this computer.</p>${toggle('pref-storage','Automatic storage scans','Measure project folders, including dependencies and game files.',scan > 0)}<form id="monitoring-editor"><div class="form-grid"><div><label for="storage-interval">Storage scan interval (minutes)</label><input id="storage-interval" type="number" min="5" max="1440" value="${scan || 15}" ${scan === 0 ? 'disabled' : ''}></div><div><label for="telemetry-interval">Resource refresh interval (seconds)</label><input id="telemetry-interval" type="number" min="5" max="60" value="${state.settings?.telemetrySeconds || 5}"></div></div><div class="settings-form-actions"><button type="submit" class="button primary">Save monitoring settings</button><button type="button" class="button" data-action="scan-storage">Scan storage now</button></div></form></section>
    <section class="panel settings-panel"><div class="settings-section-heading"><div><h2>Discord &amp; HTTPS webhook alerts</h2><p>Post an alert to a webhook when a selected event happens.</p></div><span class="subtle-pill">${wh.configured ? (wh.enabled ? 'Enabled' : 'Saved · paused') : 'Not configured'}</span></div><form id="webhook-editor"><div class="form-grid"><div class="full"><label for="webhook-url">Discord or HTTPS webhook URL ${wh.configured ? '(leave blank to keep saved URL)' : ''}</label><input id="webhook-url" name="url" type="url" placeholder="${wh.configured ? 'https://discord.com/api/webhooks/••••••••' : 'https://discord.com/api/webhooks/...'}" autocomplete="off"></div></div><div class="preference-row"><div><label for="webhook-enabled">Enable webhook notifications</label><p>Discord webhooks get color-coded embeds.</p></div><input class="preference-switch" id="webhook-enabled" name="enabled" type="checkbox" role="switch" ${wh.enabled ? 'checked' : ''}></div><div class="form-grid" role="group" aria-label="Webhook events" aria-describedby="webhook-events-error">${WEBHOOK_LABELS.map(([key, label]) => `<label class="setup-check"><input type="checkbox" name="whEvent" value="${key}" ${activeEvents.has(key) ? 'checked' : ''}><span>${label}</span></label>`).join('')}</div><p class="field-error-note" id="webhook-events-error" role="alert" hidden>Choose at least one event, or turn webhook notifications off.</p><div class="settings-form-actions"><button type="submit" class="button primary">Save webhook</button>${wh.configured ? `<button type="button" class="button" data-manager-action="webhook-test">Send test alert</button><button type="button" class="button danger" data-manager-action="webhook-delete">Remove webhook</button>` : ''}</div></form></section>`)}
    ${panel('advanced', `${vaultLocked ? `<section class="panel settings-panel"><div class="notice warning" role="alert"><strong>Encrypted credential vault is locked</strong><p>${esc(state.integrations.error || 'Existing DPAPI credentials could not be decrypted under the current Windows account.')} Stuurhut will not overwrite <code>secrets.dpapi</code>, so saved tokens are not lost if Stuurhut was started under the wrong Windows account.</p></div></section>` : ''}<section class="panel settings-panel"><div class="settings-section-heading"><div><h2>Local dashboard password</h2><p>Require a password to open Stuurhut in a local browser.</p></div><span class="subtle-pill">${state.localPasswordEnabled ? 'Password required' : 'Off'}</span></div><form id="local-password-editor"><div class="form-grid">${state.localPasswordEnabled ? `<div><label for="local-current-password">Current password</label><input id="local-current-password" name="currentPassword" type="password" required autocomplete="current-password"></div>` : ''}<div><label for="local-new-password">${state.localPasswordEnabled ? 'New password (leave blank to disable)' : 'New password (at least 8 characters)'}</label><input id="local-new-password" name="password" type="password" minlength="8" ${state.localPasswordEnabled ? '' : 'required'} autocomplete="new-password"></div></div><div class="settings-form-actions"><button type="submit" class="button primary">${state.localPasswordEnabled ? 'Update or disable password' : 'Enable local password'}</button>${state.localPasswordEnabled ? `<button type="button" class="button" data-manager-action="lock-session">Lock this browser</button>` : ''}</div></form></section><section class="panel settings-panel"><h2>Local data & diagnostics</h2><dl><dt>Data directory</dt><dd><code>${esc(state.dataDir)}</code></dd><dt>Application directory</dt><dd><code>${esc(state.root)}</code></dd><dt>Logs</dt><dd>Rotate at 10 MB per project. One previous log is kept.</dd><dt>Credentials</dt><dd>Encrypted for this Windows account and computer. Reconnect accounts after moving to another computer.</dd></dl><div class="settings-form-actions"><button class="button" data-action="ops-profiles">Supported project types</button><a class="button" href="/setup-guide.md" target="_blank" rel="noopener">Server setup guide</a></div><details><summary>Updater recovery & removal</summary><p>Review logs before recovery. These commands keep project data.</p><pre>${esc(installer('Recover')+'\n\n'+installer('Remove'))}</pre></details></section>`)}</div>`;
  }
  function showTab(tab, focus = false) {
    selectedTab = tab;
    document.querySelectorAll('[data-settings-tab]').forEach(button => {
      const selected = button.dataset.settingsTab === tab;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-selected',String(selected));
      button.tabIndex = selected ? 0 : -1;
      document.getElementById(`settings-${button.dataset.settingsTab}`).hidden = !selected;
      if (selected && focus) button.focus();
    });
  }
  function refresh() {
    const el = $('#manager-update-status'); if (!el) return;
    const upd = updater(), task = upd.task, reasonEl = $('#manager-update-reason');
    $('#updater-install-status').textContent = upd.badge;
    $('[data-manager-action="update"]').disabled = !!upd.reason;
    if (reasonEl) { reasonEl.textContent = upd.reason; reasonEl.hidden = !upd.reason; }
    const info = state.managerUpdate?.status, health=state.managerUpdate?.health;
    const time = value => value ? esc(new Date(value).toLocaleString('en-GB')) : 'Not recorded';
    el.innerHTML = `${health ? `<div class="notice warning" role="alert"><strong>${esc(health.title)}</strong><p>${esc(health.message)}</p></div>` : ''}${info ? `<div class="notice"><strong>${esc(phaseLabel(info.phase || info.state))}</strong><p>${esc(info.message)}</p>${info.failure?.message ? `<p><strong>Original failure:</strong> ${esc(info.failure.message)}</p>` : ''}${info.agentRefreshError ? `<p>Updater refresh failed: ${esc(info.agentRefreshError)}</p>` : ''}${info.currentSha ? `<code>${esc(info.currentSha.slice(0,12))}</code>` : ''}</div>` : '<p class="fine-print">No update checks yet.</p>'}<dl><dt>Last update check</dt><dd>${time(info?.lastCheck)}</dd>${task ? `<dt>Updater task</dt><dd>${esc(upd.taskText)}</dd><dt>Last task run</dt><dd>${time(task.lastRun)}</dd><dt>Next task run</dt><dd>${time(task.nextRun)}</dd>${task.lastResult !== null && task.lastResult !== undefined ? `<dt>Last task result</dt><dd><code>0x${(Number(task.lastResult)>>>0).toString(16).toUpperCase().padStart(8,'0')}</code></dd>` : ''}` : ''}</dl>`;
  }
  async function mounted() {
    // Settings tabs are appended to the heading after the help button; put the button back at the end, as on other pages.
    const head = $('.page-heading'), tools = head?.querySelector(':scope > .heading-tools'), tabs = head?.querySelector(':scope > .settings-tabs');
    if (tools && tabs && tabs.nextElementSibling !== tools) head.insertBefore(tabs, tools);
    refresh(); const sequence = ++mounting;
    try {
      const raw = await api('/startup'), entries = Array.isArray(raw) ? raw : Array.isArray(raw?.entries) ? raw.entries : []; if (sequence !== mounting || !$('#pref-window')) return;
      $('#pref-window').checked = entries.some(e => e.kind === 'window' || e.name === 'Haven Dashboard.lnk'); $('#pref-window').disabled = false;
      const background = $('#pref-background'); if (background) { background.checked = entries.some(e => e.kind === 'background' || e.name === 'Haven Server Manager.lnk'); background.disabled = false; }
      $('#startup-feedback').textContent = 'Startup switches save immediately for the Windows account running Stuurhut.';
      $('#startup-items').innerHTML = entries.map(e => `<div><strong>${esc(e.name)}</strong><code>${esc(e.target)}</code></div>`).join('') || '<p>No Startup shortcuts found. Services and scheduled tasks are not listed here.</p>';
    } catch (error) { if ($('#startup-feedback')) $('#startup-feedback').textContent = error.message; }
  }
  // Names the first invalid field so a failed save says what to fix.
  function invalidField(form) {
    if (form.checkValidity()) return '';
    const bad = form.querySelector(':invalid'), label = bad && form.querySelector(`label[for="${bad.id}"]`)?.textContent.trim();
    form.reportValidity();
    return `${label || 'A field'}: ${bad?.validationMessage || 'check this value.'}`;
  }
  // Also saves the automatic-updates switch on the Stuurhut project page (saveAutomatic), where this form isn't shown.
  async function saveUpdates(toggleOnly = false, automatic = $('#pref-updates').checked) {
    const form = $('#manager-update-editor'), saved = state.managerUpdate?.settings || {};
    // The switch saves on its own with the stored settings, so an unsaved edit elsewhere in the form cannot block it.
    const values = toggleOnly && saved.repository && saved.branch && saved.intervalMinutes ? { repository:saved.repository, branch:saved.branch, intervalMinutes:saved.intervalMinutes } : null;
    // Without the form (the switch on the Stuurhut project page) the stored settings are sent as they are.
    if (!values && !form) { await api('/manager-update','PUT',{...saved,automatic}); await window.refresh(); refresh(); return; }
    if (!values) { const problem = invalidField(form); if (problem) throw new Error(`Fix ${problem}`); }
    const body = values || Object.fromEntries(new FormData(form));
    await api('/manager-update','PUT',{...body,intervalMinutes:Number(body.intervalMinutes),automatic}); await window.refresh(); refresh();
  }
  // The one "update now" confirmation, also used on the Stuurhut project page.
  function confirmUpdate() {
    const branch = state.managerUpdate?.settings?.branch || 'the saved branch';
    confirmDialog('Update Stuurhut from GitHub?', state.preview ? 'Run a simulated update check. Stuurhut will keep running.' : `Install a newer commit from ${branch}. Stuurhut restarts briefly. Projects keep running with the current updater. An older updater may restart them.`, async () => {
      await api('/manager-update/check', 'POST', {}); closeModal(); await window.refresh();
      toast(state.preview ? 'Demo check complete.' : 'Update queued. Stuurhut will reconnect.');
    });
  }
  async function saveMonitoring() {
    const problem = invalidField($('#monitoring-editor')); if (problem) throw new Error(`Fix ${problem}`);
    await api('/settings','PUT',{storageScanMinutes:$('#pref-storage').checked ? Number($('#storage-interval').value) : 0,telemetrySeconds:Number($('#telemetry-interval').value)}); await window.refresh();
  }
  document.addEventListener('change', async event => {
    const input = event.target; if (!['pref-background','pref-window','pref-updates','pref-storage'].includes(input.id)) return;
    const previous = !input.checked; input.disabled = true;
    try {
      if (input.id === 'pref-background' || input.id === 'pref-window') { await api(input.id === 'pref-window' ? '/window-startup' : '/startup','POST',{enabled:input.checked}); await mounted(); }
      if (input.id === 'pref-updates') await saveUpdates(true);
      if (input.id === 'pref-storage') { await saveMonitoring(); if ($('#storage-interval')) $('#storage-interval').disabled = !input.checked; }
      toast('Preference saved.');
    } catch (error) { input.checked = previous; if (input.id === 'pref-storage') $('#storage-interval').disabled = !previous; toast(error.message,true); }
    finally { if (input.isConnected) input.disabled = false; }
  });
  document.addEventListener('input', event => {
    if (event.target.id === 'webhook-url') event.target.setCustomValidity('');
    if (event.target.name === 'whEvent' || event.target.id === 'webhook-enabled') { const err = $('#webhook-events-error'); if (err && (event.target.checked || event.target.id === 'webhook-enabled')) err.hidden = true; }
  });
  document.addEventListener('keydown', event => {
    const current = event.target.closest('[data-settings-tab]'); if (!current || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    const tabs = [...document.querySelectorAll('[data-settings-tab]')], index = tabs.indexOf(current), next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length-1 : (index+(event.key==='ArrowRight'?1:tabs.length-1))%tabs.length;
    event.preventDefault(); showTab(tabs[next].dataset.settingsTab,true);
  });
  document.addEventListener('click', async event => {
    const tab = event.target.closest('[data-settings-tab]'); if (tab) return showTab(tab.dataset.settingsTab);
    const button = event.target.closest('[data-manager-action]'); if (!button || button.disabled) return; const action = button.dataset.managerAction;
    if (action === 'update') return confirmUpdate();
    if (action === 'webhook-delete') return confirmDialog('Remove webhook?', 'Stops webhook alerts and deletes the saved URL.', async () => { await api('/webhooks', 'DELETE'); closeModal(); await window.refresh(); render(); toast('Webhook removed.'); }, true);
    button.disabled = true;
    try {
      if (action === 'desktop-install') { await api('/desktop/install','POST',{startup:false}); $('#desktop-install-status').textContent = 'Shortcuts installed. Open Stuurhut from your desktop or Start menu.'; }
      if (action === 'refresh') { await window.refresh(); refresh(); }
      if (action === 'webhook-test') { await api('/webhooks/test', 'POST', {}); toast('Test alert sent.'); }
      if (action === 'lock-session') { await api('/auth/logout', 'POST', {}); window.HavenServerTools?.promptUnlock('Session locked. Enter your local dashboard password to continue.'); }
    }
    catch (error) { toast(error.message,true); } finally { if (button.isConnected) button.disabled = false; }
  });
  document.addEventListener('submit',async event => {
    const form = event.target; if (!['manager-update-editor','monitoring-editor','webhook-editor','local-password-editor'].includes(form.id)) return;
    event.preventDefault(); const button = form.querySelector('[type="submit"]'); if (button.disabled) return; button.disabled = true;
    try {
      if (form.id === 'manager-update-editor') { await saveUpdates(); toast('Stuurhut update settings saved.'); }
      else if (form.id === 'monitoring-editor') { await saveMonitoring(); toast('Monitoring settings saved.'); }
      else if (form.id === 'webhook-editor') {
        const urlField = $('#webhook-url'), url = urlField.value.trim();
        const enabled = $('#webhook-enabled').checked;
        const events = [...form.querySelectorAll('input[name="whEvent"]:checked')].map(el => el.value);
        // Enabled alerts need somewhere to go and something to send; only HTTPS is accepted, as the label says.
        urlField.setCustomValidity(url && !/^https:\/\/[^\s/]+\.[^\s]+/i.test(url) ? 'Enter an https:// webhook URL, such as https://discord.com/api/webhooks/…' : enabled && !url && !state.webhooks?.configured ? 'Enter a webhook URL to turn alerts on.' : '');
        if (!urlField.reportValidity()) return;
        const eventsError = $('#webhook-events-error'), noEvents = enabled && !events.length;
        eventsError.hidden = !noEvents;
        if (noEvents) return form.querySelector('input[name="whEvent"]').focus();
        await api('/webhooks', 'PUT', { ...(url ? { url } : {}), enabled, events });
        await window.refresh(); render();
        toast('Webhook settings saved.');
      } else if (form.id === 'local-password-editor') {
        const currentPassword = $('#local-current-password')?.value || '';
        const password = $('#local-new-password')?.value || '';
        await api('/auth/password', 'PUT', { currentPassword, password, enabled: Boolean(password) });
        await window.refresh(); render();
        toast(password ? 'Local dashboard password updated.' : 'Local dashboard password disabled.');
      }
    }
    catch (error) { toast(error.message,true); } finally { if (button.isConnected) button.disabled = false; }
  });
  return {settings,mounted,refresh,showTab,selectedTab:() => selectedTab,confirmUpdate,saveAutomatic:automatic => saveUpdates(true, automatic)};
})();

