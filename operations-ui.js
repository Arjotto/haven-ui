window.HavenOperationsUI = (() => {
  let network = null, lastEvent = localStorage.getItem('haven-last-alert') || '', firstRefresh = true;
  let inputSequence = 0, pendingTasks = [], alertNote = null;
  // Panels the user closed while they needed attention stay closed until the attention clears.
  const collapsed = new Set();
  // Local "queued" rows bridge the gap between Confirm and the first job the backend reports.
  const withPending = (list = []) => {
    pendingTasks = pendingTasks.filter(p => Date.now() - p.at < 120000 && !list.some(j => j.kind === p.kind && j.serviceId === p.serviceId && j.at >= p.at - 5000));
    return [...pendingTasks,...list].sort((a,b) => b.at - a.at);
  };
  const seenUpdateErrors = new Map();
  const input = (name,label,value = '',type = 'text',attrs = '') => { const id = `ops-${name}-${inputSequence++}`; return `<div><label for="${id}">${label}</label><input id="${id}" name="${name}" type="${type}" value="${esc(value)}" ${attrs}></div>`; };
  // Shared constraints for the routing and tunnel forms; the pattern stays valid under the browser's v-flag RegExp.
  const HOST = `required pattern="([a-zA-Z0-9]([a-zA-Z0-9\\-]*[a-zA-Z0-9])?\\.)+[a-zA-Z]{2,63}" data-host-field spellcheck="false" autocomplete="off" placeholder="app.example.com"`, PORT = 'required min="1" max="65535" step="1" inputmode="numeric"';
  const asList = value => Array.isArray(value) ? value : [];
  const area = (name,label,value,rows = 3) => `<div class="full"><label for="ops-${name}">${label}</label><textarea id="ops-${name}" name="${name}" rows="${rows}" spellcheck="false">${esc(typeof value === 'string' ? value : JSON.stringify(value,null,2))}</textarea></div>`;
  const button = (action,label,id = '',cls = '',disabled = false) => `<button class="button small ${cls}" data-action="${action}" data-id="${id}" ${disabled ? 'disabled' : ''}>${label}</button>`;
  const updateStages = {queued:'Update queued',checking:'Checking GitHub',downloading:'Downloading update',building:'Building release',backup:'Saving app data',stopping:'Stopping website',starting:'Starting new release',readiness:'Checking readiness',rollback:'Restoring previous release',complete:'Update complete',current:'Up to date',error:'Update failed'};
  function configurationSummary(s) {
    const deploy = s.automation?.deploy || {}, files = Object.entries(deploy.sharedFiles || {});
    const directories = Object.entries(deploy.sharedDirectories || {});
    const explicit = [];
    for (const command of [s,...(s.processes || []),...(s.setup || [])]) {
      const args = command.args || [];
      for (let i = 0; i < args.length; i++) {
        const match = args[i].match(/^(?:--env-file(?:-if-exists)?|dotenv_config_path)(?:=(.*))?$/);
        if (match) { const file = match[1] ?? args[++i]; if (file) explicit.push(file); }
      }
      if (command.env?.DOTENV_CONFIG_PATH) explicit.push(command.env.DOTENV_CONFIG_PATH);
    }
    return `<div class="configuration-summary"><p class="fine-print">Configuration folder: <code>${esc(deploy.configurationRoot || 'Not recorded yet. Select the original project folder when migrating an existing release.')}</code></p>${files.length ? `<p class="fine-print">Required configuration files (contents are hidden):</p><div class="data-summary-list">${files.map(([destination,source]) => `<div><code>${esc(destination)}</code><span>from <code>${esc(source)}</code></span></div>`).join('')}</div>` : '<p class="fine-print">No shared configuration files recorded yet. Stuurhut checks the configuration folder before each build and start.</p>'}${directories.length ? `<p class="fine-print">Shared app data folders (backed up before updates):</p><div class="data-summary-list">${directories.map(([destination,source]) => `<div><code>${esc(destination)}</code><span>from <code>${esc(source)}</code></span></div>`).join('')}</div>` : ''}${explicit.length ? `<p class="fine-print">Environment files set at startup: ${[...new Set(explicit)].map(file => `<code>${esc(file)}</code>`).join(', ')}</p>` : ''}</div>`;
  }
  const pendingSettings = s => state.operations?.updateSettings?.[s.id] || s.pendingUpdateSettings;
  function manualUpdateReason(s) {
    if (!s.automation?.deploy?.repository) return 'Save a GitHub repository first.';
    if (state.operations?.blocked?.includes(s.id)) return 'Recover the interrupted task before updating.';
    if (pendingSettings(s)) return 'Wait for saved update settings to apply, or resolve their setup error.';
    if (s.busy || projectActivity(s)?.active || state.operations?.jobs?.some(j => j.serviceId === s.id && ['queued','running'].includes(j.state))) return 'Wait for the current task to finish.';
    if (!['running','stopped'].includes(s.state)) return 'The project must be fully running under Stuurhut or stopped before updating.';
    if (setupIssues(s).length) return 'Finish update setup first.';
    return '';
  }
  function updateNowButton(s) {
    if (s.self || s.id === 'haven' || s.cloudflareTunnel || !['website','custom','bot'].includes(s.type)) return '';
    const reason = manualUpdateReason(s);
    return `<button type="button" class="button small" data-website-update-now data-action="ops-deploy" data-id="${s.id}" aria-label="Update now for ${esc(s.name)}" title="${esc(reason || 'Check the saved branch and install a new commit now')}" ${reason ? 'disabled' : ''}>${icon('restart')}Update now</button>`;
  }
  function syncManualUpdate(form) {
    const s = state.services.find(s => s.id === form.dataset.id), button = form.querySelector('[data-website-update-now]');
    if (!s || !button) return;
    const saved = s.automation?.deploy || {};
    const dirty = form.elements.repository.value.trim() !== (saved.repository || '') || Number(form.elements.intervalMinutes.value) !== (saved.intervalMinutes || 10) || form.elements.enabled.checked !== !!saved.enabled;
    const reason = dirty ? 'Save update settings first.' : manualUpdateReason(s);
    button.disabled = !!reason; button.title = reason || 'Check the saved branch and install a new commit now';
  }
  const settingsMessage = s => {
    const pending = pendingSettings(s);
    return !pending ? '' : pending.state === 'error' ? `Update settings need attention: ${pending.message}` : pending.state === 'applying' ? 'Applying update settings…' : state.operations?.blocked?.includes(s.id) ? 'Settings saved. They apply once project recovery is complete.' : 'Settings saved. They apply when the current task finishes.';
  };
  function setupIssues(s) {
    if (s.demoRepository || isGame(s)) return [];
    const pending = pendingSettings(s);
    if (pending) return pending.state === 'error' ? pending.issues || [pending.message] : [];
    if (Array.isArray(s.updateSetupIssues)) return s.updateSetupIssues;
    return state.operations?.checks?.[s.id]?.issues || state.operations?.jobs?.find(j => j.serviceId === s.id && j.code === 'UPDATE_SETUP_REQUIRED')?.issues || [];
  }
  function hasUpdateError(s) {
    if (pendingSettings(s)?.state === 'error') return true;
    const ops = state.operations || {}, check = ops.checks?.[s.id];
    const jobs = (ops.jobs || []).filter(j => j.serviceId === s.id && ['deploy','gameUpdate','rollback'].includes(j.kind)).sort((a,b) => b.at - a.at);
    const latest = jobs.find(j => ['queued','running'].includes(j.state)) || jobs[0];
    const useJob = latest && (['queued','running'].includes(latest.state) || check?.jobId === latest.id || !check || (latest.updatedAt || latest.finishedAt || latest.at) >= (check.checkedAt || 0));
    return !!ops.blocked?.includes(s.id) || (useJob ? ['error','interrupted'].includes(latest.state) : ['error','setup-required'].includes(check?.state)) || !!s.automation?.deploy?.enabled && setupIssues(s).length > 0;
  }
  function commitInfo(s) {
    if (isGame(s)) return '';
    const release = state.operations?.deployments?.[s.id];
    const version = s.codeVersion?.commit ? s.codeVersion : release?.sha ? {commit:release.sha,committedAt:release.committedAt,source:'deployment'} : null;
    if (!/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/i.test(version?.commit || '')) return '<p class="project-commit unknown">Commit unavailable</p>';
    const timestamp = Date.parse(version.committedAt), seconds = Math.max(0,((state.build?.serverTime || Date.now()) - timestamp) / 1000);
    const units = [[86400,'day'],[3600,'hour'],[60,'minute']], unit = units.find(([size]) => seconds >= size);
    const amount = unit ? Math.floor(seconds / unit[0]) : 0;
    const age = Number.isFinite(timestamp) ? unit ? `committed ${amount} ${unit[1]}${amount === 1 ? '' : 's'} ago` : 'committed just now' : 'Commit date unavailable';
    const label = version.source === 'launch' && s.state !== 'stopped' ? 'Running commit' : version.source === 'checkout' ? s.state === 'stopped' ? 'Prepared commit' : 'Checkout commit' : 'Deployed commit';
    const title = `${version.commit}${Number.isFinite(timestamp) ? `\nCommitted ${new Date(timestamp).toLocaleString('en-GB')}` : ''}${version.subject ? `\n${version.subject}` : ''}`;
    return `<p class="project-commit" title="${esc(title)}" aria-label="${esc(s.name)} code version"><span>${label}</span><code>${esc(version.commit.slice(0,7))}</code>${Number.isFinite(timestamp) ? `<time datetime="${esc(version.committedAt)}">${esc(age)}</time>` : `<span>${age}</span>`}${s.demoRepository ? '<span class="update-demo-label">Sample</span>' : ''}</p>`;
  }
  function updateStatus(s, detailed = false, attentionOnly = false) {
    const ops = state.operations || {}, deploy = s.automation?.deploy || {}, check = ops.checks?.[s.id];
    const jobs = (ops.jobs || []).filter(j => j.serviceId === s.id && ['deploy','gameUpdate','rollback'].includes(j.kind)).sort((a,b) => b.at - a.at);
    const active = jobs.find(j => ['queued','running'].includes(j.state)), latest = active || jobs[0];
    const job = latest && (active || check?.jobId === latest.id || !check || (latest.updatedAt || latest.finishedAt || latest.at) >= (check.checkedAt || 0)) ? latest : null;
    const blocked = ops.blocked?.includes(s.id), failed = hasUpdateError(s);
    const pending = pendingSettings(s);
    const issues = setupIssues(s), setup = !active && issues.length > 0 && (pending?.state === 'error' || deploy.enabled || check?.state === 'setup-required' || job?.code === 'UPDATE_SETUP_REQUIRED');
    const working = !!active || !job && ['checking','update-found'].includes(check?.state);
    if (attentionOnly && !working && !failed && !blocked && !setup && !pending) return '';
    if (isGame(s) && !latest && !blocked) return '';
    const stage = job?.stage || (job?.state === 'done' ? 'complete' : job?.state === 'error' ? 'error' : job?.state === 'queued' ? 'queued' : 'checking');
    const title = blocked ? 'Update needs recovery' : setup ? 'Finish update setup' : pending && !active ? pending.state === 'applying' ? 'Applying update settings' : 'Update settings queued' : job ? job.state === 'interrupted' ? 'Update interrupted' : (stage === 'stopping' && s.type === 'bot' ? 'Stopping bot' : updateStages[stage]) || 'Updating project' : check?.state === 'error' ? 'Update check failed' : check?.state === 'checking' ? 'Checking GitHub' : check?.state === 'current' ? 'Up to date' : check?.state === 'update-found' ? 'Update queued' : deploy.enabled ? 'Automatic updates on' : 'Automatic updates off';
    const message = blocked ? 'Automatic updates are paused. Open Updates & backups to review recovery.' : setup ? 'Updates are waiting for these settings. Code and data have not been changed.' : pending && !active ? settingsMessage(s) : job?.message || check?.message || (check?.state === 'current' ? 'No new commits on this branch.' : deploy.enabled ? 'Waiting for the first branch check. Only new commits trigger an update.' : detailed ? 'Enable automatic updates to check your branch on a schedule.' : '');
    const nextAt = check?.nextCheckAt;
    const seconds = nextAt ? Math.max(0,Math.ceil((nextAt - Date.now()) / 1000)) : null;
    const retry = failed && job?.kind === 'deploy' && job.state === 'error' && check?.jobId === job.id;
    const nextLabel = retry ? 'Automatic retry' : 'Next check';
    const next = deploy.enabled && !blocked && !setup && !pending ? seconds === null ? `First check within ${deploy.intervalMinutes || 10} min` : seconds === 0 ? `${nextLabel} is due` : `${nextLabel} in ${seconds >= 60 ? `${Math.ceil(seconds / 60)} min` : `${seconds}s`}` : '';
    const stoppedForBackup = stage === 'backup' && job?.history?.some(entry => entry.stage === 'stopping');
    const index = ['checking','downloading'].includes(stage) ? 0 : stoppedForBackup ? 2 : ['building','backup'].includes(stage) ? 1 : ['stopping','starting','rollback'].includes(stage) ? 2 : 3;
    const steps = active ? `<ol class="update-steps" aria-label="Update progress">${['Check','Build','Restart','Ready'].map((label,i) => `<li class="${i < index ? 'passed' : i === index ? 'current' : ''}" ${i === index ? 'aria-current="step"' : ''}><span></span>${label}</li>`).join('')}</ol>` : '';
    const when = check?.checkedAt ? `Last checked ${new Date(check.checkedAt).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}` : '';
    const history = (active && pending ? `<p>${esc(settingsMessage(s))}</p>` : '') + (detailed && job?.history?.length ? `<ol class="update-history" aria-label="Update activity">${job.history.slice(-8).map(entry => `<li><time>${new Date(entry.at).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}</time><span>${esc(entry.message)}</span></li>`).join('')}</ol>` : '');
    const html = `<section class="project-update-status ${working ? 'is-working' : ''} ${failed ? 'has-error' : ''}" aria-label="${esc(s.name)} update status" role="${failed ? 'alert' : 'status'}"><div class="update-status-heading"><span class="update-indicator" aria-hidden="true">${icon(failed ? 'close' : working ? 'restart' : 'activity')}</span><strong>${esc(title)}</strong>${!detailed ? `<button class="text-button" data-action="ops-updates" data-id="${s.id}" aria-label="View update progress for ${esc(s.name)}">View ${icon('chevron')}</button>` : ''}</div>${setup ? `<ul class="update-setup-list">${issues.map(issue => `<li>${esc(issue)}</li>`).join('')}</ul><button class="button small" data-action="ops-config" data-id="${s.id}">Finish update setup</button>` : ''}${steps}${message ? `<p>${esc(message)}</p>` : ''}<div class="update-check-meta">${s.demoRepository ? '<span class="update-demo-label">Demo only</span>' : ''}${next ? `<span>${esc(next)}</span>` : ''}${detailed && when ? `<span>${esc(when)}</span>` : ''}${job?.sha ? `<code>${esc(job.sha.slice(0,7))}</code>` : ''}</div>${history}</section>`;
    return detailed === 'parts' ? { html, title, message, next, when, working, failed: failed || !!blocked, setup, pending: !!pending && !active, active: !!active, enabled: !!deploy.enabled, history: !!(detailed && job?.history?.length) } : html;
  }
  function render() {
    const restoreFocus = preserveMainFocus();
    const data = state.operations || { jobs:[],events:[],deployments:{} };
    const expanded = [...document.querySelectorAll('#main details[open][data-panel]')].map(el => el.dataset.panel), allJobs = withPending(data.jobs);
    const projects = state.services.filter(s => !s.cloudflareTunnel && !s.parentId);
    const automatic = s => isGame(s) ? !!s.automation?.maintenance?.updateHours : !!s.automation?.deploy?.enabled;
    const dataTask = s => {
      const tasks = allJobs.filter(j => j.serviceId === s.id && ['backup','restore','recoverRestore'].includes(j.kind));
      return tasks.find(j => ['queued','running'].includes(j.state)) || tasks[0];
    };
    const attention = s => hasUpdateError(s) || ['error','interrupted'].includes(dataTask(s)?.state) || data.deployments?.[s.id]?.switching || data.restoreRecovery?.includes(s.id) || !!s.automation?.backup?.intervalHours && !s.automation.backup.paths?.length;
    const attentionCount = projects.filter(attention).length;
    const isOpen = (panel, auto) => !collapsed.has(panel) && (expanded.includes(panel) || !!auto);
    patchHTML($('#main'), heading('MAINTENANCE','Updates & backups','Code updates and data backups for your projects.',button('ops-refresh',`${icon('restart')}Refresh`)) +
      `<div class="status-strip maintenance-overview ${attentionCount ? 'is-warn' : 'is-ok'}" aria-label="Maintenance overview"><div class="strip-state">${icon(attentionCount ? 'activity' : 'check')}<strong>${attentionCount ? `${attentionCount} ${attentionCount === 1 ? 'needs' : 'need'} attention` : 'No update or backup issues'}</strong></div><div class="strip-facts"><span class="strip-fact" title="Projects with automatic updates">${icon('restart')}<strong>${projects.filter(automatic).length}/${projects.length}</strong>automatic updates</span><span class="strip-fact" title="Projects with scheduled backups">${icon('disk')}<strong>${projects.filter(s => s.automation?.backup?.intervalHours).length}/${projects.length}</strong>scheduled backups</span></div></div>
      <section aria-label="Project updates and backups" class="maintenance-list">${projects.map(s => {
        const a = s.automation || {}, b = a.backup || {}, d = a.deploy || {}, release = data.deployments?.[s.id], game = isGame(s);
        const supported = !game || ['valheim','ark','palworld','rust','steamcmd'].includes(s.type);
        const busy = s.busy || allJobs.some(j => j.serviceId === s.id && ['queued','running'].includes(j.state));
        const recovery = release?.switching || data.blocked?.includes(s.id) || data.restoreRecovery?.includes(s.id);
        const paths = b.paths || [], autoUpdate = automatic(s);
        const task = dataTask(s), taskFailed = ['error','interrupted'].includes(task?.state);
        const backupStatus = task && task.state !== 'done' ? `<div class="maintenance-backup-status ${taskFailed ? 'has-error' : ''}" role="${taskFailed ? 'alert' : 'status'}"><strong>${task.kind === 'backup' ? 'Data backup' : 'Data restore'} ${task.state === 'error' ? 'failed' : task.state === 'interrupted' ? 'interrupted' : task.state === 'queued' ? 'queued' : 'in progress'}</strong><p>${esc(task.message)}</p></div>` : '';
        const lastBackup = (data.jobs || []).filter(j => j.serviceId === s.id && j.kind === 'backup' && j.state === 'done').sort((a,b) => b.at - a.at)[0];
        const updateLabel = autoUpdate ? 'Automatic' : !game && !d.repository ? 'Not set up' : 'Manual', backupLabel = !paths.length ? 'Not set up' : b.intervalHours ? 'Scheduled' : 'Manual';
        if (!attention(s)) collapsed.delete(`card-${s.id}`);
        if (!recovery) collapsed.delete(`recovery-${s.id}`);
        // One line per project; the details open on click, or by themselves when something needs attention, unless the user closed them.
        return `<details class="panel maintenance-card" data-panel="card-${s.id}" ${isOpen(`card-${s.id}`, attention(s)) ? 'open' : ''} aria-label="${esc(s.name)} maintenance"><summary class="maintenance-project-heading"><span class="maintenance-project-icon">${icon(game ? 'game' : s.type === 'bot' ? 'bot' : 'globe')}</span><div class="maintenance-project-title"><h2 title="${esc(s.name)}">${esc(s.name)}</h2>${s.domain ? `<p>${esc(s.domain)}</p>` : ''}</div><span class="maintenance-chips"><span class="maintenance-tag ${autoUpdate ? 'enabled' : updateLabel === 'Not set up' ? 'is-off' : ''}" title="Code updates: ${updateLabel}">${icon('restart')}${updateLabel}</span><span class="maintenance-tag ${b.intervalHours && paths.length ? 'enabled' : backupLabel === 'Not set up' ? 'is-off' : ''}" title="Data backups: ${backupLabel}">${icon('shield')}${backupLabel}</span></span>${badge(s)}${icon('chevronDown','maintenance-chevron')}</summary>${recovery ? '<div class="notice warning">Recovery needs attention. Review Restore & recovery below before running another task.</div>' : ''}<div class="maintenance-columns">
          <section class="maintenance-section" aria-label="Updates for ${esc(s.name)}"><div class="maintenance-section-title"><h3>${icon('restart')}Code updates</h3><span class="maintenance-tag ${autoUpdate ? 'enabled' : ''}">${updateLabel}</span></div><dl class="maintenance-detail"><div><dt>${game ? 'Update schedule' : 'Check for new commits'}</dt><dd>${autoUpdate ? `Every ${game ? `${a.maintenance.updateHours} hours` : `${d.intervalMinutes || 10} minutes`}` : 'Automatic updates are off'}</dd></div>${!game ? `<div><dt>Source branch</dt><dd>${d.repository ? `<span title="${esc(d.repository)}">${esc(d.repository.replace(/^https:\/\/github\.com\//,'').replace(/\.git$/,''))}</span> <code>${esc(d.branch || 'main')}</code>` : 'No GitHub repository connected'}</dd></div>` : ''}</dl>${supported ? updateStatus(s,false,!game && !d.repository) : '<p class="maintenance-note">Install Minecraft upgrades separately and verify your world migration.</p>'}<div class="maintenance-section-actions">${!game && !d.repository ? button('ops-config','Set up updates',s.id,'primary') : `${supported ? button(game ? 'ops-gameUpdate' : 'ops-deploy',game ? 'Update game now' : s.type === 'bot' ? 'Update bot now' : 'Update website now',s.id,'',busy || recovery) : ''}<button class="text-button" data-action="ops-config" data-id="${s.id}">Update settings ${icon('chevron')}</button>`}</div></section>
          <section class="maintenance-section" aria-label="Backups for ${esc(s.name)}"><div class="maintenance-section-title"><h3>${icon('shield')}Data backups</h3><span class="maintenance-tag ${b.intervalHours && paths.length ? 'enabled' : ''}">${backupLabel}</span></div><dl class="maintenance-detail"><div><dt>Backup schedule</dt><dd>${b.intervalHours ? `Every ${b.intervalHours} hours${paths.length ? '' : ' · Choose data paths first'}` : 'Manual only'}</dd></div><div><dt>Data included</dt><dd>${paths.length ? `${paths.length} file or folder path${paths.length === 1 ? '' : 's'} · Keep ${b.keep || 7} backups` : 'Choose the files and folders to back up'}</dd></div><div><dt>Last backup</dt><dd>${lastBackup ? esc(new Date(lastBackup.finishedAt || lastBackup.at).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})) : 'None in recent tasks'}</dd></div></dl>${backupStatus}<p class="maintenance-note">${paths.length ? 'The project briefly stops while Stuurhut copies and verifies its data.' : 'Back up what you cannot recreate, such as a database or game world.'}</p><div class="maintenance-section-actions">${button(paths.length ? 'ops-backup' : 'ops-backup-config',paths.length ? 'Back up now' : 'Set up backups',s.id,'',busy || recovery)}${paths.length ? `<button class="text-button" data-action="ops-backup-config" data-id="${s.id}" ${busy ? 'disabled' : ''}>Backup settings ${icon('chevron')}</button>` : ''}</div></section></div>
          <details class="maintenance-recovery" data-panel="recovery-${s.id}" ${isOpen(`recovery-${s.id}`, recovery) ? 'open' : ''}><summary>${icon('folder')}Restore & recovery<span>Saved backups and previous code releases</span>${icon('chevron','maintenance-recovery-chevron')}</summary><div class="maintenance-recovery-body"><p class="fine-print">Restore a backup to replace app data. Roll back code to use an earlier release with the current data.</p><div class="maintenance-actions">${button('ops-backups','Saved backups',s.id)}${release?.previous ? button('ops-rollback','Roll back code',s.id,'',busy) : ''}${data.restoreRecovery?.includes(s.id) ? button('ops-recoverRestore','Recover interrupted restore',s.id,'',busy) : ''}</div>${release?.sha ? `<p class="fine-print">Installed release <code>${esc(release.sha.slice(0,12))}</code></p>` : ''}</div></details></details>`;
      }).join('') || '<div class="panel empty-state"><h2>No projects added yet</h2><p>Add a website, bot or game server to manage its updates and backups.</p><button class="button primary" data-action="add">Add project</button></div>'}</section>` +
      `<aside class="maintenance-haven"><span class="maintenance-project-icon">${icon('settings')}</span><div><strong>Stuurhut updates</strong></div><button class="button small" data-page="settings" data-settings-section="updates">Manage Stuurhut updates ${icon('chevron')}</button></aside><section class="panel domain-panel maintenance-tasks"><div class="panel-heading"><div><h2 title="Tasks keep running when you leave this page.">Recent tasks</h2></div><span class="subtle-pill">${allJobs.filter(j => ['queued','running'].includes(j.state)).length} active</span></div><div id="ops-jobs">${jobs(allJobs)}</div></section>` +
      `<details class="panel activity-details" data-panel="activity" ${expanded.includes('activity') ? 'open' : ''}><summary>Activity & alerts</summary><div class="maintenance-actions ops-alert-row">${button('ops-notifications',alertsOn() ? 'Turn off desktop alerts' : 'Enable desktop alerts')}<p class="fine-print ops-alert-status" id="ops-alert-status" role="status">${alertNote?.permission === alertPermission() ? alertNote.text : alertStatus()}</p></div><div id="ops-events">${events(data.events)}</div></details>`);
    restoreFocus();
  }
  function jobs(items = []) {
    const kinds = {deploy:'Code update',gameUpdate:'Game update',backup:'Data backup',restore:'Data restore',rollback:'Code rollback',recoverRestore:'Restore recovery',restart:'Scheduled restart'};
    const states = {done:'Completed',error:'Failed',interrupted:'Interrupted',queued:'Queued',running:'In progress'};
    return items.slice(0,12).map(j => `<div class="operation-entry maintenance-task"><span class="maintenance-task-icon">${icon(['backup','restore','recoverRestore'].includes(j.kind) ? 'shield' : 'restart')}</span><div><strong>${esc(kinds[j.kind] || 'Maintenance task')} <span>· ${esc(j.name)}</span></strong><p>${esc(j.message)}</p><time datetime="${new Date(j.at).toISOString()}">${new Date(j.at).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})}</time></div><span class="status ${j.state === 'done' ? 'running' : ['error','interrupted'].includes(j.state) ? 'error' : 'starting'}"><span></span>${esc(states[j.state] || j.state)}</span></div>`).join('') || `<div class="maintenance-empty">${icon('activity')}<div><strong>No tasks yet</strong><p>Updates, backups and restores will appear here.</p></div></div>`;
  }
  function events(items = []) { return items.slice(0,50).map(e => `<div class="operation-entry"><span class="event-dot ${esc(e.level)}"></span><div><strong>${esc(e.message)}</strong><small>${new Date(e.at).toLocaleString('en-GB')}</small></div></div>`).join('') || '<p class="panel-description">No alerts. Activity appears here as projects run.</p>'; }
  function refresh() {
    for (const service of state.services) {
      const check = state.operations?.checks?.[service.id], latest = state.operations?.jobs?.filter(j => j.serviceId === service.id && ['deploy','gameUpdate'].includes(j.kind)).sort((a,b) => b.at - a.at)[0];
      const failure = latest?.state === 'error' ? latest : null;
      const key = check?.state === 'error' ? `check:${check.checkedAt}` : failure ? `job:${failure.id}` : '';
      if (key && seenUpdateErrors.get(service.id) !== key && !firstRefresh) toast(`${service.name}: ${check?.state === 'error' ? check.message : failure.message}`,true);
      seenUpdateErrors.set(service.id,key);
    }
    const progress = document.querySelector('[data-project-update-progress]');
    if (progress) {
      const service = state.services.find(s => s.id === progress.dataset.projectUpdateProgress);
      if (service) {
        progress.innerHTML = updateStatus(service,true);
        const update = document.querySelector('[data-update-submit]'); if (update) update.disabled = isGame(service) ? !!service.busy : !!manualUpdateReason(service);
        const installed = document.querySelector('[data-installed-commit]'), sha = state.operations?.deployments?.[service.id]?.sha;
        if (installed) installed.textContent = sha ? sha.slice(0,12) : 'Not deployed by Stuurhut yet';
      }
    }
    const settingsForm = $('#website-updates-form');
    if (settingsForm) syncManualUpdate(settingsForm);
    if (settingsForm?.dataset.pendingSettings && !settingsForm.querySelector('[type="submit"]').disabled) {
      const service = state.services.find(s => s.id === settingsForm.dataset.id);
      if (service) { $('#ops-simple-result').textContent = settingsMessage(service) || 'Update settings applied.'; settingsForm.dataset.pendingSettings = pendingSettings(service)?.id || ''; }
    }
    if (page === 'operations' && !$('#modal').open) render();
    else if (page === 'network' && !$('#modal').open) renderConnectors();
    else if (page === 'operations') { if ($('#ops-jobs')) $('#ops-jobs').innerHTML = jobs(withPending(state.operations?.jobs)); if ($('#ops-events')) $('#ops-events').innerHTML = events(state.operations?.events); }
    const event = state.operations?.events?.find(e => e.level !== 'info');
    if (event && event.id !== lastEvent) {
      if (!firstRefresh && localStorage.getItem('haven-desktop-alerts') === 'yes' && window.Notification?.permission === 'granted') new Notification('Stuurhut alert',{ body:event.message });
      lastEvent = event.id; localStorage.setItem('haven-last-alert',lastEvent);
    }
    firstRefresh = false;
  }
  function updates(id) {
    const s = state.services.find(s => s.id === id);
    if (!s) return;
    const deploy = s.automation?.deploy || {}, release = state.operations?.deployments?.[id];
    const website = !isGame(s), supported = website || ['valheim','ark','palworld','rust','steamcmd'].includes(s.type);
    showModal(modalHead('PROJECT UPDATES',esc(s.name)) + `<div class="project-update-summary">${s.demoRepository ? '<p class="notice"><strong>Local demo: sample repository</strong><br>This URL is sample data, not a detected Git remote. Updates and restarts are simulated. No GitHub repository or real website is changed.</p>' : ''}<div data-project-update-progress="${id}">${updateStatus(s,true)}</div>${website ? `<dl class="maintenance-facts"><div><dt>GitHub repository</dt><dd>${esc(deploy.repository || 'Not configured yet')}</dd></div><div><dt>Branch</dt><dd>${esc(deploy.branch || 'main')}</dd></div><div><dt>Installed commit</dt><dd><code data-installed-commit>${release?.sha ? esc(release.sha.slice(0,12)) : 'Not deployed by Stuurhut yet'}</code></dd></div><div><dt>Release switch</dt><dd>Graceful restart after the build</dd></div></dl>` : ''}<p class="fine-print">${website ? 'Updates this project to the latest commit on its GitHub branch. The new release is built while the current one keeps running, and a failed build leaves it running. Scheduled checks only restart the project when there is a new commit.' : supported ? 'Saves and backs up the world data, then installs the latest game server release.' : 'Minecraft upgrades require a separate installation and a verified world migration.'}</p>${website ? `<details class="configuration-details"><summary>Environment &amp; configuration files</summary>${configurationSummary(s)}</details>` : ''}</div><div class="modal-actions"><button class="button" data-action="ops-config" data-id="${id}">Update settings</button>${supported ? `<button class="button primary" data-update-submit data-action="${website ? 'ops-deploy' : 'ops-gameUpdate'}" data-id="${id}" ${s.busy || website && manualUpdateReason(s) ? 'disabled' : ''}>${website ? 'Update to latest commit' : 'Update game server'}</button>` : ''}</div>${s.demoRepository ? `<details class="update-demo-tools"><summary>Demo testing</summary><p class="fine-print">A sample commit appears at every scheduled check. You can test a failed check on the next interval.</p><button class="button small" data-action="ops-demo-error" data-id="${id}">Fail next automatic check</button></details>` : ''}`);
  }
  async function configure(id) {
    const s = state.services.find(s => s.id === id);
    if (!s) return;
    if (isGame(s)) return configureAdvanced(id);
    const d = {...s.automation?.deploy,...pendingSettings(s)?.input};
    showModal(modalHead('AUTOMATIC PROJECT UPDATES',esc(s.name)) + `<form id="website-updates-form" data-id="${id}"><div class="modal-bento-section"><div class="plan-section-title"><h3>Updates from GitHub</h3><span class="subtle-pill">Builds while running</span></div><p class="fine-print">Stuurhut checks GitHub at this interval and installs new commits. It builds while the project runs, then briefly restarts it. If nothing changed, it does not restart.</p><div class="form-grid form-grid-repo">
      <div>${input('repository','GitHub repository URL',d.repository || '','text','placeholder="https://github.com/owner/repository.git"')}</div>
      ${input('intervalMinutes','Check interval (minutes)',d.intervalMinutes || 10,'number','min="1" max="1440" required')}
      <p class="fine-print full">Example: <code>https://github.com/owner/repository.git</code> · Paste the main repository URL. Stuurhut detects the branch.</p>
      <div class="full preference-row"><label for="ops-simple-enabled">Automatically deploy new branch commits</label><input id="ops-simple-enabled" class="preference-switch" name="enabled" type="checkbox" role="switch" ${d.enabled ? 'checked' : ''}></div></div>
      <p class="fine-print">Stuurhut detects app data, environment files and shutdown settings. After a restart, websites are checked over HTTP. Bots are checked for staying up, with an optional HTTP check. If your app needs custom settings, the setup message will say what is missing.</p></div><div id="ops-simple-result" role="status"></div>
      <div class="modal-actions"><button type="button" class="button" data-action="ops-config-advanced" data-id="${id}">Advanced settings & maintenance</button><button type="submit" class="button primary">Save update settings</button></div></form>`,true);
    const form = $('#website-updates-form');
    const manual = document.createElement('section');
    manual.className = 'website-manual-update';
    manual.innerHTML = `<div class="manual-update-copy"><h3>Manual update</h3><p class="fine-print">Check the saved branch and install a new commit without waiting for the interval. Save any settings changes first.</p></div>${updateNowButton(s)}`;
    form.querySelector('.modal-actions').before(manual);
    form.addEventListener('input', () => syncManualUpdate(form));
    form.addEventListener('change', () => syncManualUpdate(form));
    syncManualUpdate(form);
    form.dataset.pendingSettings = pendingSettings(s)?.id || '';
    $('#ops-simple-result').textContent = settingsMessage(s);
    if (!d.repository) {
      try {
        const detected = await api(`/services/${id}/automation-detection`);
        if (form.isConnected && !form.elements.repository.value.trim()) form.elements.repository.value = detected.repository || '';
      } catch { /* The repository can still be entered manually. */ }
    }
  }
  async function configureAdvanced(id) {
    const s = state.services.find(s => s.id === id), a = s.automation || {}, b = a.backup || {}, d = a.deploy || {}, m = a.maintenance || {};
    const processes = s.processes?.length ? s.processes : [{ ...s, id:'' }];
    const readinessProcess = processes.find(p => p.health) || processes.find(p => p.port && p.protocol !== 'udp') || processes[0];
    showModal(modalHead('UPDATES & MAINTENANCE',esc(s.name)) + `<form id="automation-form" data-id="${id}"><div id="ops-setup-requirements">${setupIssues(s).length ? `<div class="notice warning"><strong>Fix these before automatic updates can run</strong><ul class="update-setup-list">${setupIssues(s).map(issue => `<li>${esc(issue)}</li>`).join('')}</ul></div>` : ''}</div>${s.demoRepository ? '<p class="notice">Local demo: the GitHub URL is sample data. Automatic checks, updates, and restarts are simulated. Changes reset when this preview restarts.</p>' : ''}<div class="form-grid">
      ${!isGame(s) ? `<div class="full modal-bento-section"><div class="plan-section-title"><h3>Automatic project updates</h3><span class="subtle-pill">GitHub release</span></div><p class="fine-print">Stuurhut checks your branch and deploys its latest commit. It prepares the release while your project runs, then briefly restarts it and checks readiness.</p><div class="form-grid form-grid-3">${input('repository','GitHub repository URL',d.repository || '','text','placeholder="https://github.com/owner/repository.git"')}${input('branch','Branch',d.branch || 'main')}${input('intervalMinutes','Check interval (minutes)',d.intervalMinutes || 10,'number')}</div>
      <div class="checkbox-row"><label><input name="enabled" type="checkbox" ${d.enabled ? 'checked' : ''}> Automatically deploy new branch commits</label></div></div>
      <div class="full modal-bento-section"><div class="plan-section-title"><h3>Keep app data between updates</h3><button type="button" class="button small" data-action="ops-detect" data-id="${id}">Detect again</button></div><p class="fine-print">Your database and uploads must stay in the same place when the code changes. Stuurhut fills in the paths it can detect. Code rollback does not undo database migrations.</p><div id="ops-detection" role="status">Detecting repository and app data settings…</div>
      <details id="ops-data-advanced"><summary>Advanced: custom app data paths</summary><div class="form-grid">${area('sharedEnv','Shared environment paths (JSON)',d.sharedEnv || {})}
      ${area('sharedDirectories','Shared data folders (JSON: release-relative folder to persistent folder)',d.sharedDirectories || {})}<p class="fine-print full">New releases use the same database and upload folders. Stuurhut backs up their original locations before switching code. Keep these folders when cleaning up old code.</p>
      ${input('configurationRoot','Configuration folder (original project folder)',d.configurationRoot || '')}${area('sharedFiles','Shared environment files (JSON: release-relative name to persistent file)',d.sharedFiles || {})}<p class="fine-print full">Stuurhut checks this folder before builds and startup. Recorded files are required. When migrating an existing release, select the folder that holds the files to keep, and review conflicting files before saving. Environment files set at startup keep working as before.</p>
      ${area('paths','Absolute data paths (one per line)',(b.paths || []).join('\n'))}
      <div class="full checkbox-row"><label><input name="stateless" type="checkbox" ${d.stateless ? 'checked' : ''}> Stateless application: no persistent writes or database</label></div></div></details>
      <div class="checkbox-row"><label><input name="persistentDataReviewed" type="checkbox" ${d.persistentDataReviewed ? 'checked' : ''}> I reviewed the persistent data paths for this app</label></div></div>
      <div class="full modal-bento-section"><div class="plan-section-title"><h3>HTTP readiness check</h3><span class="subtle-pill">${s.type === 'bot' ? 'Optional for bots' : 'Required for updates'}</span></div>${s.type === 'bot' ? '<p class="fine-print">Without an HTTP endpoint, Stuurhut only checks that the bot stays running for at least three seconds. This does not prove it logged in. Leave the URL blank to use this check.</p>' : ''}<p class="fine-print">Enter a local URL that accepts a read-only GET and returns success when the app is ready. Use its actual HTTP port and an existing endpoint, such as /health.</p><div class="form-grid form-grid-3"><div><label for="ops-readiness-process">Readiness process</label><select id="ops-readiness-process" name="readinessProcess">${processes.map(p => `<option value="${esc(p.id)}" ${p.id === readinessProcess.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>${input('readinessUrl','HTTP readiness URL',readinessProcess.health?.url || '','url')}${input('readinessStatus','Expected HTTP status',readinessProcess.health?.status || 200,'number',`min="200" max="299" ${s.type !== 'bot' ? 'required' : ''}`)}</div></div>` : `<div class="full modal-bento-section"><div class="plan-section-title"><h3>Game updates & world data</h3><button type="button" class="button small" data-action="ops-detect-backups" data-id="${id}">Auto-detect folders</button></div><p class="fine-print">Supported SteamCMD games update after a verified world backup and graceful shutdown. Minecraft upgrades require a separate installation.</p><div class="form-grid">${s.type !== 'minecraft' ? input('updateHours','SteamCMD update interval in hours (0 = off)',m.updateHours || 0,'number') : ''}${area('paths','Absolute data paths (one per line)',(b.paths || []).join('\n'))}</div><p class="field-error-note" data-backup-paths-error role="alert" hidden></p><p class="field-detect-note" data-backup-detect-note role="status" hidden></p></div>`}
      <div class="full"><p class="fine-print">Stuurhut backs up these paths before each update. Scheduled backups are optional if your app already makes its own. Include databases, uploads, worlds and app configuration. External databases need their own backup tools.</p></div>
      <details class="full"><summary>Optional scheduled restarts</summary><p class="fine-print">Restart a healthy running project on a schedule. This is separate from recovery after a crash.</p><div class="form-grid">${input('restartHours','Restart interval in hours (0 = off)',m.restartHours || 0,'number')}${input('restartAt','Daily restart time (HH:MM, optional)',m.restartAt || '','time')}${isGame(s) ? input('warnMinutes','In-game player countdown warning (minutes; 0 = off)',m.warnMinutes ?? 0,'number') : ''}</div></details>
      <details class="full" ${b.intervalHours ? 'open' : ''}><summary>Optional scheduled backups <span class="backup-schedule-pill" data-backup-schedule-pill></span></summary><p class="fine-print">Leave the interval at 0 for manual and pre-update backups only. Stuurhut stops the project while copying (unless online hot backup is on) and verifies the backup before restarting.</p><div class="form-grid">${input('intervalHours','Backup interval (hours; 0 = off)',b.intervalHours || 0,'number','min="0" step="1"')}${input('keep','Backups to keep',b.keep || 7,'number','min="1" max="100" step="1" required')}</div>${s.type === 'minecraft' && s.gamePreset !== 'velocity' ? `<div class="checkbox-row"><label><input name="online" type="checkbox" ${b.online ? 'checked' : ''}> Online hot backup without stopping (uses save-off / save-all flush)</label></div>` : ''}</details>
      <details class="full"><summary>Dependencies & resource alerts</summary><label for="ops-dependencies">Required shared services</label><select id="ops-dependencies" name="dependsOn" multiple>${state.services.filter(v => v.id !== id).map(v => `<option value="${v.id}" ${a.dependsOn?.includes(v.id) ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select><small>Required services must be healthy before Start. Automatic startup starts enabled projects in the right order.</small><div class="form-grid">${input('cpuPercent','CPU threshold (%)',a.alerts?.cpuPercent || 90,'number')}${input('memoryMB','RAM threshold (MB; 0 = off)',a.alerts?.memoryMB || 0,'number')}</div></details>
      </div><div class="modal-actions"><button type="button" class="button" data-action="close">Cancel</button><p class="field-error-note backup-save-reason" data-backup-save-warning hidden></p><button type="submit" class="button primary">Save settings</button></div></form>`,true);
    const form = $('#automation-form');
    if (!isGame(s)) {
      const hint = process => { form.elements.readinessUrl.placeholder = `http://127.0.0.1:${process.port || 'PORT'}/health`; };
      hint(readinessProcess);
      form.elements.readinessProcess.addEventListener('change',() => {
        const process = processes.find(p => p.id === form.elements.readinessProcess.value);
        form.elements.readinessUrl.value = process.health?.url || '';
        form.elements.readinessStatus.value = process.health?.status || 200;
        hint(process);
      });
      // Place inline error note directly after the backup paths field inside Advanced
      form.elements.paths?.closest('div')?.insertAdjacentHTML('beforeend', '<p class="field-error-note" data-backup-paths-error role="alert" hidden></p>');
    }
    if (!isGame(s)) {
      await detectSettings(id);
      if (!form.isConnected) return;
      if (setupIssues(s).length && (d.enabled || state.operations?.checks?.[id]?.state === 'setup-required')) $('#ops-data-advanced').open = true;
      syncBackupFormValidation(form);
    } else {
      syncBackupFormValidation(form);
      if (!(b.paths || []).length) await detectBackupFolders(id, form, { silent: true });
    }
  }
  function syncBackupFormValidation(form) {
    if (!form || !['automation-form', 'backup-settings-form'].includes(form.id)) return false;
    const pathsField = form.elements.paths;
    const intervalHours = Number(form.elements.intervalHours?.value || 0);
    const keepField = form.elements.keep, keepRaw = String(keepField?.value ?? '').trim(), keep = Number(keepRaw);
    const badKeep = !!keepField && (!keepRaw || !Number.isInteger(keep) || keep < 1 || keep > 100);
    const paths = (pathsField?.value || '').split(/\r?\n/).map(p => p.trim()).filter(Boolean);
    const missingPaths = Number.isFinite(intervalHours) && intervalHours > 0 && !paths.length;
    if (pathsField) {
      pathsField.classList.toggle('field-invalid', missingPaths);
      pathsField.setAttribute('aria-invalid', String(missingPaths));
    }
    if (keepField) {
      keepField.classList.toggle('field-invalid', badKeep);
      keepField.setAttribute('aria-invalid', String(badKeep));
      let keepErr = form.querySelector('[data-backup-keep-error]');
      if (!keepErr) { keepErr = document.createElement('p'); keepErr.className = 'field-error-note'; keepErr.dataset.backupKeepError = ''; keepErr.id = `${keepField.id}-error`; keepErr.hidden = true; keepField.after(keepErr); keepField.setAttribute('aria-describedby', keepErr.id); }
      keepErr.textContent = badKeep ? 'Enter a whole number from 1 to 100.' : '';
      keepErr.hidden = !badKeep;
    }
    const scheduleText = intervalHours === 24 ? 'every day' : intervalHours === 168 ? 'every week' : `every ${intervalHours} hour${intervalHours === 1 ? '' : 's'}`;
    const errEl = form.querySelector('[data-backup-paths-error]');
    if (errEl) {
      errEl.textContent = missingPaths ? `Backups are scheduled ${scheduleText}, but no file or folder is set. Add at least one, use Auto-detect folders, or set the schedule to Manual only.` : '';
      errEl.hidden = !missingPaths;
    }
    const pill = form.querySelector('[data-backup-schedule-pill]');
    if (pill) {
      const keepText = keepRaw || '?';
      pill.className = `backup-schedule-pill ${missingPaths || badKeep ? 'is-error' : intervalHours > 0 ? 'is-active' : ''}`;
      pill.textContent = missingPaths
        ? `Every ${intervalHours}h · Keep ${keepText} · Folder missing`
        : intervalHours > 0
          ? `Active · Every ${intervalHours}h · Keep ${keepText}`
          : 'Off (manual only)';
    }
    const blocked = missingPaths || badKeep;
    const saveWarn = form.querySelector('[data-backup-save-warning]');
    if (saveWarn) {
      saveWarn.textContent = missingPaths && badKeep ? 'Fix the backup paths and Backups to keep to save.' : missingPaths ? 'Fix the backup paths to save.' : badKeep ? 'Fix Backups to keep to save.' : '';
      saveWarn.hidden = !blocked;
    }
    const submitBtn = form.querySelector('[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = blocked;
      submitBtn.classList.toggle('is-blocked', blocked);
      submitBtn.setAttribute('aria-disabled', String(blocked));
      submitBtn.title = '';
      if (saveWarn) { saveWarn.id ||= `${form.id}-save-reason`; blocked ? submitBtn.setAttribute('aria-describedby', saveWarn.id) : submitBtn.removeAttribute('aria-describedby'); }
    }
    if (missingPaths && form.id === 'automation-form') {
      const adv = form.querySelector('#ops-data-advanced');
      if (adv) adv.open = true;
    }
    return !blocked;
  }
  async function detectBackupFolders(id, form, { silent = false } = {}) {
    if (!form || !form.isConnected || form.dataset.id !== id) return;
    const pathsField = form.elements.paths;
    const noteEl = form.querySelector('[data-backup-detect-note]');
    const before = pathsField?.value || '';
    try {
      const result = await api(`/services/${id}/backup-detection`);
      if (!form.isConnected) return;
      const found = Array.isArray(result.paths) ? result.paths.filter(Boolean) : [];
      if (!found.length) {
        if (!silent) {
          const msg = result.warnings?.[0] || 'No world or data folders detected. Enter a folder path manually.';
          if (noteEl) { noteEl.textContent = msg; noteEl.hidden = false; }
          toast(msg);
        }
        return;
      }
      if (silent && pathsField.value !== before) return;
      const existing = pathsField.value.split(/\r?\n/).map(p => p.trim()).filter(Boolean);
      const existingLower = new Set(existing.map(p => p.toLowerCase()));
      const additions = silent ? (existing.length ? [] : found) : found.filter(p => !existingLower.has(p.toLowerCase()));
      if (additions.length) {
        pathsField.value = [...existing, ...additions].join('\n');
        const names = additions.map(p => p.split(/[\\/]/).filter(Boolean).pop() || p).slice(0, 4).join(', ');
        if (noteEl) {
          noteEl.textContent = `Detected ${additions.length} folder${additions.length === 1 ? '' : 's'} (${names}). Review and save.`;
          noteEl.hidden = false;
        }
        if (!silent) toast(`Detected ${additions.length} backup folder${additions.length === 1 ? '' : 's'}.`);
      } else if (!silent) {
        if (noteEl) { noteEl.textContent = 'All detected backup folders are already listed.'; noteEl.hidden = false; }
        toast('Detected folders are already listed.');
      }
      syncBackupFormValidation(form);
    } catch (error) {
      if (!silent && form.isConnected) toast(`Could not detect backup folders: ${error.message}`, true);
    }
  }
  function dataSummary(form, warnings = JSON.parse(form.dataset.detectionWarnings || '[]')) {
    const files = JSON.parse(form.elements.sharedFiles.value || '{}');
    const directories = JSON.parse(form.elements.sharedDirectories.value || '{}');
    const env = JSON.parse(form.elements.sharedEnv.value || '{}'), paths = form.elements.paths.value.split(/\r?\n/).filter(Boolean);
    const label = name => /DATABASE|(?:^|_)DB(?:_|$)/i.test(name) ? 'Database' : /UPLOAD/i.test(name) ? 'Uploads' : /MEDIA/i.test(name) ? 'Media' : 'App files';
    $('#ops-detection').innerHTML = configurationSummary({automation:{deploy:{configurationRoot:form.elements.configurationRoot.value,sharedFiles:files}}}) + `<p class="fine-print">${Object.keys(env).length || Object.keys(directories).length ? 'These files stay in place when your project code changes:' : form.elements.stateless.checked ? 'This app is marked as stateless: no data to keep between updates.' : 'No app data paths configured yet. Open Advanced if detection cannot find your storage.'}</p><div class="data-summary-list">${[...Object.entries(env),...Object.entries(directories)].map(([name,value]) => `<div><span title="${esc(name)}">${label(name)}</span><code>${esc(value)}</code></div>`).join('')}</div><p class="fine-print">${paths.length ? `${paths.length} data path${paths.length === 1 ? '' : 's'} backed up before each update.` : 'No paths are backed up before updates.'}</p>${warnings.length ? `<details class="data-setup-notes"><summary>Setup notes to review (${warnings.length})</summary>${warnings.map(w => `<p class="fine-print">${esc(w)}</p>`).join('')}</details>` : ''}`;
  }
  async function detectSettings(id) {
    const form = $('#automation-form'); if (!form || form.dataset.id !== id) return;
    const names = ['repository','branch','sharedEnv','paths','sharedFiles','sharedDirectories'], before = Object.fromEntries(names.map(name => [name,form.elements[name].value]));
    const save = form.querySelector('[type="submit"]'), detect = form.querySelector('[data-action="ops-detect"]');
    save.disabled = true; detect.disabled = true;
    try {
      const result = await api(`/services/${id}/automation-detection`);
      if (!form.isConnected) return;
      const fill = (name, value, empty) => { const field = form.elements[name]; if (value && field.value === before[name] && empty(field.value)) { field.value = value; return true; } return false; };
      fill('repository',result.repository,v => !v.trim());
      if (!before.repository.trim()) fill('branch',result.branch,v => !v.trim() || v === 'main');
      // A field with invalid JSON counts as filled in: detection never overwrites what the user typed.
      const emptyJson = v => { try { return Object.keys(JSON.parse(v || '{}')).length === 0; } catch { return false; } };
      fill('sharedFiles',JSON.stringify(result.sharedFiles || {},null,2),emptyJson);
      fill('sharedDirectories',JSON.stringify(result.sharedDirectories || {},null,2),emptyJson);
      if (!form.elements.stateless.checked) {
        const changedEnv = Object.keys(result.sharedEnv || {}).length && fill('sharedEnv',JSON.stringify(result.sharedEnv,null,2),emptyJson);
        let env = null; try { env = JSON.parse(form.elements.sharedEnv.value || '{}'); } catch { /* Invalid JSON: leave the paths as they are. */ }
        const matches = !!env && Object.entries(env).every(([name,value]) => result.sharedEnv?.[name] === value);
        const changedPaths = matches && result.paths?.length && fill('paths',result.paths.join('\n'),v => !v.trim());
        if (changedEnv || changedPaths) form.elements.persistentDataReviewed.checked = false;
      }
      form.dataset.detectionWarnings = JSON.stringify(result.warnings || []);
      try { dataSummary(form); } catch { $('#ops-detection').textContent = 'Check the JSON paths in Advanced.'; }
    } catch (error) {
      if (form.isConnected) { $('#ops-detection').textContent = `Could not detect settings: ${error.message}. Set the paths in Advanced.`; }
    } finally { if (form.isConnected) { save.disabled = false; detect.disabled = false; syncBackupFormValidation(form); } }
  }
  document.addEventListener('input',event => {
    const form = event.target.closest('#automation-form, #backup-settings-form');
    if (!form) return;
    if (form.id === 'automation-form' && form.elements.sharedEnv && ['sharedEnv','sharedFiles','sharedDirectories','configurationRoot','paths','stateless'].includes(event.target.name)) {
      form.elements.persistentDataReviewed.checked = false;
      try { dataSummary(form); } catch { $('#ops-detection').textContent = 'Check the JSON paths in Advanced.'; }
    }
    if (event.target.name === 'paths') {
      const noteEl = form.querySelector('[data-backup-detect-note]');
      if (noteEl) { noteEl.textContent = ''; noteEl.hidden = true; }
    }
    if (['paths', 'intervalHours', 'keep'].includes(event.target.name)) syncBackupFormValidation(form);
  });
  document.addEventListener('change',event => {
    const form = event.target.closest('#automation-form, #backup-settings-form');
    if (form && ['paths', 'intervalHours', 'keep'].includes(event.target.name)) syncBackupFormValidation(form);
  });
  function mountService(form,s) {
    form.dataset.automation = JSON.stringify(s.automation || {});
    const adv = $('#service-advanced-details') || $('#service-form details');
    if (['website','custom','bot'].includes(s.type) && adv) adv.insertAdjacentHTML('afterbegin',configurationSummary(s));
    if (adv) adv.insertAdjacentHTML('beforeend',`<label for="service-shutdown">Shutdown strategy (primary process)</label><select id="service-shutdown" name="shutdown"><option value="force">Force owned process tree (legacy)</option><option value="ctrlC" ${s.shutdown === 'ctrlC' ? 'selected' : ''}>Graceful Ctrl+C</option></select><label for="service-health">HTTP health check (primary process; JSON)</label><textarea id="service-health" name="health" rows="4" spellcheck="false">${esc(JSON.stringify(s.health || {},null,2))}</textarea><small>Example: {"url":"http://127.0.0.1:3001/health","status":200,"intervalSec":30,"timeoutSec":5,"failures":3,"restart":false}. Use a read-only endpoint. Extra processes have their own health settings.</small>`);
  }
  function renderNetwork() {
    $('#main').innerHTML = window.HavenDashboardUI.networkIntro() + `<details class="panel advanced-network"><summary>Advanced routing & diagnostics</summary><p class="fine-print">Inspect local tools, export routing fragments, or configure an existing tunnel by ID.</p>` +
      `<section class="panel settings-panel"><h2>Inspect this computer</h2><p>Caddy routes requests to apps. Cloudflare Tunnel connects the server to Cloudflare over outbound connections, so websites need no port forwarding. Inspect this page on the actual server.</p><form id="network-inspect-form">${area('configPaths','Optional config paths (one per line)','',2)}<button class="button primary" type="submit">Inspect Caddy, cloudflared & runtimes</button></form><div id="network-result">${network ? networkResult(network) : ''}</div></section>` +
      `<section class="panel settings-panel domain-panel"><h2>Connect a public hostname</h2><p>Preview a route without changing Caddy or Cloudflare. Website tunnels do not carry UDP game traffic.</p><form id="routing-form"><div class="form-grid">${input('hostname','Public hostname','','text',HOST)}${input('port','Local application port',3000,'number',PORT)}<div><label for="ops-mode">Route</label><select id="ops-mode" name="mode"><option value="direct">Tunnel → application</option><option value="caddy">Tunnel → Caddy → application</option></select></div>${input('caddyPort','Caddy HTTP port (local)',8080,'number',PORT)}</div><div class="modal-actions"><span></span><button class="button primary" type="submit">Preview & export route</button></div></form><div id="routing-result"></div></section>` +
      `<section class="panel settings-panel domain-panel"><h2>Dashboard-managed Cloudflare Tunnel</h2><p>Uses your saved Cloudflare token. Requires Account Cloudflare Tunnel read/edit, Zone Read and DNS Edit permissions. Locally managed YAML tunnels use the exported fragment above.</p><form id="tunnel-form"><div class="form-grid">${input('account','Cloudflare account ID','','text','required spellcheck="false" autocomplete="off"')}${input('tunnel','Tunnel ID','','text','required spellcheck="false" autocomplete="off"')}${input('zone','Cloudflare DNS zone ID','','text','required spellcheck="false" autocomplete="off"')}${input('hostname','New hostname','','text',HOST)}${input('port','Application port',3000,'number',PORT)}<div><label for="tunnel-mode">Route target</label><select id="tunnel-mode" name="mode"><option value="direct">Application directly</option><option value="caddy">Through Caddy</option></select></div>${input('caddyPort','Existing Caddy HTTP port',8080,'number',PORT)}</div><div class="modal-actions"><button type="button" class="button" data-action="tunnel-list">List account tunnels</button><button type="submit" class="button primary">Review tunnel & DNS changes</button></div></form><div id="tunnel-result"></div></section></details>`;
    renderConnectors();
  }
  // Managed tunnel connectors on Connections; refresh() patches them so state, usage and Start/Stop stay current.
  function renderConnectors() {
    const connectors = state.services.filter(s => s.cloudflareTunnel), holder = $('#ops-connectors');
    if (!connectors.length) { holder?.remove(); return; }
    const html = `<h2>Managed tunnel connectors</h2>${connectors.map(s=>`<div class="preference-row"><div><strong>${esc(s.name)}</strong><p>${badge(s)} · CPU ${percent(s.cpu)} · RAM ${bytes(s.memory)}</p></div><div class="row-actions">${actions(s)}</div></div>`).join('')}`;
    if (holder) { const restoreFocus = preserveMainFocus(); patchHTML(holder, html); restoreFocus(); }
    else $('.advanced-network')?.insertAdjacentHTML('beforebegin', `<section id="ops-connectors" class="panel settings-panel domain-panel">${html}</section>`);
  }
  function networkResult(result) {
    // Missing lists render as empty sections instead of breaking the template.
    const programs = asList(result?.programs), services = asList(result?.services), processes = asList(result?.processes), configs = asList(result?.configs);
    const rows = [...services.map(s => [s.displayName || s.name,s.status || 'Unknown']),...processes.map(p => [p.name,`Running · PID ${p.pid ?? '?'}`])].filter(([a]) => a);
    if (!programs.length && !rows.length && !configs.length) return `<div class="maintenance-empty">${icon('activity')}<div><strong>Nothing to report</strong><p>${esc(result?.explanation || 'Stuurhut found no Caddy, cloudflared or runtime details on this computer. Run the inspection on the actual server.')}</p></div></div>`;
    return `<div class="network-tools">${programs.map(p=>`<article class="network-tool"><strong>${esc(p.name || 'Unknown tool')}</strong><small>${esc(p.path || 'Not found on this computer')}</small></article>`).join('')}</div>${result.explanation ? `<div class="notice">${esc(result.explanation)}</div>` : ''}${rows.length ? `<div class="table-scroll"><table><thead><tr><th>COMPONENT</th><th>STATE / PATH</th></tr></thead><tbody>${rows.map(([a,b]) => `<tr><td>${esc(a)}</td><td><code>${esc(b)}</code></td></tr>`).join('')}</tbody></table></div>` : ''}${configs.map(c => `<details><summary>${esc(c.file || 'Config file')}</summary><pre>${esc(JSON.stringify(c.routes ?? [],null,2))}</pre></details>`).join('')}<p class="fine-print">Inspection only returns tool paths, states and recognizable local routes.</p>`;
  }
  function routingResult(plan) {
    const code = [plan?.ingress,plan?.caddy].filter(Boolean).join('\n\n');
    if (!plan?.instructions && !code) return `<div class="notice warning" role="alert">Stuurhut returned no route preview. Check the hostname and port, then try again.</div>`;
    return `${plan.instructions ? `<div class="notice">${esc(plan.instructions)}</div>` : ''}${code ? `<pre>${esc(code)}</pre>` : ''}${plan.exportedTo ? `<small>Exported to ${esc(plan.exportedTo)}</small>` : ''}`;
  }
  function tunnelList(result) {
    const items = asList(Array.isArray(result) ? result : result?.items || result?.tunnels || result?.result);
    if (!items.length) return `<div class="maintenance-empty">${icon('network')}<div><strong>No tunnels found</strong><p>This Cloudflare account has no tunnels the saved token can read.</p></div></div>`;
    return `<ul class="tunnel-list" aria-label="Account tunnels">${items.map(t => { const id = String(t.id || t.tunnelId || ''); return `<li><div><strong>${esc(t.name || id || 'Unnamed tunnel')}</strong><small>${esc([id,t.status].filter(Boolean).join(' · '))}</small></div>${id ? `<button type="button" class="button small" data-action="tunnel-use" data-tunnel="${esc(id)}">Use this tunnel</button>` : ''}</li>`; }).join('')}</ul>`;
  }
  function backupSettings(id, { autoDetect = false } = {}) {
    const s = state.services.find(s => s.id === id); if (!s) return;
    const b = s.automation?.backup || {}, hours = b.intervalHours || 0;
    const intervals = [...new Set([0,6,12,24,48,168,hours])].sort((a,b) => a-b);
    const supportsOnline = s.type === 'minecraft' && s.gamePreset !== 'velocity';
    showModal(modalHead('DATA BACKUPS',esc(s.name)) + `<form id="backup-settings-form" data-id="${id}"><p>Choose what to back up and how often.</p><div class="backup-settings-fields"><div class="plan-section-title"><h3>Backup paths</h3><button type="button" class="button small" data-action="ops-detect-backups" data-id="${id}">Auto-detect folders</button></div>${area('paths','Files and folders to back up',(b.paths || []).join('\n'),4)}<p class="field-error-note" data-backup-paths-error role="alert" hidden></p><p class="field-detect-note" data-backup-detect-note role="status" hidden></p><p class="fine-print">Enter one full path per line. Include databases, uploads, configuration or game worlds. External databases need their own backup tools.</p><div class="form-grid"><div><label for="backup-interval">Backup schedule</label><select id="backup-interval" name="intervalHours">${intervals.map(value => `<option value="${value}" ${value === hours ? 'selected' : ''}>${value === 0 ? 'Manual only' : value === 24 ? 'Every day' : value === 168 ? 'Every week' : `Every ${value} hours`}</option>`).join('')}</select></div><div><label for="backup-keep">Backups to keep</label><input id="backup-keep" name="keep" type="number" min="1" max="100" step="1" value="${b.keep || 7}" required></div></div>${supportsOnline ? `<label class="setup-check"><input type="checkbox" name="online" ${b.online ? 'checked' : ''}><span>Online hot backup without stopping (flushes chunks with <code>save-off</code> / <code>save-all flush</code> while players stay connected)</span></label>` : ''}</div><div class="backup-settings-note">${icon('shield')}<p>${supportsOnline ? 'With online hot backup on, Stuurhut flushes world chunks on a running Minecraft server without disconnecting players. Otherwise it briefly stops the server, copies and verifies the data, and restarts it.' : 'Stuurhut briefly stops the project, copies the selected data, verifies the backup, then restarts it if it was running.'} The oldest backups are deleted once there are more than the number to keep.</p></div><div class="modal-actions"><button type="button" class="button" data-action="close">Cancel</button><p class="field-error-note backup-save-reason" data-backup-save-warning hidden></p><button type="submit" class="button primary">Save backup settings</button></div></form>`,true);
    const form = $('#backup-settings-form');
    syncBackupFormValidation(form);
    if (autoDetect || !(b.paths || []).length) detectBackupFolders(id, form, { silent: !autoDetect });
  }
  async function backups(id) {
    const list = await api(`/services/${id}/backups`), s = state.services.find(s => s.id === id);
    showModal(modalHead('SAVED BACKUPS',esc(s?.name || 'Project backups')) + `<p>Restore a backup, download it as a <code>.zip</code>, or delete it. Stuurhut verifies a backup before restoring it and keeps your current data alongside.</p><div class="backup-library-heading"><strong>${list.length} saved backup${list.length === 1 ? '' : 's'}</strong><span>Newest first</span></div><div class="backup-library">${list.slice().sort((a,b) => b.at-a.at).map(b => `<article class="backup-library-entry"><div class="backup-library-title"><span class="maintenance-task-icon">${icon('shield')}</span><div><strong>${new Date(b.at).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})}</strong><small>${bytes(b.bytes)} · ${b.paths.length} data path${b.paths.length === 1 ? '' : 's'}${b.online ? ' · Hot backup' : ''}</small></div><div class="inline"><button class="button small" data-action="ops-backup-download" data-id="${id}" data-backup="${b.id}">${icon('download')}Download .zip</button><button class="button small" data-action="ops-restore" data-id="${id}" data-backup="${b.id}" ${s?.busy ? 'disabled' : ''}>Restore</button><button class="button small danger" data-action="ops-backup-delete" data-id="${id}" data-backup="${b.id}" ${s?.busy ? 'disabled' : ''}>Delete</button></div></div><details><summary>Included files and folders</summary>${b.paths.map(p => `<code>${esc(p)}</code>`).join('')}</details></article>`).join('') || `<div class="maintenance-empty">${icon('folder')}<div><strong>No saved backups yet</strong><p>Choose what to back up in Backup settings, then use Back up now.</p></div></div>`}</div><div class="modal-actions"><span class="fine-print">Code releases are managed separately.</span><button class="button" data-action="close">Done</button></div>`,true);
  }
  const commandHistory = [];
  let commandHistoryIndex = -1;
  function consoleQuick(s) {
    const targets = (s.components || [s]).map(c => [c.id, `${c.label || c.name} · stdin`]).concat([['rcon', `RCON${s.rconConfigured ? ' · ready' : ''}`]]), chosen = s.rconConfigured ? 'rcon' : targets[0][0];
    return `<form id="console-form" class="console-quick" data-id="${s.id}" autocomplete="off"><span class="console-prompt" aria-hidden="true">${icon('chevron')}</span><input id="console-command" name="command" required maxlength="500" placeholder="Type a command, e.g. list" aria-label="Console command" autocomplete="off" spellcheck="false" enterkeyhint="send"><select id="console-target" name="target" aria-label="Send to">${targets.map(([v,l]) => `<option value="${esc(v)}" ${v === chosen ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select><button class="button small primary" type="submit">Send</button><button type="button" class="icon-button console-quick-rcon" data-action="ops-rcon-config" data-id="${s.id}" aria-label="Configure RCON" title="Configure RCON">${icon('settings')}</button></form><pre id="console-response" class="console-quick-response" aria-live="polite"></pre>`;
  }
  const alertPermission = () => window.Notification ? Notification.permission : 'unsupported';
  const alertsOn = () => alertPermission() === 'granted' && localStorage.getItem('haven-desktop-alerts') === 'yes';
  function alertStatus(permission = alertPermission()) {
    const on = localStorage.getItem('haven-desktop-alerts') === 'yes';
    return permission === 'unsupported' ? 'Desktop alerts are not supported in this browser.' : permission === 'denied' ? 'Alerts blocked in browser settings. Allow notifications for this site, then try again.' : permission === 'granted' && on ? 'Desktop alerts are on while Stuurhut is open.' : permission === 'granted' ? 'Desktop alerts are off.' : 'Desktop alerts are off. Your browser asks for permission first.';
  }
  function consoleForm(s) { const rcon = !!s.rconConfigured; return `<details class="console-controls"><summary>Send console${rcon ? ' / RCON' : ''} command</summary><form id="console-form" data-id="${s.id}"><label for="console-target">Target</label><select id="console-target" name="target">${(s.components || [s]).map(c => `<option value="${c.id}">${esc(c.label || c.name)} · stdin</option>`).join('')}${rcon ? '<option value="rcon" selected>Local Source / Minecraft RCON · ready</option>' : ''}</select><label for="console-command">One command <span class="fine-print">(Up/Down arrows browse history)</span></label><input id="console-command" name="command" required maxlength="500" placeholder="${rcon ? 'list' : 'help'}" autocomplete="off"><div class="inline"><button class="button small" type="submit">Send command</button>${rcon ? button('ops-rcon-config','Configure RCON',s.id) : ''}</div><pre id="console-response"></pre></form>${rcon ? '<p class="fine-print">Source &amp; Minecraft RCON return command responses directly. Rust uses WebSocket RCON.</p>' : ''}</details>`; }
  async function click(event) {
    const b = event.target.closest('[data-action]'); if (!b || b.disabled) return; const { action,id } = b.dataset;
    // Offline, app.js already explains that actions cannot reach Stuurhut.
    if (document.body.classList.contains('is-offline')) return;
    try {
      if (action === 'ops-profiles') {
        const head = modalHead('PROJECT SUPPORT','Supported project types'), retry = `<div class="modal-actions"><button type="button" class="button" data-action="close">Close</button><button type="button" class="button primary" data-action="ops-profiles">Try again</button></div>`;
        let profiles; try { profiles = asList(await api('/profiles')); } catch (error) { showModal(head + `<div class="notice warning" role="alert"><strong>Could not load project types</strong><br>${esc(error.message)}</div>${retry}`,true); return; }
        showModal(head + `<p class="fine-print">Stuurhut recognises these project types when you add or detect a project.</p>` + (profiles.map(p => `<div class="operation-entry"><div><strong>${esc(p.name)}</strong><p>${esc(p.details || '')}</p></div></div>`).join('') || `<div class="maintenance-empty">${icon('folder')}<div><strong>No project types reported</strong><p>Stuurhut did not return any supported project types. Try again later.</p></div></div>`),true);
      }
      if (action === 'ops-refresh') { await window.refresh(); render(); }
      if (action === 'ops-config') await configure(id);
      if (action === 'ops-config-advanced') await configureAdvanced(id);
      if (action === 'ops-updates') updates(id);
      if (action === 'ops-demo-error') { const result = await api(`/services/${id}/demo-update-error`,'POST',{}); toast(result.message); }
      if (action === 'ops-detect') await detectSettings(id);
      if (action === 'ops-detect-backups') await detectBackupFolders(id, b.closest('form'), { silent: false });
      if (action === 'ops-backups') await backups(id);
      if (action === 'ops-backup-config') backupSettings(id, { autoDetect: b.dataset.autodetect === '1' });
      if (action === 'ops-disable-backup-schedule') {
        const s = state.services.find(v => v.id === id); if (!s) return;
        const current = s.automation || {};
        b.disabled = true;
        await api(`/services/${id}/automation`,'PUT',{...current,backup:{...current.backup,paths:current.backup?.paths || [],intervalHours:0,keep:current.backup?.keep || 7}});
        await window.refresh();
        if (page === 'operations') render();
        toast('Scheduled backups turned off.');
      }
      if (action === 'ops-notifications') {
        const status = $('#ops-alert-status');
        if (alertsOn()) {
          localStorage.setItem('haven-desktop-alerts','no'); alertNote = null;
          const text = alertStatus(); if (status) status.textContent = text; b.textContent = 'Enable desktop alerts';
          toast(text);
        } else {
          const permission = window.Notification ? await Notification.requestPermission() : 'unsupported';
          localStorage.setItem('haven-desktop-alerts',permission === 'granted' ? 'yes' : 'no');
          // The note only stands while the browser permission is unchanged; after that the live status shows.
          const text = permission === 'default' ? 'Permission was dismissed. Desktop alerts stay off.' : alertStatus(permission); alertNote = { permission, text };
          if (status) status.textContent = text; if (b.isConnected) b.textContent = alertsOn() ? 'Turn off desktop alerts' : 'Enable desktop alerts';
          toast(text,permission !== 'granted');
        }
      }
      if (['ops-backup','ops-deploy','ops-rollback','ops-gameUpdate','ops-restore','ops-recoverRestore'].includes(action)) {
        const kind = action.slice(4), project = state.services.find(s => s.id === id);
        confirmDialog(`${kind === 'recoverRestore' ? 'Recover original data from interrupted restore' : kind === 'restore' ? 'Restore backup' : kind === 'rollback' ? 'Roll back code' : kind === 'gameUpdate' ? 'Update game server' : kind === 'deploy' ? 'Update to latest commit' : 'Back up data'}?`,`${project.name}: ${kind === 'deploy' ? `Build the latest branch commit, then briefly restart the ${project.type === 'bot' ? 'bot' : 'website'} and check readiness.` : 'This can briefly stop the project.'} ${kind === 'rollback' ? 'Data stays as it is. Check that the older code still works with it.' : kind === 'restore' ? 'This backup replaces the data in your backup paths. Current data is kept alongside it.' : kind === 'deploy' ? 'The repository can run install and build scripts on this computer. Review shared paths and health checks first.' : 'It runs as a background task.'}`,async () => { await api(`/services/${id}/${kind}`,'POST',kind === 'restore' ? { backupId:b.dataset.backup } : {}); closeModal();
          if (['backup','restore'].includes(kind)) { pendingTasks.push({ id:`local-${kind}-${Date.now()}`, kind, serviceId:id, name:project.name, state:'queued', message:'Waiting to start…', at:Date.now() }); toast(`${kind === 'backup' ? 'Backup' : 'Restore'} queued. Track it in Recent tasks.`); }
          if (kind === 'deploy' || kind === 'gameUpdate') { await window.refresh(); updates(id); } else if (page === 'project') { await window.refresh(); } else { await window.refresh(); if (page === 'operations') render(); } },['restore','rollback'].includes(kind));
      }
      if (action === 'ops-rcon-config') showModal(modalHead('LOCAL RCON','Connect a game console') + `<form id="rcon-config-form" data-id="${id}">${input('rconPort','RCON TCP port',25575,'number')}${input('password','RCON password','','password')}<p class="fine-print">Enable RCON in the game configuration first and restrict it to local access. The password is encrypted for this Windows account and computer.</p><div class="modal-actions"><span></span><button class="button primary">Save RCON connection</button></div></form>`);
      if (action === 'tunnel-list') { const acc = $('#tunnel-form [name="account"]'); if (!acc.reportValidity()) return; const list = await api('/network/tunnels','POST',{ account:acc.value.trim() }); $('#tunnel-result').innerHTML = tunnelList(list); }
      if (action === 'tunnel-use') { const field = $('#tunnel-form [name="tunnel"]'); field.value = b.dataset.tunnel; field.focus(); toast('Tunnel ID filled in.'); }
      if (action === 'service-setup') {
        const status = await api('/service/status');
        showModal(modalHead('WINDOWS SERVICE','Run Stuurhut before sign-in') + `<p>Install on the actual server from an elevated PowerShell window, using the same Windows account as your project files and saved integrations.</p><pre>${esc(`Installed: ${status.installed == null ? 'unknown' : status.installed ? 'yes' : 'no'}\nStatus: ${status.status || 'unknown'}\nScript: ${state.root}\\scripts\\service.ps1`)}</pre><p class="fine-print">Prepare compiles the bundled service wrapper without installing or starting it. Stop the old background manager and disable its Startup shortcut before starting the service. Windows account service-logon rights may need configuration.</p>${button('service-prepare','Prepare service files')}<pre id="service-result"></pre>`,true);
      }
      if (action === 'service-prepare') { b.disabled = true; const result = await api('/service/prepare','POST',{}); $('#service-result').textContent = `${JSON.stringify(result,null,2)}\n\nOn the server, run the returned installScript in elevated PowerShell with -Action Install, then -Action Start. For custom data/port, supply -DataDirectory and -Port.`; }
    } catch (error) { toast(error.message,true); } finally { if (b?.isConnected) b.disabled = false; }
  }
  // Shared env, files and folders must be JSON objects; mark the field instead of failing the save with a script error.
  function invalidSharedJson(form) {
    for (const name of ['sharedEnv','sharedFiles','sharedDirectories']) {
      const field = form.elements[name]; if (!field) continue;
      let ok = true;
      try { const value = JSON.parse(field.value.trim() || '{}'); ok = !!value && typeof value === 'object' && !Array.isArray(value); } catch { ok = false; }
      field.setCustomValidity(ok ? '' : 'Enter a JSON object, for example {"uploads": "data/uploads"}.');
      if (ok) continue;
      for (let d = field.closest('details'); d; d = d.parentElement?.closest('details')) d.open = true;
      field.focus(); field.reportValidity(); return field;
    }
    return null;
  }
  async function submit(event) {
    const form = event.target; if (!['website-updates-form','backup-settings-form','automation-form','network-inspect-form','routing-form','tunnel-form','console-form','rcon-config-form'].includes(form.id)) return;
    if (document.body.classList.contains('is-offline')) { event.preventDefault(); return toast('Stuurhut is not reachable right now. Your changes are kept here; save again once the connection is back.', true); }
    event.preventDefault(); const data = Object.fromEntries(new FormData(form)), id = form.dataset.id, submit = form.querySelector('[type="submit"]') || form.querySelector('button'); if (submit) submit.disabled = true;
    try {
      if (form.id === 'backup-settings-form') {
        const current = state.services.find(s => s.id === id).automation || {};
        const paths = data.paths.split(/\r?\n/).map(p => p.trim()).filter(Boolean);
        if (!syncBackupFormValidation(form)) {
          const bad = form.querySelector('[aria-invalid="true"]') || form.elements.paths; bad?.closest('details')?.setAttribute('open','');
          bad?.scrollIntoView({ behavior: 'smooth', block: 'center' }); bad?.focus();
          throw new Error(form.querySelector('[data-backup-save-warning]')?.textContent || 'Fix the backup settings to save.');
        }
        const onlinePatch = data.online === 'on' ? { online:true } : current.backup?.online !== undefined ? { online:false } : {};
        await api(`/services/${id}/automation`,'PUT',{...current,backup:{...current.backup,paths,intervalHours:Number(data.intervalHours),keep:Number(data.keep),...onlinePatch}});
        closeModal(); await window.refresh(); if (page === 'operations') render(); toast('Backup settings saved.');
      }
      if (form.id === 'website-updates-form') {
        form.dataset.pendingSettings = '';
        $('#ops-simple-result').textContent = data.enabled === 'on' ? 'Setting up automatic updates…' : 'Saving update settings…';
        const saved = await api(`/services/${id}/update-settings`,'PUT',{repository:data.repository,enabled:data.enabled === 'on',intervalMinutes:Number(data.intervalMinutes)});
        closeModal(); await window.refresh(); toast(saved.pendingUpdateSettings ? settingsMessage(saved) : data.enabled === 'on' ? 'Automatic updates are on.' : 'Update settings saved.');
      }
      if (form.id === 'automation-form') {
        const current = state.services.find(s => s.id === id).automation || {};
        const paths = data.paths.split(/\r?\n/).map(p => p.trim()).filter(Boolean);
        if (!syncBackupFormValidation(form)) {
          const bad = form.querySelector('[aria-invalid="true"]') || form.elements.paths; bad?.closest('details')?.setAttribute('open','');
          bad?.scrollIntoView({ behavior: 'smooth', block: 'center' }); bad?.focus();
          throw new Error(form.querySelector('[data-backup-save-warning]')?.textContent || 'Fix the backup settings to save.');
        }
        if (!isGame(state.services.find(s => s.id === id)) && invalidSharedJson(form)) return;
        const onlinePatch = data.online === 'on' ? { online:true } : current.backup?.online !== undefined ? { online:false } : {};
        await api(`/services/${id}/automation`,'PUT',{ backup:{ paths,intervalHours:Number(data.intervalHours),keep:Number(data.keep),...onlinePatch }, deploy: isGame(state.services.find(s => s.id === id)) ? current.deploy : { repository:data.repository,branch:data.branch,intervalMinutes:Number(data.intervalMinutes),sharedEnv:JSON.parse(data.sharedEnv || '{}'),sharedFiles:JSON.parse(data.sharedFiles || '{}'),sharedDirectories:JSON.parse(data.sharedDirectories || '{}'),configurationRoot:data.configurationRoot.trim(),stateless:data.stateless === 'on',enabled:data.enabled === 'on',persistentDataReviewed:data.persistentDataReviewed === 'on' }, ...(data.readinessProcess !== undefined ? { readiness:{ processId:data.readinessProcess,url:data.readinessUrl,status:Number(data.readinessStatus) } } : {}), maintenance:{ restartHours:Number(data.restartHours), restartAt:String(data.restartAt || '').trim(), warnMinutes:Number(data.warnMinutes || 0), updateHours:Number(data.updateHours || 0) }, dependsOn:[...form.querySelector('[name="dependsOn"]').selectedOptions].map(o => o.value), alerts:{ cpuPercent:Number(data.cpuPercent),memoryMB:Number(data.memoryMB) } }); closeModal(); await window.refresh(); if(page === 'operations') render(); toast('Settings saved.');
      }
      if (form.id === 'network-inspect-form') { network = await api('/network/inspect','POST',{ paths:data.configPaths.split(/\r?\n/).map(p => p.trim()).filter(Boolean) }); $('#network-result').innerHTML = networkResult(network); }
      if (form.id === 'routing-form') { const plan = await api('/network/routing','POST',data); $('#routing-result').innerHTML = routingResult(plan); }
      if (form.id === 'tunnel-form') {
        const preview = await api('/network/tunnels/preview','POST',data);
        if (!preview?.id) throw new Error('Stuurhut could not prepare this tunnel change. Check the IDs and hostname, then try again.');
        const rules = Number.isFinite(preview.existingRules) ? ` and keeps ${preview.existingRules} existing tunnel rule${preview.existingRules === 1 ? '' : 's'}` : '';
        confirmDialog('Add tunnel route and DNS?',`${preview.hostname || data.hostname} → ${preview.service || `port ${data.port}`}. Adds a proxied CNAME${preview.dns?.content ? ` to ${preview.dns.content}` : ''}${rules}. ${preview.mode === 'caddy' ? 'The Caddy route must already be installed and validated.' : ''}`,async () => { await api('/network/tunnels/apply','POST',{ id:preview.id }); closeModal(); toast('Tunnel route and DNS record added.'); });
      }
      if (form.id === 'console-form') {
        const cmd = String(data.command || '').trim();
        if (cmd && commandHistory.at(-1) !== cmd) { commandHistory.push(cmd); if (commandHistory.length > 50) commandHistory.shift(); }
        commandHistoryIndex = -1;
        const result = data.target === 'rcon' ? await api(`/services/${id}/rcon`,'POST',{ command:data.command }) : await api(`/processes/${data.target}/console`,'POST',{ command:data.command });
        $('#console-response').textContent = result.text || 'Command sent. Check the logs for output.';
        if ($('#console-command')) $('#console-command').value = '';
      }
      if (form.id === 'rcon-config-form') { await api(`/services/${id}/rcon-config`,'POST',{ password:data.password,port:data.rconPort }); closeModal(); toast('RCON connection saved.'); }
    } catch (error) {
      if (form.id === 'website-updates-form') $('#ops-simple-result').textContent = error.code === 'UPDATE_SETUP_REQUIRED' ? `Automatic setup needs custom settings: ${(error.issues || [error.message]).join(' ')} Open Advanced settings & maintenance to configure them.` : error.message;
      if (error.code === 'UPDATE_SETUP_REQUIRED' && form.id === 'automation-form') {
        $('#ops-setup-requirements').innerHTML = `<div class="notice warning" role="alert"><strong>Fix these before automatic updates can run</strong><ul class="update-setup-list">${(error.issues || []).map(issue => `<li>${esc(issue)}</li>`).join('')}</ul></div>`;
        $('#ops-data-advanced').open = true;
      }
      if (form.id !== 'website-updates-form') toast(error.message,true);
    } finally { if (submit?.isConnected) { submit.disabled = !!(form.id === 'console-form' && submit.closest('.console-card.is-idle')); syncBackupFormValidation(form); } }
  }
  document.addEventListener('keydown', event => {
    if (event.target.id !== 'console-command' || !commandHistory.length) return;
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      commandHistoryIndex = commandHistoryIndex < 0 ? commandHistory.length - 1 : Math.max(0, commandHistoryIndex - 1);
      event.target.value = commandHistory[commandHistoryIndex] || '';
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (commandHistoryIndex < 0) return;
      commandHistoryIndex++;
      if (commandHistoryIndex >= commandHistory.length) { commandHistoryIndex = -1; event.target.value = ''; }
      else event.target.value = commandHistory[commandHistoryIndex] || '';
    }
  });
  document.addEventListener('invalid', event => { const f = event.target; if (f.matches?.('[data-host-field]') && f.validity.patternMismatch) f.setCustomValidity('Enter a hostname like app.example.com, without https:// or a path.'); },true);
  document.addEventListener('input', event => { if (event.target.matches?.('[data-host-field]')) event.target.setCustomValidity(''); });
  // toggle does not bubble: listen in the capture phase to remember which panels the user opened or closed.
  document.addEventListener('toggle', event => { const d = event.target; if (!d.matches?.('#main details[data-panel]')) return; if (d.open) collapsed.delete(d.dataset.panel); else collapsed.add(d.dataset.panel); }, true);
  document.addEventListener('click',click); document.addEventListener('submit',submit);
  return { render,renderNetwork,mountService,refresh,consoleForm,consoleQuick,updateStatus,commitInfo,hasUpdateError,configure,updateNowButton,openBackups:backups };
})();

