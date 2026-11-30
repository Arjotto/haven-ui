/* Shared dashboard views. All charts use real collector or provider samples. */
window.HavenDashboardUI = (() => {
  let focus = 'all', focusMenuOpen = false, domainBusy = false, domainAt = 0, dnsBusy = false, dnsSequence = 0;
  let providerErrors = {}, recordsError = '', recordsZone = '', trafficBusy = false, trafficSelection = 'all', trafficError = '', trafficAt = 0, trafficSequence = 0;
  const pendingPreferences = new Set();
  const projects = () => state.services.filter(s => !s.cloudflareTunnel);
  const finite = n => Number.isFinite(n);
  const ratio = (value, total) => finite(value) && total ? Math.min(100, Math.max(0, value / total * 100)) : null;
  const sum = (items, key) => {
    const workloads = items.filter(s => !s.self);
    return workloads.some(s => s.state !== 'stopped' && !finite(s[key])) ? null : workloads.reduce((n, s) => n + (s[key] || 0), 0);
  };
  const clock = at => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const statusNote = s => s.error ? `<small class="error-text">${esc(s.error)}</small>` : '';
  function chart(samples, series, max, label, format, width = 360) {
    const times = samples.map(s => s.at).filter(finite), first = Math.min(...times), last = Math.max(...times);
    if (samples.length < 2 || last <= first || !series.some(line => samples.filter(s => finite(line.value(s))).length >= 2)) return `<div class="chart-wait">Collecting real samples. The chart appears after the next measurement.</div>`;
    const height = 180, top = 15, bottom = 150;
    const limit = max || Math.max(1, ...series.flatMap(line => samples.map(s => line.value(s)).filter(finite))) * 1.12;
    const x = at => 58 + (at - first) / (last - first) * (width - 70), y = value => bottom - Math.min(limit, Math.max(0, value)) / limit * (bottom - top);
    const paths = series.map(line => {
      const segments = [];
      let segment = [];
      for (const s of samples) {
        const value = line.value(s);
        if (!finite(value) || !finite(s.at)) {
          if (segment.length) segments.push(segment);
          segment = []; continue;
        }
        segment.push({x:x(s.at),y:y(value)});
      }
      if (segment.length) segments.push(segment);
      const point = p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      const curves = segments.map(points => {
        const slopes = points.slice(1).map((p,i) => (p.y - points[i].y) / (p.x - points[i].x || 1));
        const tangents = points.map((p,i) => {
          if (!i) return slopes[0] || 0;
          if (i === points.length - 1) return slopes[i - 1] || 0;
          const before = slopes[i - 1], after = slopes[i];
          return before * after > 0 ? 2 * before * after / (before + after) : 0;
        });
        return `M${point(points[0])}` + points.slice(1).map((p,i) => {
          const previous = points[i], bend = (p.x - previous.x) * .2;
          const bound = value => Math.max(Math.min(previous.y,p.y),Math.min(Math.max(previous.y,p.y),value));
          return ` C${point({x:previous.x + bend,y:bound(previous.y + tangents[i] * bend)})} ${point({x:p.x - bend,y:bound(p.y - tangents[i + 1] * bend)})} ${point(p)}`;
        }).join('');
      });
      const d = curves.join(' ');
      const area = segments.map((segment,i) => segment.length > 1
        ? `${curves[i]} L${segment.at(-1).x.toFixed(1)},${bottom} L${segment[0].x.toFixed(1)},${bottom} Z` : '').join(' ');
      const points = samples.flatMap((s,i) => {
        const value = line.value(s);
        if (!finite(value) || !finite(s.at)) return [];
        return `<circle class="chart-point point-${line.tone}${i === samples.length - 1 ? ' latest-point' : ''}" cx="${x(s.at).toFixed(1)}" cy="${y(value).toFixed(1)}" r="${i === samples.length - 1 ? 2.6 : 3.5}"><title>${esc(format(value))} · ${new Date(s.at).toLocaleTimeString('en-GB')}</title></circle>`;
      }).join('');
      return `<path class="chart-area area-${line.tone}" d="${area}" aria-hidden="true"/><path class="series-${line.tone}" d="${d}" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>${points}`;
    }).join('');
    return `<svg class="resource-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}"><title>${esc(label)}</title>${[0, .25, .5, .75, 1].map(t => `<line x1="58" x2="${width - 12}" y1="${y(t * limit)}" y2="${y(t * limit)}" class="chart-grid"/><text x="48" y="${y(t * limit) + 4}" text-anchor="end">${esc(format(t * limit))}</text>`).join('')}${paths}<text x="58" y="176">${clock(first)}</text><text x="${width - 12}" y="176" text-anchor="end">${clock(last)}</text></svg>`;
  }
  function workload() {
    const all = projects(), sample = state.workloadSamples?.at(-1);
    return { cpu: sample ? sample.cpu : sum(all, 'cpu'), memory: sample ? sample.memory : sum(all, 'memory') };
  }
  function networkHistory(scope) {
    const computer = scope === 'computer';
    const samples = computer ? state.samples || [] : state.workloadSamples || [];
    const current = computer ? state.system.network : samples.at(-1)?.network;
    if (!current || current.available === false || !computer && !current.available) return '';
    const value = (sample,key) => sample.network && (computer ? sample.network.available !== false : sample.network.available === true) ? sample.network[key] : null;
    return chart(samples,[{tone:'cyan',value:s => value(s,'received')},{tone:'lavender',value:s => value(s,'sent')}],null,`Recent ${computer ? 'computer' : 'project'} network traffic. Missing samples are gaps.`,v => `${bytes(v,0)}/s`) + `<div class="chart-legend network-chart-legend"><span class="legend-cyan">Receiving</span><span class="legend-lavender">Sending</span><small>Last ${samples.length} samples · ${computer ? 'Network adapters' : 'Project processes'}</small></div>`;
  }
  function controls(s) {
    const autoUpdate = isGame(s) ? !!s.automation?.maintenance?.updateHours : s.pendingUpdateSettings?.input?.enabled ?? !!s.automation?.deploy?.enabled;
    return `<div class="project-switches">${[['autoStart', 'Start with Haven', 'When this manager starts', s.autoStart], ['autoRestart', 'Restart after a crash', 'Recover unexpected stops', s.autoRestart], ['autoUpdate', 'Automatic updates', s.type === 'minecraft' ? 'Minecraft upgrades are manual' : isGame(s) ? 'Scheduled game updates' : s.automation?.deploy?.repository ? `${s.demoRepository ? 'Demo branch' : 'From'} ${s.automation.deploy.branch || 'main'}${s.demoRepository ? ' (simulated)' : ' on GitHub'}` : 'Set up in Updates & backups', autoUpdate]].map(([key, label, help, on]) => `<label><input type="checkbox" role="switch" data-project-preference="${key}" data-id="${s.id}" aria-label="${label} for ${esc(s.name)}" aria-describedby="preference-${s.id}-${key}" ${on ? 'checked' : ''} ${pendingPreferences.has(s.id) || s.busy || projectActivity(s)?.active || key === 'autoUpdate' && s.type === 'minecraft' ? 'disabled' : ''}><span>${label}<small id="preference-${s.id}-${key}">${esc(help)}</small></span></label>`).join('')}</div>`;
  }
  function table(services) {
    const filtered = services.filter(s => `${s.name} ${s.domain} ${s.type}`.toLowerCase().includes(query.toLowerCase()));
    if (!services.length) return `<div class="empty-state"><h3>${page === 'bots' ? 'No bots yet' : page === 'games' ? 'No game servers yet' : page === 'websites' ? 'No websites yet' : 'No projects added yet'}</h3><p>${page === 'games' ? 'Create a game server, then start it when installation finishes.' : 'Add an existing project folder to manage its status, logs, updates, and backups.'}</p><button class="button primary" data-action="${page === 'bots' ? 'add-bot' : page === 'games' ? 'new-game' : page === 'websites' ? 'import' : 'add'}">${icon('plus')}${page === 'bots' ? 'Add your first bot' : page === 'games' ? 'Install your first server' : page === 'websites' ? 'Choose website folder' : 'Add your first project'}</button><details class="empty-options"><summary>Other ways to add a project</summary><button class="text-button" data-action="discover">Find projects in Documents</button></details></div>`;
    if (!filtered.length) return `<div class="empty-state small"><p>No projects match “${esc(query)}”.</p></div>`;
    return `<div class="project-list" role="region" aria-label="Managed projects">${window.HavenProjectUI.grid(filtered)}</div>`;
  }
  function focusDropdown(all, selected) {
    const kindOf = s => !s ? 'all' : s.type === 'bot' ? 'bot' : isGame(s) ? 'game' : 'web';
    const glyphOf = kind => kind === 'all' ? 'grid' : kind === 'bot' ? 'bot' : kind === 'game' ? 'game' : 'globe';
    const dotOf = s => s.state === 'running' ? 'is-up' : s.state === 'error' || s.state === 'unhealthy' ? 'is-down' : s.state === 'stopped' ? 'is-stopped' : 'is-warn';
    const activeKind = kindOf(selected), activeLabel = selected ? selected.name : 'Computer & all projects';
    const projectItems = all.map(s => {
      const kind = kindOf(s), active = focus === s.id;
      return `<button type="button" class="haven-dropdown-option ${active ? 'is-selected' : ''}" role="option" aria-selected="${active}" data-focus-option="${esc(s.id)}"><span class="haven-opt-icon is-${kind}">${icon(glyphOf(kind))}</span><span class="haven-opt-label">${esc(s.name)}</span><span class="haven-opt-end"><span class="haven-opt-dot ${dotOf(s)}" aria-hidden="true"></span>${active ? `<span class="haven-opt-check" aria-hidden="true">${icon('check')}</span>` : ''}</span></button>`;
    }).join('');
    return `<div class="chart-selector" id="resource-focus-wrap"><span class="chart-selector-label">CPU &amp; memory</span><div class="haven-dropdown ${focusMenuOpen ? 'is-open' : ''}" id="resource-focus-dropdown"><button type="button" class="haven-dropdown-trigger" id="resource-focus" aria-label="Show utilization" aria-haspopup="listbox" aria-expanded="${focusMenuOpen}" aria-controls="resource-focus-menu"><span class="haven-opt-icon is-${activeKind}">${icon(glyphOf(activeKind))}</span><span class="haven-dropdown-value">${esc(activeLabel)}</span><span class="haven-dropdown-caret" aria-hidden="true">${icon('chevronDown')}</span></button><div class="haven-dropdown-menu" id="resource-focus-menu" role="listbox" aria-label="Utilization scope"><button type="button" class="haven-dropdown-option ${!selected ? 'is-selected' : ''}" role="option" aria-selected="${!selected}" data-focus-option="all"><span class="haven-opt-icon is-all">${icon('grid')}</span><span class="haven-opt-label">Computer &amp; all projects</span><span class="haven-opt-end">${!selected ? `<span class="haven-opt-check" aria-hidden="true">${icon('check')}</span>` : ''}</span></button>${all.length ? `<div class="haven-dropdown-sep" role="presentation"><span>Projects</span></div><div class="haven-dropdown-list">${projectItems}</div>` : ''}</div></div></div>`;
  }
  function setFocusMenu(open) {
    focusMenuOpen = !!open;
    const wrap = $('#resource-focus-dropdown'), trigger = $('#resource-focus');
    if (wrap) wrap.classList.toggle('is-open', focusMenuOpen);
    if (trigger) trigger.setAttribute('aria-expanded', String(focusMenuOpen));
  }
  function resourcePanel(toolbarHead = '<h2>Recent activity</h2>') {
    const all = projects(), selected = all.find(s => s.id === focus), sys = state.system, work = workload();
    const panels = ['cpu','memory'].map(metric => {
      const label = metric === 'cpu' ? 'CPU' : 'Memory';
      const samples = selected ? (state.workloadSamples || []).map(s => ({ at:s.at, ...s.projects?.[selected.id] })) : (state.samples || []).map(s => ({ ...s, hosted:state.workloadSamples?.find(w => w.at === s.at)?.[metric] }));
      const current = selected ? selected.state === 'stopped' ? 0 : selected[metric] : sys[metric === 'cpu' ? 'cpu' : 'memoryUsed'];
      const format = metric === 'cpu' ? v => `${Math.round(v)}%` : v => bytes(v,0);
      return `<section class="panel activity-panel hero-history" aria-label="${label} history" data-resource="${metric}"><div class="panel-heading"><h2>${icon(metric)}${label}</h2><span class="history-caption">Recent usage</span></div><div class="activity-body"><div class="activity-top"><div class="chart-number">${metric === 'cpu' ? percent(current) : bytes(current)}<span>${selected ? esc(selected.name) : 'Whole computer'}</span></div></div>${chart(samples,selected ? [{tone:'lavender',value:s => s[metric]}] : [{tone:'lavender',value:s => s[metric]},{tone:'lime',value:s => s.hosted}],metric === 'cpu' ? 100 : sys.memoryTotal,'Recent ' + metric + ' utilization. Missing samples are gaps.',format)}<div class="chart-legend"><span class="legend-lavender">${selected ? 'Project' : 'Whole computer'}</span>${selected ? '' : `<span class="legend-lime">All projects · ${metric === 'cpu' ? percent(work.cpu) : bytes(work.memory)}</span>`}<small>Last ${samples.length} samples · resets with Haven</small></div></div></section>`;
    }).join('');
    return `<div class="overview-history-toolbar">${toolbarHead}${focusDropdown(all, selected)}</div>${panels}`;
  }
  function overview() {
    const all = projects();
    if (!all.some(s => s.id === focus)) focus = 'all';
    if (page !== 'overview') focusMenuOpen = false;
    if (page === 'overview') return window.HavenOverviewUI.render(all,resourcePanel);
    const services = all.filter(s => page === 'games' ? isGame(s) : page === 'bots' ? s.type === 'bot' : !isGame(s) && s.type !== 'bot');
    if (page === 'websites' && state.haven) services.unshift(state.haven);
    const running = services.filter(s => ['running','unverified'].includes(s.state)).length, attention = services.filter(s => ['error','unhealthy','partial','retrying','unverified'].includes(s.state) || window.HavenOperationsUI.hasUpdateError(s)).length;
    const headAction = page === 'games'
      ? `<div class="inline"><button class="button" data-action="import-game">${icon('folder')}Import folder</button><button class="button primary" data-action="new-game">${icon('plus')}Create game server</button></div>`
      : `<button class="button primary" data-action="${page === 'bots' ? 'add-bot' : 'import'}">${icon('plus')}${page === 'bots' ? 'Add bot' : 'Add website'}</button>`;
    patchHTML($('#main'), heading('MANAGE',page === 'bots' ? 'Bots' : page === 'websites' ? 'Websites' : 'Game servers',page === 'bots' ? 'Host Discord, Telegram and other bots. Monitor resources, follow logs and install GitHub updates.' : page === 'websites' ? 'Start and stop sites, open their logs, and connect a public address.' : 'Start and stop servers, view logs, and schedule world backups.', headAction) +
      (state.telemetryError ? `<div class="notice warning">${esc(state.telemetryError)}</div>` : '') +
      `<div class="fleet-summary"><div><span class="live-dot"></span><strong>${running}</strong> running <span class="muted">of ${services.length} connected</span></div><div>${icon('cpu')}<strong>${percent(sum(services,'cpu'))}</strong> CPU</div><div>${icon('memory')}<strong>${bytes(sum(services,'memory'))}</strong> RAM</div><div class="${attention ? 'warning-text' : 'muted'}">${attention ? attention + ' need attention' : 'No active alerts'}</div></div>` +
      `<section class="panel services-panel"><div class="panel-heading"><div class="section-title"><h2>${page === 'bots' ? 'Your bots' : page === 'games' ? 'Your game servers' : 'Your websites'}</h2><span class="count-pill">${services.length}</span></div><label class="search-field">${icon('search')}<input id="search" placeholder="Search projects" aria-label="Search servers" value="${esc(query)}"></label></div><div id="services-body"></div></section><p class="fine-print">Open a project to see its live metrics, console, addresses, automatic behavior and settings.</p>` +
      (page === 'bots' ? window.HavenBotUI.panel() : '') +
      (page === 'games' && state.jobs?.length ? `<section class="panel domain-panel"><div class="panel-heading"><h2>Installations</h2></div>${state.jobs.map(j => `<div class="operation-entry"><div><strong>${esc(j.name)} &middot; ${esc(j.state)}</strong><p>${esc(j.message)}</p>${j.output ? `<details><summary>Installation log</summary><pre>${esc(j.output)}</pre></details>` : ''}</div>${j.state === 'running' ? `<button class="button small danger" data-action="cancel-game-job" data-id="${esc(j.id)}">Cancel</button>` : ''}</div>`).join('')}</section>` : ''));
    renderServices();
  }
  const provider = (key, label, desc, glyph, action) => `<section class="panel provider-card"><span class="provider-logo ${key === 'cloudflare' ? 'cf' : 'spaceship'}">${icon(glyph)}</span><div><h2>${label}</h2><p>${desc}</p></div><span class="status ${providerErrors[key] ? 'error' : state.integrations[key] ? 'running' : 'stopped'}"><span></span>${providerErrors[key] ? 'Fetch failed' : state.integrations[key] ? domainBusy ? 'Syncing…' : 'Credentials saved' : 'Not connected'}</span><button class="button small" data-action="${action}">${state.integrations[key] ? 'Manage' : 'Connect'}</button></section>`;
  async function loadRecords(zone) {
    selectedZone = zone; recordsZone = ''; recordsError = ''; dnsRecords = []; dnsBusy = !!zone; const sequence = ++dnsSequence;
    if (page === 'domains') domainsView(false);
    if (!zone) return;
    try { const records = await api(`/cloudflare/zones/${zone}/records`); if (sequence === dnsSequence) { dnsRecords = records; recordsZone = zone; } }
    catch (error) { if (sequence === dnsSequence) recordsError = error.message; }
    finally { if (sequence === dnsSequence) { dnsBusy = false; if (page === 'domains') domainsView(false); } }
  }
  async function loadDomains(force = false) {
    if (domainBusy || !force && domainAt && Date.now() - domainAt < 60000) return;
    domainBusy = true; providerErrors = {}; if (page === 'domains') domainsView(false);
    const results = await Promise.allSettled([state.integrations.cloudflare ? api('/cloudflare/zones') : [], state.integrations.spaceship ? api('/spaceship/domains') : []]);
    results.forEach((result, index) => { if (result.status === 'fulfilled') { if (index === 0) zones = result.value; else domains = result.value; } else providerErrors[index === 0 ? 'cloudflare' : 'spaceship'] = result.reason.message; });
    domainAt = Date.now(); domainBusy = false;
    if (!zones.some(z => z.id === selectedZone)) selectedZone = zones[0]?.id || '';
    if (page === 'domains') { domainsView(false); if (!providerErrors.cloudflare) await loadRecords(selectedZone); }
    if (page === 'traffic') { trafficView(false); loadTraffic(); }
  }
  function domainsView(auto = true) {
    $('#main').innerHTML = heading('PUBLIC ADDRESSES', 'Domains & DNS', 'Your domains, DNS records, and tunnels. Connected in one clear view.', `<div class="inline"><button class="button" data-action="load-domains" ${domainBusy ? 'disabled' : ''}>${icon('restart')}${domainBusy ? 'Syncing…' : 'Refresh'}</button><button class="button primary" data-new-tunnel>${icon('plus')}Add tunnel</button></div>`) +
      `<div class="provider-grid">${provider('cloudflare', 'Cloudflare', 'DNS, tunnels & traffic', 'cloud', 'connect-cf')}${provider('spaceship', 'Spaceship', 'Registration & renewal', 'arrow', 'connect-spaceship')}</div>` +
      Object.entries(providerErrors).map(([key, value]) => `<div class="notice warning" role="alert">${key === 'cloudflare' ? 'Cloudflare' : 'Spaceship'}: ${esc(value)}. Previously loaded data may be out of date. Use Refresh to retry.</div>`).join('') +
      `<section class="panel domain-inventory"><div class="panel-heading"><div><div class="eyebrow">DOMAIN INVENTORY</div><h2>Your addresses</h2></div><span class="subtle-pill">${domainBusy ? 'Loading both providers…' : domainAt ? `Synced ${clock(domainAt)}` : 'Loads automatically'}</span></div><div class="domain-card-grid">${inventoryCards()}</div></section>` +
      `<section class="panel domain-panel"><div class="panel-heading"><div><h2>DNS records</h2><p class="tunnel-caption">Choose a domain to see where its names point</p></div><div class="inline"><select id="zone-select" aria-label="Cloudflare zone"><option value="">Choose a domain</option>${zones.map(z => `<option value="${z.id}" ${selectedZone === z.id ? 'selected' : ''}>${esc(z.name)}</option>`).join('')}</select><button class="button small" data-action="add-record" ${selectedZone && !dnsBusy ? '' : 'disabled'}>${icon('plus')}Record</button></div></div>${recordsError ? `<div class="notice warning" role="alert">${esc(recordsError)} <button class="text-button" data-retry-dns>Retry DNS</button></div>` : dnsBusy ? '<div class="empty-state small" role="status">Loading DNS records…</div>' : recordsZone === selectedZone && selectedZone ? `<div class="table-scroll"><table aria-label="DNS records"><thead><tr><th>TYPE</th><th>HOSTNAME</th><th>POINTS TO</th><th>TRAFFIC ROUTE</th><th></th></tr></thead><tbody>${dnsRecords.map(r => `<tr><td><code>${esc(r.type)}</code></td><td><strong>${esc(r.name)}</strong></td><td class="record-content"><code>${esc(r.content)}</code></td><td><span class="subtle-pill">${r.proxied ? 'Through Cloudflare' : 'DNS only'}</span></td><td><div class="inline"><button class="text-button" data-action="edit-record" data-id="${r.id}">Edit</button><button class="text-button danger" data-action="delete-record" data-id="${r.id}">Remove</button></div></td></tr>`).join('') || '<tr><td colspan="5">No DNS records for this domain.</td></tr>'}</tbody></table></div>` : '<div class="empty-state small">Connect Cloudflare to browse DNS records.</div>'}</section>`;
    window.HavenTunnelUI?.mount();
    if (auto) { loadDomains(); if (domainAt && selectedZone && recordsZone !== selectedZone && !dnsBusy && !recordsError) loadRecords(selectedZone); }
  }
  function inventoryCards() {
    const names = [...new Set([...zones.map(z => z.name), ...domains.map(d => d.name)])].sort();
    return names.map(name => {
      const zone = zones.find(z => z.name === name), index = domains.findIndex(d => d.name === name), domain = domains[index], linked = projects().filter(s => s.domain === name || s.domain?.endsWith(`.${name}`));
      return `<article class="domain-card"><div class="domain-card-title"><span class="project-icon">${icon('globe')}</span><div><h3>${esc(name)}</h3><span class="fine-print">${zone ? 'Cloudflare DNS' : 'DNS not in connected Cloudflare account'}${domain ? ' · Spaceship registrar' : ''}</span></div></div><div class="domain-facts"><div><span>DNS status</span><strong>${zone ? esc(zone.status) : 'Not available'}</strong></div><div><span>Renewal date</span><strong>${domain?.expirationDate ? new Date(domain.expirationDate).toLocaleDateString('en-GB') : 'Not available'}</strong></div><div><span>Renewal</span><strong>${domain ? domain.autoRenew ? 'Automatic' : 'Manual' : 'Not available'}</strong></div><div><span>Linked projects</span><strong>${linked.length}</strong></div></div><p class="domain-nameservers"><span>Nameservers</span>${esc(domain?.nameservers?.hosts?.join(' · ') || zone?.nameservers?.join(' · ') || 'Not reported')}</p><div class="inline">${zone ? `<button class="button small" data-select-zone="${zone.id}">View DNS ${icon('chevron')}</button>` : ''}${domain ? `<button class="text-button" data-action="nameservers" data-index="${index}">Nameservers</button>` : ''}</div></article>`;
    }).join('') || `<div class="empty-state small"><h3>${domainBusy ? 'Finding your domains…' : 'No domains loaded'}</h3><p>${state.integrations.cloudflare || state.integrations.spaceship ? 'Your connected providers are checked automatically. Any access errors appear above.' : 'Connect Cloudflare or Spaceship to see your domains here.'}</p></div>`;
  }
  function trafficChoices() {
    const result = [{ value: 'all', label: 'All connected domains', input: {} }];
    for (const z of zones) {
      result.push({ value: z.id, label: `${z.name} · all hostnames`, input: { zone: z.id } });
      const hosts = [...new Set(projects().map(s => s.domain).filter(d => d && d !== z.name && d.endsWith(`.${z.name}`)))];
      for (const host of hosts) result.push({ value: `${z.id}:${host}`, label: host, input: { zone: z.id, hostname: host } });
    }
    return result;
  }
  async function loadTraffic() {
    if (!state.integrations.cloudflare) return;
    const choice = trafficChoices().find(c => c.value === trafficSelection) || trafficChoices()[0];
    trafficSelection = choice.value; const sequence = ++trafficSequence; trafficBusy = true; trafficError = ''; traffic = null;
    if (page === 'traffic') trafficView(false);
    try { const result = await api('/cloudflare/analytics', 'POST', choice.input); if (sequence === trafficSequence) { traffic = result; trafficAt = Date.now(); } }
    catch (error) { if (sequence === trafficSequence) { trafficError = error.message; trafficAt = Date.now(); } }
    finally { if (sequence === trafficSequence) { trafficBusy = false; if (page === 'traffic') trafficView(false); } }
  }
  function trafficView(auto = true) {
    const choices = trafficChoices();
    $('#main').innerHTML = heading('PUBLIC ACCESS', 'Website traffic', 'Requests, visits, and bandwidth reported by Cloudflare over the last 24 hours.', `<button class="button" data-refresh-traffic ${trafficBusy || domainBusy ? 'disabled' : ''}>${icon('restart')}Refresh</button>`) +
      (!state.integrations.cloudflare ? `<section class="panel"><div class="empty-state"><div class="empty-icon">${icon('activity')}</div><h3>Connect your traffic source</h3><p>Connect Cloudflare to see requests, visits, and bandwidth across your domains.</p><button class="button primary" data-action="connect-cf">Connect Cloudflare</button></div></section>` :
      `<div class="analytics-toolbar"><label for="traffic-selection">Show traffic for</label><select id="traffic-selection">${choices.map(c => `<option value="${esc(c.value)}" ${c.value === trafficSelection ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select><span class="subtle-pill">Last 24 hours</span><span class="fine-print">${trafficBusy || domainBusy ? 'Loading analytics…' : traffic?.fetchedAt ? `Fetched ${clock(traffic.fetchedAt)}` : ''}</span></div>` +
      (trafficError ? `<div class="notice warning" role="alert">${esc(trafficError)} <button class="text-button" data-refresh-traffic>Try again</button></div>` : '') +
      (providerErrors.cloudflare ? `<div class="notice warning">Cloudflare: ${esc(providerErrors.cloudflare)}</div>` : '') +
      (traffic?.errors || []).map(e => `<div class="notice warning" role="alert">${esc(e.name)}: ${esc(e.error)}</div>`).join('') +
      (trafficBusy || domainBusy ? '<section class="panel"><div class="empty-state" role="status">Loading your domains and their latest activity…</div></section>' : traffic ? `<div class="stats-grid traffic-stats">${statCard('HTTP requests', traffic.items.length ? traffic.requests.toLocaleString('en-GB') : '—', traffic.errors.length ? `Partial data · ${traffic.items.length}/${traffic.total} domains` : 'Across the selected domains', 'activity')}${statCard('Visits', traffic.items.length ? traffic.visits.toLocaleString('en-GB') : '—', 'Cloudflare visits, not unique visitors', 'globe')}${statCard('Bandwidth', traffic.items.length ? bytes(traffic.bytes) : '—', 'Data served from the Cloudflare edge', 'network')}</div><section class="panel"><div class="panel-heading"><div><div class="eyebrow">TRAFFIC OVER TIME</div><h2>Hourly requests</h2></div><span class="subtle-pill">${traffic.items.length} domain${traffic.items.length === 1 ? '' : 's'} reporting</span></div><div class="activity-body">${trafficChart(traffic.rows)}</div></section><section class="panel domain-panel"><div class="panel-heading"><h2>Domain breakdown</h2></div><div class="table-scroll"><table aria-label="Traffic by domain"><thead><tr><th>DOMAIN</th><th>REQUESTS</th><th>VISITS</th><th>BANDWIDTH</th><th>SHARE OF REQUESTS</th></tr></thead><tbody>${traffic.items.map(i => `<tr><td><strong>${esc(i.name)}</strong></td><td>${i.requests.toLocaleString('en-GB')}</td><td>${i.visits.toLocaleString('en-GB')}</td><td>${bytes(i.bytes)}</td><td><meter aria-label="Request share for ${esc(i.name)}" min="0" max="${traffic.requests || 1}" value="${i.requests}"></meter></td></tr>`).join('') || '<tr><td colspan="5">No analytics available. Check provider access above.</td></tr>'}</tbody></table></div></section>` : '<section class="panel"><div class="empty-state small">No analytics loaded yet. Use Refresh to retry.</div></section>')) +
      `<p class="fine-print">Cloudflare HTTP Analytics may use sampling. Domain totals include all their hostnames; selecting a linked website narrows the view. Local and native game traffic are excluded. Data is cached for up to one minute.</p>`;
    if (auto && state.integrations.cloudflare) { if (!domainAt || Date.now() - domainAt > 60000) loadDomains(); else if (!trafficBusy && (!trafficAt || Date.now() - trafficAt > 60000)) loadTraffic(); }
  }
  function trafficChart(rows) {
    if (!rows.length) return '<div class="chart-wait">No HTTP traffic reported in the last 24 hours.</div>';
    const max = Math.max(1, ...rows.map(r => r.count)), hour = 3600000;
    const start = Math.floor(new Date(traffic?.items[0]?.start || Date.now() - 24 * hour).getTime() / hour) * hour;
    const end = Math.floor(new Date(traffic?.items[0]?.end || Date.now()).getTime() / hour) * hour + hour;
    const slots = Math.max(1, (end - start) / hour);
    return `<svg class="traffic-chart" viewBox="0 0 720 200" role="img" aria-label="Hourly HTTP requests over the last 24 hours"><title>Requests per hour. Cloudflare may sample results.</title>${[0, .5, 1].map(t => `<line x1="55" x2="710" y1="${165 - t * 145}" y2="${165 - t * 145}" class="chart-grid"/><text x="46" y="${169 - t * 145}" text-anchor="end">${Math.round(t * max).toLocaleString('en-GB')}</text>`).join('')}${rows.filter(r => new Date(r.dimensions.datetimeHour).getTime() >= start && new Date(r.dimensions.datetimeHour).getTime() < end).map(r => `<rect class="traffic-bar" x="${58 + (new Date(r.dimensions.datetimeHour).getTime() - start) / (end - start) * 650}" y="${165 - r.count / max * 145}" width="${Math.max(2, 650 / slots - 7)}" height="${r.count / max * 145}" rx="3"><title>${esc(new Date(r.dimensions.datetimeHour).toLocaleString('en-GB'))}: ${r.count.toLocaleString('en-GB')} requests</title></rect>`).join('')}<text x="58" y="192">${clock(start)}</text><text x="710" y="192" text-anchor="end">${clock(end - hour)}</text></svg>`;
  }
  function connectionRows() {
    const connections = [...(state.haven ? [state.haven] : []), ...projects().filter(s => !isGame(s) && !s.self && s.id !== 'haven')];
    return connections.map(s => `<div class="network-route" aria-label="${esc(s.name)} connection"><div><div class="network-project-name"><strong>${esc(s.name)}</strong>${s.self ? '<span class="subtle-pill">This manager</span>' : ''}</div><small>${s.domain ? esc(s.domain) : s.self ? 'Local access only · No public address linked' : 'No public address linked'}</small></div><span class="connection-arrow" aria-hidden="true">→</span><div><code>${s.self ? `Haven dashboard · TCP :${esc(s.port)}` : esc(portsText(s))}</code><small>${s.self ? s.access?.enabled ? 'Protected remote access enabled' : 'Protected remote access is off' : 'Saved local endpoint'} · ${esc(stateLabels[s.state] || s.state)}</small></div><button class="button small" data-project-domain-link="${s.id}" aria-label="${s.domain ? 'Manage address' : 'Connect website'} for ${esc(s.name)}">${s.domain ? 'Manage address' : 'Connect website'}</button></div>`).join('') || '<div class="empty-state small">Add a website, then choose Link domain to set up its public address.</div>';
  }
  function networkIntro() {
    return heading('PUBLIC ACCESS', 'Connections', 'See which public address connects to each website on this computer.', `<div class="inline"><button class="button" data-new-tunnel>${icon('plus')}Add tunnel</button><button class="button primary" data-page="websites">Connect a website ${icon('chevron')}</button></div>`) +
      `<section class="panel"><div class="panel-heading"><div><h2>Website connections</h2><p class="tunnel-caption">Saved public addresses and the local programs they connect to</p></div><button class="button small" data-page="domains">Domains & tunnels ${icon('chevron')}</button></div><div class="network-projects">${connectionRows()}</div></section>` +
      `<details class="panel network-map connection-help"><summary>How a website reaches the internet</summary><div class="connection-flow"><div class="connection-node">${icon('globe')}<strong>Public address</strong><span>Your domain name points visitors to Cloudflare.</span></div><span class="connection-arrow" aria-hidden="true">→</span><div class="connection-node">${icon('cloud')}<strong>Cloudflare Tunnel</strong><span>A connector links this computer to Cloudflare.</span></div><span class="connection-arrow" aria-hidden="true">→</span><div class="connection-node">${icon('terminal')}<strong>Your website</strong><span>The tunnel sends visitors to your website’s local port.</span></div></div><p>This explains the connection model. Check the published tunnel routes in Domains & DNS for the actual destination. Game connections use separate network settings.</p></details>`;
  }
  async function newTunnel() {
    if (!state.integrations.cloudflare) return connectDialog('cloudflare');
    showModal(modalHead('NEW CONNECTION', 'Add a tunnel') + '<div id="new-tunnel-body" role="status">Loading your Cloudflare accounts…</div>');
    try {
      const available = await api('/cloudflare/zones');
      const holder = $('#new-tunnel-body'); if (!holder) return;
      const accounts = [...new Map(available.filter(z => z.accountId).map(z => [z.accountId, z])).values()];
      holder.innerHTML = `<p>Create a Cloudflare Tunnel and start its connector on this server. You can connect websites to it afterward.</p><form id="new-tunnel-editor"><div class="modal-bento-section"><div class="plan-section-title"><h3>Tunnel identity</h3><span class="subtle-pill">Managed connector</span></div><div class="form-grid"><div><label for="new-tunnel-zone">Cloudflare account, identified by domain</label><select id="new-tunnel-zone" required>${accounts.map(z => `<option value="${z.id}">${esc(z.name)}</option>`).join('')}</select></div><div><label for="new-tunnel-name">Tunnel name</label><input id="new-tunnel-name" value="haven-server" required maxlength="80" pattern="[a-zA-Z0-9][a-zA-Z0-9 _.-]{0,79}" autocomplete="off"></div></div><label class="setup-check"><input type="checkbox" id="new-tunnel-download" checked><span>Download the official cloudflared connector if it is missing</span></label><p class="fine-print">Runs in the background and starts with Haven. Credentials are encrypted locally. No domain routes or DNS records are added until you connect a website.</p></div><div class="modal-actions"><button type="button" class="button" data-action="close">Cancel</button><button type="submit" class="button primary" ${accounts.length ? '' : 'disabled'}>Review tunnel</button></div></form><div id="new-tunnel-review" aria-live="polite"></div>${accounts.length ? '' : '<p class="notice warning">No Cloudflare account found. Check Zone Read and Account Cloudflare Tunnel Edit permissions.</p>'}`;
      const form = $('#new-tunnel-editor');
      form.onsubmit = event => {
        event.preventDefault();
        const input = { zone: $('#new-tunnel-zone').value, name: $('#new-tunnel-name').value.trim(), allowDownload: $('#new-tunnel-download').checked };
        form.hidden = true;
        $('#new-tunnel-review').innerHTML = `<div class="modal-bento-section"><div class="plan-section-title"><h3>Review your new connection</h3><span class="subtle-pill">Ready to create</span></div><p><strong>${esc(input.name)}</strong> in the account containing ${esc(available.find(z => z.id === input.zone)?.name)}.</p><p class="fine-print">This creates a tunnel in Cloudflare, ${input.allowDownload ? 'downloads cloudflared if needed, ' : ''}and starts a connector through Haven on this computer.</p></div><div class="modal-actions"><button type="button" class="button" id="new-tunnel-back">Back</button><button type="button" class="button primary" id="new-tunnel-create">Create tunnel</button></div>`;
        $('#new-tunnel-back').onclick = () => { form.hidden = false; $('#new-tunnel-review').innerHTML = ''; };
        $('#new-tunnel-create').onclick = async () => {
          const button = $('#new-tunnel-create'); button.disabled = true;
          try {
            let job = await api('/cloudflare/tunnels', 'POST', input);
            const review = $('#new-tunnel-review');
            while (job.state === 'running' && review.isConnected && $('#modal').open) {
              review.innerHTML = `<div class="notice" role="status">${esc(job.phase)}… You can close this window while Haven finishes.</div>`;
              await new Promise(resolve => setTimeout(resolve, 1500));
              job = await api(`/cloudflare/tunnel-jobs/${job.id}`);
            }
            if (!review.isConnected || !$('#modal').open) return;
            if (job.state === 'error') throw new Error(job.error);
            review.innerHTML = `<div class="notice"><strong>${esc(job.name)} is ready</strong><p>The connector is running. Use a website’s Link domain action to publish it through this tunnel.</p></div><div class="modal-actions"><button class="button primary" data-action="close">Done</button></div>`;
            await refresh(); window.HavenTunnelUI?.reload();
          } catch (error) {
            const review = $('#new-tunnel-review');
            if (review) { review.innerHTML = `<div class="notice warning">${esc(error.message)} Retry with the same name to resume a partially created tunnel.</div>`; form.hidden = false; }
          }
        };
      };
    } catch (error) { if ($('#new-tunnel-body')) $('#new-tunnel-body').innerHTML = `<div class="notice warning">${esc(error.message)}</div>`; }
  }
  document.addEventListener('pointerdown', event => {
    if (focusMenuOpen && !event.target.closest('#resource-focus-dropdown')) setFocusMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (focusMenuOpen && event.key === 'Escape') {
      event.preventDefault();
      setFocusMenu(false);
      $('#resource-focus')?.focus({ preventScroll: true });
      return;
    }
    const wrap = event.target.closest?.('#resource-focus-dropdown');
    if (!wrap || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    if (!focusMenuOpen) setFocusMenu(true);
    const opts = [...wrap.querySelectorAll('[data-focus-option]')];
    if (!opts.length) return;
    const cur = opts.indexOf(document.activeElement);
    const activeIdx = opts.findIndex(o => o.dataset.focusOption === focus);
    const next = event.key === 'Home' ? 0
      : event.key === 'End' ? opts.length - 1
      : event.key === 'ArrowDown' ? (cur < 0 ? Math.max(0, activeIdx) : (cur + 1) % opts.length)
      : (cur < 0 ? Math.max(0, activeIdx) : (cur - 1 + opts.length) % opts.length);
    opts[next]?.focus({ preventScroll: true });
  });
  document.addEventListener('click', event => {
    const button = event.target.closest('button'); if (!button || button.disabled) return;
    if (button.id === 'resource-focus') { setFocusMenu(!focusMenuOpen); return; }
    if (button.hasAttribute('data-focus-option')) {
      const next = button.dataset.focusOption;
      focusMenuOpen = false;
      if (focus !== next) { focus = next; overview(); } else setFocusMenu(false);
      $('#resource-focus')?.focus({ preventScroll: true });
      return;
    }
    if (button.hasAttribute('data-select-zone')) { loadRecords(button.dataset.selectZone); }
    if (button.hasAttribute('data-retry-dns')) loadRecords(selectedZone);
    if (button.hasAttribute('data-refresh-traffic')) { trafficAt = 0; if (!zones.length || providerErrors.cloudflare) loadDomains(true); else loadTraffic(); }
    if (button.hasAttribute('data-new-tunnel')) newTunnel();
  });
  document.addEventListener('change', async event => {
    const target = event.target;
    if (target.id === 'traffic-selection') { trafficSelection = target.value; loadTraffic(); }
    if (!target.dataset.projectPreference) return;
    const id = target.dataset.id, key = target.dataset.projectPreference, value = target.checked;
    if (pendingPreferences.has(id)) return;
    pendingPreferences.add(id); document.querySelectorAll(`[data-project-preference][data-id="${id}"]`).forEach(input => input.disabled = true);
    try { const updated = await api(`/services/${id}/preferences`, 'PATCH', { [key]: value }); state.services = state.services.map(s => s.id === id ? updated : s); toast(updated.pendingUpdateSettings ? 'Settings saved. They will apply automatically after the current project operation finishes.' : 'Project preference saved.'); }
    catch (error) { await new Promise(resolve => setTimeout(resolve, 30)); target.checked = !value; if (error.code === 'UPDATE_SETUP_REQUIRED') { state.services = state.services.map(s => s.id === id ? {...s,updateSetupIssues:error.issues} : s); await window.HavenOperationsUI.configure(id); } toast(error.message, true); }
    finally { pendingPreferences.delete(id); if (projectPages.includes(page)) renderServices(); }
  });
  function refreshProviders() {
    if (document.hidden || !state) return;
    const connections = page === 'network' && $('.network-projects');
    if (connections && !$('#modal').open) {
      const rows = connectionRows();
      if (connections.innerHTML !== rows) { const restoreFocus = preserveMainFocus(); connections.innerHTML = rows; restoreFocus(); }
    }
    if (page === 'domains' && Date.now() - domainAt >= 60000) loadDomains();
    if (page === 'traffic' && !trafficBusy && !domainBusy && Date.now() - Math.max(trafficAt, domainAt) >= 60000) loadTraffic();
  }
  return { overview, table, chart, controls, domains: domainsView, traffic: trafficView, loadDomains: () => loadDomains(true), loadRecords, refreshProviders, networkIntro, networkHistory };
})();

