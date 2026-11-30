/* Compact dashboard cards and the dedicated bento-style project page. All values come from real collector samples. */
window.HavenProjectUI = (() => {
  const known = Number.isFinite;
  const share = (value,total) => known(value) && total > 0 ? Math.min(100,Math.max(0,value / total * 100)) : null;
  const rate = value => known(value) ? `${bytes(value)}/s` : '—';
  const logs = new Map();
  let currentId = '', origin = 'overview', chartMetric = 'cpu';
  try { currentId = sessionStorage.getItem('haven-restart-project') || ''; sessionStorage.removeItem('haven-restart-project'); } catch {}
  const find = id => id && (state.haven?.id === id ? state.haven : state.services.find(s => s.id === id));
  const running = s => !['stopped','error'].includes(s.state);
  const networkRate = network => network?.available && known(network.received) && known(network.sent) ? network.received + network.sent : null;
  function samples(id) {
    return (state.workloadSamples || []).map(sample => ({ at:sample.at, ...(sample.projects?.[id] || {}) }));
  }
  function series(id, key) {
    return samples(id).map(s => key === 'network' ? networkRate(s.network) : s[key]);
  }
  function resampleSpark(values, target = 26) {
    const raw = values.length <= target ? [...values] : Array.from({length:target}, (_, idx) => {
      if (idx === target - 1) return values.at(-1);
      const step = (values.length - 1) / (target - 1);
      const start = Math.floor(idx * step), end = Math.max(start + 1, Math.floor((idx + 1) * step));
      const slice = values.slice(start, end).filter(known);
      if (!slice.length) return null;
      const avg = slice.reduce((a, b) => a + b, 0) / slice.length;
      return avg * .65 + Math.max(...slice) * .35;
    });
    return raw.map((v, i) => {
      if (!i || i === raw.length - 1 || !known(v) || v === 0) return v;
      const prev = raw[i - 1], next = raw[i + 1];
      return known(prev) && known(next) ? prev * .18 + v * .64 + next * .18 : v;
    });
  }
  function sparkCurves(segments) {
    const pt = p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    return segments.map(points => {
      if (points.length === 1) return `M${pt(points[0])}h.01`;
      const slopes = points.slice(1).map((p, i) => (p.y - points[i].y) / (p.x - points[i].x || 1));
      const tangents = points.map((_, i) => {
        if (!i) return slopes[0] || 0;
        if (i === points.length - 1) return slopes[i - 1] || 0;
        const a = slopes[i - 1], b = slopes[i];
        return a * b > 0 ? 2 * a * b / (a + b) : 0;
      });
      return `M${pt(points[0])}` + points.slice(1).map((p, i) => {
        const prev = points[i], dx = (p.x - prev.x) * .34;
        const clampY = v => Math.max(Math.min(prev.y, p.y), Math.min(Math.max(prev.y, p.y), v));
        return `C${pt({x:prev.x + dx, y:clampY(prev.y + tangents[i] * dx)})} ${pt({x:p.x - dx, y:clampY(p.y - tangents[i + 1] * dx)})} ${pt(p)}`;
      }).join('');
    });
  }
  function spark(values, tone, opts = {}) {
    const cfg = typeof opts === 'number' ? { max:opts } : opts;
    const measured = values.filter(known);
    if (measured.length < 2) return `<svg class="spark spark-${tone} spark-empty" viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden="true"><line class="spark-grid" x1="0" x2="120" y1="20" y2="20" vector-effect="non-scaling-stroke"/><line class="spark-base" x1="0" x2="120" y1="36.5" y2="36.5" vector-effect="non-scaling-stroke"/></svg>`;
    const seriesVals = resampleSpark(values), hi = Math.max(...measured), lo = Math.min(...measured);
    const topY = 5, botY = 36, spanY = botY - topY, width = 120;
    let yOf;
    if (hi <= 0) {
      yOf = () => botY;
    } else if (cfg.kind === 'memory') {
      const minSpan = Math.max(hi * .14, 24 * 1024 * 1024);
      const mid = (lo + hi) / 2, half = Math.max((hi - lo) / 2 * 1.45, minSpan / 2);
      const floor = Math.max(0, mid - half), ceil = Math.max(floor + 1, mid + half);
      yOf = v => v <= 0 ? botY : botY - Math.min(.94, Math.max(.16, (v - floor) / (ceil - floor))) * spanY;
    } else if (cfg.kind === 'network') {
      const pos = measured.filter(v => v > 0).sort((a, b) => a - b);
      const med = pos.length ? pos[Math.floor(pos.length / 2)] : 0;
      const ceil = (cfg.max || hi * 1.15) || 1, soft = med > 0 && hi / med > 3.5;
      yOf = v => {
        if (v <= 0) return botY;
        const r = Math.min(1, Math.max(0, v / ceil));
        return botY - (soft ? Math.max(.06, Math.pow(r, .62)) : r) * spanY;
      };
    } else {
      const ceil = (cfg.max || Math.min(100, Math.max(10, hi * 1.22))) || 1;
      yOf = v => v <= 0 ? botY : botY - Math.min(1, Math.max(0, v / ceil)) * spanY;
    }
    const lastIdx = Math.max(1, seriesVals.length - 1), xOf = i => i / lastIdx * width;
    const segments = [];
    let cur = [];
    seriesVals.forEach((v, i) => {
      if (!known(v)) { if (cur.length) segments.push(cur); cur = []; return; }
      cur.push({ x:xOf(i), y:yOf(v) });
    });
    if (cur.length) segments.push(cur);
    const curves = sparkCurves(segments), line = curves.join(' ');
    const area = hi > 0 ? segments.map((seg, i) => seg.length > 1 ? `${curves[i]}L${seg.at(-1).x.toFixed(1)},40L${seg[0].x.toFixed(1)},40Z` : '').filter(Boolean).join(' ') : '';
    return `<svg class="spark spark-${tone}" viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden="true"><line class="spark-grid" x1="0" x2="120" y1="20" y2="20" vector-effect="non-scaling-stroke"/><line class="spark-base" x1="0" x2="120" y1="36.5" y2="36.5" vector-effect="non-scaling-stroke"/>${area ? `<path class="spark-area" d="${area}"/>` : ''}<path class="spark-line" d="${line}" vector-effect="non-scaling-stroke"/></svg>`;
  }
  const clamp = value => known(value) ? Math.min(100,Math.max(0,value)) : 0;
  function meter(value, tone) {
    const width = known(value) && value > 0 ? Math.max(2,clamp(value)) : 0;
    return `<svg class="mini-meter meter-${tone}" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true"><rect class="meter-track" width="100" height="6" rx="3"/><rect class="meter-value" width="${width.toFixed(1)}" height="6" rx="3"/></svg>`;
  }
  function driveBar(driveUsed, project) {
    return `<svg class="bento-bar" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><rect class="bar-track" width="100" height="10" rx="5"/><rect class="bar-drive" width="${clamp(driveUsed).toFixed(1)}" height="10" rx="5"/><rect class="bar-project" width="${(known(project) && project > 0 ? Math.max(1.5,clamp(project)) : 0).toFixed(1)}" height="10" rx="5"/></svg>`;
  }
  const presetLabels = { paper:'PaperMC', purpur:'Purpur', fabric:'Fabric', velocity:'Velocity Proxy' };
  function playerBadge(s) {
    if (!isGame(s) || s.state !== 'running' || !known(s.players?.online)) return '';
    const max = known(s.players.max) && s.players.max > 0 ? `/${s.players.max}` : '';
    const names = Array.isArray(s.players.sample) && s.players.sample.length ? `Online: ${s.players.sample.join(', ')}` : 'Live player count';
    return `<span class="meta-item player-chip" title="${esc(names)}">${icon('users')}${s.players.online}${max} online</span>`;
  }
  function metaStrip(s) {
    const typeLabel = s.self ? `This manager · v${s.version}` : presetLabels[s.gamePreset] || typeLabels[s.type] || s.type;
    const typeParts = [typeLabel];
    if (s.group) typeParts.push(s.group);
    if (!s.self && !isGame(s)) {
      const count = s.components?.length || 1;
      typeParts.push(sharedServer(s) ? 'Shared server' : `${count} service${count === 1 ? '' : 's'}`);
    }
    if (isGame(s) && s.components) typeParts.push(`${s.readyCount}/${s.components.length} ready`);
    const items = [`<span class="meta-item meta-type">${esc(typeParts.join(' · '))}</span>`];
    if (s.startedAt && running(s)) items.push(`<span class="meta-item meta-uptime">${icon('clock')}${duration((Date.now() - s.startedAt) / 1000)}</span>`);
    const players = playerBadge(s);
    if (players) items.push(players);
    return `<div class="dash-card-meta"><div class="dash-card-meta-list">${items.join('')}</div></div>`;
  }
  function sharedServer(s) {
    return (s.components?.length || s.processes?.length || 1) === 1 && (
      /frontend\s*\+\s*backend/i.test(s.components?.[0]?.label || s.processes?.[0]?.name || '') ||
      s.notes?.includes('The backend also serves the production frontend.') ||
      s.notes?.includes('The production Python app serves its frontend and backend together.'));
  }
  function serviceSummary(s) {
    const parts = [...(s.components?.length ? s.components : [s])];
    const frontend = part => /^frontend(?:-dev)?$/i.test(part.componentId || part.id || '');
    parts.sort((a,b) => Number(frontend(b)) - Number(frontend(a)));
    const labels = {running:'Running',stopped:'Stopped',starting:'Starting',stopping:'Stopping',preparing:'Preparing',retrying:'Retrying',external:'Unmanaged',unverified:'Unverified',unhealthy:'Unhealthy',error:'Error',partial:'Partial'};
    return `<div class="card-services" role="group" aria-label="${esc(s.name)} services">${parts.map(part => {
      const key = part.componentId || part.id;
      const name = part.label || (s.self ? 'Dashboard' : isGame(s) ? 'Game server' : parts.length === 1 ? s.type === 'bot' ? 'Bot' : 'Web server' : part.name || 'Service');
      const label = sharedServer(s) ? 'Frontend + backend' : name === 'Frontend (Vite)' ? 'Frontend' : name;
      const endpoints = (s.endpoints || []).filter(endpoint => endpoint.key === key);
      const ports = endpoints.length ? endpoints : part.port ? [{port:part.port,protocol:part.protocol || 'tcp',configured:true}] : [];
      const status = labels[part.state] || 'Unknown';
      return `<div class="card-service" data-component="${esc(key)}"><div class="card-service-heading" title="${esc(label)} · ${status}"><span class="health-dot state-${esc(part.state || 'unknown')}" aria-hidden="true"></span><strong>${esc(label)}</strong><small>${status}</small></div><div class="card-service-ports">${ports.length ? ports.map(port => `<span class="card-port ${port.configured || port.required ? '' : 'observed-port'}" title="${port.configured || port.required ? 'Configured' : 'Additional observed'} port${port.status ? ` · ${esc(port.status === 'owned' ? 'Listening' : port.status === 'idle' ? 'Not listening' : port.status)}` : ''}">${esc(String(port.protocol || 'tcp').toUpperCase())} <b>:${esc(port.port)}</b></span>`).join('') : s.type === 'bot' ? '<span class="card-service-no-port">No listening port required</span>' : '<span class="card-service-no-port">No port configured</span>'}</div></div>`;
    }).join('')}</div>`;
  }
  function connectionBlock(s) {
    const self = !!s.self, game = isGame(s), bot = s.type === 'bot';
    if (bot) return `<div class="card-connection is-bot" data-project-address="${esc(s.id)}">${serviceSummary(s)}</div>`;
    const publicAddr = game ? window.HavenGameDomains.address(s) : (s.domain || '');
    const link = self
      ? (s.domain ? `<a class="card-address-link" href="https://${esc(s.domain)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${esc(s.domain)}">${icon('arrow')}</a>` : `<button type="button" class="text-button card-link-domain" data-project-domain-link="haven" aria-label="Link domain for Haven">Link domain</button>`)
      : !game && s.domain
        ? `<a class="card-address-link" href="https://${esc(s.domain)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${esc(s.domain)}">${icon('arrow')}</a>`
        : game && publicAddr
          ? `<button type="button" class="card-address-link" data-game-copy="${esc(s.id)}" aria-label="Copy join address for ${esc(s.name)}" title="Copy join address">${icon('copy')}</button>`
          : `<button type="button" class="text-button card-link-domain" data-project-domain-link="${esc(s.id)}" aria-label="Link domain for ${esc(s.name)}">Link domain</button>`;
    return `<div class="card-connection ${publicAddr ? 'has-domain' : 'no-domain'}" data-project-address="${esc(s.id)}"><div class="dash-card-address ${publicAddr ? '' : 'is-unlinked'}"><span class="card-address-icon" aria-hidden="true">${icon('globe')}</span>${publicAddr ? `<span class="card-address-host">${esc(publicAddr)}</span>` : `<span class="card-address-placeholder">${self ? 'Local access only' : 'No domain linked'}</span>`}${link}</div>${serviceSummary(s)}</div>`;
  }
  function alerts(s) {
    const items = [];
    if (s.frontendSetupError) items.push(s.frontendSetupError);
    if (s.error) items.push(s.error);
    if (s.state === 'external') items.push(s.type === 'bot' ? 'An existing bot process is running outside Haven. Review ownership before starting.' : 'Port in use by a process Haven cannot verify. Open the project to take ownership.');
    if (!s.self && window.HavenOperationsUI.hasUpdateError(s)) items.push('The latest update needs attention.');
    if (!s.self && s.automation?.backup?.intervalHours > 0 && !(s.automation?.backup?.paths?.length)) items.push(`Scheduled backups (every ${s.automation.backup.intervalHours}h) are paused because no backup folder is configured. Open Backup settings to fix.`);
    return items;
  }
  /* ---------- compact card ---------- */
  function cardStat(label, glyph, value, detail, visual, title = '') {
    return `<div class="card-stat" data-stat="${esc(glyph)}" ${title ? `title="${esc(title)}"` : ''}><span class="card-stat-label">${icon(glyph)}${label}</span><strong>${value}</strong><small>${detail}</small>${visual}</div>`;
  }
  function card(s) {
    const self = !!s.self, game = isGame(s), stopped = s.state === 'stopped', sys = state.system;
    const cpu = stopped ? 0 : s.cpu, memory = stopped ? 0 : s.memory, net = networkRate(s.network);
    const cpuSeries = series(s.id,'cpu'), memSeries = series(s.id,'memory'), netSeries = series(s.id,'network');
    const stats = [
      cardStat('CPU','cpu',percent(cpu),'of host CPU',cpuSeries.filter(known).length >= 2 ? spark(cpuSeries,'lavender',{kind:'cpu',stopped}) : meter(cpu,'lavender')),
      cardStat('Memory','memory',bytes(memory),known(share(memory,sys.memoryTotal)) ? `${percent(share(memory,sys.memoryTotal))} of RAM` : 'Not measured',memSeries.filter(known).length >= 2 ? spark(memSeries,'cyan',{kind:'memory',stopped}) : meter(share(memory,sys.memoryTotal),'cyan')),
      s.network?.available
        ? cardStat('Network','network',rate(net),`<span class="card-network-rate is-rx">↓ ${rate(s.network.received)}</span><span class="card-network-separator" aria-hidden="true"> · </span><span class="card-network-rate is-tx">↑ ${rate(s.network.sent)}</span>`,netSeries.filter(known).length >= 2 ? spark(netSeries,'lime',{kind:'network',stopped}) : meter(net > 0 ? 15 : 0,'lime'),'Live receiving + sending rate')
        : cardStat('Network','network','—',s.network?.reason ? 'Not available' : 'Not measured',spark([],'lime'),s.network?.reason || 'Live receiving + sending rate')
    ].join('');
    const problems = alerts(s);
    return `<article class="project-card dash-card ${s.type === 'bot' ? 'bot-tile' : game ? 'game-tile' : 'website-tile'} ${self ? 'haven-self-card' : ''} ${activityClass(s)} state-${esc(s.state)}" data-card-id="${esc(s.id)}" aria-label="${esc(s.name)}">
      <div class="dash-card-head"><span class="dash-card-icon ${s.type === 'bot' ? 'bot' : game ? 'game' : self ? 'self' : ''}">${icon(self ? 'shield' : s.type === 'bot' ? 'bot' : game ? 'game' : 'globe')}</span><div class="dash-card-title"><div class="dash-card-top"><button class="project-name" data-open-project="${esc(s.id)}" aria-label="View ${esc(s.name)}"><strong>${esc(s.name)}</strong></button>${badge(s)}</div>${metaStrip(s)}</div></div>
      ${connectionBlock(s)}
      ${activityPanel(s)}
      <div class="card-telemetry"><div class="card-resource-heading" title="${self ? 'Resources used by the running Haven manager process.' : 'Totals across all configured services and their process trees; shared processes are counted once.'}">${self ? 'Manager resources' : 'Total resources'}</div><div class="card-stats" role="group" aria-label="${esc(s.name)} resources">${stats}</div></div>
      ${problems.length ? `<p class="card-alert" role="status">${icon('activity')}<span>${esc(problems[0])}</span>${!projectActivity(s) ? window.HavenProjectPorts.conflictAction(s,s.error || '') : ''}</p>` : ''}
      ${self ? window.HavenSelfUI.updateStatus(true) : window.HavenOperationsUI.updateStatus(s,false,true)}
      <div class="dash-card-footer">${self ? `<button class="button small" data-haven-settings>${icon('settings')}Access settings</button><span class="card-quick"><button class="icon-button" data-haven-tunnel aria-label="Domain &amp; tunnel" title="Domain &amp; tunnel">${icon('cloud')}<span>Domain &amp; tunnel</span></button><button class="icon-button" data-haven-updates aria-label="Update settings" title="Update settings">${icon('download')}<span>Update settings</span></button></span>` : `${actions(s,'primary')}<span class="card-quick">${actions(s,'secondary-compact')}<button class="icon-button" data-action="ops-updates" data-id="${esc(s.id)}" aria-label="Updates for ${esc(s.name)}" title="Project updates">${icon('download')}<span>Updates</span></button></span>`}<button class="card-open" data-open-project="${esc(s.id)}" aria-label="Details for ${esc(s.name)}">Details ${icon('chevron')}</button></div>
    </article>`;
  }
  function grid(services) {
    if (page === 'overview' || !services.some(s => s.group)) return `<div class="dash-card-grid">${services.map(card).join('')}</div>`;
    const groups = new Map(), ungrouped = [];
    for (const s of services) {
      if (!s.group) { ungrouped.push(s); continue; }
      if (!groups.has(s.group)) groups.set(s.group, []);
      groups.get(s.group).push(s);
    }
    const sections = [...groups.entries()].map(([name, items]) => `<div class="stack-group-section" role="group" aria-label="Stack ${esc(name)}"><div class="stack-group-bar"><strong>${icon('folder')}${esc(name)} <span class="count-pill">${items.length}</span></strong><div class="stack-group-actions"><button type="button" class="button small" data-group-action="start" data-group="${esc(name)}">${icon('play')}Start stack</button><button type="button" class="button small" data-group-action="restart" data-group="${esc(name)}">${icon('restart')}Restart stack</button><button type="button" class="button small danger" data-group-action="stop" data-group="${esc(name)}">${icon('stop')}Stop stack</button></div></div><div class="dash-card-grid">${items.map(card).join('')}</div></div>`);
    if (ungrouped.length) sections.push(`<div class="stack-group-section"><div class="dash-card-grid">${ungrouped.map(card).join('')}</div></div>`);
    return sections.join('');
  }
  /* ---------- project page ---------- */
  function tile(cls, title, body, extra = '', glyph = '') {
    return `<section class="bento-tile ${cls}" aria-label="${esc(title)}"><header class="bento-tile-head"><h2>${glyph ? icon(glyph) : ''}${title}</h2>${extra}</header>${body}</section>`;
  }
  function metricTile(label, glyph, tone, value, detail, visual, hostNote = '') {
    return `<section class="bento-tile bento-metric metric-tone-${tone}" aria-label="${label}"><header class="bento-tile-head"><h2>${icon(glyph)}${label}</h2>${hostNote ? `<span class="bento-chip">${hostNote}</span>` : ''}</header><strong class="bento-metric-value">${value}</strong><small class="bento-metric-detail">${detail}</small><div class="bento-metric-visual">${visual}</div></section>`;
  }
  function metrics(s) {
    const sys = state.system, stopped = s.state === 'stopped', storage = s.storage;
    const cpu = stopped ? 0 : s.cpu, memory = stopped ? 0 : s.memory, memShare = share(memory,sys.memoryTotal), diskShare = share(storage?.bytes,storage?.volume?.total);
    const driveUsed = known(storage?.volume?.free) ? share(storage.volume.total - storage.volume.free,storage.volume.total) : null;
    const cpuSeries = series(s.id,'cpu'), memSeries = series(s.id,'memory'), netSeries = series(s.id,'network');
    const backupBytes = s.backupSummary?.totalBytes || 0;
    const backupCount = s.backupSummary?.count || 0;
    const storageDetail = known(diskShare)
      ? `${percent(diskShare)} of drive · ${bytes(storage.volume.free)} free${backupBytes > 0 ? ` · +${bytes(backupBytes)} backups` : ''}`
      : storage?.skipped ? 'Some folders could not be scanned' : backupBytes > 0 ? `Project folder · +${bytes(backupBytes)} in ${backupCount} backup${backupCount === 1 ? '' : 's'}` : 'Project folder size';
    const list = [
      metricTile('CPU','cpu','lavender',percent(cpu),'Share of total host CPU',cpuSeries.filter(known).length >= 2 ? spark(cpuSeries,'lavender',{kind:'cpu',stopped}) : meter(cpu,'lavender'),`PC ${percent(sys.cpu)}`),
      metricTile('Memory','memory','cyan',bytes(memory),known(memShare) ? `${percent(memShare)} of ${bytes(sys.memoryTotal)} RAM` : 'Not measured',memSeries.filter(known).length >= 2 ? spark(memSeries,'cyan',{kind:'memory',stopped}) : meter(memShare,'cyan'),`PC ${percent(share(sys.memoryUsed,sys.memoryTotal))}`),
      metricTile('Storage','disk','lime',bytes(storage?.bytes),storageDetail,`${driveBar(driveUsed,diskShare)}<div class="bento-bar-legend"><span>This project</span><span>Drive used ${known(driveUsed) ? percent(driveUsed) : '—'}</span></div>`),
      s.network?.available
        ? metricTile('Network','network','lime',rate(networkRate(s.network)),`↓ ${rate(s.network.received)} · ↑ ${rate(s.network.sent)}`,netSeries.filter(known).length >= 2 ? spark(netSeries,'lime',{kind:'network',stopped}) : meter(networkRate(s.network) > 0 ? 15 : 0,'lime'),'Live')
        : metricTile('Network','network','lime','—','Not available',`<p class="bento-muted">${esc(s.network?.reason || 'Waiting for network measurements.')}</p>`)
    ];
    return list.join('');
  }
  function historyTile(s) {
    const data = samples(s.id), sys = state.system, chart = window.HavenDashboardUI.chart;
    const options = { cpu:['CPU', [{tone:'lavender',value:p => p.cpu}], 100, v => `${Math.round(v)}%`], memory:['Memory', [{tone:'cyan',value:p => p.memory}], sys.memoryTotal, v => bytes(v,0)], network:['Network', [{tone:'cyan',value:p => p.network?.available ? p.network.received : null},{tone:'lavender',value:p => p.network?.available ? p.network.sent : null}], null, v => `${bytes(v,0)}/s`] };
    if (!options[chartMetric]) chartMetric = 'cpu';
    const [label, lines, max, format] = options[chartMetric];
    const legend = chartMetric === 'network' ? '<div class="chart-legend"><span class="legend-cyan">Receiving</span><span class="legend-lavender">Sending</span></div>' : '';
    const body = data.length ? chart(data,lines,max,`Recent ${label.toLowerCase()} for ${s.name}. Missing samples are gaps.`,format,760) + legend + `<p class="bento-muted">Last ${data.length} samples · resets when Haven restarts</p>` : '<div class="chart-wait">History is not recorded for this project.</div>';
    return tile('bento-history','Recent activity',body,`<div class="segmented" role="group" aria-label="Chart metric">${Object.entries(options).map(([key,[name]]) => `<button data-project-chart="${key}" aria-pressed="${chartMetric === key}">${name}</button>`).join('')}</div>`,'activity');
  }
  function healthTile(s) {
    const parts = s.components?.length ? s.components : [s];
    const rows = parts.map(c => `<li><span class="health-dot state-${esc(c.state)}"></span><div><strong>${esc(c.label || c.name)}</strong><small>${c.port ? `${String(c.protocol || 'tcp').toUpperCase()} :${c.port}` : s.type === 'bot' ? 'No listening port required' : 'No port'}${c.pid ? ` · PID ${c.pid}` : ''}</small></div><span class="health-state">${esc(stateLabels[c.state] || c.state)}</span></li>`).join('');
    const uptime = s.startedAt && running(s) ? duration((Date.now() - s.startedAt) / 1000) : '—';
    return tile('bento-health','Status',`<div class="bento-uptime"><span>Uptime</span><strong>${uptime}</strong><small>${s.startedAt && running(s) ? `Since ${new Date(s.startedAt).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})}` : 'Not running'}</small></div><ul class="health-list">${rows}</ul>`,'','shield');
  }
  function accessTile(s) {
    return tile('bento-health','Remote access',`<div class="bento-uptime"><span>Uptime</span><strong>${s.startedAt ? duration((Date.now() - s.startedAt) / 1000) : '—'}</strong><small>Version ${esc(s.version)}</small></div><ul class="health-list"><li><span class="health-dot state-${s.access?.enabled ? 'running' : 'stopped'}"></span><div><strong>${s.access?.enabled ? 'Protected remote access' : 'Local access only'}</strong><small>${s.access?.enabled ? 'Cloudflare Access with allowed emails' : 'Configure remote access to use Haven away from home'}</small></div></li>${s.tunnel ? `<li><span class="health-dot state-running"></span><div><strong>Saved tunnel</strong><small><code>${esc(s.tunnel)}</code></small></div></li>` : ''}</ul>`,`<button class="text-button" data-haven-settings>Configure ${icon('chevron')}</button>`,'shield');
  }
  function formatLines(raw) {
    return window.HavenServerTools?.formatConsoleHtml ? window.HavenServerTools.formatConsoleHtml(raw) : esc(raw);
  }
  function consoleTile(s) {
    const entry = logs.get(s.id), lines = entry?.text ? entry.text.replace(/\s+$/,'').split(/\r?\n/).slice(-14).join('\n') : '';
    const rendered = lines ? formatLines(lines) : esc(entry?.error ? entry.error : entry ? 'No output yet.' : 'Loading console…');
    return tile('bento-console','Console',`<pre class="bento-console-output" id="project-console" tabindex="0" aria-label="Latest console output">${rendered}</pre>`,`<button class="button small" data-action="logs" data-id="${s.id}">${icon('terminal')}Open console</button>`,'terminal');
  }
  function backupStorageChart(items = [], name = '') {
    if (!items.length) {
      return '<div class="backup-chart-empty">No saved backups yet. Configure a backup folder and run a backup to track snapshot storage here.</div>';
    }
    const ordered = items.slice(0, 12).reverse();
    const maxBytes = Math.max(1, ...ordered.map(b => b.bytes || 0));
    const width = 460, height = 148, left = 56, right = 12, top = 14, bottom = 118;
    const plotW = width - left - right, plotH = bottom - top;
    const slotW = plotW / ordered.length;
    const barW = Math.min(34, Math.max(10, slotW * 0.62));
    const shortDate = at => new Date(at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    const fullDate = at => new Date(at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
    const grid = [0, 0.5, 1].map(t => {
      const y = bottom - t * plotH;
      return `<line x1="${left}" x2="${width - right}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" class="chart-grid"/><text x="${left - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end">${esc(bytes(t * maxBytes, 0))}</text>`;
    }).join('');
    const bars = ordered.map((item, i) => {
      const ratioVal = Math.max(0.04, (item.bytes || 0) / maxBytes);
      const h = Math.max(3, ratioVal * plotH);
      const x = left + i * slotW + (slotW - barW) / 2;
      const y = bottom - h;
      const latest = i === ordered.length - 1;
      const showLabel = ordered.length <= 6 || i === 0 || i === ordered.length - 1 || i === Math.floor(ordered.length / 2);
      const tip = `${fullDate(item.at)} · ${bytes(item.bytes)}${item.online ? ' · Online hot snapshot' : ''}${item.pathCount ? ` · ${item.pathCount} path${item.pathCount === 1 ? '' : 's'}` : ''}`;
      return `<rect class="backup-chart-bar ${latest ? 'is-latest' : ''}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="4"><title>${esc(tip)}</title></rect>${showLabel ? `<text class="backup-chart-x" x="${(x + barW / 2).toFixed(1)}" y="${height - 8}" text-anchor="middle">${esc(shortDate(item.at))}</text>` : ''}`;
    }).join('');
    return `<svg class="backup-storage-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Backup storage size history for ${esc(name)}"><title>Saved backup snapshot sizes (oldest to newest)</title>${grid}${bars}</svg>`;
  }
  function backupsTile(s) {
    const id = esc(s.id);
    const b = s.automation?.backup || {};
    const paths = b.paths || [];
    const intervalHours = b.intervalHours || 0;
    const keep = b.keep || 7;
    const missingPaths = intervalHours > 0 && !paths.length;
    const summary = s.backupSummary || { count: 0, totalBytes: 0, latestAt: null, items: [] };
    const items = summary.items || [];
    const latest = items[0] || null;
    const ops = state.operations || {};
    const busy = s.busy || ops.jobs?.some(j => j.serviceId === s.id && ['queued', 'running'].includes(j.state));
    const recovery = ops.deployments?.[s.id]?.switching || ops.blocked?.includes(s.id) || ops.restoreRecovery?.includes(s.id);
    const tasks = (ops.jobs || []).filter(j => j.serviceId === s.id && ['backup', 'restore', 'recoverRestore'].includes(j.kind)).sort((a, b2) => b2.at - a.at);
    const task = tasks.find(j => ['queued', 'running'].includes(j.state)) || tasks[0];
    const taskFailed = ['error', 'interrupted'].includes(task?.state);
    const taskBanner = task && task.state !== 'done'
      ? `<div class="maintenance-backup-status ${taskFailed ? 'has-error' : ''}" role="${taskFailed ? 'alert' : 'status'}"><strong>${task.kind === 'backup' ? 'Data backup' : 'Data restore'} ${task.state === 'error' ? 'failed' : task.state === 'interrupted' ? 'interrupted' : task.state === 'queued' ? 'queued' : 'in progress'}</strong><p>${esc(task.message)}</p></div>`
      : '';
    const scheduleLabel = missingPaths
      ? `Every ${intervalHours}h · Keep ${keep} · Folder missing!`
      : intervalHours > 0
        ? `Every ${intervalHours}h · Keep ${keep}${b.online ? ' · Hot' : ''}`
        : paths.length
          ? `Manual only · Keep ${keep}`
          : 'Not set up';
    const projectBytes = known(s.storage?.bytes) ? s.storage.bytes : 0;
    const totalBackupBytes = summary.totalBytes || 0;
    const combinedBytes = projectBytes + totalBackupBytes;
    const projectPct = combinedBytes > 0 ? (projectBytes / combinedBytes) * 100 : 0;
    const backupPct = combinedBytes > 0 ? (totalBackupBytes / combinedBytes) * 100 : 0;
    const driveTotal = s.storage?.volume?.total;
    const backupDriveShare = known(driveTotal) && driveTotal > 0 ? share(totalBackupBytes, driveTotal) : null;
    const compareLabel = projectBytes > 0 && totalBackupBytes > 0
      ? `${Math.round((totalBackupBytes / projectBytes) * 100)}% of server size`
      : known(backupDriveShare)
        ? `${percent(backupDriveShare)} of drive`
        : 'Waiting for backups';
    const missingBanner = missingPaths
      ? `<div class="backup-missing-alert" role="alert"><div><strong>Backup folder missing</strong><p>Scheduled backups are ON (every ${intervalHours}h, keeping ${keep} backup${keep === 1 ? '' : 's'}), but no folder is configured. Backups are paused until you add a folder or turn off the schedule.</p></div><div class="inline"><button type="button" class="button small primary" data-action="ops-backup-config" data-id="${id}" data-autodetect="1">Auto-detect &amp; set folder</button><button type="button" class="button small" data-action="ops-disable-backup-schedule" data-id="${id}">Turn off schedule</button></div></div>`
      : '';
    const pathChips = paths.length
      ? `<div class="backup-paths-list">${paths.map(p => `<code title="${esc(p)}">${esc(p.split(/[\\/]/).filter(Boolean).pop() || p)}</code>`).join('')}</div>`
      : '<p class="bento-muted">No backup folders selected yet. Open Backup settings to auto-detect your world or app data folders.</p>';
    const recentRows = items.slice(0, 4).map(item => `
      <div class="bento-backup-row">
        <div class="bento-backup-row-meta">
          <strong>${esc(new Date(item.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }))}</strong>
          <small>${bytes(item.bytes)}${item.pathCount ? ` · ${item.pathCount} path${item.pathCount === 1 ? '' : 's'}` : ''}${item.online ? ' · Hot snapshot' : ''}</small>
        </div>
        <div class="inline">
          <button type="button" class="button small" data-action="ops-backup-download" data-id="${id}" data-backup="${esc(item.id)}" title="Download .zip archive">${icon('download')}.zip</button>
          <button type="button" class="button small" data-action="ops-restore" data-id="${id}" data-backup="${esc(item.id)}" ${busy || recovery ? 'disabled' : ''}>Restore</button>
          <button type="button" class="button small danger" data-action="ops-backup-delete" data-id="${id}" data-backup="${esc(item.id)}" ${busy ? 'disabled' : ''}>Delete</button>
        </div>
      </div>`).join('');
    const headerExtra = `<div class="bento-backup-head-actions">
      <span class="backup-schedule-pill ${missingPaths ? 'is-error' : intervalHours > 0 ? 'is-active' : ''}">${esc(scheduleLabel)}</span>
      <button type="button" class="button small primary" data-action="ops-backup" data-id="${id}" ${busy || recovery || !paths.length ? 'disabled' : ''} title="${!paths.length ? 'Configure backup folders first' : 'Create a verified backup snapshot now'}">Back up now</button>
      <button type="button" class="button small" data-action="ops-backup-config" data-id="${id}" ${busy ? 'disabled' : ''}>Backup settings</button>
      ${summary.count > 0 ? `<button type="button" class="button small" data-action="ops-backups" data-id="${id}">All backups (${summary.count})</button>` : ''}
    </div>`;
    const body = `${missingBanner}${taskBanner}<div class="bento-backups-grid">
      <div class="bento-backups-chart-col">
        <div class="backup-storage-kpis">
          <div><span>Backup storage</span><strong>${bytes(totalBackupBytes)}</strong><small>${summary.count} of ${keep} kept</small></div>
          <div><span>Latest backup</span><strong>${latest ? bytes(latest.bytes) : '—'}</strong><small>${latest ? esc(new Date(latest.at).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })) : 'No snapshots yet'}</small></div>
          <div><span>Relative footprint</span><strong>${esc(compareLabel)}</strong><small>${known(s.storage?.volume?.free) ? `${bytes(s.storage.volume.free)} free on drive` : 'Drive stats pending'}</small></div>
        </div>
        ${combinedBytes > 0 ? `<div class="backup-split-bar" aria-label="Server vs backup storage">
          <svg class="bento-bar" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
            <rect class="bar-track" width="100" height="10" rx="5"/>
            <rect class="bar-project" width="${clamp(projectPct).toFixed(1)}" height="10" rx="5"/>
            <rect class="bar-backups" x="${clamp(projectPct).toFixed(1)}" width="${(totalBackupBytes > 0 ? Math.max(2, clamp(backupPct)) : 0).toFixed(1)}" height="10" rx="5"/>
          </svg>
          <div class="bento-bar-legend backup-split-legend">
            <span><i class="swatch-project"></i>Server files · ${bytes(projectBytes)}</span>
            <span><i class="swatch-backups"></i>Backups · ${bytes(totalBackupBytes)}</span>
          </div>
        </div>` : ''}
        <div class="backup-chart-wrap">${backupStorageChart(items, s.name)}</div>
      </div>
      <div class="bento-backups-manage-col">
        <div class="bento-backups-subhead"><strong>Backed up folders</strong><span class="fine-print">${paths.length ? `${paths.length} configured` : 'None yet'}</span></div>
        ${pathChips}
        <div class="bento-backups-subhead"><strong>Recent snapshots</strong>${summary.count > 4 ? `<button type="button" class="text-button" data-action="ops-backups" data-id="${id}">View all ${summary.count}</button>` : `<span class="fine-print">${summary.count ? `${summary.count} saved` : 'None saved'}</span>`}</div>
        ${recentRows ? `<div class="bento-backup-list">${recentRows}</div>` : '<p class="bento-muted">Your latest backups will appear here with one-click .zip download, restore, and delete.</p>'}
      </div>
    </div>`;
    return tile('bento-backups', 'Backups & storage', body, headerExtra, 'shield');
  }
  function updatesTile(s) {
    if (s.self) return tile('bento-updates','Updates',`${window.HavenOperationsUI.commitInfo(s)}${window.HavenSelfUI.updateStatus()}`,'','restart');
    const status = window.HavenOperationsUI.updateStatus(s,true);
    return tile('bento-updates','Updates',`${window.HavenOperationsUI.commitInfo(s)}${status || `<p class="bento-muted">${isGame(s) ? 'Game updates and world backups run on the maintenance schedule.' : 'Connect a GitHub repository to install new commits automatically.'}</p>`}<div class="bento-actions">${window.HavenOperationsUI.updateNowButton(s)}<button class="button small" data-action="ops-updates" data-id="${esc(s.id)}" aria-label="Updates for ${esc(s.name)}">${icon('download')}Update settings</button></div>`,'','restart');
  }
  function behaviorTile(s) {
    return tile('bento-behavior','Automatic behavior',s.self ? window.HavenSelfUI.behavior(s) : window.HavenDashboardUI.controls(s),s.self ? `<button class="text-button" data-haven-updates>Update settings ${icon('chevron')}</button>` : '<span class="bento-chip">Saves instantly</span>','play');
  }
  function shortcut(attrs, glyph, title, text, danger = false) {
    return `<button class="bento-shortcut ${danger ? 'danger' : ''}" ${attrs}><span class="bento-shortcut-icon">${icon(glyph)}</span><span><strong>${title}</strong><small>${text}</small></span>${icon('chevron')}</button>`;
  }
  function settingsTile(s) {
    const id = esc(s.id), game = isGame(s);
    const items = s.self ? [
      shortcut('data-haven-settings','shield','Access settings','Remote access and allowed emails'),
      shortcut('data-haven-tunnel','cloud','Domain & tunnel','Publish Haven through Cloudflare'),
      shortcut('data-page="settings" data-settings-section="startup"','settings','Startup settings','Windows service and sign-in startup'),
      shortcut('data-haven-updates','restart','Manager updates','Branch, interval and update checks'),
    ] : [
      shortcut(`data-action="edit" data-id="${id}"`,'settings','Startup settings','Command, folder, port and environment'),
      shortcut(`data-action="ops-config" data-id="${id}"`,'shield','Updates & backups',game ? 'World backups and maintenance' : 'Repository, data and schedule'),
      shortcut(`data-action="config-files" data-id="${id}"`,'folder','Config files',game ? 'server.properties, YAML & TOML' : 'Environment & app config files'),
      ...(s.type === 'minecraft' ? [shortcut(`data-action="jvm-settings" data-id="${id}"`,'memory','JVM & Java','Heap RAM, Java version & Aikar flags')] : []),
      shortcut(`data-action="logs" data-id="${id}"`,'terminal','Console & logs',game ? 'Live output and server commands' : 'Live output and log download'),
      shortcut(`data-action="delete-service" data-id="${id}"`,'close','Remove from Haven','Files and world data stay on disk',true),
    ];
    return tile('bento-settings','Settings',`<div class="bento-shortcuts">${items.join('')}</div>`,'','settings');
  }
  function hero(s) {
    const self = !!s.self, game = isGame(s);
    const address = s.type === 'bot' ? '<span class="muted">Outbound connection; no public address required</span>' : game ? window.HavenGameDomains.connection(s) : s.domain ? `<a class="domain-link" href="https://${esc(s.domain)}" target="_blank" rel="noopener noreferrer">${esc(s.domain)} ${icon('arrow')}</a>` : `<span class="muted">${self ? 'No remote address connected' : 'No public address connected'}</span>`;
    const domainButton = s.type === 'bot' ? '' : `<button class="text-button" type="button" data-project-domain-link="${esc(s.id)}" aria-label="${s.domain ? 'Change' : 'Link'} domain for ${esc(s.name)}">${s.domain ? 'Change domain' : 'Link domain'}</button>`;
    return `<section class="bento-tile bento-hero ${s.type === 'bot' ? 'bot-tile' : game ? 'game-tile' : 'website-tile'} ${self ? 'haven-self-card' : ''}" aria-label="${esc(s.name)} overview">
      <div class="bento-hero-top"><span class="dash-card-icon large ${s.type === 'bot' ? 'bot' : game ? 'game' : self ? 'self' : ''}">${icon(self ? 'shield' : s.type === 'bot' ? 'bot' : game ? 'game' : 'globe')}</span><div class="bento-hero-title"><div class="eyebrow">${self ? 'BUILT-IN MANAGER' : s.type === 'bot' ? 'BOT' : game ? 'GAME SERVER' : 'WEBSITE'}</div><h1>${esc(s.name)}</h1>${metaStrip(s)}</div>${badge(s)}</div>
      <div class="project-address bento-address" data-project-address="${esc(s.id)}"><span class="field-caption">${self ? 'Manager address' : s.type === 'bot' ? 'Connection' : game ? 'Game connection' : 'Public website'}</span>${address}${domainButton}</div>
      <div class="bento-hero-actions project-actions">${self ? window.HavenSelfUI.actionButtons() : actions(s)}</div>
    </section>`;
  }
  function render() {
    const s = find(currentId);
    if (!s) { page = ['overview','websites','games','bots'].includes(origin) ? origin : 'overview'; return window.render(); }
    const restoreFocus = preserveMainFocus(), self = !!s.self, section = s.type === 'bot' ? 'bots' : isGame(s) ? 'games' : 'websites';
    $('#breadcrumb').textContent = s.name; document.title = `${s.name} · Haven`;
    document.querySelectorAll('.nav-item').forEach(el => { const active = el.dataset.page === section; el.classList.toggle('active',active); if (active) el.setAttribute('aria-current','page'); else el.removeAttribute('aria-current'); });
    const back = ['overview','websites','games','bots'].includes(origin) ? origin : section;
    const problems = alerts(s);
    patchHTML($('#main'), `<div class="project-page" data-project-page="${esc(s.id)}"><button class="back-link" data-page="${back}">${icon('chevron','flip')}Back to ${esc(titles[back])}</button>
      ${state.telemetryError ? `<div class="notice warning">${esc(state.telemetryError)}</div>` : ''}
      <article class="project-card project-detail ${activityClass(s)}" aria-label="${esc(s.name)}">
      ${activityPanel(s)}${problems.map(text => `<p class="notice warning">${esc(text)}</p>`).join('')}${s.state === 'external' ? `<p class="notice warning">${esc(unmanagedMessage(s))}</p>` : ''}
      <div class="bento ${self ? 'bento-self' : ''}">
        ${hero(s)}
        ${self ? accessTile(s) : healthTile(s)}
        ${metrics(s)}
        ${historyTile(s)}
        ${behaviorTile(s)}
        ${tile('bento-ports','Addresses & ports',window.HavenProjectPorts.card(s) + (s.type !== 'bot' && !isGame(s) && window.HavenPublishingUI?.status ? window.HavenPublishingUI.status(s) : ''),'','network')}
        ${self ? '' : consoleTile(s)}
        ${self ? '' : backupsTile(s)}
        ${updatesTile(s)}
        ${settingsTile(s)}
      </div></article></div>`);
    restoreFocus();
    if (!self) loadLogs(s.id);
  }
  async function loadLogs(id) {
    const entry = logs.get(id) || {};
    if (entry.busy || entry.at && Date.now() - entry.at < 2500) return;
    entry.busy = true; logs.set(id,entry);
    try {
      const result = await api(`/services/${id}/logs${entry.cursor ? `?cursor=${entry.cursor}` : ''}`);
      if (result.cursor) entry.cursor = result.cursor;
      if (!result.unchanged) entry.text = result.text || '';
      entry.error = '';
    } catch (error) { entry.error = error.message; }
    finally {
      entry.busy = false; entry.at = Date.now();
      const holder = $('#project-console');
      if (holder && page === 'project' && currentId === id) {
        const lines = entry.text ? entry.text.replace(/\s+$/,'').split(/\r?\n/).slice(-14).join('\n') : '';
        holder.innerHTML = lines ? formatLines(lines) : esc(entry.error || 'No output yet.');
        holder.scrollTop = holder.scrollHeight;
      }
    }
  }
  function open(id) {
    if (!find(id)) return;
    origin = ['overview','websites','games','bots'].includes(page) ? page : origin;
    currentId = id; page = 'project'; query = ''; chartMetric = 'cpu';
    window.render(); window.scrollTo(0,0);
    $('#main').focus({preventScroll:true});
  }
  document.addEventListener('click',event => {
    const opener = event.target.closest('[data-open-project]');
    if (opener) { event.preventDefault(); return open(opener.dataset.openProject); }
    const metric = event.target.closest('[data-project-chart]');
    if (metric && metric.dataset.projectChart !== chartMetric) { chartMetric = metric.dataset.projectChart; render(); }
    // Clicking empty card space opens the project; controls inside the card keep their own behavior.
    const shell = event.target.closest('.dash-card');
    if (shell && !event.target.closest('button,a,input,select,label,summary,details,code')) shell.querySelector('[data-open-project]')?.click();
  });
  return { card, grid, render, open, current:() => currentId };
})();

