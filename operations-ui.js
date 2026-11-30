window.HavenOperationsUI = (() => {
  let network = null, networkPlan = null, lastEvent = localStorage.getItem('haven-last-alert') || '', firstRefresh = true;
  let inputSequence = 0;
  const seenUpdateErrors = new Map();
  const input = (name,label,value = '',type = 'text') => { const id = `ops-${name}-${inputSequence++}`; return `<div><label for="${id}">${label}</label><input id="${id}" name="${name}" type="${type}" value="${esc(value)}"></div>`; };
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
    return `<div class="configuration-summary"><p class="fine-print">Configuration folder: <code>${esc(deploy.configurationRoot || 'Not recorded yet; select the original project folder when migrating an existing release.')}</code></p>${files.length ? `<p class="fine-print">Required configuration files (contents are hidden):</p><div class="data-summary-list">${files.map(([destination,source]) => `<div><code>${esc(destination)}</code><span>from <code>${esc(source)}</code></span></div>`).join('')}</div>` : '<p class="fine-print">No shared configuration files recorded yet. Haven checks the configuration folder before each build and start.</p>'}${directories.length ? `<p class="fine-print">Shared app data folders (backed up before updates):</p><div class="data-summary-list">${directories.map(([destination,source]) => `<div><code>${esc(destination)}</code><span>from <code>${esc(source)}</code></span></div>`).join('')}</div>` : ''}${explicit.length ? `<p class="fine-print">Explicit startup configuration: ${[...new Set(explicit)].map(file => `<code>${esc(file)}</code>`).join(', ')}</p>` : ''}</div>`;
  }
  const pendingSettings = s => state.operations?.updateSettings?.[s.id] || s.pendingUpdateSettings;
  function manualUpdateReason(s) {
    if (!s.automation?.deploy?.repository) return 'Configure and save a GitHub repository first.';
    if (state.operations?.blocked?.includes(s.id)) return 'Recover the interrupted operation before updating.';
    if (pendingSettings(s)) return 'Wait for saved update settings to apply, or resolve their setup error.';
    if (s.busy || projectActivity(s)?.active || state.operations?.jobs?.some(j => j.serviceId === s.id && ['queued','running'].includes(j.state))) return 'Wait for the current project operation to finish.';
    if (!['running','stopped'].includes(s.state)) return 'The project must be fully running under Haven or stopped before updating.';
    if (setupIssues(s).length) return 'Complete update setup before updating.';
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
    const reason = dirty ? 'Save update settings before updating now.' : manualUpdateReason(s);
    button.disabled = !!reason; button.title = reason || 'Check the saved branch and install a new commit now';
  }
  const settingsMessage = s => {
    const pending = pendingSettings(s);
    return !pending ? '' : pending.state === 'error' ? `Update settings need attention: ${pending.message}` : pending.state === 'applying' ? 'Applying your saved update settings…' : state.operations?.blocked?.includes(s.id) ? 'Settings saved. They will apply automatically after project recovery is complete.' : 'Settings saved. They will apply automatically after the current project operation finishes.';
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
    const message = blocked ? 'Automatic updates are paused. Open Updates & backups to review recovery.' : setup ? 'Updates are waiting for these settings. Website code and data have not been changed.' : pending && !active ? settingsMessage(s) : job?.message || check?.message || (check?.state === 'current' ? 'The latest check found no new commits on this branch.' : deploy.enabled ? 'Waiting for the first branch check. Only new commits trigger an update.' : detailed ? 'Enable automatic updates to check your branch on a schedule.' : '');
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
    return `<section class="project-update-status ${working ? 'is-working' : ''} ${failed ? 'has-error' : ''}" aria-label="${esc(s.name)} update status" role="${failed ? 'alert' : 'status'}"><div class="update-status-heading"><span class="update-indicator" aria-hidden="true">${icon(failed ? 'close' : working ? 'restart' : 'activity')}</span><strong>${esc(title)}</strong>${!detailed ? `<button class="text-button" data-action="ops-updates" data-id="${s.id}" aria-label="View update progress for ${esc(s.name)}">View ${icon('chevron')}</button>` : ''}</div>${setup ? `<ul class="update-setup-list">${issues.map(issue => `<li>${esc(issue)}</li>`).join('')}</ul><button class="button small" data-action="ops-config" data-id="${s.id}">Finish update setup</button>` : ''}${steps}${message ? `<p>${esc(message)}</p>` : ''}<div class="update-check-meta">${s.demoRepository ? '<span class="update-demo-label">Demo only</span>' : ''}${next ? `<span>${esc(next)}</span>` : ''}${detailed && when ? `<span>${esc(when)}</span>` : ''}${job?.sha ? `<code>${esc(job.sha.slice(0,7))}</code>` : ''}</div>${history}</section>`;
  }
  function render() {
    const restoreFocus = preserveMainFocus();
    const data = state.operations || { jobs:[],events:[],deployments:{} };
    const expanded = [...document.querySelectorAll('#main details[open][data-panel]')].map(el => el.dataset.panel);
    const projects = state.services.filter(s => !s.cloudflareTunnel && !s.parentId);
    const automatic = s => isGame(s) ? !!s.automation?.maintenance?.updateHours : !!s.automation?.deploy?.enabled;
    const dataTask = s => {
      const tasks = (data.jobs || []).filter(j => j.serviceId === s.id && ['backup','restore','recoverRestore'].includes(j.kind)).sort((a,b) => b.at-a.at);
      return tasks.find(j => ['queued','running'].includes(j.state)) || tasks[0];
    };
    const attention = s => hasUpdateError(s) || ['error','interrupted'].includes(dataTask(s)?.state) || data.deployments?.[s.id]?.switching || data.restoreRecovery?.includes(s.id) || !!s.automation?.backup?.intervalHours && !s.automation.backup.paths?.length;
    const attentionCount = projects.filter(attention).length;
    $('#main').innerHTML = heading('MAINTENANCE','Updates & backups','Keep your projects current and their data ready to restore.',button('ops-refresh',`${icon('restart')}Refresh`)) +
      `<div class="maintenance-overview" aria-label="Maintenance overview"><div class="maintenance-metric"><span class="maintenance-metric-icon">${icon('restart')}</span><div><span>Automatic updates</span><strong>${projects.filter(automatic).length}<small>of ${projects.length} projects enabled</small></strong></div></div><div class="maintenance-metric"><span class="maintenance-metric-icon">${icon('disk')}</span><div><span>Scheduled backups</span><strong>${projects.filter(s => s.automation?.backup?.intervalHours).length}<small>of ${projects.length} projects scheduled</small></strong></div></div><div class="maintenance-metric ${attentionCount ? 'needs-attention' : ''}"><span class="maintenance-metric-icon">${icon('shield')}</span><div><span>Needs attention</span><strong>${attentionCount}<small>${attentionCount ? 'Review the project details below' : 'No maintenance issues reported'}</small></strong></div></div></div>
      <div class="maintenance-section-heading"><div><h2>Your projects</h2><p>Manage code updates and data backups separately for each project.</p></div><span class="subtle-pill">${projects.length} project${projects.length === 1 ? '' : 's'}</span></div><section aria-label="Project updates and backups" class="maintenance-list">${projects.map(s => {
        const a = s.automation || {}, b = a.backup || {}, d = a.deploy || {}, release = data.deployments?.[s.id], game = isGame(s);
        const supported = !game || ['valheim','ark','palworld','rust','steamcmd'].includes(s.type);
        const busy = s.busy || data.jobs?.some(j => j.serviceId === s.id && ['queued','running'].includes(j.state));
        const recovery = release?.switching || data.blocked?.includes(s.id) || data.restoreRecovery?.includes(s.id);
        const paths = b.paths || [], autoUpdate = automatic(s);
        const task = dataTask(s), taskFailed = ['error','interrupted'].includes(task?.state);
        const backupStatus = task && task.state !== 'done' ? `<div class="maintenance-backup-status ${taskFailed ? 'has-error' : ''}" role="${taskFailed ? 'alert' : 'status'}"><strong>${task.kind === 'backup' ? 'Data backup' : 'Data restore'} ${task.state === 'error' ? 'failed' : task.state === 'interrupted' ? 'interrupted' : task.state === 'queued' ? 'queued' : 'in progress'}</strong><p>${esc(task.message)}</p></div>` : '';
        const lastBackup = (data.jobs || []).filter(j => j.serviceId === s.id && j.kind === 'backup' && j.state === 'done').sort((a,b) => b.at - a.at)[0];
        return `<article class="panel maintenance-card" aria-label="${esc(s.name)} maintenance"><header class="maintenance-project-heading"><span class="maintenance-project-icon">${icon(game ? 'game' : 'globe')}</span><div><h2>${esc(s.name)}</h2><p>${esc(typeLabels[s.type] || s.type)}${s.domain ? ` <span>·</span> ${esc(s.domain)}` : ''}</p></div>${badge(s)}</header>${recovery ? '<div class="notice warning">Recovery needs attention. Review Restore & recovery below before running another task.</div>' : ''}<div class="maintenance-columns">
          <section class="maintenance-section" aria-label="Updates for ${esc(s.name)}"><div class="maintenance-section-title"><h3>${icon('restart')}Code updates</h3><span class="maintenance-tag ${autoUpdate ? 'enabled' : ''}">${autoUpdate ? 'Automatic' : !game && !d.repository ? 'Not set up' : 'Manual'}</span></div><dl class="maintenance-detail"><div><dt>${game ? 'Update schedule' : 'Check for new commits'}</dt><dd>${autoUpdate ? `Every ${game ? `${a.maintenance.updateHours} hours` : `${d.intervalMinutes || 10} minutes`}` : 'Automatic updates are off'}</dd></div>${!game ? `<div><dt>Source branch</dt><dd>${d.repository ? `<span title="${esc(d.repository)}">${esc(d.repository.replace(/^https:\/\/github\.com\//,'').replace(/\.git$/,''))}</span> <code>${esc(d.branch || 'main')}</code>` : 'Connect a GitHub repository to get started'}</dd></div>` : ''}</dl>${supported ? updateStatus(s) : '<p class="maintenance-note">Install Minecraft upgrades separately and verify your world migration.</p>'}<div class="maintenance-section-actions">${!game && !d.repository ? button('ops-config','Set up updates',s.id,'primary') : supported ? button(game ? 'ops-gameUpdate' : 'ops-deploy',game ? 'Update game now' : s.type === 'bot' ? 'Update bot now' : 'Update website now',s.id,'',busy || recovery) : ''}<button class="text-button" data-action="ops-config" data-id="${s.id}">Update settings ${icon('chevron')}</button></div></section>
          <section class="maintenance-section" aria-label="Backups for ${esc(s.name)}"><div class="maintenance-section-title"><h3>${icon('shield')}Data backups</h3><span class="maintenance-tag ${b.intervalHours && paths.length ? 'enabled' : ''}">${!paths.length ? 'Not set up' : b.intervalHours ? 'Scheduled' : 'Manual'}</span></div><dl class="maintenance-detail"><div><dt>Backup schedule</dt><dd>${b.intervalHours ? `Every ${b.intervalHours} hours${paths.length ? '' : ' · Choose data paths first'}` : 'On demand only'}</dd></div><div><dt>Data included</dt><dd>${paths.length ? `${paths.length} file or folder path${paths.length === 1 ? '' : 's'} · Keep ${b.keep || 7} backups` : 'Choose the files and folders to back up'}</dd></div><div><dt>Latest in recent activity</dt><dd>${lastBackup ? esc(new Date(lastBackup.finishedAt || lastBackup.at).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})) : 'No completed backup in recent activity'}</dd></div></dl>${backupStatus}<p class="maintenance-note">${paths.length ? 'The project briefly stops while Haven copies and verifies its data.' : 'Include your database, uploads, configuration or game worlds.'}</p><div class="maintenance-section-actions">${button(paths.length ? 'ops-backup' : 'ops-backup-config',paths.length ? 'Back up now' : 'Set up backups',s.id,'',busy || recovery)}<button class="text-button" data-action="ops-backup-config" data-id="${s.id}" ${busy ? 'disabled' : ''}>Backup settings ${icon('chevron')}</button></div></section></div>
          <details class="maintenance-recovery" data-panel="recovery-${s.id}" ${expanded.includes(`recovery-${s.id}`) || recovery ? 'open' : ''}><summary>${icon('folder')}Restore & recovery<span>Saved backups and previous code releases</span></summary><div class="maintenance-recovery-body"><p class="fine-print">Restore a backup to replace app data. Roll back code to use an earlier release with the current data.</p><div class="maintenance-actions">${button('ops-backups','Browse saved backups',s.id)}${release?.previous ? button('ops-rollback','Roll back code',s.id,'',busy) : ''}${data.restoreRecovery?.includes(s.id) ? button('ops-recoverRestore','Recover interrupted restore',s.id,'',busy) : ''}</div>${release?.sha ? `<p class="fine-print">Installed release <code>${esc(release.sha.slice(0,12))}</code></p>` : ''}</div></details></article>`;
      }).join('') || '<div class="panel empty-state"><h2>No projects added yet</h2><p>Add a website, bot or game server to manage its updates and backups.</p><button class="button primary" data-action="add">Add project</button></div>'}</section>` +
      `<aside class="maintenance-haven"><span class="maintenance-project-icon">${icon('settings')}</span><div><strong>Haven updates</strong><p>The manager has its own update settings in App settings.</p></div><button class="button small" data-page="settings" data-settings-section="updates">Manage Haven updates ${icon('chevron')}</button></aside><section class="panel domain-panel maintenance-tasks"><div class="panel-heading"><div><h2>Recent tasks</h2><p class="fine-print">Follow updates, backups and restores here. Tasks keep running when you leave this page.</p></div><span class="subtle-pill">${(data.jobs || []).filter(j => ['queued','running'].includes(j.state)).length} active</span></div><div id="ops-jobs">${jobs(data.jobs)}</div></section>` +
      `<details class="panel activity-details" data-panel="activity" ${expanded.includes('activity') ? 'open' : ''}><summary>Activity & alerts</summary><div class="maintenance-actions">${button('ops-notifications','Enable desktop alerts')}</div><div id="ops-events">${events(data.events)}</div></details>`;
    restoreFocus();
  }
  function jobs(items = []) {
    const kinds = {deploy:'Website update',gameUpdate:'Game update',backup:'Data backup',restore:'Data restore',rollback:'Code rollback',recoverRestore:'Restore recovery',restart:'Scheduled restart'};
    const states = {done:'Completed',error:'Failed',interrupted:'Interrupted',queued:'Queued',running:'In progress'};
    return items.slice(0,12).map(j => `<div class="operation-entry maintenance-task"><span class="maintenance-task-icon">${icon(['backup','restore','recoverRestore'].includes(j.kind) ? 'shield' : 'restart')}</span><div><strong>${esc(kinds[j.kind] || 'Maintenance task')} <span>· ${esc(j.name)}</span></strong><p>${esc(j.message)}</p><time datetime="${new Date(j.at).toISOString()}">${new Date(j.at).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})}</time></div><span class="status ${j.state === 'done' ? 'running' : ['error','interrupted'].includes(j.state) ? 'error' : 'starting'}"><span></span>${esc(states[j.state] || j.state)}</span></div>`).join('') || `<div class="maintenance-empty">${icon('activity')}<div><strong>No tasks yet</strong><p>Your updates, backups and restores will appear here.</p></div></div>`;
  }
  function events(items) { return items.slice(0,50).map(e => `<div class="operation-entry"><span class="event-dot ${esc(e.level)}"></span><div><strong>${esc(e.message)}</strong><small>${new Date(e.at).toLocaleString('en-GB')}</small></div></div>`).join('') || '<p class="panel-description">No alerts. Activity appears here as projects run.</p>'; }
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
        if (installed) installed.textContent = sha ? sha.slice(0,12) : 'Not deployed by Haven yet';
      }
    }
    const settingsForm = $('#website-updates-form');
    if (settingsForm) syncManualUpdate(settingsForm);
    if (settingsForm?.dataset.pendingSettings && !settingsForm.querySelector('[type="submit"]').disabled) {
      const service = state.services.find(s => s.id === settingsForm.dataset.id);
      if (service) { $('#ops-simple-result').textContent = settingsMessage(service) || 'Saved update settings applied.'; settingsForm.dataset.pendingSettings = pendingSettings(service)?.id || ''; }
    }
    if (page === 'operations' && !$('#modal').open) render();
    if (page === 'operations') { if ($('#ops-jobs')) $('#ops-jobs').innerHTML = jobs(state.operations.jobs); if ($('#ops-events')) $('#ops-events').innerHTML = events(state.operations.events); }
    const event = state.operations?.events.find(e => e.level !== 'info');
    if (event && event.id !== lastEvent) {
      if (!firstRefresh && localStorage.getItem('haven-desktop-alerts') === 'yes' && window.Notification?.permission === 'granted') new Notification('Haven server alert',{ body:event.message });
      lastEvent = event.id; localStorage.setItem('haven-last-alert',lastEvent);
    }
    firstRefresh = false;
  }
  function updates(id) {
    const s = state.services.find(s => s.id === id);
    if (!s) return;
    const deploy = s.automation?.deploy || {}, release = state.operations?.deployments?.[id];
    const website = !isGame(s), supported = website || ['valheim','ark','palworld','rust','steamcmd'].includes(s.type);
    showModal(modalHead('PROJECT UPDATES',esc(s.name)) + `<div class="project-update-summary">${s.demoRepository ? '<p class="notice"><strong>Local demo: sample repository</strong><br>This URL is filler data, not a detected Git remote. Updates and restarts are simulated; no GitHub repository or real website is changed.</p>' : ''}<div data-project-update-progress="${id}">${updateStatus(s,true)}</div>${website ? `<dl class="maintenance-facts"><div><dt>GitHub repository</dt><dd>${esc(deploy.repository || 'Not configured yet')}</dd></div><div><dt>Branch</dt><dd>${esc(deploy.branch || 'main')}</dd></div><div><dt>Installed commit</dt><dd><code data-installed-commit>${release?.sha ? esc(release.sha.slice(0,12)) : 'Not deployed by Haven yet'}</code></dd></div><div><dt>Release switch</dt><dd>Graceful restart after the build</dd></div></dl>` : ''}<p class="fine-print">${website ? 'Update this project to the latest commit on its configured GitHub branch. The release is downloaded and built while the current project stays live. The interval checks for new commits; it does not restart an unchanged project. A failed build leaves the current project running.' : supported ? 'Install the latest game-server release after saving and backing up its world data.' : 'Minecraft upgrades require a separate installation and a verified world migration.'}</p>${website ? `<details class="configuration-details"><summary>Environment &amp; configuration files</summary>${configurationSummary(s)}</details>` : ''}</div><div class="modal-actions"><button class="button" data-action="ops-config" data-id="${id}">Configure updates</button>${supported ? `<button class="button primary" data-update-submit data-action="${website ? 'ops-deploy' : 'ops-gameUpdate'}" data-id="${id}" ${s.busy || website && manualUpdateReason(s) ? 'disabled' : ''}>${website ? 'Update to latest commit' : 'Update game server'}</button>` : ''}</div>${s.demoRepository ? `<details class="update-demo-tools"><summary>Demo testing</summary><p class="fine-print">A sample commit appears at every scheduled check. You can test a failed check on the next interval.</p><button class="button small" data-action="ops-demo-error" data-id="${id}">Fail next automatic check</button></details>` : ''}`);
  }
  async function configure(id) {
    const s = state.services.find(s => s.id === id);
    if (!s) return;
    if (isGame(s)) return configureAdvanced(id);
    const d = {...s.automation?.deploy,...pendingSettings(s)?.input};
    showModal(modalHead('AUTOMATIC PROJECT UPDATES',esc(s.name)) + `<form id="website-updates-form" data-id="${id}"><div class="modal-bento-section"><div class="plan-section-title"><h3>GitHub branch polling</h3><span class="subtle-pill">Zero-downtime build</span></div><p class="fine-print">Haven checks GitHub at your interval and automatically installs new commits. It builds while the project runs, then briefly restarts it. An unchanged commit does not restart the project.</p><div class="form-grid form-grid-repo">
      <div>${input('repository','GitHub repository URL',d.repository || '','url')}</div>
      ${input('intervalMinutes','Check interval (minutes)',d.intervalMinutes || 10,'number')}
      <p class="fine-print full">Example: <code>https://github.com/knetto/custom_anime_tracker.git</code> · Paste the main repository URL; Haven detects the branch automatically.</p>
      <div class="full preference-row"><label for="ops-simple-enabled">Automatically deploy new branch commits</label><input id="ops-simple-enabled" class="preference-switch" name="enabled" type="checkbox" role="switch" ${d.enabled ? 'checked' : ''}></div></div>
      <p class="fine-print">Haven configures detected app data, environment files and graceful shutdown automatically. Websites use HTTP readiness; bots use process survival and optional HTTP checks. If your app needs custom settings, the setup message will explain what is missing.</p></div><div id="ops-simple-result" role="status"></div>
      <div class="modal-actions"><button type="button" class="button" data-action="ops-config-advanced" data-id="${id}">Advanced settings & maintenance</button><button type="submit" class="button primary">Save automatic updates</button></div></form>`,true);
    const form = $('#website-updates-form');
    const manual = document.createElement('section');
    manual.className = 'website-manual-update';
    manual.innerHTML = `<div class="manual-update-copy"><h3>Update on demand</h3><p class="fine-print">Check the saved GitHub branch and install a new commit now, without waiting for the interval. Save any settings changes first.</p></div>${updateNowButton(s)}`;
    form.querySelector('.modal-actions').before(manual);
    form.addEventListener('input', () => syncManualUpdate(form));
    form.addEventListener('change', () => syncManualUpdate(form));
    syncManualUpdate(form);
    form.dataset.pendingSettings = pendingSettings(s)?.id || '';
    $('#ops-simple-result').textContent = settingsMessage(s);
    form.elements.repository.placeholder = 'https://github.com/knetto/custom_anime_tracker.git';
    form.elements.intervalMinutes.min = '1'; form.elements.intervalMinutes.max = '1440'; form.elements.intervalMinutes.required = true;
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
    showModal(modalHead('UPDATES & MAINTENANCE',esc(s.name)) + `<form id="automation-form" data-id="${id}"><div id="ops-setup-requirements">${setupIssues(s).length ? `<div class="notice warning"><strong>Complete before automatic updates can run</strong><ul class="update-setup-list">${setupIssues(s).map(issue => `<li>${esc(issue)}</li>`).join('')}</ul></div>` : ''}</div>${s.demoRepository ? '<p class="notice">Local demo: the GitHub URL is sample data. Automatic checks, updates, and restarts are simulated. Changes reset when this preview restarts.</p>' : ''}<div class="form-grid">
      ${!isGame(s) ? `<div class="full modal-bento-section"><div class="plan-section-title"><h3>Automatic project updates</h3><span class="subtle-pill">GitHub release</span></div><p class="fine-print">Haven checks your branch and deploys its latest commit. It prepares the release while your project runs, then briefly restarts it and checks readiness.</p><div class="form-grid form-grid-3">${input('repository','GitHub repository URL',d.repository || '')}${input('branch','Branch',d.branch || 'main')}${input('intervalMinutes','Check interval (minutes)',d.intervalMinutes || 10,'number')}</div>
      <div class="checkbox-row"><label><input name="enabled" type="checkbox" ${d.enabled ? 'checked' : ''}> Automatically deploy new branch commits</label></div></div>
      <div class="full modal-bento-section"><div class="plan-section-title"><h3>Keep app data between updates</h3><button type="button" class="button small" data-action="ops-detect" data-id="${id}">Detect settings again</button></div><p class="fine-print">Your database and uploads need to stay in the same place when the code changes. Haven detects supported settings and fills in the paths for you. Code rollback does not undo database migrations.</p><div id="ops-detection" role="status">Detecting repository and app data settings...</div>
      <details id="ops-data-advanced"><summary>Advanced: custom app data paths</summary><div class="form-grid">${area('sharedEnv','Shared environment paths (JSON)',d.sharedEnv || {})}
      ${area('sharedDirectories','Shared data folders (JSON: release-relative folder to persistent folder)',d.sharedDirectories || {})}<p class="fine-print full">New releases use the same database and upload folders. Haven backs up their original locations before switching code. Keep these folders when cleaning up old code.</p>
      ${input('configurationRoot','Configuration folder (original project folder)',d.configurationRoot || '')}${area('sharedFiles','Shared environment files (JSON: release-relative name to persistent file)',d.sharedFiles || {})}<p class="fine-print full">Haven checks this folder before builds and startup. Recorded files are required. When migrating an existing release, select the authoritative persistent folder and review conflicting files locally before saving. Explicit environment-file paths keep their startup behavior.</p>
      ${area('paths','Absolute data paths (one per line)',(b.paths || []).join('\n'))}
      <div class="full checkbox-row"><label><input name="stateless" type="checkbox" ${d.stateless ? 'checked' : ''}> Stateless application: no persistent writes or database</label></div></div></details>
      <div class="checkbox-row"><label><input name="persistentDataReviewed" type="checkbox" ${d.persistentDataReviewed ? 'checked' : ''}> I reviewed the persistent data paths for this app</label></div></div>
      <div class="full modal-bento-section"><div class="plan-section-title"><h3>HTTP readiness check</h3><span class="subtle-pill">${s.type === 'bot' ? 'Optional for bots' : 'Required for updates'}</span></div>${s.type === 'bot' ? '<p class="fine-print">Bots without an HTTP endpoint are checked for process survival for at least three seconds. This does not prove platform login. Leave the URL blank to use this check.</p>' : ''}<p class="fine-print">Enter a local URL that accepts a read-only GET and returns success when the app is ready. Use its actual HTTP port and an existing endpoint, such as /health.</p><div class="form-grid form-grid-3"><div><label for="ops-readiness-process">Readiness process</label><select id="ops-readiness-process" name="readinessProcess">${processes.map(p => `<option value="${esc(p.id)}" ${p.id === readinessProcess.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>${input('readinessUrl','HTTP readiness URL',readinessProcess.health?.url || '','url')}${input('readinessStatus','Expected HTTP status',readinessProcess.health?.status || 200,'number')}</div></div>` : `<div class="full modal-bento-section"><div class="plan-section-title"><h3>Game updates & world data</h3><button type="button" class="button small" data-action="ops-detect-backups" data-id="${id}">Auto-detect folders</button></div><p class="fine-print">Supported SteamCMD games update after a verified world backup and graceful shutdown. Minecraft upgrades require a separate installation.</p><div class="form-grid">${s.type !== 'minecraft' ? input('updateHours','SteamCMD update interval in hours (0 = off)',m.updateHours || 0,'number') : ''}${area('paths','Absolute data paths (one per line)',(b.paths || []).join('\n'))}</div><p class="field-error-note" data-backup-paths-error role="alert" hidden></p><p class="field-detect-note" data-backup-detect-note role="status" hidden></p></div>`}
      <div class="full"><p class="fine-print">These paths are used for safety snapshots during updates. Scheduled Haven backups are optional when your app already makes its own backups. Include databases, uploads, worlds, and app configuration; shared external databases need their own tooling.</p></div>
      <details class="full"><summary>Optional scheduled restarts</summary><p class="fine-print">Restart a healthy running project on a schedule. This is separate from recovery after a crash.</p><div class="form-grid">${input('restartHours','Restart interval in hours (0 = off)',m.restartHours || 0,'number')}${input('restartAt','Daily restart time (HH:MM, optional)',m.restartAt || '','time')}${isGame(s) ? input('warnMinutes','In-game player countdown warning (minutes; 0 = off)',m.warnMinutes ?? 0,'number') : ''}</div></details>
      <details class="full" ${b.intervalHours ? 'open' : ''}><summary>Optional scheduled backups <span class="backup-schedule-pill" data-backup-schedule-pill></span></summary><p class="fine-print">Leave the interval at 0 for manual and pre-update snapshots only. Existing schedules stay unchanged until you save. Haven stops the project while copying (unless online hot backup is enabled) and verifies its backup before restarting.</p><div class="form-grid">${input('intervalHours','Optional Haven backup interval (hours; 0 = off)',b.intervalHours || 0,'number')}${input('keep','Backups to retain',b.keep || 7,'number')}</div>${s.type === 'minecraft' && s.gamePreset !== 'velocity' ? `<div class="checkbox-row"><label><input name="online" type="checkbox" ${b.online ? 'checked' : ''}> Online hot backup without stopping (uses save-off / save-all flush)</label></div>` : ''}</details>
      <details class="full"><summary>Dependencies & resource alerts</summary><label for="ops-dependencies">Required shared services</label><select id="ops-dependencies" name="dependsOn" multiple>${state.services.filter(v => v.id !== id).map(v => `<option value="${v.id}" ${a.dependsOn?.includes(v.id) ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select><small>Required services must already be healthy before Start. Automatic startup orders enabled projects.</small><div class="form-grid">${input('cpuPercent','CPU threshold (%)',a.alerts?.cpuPercent || 90,'number')}${input('memoryMB','RAM threshold (MB; 0 = off)',a.alerts?.memoryMB || 0,'number')}</div></details>
      </div><div class="field-error-note save-failsafe-note" data-backup-save-warning role="alert" hidden></div><div class="modal-actions"><button type="button" class="button" data-action="close">Cancel</button><button type="submit" class="button primary">Save automation</button></div></form>`,true);
    const form = $('#automation-form');
    if (!isGame(s)) {
      form.elements.readinessStatus.min = '200'; form.elements.readinessStatus.max = '299'; form.elements.readinessStatus.required = s.type !== 'bot';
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
    const keep = Math.max(1, Number(form.elements.keep?.value || 7));
    const paths = (pathsField?.value || '').split(/\r?\n/).map(p => p.trim()).filter(Boolean);
    const missingPaths = Number.isFinite(intervalHours) && intervalHours > 0 && !paths.length;
    if (pathsField) {
      pathsField.classList.toggle('field-invalid', missingPaths);
      pathsField.setAttribute('aria-invalid', String(missingPaths));
    }
    const scheduleText = intervalHours === 24 ? 'every day (24h)' : intervalHours === 168 ? 'every week (168h)' : `every ${intervalHours}h`;
    const errEl = form.querySelector('[data-backup-paths-error]');
    if (errEl) {
      if (missingPaths) {
        errEl.textContent = `Scheduled backups are ON (${scheduleText}, keeping ${keep} backup${keep === 1 ? '' : 's'}), but no backup folder is configured. Choose at least one file or folder above, click Auto-detect, or set the backup schedule to off (0).`;
        errEl.hidden = false;
      } else {
        errEl.textContent = '';
        errEl.hidden = true;
      }
    }
    const pill = form.querySelector('[data-backup-schedule-pill]');
    if (pill) {
      pill.className = `backup-schedule-pill ${missingPaths ? 'is-error' : intervalHours > 0 ? 'is-active' : ''}`;
      pill.textContent = missingPaths
        ? `Every ${intervalHours}h · Keep ${keep} · Missing folder!`
        : intervalHours > 0
          ? `Active · Every ${intervalHours}h · Keep ${keep}`
          : 'Off (manual only)';
    }
    const saveWarn = form.querySelector('[data-backup-save-warning]');
    if (saveWarn) {
      if (missingPaths) {
        saveWarn.textContent = `Cannot save yet: scheduled backups (${scheduleText}) need at least one backup folder path, or set the interval to 0 to disable.`;
        saveWarn.hidden = false;
      } else {
        saveWarn.textContent = '';
        saveWarn.hidden = true;
      }
    }
    const submitBtn = form.querySelector('[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = missingPaths;
      submitBtn.classList.toggle('is-blocked', missingPaths);
      submitBtn.setAttribute('aria-disabled', String(missingPaths));
      submitBtn.title = missingPaths ? 'Add at least one backup folder path or set backup interval to 0 first.' : '';
    }
    if (missingPaths && form.id === 'automation-form') {
      const adv = form.querySelector('#ops-data-advanced');
      if (adv) adv.open = true;
    }
    return !missingPaths;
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
          const msg = result.warnings?.[0] || 'No world or data folders were detected yet. Enter a folder path manually.';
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
          noteEl.textContent = `Auto-detected ${additions.length} folder${additions.length === 1 ? '' : 's'} (${names}) — review and save.`;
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
    const label = name => /DATABASE|(?:^|_)DB(?:_|$)/.test(name) ? 'Database' : /UPLOAD/.test(name) ? 'Uploads' : /MEDIA/.test(name) ? 'Media' : 'App files';
    $('#ops-detection').innerHTML = configurationSummary({automation:{deploy:{configurationRoot:form.elements.configurationRoot.value,sharedFiles:files}}}) + `<p class="fine-print">${Object.keys(env).length || Object.keys(directories).length ? 'These files stay in place when your project code changes:' : form.elements.stateless.checked ? 'This app is marked as stateless: no data to keep between updates.' : 'No app data paths configured yet. Open Advanced if detection cannot find your storage.'}</p><div class="data-summary-list">${[...Object.entries(env),...Object.entries(directories)].map(([name,value]) => `<div><span title="${esc(name)}">${label(name)}</span><code>${esc(value)}</code></div>`).join('')}</div><p class="fine-print">${paths.length ? `${paths.length} data path${paths.length === 1 ? '' : 's'} included in update safety snapshots.` : 'No update safety snapshot paths configured.'}</p>${warnings.length ? `<details class="data-setup-notes"><summary>Setup notes to review (${warnings.length})</summary>${warnings.map(w => `<p class="fine-print">${esc(w)}</p>`).join('')}</details>` : ''}`;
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
      fill('sharedFiles',JSON.stringify(result.sharedFiles || {},null,2),v => Object.keys(JSON.parse(v || '{}')).length === 0);
      fill('sharedDirectories',JSON.stringify(result.sharedDirectories || {},null,2),v => Object.keys(JSON.parse(v || '{}')).length === 0);
      if (!form.elements.stateless.checked) {
        const changedEnv = Object.keys(result.sharedEnv || {}).length && fill('sharedEnv',JSON.stringify(result.sharedEnv,null,2),v => Object.keys(JSON.parse(v || '{}')).length === 0);
        const matches = Object.entries(JSON.parse(form.elements.sharedEnv.value || '{}')).every(([name,value]) => result.sharedEnv?.[name] === value);
        const changedPaths = matches && result.paths?.length && fill('paths',result.paths.join('\n'),v => !v.trim());
        if (changedEnv || changedPaths) form.elements.persistentDataReviewed.checked = false;
      }
      form.dataset.detectionWarnings = JSON.stringify(result.warnings || []);
      dataSummary(form);
    } catch (error) {
      if (form.isConnected) { $('#ops-detection').textContent = `Could not detect settings: ${error.message}. You can configure paths in Advanced.`; }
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
      `<section class="panel settings-panel"><h2>Inspect this computer</h2><p>Caddy routes requests to apps. Cloudflare Tunnel connects the server to Cloudflare over outbound connections, so websites can be reached without forwarding each application port. Inspect this page on the actual server.</p><form id="network-inspect-form">${area('configPaths','Optional config paths (one per line)','',2)}<button class="button primary" type="submit">Inspect Caddy, cloudflared & runtimes</button></form><div id="network-result">${network ? networkResult(network) : ''}</div></section>` +
      `<section class="panel settings-panel domain-panel"><h2>Connect a public hostname</h2><p>Preview a route without changing Caddy or Cloudflare. Existing routes are preserved. Website tunnels do not provide ordinary native UDP game hosting.</p><form id="routing-form"><div class="form-grid">${input('hostname','Public hostname')}${input('port','Local application port',3000,'number')}<div><label for="ops-mode">Route</label><select id="ops-mode" name="mode"><option value="direct">Tunnel → application</option><option value="caddy">Tunnel → Caddy → application</option></select></div>${input('caddyPort','Caddy HTTP port (local)',8080,'number')}</div><div class="modal-actions"><span></span><button class="button primary" type="submit">Preview & export route</button></div></form><div id="routing-result"></div></section>` +
      `<section class="panel settings-panel domain-panel"><h2>Dashboard-managed Cloudflare Tunnel</h2><p>Uses your saved Cloudflare token. Requires Account Cloudflare Tunnel read/edit, Zone Read and DNS Edit permissions. Locally managed YAML tunnels use the exported fragment above.</p><form id="tunnel-form"><div class="form-grid">${input('account','Cloudflare account ID')}${input('tunnel','Tunnel ID')}${input('zone','Cloudflare DNS zone ID')}${input('hostname','New hostname')}${input('port','Application port',3000,'number')}<div><label for="tunnel-mode">Route target</label><select id="tunnel-mode" name="mode"><option value="direct">Application directly</option><option value="caddy">Through Caddy</option></select></div>${input('caddyPort','Existing Caddy HTTP port',8080,'number')}</div><div class="modal-actions"><button type="button" class="button" data-action="tunnel-list">List account tunnels</button><button type="submit" class="button primary">Review tunnel & DNS changes</button></div></form><div id="tunnel-result"></div></section></details>`;
    const connectors=state.services.filter(s=>s.cloudflareTunnel);
    if(connectors.length) $('.advanced-network').insertAdjacentHTML('beforebegin', `<section class="panel settings-panel domain-panel"><h2>Managed tunnel connectors</h2>${connectors.map(s=>`<div class="preference-row"><div><strong>${esc(s.name)}</strong><p>${badge(s)} · CPU ${percent(s.cpu)} · RAM ${bytes(s.memory)}</p></div><div class="row-actions">${actions(s)}</div></div>`).join('')}</section>`);
  }
  function networkResult(result) { return `<div class="network-tools">${result.programs.map(p=>`<article class="network-tool"><strong>${esc(p.name)}</strong><small>${esc(p.path || 'Not found on this computer')}</small></article>`).join('')}</div><div class="notice">${esc(result.explanation)}</div><div class="table-scroll"><table><thead><tr><th>COMPONENT</th><th>STATE / PATH</th></tr></thead><tbody>${[...result.programs.map(p => [p.name,p.path]),...result.services.map(s => [s.displayName,s.status]),...result.processes.map(p => [p.name,`Running · PID ${p.pid}`])].map(([a,b]) => `<tr><td>${esc(a)}</td><td><code>${esc(b)}</code></td></tr>`).join('')}</tbody></table></div>${result.configs.map(c => `<details><summary>${esc(c.file)}</summary><pre>${esc(JSON.stringify(c.routes,null,2))}</pre></details>`).join('')}<p class="fine-print">Inspection only returns tool paths, states and recognizable local routes.</p>`; }
  function backupSettings(id, { autoDetect = false } = {}) {
    const s = state.services.find(s => s.id === id); if (!s) return;
    const b = s.automation?.backup || {}, hours = b.intervalHours || 0;
    const intervals = [...new Set([0,6,12,24,48,168,hours])].sort((a,b) => a-b);
    const supportsOnline = s.type === 'minecraft' && s.gamePreset !== 'velocity';
    showModal(modalHead('DATA BACKUPS',esc(s.name)) + `<form id="backup-settings-form" data-id="${id}"><p>Choose the data Haven should save and how often to back it up.</p><div class="backup-settings-fields"><div class="plan-section-title"><h3>Backup paths</h3><button type="button" class="button small" data-action="ops-detect-backups" data-id="${id}">Auto-detect folders</button></div>${area('paths','Files and folders to back up',(b.paths || []).join('\n'),4)}<p class="field-error-note" data-backup-paths-error role="alert" hidden></p><p class="field-detect-note" data-backup-detect-note role="status" hidden></p><p class="fine-print">Enter one full path per line. Include databases, uploads, configuration or game worlds. External databases need their own backup tools.</p><div class="form-grid"><div><label for="backup-interval">Backup schedule</label><select id="backup-interval" name="intervalHours">${intervals.map(value => `<option value="${value}" ${value === hours ? 'selected' : ''}>${value === 0 ? 'Manual only' : value === 24 ? 'Every day' : value === 168 ? 'Every week' : `Every ${value} hours`}</option>`).join('')}</select></div><div><label for="backup-keep">Backups to keep</label><input id="backup-keep" name="keep" type="number" min="1" max="100" value="${b.keep || 7}" required></div></div>${supportsOnline ? `<label class="setup-check"><input type="checkbox" name="online" ${b.online ? 'checked' : ''}><span>Online hot backup without stopping (flushes chunks with <code>save-off</code> / <code>save-all flush</code> while players stay connected)</span></label>` : ''}</div><div class="backup-settings-note">${icon('shield')}<p>${supportsOnline ? 'When online hot backup is enabled on a running Minecraft server, Haven flushes world chunks without disconnecting players; otherwise it briefly stops the server, copies and verifies the data, and restarts it.' : 'Haven briefly stops the project, copies the selected data, verifies the backup, then restarts it if it was running.'} Older backups are removed after the retention limit is reached.</p></div><div class="field-error-note save-failsafe-note" data-backup-save-warning role="alert" hidden></div><div class="modal-actions"><button type="button" class="button" data-action="close">Cancel</button><button type="submit" class="button primary">Save backup settings</button></div></form>`,true);
    const form = $('#backup-settings-form');
    syncBackupFormValidation(form);
    if (autoDetect || !(b.paths || []).length) detectBackupFolders(id, form, { silent: !autoDetect });
  }
  async function backups(id) {
    const list = await api(`/services/${id}/backups`), s = state.services.find(s => s.id === id);
    showModal(modalHead('SAVED BACKUPS',esc(s?.name || 'Project backups')) + `<p>Restore, export as a <code>.zip</code> archive, or prune saved copies of your project data. Haven verifies backups before replacing files and retains current data alongside a restore.</p><div class="backup-library-heading"><strong>${list.length} saved backup${list.length === 1 ? '' : 's'}</strong><span>Newest first</span></div><div class="backup-library">${list.slice().sort((a,b) => b.at-a.at).map(b => `<article class="backup-library-entry"><div class="backup-library-title"><span class="maintenance-task-icon">${icon('shield')}</span><div><strong>${new Date(b.at).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})}</strong><small>${bytes(b.bytes)} · ${b.paths.length} data path${b.paths.length === 1 ? '' : 's'}${b.online ? ' · Online snapshot' : ''}</small></div><div class="inline"><button class="button small" data-action="ops-backup-download" data-id="${id}" data-backup="${b.id}">${icon('download')}Download .zip</button><button class="button small" data-action="ops-restore" data-id="${id}" data-backup="${b.id}" ${s?.busy ? 'disabled' : ''}>Restore this backup</button><button class="button small danger" data-action="ops-backup-delete" data-id="${id}" data-backup="${b.id}" ${s?.busy ? 'disabled' : ''}>Delete</button></div></div><details><summary>Included files and folders</summary>${b.paths.map(p => `<code>${esc(p)}</code>`).join('')}</details></article>`).join('') || `<div class="maintenance-empty">${icon('folder')}<div><strong>No saved backups yet</strong><p>Set up your data paths, then use Back up now to create the first copy.</p></div></div>`}</div><div class="modal-actions"><span class="fine-print">Code releases are managed separately.</span><button class="button" data-action="close">Done</button></div>`,true);
  }
  const commandHistory = [];
  let commandHistoryIndex = -1;
  function consoleForm(s) { return `<details class="console-controls"><summary>Send console / RCON command</summary><form id="console-form" data-id="${s.id}"><label for="console-target">Target</label><select id="console-target" name="target">${(s.components || [s]).map(c => `<option value="${c.id}">${esc(c.label || c.name)} · stdin</option>`).join('')}<option value="rcon" ${s.rconConfigured ? 'selected' : ''}>Local Source / Minecraft RCON${s.rconConfigured ? ' · ready' : ''}</option></select><label for="console-command">One command <span class="fine-print">(Up/Down arrows browse history)</span></label><input id="console-command" name="command" required maxlength="500" placeholder="list" autocomplete="off"><div class="inline"><button class="button small" type="submit">Send command</button>${button('ops-rcon-config','Configure RCON',s.id)}</div><pre id="console-response"></pre></form><p class="fine-print">Source &amp; Minecraft RCON return command responses directly. Rust uses WebSocket RCON.</p></details>`; }
  async function click(event) {
    const b = event.target.closest('[data-action]'); if (!b || b.disabled) return; const { action,id } = b.dataset;
    try {
      if (action === 'ops-profiles') { const profiles = await api('/profiles'); showModal(modalHead('PROJECT SUPPORT','Supported startup profiles') + profiles.map(p => `<div class="operation-entry"><div><strong>${esc(p.name)}</strong><p>${esc(p.details)}</p></div></div>`).join(''),true); }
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
      if (action === 'ops-notifications') { if (!window.Notification) throw new Error('Desktop notifications unavailable in this browser.'); const permission = await Notification.requestPermission(); localStorage.setItem('haven-desktop-alerts',permission === 'granted' ? 'yes' : 'no'); toast(permission === 'granted' ? 'Desktop alerts enabled while the dashboard is open.' : 'Notification permission was not granted.'); }
      if (['ops-backup','ops-deploy','ops-rollback','ops-gameUpdate','ops-restore','ops-recoverRestore'].includes(action)) {
        const kind = action.slice(4), project = state.services.find(s => s.id === id);
        confirmDialog(`${kind === 'recoverRestore' ? 'Recover original data from interrupted restore' : kind === 'restore' ? 'Restore backup' : kind === 'rollback' ? 'Roll back previous code' : kind === 'gameUpdate' ? 'Update game server' : kind === 'deploy' ? 'Deploy branch commit' : 'Back up data'}?`,`${project.name}: ${kind === 'deploy' ? `Build the latest branch commit, then briefly restart the ${project.type === 'bot' ? 'bot' : 'site'} and check readiness.` : 'This can briefly stop the project.'} ${kind === 'rollback' ? 'Persistent data will remain unchanged; review migration compatibility.' : kind === 'restore' ? 'The selected backup will replace configured persistent data. Current data will be retained alongside it.' : kind === 'deploy' ? 'The configured repository can execute install/build scripts. Shared paths and health checks must be reviewed.' : 'The operation runs in the background queue.'}`,async () => { await api(`/services/${id}/${kind}`,'POST',kind === 'restore' ? { backupId:b.dataset.backup } : {}); closeModal(); if (kind === 'deploy' || kind === 'gameUpdate') { await window.refresh(); updates(id); } else if (page === 'project') { await window.refresh(); } else { page = 'operations'; await window.refresh(); render(); } },['restore','rollback'].includes(kind));
      }
      if (action === 'ops-rcon-config') showModal(modalHead('LOCAL RCON','Connect a game console') + `<form id="rcon-config-form" data-id="${id}">${input('rconPort','RCON TCP port',25575,'number')}${input('password','RCON password','','password')}<p class="fine-print">Enable RCON in the game configuration first and restrict it to local access. The password is encrypted for this Windows account and computer.</p><div class="modal-actions"><span></span><button class="button primary">Save RCON connection</button></div></form>`);
      if (action === 'tunnel-list') { const list = await api('/network/tunnels','POST',{ account:$('#tunnel-form [name="account"]').value }); $('#tunnel-result').innerHTML = `<pre>${esc(JSON.stringify(list,null,2))}</pre>`; }
      if (action === 'service-setup') {
        const status = await api('/service/status');
        showModal(modalHead('WINDOWS SERVICE','Run Haven before sign-in') + `<p>Install on the actual server from an elevated PowerShell window, using the same Windows account as your project files and saved integrations.</p><pre>${esc(`Installed: ${status.installed}\nStatus: ${status.status}\nScript: ${state.root}\\scripts\\service.ps1`)}</pre><p class="fine-print">Prepare compiles the bundled service wrapper without installing or starting it. Stop the old background manager and disable its Startup shortcut before starting the service. Windows account service-logon rights may need configuration.</p>${button('service-prepare','Prepare service files')}<pre id="service-result"></pre>`,true);
      }
      if (action === 'service-prepare') { b.disabled = true; const result = await api('/service/prepare','POST',{}); $('#service-result').textContent = `${JSON.stringify(result,null,2)}\n\nOn the server, run the returned installScript in elevated PowerShell with -Action Install, then -Action Start. For custom data/port, supply -DataDirectory and -Port.`; }
    } catch (error) { toast(error.message,true); } finally { if (b?.isConnected) b.disabled = false; }
  }
  async function submit(event) {
    const form = event.target; if (!['website-updates-form','backup-settings-form','automation-form','network-inspect-form','routing-form','tunnel-form','console-form','rcon-config-form'].includes(form.id)) return;
    event.preventDefault(); const data = Object.fromEntries(new FormData(form)), id = form.dataset.id, submit = form.querySelector('[type="submit"]') || form.querySelector('button'); if (submit) submit.disabled = true;
    try {
      if (form.id === 'backup-settings-form') {
        const current = state.services.find(s => s.id === id).automation || {};
        const paths = data.paths.split(/\r?\n/).map(p => p.trim()).filter(Boolean);
        if (!syncBackupFormValidation(form)) {
          form.elements.paths?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          form.elements.paths?.focus();
          throw new Error('Choose at least one file or folder before scheduling backups.');
        }
        const onlinePatch = data.online === 'on' ? { online:true } : current.backup?.online !== undefined ? { online:false } : {};
        await api(`/services/${id}/automation`,'PUT',{...current,backup:{...current.backup,paths,intervalHours:Number(data.intervalHours),keep:Number(data.keep),...onlinePatch}});
        closeModal(); await window.refresh(); if (page === 'operations') render(); toast('Backup settings saved.');
      }
      if (form.id === 'website-updates-form') {
        form.dataset.pendingSettings = '';
        $('#ops-simple-result').textContent = data.enabled === 'on' ? 'Detecting update settings and preparing automatic updates…' : 'Saving update settings…';
        const saved = await api(`/services/${id}/update-settings`,'PUT',{repository:data.repository,enabled:data.enabled === 'on',intervalMinutes:Number(data.intervalMinutes)});
        closeModal(); await window.refresh(); toast(saved.pendingUpdateSettings ? settingsMessage(saved) : data.enabled === 'on' ? 'Automatic updates enabled. Haven will deploy new commits on schedule.' : 'Automatic update settings saved.');
      }
      if (form.id === 'automation-form') {
        const current = state.services.find(s => s.id === id).automation || {};
        const paths = data.paths.split(/\r?\n/).map(p => p.trim()).filter(Boolean);
        if (!syncBackupFormValidation(form)) {
          form.elements.paths?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          form.elements.paths?.focus();
          throw new Error('Choose at least one file or folder before scheduling backups, or set the backup interval to 0.');
        }
        const onlinePatch = data.online === 'on' ? { online:true } : current.backup?.online !== undefined ? { online:false } : {};
        await api(`/services/${id}/automation`,'PUT',{ backup:{ paths,intervalHours:Number(data.intervalHours),keep:Number(data.keep),...onlinePatch }, deploy: isGame(state.services.find(s => s.id === id)) ? current.deploy : { repository:data.repository,branch:data.branch,intervalMinutes:Number(data.intervalMinutes),sharedEnv:JSON.parse(data.sharedEnv || '{}'),sharedFiles:JSON.parse(data.sharedFiles || '{}'),sharedDirectories:JSON.parse(data.sharedDirectories || '{}'),configurationRoot:data.configurationRoot.trim(),stateless:data.stateless === 'on',enabled:data.enabled === 'on',persistentDataReviewed:data.persistentDataReviewed === 'on' }, ...(data.readinessProcess !== undefined ? { readiness:{ processId:data.readinessProcess,url:data.readinessUrl,status:Number(data.readinessStatus) } } : {}), maintenance:{ restartHours:Number(data.restartHours), restartAt:String(data.restartAt || '').trim(), warnMinutes:Number(data.warnMinutes || 0), updateHours:Number(data.updateHours || 0) }, dependsOn:[...form.querySelector('[name="dependsOn"]').selectedOptions].map(o => o.value), alerts:{ cpuPercent:Number(data.cpuPercent),memoryMB:Number(data.memoryMB) } }); closeModal(); await window.refresh(); if(page === 'operations') render(); toast('Automation saved.');
      }
      if (form.id === 'network-inspect-form') { network = await api('/network/inspect','POST',{ paths:data.configPaths.split(/\r?\n/).map(p => p.trim()).filter(Boolean) }); $('#network-result').innerHTML = networkResult(network); }
      if (form.id === 'routing-form') { networkPlan = await api('/network/routing','POST',data); $('#routing-result').innerHTML = `<div class="notice">${esc(networkPlan.instructions)}</div><pre>${esc(networkPlan.ingress + '\n' + networkPlan.caddy)}</pre><small>Exported to ${esc(networkPlan.exportedTo)}</small>`; }
      if (form.id === 'tunnel-form') { const preview = await api('/network/tunnels/preview','POST',data); confirmDialog('Add tunnel route and DNS?',`${preview.hostname} → ${preview.service}. Adds a proxied CNAME to ${preview.dns.content}; preserves ${preview.existingRules} existing tunnel rules. ${preview.mode === 'caddy' ? 'The Caddy route must already be installed and validated.' : ''}`,async () => { await api('/network/tunnels/apply','POST',{ id:preview.id }); closeModal(); toast('Tunnel route and DNS added.'); }); }
      if (form.id === 'console-form') {
        const cmd = String(data.command || '').trim();
        if (cmd && commandHistory.at(-1) !== cmd) { commandHistory.push(cmd); if (commandHistory.length > 50) commandHistory.shift(); }
        commandHistoryIndex = -1;
        const result = data.target === 'rcon' ? await api(`/services/${id}/rcon`,'POST',{ command:data.command }) : await api(`/processes/${data.target}/console`,'POST',{ command:data.command });
        $('#console-response').textContent = result.text || 'Command sent; check process logs for output.';
        if ($('#console-command')) $('#console-command').value = '';
      }
      if (form.id === 'rcon-config-form') { await api(`/services/${id}/rcon-config`,'POST',{ password:data.password,port:data.rconPort }); closeModal(); toast('RCON connection encrypted and saved.'); }
    } catch (error) {
      if (form.id === 'website-updates-form') $('#ops-simple-result').textContent = error.code === 'UPDATE_SETUP_REQUIRED' ? `Automatic setup needs custom settings: ${(error.issues || [error.message]).join(' ')} Open Advanced settings & maintenance to configure them.` : error.message;
      if (error.code === 'UPDATE_SETUP_REQUIRED' && form.id === 'automation-form') {
        $('#ops-setup-requirements').innerHTML = `<div class="notice warning" role="alert"><strong>Complete before automatic updates can run</strong><ul class="update-setup-list">${(error.issues || []).map(issue => `<li>${esc(issue)}</li>`).join('')}</ul></div>`;
        $('#ops-data-advanced').open = true;
      }
      if (form.id !== 'website-updates-form') toast(error.message,true);
    } finally { if (submit?.isConnected) { submit.disabled = false; syncBackupFormValidation(form); } }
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
  document.addEventListener('click',click); document.addEventListener('submit',submit);
  return { render,renderNetwork,mountService,refresh,consoleForm,updateStatus,commitInfo,hasUpdateError,configure,updateNowButton,openBackups:backups };
})();

