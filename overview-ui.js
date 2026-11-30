window.HavenOverviewUI = (() => {
  const known = Number.isFinite;
  const share = (value,total) => known(value) && total > 0 ? Math.min(100,Math.max(0,value / total * 100)) : null;
  const rate = value => known(value) ? `${bytes(value)}/s` : '—';
  const expanded = new Set();
  let networkScope = 'computer';
  document.addEventListener('click',event => {
    const button = event.target.closest('[data-network-scope]');
    if (!button || button.dataset.networkScope === networkScope) return;
    networkScope = button.dataset.networkScope;
    const restoreFocus = preserveMainFocus();
    overview();
    restoreFocus();
  });
  function details(key,label,body,cls = '') {
    return `<details class="overview-details ${cls}" data-overview-panel="${esc(key)}" ${expanded.has(key) ? 'open' : ''}><summary data-overview-summary="${esc(key)}">${label}${icon('chevron')}</summary><div class="overview-details-body">${body}</div></details>`;
  }
  document.addEventListener('toggle',event => {
    const target = event.target, key = target.dataset?.overviewPanel;
    if (!key || !target.isConnected) return;
    if (target.open) expanded.add(key); else expanded.delete(key);
  },true);
  function storageTotal(services) {
    const roots = services.map(s => ({ path:String(s.storagePath || s.cwd || s.id).replace(/\\/g,'/').replace(/\/$/,'').toLowerCase(), storage:s.storage })).sort((a,b) => a.path.length - b.path.length);
    const unique = [];
    for (const root of roots) if (!unique.some(parent => root.path === parent.path || root.path.startsWith(parent.path + '/'))) unique.push(root);
    const measured = unique.filter(s => known(s.storage?.bytes));
    return { bytes:measured.length ? measured.reduce((n,s) => n + s.storage.bytes,0) : null, complete:measured.length === unique.length, count:unique.length };
  }
  function projectMetric(label,key,value,display,scope,hostValue) {
    const measured = known(value), amount = measured ? Math.min(100,Math.max(0,value)) : 0;
    const hostAmount = known(hostValue) ? Math.min(100,Math.max(0,hostValue)) : null;
    const comparison = `${key === 'disk' ? 'Drive total' : 'Whole PC'}: ${known(hostValue) ? percent(hostValue) : 'Not measured'}. Colored arc: this project.`;
    return `<div><dt>${icon(key)}${label}</dt><dd><div class="tile-utilization-ring utilization-${key} ${measured ? '' : 'unmeasured'}"><svg viewBox="0 0 100 100" role="img" aria-label="${esc(scope)}: ${measured ? percent(value) : 'Not measured'}" aria-description="${comparison}"><title>${comparison}</title><circle class="resource-ring-track" cx="50" cy="50" r="43"/>${known(hostAmount) ? `<circle class="resource-ring-host" cx="50" cy="50" r="43" pathLength="100" stroke-dasharray="${hostAmount} 100" transform="rotate(-90 50 50)"/>` : ''}<circle class="resource-ring-value" cx="50" cy="50" r="43" pathLength="100" stroke-dasharray="${amount} 100" transform="rotate(-90 50 50)"/></svg><strong>${display}</strong></div><small>${key === 'cpu' ? 'of host CPU' : measured ? `${percent(value)} ${key === 'memory' ? 'of host RAM' : 'of drive'}` : 'Not measured'}</small></dd></div>`;
  }
  function networkTotals(network) {
    return `<div class="network-totals"><span>Received <strong>${bytes(network?.totalReceived)}</strong></span><span>Sent <strong>${bytes(network?.totalSent)}</strong></span></div>`;
  }
  function networkMetric(network) {
    const measured = network?.available && known(network.received) && known(network.sent);
    const combined = measured ? network.received + network.sent : null;
    const received = measured && combined > 0 ? network.received / combined * 100 : 0;
    const sent = measured && combined > 0 ? network.sent / combined * 100 : 0;
    const label = measured ? `Live network traffic: receiving ${rate(network.received)}, sending ${rate(network.sent)}` : 'Live network traffic: Not measured';
    return `<div><dt title="Live receiving and sending rates">${icon('network')}Network</dt><dd><div class="tile-utilization-ring utilization-network ${measured ? '' : 'unmeasured'}"><svg viewBox="0 0 100 100" role="img" aria-label="${label}" aria-description="Segments compare current receiving and sending rates, not connection capacity."><title>${label}</title><circle class="resource-ring-track" cx="50" cy="50" r="43"/>${measured ? `<circle class="network-ring-received" cx="50" cy="50" r="43" pathLength="100" stroke-dasharray="${received} 100" transform="rotate(-90 50 50)"/><circle class="network-ring-sent" cx="50" cy="50" r="43" pathLength="100" stroke-dasharray="${sent} 100" stroke-dashoffset="${-received}" transform="rotate(-90 50 50)"/>` : ''}</svg><strong>${rate(combined)}</strong></div><small class="tile-network-direction-rates">${measured ? `<span class="network-received-label">↓ ${rate(network.received)}</span><span class="network-sent-label">↑ ${rate(network.sent)}</span>` : 'Not measured'}</small></dd></div>`;
  }
  function networkNumbers(network) {
    if (!network?.available) return `<div class="network-unavailable"><strong>Not available</strong><small>${esc(network?.reason || 'Waiting for network measurements.')}</small></div>`;
    return `<dl class="network-rates"><div><dt>↓ Receiving</dt><dd>${rate(network.received)}</dd></div><div><dt>↑ Sending</dt><dd>${rate(network.sent)}</dd></div></dl>`;
  }
  function networkPanel(network) {
    const host = state.system.network, current = networkScope === 'computer' ? host : network;
    const available = current && (networkScope === 'computer' ? current.available !== false : current.available);
    return `<section class="panel hero-network" aria-label="Computer and project network"><div class="tile-section-heading network-heading"><h3>${icon('network')}Network traffic</h3><div class="segmented network-scope" role="group" aria-label="Network scope"><button data-network-scope="computer" aria-pressed="${networkScope === 'computer'}">Computer</button><button data-network-scope="projects" aria-pressed="${networkScope === 'projects'}">Projects</button></div></div><div class="network-graph-body">${available ? `<dl class="network-current-rates"><div><dt>↓ Receiving</dt><dd>${rate(current.received)}</dd></div><div><dt>↑ Sending</dt><dd>${rate(current.sent)}</dd></div></dl>` : networkNumbers({available:false,reason:current?.reason || 'Waiting for network measurements.'})}${window.HavenDashboardUI.networkHistory(networkScope)}</div>${details('network-totals','Traffic details',`<div class="network-column-labels"><span></span><span>↓ Receiving</span><span>↑ Sending</span></div><div class="host-network"><h4 class="host-tone">Computer</h4><dl class="network-rates"><div><dt>↓ Receiving</dt><dd>${rate(host?.received)}</dd></div><div><dt>↑ Sending</dt><dd>${rate(host?.sent)}</dd></div></dl></div>${networkTotals(host)}<p class="network-caption">Adapter totals · reset with adapter counters</p><div class="projects-network"><h4 class="projects-tone">Projects</h4>${networkNumbers(network)}</div>${network?.available ? `${networkTotals(network)}<p class="network-caption">Totals for current process sessions</p>` : ''}<p class="network-scope-note">Project traffic includes local proxy connections and measures a different scope from network-adapter traffic.</p>`,'network-details')}</section>`;
  }
  function resources(s, overview = false) {
    const stopped = s.state === 'stopped', storage = s.storage;
    const diskShare = share(storage?.bytes,storage?.volume?.total);
    const driveUsed = known(storage?.volume?.free) ? share(storage.volume.total - storage.volume.free,storage.volume.total) : null;
    return `<dl class="tile-resources ${overview ? '' : 'project-metrics'}" aria-label="${esc(s.name)} resources">${projectMetric('CPU','cpu',stopped ? 0 : s.cpu,percent(stopped ? 0 : s.cpu),'CPU utilization',state.system.cpu)}${projectMetric('Memory','memory',share(stopped ? 0 : s.memory,state.system.memoryTotal),bytes(stopped ? 0 : s.memory),'Memory share of host RAM',share(state.system.memoryUsed,state.system.memoryTotal))}${projectMetric(overview ? 'Storage' : 'Disk usage','disk',diskShare,bytes(storage?.bytes),'Storage share of project drive',driveUsed)}${overview && !s.self ? networkMetric(s.network) : ''}</dl>`;
  }
  function tile(s) {
    const storage = s.storage, self = !!s.self;
    const domainControl = `<button class="text-button" data-project-domain-link="${s.id}" aria-label="${s.domain ? 'Change' : 'Link'} domain for ${esc(s.name)}">${s.domain ? 'Change' : 'Link domain'}</button>`;
    return `<article class="project-card overview-tile ${activityClass(s)} ${isGame(s) ? 'game-tile' : 'website-tile'} ${self ? 'haven-self-card' : ''}" aria-label="${esc(s.name)}">${self ? window.HavenSelfUI.identity(true) : ''}<div class="project-card-heading"><button class="project-name" ${self ? 'data-haven-settings' : `data-action="logs" data-id="${s.id}"`} aria-label="View ${esc(s.name)}"><span class="project-icon ${isGame(s) ? 'game' : ''}">${icon(self ? 'shield' : isGame(s) ? 'game' : 'globe')}</span><span><strong>${esc(s.name)}</strong><small>${self ? 'This manager &middot; v' + esc(s.version) : ''}${isGame(s) ? 'Game server · ' : ''}${self ? '' : esc(typeLabels[s.type] || s.type)}${s.components ? ` · ${s.readyCount}/${s.components.length} ready` : ''}</small></span></button>${badge(s)}</div>${activityPanel(s)}
      <div class="tile-address">${isGame(s) ? window.HavenGameDomains.connection(s) : s.domain ? `<a class="domain-link" href="https://${esc(s.domain)}" target="_blank" rel="noopener noreferrer">${esc(s.domain)} ${icon('arrow')}</a>` : '<span class="muted">No public domain</span>'}${domainControl}</div>
      ${window.HavenProjectPorts.card(s)}${window.HavenOperationsUI.commitInfo(s)}${resources(s,true)}
      ${s.error ? `<p class="tile-error">${esc(s.error)}</p>` : ''}${s.state === 'external' ? `<p class="tile-error">${esc(unmanagedMessage(s))}</p>` : ''}
      ${storage?.skipped ? '<p class="tile-storage-note">Some folders could not be scanned.</p>' : ''}
      ${!self && !s.network?.available ? `<div class="tile-network-notice">${networkNumbers(s.network)}</div>` : ''}
      ${self ? window.HavenSelfUI.updateStatus(true) : window.HavenOperationsUI.updateStatus(s,false,true)}<div class="tile-footer">${s.startedAt ? `<span class="tile-uptime">Up ${duration((Date.now() - s.startedAt) / 1000)}</span>` : ''}<div class="project-actions">${self ? `<button class="button small" data-haven-settings>${icon('settings')}Access settings</button><button class="button small" data-haven-tunnel>${icon('cloud')}Domain &amp; tunnel</button><span class="tile-secondary-actions"><button class="icon-button" data-page="settings" data-settings-section="startup">${icon('settings')}<span>Startup settings</span></button><button class="icon-button" data-haven-updates>${icon('restart')}<span>Updates</span></button></span>` : `${actions(s,'primary')}<span class="tile-secondary-actions">${actions(s,'secondary-compact')}<button class="icon-button" data-action="ops-updates" data-id="${s.id}" aria-label="Updates for ${esc(s.name)}" title="Project updates">${icon('restart')}<span>Updates</span></button></span>`}</div></div>
    </article>`;
  }
  function projectGroups(services) {
    if (!services.length) return `<div class="panel empty-state"><h3>No projects added yet</h3><p>Add a website or game server to see its utilization here.</p><button class="button primary" data-action="add">Add your first project</button></div>`;
    const filtered = services.filter(s => `${s.name} ${s.domain || ''} ${s.type}`.toLowerCase().includes(query.toLowerCase()));
    if (!filtered.length) return `<div class="empty-state small"><p>No projects match “${esc(query)}”.</p></div>`;
    return [[filtered.filter(s => !isGame(s) && s.type !== 'bot'),'Websites','websites'],[filtered.filter(isGame),'Game servers','games'],[filtered.filter(s => s.type === 'bot'),'Bots','bots']].map(([items,label,view]) => `<section class="overview-project-group ${view}-group" aria-label="${label}"><div class="overview-group-heading"><div class="overview-group-title"><span class="overview-group-icon">${icon(view === 'bots' ? 'bot' : view === 'websites' ? 'globe' : 'game')}</span><div><h2>${label}<span class="count-pill">${items.length}</span></h2><p>${view === 'bots' ? 'Discord, Telegram & background bots' : view === 'websites' ? 'Sites & web applications' : 'Multiplayer worlds & dedicated servers'} · ${items.filter(s => ['running','unverified'].includes(s.state)).length} running</p></div></div><button class="text-button" data-page="${view}">Manage ${label.toLowerCase()} ${icon('chevron')}</button></div>${items.length ? `<div class="overview-project-grid dash-card-grid">${items.map(window.HavenProjectUI.card).join('')}</div>` : `<div class="group-empty">No ${label.toLowerCase()} added. <button class="text-button" data-action="${view === 'bots' ? 'add-bot' : view === 'websites' ? 'import' : 'new-game'}">${view === 'bots' ? 'Add bot' : view === 'websites' ? 'Add website' : 'Create game server'}</button></div>`}</section>`).join('');
  }
  const uptimeStatusLabels = { up:'Online · running', degraded:'Degraded · starting or partial', down:'Down · needs attention', stopped:'Stopped', unrecorded:'No data recorded' };
  const fmtSlotTime = ms => new Date(ms).toLocaleTimeString('en-GB', { hour:'2-digit', minute:'2-digit' });
  function deriveUptimeEntry(s, slots, slotMs) {
    const existing = state.uptime?.series?.[s.id];
    if (existing && Array.isArray(existing.bars) && existing.bars.length === slots.length) return existing;
    const live = s.state === 'running' ? 'up' : s.state === 'stopped' ? 'stopped' : s.state === 'error' ? 'down' : 'degraded';
    const runningNow = s.state === 'running' && known(s.startedAt);
    let activeSlots = 0, upUnits = 0;
    const bars = slots.map((slotStart, idx) => {
      const st = idx === slots.length - 1 ? live : runningNow && slotStart + slotMs > s.startedAt ? 'up' : 'unrecorded';
      if (st === 'up') { activeSlots++; upUnits += 1; }
      else if (st === 'degraded') { activeSlots++; upUnits += .5; }
      else if (st === 'down') activeSlots++;
      return st;
    });
    return { bars, availability:activeSlots > 0 ? +(upUnits / activeSlots * 100).toFixed(1) : null };
  }
  function uptimePanel(visibleServices) {
    if (!visibleServices.length) return '';
    const slotMs = state.uptime?.slotMs || 1800000;
    const baseAt = state.sampleAt || Date.now();
    const endSlot = Math.floor(baseAt / slotMs) * slotMs;
    const slots = Array.isArray(state.uptime?.slots) && state.uptime.slots.length === 48
      ? state.uptime.slots
      : Array.from({ length:48 }, (_, i) => endSlot - (47 - i) * slotMs);
    const presetNames = { paper:'PaperMC', purpur:'Purpur', fabric:'Fabric', velocity:'Velocity Proxy' };
    const rows = visibleServices.map(s => {
      const self = !!s.self, game = isGame(s), bot = s.type === 'bot';
      const entry = deriveUptimeEntry(s, slots, slotMs);
      const avail = entry.availability;
      const availTone = s.state === 'error' || (known(avail) && avail < 90) ? 'is-low' : known(avail) && avail < 99 ? 'is-warn' : known(avail) ? 'is-good' : 'is-idle';
      const activeRun = !['stopped', 'error'].includes(s.state) && known(s.startedAt);
      const sessionText = activeRun ? `Up ${duration((Date.now() - s.startedAt) / 1000)}` : stateLabels[s.state] || s.state;
      const kindText = self ? `Manager · v${s.version}` : presetNames[s.gamePreset] || typeLabels[s.type] || s.type;
      const barsHtml = entry.bars.map((st, i) => {
        const range = `${fmtSlotTime(slots[i])}–${fmtSlotTime(slots[i] + slotMs)}`;
        return `<span class="uptime-bar is-${st}" data-slot="${i}" data-uptime-state="${st}" data-tooltip="${esc(`${s.name} (${range}) · ${uptimeStatusLabels[st] || st}`)}"></span>`;
      }).join('');
      return `<div class="uptime-row ${self ? 'is-self' : ''} state-${esc(s.state)}" data-uptime-id="${esc(s.id)}">
        <div class="uptime-entity">
          <span class="uptime-icon ${bot ? 'bot' : game ? 'game' : self ? 'self' : ''}">${icon(self ? 'shield' : bot ? 'bot' : game ? 'game' : 'globe')}</span>
          <div class="uptime-entity-text">
            <button type="button" class="uptime-name" data-open-project="${esc(s.id)}" aria-label="Open ${esc(s.name)}">${esc(s.name)}${self ? '<span class="uptime-self-tag">Self</span>' : ''}</button>
            <small>${esc(kindText)}</small>
          </div>
        </div>
        <div class="uptime-track-col">
          <div class="uptime-bars" role="img" aria-label="${esc(s.name)} 24-hour uptime: ${known(avail) ? percent(avail) : sessionText}">${barsHtml}</div>
        </div>
        <div class="uptime-meta">
          <strong class="uptime-pct ${availTone}">${known(avail) ? percent(avail) : '—'}</strong>
          <small class="${s.state === 'error' ? 'is-error' : activeRun ? 'is-up' : ''}">${esc(sessionText)}</small>
        </div>
      </div>`;
    }).join('');
    return `<section class="panel overview-uptime" aria-label="Service uptime">
      <div class="panel-heading uptime-panel-head">
        <div class="uptime-title-group">
          <div><h2>${icon('clock')}Service uptime <span class="uptime-window-pill">24h</span></h2><p class="uptime-subtitle">Haven manager and hosted projects · 30-minute intervals</p></div>
        </div>
        <div class="uptime-legend" aria-hidden="true">
          <span><i class="swatch-up"></i>Online</span>
          <span><i class="swatch-degraded"></i>Degraded</span>
          <span><i class="swatch-down"></i>Error</span>
          <span><i class="swatch-stopped"></i>Stopped</span>
        </div>
      </div>
      <div class="uptime-body">
        ${rows}
        <div class="uptime-axis" aria-hidden="true"><span class="uptime-axis-spacer"></span><div class="uptime-axis-labels"><span>24h ago</span><span>12h ago</span><span>Now</span></div><span class="uptime-axis-end"></span></div>
      </div>
    </section>`;
  }
  function render(services,resourcePanel) {
    const sys = state.system, storage = storageTotal(services), network = state.workloadSamples?.at(-1)?.network;
    const diskUsed = sys.disk ? sys.disk.total - sys.disk.free : null, diskPct = share(diskUsed,sys.disk?.total);
    const visibleServices = state.haven ? [state.haven,...services] : services;
    const running = visibleServices.filter(s => ['running','unverified'].includes(s.state)).length;
    const attention = services.filter(s => ['error','unhealthy','partial','retrying','unverified'].includes(s.state) || window.HavenOperationsUI.hasUpdateError(s)).length;
    const storageTip = known(diskUsed) && sys.disk?.total ? `Drive storage\n${bytes(diskUsed)} used of ${bytes(sys.disk.total)}${known(storage.bytes) ? ` · All projects: ${bytes(storage.bytes)}` : ''}` : '';
    const toolbarMeta = `<div class="overview-activity-head"><h2>Recent activity</h2><div class="overview-status-strip"><span class="overview-host-chip">${esc(sys.hostname || 'This computer')}</span><span class="overview-running"><span class="live-dot"></span>${running} of ${visibleServices.length} running</span>${attention ? `<span class="overview-attention">${attention} need attention</span>` : ''}${known(diskPct) ? `<span class="overview-storage-pill" id="overview-storage-pill" data-tooltip="${esc(storageTip)}">${icon('disk')}<span>Storage <strong>${percent(diskPct)}</strong> <em>· ${bytes(sys.disk?.free)} free</em></span></span>` : ''}</div></div>`;
    patchHTML($('#main'), heading('MANAGE','Overview','Your computer and projects, at a glance.',`<button class="button primary" data-action="add">${icon('plus')}Add project</button>`) +
      (state.telemetryError ? `<div class="notice warning">${esc(state.telemetryError)}</div>` : '') +
      (state.preview ? '<div class="preview-notice"><strong>Local preview</strong><span>Simulated data · sample GitHub URLs · updates do not change real websites</span></div>' : '') +
      `<div class="hero-lower">${resourcePanel(toolbarMeta)}${networkPanel(network)}</div>
      ${uptimePanel(visibleServices)}
      <div class="overview-project-toolbar"><div><h2>Your projects <span class="count-pill">${visibleServices.length}</span></h2></div><label class="search-field">${icon('search')}<input id="search" placeholder="Find a project…" aria-label="Search servers" value="${esc(query)}"></label></div><div id="services-body" class="overview-projects"></div>`);
    renderServices();
  }
  return { render,projectGroups,resources };
})();

