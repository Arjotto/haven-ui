// The Monitoring page: computer and project usage, network traffic and 24-hour uptime.
window.HavenMonitorUI = (() => {
  const known = Number.isFinite;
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
    placeTraffic(target);
  },true);
  // Keep the floating traffic panel between the card heading and its own summary, so the scope buttons stay visible.
  // The live refresh patches attributes and drops the inline value, so render() calls this again after every patch.
  function placeTraffic(target) {
    const card = target?.open ? target.closest('.hero-network') : null, head = card?.querySelector('.network-heading');
    if (head) target.style.setProperty('--traffic-room',`${Math.max(160,target.getBoundingClientRect().top - head.getBoundingClientRect().bottom - 16)}px`);
  }
  // Traffic details floats over the network card, so a click elsewhere or Escape closes it like a popover.
  document.addEventListener('click',event => { const open = document.querySelector('.network-details[open]'); if (open && !open.contains(event.target)) open.open = false; });
  document.addEventListener('keydown',event => { const open = document.querySelector('.network-details[open]'); if (event.key === 'Escape' && open) { open.open = false; open.querySelector('summary')?.focus(); } });
  function storageTotal(services) {
    const roots = services.map(s => ({ path:String(s.storagePath || s.cwd || s.id).replace(/\\/g,'/').replace(/\/$/,'').toLowerCase(), storage:s.storage })).sort((a,b) => a.path.length - b.path.length);
    const unique = [];
    for (const root of roots) if (!unique.some(parent => root.path === parent.path || root.path.startsWith(parent.path + '/'))) unique.push(root);
    const measured = unique.filter(s => known(s.storage?.bytes));
    return { bytes:measured.length ? measured.reduce((n,s) => n + s.storage.bytes,0) : null, complete:measured.length === unique.length, count:unique.length };
  }
  function networkTotals(network) {
    return `<div class="network-totals"><span>Received <strong>${bytes(network?.totalReceived)}</strong></span><span>Sent <strong>${bytes(network?.totalSent)}</strong></span></div>`;
  }
  function networkNumbers(network) {
    if (!network?.available) return `<div class="network-unavailable"><strong>Not available</strong><small>${esc(network?.reason || 'Waiting for network measurements.')}</small></div>`;
    return `<dl class="network-rates"><div><dt>↓ Receiving</dt><dd>${rate(network.received)}</dd></div><div><dt>↑ Sending</dt><dd>${rate(network.sent)}</dd></div></dl>`;
  }
  function networkPanel(network) {
    const host = state.system.network, current = networkScope === 'computer' ? host : network;
    const available = current && (networkScope === 'computer' ? current.available !== false : current.available);
    return `<section class="panel hero-network" aria-label="Computer and project network"><div class="tile-section-heading network-heading"><h3>${icon('network')}Network traffic</h3><div class="segmented network-scope" role="group" aria-label="Network scope"><button data-network-scope="computer" aria-pressed="${networkScope === 'computer'}">Computer</button><button data-network-scope="projects" aria-pressed="${networkScope === 'projects'}">Projects</button></div></div><div class="network-graph-body">${available ? `<dl class="network-current-rates"><div><dt>↓ Receiving</dt><dd>${rate(current.received)}</dd></div><div><dt>↑ Sending</dt><dd>${rate(current.sent)}</dd></div></dl>` : networkNumbers({available:false,reason:current?.reason || 'Waiting for network measurements.'})}${window.HavenDashboardUI.networkHistory(networkScope)}</div>${details('network-totals','Traffic details',`<div class="network-column-labels"><span></span><span>↓ Receiving</span><span>↑ Sending</span></div><div class="host-network"><h4 class="host-tone">Computer</h4><dl class="network-rates"><div><dt>↓ Receiving</dt><dd>${rate(host?.received)}</dd></div><div><dt>↑ Sending</dt><dd>${rate(host?.sent)}</dd></div></dl></div>${networkTotals(host)}<p class="network-caption">Adapter totals · reset with adapter counters</p><div class="projects-network"><h4 class="projects-tone">Projects</h4>${networkNumbers(network)}</div>${network?.available ? `${networkTotals(network)}<p class="network-caption">Totals for current process sessions</p>` : ''}<p class="network-scope-note">Project traffic includes local proxy connections, so it will not match the adapter totals.</p>`,'network-details')}</section>`;
  }
  const uptimeStatusLabels = { up:'Online · running', degraded:'Degraded · starting or partial', down:'Down · needs attention', stopped:'Stopped', unrecorded:'No data recorded' };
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
      const maint = !!window.HavenAdminTools?.inMaintenance?.(s.id);
      const availTone = maint ? 'is-maint' : s.state === 'error' || (known(avail) && avail < 90) ? 'is-low' : known(avail) && avail < 99 ? 'is-warn' : known(avail) ? 'is-good' : 'is-idle';
      const activeRun = !['stopped', 'error'].includes(s.state) && known(s.startedAt);
      const sessionText = maint ? 'Maintenance' : activeRun ? `Up ${duration((Date.now() - s.startedAt) / 1000)}` : stateLabels[s.state] || s.state;
      const kindText = self ? `Manager · v${s.version}` : presetNames[s.gamePreset] || typeLabels[s.type] || s.type;
      const barsHtml = entry.bars.map((st, i) => {
        const range = `${window.HavenDashboardUI.clock(slots[i])}–${window.HavenDashboardUI.clock(slots[i] + slotMs)}`;
        return `<span class="uptime-bar is-${esc(st)}" data-slot="${i}" data-uptime-state="${esc(st)}" data-tooltip="${esc(`${s.name} (${range}) · ${uptimeStatusLabels[st] || st}`)}"></span>`;
      }).join('');
      return `<div class="uptime-row ${self ? 'is-self' : ''} state-${esc(s.state)}" data-uptime-id="${esc(s.id)}">
        <div class="uptime-entity">
          <span class="uptime-icon ${bot ? 'bot' : game ? 'game' : self ? 'self' : ''}">${icon(self ? 'shield' : bot ? 'bot' : game ? 'game' : 'globe')}</span>
          <div class="uptime-entity-text">
            <button type="button" class="uptime-name" data-open-project="${esc(s.id)}" aria-label="Open ${esc(s.name)}" title="${esc(s.name)}"><span class="uptime-name-text">${esc(s.name)}</span>${self ? '<span class="uptime-self-tag">Self</span>' : ''}</button>
            <small>${esc(kindText)}</small>
          </div>
        </div>
        <div class="uptime-track-col">
          <div class="uptime-bars" role="img" aria-label="${esc(s.name)} 24-hour uptime: ${known(avail) ? percent(avail) : esc(sessionText)}">${barsHtml}</div>
        </div>
        <div class="uptime-meta">
          <strong class="uptime-pct ${availTone}">${known(avail) ? percent(avail) : '—'}</strong>
          <small class="${maint ? 'is-maint' : s.state === 'error' ? 'is-error' : activeRun ? 'is-up' : ''}">${esc(sessionText)}</small>
        </div>
      </div>`;
    }).join('');
    return `<section class="panel overview-uptime" aria-label="Uptime">
      <div class="panel-heading uptime-panel-head">
        <div class="uptime-title-group">
          <div><h2>${icon('clock')}Uptime <span class="uptime-window-pill">24h</span></h2><p class="uptime-subtitle">Stuurhut and your projects · 30-minute intervals</p></div>
        </div>
        <div class="uptime-legend" aria-hidden="true">
          <span><i class="swatch-up"></i>Online</span>
          <span><i class="swatch-degraded"></i>Degraded</span>
          <span><i class="swatch-down"></i>Error</span>
          <span><i class="swatch-stopped"></i>Stopped</span>
          <span><i class="swatch-unrecorded"></i>No data</span>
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
    const diskUsed = sys.disk ? sys.disk.total - sys.disk.free : null, diskPct = window.HavenDashboardUI.share(diskUsed,sys.disk?.total);
    const visibleServices = state.haven ? [state.haven,...services] : services;
    const storageTip = known(diskUsed) && sys.disk?.total ? `Drive storage\n${bytes(diskUsed)} used of ${bytes(sys.disk.total)}${known(storage.bytes) ? ` · All projects: ${bytes(storage.bytes)}` : ''}` : '';
    const toolbarMeta = `<div class="overview-activity-head"><h2>Recent activity</h2><div class="overview-status-strip"><span class="overview-host-chip">${esc(sys.hostname || 'This computer')}</span>${known(diskPct) ? `<span class="overview-storage-pill" id="overview-storage-pill" data-tooltip="${esc(storageTip)}">${icon('disk')}<span>Storage <strong>${percent(diskPct)}</strong> <em>· ${bytes(sys.disk?.free)} free</em></span></span>` : ''}</div></div>`;
    patchHTML($('#main'), heading('','Monitoring','') +
      (state.telemetryError ? `<div class="notice warning">${esc(state.telemetryError)}</div>` : '') +
      `<div class="hero-lower">${resourcePanel(toolbarMeta)}${networkPanel(network)}</div>
      ${uptimePanel(visibleServices)}`);
    placeTraffic(document.querySelector('#main .network-details[open]'));
  }
  return { render };
})();

