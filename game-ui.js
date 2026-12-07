window.HavenGameUI = (() => {
  let profiles = [];
  const steamTypes = ['valheim','ark','palworld','rust','steamcmd'];
  const mcTypes = ['minecraft','paper','purpur','fabric','velocity'];
  const steamAppIds = {valheim:'896660',ark:'376030',palworld:'2394010',rust:'258550'};
  function steamFields(config = {}, prefix = 'game') {
    return `<div><label for="${prefix}-branch">Steam branch (optional)</label><input id="${prefix}-branch" name="steamBranch" value="${esc(config.branch || '')}" placeholder="Default public release" maxlength="100"></div><div><label for="${prefix}-username">Steam login name (optional)</label><input id="${prefix}-username" name="steamUsername" value="${esc(config.username || '')}" autocomplete="off" maxlength="64" placeholder="Anonymous download"></div><p class="fine-print full">Downloads that need an account use an existing SteamCMD login on this computer, under the same Windows account. Complete Steam Guard in SteamCMD first. Stuurhut does not store your Steam password.</p>`;
  }
  let loadSeq = 0, portTyped = false;
  // The dialog opens at once; the game list fills in when it arrives, or explains why it is empty.
  async function load() {
    const seq = ++loadSeq, type = $('#game-type'), status = $('#game-profiles-status'), submit = $('#game-form [type="submit"]'); if (!type) return;
    type.disabled = true; submit.disabled = true; status.hidden = true; type.innerHTML = '<option value="">Loading games…</option>';
    let problem = '';
    try { const result = await api('/game-profiles'); profiles = Array.isArray(result) ? result.filter(p => p?.id) : []; }
    catch (e) { profiles = []; problem = friendlyError(e, 'Stuurhut could not load the list of games.'); }
    if (seq !== loadSeq || !type.isConnected) return;
    type.innerHTML = profiles.length ? profiles.map(p => `<option value="${esc(p.id)}">${esc(p.name || p.id)}${p.appId ? ' · SteamCMD' : p.id === 'minecraft' ? ' · latest official release' : ''}</option>`).join('') : `<option value="">${problem ? 'Games could not be loaded' : 'No games available'}</option>`;
    type.disabled = !profiles.length; submit.disabled = !profiles.length; status.hidden = !!profiles.length;
    if (!profiles.length) status.innerHTML = `<span>${esc(problem || 'No game server installers are available right now.')}</span><button type="button" class="text-button" data-game-retry>Retry</button>`;
    select(true);
  }
  async function open() {
    profiles = []; portTyped = false;
    showModal(modalHead('NEW GAME SERVER','Create a game server') + `<form id="game-form"><div class="modal-bento-section"><div class="plan-section-title"><h3>Server setup</h3><span class="subtle-pill">Dedicated server</span></div><div class="form-grid">
      <div><label for="game-type">Game</label><select name="type" id="game-type" disabled><option value="">Loading games…</option></select><p id="game-profiles-status" class="game-profiles-status" role="status" hidden></p></div>
      <div><label for="game-name">Server name</label><input name="name" id="game-name" required placeholder="My survival world" maxlength="80"></div>
      <div><label for="game-port">Primary port</label><input name="port" id="game-port" type="number" min="1024" max="65533" value="25565" required></div>
      <div id="minecraft-memory"><label for="game-memory">Minecraft memory limit (GB)</label><input name="memory" id="game-memory" type="number" min="1" max="128" value="4" required></div>
      <div id="valheim-password" hidden><label for="game-password">Valheim password</label><input name="password" id="game-password" type="password" minlength="5" maxlength="64" placeholder="At least 5 letters or digits"><small>Stored locally with the launch arguments.</small></div>
      <div class="full" id="minecraft-version"><label for="game-version" id="game-version-label">Minecraft version (blank = latest release)</label><input id="game-version" name="version" placeholder="e.g. 1.21.4"></div>
      <div class="full checkbox-row" id="minecraft-eula"><label><input name="acceptEula" type="checkbox"> I accept the <a href="https://www.minecraft.net/eula" target="_blank" rel="noopener noreferrer">Minecraft EULA</a>.</label></div>
      <fieldset class="full" id="steam-custom" hidden disabled><div class="form-grid">
        <div><label for="steam-app-id">Dedicated-server App ID</label><input id="steam-app-id" name="appId" inputmode="numeric" pattern="[1-9][0-9]{0,9}" required placeholder="Steam server tool App ID"></div>
        <div><label for="steam-protocol">Protocol</label><select id="steam-protocol" name="protocol"><option value="udp">UDP</option><option value="tcp">TCP</option></select></div>
        <div class="full"><label for="steam-executable">Server executable (relative to install folder)</label><input id="steam-executable" name="executable" required placeholder="bin/server.exe"><small>Use the Windows server executable or a script that stays in the foreground.</small></div>
        <div class="full"><label for="steam-arguments">Launch arguments (JSON array)</label><textarea id="steam-arguments" name="args" rows="2" spellcheck="false">[]</textarea><small>Use {port}, {name} and {directory} where needed. Check the game’s own port and save settings.</small></div>
        <div class="full"><label for="steam-stop">Shutdown console command (optional)</label><input id="steam-stop" name="stopInput" maxlength="200" placeholder="For example: quit"><small>Without a command, Stuurhut sends Ctrl+C. Check that this saves the world before you schedule updates.</small></div>
      </div></fieldset>
      <details class="full" id="steam-options" hidden><summary>Steam download options</summary><div class="form-grid">${steamFields()}</div><p class="fine-print">For the first login, use the SteamCMD copy in Stuurhut’s data/tools/steamcmd folder. The Steam account must own any licenses the server needs. Set up password-protected branches outside Stuurhut.</p></details>
      </div></div><div class="notice" id="game-hint" hidden></div><p class="fine-print">Installs into the Stuurhut data directory. After installation, start the server yourself and check its world backup paths.</p>
      <div class="modal-actions"><button class="button" type="button" data-action="import-game">${icon('folder')}Import existing folder</button><div class="inline"><button class="button" type="button" data-action="close">Cancel</button><button class="button primary" type="submit" disabled>Download & create ${icon('chevron')}</button></div></div></form>`,true);
    select();
    await load();
  }
  // Choosing a game fills in its default port; when the list arrives later, a port typed in the meantime stays.
  function select(listLoaded = false) {
    const type = $('#game-type').value, minecraft = mcTypes.includes(type), velocity = type === 'velocity', custom = type === 'steamcmd';
    const profile = profiles.find(p => p.id === type);
    if (profile?.port && !(listLoaded && portTyped)) $('#game-port').value = profile.port;
    for (const id of ['minecraft-memory','minecraft-version']) {
      const section = $('#' + id); section.hidden = !minecraft;
      section.querySelectorAll('input').forEach(input => input.disabled = !minecraft);
    }
    const eula = $('#minecraft-eula');
    eula.hidden = !minecraft || velocity;
    eula.querySelectorAll('input').forEach(input => input.disabled = !minecraft || velocity);
    const verLabel = $('#game-version-label');
    if (verLabel) verLabel.textContent = velocity ? 'Velocity version (blank = latest stable)' : 'Minecraft version (blank = latest release)';
    $('#game-version').placeholder = velocity ? 'e.g. 3.4.0-SNAPSHOT' : 'e.g. 1.21.4';
    $('#valheim-password').hidden = type !== 'valheim';
    $('#game-password').disabled = type !== 'valheim';
    $('#game-password').required = type === 'valheim';
    $('#steam-custom').hidden = !custom; $('#steam-custom').disabled = !custom;
    $('#steam-options').hidden = minecraft || !profile;
    $('#steam-options').querySelectorAll('input').forEach(input => input.disabled = minecraft || !profile);
    $('#game-hint').textContent = profile?.hint || ''; $('#game-hint').hidden = !profile?.hint;
  }
  function collect(form, data) {
    const custom = data.type === 'steamcmd';
    return {...data,...(custom ? {args:JSON.parse(data.args || '[]')} : {}),branch:data.steamBranch || '',username:data.steamUsername || '',acceptEula:data.acceptEula === 'on'};
  }
  function syncServiceSteamFields(form) {
    const holder = form?.querySelector('#service-steam-fields');
    if (!holder) return;
    const type = form.querySelector('#service-type')?.value || '';
    const isSteam = steamTypes.includes(type);
    holder.hidden = !isSteam;
    const appInput = holder.querySelector('#service-steam-app');
    if (appInput && isSteam && !appInput.value) {
      appInput.value = steamAppIds[type] || '';
    }
    holder.querySelectorAll('input').forEach(input => {
      input.disabled = !isSteam;
      if (input.id === 'service-steam-app') input.required = isSteam;
    });
  }
  function mountService(form, service) {
    (form.querySelector('#service-advanced-details') || form.querySelector('details')).insertAdjacentHTML('beforeend',`<div id="service-steam-fields" class="form-grid" ${steamTypes.includes(service.type) ? '' : 'hidden'}><div class="full"><h3>SteamCMD updates</h3></div><div class="full"><label for="service-steam-app">Dedicated-server App ID</label><input id="service-steam-app" name="steamAppId" value="${esc(service.steam?.appId || steamAppIds[service.type] || '')}" inputmode="numeric" pattern="[1-9][0-9]{0,9}"></div>${steamFields(service.steam,'service-steam')}</div>`);
    syncServiceSteamFields(form);
  }
  function serviceConfig(data) {
    return steamTypes.includes(data.type) && data.steamAppId ? {steam:{appId:data.steamAppId,branch:data.steamBranch,username:data.steamUsername}} : {};
  }
  document.addEventListener('input',event => { if (event.target.id === 'game-port') portTyped = true; });
  document.addEventListener('change',event => {
    if (event.target.id === 'game-type') select();
    if (event.target.id === 'service-type') syncServiceSteamFields(event.target.closest('#service-form'));
  });
  document.addEventListener('click', async event => {
    if (event.target.closest('[data-game-retry]')) return load();
    const btn = event.target.closest('[data-action="cancel-game-job"]');
    if (!btn || btn.disabled) return;
    btn.disabled = true;
    try {
      await api(`/games/jobs/${btn.dataset.id}/cancel`, 'POST', {});
      await refresh();
      toast('Game installation cancelled.');
    } catch (err) {
      toast(err.message, true);
    } finally {
      if (btn.isConnected) btn.disabled = false;
    }
  });
  return {open,collect,mountService,serviceConfig};
})();

