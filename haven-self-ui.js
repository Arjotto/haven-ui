window.HavenSelfUI = (() => {
  let savingPreference = false;
  const identity = (compact = false) => `<div class="haven-identity"><span class="haven-builtin-badge" title="Manages your websites, game servers &amp; bots">Built-in manager</span>${compact ? '' : '<span>Manages your websites, game servers &amp; bots</span>'}</div>`;
  function updateStatus(attentionOnly = false) {
    const update = state.managerUpdate || {}, config = update.settings || {}, info = update.status;
    const failed = !!update.health || ['error','needs-recovery','rolled-back','skipped'].includes(info?.phase);
    const working = !update.health && ['checking','validating','draining','switching','rolling-back'].includes(info?.phase);
    if (attentionOnly && !working && !failed) return '';
    const titles = {checking:'Checking GitHub',validating:'Validating update',draining:'Saving and stopping projects',switching:'Restarting Haven','rolling-back':'Restoring previous version',updated:'Haven updated',current:'Up to date',error:'Update failed','needs-recovery':'Update needs recovery','rolled-back':'Previous version restored',skipped:'Automatic update paused'};
    const ready = state.serviceMode && update.installed;
    const title = update.health?.title || (state.preview && info && !working && !failed ? 'Demo check complete' : titles[info?.phase] || (config.automatic ? 'Automatic updates on' : 'Automatic updates off'));
    const message = update.health?.message || info?.message || (state.preview ? 'Demo: manager update preferences and checks are simulated.' : ready ? 'Only new commits from the saved branch trigger an update.' : 'Install the updater and run Haven as a Windows service to activate updates.');
    return `<section class="project-update-status ${working?'is-working':''} ${failed?'has-error':''}" aria-label="Haven update status" role="${failed?'alert':'status'}"><div class="update-status-heading"><span class="update-indicator">${icon(failed?'close':'activity')}</span><strong>${esc(title)}</strong><button class="text-button" data-haven-updates>View ${icon('chevron')}</button></div><p>${esc(message)}</p>${failed && info?.failure?.message ? `<p><strong>Original failure:</strong> ${esc(info.failure.message)}</p>` : ''}${info?.failedSha ? `<p>Failed commit <code>${esc(info.failedSha.slice(0,12))}</code>. Correct the cause, then retry the update.</p>` : ''}${info?.agentRefreshError ? `<p class="error-text">Updater refresh failed: ${esc(info.agentRefreshError)}</p>` : ''}<div class="update-check-meta"><span>${esc(config.branch || 'main')} &middot; Every ${esc(config.intervalMinutes || 5)} min</span>${info?.lastCheck?`<span>Last checked ${esc(new Date(info.lastCheck).toLocaleTimeString('en-GB'))}</span>`:''}${state.preview?'<span class="update-demo-label">Demo only</span>':''}</div></section>`;
  }
  function actionButtons() {
    return `<button class="button small" data-haven-settings>${icon('settings')}Access settings</button><button class="button small" data-haven-tunnel>${icon('cloud')}Domain & tunnel</button><button class="button small" data-page="settings" data-settings-section="startup">${icon('settings')}Startup settings</button><button class="button small" data-haven-restart ${state.preview?'disabled title="Unavailable in the local preview"':''}>${icon('restart')}Restart Haven</button>`;
  }
  function behavior(project) {
    const update = state.managerUpdate || {}, config = update.settings || {}, startup = project.startup || {};
    const startHelp = state.preview ? 'Demo preference (simulated)' : startup.service ? 'Managed by the Windows service' : startup.enabled === null ? 'Read startup settings to check status' : 'When this Windows account signs in';
    return `<div class="project-switches">
      <label><input type="checkbox" role="switch" data-haven-preference="startup" aria-label="Start Haven with Windows" ${startup.enabled?'checked':''} ${savingPreference||startup.service||startup.enabled===null?'disabled':''}><span>Start with Windows<small>${esc(startHelp)}</small></span></label>
      <div class="haven-recovery-status"><strong>Crash recovery</strong><small>${startup.service?'Managed in Windows Services':'Windows service setup needed'}</small><button class="text-button" data-page="settings" data-settings-section="startup">Startup settings ${icon('chevron')}</button></div>
      <label><input type="checkbox" role="switch" data-haven-preference="updates" aria-label="Automatic updates for Haven" ${config.automatic?'checked':''} ${savingPreference||update.maintenance?'disabled':''}><span>Automatic updates<small>${state.preview?'Manager branch (simulated)':state.serviceMode&&update.installed?`From ${esc(config.branch || 'main')} on GitHub`:'Updater setup needed'}</small></span></label></div>`;
  }
  function card(project) {
    return `<article class="project-card haven-self-card" aria-label="Haven">${identity(true)}<div class="project-card-heading"><button class="project-name" data-haven-settings><span class="project-icon">${icon('shield')}</span><span><strong>Haven</strong><small>This manager &middot; v${esc(project.version)}${project.startedAt?` &middot; Running for ${duration((Date.now()-project.startedAt)/1000)}`:''}</small></span></button>${badge(project)}</div>
      <div class="project-address" data-project-address="haven"><span class="field-caption">Manager address</span>${project.domain ? `<a class="domain-link" href="https://${esc(project.domain)}" target="_blank" rel="noopener noreferrer">${esc(project.domain)} ${icon('arrow')}</a>` : '<span class="muted">No remote address connected</span>'}<button class="text-button" data-project-domain-link="haven">${project.domain ? 'Change domain & tunnel' : 'Link domain & tunnel'}</button></div>
      ${window.HavenProjectPorts.card(project)}${window.HavenPublishingUI.status(project)}${window.HavenOperationsUI.commitInfo(project)}${window.HavenOverviewUI.resources(project)}
      ${updateStatus(true)}<div class="project-actions">${actionButtons()}</div>
      <div class="project-behavior"><div class="project-section-heading"><h3>Automatic behavior</h3><button class="text-button" data-haven-updates>Update settings ${icon('chevron')}</button></div>${behavior(project)}</div>
      <p class="fine-print">${project.access.enabled ? 'Remote access requires Cloudflare Access and an allowed email.' : 'Local access only. Configure protected remote access to use Haven away from home.'}${project.tunnel?` Saved tunnel: <code>${esc(project.tunnel)}</code>`:''}</p></article>`;
  }
  function updates() {
    const update = state.managerUpdate || {}, config = update.settings || {};
    showModal(modalHead('THIS MANAGER','Haven updates') + `<div id="haven-update-progress">${updateStatus()}</div><form id="haven-update-editor" class="modal-bento-section"><div class="plan-section-title"><h3>Repository &amp; schedule</h3><span class="subtle-pill">Independent updater</span></div><div class="form-grid"><div class="full"><label for="haven-update-repository">Trusted GitHub repository</label><input id="haven-update-repository" name="repository" type="url" value="${esc(config.repository)}" required></div><div><label for="haven-update-branch">Deployment branch</label><input id="haven-update-branch" name="branch" value="${esc(config.branch || 'main')}" required></div><div><label for="haven-update-interval">Check interval (minutes)</label><input id="haven-update-interval" name="intervalMinutes" type="number" min="5" max="1440" value="${esc(config.intervalMinutes || 5)}" required></div></div><label class="setup-check"><input name="automatic" type="checkbox" ${config.automatic?'checked':''}><span>Automatic Haven updates</span></label><p class="fine-print">${state.preview?'Local preview: preferences are kept in memory. Checks are simulated and do not access GitHub or restart Haven.':'The independent updater installs new commits from this branch. Haven briefly restarts while running projects keep running. Install the updater and run Haven as a Windows service to activate it.'}</p><div class="modal-actions"><button class="button" type="button" data-page="settings" data-settings-section="updates" data-haven-app-settings>Updater setup</button><button class="button primary" type="submit">Save update settings</button></div></form><div class="settings-form-actions website-manual-update"><div class="manual-update-copy"><h3>Update on demand</h3><p class="fine-print">Check the configured branch and update Haven now.</p></div><button class="button" data-haven-check ${state.preview||state.serviceMode&&update.installed&&!update.maintenance?'':'disabled'}>${update.status?.failedSha ? 'Retry failed update' : 'Check & update now'}</button></div>`,true);
    $('#haven-update-editor').onsubmit = async event => {
      event.preventDefault();const form=event.currentTarget,button=form.querySelector('[type="submit"]');if(button.disabled)return;button.disabled=true;
      try { const values=Object.fromEntries(new FormData(form));await api('/manager-update','PUT',{...values,intervalMinutes:Number(values.intervalMinutes),automatic:form.elements.automatic.checked});await refresh();toast(state.preview?'Demo update settings saved.':'Haven update settings saved.'); }
      catch(error){toast(error.message,true);}finally{if(button.isConnected)button.disabled=false;}
    };
  }
  function refreshUpdates() { const holder=$('#haven-update-progress');if(holder)holder.innerHTML=updateStatus(); }
  function emailFields(form, emails) {
    const list=form.querySelector('#haven-emails'), add=form.querySelector('#haven-email-add');let nextId=0;
    const update=()=>{
      const rows=[...list.children];add.disabled=rows.length>=30;
      rows.forEach((row,index)=>{row.querySelector('label').textContent=`Email address ${index+1}`;row.querySelector('button').setAttribute('aria-label',`Remove email address ${index+1}`);});
    };
    const append=value=>{
      const id=`haven-email-${++nextId}`;
      list.insertAdjacentHTML('beforeend',`<div class="haven-email-row"><label for="${id}"></label><div class="haven-email-controls"><input id="${id}" name="emails" type="email" value="${esc(value)}" placeholder="you@example.com" maxlength="254" autocomplete="email" aria-describedby="haven-email-help"><button class="button small" type="button" data-remove-email>${icon('close')}Remove</button></div></div>`);
      update();return list.lastElementChild.querySelector('input');
    };
    (emails.length?emails:['']).forEach(append);
    add.onclick=()=>{if(list.children.length<30)append('').focus();};
    list.onclick=event=>{
      const remove=event.target.closest('[data-remove-email]');if(!remove)return;
      const row=remove.closest('.haven-email-row'), focus=(row.nextElementSibling||row.previousElementSibling)?.querySelector('input');
      if(list.children.length===1){row.querySelector('input').value='';row.querySelector('input').focus();}
      else {row.remove();update();focus.focus();}
    };
  }
  function addressPicker(form) {
    const zone=form.querySelector('#haven-domain'), subdomain=form.querySelector('#haven-subdomain'), hostname=form.querySelector('#haven-hostname'), preview=form.querySelector('#haven-address-preview'), manual=form.querySelector('#haven-address-manual'), note=form.querySelector('#haven-domain-note');
    let available=[], loading=false;
    const updatePreview=()=>{preview.textContent=hostname.value.trim()?`https://${hostname.value.trim().toLowerCase()}`:'Choose your domain and subdomain above';};
    const compose=()=>{
      const base=available.find(z=>z.id===zone.value)?.name;
      form.querySelector('#haven-domain-base').textContent=base?'.'+base:'.your-domain.com';
      if(base)hostname.value=subdomain.value.trim()?`${subdomain.value.trim().toLowerCase()}.${base}`:base;
      updatePreview();
    };
    zone.onchange=()=>{if(!zone.value)hostname.value='';compose();};subdomain.oninput=compose;
    hostname.oninput=()=>{zone.value='';subdomain.value='';form.querySelector('#haven-domain-base').textContent='.your-domain.com';updatePreview();};
    const load=async()=>{
      if(loading)return;loading=true;zone.disabled=true;form.querySelector('#haven-domains-retry').disabled=true;note.textContent='Loading your Cloudflare domains…';
      try {
        available=await api('/cloudflare/zones');if(!form.isConnected)return;
        zone.innerHTML='<option value="">Select a domain</option>'+available.map(z=>`<option value="${esc(z.id)}" ${z.status!=='active'?'disabled':''}>${esc(z.name)}${z.status!=='active'?' · Nameserver setup pending':''}</option>`).join('');
        const saved=hostname.value.trim().toLowerCase(), match=available.filter(z=>saved===z.name||saved.endsWith('.'+z.name)).sort((a,b)=>b.name.length-a.name.length)[0];
        const prefix=match?(saved===match.name?'':saved.slice(0,-match.name.length-1)):'';
        if(match&&!prefix.includes('.')){zone.value=match.id;subdomain.value=prefix;}
        else if(!saved&&available.filter(z=>z.status==='active').length===1)zone.value=available.find(z=>z.status==='active').id;
        else if(saved){manual.open=true;subdomain.value='';}
        note.textContent=available.some(z=>z.status==='active')?'Choose the domain, then enter the part before it, such as haven or insta. Leave the subdomain blank for the root domain.':'No active domains found. Check the token’s Zone Read permission and zone scope in Connections, and complete domain nameserver setup.';
        compose();
      }catch(error){if(form.isConnected){note.textContent=`Could not load domains. ${error.message} Check your Cloudflare connection and retry.`;manual.open=true;}}
      finally{loading=false;if(form.isConnected){zone.disabled=false;form.querySelector('#haven-domains-retry').disabled=false;}}
    };
    form.querySelector('#haven-domains-retry').onclick=load;
    updatePreview();load();
  }
  function open(tab = 'settings') {
    const project = state.haven;
    if (!project) return;
    const access = project.access;
    const automatic = project.accessManaged || !access.team || !access.audience;
    showModal(modalHead('THIS MANAGER', 'Haven domain & remote access') + `<div class="domain-mode-tabs"><button class="button" data-haven-tab="settings">Access settings</button><button class="button" data-haven-tab="tunnel">Domain & tunnel</button></div><section id="haven-access-panel"><p>Choose the address for Haven and the email accounts that may sign in. Automatic setup creates the Cloudflare Access application and its email policy, and detects the team and AUD for you.</p>
      <form id="haven-access-editor"><fieldset ${state.preview ? 'disabled' : ''}>
      <div class="modal-bento-section"><div class="plan-section-title"><h3>1. Public manager address</h3><button id="haven-domains-retry" type="button" class="text-button">Reload domains</button></div>
      <div class="form-grid"><div><label for="haven-domain">Your Cloudflare domain</label><select id="haven-domain" disabled><option value="">Loading domains…</option></select></div>
      <div><label for="haven-subdomain">Subdomain</label><div class="hostname-composer"><input id="haven-subdomain" value="haven" placeholder="haven or insta" maxlength="63" pattern="[A-Za-z0-9]([A-Za-z0-9\\-]*[A-Za-z0-9])?" aria-describedby="haven-domain-note"><span id="haven-domain-base">.your-domain.com</span></div></div></div>
      <small id="haven-domain-note">Choose a domain you own.</small>
      <div id="haven-address-preview" class="hostname-preview" aria-live="polite"></div>
      <details id="haven-address-manual"><summary>Advanced: enter a full hostname</summary><label for="haven-hostname">Haven hostname</label><input id="haven-hostname" name="domain" value="${esc(access.domain)}" placeholder="haven.yourdomain.com" autocomplete="off"></details></div>
      <div class="modal-bento-section"><div class="plan-section-title"><div id="haven-emails-label" class="field-caption">Allowed email addresses</div><button id="haven-email-add" class="button small" type="button">${icon('plus')}Add email address</button></div><p id="haven-email-help" class="fine-print">Add one address per field, up to 30. People listed here can manage Haven, including websites, servers and access settings.</p><div id="haven-emails" role="group" aria-labelledby="haven-emails-label"></div></div>
      <div class="modal-bento-section"><div class="plan-section-title"><h3>3. Cloudflare Access protection</h3><a class="text-button" href="https://one.dash.cloudflare.com/" target="_blank" rel="noopener noreferrer">Open Cloudflare Zero Trust ${icon('arrow')}</a></div>
      <label class="setup-check"><input id="haven-access-automatic" type="checkbox" ${automatic ? 'checked' : ''}><span>Configure Cloudflare Access automatically</span></label>
      <details id="haven-access-advanced" ${automatic ? '' : 'open'}><summary>Advanced: existing Access application</summary><label for="haven-team">Cloudflare Access team name</label><input id="haven-team" name="team" value="${esc(access.team)}" placeholder="your-team.cloudflareaccess.com" autocomplete="off"><label for="haven-audience">Access application audience (AUD)</label><input id="haven-audience" name="audience" value="${esc(access.audience)}" placeholder="Copy the AUD from your Access application" maxlength="64" autocomplete="off"></details>
      <label class="setup-check setup-check-primary"><input id="haven-enabled" name="enabled" type="checkbox" ${access.enabled ? 'checked' : ''}><span>Enable protected remote access</span></label>
      <p class="fine-print">First, enable Cloudflare Access in your domain’s account and finish its one-time Zero Trust setup. API token permissions alone do not enable Access. Automatic setup needs Account Access: Organizations Read and Access: Apps and Policies Edit. Next, Domain & tunnel configures the tunnel and DNS.</p></div>
      <div id="haven-access-result" role="status"></div><div class="modal-actions"><button class="button primary" type="submit">Save access settings</button></div></fieldset></form>${state.remote ? `<p class="notice">${state.remoteEmail?`Signed in as ${esc(state.remoteEmail)}. `:''}Changes apply immediately. Changing the hostname or sign-in settings, disabling remote access, or removing your own email ends this session.</p>` : state.preview ? '<p class="notice">Local preview: access and provider changes are disabled.</p>' : ''}<p class="fine-print"><a href="https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/" target="_blank" rel="noopener noreferrer">Cloudflare Access setup guide ${icon('arrow')}</a></p></section><section id="haven-tunnel-panel" hidden><div id="haven-publishing"></div></section>`, true);
    addressPicker($('#haven-access-editor'));
    emailFields($('#haven-access-editor'),access.emails);
    const autoInput = $('#haven-access-automatic');
    const accessMode = () => { $('#haven-access-advanced').open = !autoInput.checked;for(const id of ['#haven-team','#haven-audience'])$(id).disabled = autoInput.checked; };
    autoInput.onchange = accessMode;accessMode();
    let sessionEnded=false;
    let mounted = false;
    const select = name => {
      document.querySelectorAll('[data-haven-tab]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.havenTab === name)));
      $('#haven-access-panel').hidden = name !== 'settings';
      $('#haven-tunnel-panel').hidden = name !== 'tunnel';
      if (name !== 'tunnel' || mounted || sessionEnded) return;
      if (state.preview || !state.haven.access.enabled) {
        $('#haven-publishing').innerHTML = '<p class="notice">Save a hostname and enable protected remote access in Access settings before configuring its tunnel.</p>';
        return;
      }
      mounted = true;
      window.HavenPublishingUI.mount($('#haven-publishing'), state.haven);
    };
    document.querySelectorAll('[data-haven-tab]').forEach(button => button.onclick = () => select(button.dataset.havenTab));
    $('#haven-access-editor').onsubmit = async event => {
      event.preventDefault();
      const form = event.currentTarget, button = form.querySelector('[type="submit"]');
      if (button.disabled) return;
      button.disabled = true;
      const sections = [...form.querySelectorAll('.modal-bento-section')];
      try {
        const values=new FormData(form), input=Object.fromEntries(values);input.emails=values.getAll('emails').map(email=>email.trim()).filter(Boolean);input.enabled=form.querySelector('#haven-enabled').checked;
        sections.forEach(s => { s.hidden = true; });
        $('#haven-access-result').className='';$('#haven-access-result').setAttribute('role','status');
        $('#haven-access-result').textContent = autoInput.checked && input.enabled ? 'Configuring protected Cloudflare Access…' : 'Saving access settings…';
        const previous=state.haven.access;
        state.haven = autoInput.checked && input.enabled ? await api('/haven/access-setup','POST',input) : await api('/haven', 'PUT', {...input,team:input.team ?? access.team,audience:input.audience ?? access.audience});
        mounted = false;
        const saved=state.haven.access;
        sessionEnded=state.remote&&(!saved.enabled||saved.domain!==previous.domain||saved.team!==previous.team||saved.audience!==previous.audience||state.remoteEmail&&!saved.emails.includes(state.remoteEmail));
        if(sessionEnded){
          form.querySelector('fieldset').disabled=true;
          document.querySelector('[data-haven-tab="tunnel"]').disabled=true;
          const result=$('#haven-access-result');result.className='notice';result.textContent='Access settings saved. Your current remote session has ended. Reopen Haven using an allowed account at the configured address, or use the local dashboard on the server to finish hostname and tunnel setup.';
          if(saved.enabled&&saved.domain)result.insertAdjacentHTML('beforeend',` <a href="https://${esc(saved.domain)}" target="_blank" rel="noopener noreferrer">Open ${esc(saved.domain)} ${icon('arrow')}</a>`);
          toast('Haven access settings saved.');return;
        }
        await refresh(); toast('Haven access settings saved.');
        if (input.enabled) select('tunnel');
      } catch (error) { const result=$('#haven-access-result');result.className='notice warning';result.setAttribute('role','alert');result.textContent=error.message; }
      finally { sections.forEach(s => { if (s.isConnected) s.hidden = false; }); if (button.isConnected) button.disabled = false; }
    };
    select(tab);
  }
  document.addEventListener('click', event => {
    if (event.target.closest('[data-haven-settings]')) open('settings');
    else if (event.target.closest('[data-haven-tunnel]')) open('tunnel');
    else if (event.target.closest('[data-haven-updates]')) updates();
    else if (event.target.closest('[data-haven-app-settings]')) closeModal();
    else if (event.target.closest('[data-haven-check]:not(:disabled)')) {
      confirmDialog('Update Haven from GitHub?',state.preview?'Run a simulated update check. Haven will keep running.':`Install a newer commit from ${state.managerUpdate.settings.branch}. Haven briefly restarts. Current updater installations keep keeper-hosted projects running; older updaters may restart projects.`,async()=>{await api('/manager-update/check','POST',{});closeModal();await refresh();toast(state.preview?'Demo check complete.':'Haven update queued.');});
    }
    else if (event.target.closest('[data-haven-restart]:not(:disabled)')) {
      confirmDialog('Restart Haven?',`Haven restarts while your websites and game servers keep running${state.remote?'; this remote session reconnects automatically':''}. Projects started by an older Haven version restart once so they can keep running next time.`,async()=>{
        const result = await api('/haven/restart','POST',{});
        showModal(modalHead('THIS MANAGER','Restarting Haven')+`<div class="haven-restarting" role="status" aria-live="polite"><span class="haven-restarting-icon">${icon('restart','action-spinner')}</span><div><strong>Restarting Haven…</strong><p>Your projects keep running. This page reloads automatically when Haven is back${result.serviceMode?' (the Windows service waits about 10 seconds before starting again)':''}. You can close this dialog.</p></div></div>`);
      });
    }
  });
  document.addEventListener('change',async event=>{
    const input=event.target.closest('[data-haven-preference]');if(!input||savingPreference)return;
    const previous=!input.checked;savingPreference=true;input.disabled=true;
    try {
      if(input.dataset.havenPreference==='updates')await api('/manager-update','PUT',{...state.managerUpdate.settings,automatic:input.checked});
      else await api('/startup','POST',{enabled:input.checked});
      await refresh();toast(state.preview?'Demo preference saved.':'Haven preference saved.');
    }catch(error){input.checked=previous;toast(error.message,true);}
    finally{savingPreference=false;if(projectPages.includes(page))renderServices();}
  });
  return { card, open, identity, updateStatus, actionButtons, behavior, refresh:refreshUpdates };
})();

