/* Server tools: ANSI/Minecraft § console formatting, Config Editor, JVM/Java Tuner, Firewall Helper, Server Groups, Unpublish & Local Auth. */
window.HavenServerTools = (() => {
  const MC_COLORS = {
    '0': 'mc-0', '1': 'mc-1', '2': 'mc-2', '3': 'mc-3',
    '4': 'mc-4', '5': 'mc-5', '6': 'mc-6', '7': 'mc-7',
    '8': 'mc-8', '9': 'mc-9', 'a': 'mc-a', 'b': 'mc-b',
    'c': 'mc-c', 'd': 'mc-d', 'e': 'mc-e', 'f': 'mc-f',
  };
  const ANSI_COLORS = {
    30: 'mc-0', 31: 'mc-4', 32: 'mc-2', 33: 'mc-6', 34: 'mc-1', 35: 'mc-5', 36: 'mc-3', 37: 'mc-7',
    90: 'mc-8', 91: 'mc-c', 92: 'mc-a', 93: 'mc-e', 94: 'mc-9', 95: 'mc-d', 96: 'mc-b', 97: 'mc-f',
  };

  function formatConsoleLine(line) {
    let color = '', bold = false, italic = false, under = false, strike = false;
    let out = '', open = false;
    const closeSpan = () => { if (open) { out += '</span>'; open = false; } };
    const openSpan = () => {
      closeSpan();
      const cls = [color, bold && 'mc-bold', italic && 'mc-italic', under && 'mc-under', strike && 'mc-strike'].filter(Boolean);
      if (cls.length) { out += `<span class="${cls.join(' ')}">`; open = true; }
    };
    const reset = () => { color = ''; bold = italic = under = strike = false; closeSpan(); };
    const regex = /\x1b\[([0-9;]*)m|\x1b\[[0-9;?]*[A-Za-z]|§([0-9a-fk-or])/gi;
    let last = 0, m;
    while ((m = regex.exec(line)) !== null) {
      if (m.index > last) out += esc(line.slice(last, m.index));
      last = regex.lastIndex;
      if (m[1] !== undefined) {
        const codes = m[1] ? m[1].split(';').map(Number) : [0];
        for (const code of codes) {
          if (code === 0) reset();
          else if (code === 1) { bold = true; openSpan(); }
          else if (code === 3) { italic = true; openSpan(); }
          else if (code === 4) { under = true; openSpan(); }
          else if (code === 9) { strike = true; openSpan(); }
          else if (code === 22) { bold = false; openSpan(); }
          else if (code === 39) { color = ''; openSpan(); }
          else if (ANSI_COLORS[code]) { color = ANSI_COLORS[code]; openSpan(); }
        }
      } else if (m[2] !== undefined) {
        const ch = m[2].toLowerCase();
        if (MC_COLORS[ch]) { color = MC_COLORS[ch]; bold = italic = under = strike = false; openSpan(); }
        else if (ch === 'l') { bold = true; openSpan(); }
        else if (ch === 'o') { italic = true; openSpan(); }
        else if (ch === 'n') { under = true; openSpan(); }
        else if (ch === 'm') { strike = true; openSpan(); }
        else if (ch === 'r') reset();
      }
    }
    if (last < line.length) out += esc(line.slice(last));
    closeSpan();
    return out;
  }

  function formatConsoleHtml(raw, filterQuery = '') {
    const text = String(raw ?? '');
    if (!text) return '';
    const q = String(filterQuery || '').trim().toLowerCase();
    const lines = text.split(/\r?\n/);
    const filtered = q ? lines.filter(line => line.replace(/\x1b\[[0-9;?]*[A-Za-z]|§[0-9a-fk-or]/gi, '').toLowerCase().includes(q)) : lines;
    if (q && !filtered.length) return `<span class="muted">No log lines match “${esc(filterQuery)}”.</span>`;
    return filtered.map(formatConsoleLine).join('\n');
  }

  /* ---------- 1. In-App Config File Editor ---------- */
  async function openConfigEditor(id) {
    const s = state.services.find(v => v.id === id);
    if (!s) return;
    showModal(modalHead('CONFIGURATION FILES', esc(s.name)) + skeleton('rows',4), true);
    try {
      const { files = [] } = await api(`/services/${encodeURIComponent(id)}/config-files`);
      const content = $('#modal-content');
      if (!content || !$('#modal').open) return;
      if (!files.length) {
        content.innerHTML = modalHead('CONFIGURATION FILES', esc(s.name)) + `<div class="empty-state small"><h3>No configuration files found</h3><p>Start the server once so it creates files such as <code>server.properties</code> in <code>${esc(s.storagePath || s.cwd)}</code>.</p></div><div class="modal-actions"><span></span><button class="button" type="button" data-action="close">Close</button></div>`;
        return;
      }
      content.innerHTML = modalHead('CONFIGURATION FILES', esc(s.name)) + `<div class="modal-bento-section"><div class="config-editor-bar"><div><label for="config-file-select">Configuration file</label><select id="config-file-select">${files.map(f => `<option value="${esc(f.path)}">${esc(f.path)} (${bytes(f.size)})${f.sensitive ? ' · sensitive' : ''}</option>`).join('')}</select></div><button type="button" class="button small" id="config-file-reload">${icon('restart')}Reload from disk</button></div><div id="config-props-summary"></div><label for="config-file-textarea">File contents <span class="fine-print">(UTF-8 · saving keeps a .haven.bak backup)</span></label><textarea id="config-file-textarea" class="config-code-area" rows="16" spellcheck="false"></textarea><p id="config-file-status" class="fine-print" role="status"></p></div><div class="modal-actions"><button type="button" class="button" data-action="close">Close</button><button type="button" class="button primary" id="config-file-save">Save file</button></div>`;
      const select = $('#config-file-select'), area = $('#config-file-textarea'), status = $('#config-file-status'), summary = $('#config-props-summary'), saveBtn = $('#config-file-save'), reloadBtn = $('#config-file-reload');
      async function loadSelected() {
        const rel = select.value;
        area.disabled = true; saveBtn.disabled = true; reloadBtn.disabled = true;
        status.textContent = `Loading ${rel}…`;
        try {
          const file = await api(`/services/${encodeURIComponent(id)}/config-file?path=${encodeURIComponent(rel)}`);
          if (!area.isConnected) return;
          area.value = file.content || '';
          status.textContent = `${file.path} · ${bytes(file.size)} · modified ${new Date(file.updatedAt).toLocaleString('en-GB')}`;
          if (file.properties) {
            const keys = ['server-port', 'max-players', 'online-mode', 'gamemode', 'difficulty', 'motd', 'white-list', 'view-distance'].filter(k => file.properties[k] !== undefined);
            summary.innerHTML = keys.length ? `<div class="config-prop-pills">${keys.map(k => `<span class="subtle-pill"><strong>${esc(k)}:</strong> ${esc(String(file.properties[k]).slice(0, 36))}</span>`).join('')}</div>` : '';
          } else {
            summary.innerHTML = '';
          }
        } catch (err) {
          if (status.isConnected) status.textContent = err.message;
          toast(err.message, true);
        } finally {
          if (area.isConnected) { area.disabled = false; saveBtn.disabled = false; reloadBtn.disabled = false; }
        }
      }
      select.onchange = loadSelected;
      reloadBtn.onclick = loadSelected;
      saveBtn.onclick = async () => {
        saveBtn.disabled = true;
        try {
          const saved = await api(`/services/${encodeURIComponent(id)}/config-file`, 'PUT', { path: select.value, content: area.value });
          status.textContent = `Saved ${saved.path} (${bytes(saved.size)}) at ${new Date(saved.updatedAt).toLocaleTimeString('en-GB')}. Restart the server to apply the changes.`;
          toast(`Saved ${saved.path}.`);
        } catch (err) {
          toast(err.message, true);
        } finally {
          if (saveBtn.isConnected) saveBtn.disabled = false;
        }
      };
      await loadSelected();
    } catch (error) {
      if ($('#modal').open) showModal(modalHead('CONFIGURATION FILES', esc(s.name)) + `<div class="notice warning">${esc(error.message)}</div><div class="modal-actions"><span></span><button class="button" type="button" data-action="close">Close</button></div>`);
    }
  }

  /* ---------- 2. JVM Memory, Aikar's Flags & Java Runtime Modal ---------- */
  async function openJvmSettings(id) {
    const s = state.services.find(v => v.id === id);
    if (!s) return;
    showModal(modalHead('JVM & JAVA RUNTIME', esc(s.name)) + '<p role="status">Detecting installed Java runtimes…</p>', true);
    try {
      const [jvm, javaRes] = await Promise.all([api(`/services/${encodeURIComponent(id)}/jvm`), api('/java-runtimes')]);
      const runtimes = javaRes?.runtimes || [];
      const content = $('#modal-content');
      if (!content || !$('#modal').open) return;
      const running = !['stopped', 'error'].includes(s.state);
      const hasCurrent = runtimes.some(r => r.path.toLowerCase() === String(jvm.executable || 'java').toLowerCase());
      const options = [
        ...(!hasCurrent && jvm.executable ? [{ path: jvm.executable, label: `${jvm.executable} (current)` }] : []),
        ...(!runtimes.some(r => r.path === 'java') && jvm.executable !== 'java' ? [{ path: 'java', label: 'java (system PATH)' }] : []),
        ...runtimes.map(r => ({ path: r.path, label: `Java ${r.major} (${r.version}) · ${r.path}` })),
      ];
      content.innerHTML = modalHead('JVM & JAVA RUNTIME', esc(s.name)) + `<form id="jvm-settings-editor" data-id="${esc(id)}">${running ? '<div class="notice warning">Stop this server before changing JVM memory or the Java runtime.</div>' : ''}<div class="modal-bento-section"><div class="plan-section-title"><h3>Java installation</h3><span class="subtle-pill">${runtimes.length} detected</span></div><label for="jvm-executable">Java executable</label><select id="jvm-executable" name="executable">${options.map(o => `<option value="${esc(o.path)}" ${o.path.toLowerCase() === String(jvm.executable || 'java').toLowerCase() ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select><small>Minecraft 1.20.5+ needs Java 21. 1.18–1.20.4 uses Java 17. Older modded servers may need Java 8 or 11.</small></div><div class="modal-bento-section"><div class="plan-section-title"><h3>Memory &amp; garbage collection</h3><span class="subtle-pill">G1GC</span></div><div class="form-grid"><div><label for="jvm-min-gb">Minimum memory -Xms (GB)</label><input id="jvm-min-gb" name="minMemoryGB" type="number" min="1" max="128" required value="${esc(jvm.minMemoryGB || 2)}"></div><div><label for="jvm-max-gb">Maximum memory -Xmx (GB)</label><input id="jvm-max-gb" name="maxMemoryGB" type="number" min="1" max="128" required value="${esc(jvm.maxMemoryGB || 4)}"></div></div><div class="inline jvm-presets">${[2, 4, 6, 8, 12, 16].map(gb => `<button type="button" class="button small" data-jvm-preset="${gb}">${gb} GB</button>`).join('')}</div><label class="setup-check"><input type="checkbox" id="jvm-aikar" name="aikarFlags" ${jvm.aikarFlags ? 'checked' : ''}><span>Use Aikar’s G1GC flags (recommended for Paper and Purpur servers)</span></label></div><div class="modal-actions"><button type="button" class="button" data-action="close">Cancel</button><button type="submit" class="button primary" ${running ? 'disabled' : ''}>Save JVM settings</button></div></form>`;
      content.querySelectorAll('[data-jvm-preset]').forEach(btn => btn.onclick = () => {
        const gb = Number(btn.dataset.jvmPreset);
        $('#jvm-max-gb').value = gb;
        $('#jvm-min-gb').value = gb;
      });
      $('#jvm-settings-editor').onsubmit = async e => {
        e.preventDefault();
        const save = $('#jvm-settings-editor [type="submit"]');
        save.disabled = true;
        try {
          await api(`/services/${encodeURIComponent(id)}/jvm`, 'PATCH', {
            executable: $('#jvm-executable').value,
            minMemoryGB: Number($('#jvm-min-gb').value),
            maxMemoryGB: Number($('#jvm-max-gb').value),
            aikarFlags: $('#jvm-aikar').checked,
          });
          closeModal();
          await refresh();
          toast('JVM settings saved.');
        } catch (err) {
          toast(err.message, true);
          if (save.isConnected) save.disabled = running;
        }
      };
    } catch (error) {
      if ($('#modal').open) showModal(modalHead('JVM & JAVA RUNTIME', esc(s.name)) + `<div class="notice warning">${esc(error.message)}</div><div class="modal-actions"><span></span><button class="button" type="button" data-action="close">Close</button></div>`);
    }
  }

  /* ---------- 3. Windows Firewall Helper Modal ---------- */
  async function openFirewallModal(id) {
    const s = state.services.find(v => v.id === id);
    if (!s) return;
    showModal(modalHead('WINDOWS FIREWALL', esc(s.name)) + skeleton('lines',4));
    try {
      const info = await api(`/services/${encodeURIComponent(id)}/firewall`);
      renderFirewallBody(s, info);
    } catch (error) {
      if ($('#modal').open) showModal(modalHead('WINDOWS FIREWALL', esc(s.name)) + `<div class="notice warning">${esc(error.message)}</div><div class="modal-actions"><span></span><button class="button" type="button" data-action="close">Close</button></div>`);
    }
  }

  function renderFirewallBody(s, info) {
    const content = $('#modal-content');
    if (!content || !$('#modal').open) return;
    info = info || {};
    const checked = (Array.isArray(info.ports) ? info.ports : []).filter(p => p?.port).map(p => ({ ...p, protocol: String(p.protocol || 'tcp').toUpperCase() }));
    // When the check returns nothing, still list the ports Stuurhut knows about, with their rule status unknown.
    const listed = new Map();
    for (const p of s.endpoints || (s.components || [s]).filter(c => c.port)) if (p?.port) listed.set(`${String(p.protocol || 'tcp').toUpperCase()} ${p.port}`, { port: p.port, protocol: String(p.protocol || 'tcp').toUpperCase() });
    const fallback = !checked.length && listed.size > 0, ports = checked.length ? checked : [...listed.values()];
    const missing = checked.filter(p => p.allowed !== true);
    const psCommands = missing.map(p => `New-NetFirewallRule -DisplayName "Stuurhut - ${s.name.replace(/"/g, '')} (${p.protocol} ${p.port})" -Direction Inbound -Action Allow -Protocol ${p.protocol} -LocalPort ${p.port}`).join('\n');
    const who = s.type === 'bot' ? 'This bot only makes outbound connections, so it normally needs no inbound rule. Allow a port only if the bot also receives webhooks or serves a page.' : isGame(s) ? 'Players outside your home network also need port forwarding on your router.' : 'Visitors outside your home network also need port forwarding on your router, unless the site is published through a tunnel.';
    content.innerHTML = modalHead('WINDOWS FIREWALL', esc(s.name)) + `<p>Inbound Windows Defender Firewall rules for <strong>${esc(s.name)}</strong>. ${who}</p>${info.error ? `<div class="notice warning">${esc(info.error)}</div>` : fallback ? '<p class="fine-print">Stuurhut could not read the firewall rules for these ports, so their status is unknown.</p>' : ''}<div class="modal-bento-section">${ports.length ? `<ul class="health-list">${ports.map(p => `<li><span class="health-dot state-${p.allowed === true ? 'running' : p.allowed === false ? 'unhealthy' : 'external'}"></span><div><strong>${esc(p.protocol)} :${esc(p.port)}</strong><small>${p.allowed === true ? 'Inbound traffic allowed' : p.allowed === false ? 'No inbound allow rule found' : 'Rule status unavailable'}</small></div><span class="health-state">${p.allowed === true ? 'Allowed' : p.allowed === false ? 'Blocked / missing' : 'Unknown'}</span></li>`).join('')}</ul>` : '<p class="fine-print">No listening ports are configured for this project.</p>'}</div>${missing.length && psCommands ? `<details><summary>Or run this in administrator PowerShell</summary><pre>${esc(psCommands)}</pre></details>` : ''}<div class="modal-actions"><button type="button" class="button" data-action="close">Done</button>${ports.length && missing.length ? `<button type="button" class="button primary" id="firewall-allow-btn">Allow ports in Firewall</button>` : ''}</div>`;
    const btn = $('#firewall-allow-btn');
    if (btn) btn.onclick = async () => {
      btn.disabled = true;
      try {
        const updated = await api(`/services/${encodeURIComponent(s.id)}/firewall`, 'POST', {});
        renderFirewallBody(s, updated);
        toast('Windows Firewall inbound rules added.');
      } catch (err) {
        toast(err.message, true);
        if (btn.isConnected) btn.disabled = false;
      }
    };
  }

  /* ---------- 4. Local Dashboard Password Unlock Modal ---------- */
  function promptUnlock(message = 'Enter your local dashboard password to unlock Stuurhut.') {
    if ($('#modal').open && $('#unlock-editor')) return;
    showModal(modalHead('AUTHENTICATION REQUIRED', 'Unlock Stuurhut') + `<form id="unlock-editor"><p>${esc(message)}</p><div class="modal-bento-section"><label for="unlock-password">Local dashboard password</label><input id="unlock-password" name="password" type="password" required autocomplete="current-password" autofocus></div><p id="unlock-error" class="error-text" role="alert"></p><div class="modal-actions"><span></span><button type="submit" class="button primary">Unlock dashboard</button></div></form>`);
    $('#unlock-password')?.focus();
    $('#unlock-editor').onsubmit = async e => {
      e.preventDefault();
      const btn = $('#unlock-editor [type="submit"]');
      btn.disabled = true;
      $('#unlock-error').textContent = '';
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'X-Haven-Client': '1', 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: $('#unlock-password').value }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Incorrect password.');
        closeModal();
        await refresh();
        render();
        toast('Dashboard unlocked.');
      } catch (err) {
        if ($('#unlock-error')) $('#unlock-error').textContent = err.message;
        if (btn.isConnected) btn.disabled = false;
      }
    };
  }

  /* ---------- Delegated Click Handlers ---------- */
  document.addEventListener('click', async event => {
    const groupBtn = event.target.closest('[data-group-action]');
    if (groupBtn && !groupBtn.disabled) {
      if (document.body.classList.contains('is-offline')) return toast('Stuurhut is not reachable right now. This will work again once the connection is back.', true);
      const groupAction = groupBtn.dataset.groupAction;
      const groupName = groupBtn.dataset.group;
      groupBtn.disabled = true;
      try {
        const res = await api('/groups/action', 'POST', { group: groupName, action: groupAction });
        const failed = (res.results || []).filter(r => !r.ok);
        await refresh();
        if (failed.length) toast(`${groupName}: ${failed.map(f => `${f.name} (${f.error})`).join('; ')}`, true);
        else toast(`${groupName}: ${groupAction === 'stop' ? 'stopped' : groupAction === 'restart' ? 'restarted' : 'started'} ${(res.results || []).length} server(s).`);
      } catch (err) {
        toast(err.message, true);
      } finally {
        if (groupBtn.isConnected) groupBtn.disabled = false;
      }
      return;
    }

    const btn = event.target.closest('[data-action]');
    if (!btn || btn.disabled) return;
    // While offline app.js already says that actions are paused; don't open dialogs that can't load.
    if (document.body.classList.contains('is-offline')) return;
    const { action, id } = btn.dataset;
    try {
      if (action === 'config-files') return await openConfigEditor(id);
      if (action === 'jvm-settings') return await openJvmSettings(id);
      if (action === 'firewall-check') return await openFirewallModal(id);
      if (action === 'sync-tunnel-port') {
        btn.disabled = true;
        await api(`/services/${encodeURIComponent(id)}/publishing/sync-port`, 'POST', {});
        await refresh();
        toast('Tunnel target updated to the current local port.');
        return;
      }
      if (action === 'unpublish-domain') {
        const project = id === 'haven' ? state.haven : state.services.find(s => s.id === id);
        return confirmDialog(`Unpublish ${project?.domain || 'domain'}?`, `This removes the public address from ${project?.name || 'this project'} and deletes its Stuurhut-managed tunnel route and CNAME record.`, async () => {
          await api(`/services/${encodeURIComponent(id)}/publishing`, 'DELETE');
          closeModal();
          await refresh();
          toast('Domain unpublished and tunnel route removed.');
        }, true);
      }
      if (action === 'unpublish-game-domain') {
        const project = state.services.find(s => s.id === id);
        return confirmDialog(`Unpublish ${project?.domain || 'game domain'}?`, `This unlinks ${project?.domain || 'the join address'} from ${project?.name || 'this server'} and removes Stuurhut-managed DNS/SRV records in Cloudflare.`, async () => {
          await api(`/services/${encodeURIComponent(id)}/game-domain`, 'DELETE');
          closeModal();
          await refresh();
          toast('Game domain unpublished.');
        }, true);
      }
      if (action === 'ops-backup-download') {
        btn.disabled = true;
        const backupId = btn.dataset.backup;
        const res = await fetch(`/api/services/${encodeURIComponent(id)}/backups/${encodeURIComponent(backupId)}/download`, { headers: { 'X-Haven-Client': '1' } });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || 'Backup download failed.');
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const disp = res.headers.get('Content-Disposition') || '';
        const fname = /filename="([^"]+)"/.exec(disp)?.[1] || `stuurhut-backup-${backupId.slice(0, 8)}.zip`;
        a.href = url;
        a.download = fname;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        toast('Backup download started.');
        return;
      }
      if (action === 'ops-backup-delete') {
        const backupId = btn.dataset.backup;
        const fromModal = Boolean(btn.closest('#modal'));
        return confirmDialog('Delete saved backup?', 'This permanently deletes the backup from disk. Live project files are untouched.', async () => {
          await api(`/services/${encodeURIComponent(id)}/backups/${encodeURIComponent(backupId)}`, 'DELETE');
          await refresh();
          if (fromModal) await window.HavenOperationsUI.openBackups(id);
          else closeModal();
          toast('Saved backup deleted.');
        }, true);
      }
    } catch (err) {
      toast(err.message, true);
    } finally {
      if (btn?.isConnected) btn.disabled = false;
    }
  });

  return { formatConsoleHtml, promptUnlock };
})();


