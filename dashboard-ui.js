/* Shared dashboard views. All charts use real collector or provider samples. */
// One block around the three parts of this file (pages, quick access, keyboard layer), so they share these helpers without adding globals.
{
const finite = n => Number.isFinite(n);
const share = (value, total) => finite(value) && total > 0 ? Math.min(100, Math.max(0, value / total * 100)) : null;
// Meters turn amber from 75% and red from 90%, so a number only needs reading when it is coloured.
const level = pct => !finite(pct) ? '' : pct >= 90 ? ' is-crit' : pct >= 75 ? ' is-high' : '';
const clock = at => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const mac = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '');
const typing = el => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
// Project state as the action buttons read it: running (so Restart, not Start), busy (so disabled), and the reason it needs attention.
const owned = s => s.managed || ['running','starting','retrying'].includes(s.state);
const isBusy = s => s.busy || s.state === 'stopping' || s.state === 'external';
const reason = s => s.error || (window.HavenOperationsUI?.hasUpdateError(s) ? 'Update failed' : stateLabels[s.state] || s.state);
// Floating menus and cards keep clear of a sidebar that runs down the left side; otherwise 8px from the window edge.
const sidebarEdge = () => { const side = document.querySelector('.sidebar')?.getBoundingClientRect(); return side && side.width && side.width < innerWidth / 2 && side.height > innerHeight / 2 ? side.right + 8 : 8; };

window.HavenDashboardUI = (() => {
  let focus = 'all', focusMenuOpen = false, onlyAttention = false, listPage = '', domainBusy = false, domainAt = 0, dnsBusy = false, dnsSequence = 0;
  let providerErrors = {}, recordsError = '', recordsZone = '', trafficBusy = false, trafficSelection = 'all', trafficError = '', trafficAt = 0, trafficSequence = 0;
  let syncedAt = 0, chartObserver = null, chartWidthNow = 0, pendingFocus = '';
  // The project filter survives a switch between the project tabs (app.js clears `query` on every page change).
  let keepQuery = null;
  const tabNames = { websites:'Websites', games:'Game servers', bots:'Bots' };
  const matches = s => `${s.name} ${s.domain || ''} ${s.type}`.toLowerCase().includes(query.toLowerCase());
  // Provider and API errors can carry exception or endpoint text; show the server's own sentence only when it reads like one.
  const rawError = m => !m || /TypeError|ReferenceError|SyntaxError|Cannot read|undefined|is not a function|Unexpected token|Failed to (execute|fetch)|NetworkError|https?:\/\/|\/client\/v4|\/api\/|^(GET|POST|PUT|PATCH|DELETE) \//i.test(m);
  const friendly = (error, fallback = 'Something went wrong.') => { const m = String(error?.message ?? error ?? '').trim(); return rawError(m) ? fallback : /[.!?]$/.test(m) ? m : m + '.'; };
  // Public access pages rebuild #main with innerHTML; put focus back on the same control afterwards. A control that is
  // disabled while loading (Refresh) keeps its claim until a later render enables it again.
  const focusKey = el => el.id ? `#${CSS.escape(el.id)}` : (attrs => attrs.length ? el.tagName.toLowerCase() + attrs.map(a => `[${a.name}="${CSS.escape(a.value)}"]`).join('') : '')([...el.attributes].filter(a => a.name.startsWith('data-')));
  function keepFocus(draw) {
    const active = document.activeElement, main = $('#main'), inside = active && active !== main && main?.contains(active);
    const key = inside ? focusKey(active) : (!active || active === document.body) && pendingFocus.startsWith(page + ' ') ? pendingFocus.slice(page.length + 1) : '';
    draw();
    const target = key && $('#main')?.querySelector(key);
    if (target && !target.disabled) { target.focus({ preventScroll: true }); pendingFocus = ''; } else pendingFocus = key ? `${page} ${key}` : '';
  }
  const pendingPreferences = new Set();
  const projects = () => state.services.filter(s => !s.cloudflareTunnel);
  const sum = (items, key) => {
    const workloads = items.filter(s => !s.self);
    return workloads.some(s => s.state !== 'stopped' && !finite(s[key])) ? null : workloads.reduce((n, s) => n + (s[key] || 0), 0);
  };
  // Chart viewBox follows the card it sits in, so labels keep one size on every screen.
  const chartWidth = full => innerWidth > 1150 ? 360 : innerWidth > 760 ? (full ? 760 : 360) : innerWidth > 600 ? 620 : 360;
  const historyGrow = () => innerWidth > 1150 ? 93 : 0;
  function chart(samples, series, max, label, format, width = 360, grow = 0) {
    const times = samples.map(s => s.at).filter(finite), first = Math.min(...times), last = Math.max(...times);
    if (samples.length < 2 || last <= first || !series.some(line => samples.filter(s => finite(line.value(s))).length >= 2)) return `<div class="chart-wait">Collecting samples. The chart appears after the next measurement.</div>`;
    const height = 180 + grow, top = 15, bottom = 150 + grow;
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
    return `<svg class="resource-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}"><title>${esc(label)}</title>${[0, .25, .5, .75, 1].map(t => `<line x1="58" x2="${width - 12}" y1="${y(t * limit)}" y2="${y(t * limit)}" class="chart-grid"/><text x="48" y="${y(t * limit) + 4}" text-anchor="end">${esc(format(t * limit))}</text>`).join('')}${paths}<text x="58" y="${height - 4}">${clock(first)}</text><text x="${width - 12}" y="${height - 4}" text-anchor="end">${clock(last)}</text></svg>`;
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
    return chart(samples,[{tone:'cyan',value:s => value(s,'received')},{tone:'lavender',value:s => value(s,'sent')}],null,`Recent ${computer ? 'computer' : 'project'} network traffic. Missing samples are gaps.`,v => `${bytes(v,0)}/s`,chartWidth(true)) + `<div class="chart-legend network-chart-legend"><span class="legend-cyan">Receiving</span><span class="legend-lavender">Sending</span><small>Last ${samples.length} samples · ${computer ? 'Network adapters' : 'Project processes'}</small></div>`;
  }
  function controls(s) {
    const autoUpdate = isGame(s) ? !!s.automation?.maintenance?.updateHours : s.pendingUpdateSettings?.input?.enabled ?? !!s.automation?.deploy?.enabled;
    return `<div class="project-switches">${[['autoStart', 'Start with Stuurhut', 'When Stuurhut starts', s.autoStart], ['autoRestart', 'Restart after a crash', 'If it stops unexpectedly', s.autoRestart], ['autoUpdate', 'Automatic updates', s.type === 'minecraft' ? 'Minecraft upgrades are manual' : isGame(s) ? 'Scheduled game updates' : s.automation?.deploy?.repository ? `${s.demoRepository ? 'Demo branch' : 'From'} ${s.automation.deploy.branch || 'main'}${s.demoRepository ? ' (simulated)' : ' on GitHub'}` : 'Set up in Updates & backups', autoUpdate]].map(([key, label, help, on]) => `<label><input type="checkbox" role="switch" data-project-preference="${key}" data-id="${esc(s.id)}" aria-label="${label} for ${esc(s.name)}" aria-describedby="preference-${esc(s.id)}-${key}" ${on ? 'checked' : ''} ${pendingPreferences.has(s.id) || s.busy || projectActivity(s)?.active || key === 'autoUpdate' && s.type === 'minecraft' ? 'disabled' : ''}><span>${label}<small id="preference-${esc(s.id)}-${key}">${esc(help)}</small></span></label>`).join('')}</div>`;
  }
  function table(services) {
    // Stuurhut itself goes last in the DOM as well as on screen, so reading and tab order follow what you see.
    services = [...services.filter(s => !s.self), ...services.filter(s => s.self)];
    const filtered = window.HavenProjectUI.arrange((onlyAttention ? services.filter(needsAttention) : services).filter(matches));
    if (!services.length && page === 'bots') return `<div class="empty-state is-bots"><h3>No bots yet</h3><p>Discord bots and other background programs run here. They connect out, so they need no public address.</p><div class="empty-actions"><button class="button primary" data-action="add-bot">${icon('plus')}Add bot</button><button class="button" data-action="discover-bots">${icon('search')}Find existing bots</button></div></div>`;
    if (!services.length) return `<div class="empty-state"><h3>${page === 'games' ? 'No game servers yet' : page === 'websites' ? 'No websites yet' : 'No projects yet'}</h3><p>${page === 'games' ? 'Create a game server, then start it when installation finishes.' : 'Add a project folder to see its status and logs here.'}</p><button class="button primary" data-action="${page === 'games' ? 'new-game' : page === 'websites' ? 'import' : 'add'}">${icon('plus')}${page === 'games' ? 'Create game server' : page === 'websites' ? 'Add website' : 'Add project'}</button><details class="empty-options"><summary>Other ways to add a project</summary><button class="text-button" data-action="discover">Find projects in Documents</button></details></div>`;
    if (!filtered.length && query) {
      // Point at the other tabs that do have a match, and keep the filter when you go there.
      const elsewhere = Object.keys(tabNames).filter(k => k !== page && page !== 'overview').map(k => [k, projectsFor(k).filter(matches).length]).filter(([, n]) => n);
      const hints = elsewhere.map(([k, n]) => `<span class="empty-hint">${n} ${n === 1 ? 'match' : 'matches'} in ${tabNames[k]} <button type="button" class="text-button" data-page="${k}" data-keep-query>Show</button></span>`).join('');
      return `<div class="empty-state small is-search"><p>No ${page === 'overview' ? 'projects' : tabNames[page].toLowerCase()} match “${esc(query)}”${onlyAttention ? ' among those that need attention' : ''}.</p>${hints}<button type="button" class="button small" data-clear-search>${icon('close')}Clear search</button></div>`;
    }
    if (!filtered.length) return `<div class="empty-state small"><p>Nothing needs attention right now.</p></div>`;
    let html = window.HavenProjectUI.list(filtered);
    // A single-kind tab gets the same section heading as the groups on All (unless stacks already gave it headings).
    if (tabNames[page] && !html.includes('class="row-group"')) {
      const up = filtered.filter(s => ['running','unverified'].includes(s.state)).length, glyph = page === 'games' ? 'game' : page === 'bots' ? 'bot' : 'globe';
      const head = `<section class="row-group" aria-label="${tabNames[page]}"><header class="row-group-head"><h2>${icon(glyph)}${tabNames[page]}</h2><span class="row-group-sub${up === filtered.length ? ' is-all' : ''}" title="${up} of ${filtered.length} online"><i aria-hidden="true"></i>${up} of ${filtered.length} online</span></header>`;
      const at = html.indexOf('<div class="row-list');
      if (at >= 0) html = `${html.slice(0, at)}${head}${html.slice(at)}</section>`;
    }
    return `<div class="project-list" role="region" aria-label="Managed projects">${html}</div>`;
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
      return `<section class="panel activity-panel hero-history" aria-label="${label} history" data-resource="${metric}"><div class="panel-heading"><h2>${icon(metric)}${label}</h2><span class="history-caption">Recent usage</span></div><div class="activity-body"><div class="activity-top"><div class="chart-number">${metric === 'cpu' ? percent(current) : bytes(current)}<span>${selected ? esc(selected.name) : 'Whole computer'}</span></div></div>${chart(samples,selected ? [{tone:'lavender',value:s => s[metric]}] : [{tone:'lavender',value:s => s[metric]},{tone:'lime',value:s => s.hosted}],metric === 'cpu' ? 100 : sys.memoryTotal,'Recent ' + metric + ' utilization. Missing samples are gaps.',format,chartWidth(false),historyGrow())}<div class="chart-legend"><span class="legend-lavender">${selected ? 'Project' : 'Whole computer'}</span>${selected ? '' : `<span class="legend-lime">All projects · ${metric === 'cpu' ? percent(work.cpu) : bytes(work.memory)}</span>`}<small>Last ${samples.length} samples · resets with Stuurhut</small></div></div></section>`;
    }).join('');
    return `<div class="overview-history-toolbar">${toolbarHead}${focusDropdown(all, selected)}</div>${panels}`;
  }
  function statusBand(services) {
    const sys = state.system, total = services.length, work = workload();
    const running = services.filter(s => ['running','unverified'].includes(s.state)).length, stopped = services.filter(s => s.state === 'stopped').length;
    // The attention panel below names the problem projects, so the strip only repeats them while that filter is on;
    // its button then clears the filter. Without the filter the strip shows only the meters.
    const attention = onlyAttention ? services.filter(needsAttention).length : 0;
    const tone = attention ? 'is-warn' : total && running === total ? 'is-ok' : 'is-idle';
    const summary = attention
      ? `<button type="button" class="strip-state" data-attention-filter aria-pressed="true" title="Show all">${icon('activity')}<strong>${attention} ${attention === 1 ? 'needs' : 'need'} attention</strong>${icon('close','strip-clear')}</button>`
      : '';
    const count = (cls, n, label) => n ? `<span class="strip-count ${cls}" role="img" title="${n} ${label}" aria-label="${n} ${label}"><i></i>${n}</span>` : '';
    const counts = attention ? `<div class="strip-counts">${count('is-up',running,'running')}${count('is-off',stopped,'stopped')}</div>` : '';
    const meter = (label, glyph, value, sub, pct = null) => `<button type="button" class="strip-meter${level(pct)}" data-page="monitor" data-stat="${glyph}" title="${label} ${value} · ${sub}" aria-label="${label}: ${value}, ${sub}. Open monitoring">${icon(glyph)}<span class="strip-meter-label">${label}</span><strong>${value}</strong>${finite(pct) ? `<svg class="meter-bar" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="4" rx="2"/><rect class="meter-fill" width="${Math.max(2,Math.min(100,pct)).toFixed(1)}" height="4" rx="2"/></svg>` : ''}</button>`;
    const disk = sys.disk, net = sys.network, netKnown = net && net.available !== false && finite(net.received) && finite(net.sent);
    // Every projects tab shows the same computer-wide meters in the same place; per-project usage sits on the cards.
    const meters = [
      meter('CPU','cpu',percent(sys.cpu),`projects ${percent(work.cpu)}`,sys.cpu),
      meter('Memory','memory',bytes(sys.memoryUsed),`of ${bytes(sys.memoryTotal)}`,share(sys.memoryUsed,sys.memoryTotal)),
      disk?.total ? meter('Storage','disk',percent(share(disk.total - disk.free,disk.total)),`${bytes(disk.free)} free`,share(disk.total - disk.free,disk.total)) : '',
      meter('Network','network',netKnown ? `${bytes(net.received + net.sent)}/s` : '—',netKnown ? `↓ ${bytes(net.received)}/s · ↑ ${bytes(net.sent)}/s` : 'not measured'),
    ];
    return `<section class="status-strip ${tone}" aria-label="Status">${summary}${counts}<div class="strip-meters is-system">${meters.join('')}</div></section>`;
  }
  // Problems first, with the fix one click away: open, logs, restart/start.
  const attentionFolded = () => { try { return localStorage.getItem('haven.attentionFolded') === '1'; } catch { return false; } };
  function attentionPanel(services) {
    // The page filter narrows this block too, so a search never leaves unrelated problems above the results.
    const list = services.filter(needsAttention).filter(matches); if (!list.length || onlyAttention) return '';
    const items = list.map(s => {
      const id = esc(s.id), on = owned(s), busy = isBusy(s), why = reason(s), tone = s.state === 'error' ? 'tone-danger' : 'tone-warning';
      const fix = s.self ? '' : `<button class="button small primary" data-action="${on ? 'restart' : 'start'}" data-id="${id}" ${busy ? 'disabled' : ''} aria-label="${on ? 'Restart' : 'Start'} ${esc(s.name)}">${icon(on ? 'restart' : 'play')}${on ? 'Restart' : 'Start'}</button>`;
      return `<div class="attention-item ${tone}" data-card-id="attention-${id}"><i aria-hidden="true"></i><button type="button" class="attention-name" data-open-project="${id}"><span>${esc(s.name).replace(/([_.-])(?=\w)/g, '$1<wbr>')}</span></button><span class="attention-reason" title="${esc(why)}">${esc(why)}</span><div class="attention-actions"><button class="button small" data-action="logs" data-id="${id}" aria-label="Logs for ${esc(s.name)}">${icon('terminal')}Logs</button>${fix}</div></div>`;
    }).join('');
    // Folding the panel is remembered on this computer; folded it keeps one line with the count and the names.
    const folded = attentionFolded(), names = list.map(s => s.name).join(', ');
    const toggle = `<button type="button" class="icon-button attention-fold" data-attention-fold aria-expanded="${!folded}" aria-controls="attention-items" aria-label="${folded ? 'Show' : 'Hide'} the projects that need attention" title="${folded ? 'Show' : 'Hide'}">${icon('chevronDown')}</button>`;
    return `<section class="attention-panel${folded ? ' is-folded' : ''}" aria-label="Needs attention"><header class="attention-head"><h2>Needs attention</h2><span class="attention-count">${list.length}</span>${folded ? `<span class="attention-names" title="${esc(names)}">${esc(names)}</span>` : `<button type="button" class="text-button attention-filter" data-attention-filter aria-pressed="false">Show only these</button>`}${toggle}</header>${folded ? '' : `<div class="attention-items" id="attention-items">${items}</div>`}</section>`;
  }
  function overview() {
    const all = projects();
    if (!all.some(s => s.id === focus)) focus = 'all';
    if (page !== 'monitor') focusMenuOpen = false;
    if (page === 'monitor') return window.HavenMonitorUI.render(all,resourcePanel);
    if (keepQuery !== null) { if (!query) query = keepQuery; keepQuery = null; }
    if (listPage !== page) { listPage = page; onlyAttention = false; }
    const services = projectsFor(page);
    if (!services.some(needsAttention)) onlyAttention = false;
    const headAction = page === 'games'
      ? `<button class="icon-button" data-action="import-game" aria-label="Import folder" title="Import folder">${icon('folder')}</button><button class="button primary" data-action="new-game" aria-label="Create game server" title="Create game server">${icon('plus')}Add</button>`
      : `<button class="button primary" data-action="${page === 'bots' ? 'add-bot' : page === 'websites' ? 'import' : 'add'}" aria-label="${page === 'bots' ? 'Add bot' : page === 'websites' ? 'Add website' : 'Add project'}" title="${page === 'bots' ? 'Add bot' : page === 'websites' ? 'Add website' : 'Add project'}">${icon('plus')}Add</button>`;
    const tools = `<div class="heading-tools"><label class="search-field">${icon('search')}<input id="search" placeholder="Filter projects" aria-label="Filter projects (F)" aria-keyshortcuts="F" autocomplete="off" spellcheck="false" value="${esc(query)}"><span class="key-hint" aria-hidden="true"><kbd>F</kbd></span></label>${window.HavenProjectUI?.listTools?.() || ''}${window.HavenAdminTools?.selectButton?.() || ''}${headAction}</div>`;
    patchHTML($('#main'), heading('','Projects','',tools) +
      (state.telemetryError ? `<div class="notice warning">${esc(state.telemetryError)}</div>` : '') +
      (state.preview ? '<div class="preview-notice"><strong>Local preview</strong><span>Simulated data · sample GitHub URLs · updates do not change real websites</span></div>' : '') +
      statusBand(services) +
      attentionPanel(services) +
      '<div id="services-body" class="project-rows"></div>' +
      (page === 'games' && state.jobs?.length ? `<section class="panel domain-panel"><div class="panel-heading"><h2>Installations</h2></div>${state.jobs.map(j => `<div class="operation-entry"><div><strong>${esc(j.name)} &middot; ${esc(j.state)}</strong><p>${esc(j.message)}</p>${j.output ? `<details><summary>Installation log</summary><pre>${esc(j.output)}</pre></details>` : ''}</div>${j.state === 'running' ? `<button class="button small danger" data-action="cancel-game-job" data-id="${esc(j.id)}">Cancel</button>` : ''}</div>`).join('')}</section>` : ''));
    renderServices();
  }
  const provider = (key, label, desc, glyph) => `<section class="panel provider-card"><span class="provider-logo ${key === 'cloudflare' ? 'cf' : 'spaceship'}">${icon(glyph)}</span><div><h2>${label}</h2><p>${desc}</p></div><span class="status ${providerErrors[key] ? 'error' : state.integrations[key] ? 'running' : 'stopped'}"><span></span>${providerErrors[key] ? 'Fetch failed' : state.integrations[key] ? domainBusy ? 'Syncing…' : 'Credentials saved' : 'Not connected'}</span><button class="button small" ${key === 'cloudflare' ? 'data-cf-dialog' : `data-action="connect-${key}"`}>${state.integrations[key] ? 'Manage' : 'Connect'}</button></section>`;
  // The Cloudflare credentials dialog lives in app.js; reword it as "Manage" once a token is saved and list the permissions.
  function cfDialog() {
    connectDialog('cloudflare');
    const title = $('#modal-title'), intro = $('#credentials-form > p:not(.fine-print)');
    if (state.integrations.cloudflare && title?.textContent === 'Connect Cloudflare') { title.textContent = 'Manage Cloudflare'; $('#api-token')?.setAttribute('placeholder', 'Paste a new token to replace the saved one'); }
    if (intro && intro.textContent.includes('Zone > Zone > Read')) intro.outerHTML = '<p>Create an API token with these permissions:</p><ul class="cf-permissions"><li><strong>Zone · Zone · Read</strong> and <strong>Zone · DNS · Edit</strong> for your domains</li><li><strong>Zone · Analytics · Read</strong> for traffic graphs</li><li><strong>Account · Cloudflare Tunnel · Edit</strong> for tunnels</li><li>For Stuurhut remote access: <strong>Account · Access: Organizations · Read</strong> and <strong>Account · Access: Apps and Policies · Edit</strong>, and complete Cloudflare Zero Trust onboarding once in the same account</li></ul>';
  }
  async function loadRecords(zone) {
    selectedZone = zone; recordsZone = ''; recordsError = ''; dnsRecords = []; dnsBusy = !!zone; const sequence = ++dnsSequence;
    if (page === 'domains') domainsView(false);
    if (!zone) return;
    try { const records = await api(`/cloudflare/zones/${zone}/records`); if (sequence === dnsSequence) { dnsRecords = records; recordsZone = zone; } }
    catch (error) { if (sequence === dnsSequence) recordsError = friendly(error, 'Could not load the DNS records for this domain.'); }
    finally { if (sequence === dnsSequence) { dnsBusy = false; if (page === 'domains') domainsView(false); } }
  }
  async function loadDomains(force = false) {
    if (domainBusy || !force && domainAt && Date.now() - domainAt < 60000) return;
    domainBusy = true; providerErrors = {}; if (page === 'domains') domainsView(false);
    const results = await Promise.allSettled([state.integrations.cloudflare ? api('/cloudflare/zones') : [], state.integrations.spaceship ? api('/spaceship/domains') : []]);
    results.forEach((result, index) => { if (result.status === 'fulfilled') { if (index === 0) zones = result.value; else domains = result.value; } else providerErrors[index === 0 ? 'cloudflare' : 'spaceship'] = result.reason.message; });
    domainAt = Date.now(); domainBusy = false; if (!Object.keys(providerErrors).length) syncedAt = domainAt;
    if (!zones.some(z => z.id === selectedZone)) selectedZone = zones[0]?.id || '';
    if (page === 'domains') { domainsView(false); if (!providerErrors.cloudflare) await loadRecords(selectedZone); }
    if (page === 'traffic') { trafficView(false); loadTraffic(); }
  }
  function drawDomains() {
    $('#main').innerHTML = heading('', 'Domains & DNS', '', `<div class="inline"><button class="button" data-action="load-domains" ${domainBusy ? 'disabled' : ''}>${icon('restart')}${domainBusy ? 'Syncing…' : 'Refresh'}</button><button class="button primary" data-new-tunnel>${icon('plus')}Add tunnel</button></div>`) +
      `<div class="provider-grid">${provider('cloudflare', 'Cloudflare', 'DNS, tunnels & traffic', 'cloud')}${provider('spaceship', 'Spaceship', 'Registration & renewal', 'arrow')}</div>` + (window.HavenAdminTools?.expiryPanel?.() || '') +
      (zones.length || domains.length ? Object.entries(providerErrors).map(([key, value]) => `<div class="notice warning" role="alert">${providerFailure(key, value)} Showing the domains that did load. <button class="text-button" data-action="load-domains">Retry</button></div>`).join('') : '') +
      `<section class="panel domain-inventory"><div class="panel-heading"><div><div class="eyebrow">DOMAIN INVENTORY</div><h2>Your domains</h2></div>${!state.integrations.cloudflare && !state.integrations.spaceship ? '' : domainBusy ? skeletonInline('is-pill') : `<span class="subtle-pill">${syncedAt ? `${Object.keys(providerErrors).length ? 'Last synced' : 'Synced'} ${clock(syncedAt)}` : Object.keys(providerErrors).length ? 'Sync failed' : 'Not loaded yet'}</span>`}</div><div class="domain-card-grid">${domainBusy && !zones.length && !domains.length ? skeleton('cards',3) : inventoryCards()}</div></section>` +
      `<section class="panel domain-panel"><div class="panel-heading"><div><h2>DNS records</h2><p class="tunnel-caption">Choose a domain to see where its names point</p></div><div class="inline"><select id="zone-select" aria-label="Cloudflare zone" ${zones.length ? '' : 'disabled'}><option value="">Choose a domain</option>${zones.map(z => `<option value="${esc(z.id)}" ${selectedZone === z.id ? 'selected' : ''}>${esc(z.name)}</option>`).join('')}</select><button class="button small" data-action="add-record" ${selectedZone && !dnsBusy && !providerErrors.cloudflare ? '' : 'disabled'}>${icon('plus')}Record</button></div></div>${dnsBody()}</section>`;
  }
  const providerFailure = (key, value) => { const detail = friendly(value, ''); return `Could not load your ${key === 'cloudflare' ? 'Cloudflare' : 'Spaceship'} domains.${detail ? ' ' + esc(detail) : ''}`; };
  // One message per state: not connected, loading, failed, no zones, no domain chosen, records.
  function dnsBody() {
    if (!state.integrations.cloudflare) return '<div class="empty-state small">Connect Cloudflare above to browse DNS records.</div>';
    if (domainBusy && !zones.length) return skeleton('rows',5);
    if (providerErrors.cloudflare && (!zones.length || recordsZone !== selectedZone)) return '<div class="empty-state small">DNS records appear here once your Cloudflare domains load.</div>';
    if (!zones.length) return '<div class="empty-state small">No zones found in this Cloudflare account. Check that the token has Zone Read access to your domains.</div>';
    if (!selectedZone) return '<div class="empty-state small">Choose a domain above to see its DNS records.</div>';
    if (recordsError) return `<div class="notice warning" role="alert">${esc(recordsError)} <button class="text-button" data-retry-dns>Retry</button></div>`;
    if (dnsBusy || recordsZone !== selectedZone) return skeleton('rows',5);
    const cell = (label, html, cls = '') => `<td data-label="${label}"${cls ? ` class="${cls}"` : ''}>${html}</td>`;
    return `<div class="table-scroll"><table class="stack-table dns-table" aria-label="DNS records"><thead><tr><th>TYPE</th><th>HOSTNAME</th><th>POINTS TO</th><th>TRAFFIC ROUTE</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>${dnsRecords.map(r => `<tr>${cell('Type', `<code>${esc(r.type)}</code>`, 'record-type')}${cell('Hostname', `<strong>${esc(r.name)}</strong>`)}${cell('Points to', `<code>${esc(r.content)}</code>`, 'record-content')}${cell('Traffic route', `<span class="subtle-pill">${r.proxied ? 'Through Cloudflare' : 'DNS only'}</span>`)}<td class="record-actions"><div class="inline">${(typeof dnsEditableTypes === 'undefined' ? ['A','AAAA','CNAME','TXT','MX'] : dnsEditableTypes).includes(r.type) ? `<button class="text-button" data-action="edit-record" data-id="${esc(r.id)}" aria-label="Edit ${esc(r.type)} record ${esc(r.name)}">Edit</button>` : `<button class="text-button" disabled title="${esc(r.type)} records can only be edited in Cloudflare" aria-label="${esc(r.type)} records can only be edited in Cloudflare">Edit</button>`}<button class="text-button danger" data-action="delete-record" data-id="${esc(r.id)}" aria-label="Remove ${esc(r.type)} record ${esc(r.name)}">Remove</button></div></td></tr>`).join('') || '<tr><td colspan="5">No DNS records for this domain.</td></tr>'}</tbody></table></div>`;
  }
  function domainsView(auto = true) {
    keepFocus(() => { drawDomains(); window.HavenTunnelUI?.mount(); });
    if (auto) { loadDomains(); if (domainAt && selectedZone && recordsZone !== selectedZone && !dnsBusy && !recordsError) loadRecords(selectedZone); }
  }
  function inventoryCards() {
    const names = [...new Set([...zones.map(z => z.name), ...domains.map(d => d.name)])].sort();
    return names.map(name => {
      const zone = zones.find(z => z.name === name), index = domains.findIndex(d => d.name === name), domain = domains[index], linked = projects().filter(s => s.domain === name || s.domain?.endsWith(`.${name}`));
      return `<article class="domain-card"><div class="domain-card-title"><span class="project-icon">${icon('globe')}</span><div><h3>${esc(name)}</h3><span class="fine-print">${zone ? 'Cloudflare DNS' : 'DNS not in connected Cloudflare account'}${domain ? ' · Spaceship registrar' : ''}</span></div></div><div class="domain-facts"><div><span>DNS status</span><strong>${zone ? esc(zone.status) : 'Not available'}</strong></div><div><span>Renewal date</span><strong>${domain?.expirationDate ? new Date(domain.expirationDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not available'}</strong></div><div><span>Renewal</span><strong>${domain ? domain.autoRenew ? 'Automatic' : 'Manual' : 'Not available'}</strong></div><div><span>Linked projects</span><strong>${linked.length}</strong></div></div><div class="domain-nameservers"><span>Nameservers</span>${(domain?.nameservers?.hosts || zone?.nameservers || []).length ? `<code>${(domain?.nameservers?.hosts || zone?.nameservers).map(esc).join('</code><code>')}</code>` : '<em>Not reported</em>'}</div><div class="inline">${zone ? `<button class="button small" data-select-zone="${esc(zone.id)}">View DNS ${icon('chevron')}</button>` : ''}${domain ? `<button class="text-button" data-action="nameservers" data-index="${index}" aria-label="Edit nameservers for ${esc(name)}">Edit nameservers</button>` : ''}</div></article>`;
    }).join('') || (() => {
      const failed = Object.entries(providerErrors), connected = state.integrations.cloudflare || state.integrations.spaceship;
      if (failed.length) return `<div class="empty-state small" role="alert"><h3>Could not load domains</h3><p>${failed.map(([key, value]) => providerFailure(key, value)).join(' ')}</p><button class="button small" data-action="load-domains">${icon('restart')}Retry</button></div>`;
      return `<div class="empty-state small"><h3>${domainBusy ? 'Finding your domains…' : connected ? 'No domains found' : 'No providers connected'}</h3><p>${connected ? 'The connected accounts have no domains yet. Check that the credentials can read your domains.' : 'Connect Cloudflare or Spaceship above to see your domains here.'}</p></div>`;
    })();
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
    keepFocus(drawTraffic);
    if (auto && state.integrations.cloudflare) { if (!domainAt || Date.now() - domainAt > 60000) loadDomains(); else if (!trafficBusy && (!trafficAt || Date.now() - trafficAt > 60000)) loadTraffic(); }
  }
  function drawTraffic() {
    const choices = trafficChoices(), cf = state.integrations.cloudflare, busy = trafficBusy || domainBusy, missing = traffic?.errors || [];
    // One error with one Retry: a failed analytics request, or no Cloudflare domains to ask about.
    const failure = trafficError ? `Could not load traffic from Cloudflare.${(d => d ? ' ' + esc(d) : '')(friendly(trafficError, ''))}` : providerErrors.cloudflare && !zones.length ? providerFailure('cloudflare', providerErrors.cloudflare) : '';
    $('#main').innerHTML = heading('', 'Website traffic', '', cf ? `<button class="button" data-refresh-traffic ${busy ? 'disabled' : ''}>${icon('restart')}${busy ? 'Loading…' : 'Refresh'}</button>` : '') +
      (!cf ? `<section class="panel"><div class="empty-state"><div class="empty-icon">${icon('activity')}</div><h3>No traffic data yet</h3><p>Connect Cloudflare to see requests, visits, and bandwidth across your domains.</p><button class="button primary" data-cf-dialog>Connect Cloudflare</button></div></section>` :
      `<div class="analytics-toolbar"><select id="traffic-selection" aria-label="Show traffic for">${choices.map(c => `<option value="${esc(c.value)}" ${c.value === trafficSelection ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select><span class="subtle-pill">Last 24 hours</span>${busy ? skeletonInline() : `<span class="fine-print">${traffic?.fetchedAt ? `Fetched ${clock(traffic.fetchedAt)}` : ''}</span>`}</div>` +
      (failure && !busy ? `<div class="notice warning" role="alert">${failure} <button class="text-button" data-refresh-traffic>Retry</button></div>` : '') +
      (missing.length && !busy && !failure ? `<div class="notice warning" role="alert">No traffic data from ${missing.map(e => (d => esc(e.name) + (d ? ` (${esc(d.replace(/\.$/, ''))})` : ''))(friendly(e.error, ''))).join(', ')}. Check that the token has Zone Analytics Read access.</div>` : '') +
      (busy || !traffic && !failure ? `<section class="panel">${skeleton('stats',3)}${skeleton('lines',4)}</section>` : failure ? '' : `<div class="stats-grid traffic-stats">${statCard('HTTP requests', traffic.items.length ? traffic.requests.toLocaleString('en-GB') : '—', missing.length ? `${traffic.items.length ? 'Partial data' : 'No data'} · ${traffic.items.length}/${traffic.total} domains reporting` : 'Across the selected domains', 'activity')}${statCard('Visits', traffic.items.length ? traffic.visits.toLocaleString('en-GB') : '—', 'Cloudflare visits, not unique visitors', 'globe')}${statCard('Bandwidth', traffic.items.length ? bytes(traffic.bytes) : '—', 'Data served from the Cloudflare edge', 'network')}</div><section class="panel"><div class="panel-heading"><div><div class="eyebrow">TRAFFIC OVER TIME</div><h2>Hourly requests</h2></div><span class="subtle-pill">${traffic.items.length} domain${traffic.items.length === 1 ? '' : 's'} reporting</span></div><div class="activity-body traffic-chart-wrap"></div></section><section class="panel domain-panel"><div class="panel-heading"><h2>Domain breakdown</h2></div><div class="table-scroll"><table class="stack-table traffic-table" aria-label="Traffic by domain"><thead><tr><th>DOMAIN</th><th>REQUESTS</th><th>VISITS</th><th>BANDWIDTH</th><th>SHARE OF REQUESTS</th></tr></thead><tbody>${traffic.items.map(i => { const pct = traffic.requests ? Math.round(i.requests / traffic.requests * 100) : 0; return `<tr><td data-label="Domain"><strong>${esc(i.name)}</strong></td><td data-label="Requests">${i.requests.toLocaleString('en-GB')}</td><td data-label="Visits">${i.visits.toLocaleString('en-GB')}</td><td data-label="Bandwidth">${bytes(i.bytes)}</td><td data-label="Share"><span class="traffic-share"><meter aria-label="Request share for ${esc(i.name)}" min="0" max="${traffic.requests || 1}" value="${i.requests}"></meter><span>${pct}%</span></span></td></tr>`; }).join('') || `<tr><td colspan="5">${missing.length ? 'No domain reported traffic data.' : 'No traffic reported for the selected domains.'}</td></tr>`}</tbody></table></div></section>`)) +
      (cf ? `<p class="fine-print">Cloudflare HTTP Analytics may use sampling. Domain totals include all their hostnames. Select a linked website to narrow the view. Local and native game traffic are excluded. Data is cached for up to one minute.</p>` : '');
    mountChart();
  }
  // The hourly chart is drawn at the pixel width of its card, so labels keep their size; it redraws when the card resizes.
  function mountChart() {
    chartObserver?.disconnect(); chartObserver = null; chartWidthNow = 0;
    const wrap = $('#main .traffic-chart-wrap'); if (!wrap) return;
    const draw = () => {
      const width = Math.round(wrap.clientWidth); if (!width || width === chartWidthNow) return;
      const focused = wrap.contains(document.activeElement) && document.activeElement.dataset.bar;
      chartWidthNow = width; wrap.innerHTML = trafficChart(traffic?.rows || [], width);
      if (focused) wrap.querySelector(`[data-bar="${focused}"]`)?.focus({ preventScroll: true });
    };
    draw();
    if (window.ResizeObserver) { chartObserver = new ResizeObserver(draw); chartObserver.observe(wrap); }
  }
  // Round axis steps (1, 2, 2.5, 5 × 10ⁿ) so the ticks read 0 / 500 / 1,000 instead of 0 / 777 / 1,553.
  const niceStep = v => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= v); };
  const shortCount = n => n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${+(n / 1e3).toFixed(1)}k` : n.toLocaleString('en-GB');
  function trafficChart(rows, W = 720) {
    if (!rows.length) return '<div class="chart-wait">No HTTP traffic reported in the last 24 hours.</div>';
    const hour = 3600000, peak = Math.max(1, ...rows.map(r => r.count || 0)), step = Math.max(1, niceStep(peak / 2)), max = step * 2;
    const start = Math.floor(new Date(traffic?.items[0]?.start || Date.now() - 24 * hour).getTime() / hour) * hour;
    const end = Math.floor(new Date(traffic?.items[0]?.end || Date.now()).getTime() / hour) * hour + hour;
    const slots = Math.max(1, (end - start) / hour), left = 50, right = 6, base = 168, tall = 150, plot = W - left - right, slot = plot / slots;
    const at = r => new Date(r.dimensions.datetimeHour).getTime(), shown = rows.filter(r => at(r) >= start && at(r) < end), last = shown.length - 1;
    const when = t => new Date(t).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    // Bars are one tab stop (the latest hour); arrow keys move between hours and show the same tooltip as hovering.
    return `<svg class="traffic-chart" width="${W}" height="196" viewBox="0 0 ${W} 196" role="group" aria-label="Hourly HTTP requests over the last 24 hours. Use the arrow keys to move between hours."><desc>Requests per hour. Cloudflare may sample results.</desc>${[0, 1, 2].map(t => `<line x1="${left}" x2="${W - right}" y1="${base - t / 2 * tall}" y2="${base - t / 2 * tall}" class="chart-grid"/><text x="${left - 8}" y="${base + 4 - t / 2 * tall}" text-anchor="end">${shortCount(t * step)}</text>`).join('')}${shown.map((r, i) => { const h = (r.count || 0) / max * tall, label = `${when(at(r))}: ${(r.count || 0).toLocaleString('en-GB')} requests`; return `<rect class="traffic-bar" data-bar="${i}" tabindex="${i === last ? 0 : -1}" role="img" aria-label="${esc(label)}" data-tip="${esc(label)}" x="${(left + (at(r) - start) / hour * slot + Math.min(3, slot * .15)).toFixed(1)}" y="${(base - h).toFixed(1)}" width="${Math.max(2, slot - Math.min(6, slot * .3)).toFixed(1)}" height="${Math.max(h, .5).toFixed(1)}" rx="${slot > 12 ? 3 : 1}"/>`; }).join('')}<text x="${left}" y="190">24h ago</text>${W > 420 ? `<text x="${left + plot / 2}" y="190" text-anchor="middle">12h ago</text>` : ''}<text x="${W - right}" y="190" text-anchor="end">Now</text></svg><div class="traffic-tip" aria-hidden="true" hidden></div>`;
  }
  function connectionRows() {
    // Bots have no public address, so they are left out of the website list.
    const connections = [...(state.haven ? [state.haven] : []), ...projects().filter(s => !isGame(s) && s.type !== 'bot' && !s.self && s.id !== 'haven')];
    const target = s => s.self ? `TCP :${s.port}` : portsText(s);
    return connections.map(s => `<div class="network-route${s.domain ? '' : ' is-unlinked'}" aria-label="${esc(s.name)} connection"><div class="route-name"><strong>${esc(s.name)}</strong>${s.self ? `<span class="route-self" role="img" aria-label="This manager" title="This manager">${icon('settings')}</span>` : ''}</div><span class="route-address">${s.domain ? esc(s.domain) : `<span class="row-address-none" role="img" aria-label="No public address linked" title="No public address linked">—</span>`}</span><span class="connection-arrow" aria-hidden="true">→</span><div class="route-target"><code title="${esc(`${s.self ? 'Stuurhut dashboard' : 'Local endpoint'}: ${target(s)}`)}">${esc(target(s))}</code>${s.self ? `<span class="route-shield ${s.access?.enabled ? 'is-on' : 'is-off'}" role="img" aria-label="${s.access?.enabled ? 'Protected remote access enabled' : 'Protected remote access is off'}" title="${s.access?.enabled ? 'Protected remote access enabled' : 'Protected remote access is off'}">${icon('shield')}</span>` : ''}</div>${badge(s)}<button class="icon-button" data-project-domain-link="${esc(s.id)}" aria-label="${s.domain ? 'Manage address' : 'Connect website'} for ${esc(s.name)}" title="${s.domain ? 'Manage address' : 'Connect website'}">${icon(s.domain ? 'settings' : 'plus')}</button></div>`).join('') || '<div class="empty-state small">Add a website, then choose Link domain to set up its public address.</div>';
  }
  function networkIntro() {
    return heading('', 'Connections', '', `<button class="button primary" data-page="websites">Connect a website ${icon('chevron')}</button>`) +
      `<section class="panel"><div class="panel-heading"><div><h2 title="Saved public addresses and the local programs they connect to">Website connections</h2></div><button class="button small" data-page="domains">Domains & tunnels ${icon('chevron')}</button></div><div class="network-projects">${connectionRows()}</div></section>` +
      `<details class="panel network-map connection-help"><summary>How a website reaches the internet</summary><div class="connection-flow"><div class="connection-node">${icon('globe')}<strong>Public address</strong><span>Your domain name points visitors to Cloudflare.</span></div><span class="connection-arrow" aria-hidden="true">→</span><div class="connection-node">${icon('cloud')}<strong>Cloudflare Tunnel</strong><span>A connector links this computer to Cloudflare.</span></div><span class="connection-arrow" aria-hidden="true">→</span><div class="connection-node">${icon('terminal')}<strong>Your website</strong><span>The tunnel sends visitors to your website’s local port.</span></div></div><p>For the actual destination, check the published tunnel routes in Domains & DNS. Game servers use separate network settings.</p></details>`;
  }
  async function newTunnel() {
    if (!state.integrations.cloudflare) return cfDialog();
    showModal(modalHead('NEW CONNECTION', 'Add a tunnel') + `<div id="new-tunnel-body">${skeleton('rows',3)}</div>`);
    try {
      const available = await api('/cloudflare/zones');
      const holder = $('#new-tunnel-body'); if (!holder) return;
      const accounts = [...new Map(available.filter(z => z.accountId).map(z => [z.accountId, z])).values()];
      // Without an account there is nothing to fill in: explain why first and offer the Cloudflare settings instead of a dead form.
      if (!accounts.length) { holder.innerHTML = `<div class="notice warning" role="alert"><strong>No Cloudflare account found</strong><p>A tunnel is created in the Cloudflare account that holds one of your domains. Check that the API token has Zone · Zone · Read and Account · Cloudflare Tunnel · Edit permissions.</p></div><div class="modal-actions"><button type="button" class="button" data-action="close">Cancel</button><button type="button" class="button primary" data-cf-dialog>Open Cloudflare settings</button></div>`; return; }
      holder.innerHTML = `<p>Create a Cloudflare Tunnel and start its connector on this computer. You can connect websites to it afterward.</p><form id="new-tunnel-editor"><div class="modal-bento-section"><div class="plan-section-title"><h3>Tunnel identity</h3><span class="subtle-pill">Managed connector</span></div><div class="form-grid"><div><label for="new-tunnel-zone">Cloudflare account, identified by domain</label><select id="new-tunnel-zone" required>${accounts.map(z => `<option value="${esc(z.id)}">${esc(z.name)}</option>`).join('')}</select></div><div><label for="new-tunnel-name">Tunnel name</label><input id="new-tunnel-name" value="haven-server" required maxlength="80" pattern="[a-zA-Z0-9][a-zA-Z0-9 _.\\-]{0,79}" title="Start with a letter or digit; then letters, digits, spaces, dots, dashes or underscores" autocomplete="off"></div></div><label class="setup-check"><input type="checkbox" id="new-tunnel-download" checked><span>Download the official cloudflared connector if it is missing</span></label><p class="fine-print">Runs in the background and starts with Stuurhut. Credentials are encrypted locally. No domain routes or DNS records are added until you connect a website.</p></div><div class="modal-actions"><button type="button" class="button" data-action="close">Cancel</button><button type="submit" class="button primary">Review tunnel</button></div></form><div id="new-tunnel-review" aria-live="polite"></div>`;
      const form = $('#new-tunnel-editor');
      form.onsubmit = event => {
        event.preventDefault();
        const input = { zone: $('#new-tunnel-zone').value, name: $('#new-tunnel-name').value.trim(), allowDownload: $('#new-tunnel-download').checked };
        form.hidden = true;
        $('#new-tunnel-review').innerHTML = `<div class="modal-bento-section"><div class="plan-section-title"><h3>Review the tunnel</h3><span class="subtle-pill">Ready to create</span></div><p><strong>${esc(input.name)}</strong> in the account containing ${esc(available.find(z => z.id === input.zone)?.name)}.</p><p class="fine-print">This creates a tunnel in Cloudflare, ${input.allowDownload ? 'downloads cloudflared if needed, ' : ''}and starts a connector through Stuurhut on this computer.</p></div><div class="modal-actions"><button type="button" class="button" id="new-tunnel-back">Back</button><button type="button" class="button primary" id="new-tunnel-create">Create tunnel</button></div>`;
        $('#new-tunnel-back').onclick = () => { form.hidden = false; $('#new-tunnel-review').innerHTML = ''; };
        $('#new-tunnel-create').onclick = async () => {
          const button = $('#new-tunnel-create'); button.disabled = true;
          try {
            let job = await api('/cloudflare/tunnels', 'POST', input);
            const review = $('#new-tunnel-review');
            while (job.state === 'running' && review.isConnected && $('#modal').open) {
              review.innerHTML = `<div class="notice" role="status">${esc(job.phase)}… You can close this window while Stuurhut finishes.</div>`;
              await new Promise(resolve => setTimeout(resolve, 1500));
              job = await api(`/cloudflare/tunnel-jobs/${job.id}`);
            }
            if (!review.isConnected || !$('#modal').open) return;
            if (job.state === 'error') throw new Error(job.error);
            review.innerHTML = `<div class="notice"><strong>${esc(job.name)} is ready</strong><p>The connector is running. Use a website’s Link domain action to publish it through this tunnel.</p></div><div class="modal-actions"><button class="button primary" data-action="close">Done</button></div>`;
            await refresh(); window.HavenTunnelUI?.reload();
          } catch (error) {
            const review = $('#new-tunnel-review');
            if (review) { review.innerHTML = `<div class="notice warning" role="alert">${esc(friendly(error, 'Could not create the tunnel.'))} Retry with the same name to resume a partially created tunnel.</div>`; form.hidden = false; }
          }
        };
      };
    } catch (error) { if ($('#new-tunnel-body')) $('#new-tunnel-body').innerHTML = `<div class="notice warning" role="alert">Could not load your Cloudflare domains. ${esc(friendly(error, ''))}</div><div class="modal-actions"><button type="button" class="button" data-action="close">Cancel</button><button type="button" class="button primary" data-new-tunnel>Retry</button></div>`; }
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
    if (button.hasAttribute('data-clear-search')) { query = ''; const input = $('#search'); if (input) input.value = ''; overview(); $('#search')?.focus({ preventScroll: true }); return; }
    if (button.hasAttribute('data-attention-filter')) { onlyAttention = !onlyAttention; overview(); return; }
    if (button.hasAttribute('data-attention-fold')) {
      try { localStorage.setItem('haven.attentionFolded', attentionFolded() ? '0' : '1'); } catch {}
      overview(); $('#main [data-attention-fold]')?.focus({ preventScroll: true }); return;
    }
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
    if (button.hasAttribute('data-cf-dialog')) cfDialog();
  });
  // Traffic chart: hover/focus tooltip and arrow-key movement between hourly bars.
  const barTip = (bar, show) => {
    const wrap = bar.closest('.traffic-chart-wrap'), tip = wrap?.querySelector('.traffic-tip'); if (!tip) return;
    if (!show) { tip.hidden = true; return; }
    tip.textContent = bar.dataset.tip || ''; tip.hidden = false;
    const b = bar.getBoundingClientRect(), w = wrap.getBoundingClientRect(), x = Math.min(Math.max(b.left - w.left + b.width / 2, tip.offsetWidth / 2), w.width - tip.offsetWidth / 2);
    tip.style.setProperty('left', `${x}px`); tip.style.setProperty('top', `${b.top - w.top}px`);
  };
  ['pointerover', 'focusin'].forEach(type => document.addEventListener(type, event => { const bar = event.target.closest?.('.traffic-bar'); if (bar) barTip(bar, true); }));
  ['pointerout', 'focusout'].forEach(type => document.addEventListener(type, event => { const bar = event.target.closest?.('.traffic-bar'); if (bar && !(type === 'pointerout' && bar === document.activeElement)) barTip(bar, false); }));
  document.addEventListener('keydown', event => {
    const bar = event.target.closest?.('.traffic-bar'); if (!bar || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const bars = [...bar.ownerSVGElement.querySelectorAll('.traffic-bar')], i = bars.indexOf(bar);
    const next = bars[event.key === 'Home' ? 0 : event.key === 'End' ? bars.length - 1 : Math.min(bars.length - 1, Math.max(0, i + (event.key === 'ArrowRight' ? 1 : -1)))];
    if (!next || next === bar) return;
    bars.forEach(b => b.setAttribute('tabindex', b === next ? '0' : '-1')); next.focus({ preventScroll: true });
  });
  // Runs before app.js clears the filter on a page change; overview() puts it back.
  document.addEventListener('click', event => {
    const to = event.target.closest?.('#main .page-tabs [data-page], [data-keep-query]');
    if (to && query && (tabNames[to.dataset.page] || to.dataset.page === 'overview')) keepQuery = query;
  }, true);
  // Remembered for the loading outline of the next visit, so the list does not jump when the real page arrives.
  addEventListener('pagehide', () => {
    if (!['overview','websites','games','bots'].includes(page) || !$('#main .row-list')) return;
    try { localStorage.setItem('haven.attentionHeight', String($('#main .attention-panel')?.offsetHeight || 0)); } catch {}
  });
  // Typing in the filter re-renders the cards (app.js); the attention block above them follows here.
  document.addEventListener('input', event => {
    if (event.target.id !== 'search' || !['overview','websites','games','bots'].includes(page)) return;
    const services = projectsFor(page), panel = $('#main .attention-panel'), html = attentionPanel(services);
    if (panel && html) { const tpl = document.createElement('template'); tpl.innerHTML = html; patchHTML(panel, tpl.content.firstElementChild.innerHTML); panel.className = tpl.content.firstElementChild.className; }
    else if (panel || html) overview();
  });
  document.addEventListener('change', async event => {
    const target = event.target;
    if (target.id === 'traffic-selection') { trafficSelection = target.value; loadTraffic(); }
    if (!target.dataset.projectPreference) return;
    const id = target.dataset.id, key = target.dataset.projectPreference, value = target.checked;
    if (pendingPreferences.has(id)) return;
    pendingPreferences.add(id); document.querySelectorAll(`[data-project-preference][data-id="${CSS.escape(id)}"]`).forEach(input => input.disabled = true);
    try { const updated = await api(`/services/${id}/preferences`, 'PATCH', { [key]: value }); if (updated?.id === id) state.services = state.services.map(s => s.id === id ? updated : s); toast(updated.pendingUpdateSettings ? 'Settings saved. They apply when the current project operation finishes.' : 'Project preference saved.'); }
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
    if ($('#main select:focus, #main input:focus, #main textarea:focus')) return; // never redraw under the user's cursor
    if (page === 'domains' && Date.now() - domainAt >= 60000) loadDomains();
    if (page === 'traffic' && !trafficBusy && !domainBusy && Date.now() - Math.max(trafficAt, domainAt) >= 60000) loadTraffic();
  }
  return { overview, table, chart, controls, domains: domainsView, traffic: trafficView, loadDomains: () => loadDomains(true), loadRecords, refreshProviders, networkIntro, networkHistory, friendly, clock, share };
})();
// Quick access: sidebar search, needs-attention list, system meters, the ⌘K palette and the row "more" menu.
// Everything here lives outside #main, so polling re-renders never wipe it.
window.HavenQuick = (() => {
  const keyHint = mac ? '⌘K' : 'Ctrl K';
  // The shortcut is shown on the search button itself, with the modifier key of this computer (⌘ on Mac, Ctrl elsewhere).
  const keyChips = `<span class="key-hint" aria-hidden="true"><kbd>${mac ? '⌘' : 'Ctrl'}</kbd><kbd>K</kbd></span>`;
  const kindOf = s => s.self ? 'Stuurhut' : isGame(s) ? 'Game server' : s.type === 'bot' ? 'Bot' : 'Website';
  const glyphOf = s => s.self ? 'wheel' : isGame(s) ? 'game' : s.type === 'bot' ? 'bot' : 'globe';
  const danger = s => ['error','unhealthy'].includes(s.state) || !!window.HavenOperationsUI?.hasUpdateError(s);
  const all = () => projectsFor('overview');
  const problems = () => all().filter(needsAttention);

  // ---- Sidebar and top bar chrome ----
  function mount() {
    const nav = document.querySelector('.sidebar nav');
    if (nav && !document.querySelector('.sidebar .quick-open')) nav.insertAdjacentHTML('beforebegin', `<button type="button" class="quick-open" data-quick-open aria-keyshortcuts="${mac ? 'Meta+K' : 'Control+K'}" aria-label="Search or jump to (${keyHint})">${icon('search')}<span>Search or jump to…</span>${keyChips}</button>`);
    if (nav && !$('#sidebar-attention')) {
      const html = '<section id="sidebar-attention" class="sidebar-attention" aria-label="Needs attention" hidden></section>', settings = nav.querySelector('.nav-settings');
      if (settings) settings.insertAdjacentHTML('beforebegin', html); else nav.insertAdjacentHTML('beforeend', html);
    }
    const bottom = document.querySelector('.sidebar-bottom');
    if (bottom && !$('#sidebar-meters')) bottom.insertAdjacentHTML('afterbegin', '<section id="sidebar-meters" class="sidebar-meters" aria-label="This computer"></section>');
    const right = document.querySelector('.topbar-right');
    if (right && !right.querySelector('.topbar-search')) right.insertAdjacentHTML('afterbegin', `<button type="button" class="icon-button topbar-search" data-quick-open aria-label="Search (${keyHint})" title="Search (${keyHint})">${icon('search')}</button>`);
    const main = $('#main');
    if (main && !document.querySelector('.boot-skeleton')) main.insertAdjacentHTML('afterend', bootSkeleton());
  }
  // Shown until the first state arrives: the same outline as the page that is about to appear, so nothing jumps.
  // Each page has its own outline (projects grid, project page, monitoring, updates, public access, settings), measured from the real page.
  function bootSkeleton() {
    const sk = (w, h, extra = '') => `<span class="sk${extra ? ` ${extra}` : ''}" style="width:${w};height:${h}px"></span>`;
    const head = ({ title = '104px', tabs = 0, tools = [] } = {}) => `<div class="bsk-head">${sk(title, 26, 'bsk-title')}${tabs ? `<span class="bsk-tabs">${'<span class="sk"></span>'.repeat(tabs)}</span>` : ''}<span class="bsk-tools">${tools.map(t => sk(`${Math.abs(t)}px`, 32, t < 0 ? 'bsk-blue' : '')).join('')}</span></div>`;
    const panel = (body, cls = '') => `<div class="bsk-panel ${cls}">${body}</div>`;
    const title = (w = '120px') => `<span class="bsk-panel-title">${sk('18px', 18, 'bsk-round')}${sk(w, 13)}</span>`;
    const rows = (n, right = 2) => Array.from({ length:n }, (_, i) => `<span class="bsk-list-row">${sk('24px', 24, 'bsk-round')}${sk(`${[34, 26, 30, 22][i % 4]}%`, 12)}<span class="bsk-right">${Array.from({ length:right }, (_, k) => sk(k ? '64px' : '74px', 22)).join('')}</span></span>`).join('');
    const stat = () => panel(`${title('70px')}${sk('46%', 24)}${sk('62%', 10)}<span class="bsk-spark sk"></span>`, 'bsk-stat');
    if (['overview','websites','games','bots'].includes(page)) {
      // The list is the default view; the cards outline only shows for someone who switched to cards.
      // The Needs attention block is as tall as it was on the last visit (0 = it was not there).
      let cards = false, attention = 44; try { cards = localStorage.getItem('haven.view') === 'cards'; attention = Number(localStorage.getItem('haven.attentionHeight') ?? 44) || 0; } catch {}
      const cell = (cls, body) => `<span class="trow-cell ${cls}">${body}</span>`;
      const trow = (_, i) => `<div class="project-trow"><span class="sk bsk-edge"></span>${cell('trow-name', `${sk('26px', 26, 'bsk-icon')}<span class="trow-title">${sk(`${[96, 84, 128, 132, 110, 112, 70][i % 7]}px`, 14)}${sk('116px', 10, 'bsk-sub')}</span>`)}${cell('trow-state', sk('46px', 12))}${cell('trow-address', sk(`${[112, 104, 120, 126, 150][i % 5]}px`, 12))}${cell('trow-num', sk('34px', 12))}${cell('trow-num', sk('52px', 12))}${cell('trow-num trow-third', sk('56px', 12))}${cell('trow-actions', '<span class="sk bsk-btn"></span><span class="bsk-more"><span class="sk"></span></span>')}</div>`;
      const section = '<span class="bsk-section"><span class="sk bsk-section-dot"></span><span class="sk bsk-section-name"></span></span>';
      // Same classes as the real list, so the columns follow the same container rules at every width.
      const table = n => `${section}<div class="row-list is-table bsk-table"><div class="trow-head">${[44, 38, 48, 26, 46, 40].map((w, i) => `<span${i === 2 ? ' class="trow-address"' : i === 5 ? ' class="trow-third"' : ''}>${sk(`${w}px`, 10)}</span>`).join('')}<span></span></div>${Array.from({ length:n }, trow).join('')}</div>`;
      const card = `<div class="bsk-card2"><span class="sk bsk-edge"></span>`
        + `<div class="bsk-c-head">${sk('28px', 28, 'bsk-icon')}<span class="bsk-c-lines">${sk('62%', 14)}${sk('34%', 10)}</span><span class="bsk-c-actions">${sk('68px', 32, 'bsk-btn')}${sk('32px', 32, 'bsk-btn')}</span></div>`
        + `<div class="bsk-c-address">${sk('48%', 12)}${sk('46px', 22, 'bsk-chip2')}</div>`
        + `<div class="bsk-c-tiles">${'<span class="bsk-tile"><span class="sk" style="width:44%;height:10px"></span><span class="sk" style="width:58%;height:18px"></span></span>'.repeat(3)}</div>`
        + `<div class="bsk-c-numbers">${sk('64px', 14)}${sk('72px', 14)}${sk('80px', 14)}</div>`
        + `<div class="bsk-c-foot">${sk('58%', 11)}${sk('40px', 11)}</div>`
        + `<div class="bsk-c-bar">${sk('46%', 12)}<span class="bsk-c-actions">${sk('84px', 44, 'bsk-btn')}${sk('44px', 44, 'bsk-btn')}</span></div></div>`;
      const body = cards ? `${section}<div class="bsk-grid">${card.repeat(6)}</div>` : page === 'overview' ? table(7) + table(4) : table(6);
      return `<div class="boot-skeleton is-projects${cards ? '' : ' is-list'}" aria-hidden="true">${head({ title:'80px', tabs:4, tools:[32, 190, 118, 62, 85, -71] })}<span class="sk bsk-meters"></span>${attention ? `<span class="sk bsk-attention" style="height:${attention}px"></span>` : ''}${body}</div>`;
    }
    if (page === 'project') {
      const top = `<div class="bsk-head bsk-project-head">${sk('32px', 32, 'bsk-btn')}${sk('36px', 36, 'bsk-icon')}<span class="bsk-c-lines">${sk('220px', 20)}${sk('150px', 11)}</span><span class="bsk-tools">${sk('62px', 24, 'bsk-round')}${sk('216px', 32)}${sk('72px', 32)}${sk('74px', 32)}${sk('84px', 32)}${sk('32px', 32)}${sk('32px', 32)}${sk('32px', 32)}</span></div>`;
      return `<div class="boot-skeleton is-project" aria-hidden="true">${top}<span class="bsk-tabs bsk-tabs-solo"><span class="sk"></span><span class="sk"></span><span class="sk"></span></span>`
        + `<div class="bsk-grid-2">${panel(`${title('60px')}<span class="bsk-box">${sk('40%', 10)}${sk('52%', 22)}${sk('60%', 10)}</span>${rows(2, 1)}`, 'bsk-tall')}${panel(`${title('48px')}<span class="bsk-console sk"></span>`, 'bsk-tall')}</div>`
        + `<div class="bsk-grid-4">${stat()}${stat()}${stat()}${stat()}</div>${panel(`${title('110px')}<span class="bsk-chart sk"></span>`)}</div>`;
    }
    if (page === 'monitor') {
      const chart = () => panel(`${title('70px')}${sk('30%', 26)}${sk('34%', 10)}<span class="bsk-chart sk"></span>`, 'bsk-monitor');
      return `<div class="boot-skeleton is-monitor" aria-hidden="true">${head({ title:'130px', tools:[32] })}<div class="bsk-strip">${sk('110px', 16)}${sk('86px', 24)}${sk('190px', 24)}<span class="bsk-right">${sk('240px', 32)}</span></div>`
        + `<div class="bsk-grid-3">${chart()}${chart()}${chart()}</div>${panel(`${title('80px')}${Array.from({ length:8 }, () => `<span class="bsk-list-row">${sk('24px', 24, 'bsk-round')}${sk('150px', 12)}<span class="sk bsk-bars"></span>${sk('90px', 12)}</span>`).join('')}`)}</div>`;
    }
    if (page === 'operations') return `<div class="boot-skeleton" aria-hidden="true">${head({ title:'190px', tools:[32, 92] })}<div class="bsk-strip">${sk('200px', 12)}<span class="bsk-right">${sk('150px', 12)}${sk('150px', 12)}</span></div>${panel(rows(11, 3), 'bsk-flush')}${panel(`${title('100px')}${sk('40%', 12)}`)}</div>`;
    if (['domains','network','traffic'].includes(page)) {
      const body = page === 'traffic' ? `<div class="bsk-strip">${sk('260px', 34)}${sk('110px', 34)}</div>${panel(`<span class="bsk-grid-3 bsk-inner">${sk('100%', 64)}${sk('100%', 64)}${sk('100%', 64)}</span><span class="bsk-chart sk"></span>`)}`
        : page === 'network' ? panel(`${title('150px')}${rows(7, 2)}`, 'bsk-flush')
        : `<div class="bsk-grid-2 bsk-even">${panel(`${title('90px')}`, 'bsk-short')}${panel(`${title('90px')}`, 'bsk-short')}</div>${panel(`${title('140px')}${rows(6, 1)}`, 'bsk-flush')}`;
      return `<div class="boot-skeleton" aria-hidden="true">${head({ title:'150px', tabs:3, tools:[32, 92, -118] })}${body}</div>`;
    }
    // Settings: the last page that `page` can be (it is always a key of `titles`).
    return `<div class="boot-skeleton" aria-hidden="true">${head({ title:'100px', tabs:5, tools:[32] })}${panel(`${title('130px')}${rows(3, 1)}`, 'bsk-flush')}${panel(`${title('110px')}${rows(1, 1)}`, 'bsk-flush')}</div>`;
  }
  function sync() {
    mount();
    if (!state) return;
    const list = problems(), box = $('#sidebar-attention');
    if (box) {
      // The project list already shows these (attention panel + tiles); only offer the shortcut elsewhere.
      box.hidden = !list.length || ['overview','websites','games','bots'].includes(page);
      // One line: the most urgent project, then "+N" for the rest (they are listed on Projects).
      const first = [...list].sort((a, b) => danger(b) - danger(a))[0], rest = list.length - 1;
      const html = list.length ? `<div class="nav-label-row"><span>Needs attention</span><b>${list.length}</b></div><div class="attention-line"><button type="button" class="attention-link ${danger(first) ? 'tone-danger' : 'tone-warning'}" data-open-project="${esc(first.id)}" title="${esc(`${first.name}: ${reason(first)}`)}"><i aria-hidden="true"></i><span>${esc(first.name)}</span></button>${rest ? `<button type="button" class="attention-more" data-page="overview" aria-label="${rest} more ${rest === 1 ? 'project needs' : 'projects need'} attention. Show on Projects" title="${esc(list.slice(1).map(s => s.name).join(', '))}">+${rest}</button>` : ''}</div>` : '';
      patchHTML(box, html);
      if (!html) box.innerHTML = '';
    }
    const meters = $('#sidebar-meters');
    if (meters) meters.hidden = page === 'monitor';
    if (meters && !meters.hidden) {
      const sys = state.system || {}, disk = sys.disk, net = sys.network, netKnown = net && net.available !== false && finite(net.received) && finite(net.sent);
      const rows = [
        ['CPU','cpu',sys.cpu,`${percent(sys.cpu)} of the processor in use`],
        ['Memory','memory',share(sys.memoryUsed,sys.memoryTotal),`${bytes(sys.memoryUsed)} of ${bytes(sys.memoryTotal)} in use`],
        disk?.total ? ['Storage','disk',share(disk.total - disk.free,disk.total),`${bytes(disk.free)} free of ${bytes(disk.total)}`] : null,
      ].filter(Boolean);
      patchHTML(meters, `<div class="nav-label-row"><span>This computer</span></div>` + rows.map(([label, glyph, pct, detail]) => `<button type="button" class="side-meter${level(pct)}" data-page="monitor" data-stat="side-${glyph}" aria-label="${label} ${finite(pct) ? Math.round(pct) + '%' : 'unknown'}. ${esc(detail)}. Open monitoring" title="${esc(detail)}"><span class="side-meter-top"><span>${label}</span><strong>${finite(pct) ? Math.round(pct) + '%' : '—'}</strong></span><svg class="meter-bar" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="4" rx="2"/><rect class="meter-fill" width="${Math.max(2, Math.min(100, pct || 0)).toFixed(1)}" height="4" rx="2"/></svg></button>`).join('') + (netKnown ? `<button type="button" class="side-meter is-rate" data-page="monitor" data-stat="side-network" aria-label="Network ${bytes(net.received + net.sent)} per second. Open monitoring" title="↓ ${bytes(net.received)}/s · ↑ ${bytes(net.sent)}/s"><span class="side-meter-top"><span>Network</span><strong>${bytes(net.received + net.sent)}/s</strong></span></button>` : ''));
    }
    tabs();
    if (palette?.open) {
      // Polling can add, drop or reorder rows: keep the highlight on the same command, not on the same position.
      const was = results[active]?.attrs;
      draw();
      const same = was ? results.findIndex(e => e.attrs === was) : -1;
      if (same >= 0 && same !== active) { active = same; mark(); }
    }
  }
  // Page tabs (markup from app.js): tab roles with one tab stop on the selected tab, and a fade on the edge that has more tabs.
  let tabsFor = '';
  const fadeTabs = nav => { const max = nav.scrollWidth - nav.clientWidth; nav.classList.toggle('fade-start', max > 1 && nav.scrollLeft > 1); nav.classList.toggle('fade-end', max > 1 && nav.scrollLeft < max - 1); };
  function tabs() {
    document.querySelectorAll('#main .page-heading .page-tabs').forEach(nav => {
      const list = [...nav.querySelectorAll('.page-tab')], current = list.find(t => t.classList.contains('active')) || list[0];
      nav.setAttribute('role', 'tablist');
      list.forEach(t => { const on = t === current; t.setAttribute('role', 'tab'); t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
      // A newly selected tab that sits past the edge of a narrow strip is scrolled into the strip (not on every poll).
      if (current && tabsFor !== page && nav.scrollWidth > nav.clientWidth) {
        const l = current.getBoundingClientRect().left - nav.getBoundingClientRect().left + nav.scrollLeft, r = l + current.offsetWidth;
        if (l < nav.scrollLeft || r > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = Math.max(0, r - nav.clientWidth + 16);
      }
      fadeTabs(nav);
    });
    tabsFor = page;
  }
  addEventListener('scroll', event => { if (event.target.matches?.('#main .page-tabs')) fadeTabs(event.target); }, true);
  addEventListener('resize', () => document.querySelectorAll('#main .page-tabs').forEach(fadeTabs));

  // ---- Command palette ----
  const pages = [
    ['overview','grid','Projects','Every website, bot and game server','home all'],
    ['websites','globe','Websites','Projects','sites web'],
    ['games','game','Game servers','Projects','minecraft'],
    ['bots','bot','Bots','Projects','discord'],
    ['monitor','activity','Monitoring','CPU, memory and network','resources usage'],
    ['operations','shield','Updates & backups','GitHub updates, backups and restores','deploy'],
    ['domains','network','Domains & DNS','Public access','cloudflare spaceship records'],
    ['network','cloud','Connections','Public access','tunnels routes'],
    ['traffic','activity','Website traffic','Public access','analytics visits'],
    ['settings','settings','Settings','Startup, Stuurhut updates and monitoring','preferences'],
  ];
  const creates = [
    ['data-action="add"','plus','Add project','Website or custom server from a folder or Git'],
    ['data-action="new-game"','game','Create game server','Minecraft Java or SteamCMD'],
    ['data-action="add-bot"','bot','Add bot','From a folder or GitHub'],
    ['data-new-tunnel','cloud','Add tunnel','Cloudflare connector on this computer'],
    ['data-list-view="list"','list','Show projects as a list','List view, one line per project'],
    ['data-list-view="cards"','grid','Show projects as cards','Card view, a tile per project'],
    ['data-tour-start','info','Take the tour','A guided walk through everything Stuurhut can do'],
  ];
  let palette = null, results = [], active = 0, returnFocus = null;
  function build() {
    if (palette) return palette;
    palette = document.createElement('dialog');
    palette.className = 'palette';
    palette.setAttribute('aria-label', 'Search Stuurhut');
    palette.innerHTML = `<div class="palette-search">${icon('search')}<input id="palette-input" type="text" aria-label="Search projects, pages and actions" placeholder="Search projects, pages and actions" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="palette-list" aria-autocomplete="list"></div><div class="palette-list" id="palette-list" role="listbox" aria-label="Results"></div>`;
    document.body.append(palette);
    const input = palette.querySelector('input');
    input.addEventListener('input', () => { active = 0; draw(); });
    input.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); move(event.key === 'ArrowDown' ? 1 : -1); }
      else if (event.key === 'Enter') { event.preventDefault(); palette.querySelector('.palette-item.is-active')?.click(); }
    });
    palette.addEventListener('mousemove', event => {
      const item = event.target.closest('.palette-item'); if (!item || item.classList.contains('is-active')) return;
      active = Number(item.dataset.index); mark();
    });
    // Close first, then let the click bubble on to the existing document handlers.
    palette.addEventListener('click', event => {
      if (event.target === palette) return close();
      if (event.target.closest('[data-page],[data-action],[data-open-project],[data-new-tunnel],[data-haven-settings],[data-list-view],[data-tour-start]')) close(false);
    });
    palette.addEventListener('close', () => { palette.classList.remove('is-open'); if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true }); returnFocus = null; });
    return palette;
  }
  function score(label, extra, q) {
    if (!q) return 1;
    const l = label.toLowerCase(), hay = `${l} ${extra.toLowerCase()}`;
    if (l.startsWith(q)) return 5;
    if (l.split(/[\s\-_.]+/).some(word => word.startsWith(q))) return 4;
    if (l.includes(q)) return 3;
    if (hay.includes(q)) return 2;
    let i = 0; for (const c of l) if (c === q[i]) i++;
    return i === q.length ? 1 : 0;
  }
  function projectEntry(s) {
    const busy = isBusy(s), on = owned(s);
    const inline = s.self ? '' : `<span class="palette-inline"><button type="button" class="icon-button" data-action="logs" data-id="${esc(s.id)}" aria-label="Logs for ${esc(s.name)}" title="Logs" tabindex="-1">${icon('terminal')}</button><button type="button" class="icon-button" data-action="${on ? 'stop' : 'start'}" data-id="${esc(s.id)}" ${busy ? 'disabled' : ''} aria-label="${on ? 'Stop' : 'Start'} ${esc(s.name)}" title="${on ? 'Stop' : 'Start'}" tabindex="-1">${icon(on ? 'stop' : 'play')}</button></span>`;
    return { label: s.name, extra: `${kindOf(s)} ${s.domain || ''} ${s.type || ''}`, attrs: `data-open-project="${esc(s.id)}"`, glyph: glyphOf(s), sub: `${kindOf(s)}${s.domain ? ` · ${s.domain}` : ''}`, state: s, inline };
  }
  function draw() {
    if (!palette || !state) return;
    const q = palette.querySelector('input').value.trim().toLowerCase();
    const rank = list => list.map(e => ({ ...e, score: score(e.label, e.extra || '', q) })).filter(e => e.score > 0).sort((a, b) => b.score - a.score);
    const attention = problems();
    const groups = [];
    if (!q && attention.length) groups.push(['Needs attention', attention.map(projectEntry).map(e => ({ ...e, sub: reason(e.state) }))]);
    const projectList = rank(all().filter(s => q || !attention.includes(s)).map(projectEntry));
    const pageList = rank(pages.map(([key, glyph, label, sub, extra]) => ({ label, sub, extra: `${sub} ${extra}`, glyph, attrs: `data-page="${key}"`, current: key === page })));
    const createList = rank(creates.map(([attrs, glyph, label, sub]) => ({ label, sub, extra: sub, glyph, attrs })));
    if (q) {
      groups.push(['Projects', projectList.slice(0, 8)], ['Pages', pageList], ['Actions', createList]);
      groups.sort((a, b) => (b[1][0]?.score || 0) - (a[1][0]?.score || 0));
    } else groups.push(['Pages', pageList], ['Actions', createList], ['Projects', projectList.slice(0, 6)]);
    results = [];
    const html = groups.filter(([, list]) => list.length).map(([title, list]) => `<div class="palette-group" role="group" aria-label="${title}"><div class="palette-group-title">${title}</div>${list.map(e => {
      const index = results.push(e) - 1, s = e.state;
      const lead = s ? `<span class="palette-state state-${esc(s.state)}${needsAttention(s) ? danger(s) ? ' tone-danger' : ' tone-warning' : ''}" aria-hidden="true"></span>` : '';
      return `<div class="palette-row"><button type="button" class="palette-item" role="option" id="palette-option-${index}" data-index="${index}" aria-selected="false" tabindex="-1" ${e.attrs}>${lead}<span class="palette-glyph">${icon(e.glyph)}</span><span class="palette-text"><strong>${esc(e.label)}</strong><small>${esc(e.sub || '')}</small></span>${e.current ? '<span class="palette-tag">Current</span>' : ''}${s ? `<span class="palette-tag">${esc(stateLabels[s.state] || s.state)}</span>` : ''}</button>${e.inline || ''}</div>`;
    }).join('')}</div>`).join('');
    const box = palette.querySelector('.palette-list');
    box.innerHTML = html || `<div class="palette-empty">No results for “${esc(q)}”</div>`;
    active = Math.min(active, Math.max(0, results.length - 1));
    mark();
  }
  function mark() {
    const input = palette.querySelector('input');
    palette.querySelectorAll('.palette-item').forEach(item => {
      const on = Number(item.dataset.index) === active;
      item.classList.toggle('is-active', on); item.setAttribute('aria-selected', String(on));
      if (on) { input.setAttribute('aria-activedescendant', item.id); item.scrollIntoView({ block: 'nearest' }); }
    });
    if (!results.length) input.removeAttribute('aria-activedescendant');
  }
  function move(step) { if (!results.length) return; active = (active + step + results.length) % results.length; mark(); }
  function open() {
    if (!state) return;
    // From inside a ⋯ menu, focus goes back to its button first, so closing the palette lands there.
    if (menu) closeMenu(menu.contains(document.activeElement));
    build();
    if (palette.open) return palette.querySelector('input').select();
    returnFocus = document.activeElement;
    const input = palette.querySelector('input'); input.value = ''; active = 0; draw();
    palette.showModal(); palette.classList.add('is-open'); input.focus();
  }
  function close(restore = true) { if (!palette?.open) return; if (!restore) returnFocus = null; palette.close(); }

  // ---- Row "more" menu ----
  let menu = null, menuFor = '', menuButton = null;
  function menuItems(s) {
    const id = esc(s.id), game = isGame(s), bot = s.type === 'bot';
    const item = (attrs, glyph, label, cls = '') => `<button type="button" class="row-menu-item${cls}" role="menuitem" tabindex="-1" ${attrs}>${icon(glyph)}<span>${label}</span></button>`;
    const sep = '<div class="row-menu-sep" role="separator"></div>';
    if (s.self) return item(`data-open-project="${id}"`,'grid','Open details') + item('data-haven-settings','shield','Access settings');
    const address = game ? window.HavenGameDomains?.address(s) : s.domain;
    const reach = !bot && address ? game ? item(`data-game-copy="${id}"`,'copy','Copy join address') : `<a class="row-menu-item" role="menuitem" tabindex="-1" href="https://${esc(address)}" target="_blank" rel="noopener noreferrer">${icon('arrow')}<span>Open website</span></a>` : '';
    const busy = s.busy || s.state === 'stopping', pinned = window.HavenProjectUI?.pinned?.(s.id);
    return (owned(s) ? item(`data-action="restart" data-id="${id}" ${busy ? 'disabled' : ''}`,'restart','Restart') : '') +
      item(`data-open-project="${id}"`,'grid','Open details') + reach +
      item(`data-pin-project="${id}"`,'pin',pinned ? 'Unpin from top' : 'Pin to top') +
      item(`data-action="logs" data-id="${id}"`,'terminal','Logs') + sep +
      item(`data-action="edit" data-id="${id}"`,'settings','Startup settings') +
      item(`data-action="ops-config" data-id="${id}"`,'shield','Updates & backups') +
      item(`data-action="config-files" data-id="${id}"`,'folder','Config files') + (window.HavenAdminTools?.menuItem?.(s) || '') +
      (!bot && !address ? item(`data-project-domain-link="${id}"`,'network','Link domain') : '') + sep +
      item(`data-action="delete-service" data-id="${id}"`,'close','Remove from Stuurhut',' is-danger');
  }
  function closeMenu(restore = false) {
    if (!menu) return;
    const button = menuButton?.isConnected ? menuButton : document.querySelector(`[data-row-menu="${CSS.escape(menuFor)}"]`);
    menu.remove(); menu = null; menuFor = ''; menuButton = null; backdrop?.remove(); backdrop = null;
    if (button) { button.setAttribute('aria-expanded', 'false'); if (restore) button.focus({ preventScroll: true }); }
  }
  // `at` places the menu at the pointer (right-click); without it the menu hangs under the ⋯ button.
  let menuAt = 0, backdrop = null;
  function openMenu(button, at = null) {
    const id = button.dataset.rowMenu;
    if (menu && menuFor === id && !at) return closeMenu(true);
    closeMenu();
    const s = all().find(p => p.id === id); if (!s) return;
    menu = document.createElement('div');
    menu.className = 'row-menu'; menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', `${s.name} actions`);
    // Phones: the menu is a sheet at the bottom of the screen, within thumb reach; its head lists the ports the card leaves out.
    const sheet = !at && matchMedia('(max-width: 600px)').matches, ports = sheet ? window.HavenProjectUI?.portList?.(s) : '';
    menu.innerHTML = `<div class="row-menu-title">${esc(s.name)}</div>${ports ? `<div class="row-menu-ports">${icon('network')}<span>Ports: ${esc(ports)}</span></div>` : ''}${menuItems(s)}`;
    if (sheet) {
      menu.classList.add('is-sheet');
      backdrop = Object.assign(document.createElement('div'), { className:'row-menu-backdrop' });
      document.body.append(backdrop);
    }
    document.body.append(menu);
    const r = at ? { top: at.y, bottom: at.y, right: at.x + menu.offsetWidth } : button.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight, gap = at ? 2 : 6;
    let top = r.bottom + gap; if (top + h > innerHeight - 8) top = Math.max(8, r.top - h - gap);
    // Right-aligned to the button, unless that would cover the sidebar: then it opens to the right of the button.
    const edge = sidebarEdge();
    const left = r.right - w < edge ? (at ? at.x : r.left) : r.right - w;
    if (!sheet) {
      menu.style.left = `${Math.round(Math.min(innerWidth - w - 8, Math.max(8, left)))}px`;
      menu.style.top = `${Math.round(top)}px`;
      menu.dataset.side = top < r.top ? 'top' : 'bottom';
    }
    menuFor = id; menuButton = button; menuAt = performance.now();
    button.setAttribute('aria-expanded', 'true');
    menu.querySelector('.row-menu-item:not([disabled])')?.focus({ preventScroll: true });
  }
  function menuKeys(event) {
    const items = [...menu.querySelectorAll('.row-menu-item:not([disabled])')], cur = items.indexOf(document.activeElement);
    // The arrows stop at the first and last item: ↑ on Restart never lands on "Remove from Stuurhut".
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); items[Math.max(0, Math.min(items.length - 1, cur + (event.key === 'ArrowDown' ? 1 : -1)))]?.focus(); }
    else if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); items[event.key === 'Home' ? 0 : items.length - 1]?.focus(); }
    else if (event.key === 'Tab') { event.preventDefault(); closeMenu(true); }
  }

  document.addEventListener('click', event => {
    if (event.target.closest('[data-quick-open]')) { event.preventDefault(); return open(); }
    const more = event.target.closest('[data-row-menu]');
    if (more) { event.preventDefault(); return openMenu(more); }
    if (!menu) return;
    // Let the item's own handler run on this click, then close.
    if (event.target.closest('.row-menu-item')) requestAnimationFrame(() => closeMenu());
    else if (!event.target.closest('.row-menu')) closeMenu();
  });
  // Right-click on a project opens the same menu as its ⋯ button. Links, text fields and selected text keep the browser menu.
  document.addEventListener('contextmenu', event => {
    const t = event.target;
    if (!t.closest || t.closest('a[href], input, textarea, select, [contenteditable], .row-menu') || String(getSelection?.() || '').trim()) return;
    const card = t.closest('[data-card-id]'), button = card?.querySelector(`[data-row-menu="${CSS.escape(card.dataset.cardId)}"]`) || card?.querySelector('[data-row-menu]');
    if (!button) return;
    event.preventDefault();
    openMenu(button, { x: event.clientX, y: event.clientY });
  });
  document.addEventListener('keydown', event => {
    // ⌘K / Ctrl K wins over an open ⋯ menu: open() closes the menu first.
    if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
      if ($('#modal')?.open) return;
      event.preventDefault(); return palette?.open ? close() : open();
    }
    if (menu && event.key === 'Escape') { event.preventDefault(); return closeMenu(true); }
    if (menu && menu.contains(document.activeElement)) return menuKeys(event);
    if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey && !typing(event.target) && !$('#modal')?.open && !palette?.open) { event.preventDefault(); open(); }
  });
  addEventListener('resize', () => closeMenu());
  // Opening the menu can itself nudge the page (focus, smooth scroll ending); only a later scroll closes it.
  addEventListener('scroll', event => { if (menu && !menu.contains(event.target) && performance.now() - menuAt > 150) closeMenu(); }, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  return { sync };
})();
// Keyboard layer: every menu, list and tab row works with the arrow keys, Enter and Esc.
// Keys are never printed in the UI; the ? button next to the page search explains the page and its shortcuts.
(() => {
  const fine = matchMedia('(pointer: fine)');
  const topLayer = typeof HTMLElement.prototype.showPopover === 'function';
  const visible = el => !!(el && el.getClientRects().length);
  const listPages = ['overview','websites','games','bots'];
  const onProject = () => !!document.querySelector('#main [data-project-page]');
  const fire = attrs => { const b = document.createElement('button'); b.type = 'button'; b.hidden = true; for (const [k, v] of Object.entries(attrs)) b.setAttribute(k, v); document.body.append(b); b.click(); b.remove(); };

  // ---- One floating layer at a time: select menus and the help card ----
  let pop = null, anchor = null, kind = '';
  function place(el, at, align) {
    const r = at.getBoundingClientRect(), w = el.offsetWidth;
    // The help card scrolls inside the larger of the spaces above and below its button instead of running off screen.
    if (el.classList.contains('help-card')) el.style.setProperty('max-height', `${Math.max(160, Math.min(560, Math.max(innerHeight - r.bottom, r.top) - 14))}px`);
    const h = el.offsetHeight;
    let top = r.bottom + 6; if (top + h > innerHeight - 8) top = Math.max(8, r.top - h - 6);
    // End-aligned cards flip to start at the button when the end alignment would run into the sidebar or off the left edge.
    const edge = sidebarEdge();
    const left = align === 'end' && r.right - w >= edge ? r.right - w : align === 'end' && r.left + w <= innerWidth - 8 ? r.left : align === 'end' ? r.right - w : r.left;
    el.style.left = `${Math.round(Math.min(innerWidth - w - 8, Math.max(8, left)))}px`;
    el.style.top = `${Math.round(top)}px`;
    el.dataset.side = top < r.top ? 'top' : 'bottom';
  }
  function show(el, at, type, align = 'start') {
    closePop();
    if (topLayer) el.setAttribute('popover', 'manual');
    document.body.append(el);
    if (topLayer) el.showPopover();
    pop = el; anchor = at; kind = type;
    at.setAttribute('aria-expanded', 'true');
    place(el, at, align);
  }
  function closePop(restore = false) {
    if (!pop) return;
    const at = anchor;
    pop.remove(); pop = null; anchor = null; kind = '';
    if (at?.isConnected) { at.setAttribute('aria-expanded', 'false'); if (restore) at.focus({ preventScroll: true }); }
  }

  // ---- Lists: arrows, Home/End and type-to-jump ----
  let typed = '', typedAt = 0;
  function listKeys(event, items) {
    items = items.filter(i => !i.disabled && visible(i));
    if (!items.length) return false;
    const cur = items.indexOf(document.activeElement), to = i => { items[(i + items.length) % items.length].focus(); return true; };
    if (event.key === 'ArrowDown') return to(cur + 1);
    if (event.key === 'ArrowUp') return to(cur < 0 ? -1 : cur - 1);
    if (event.key === 'Home') return to(0);
    if (event.key === 'End') return to(-1);
    if (event.key.length === 1 && /\S/.test(event.key) && !event.metaKey && !event.ctrlKey) {
      typed = Date.now() - typedAt > 700 ? event.key.toLowerCase() : typed + event.key.toLowerCase(); typedAt = Date.now();
      const hit = items.findIndex(i => i.textContent.trim().toLowerCase().startsWith(typed));
      return hit >= 0 ? to(hit) : true;
    }
    return false;
  }

  // ---- Native selects open a menu in the same style (mouse and keyboard; touch keeps the system picker) ----
  const eligible = el => el instanceof HTMLSelectElement && !el.multiple && el.size <= 1 && !el.disabled;
  function openSelect(sel) {
    if (pop && anchor === sel) return closePop(true);
    const menu = document.createElement('div');
    menu.className = 'row-menu select-menu'; menu.setAttribute('role', 'listbox');
    menu.setAttribute('aria-label', sel.getAttribute('aria-label') || sel.labels?.[0]?.textContent.trim() || 'Options');
    const option = o => o.hidden ? '' : `<button type="button" class="row-menu-item${o.selected ? ' is-selected' : ''}" role="option" tabindex="-1" aria-selected="${o.selected}" data-index="${o.index}" ${o.disabled ? 'disabled' : ''}><span>${esc(o.textContent.trim() || o.value)}</span>${o.selected ? icon('check') : ''}</button>`;
    menu.innerHTML = [...sel.children].map(c => c.tagName === 'OPTGROUP' ? `<div class="row-menu-title">${esc(c.label)}</div>${[...c.children].map(option).join('')}` : c.tagName === 'OPTION' ? option(c) : '').join('');
    menu.style.minWidth = `${Math.max(180, sel.offsetWidth)}px`;
    menu.addEventListener('click', event => { const item = event.target.closest('.row-menu-item'); if (item && !item.disabled) choose(item); });
    show(menu, sel, 'select');
    const first = menu.querySelector('.is-selected:not([disabled])') || menu.querySelector('.row-menu-item:not([disabled])');
    first?.focus({ preventScroll: true }); first?.scrollIntoView({ block: 'nearest' });
  }
  function choose(item) {
    const sel = anchor, index = Number(item.dataset.index);
    closePop(true);
    if (!sel || sel.selectedIndex === index) return;
    sel.selectedIndex = index;
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // ---- Help card: what this page does + the shortcuts that work here ----
  const about = {
    overview: ['Projects', 'Every website, game server and bot on this computer. Green is running, grey is off, red or orange needs attention. Open a project for its console, usage and settings.'],
    websites: ['Websites', 'The websites on this computer, with their public address and port.'],
    games: ['Game servers', 'Minecraft and SteamCMD servers, with their join address and the players online.'],
    bots: ['Bots', 'Discord bots and other background programs. They connect out, so they need no public address.'],
    monitor: ['Monitoring', 'Live CPU, memory and network use of this computer, and 24-hour uptime for every project.'],
    operations: ['Updates & backups', 'Code updates from GitHub and data backups for your projects, with restores.'],
    domains: ['Domains & DNS', 'Your domains and their DNS records at Cloudflare or Spaceship, and the tunnels behind them.'],
    network: ['Connections', 'Which public address connects to each website on this computer.'],
    traffic: ['Website traffic', 'Requests, visits and bandwidth reported by Cloudflare over the last 24 hours.'],
    settings: ['Settings', 'Startup, Stuurhut updates, monitoring and alerts. Each project has its own settings on its page.'],
    project: ['This project', 'Status, console and usage of one project. The tabs hold its updates, backups and startup settings.'],
  };
  const goKeys = [['p','overview','Projects'],['w','websites','Websites'],['g','games','Game servers'],['b','bots','Bots'],['m','monitor','Monitoring'],['u','operations','Updates & backups'],['d','domains','Domains & DNS'],['c','network','Connections'],['t','traffic','Website traffic'],['s','settings','Settings']];
  const keys = list => `<span class="help-keys">${list.map(k => ['then','or','to'].includes(k) ? `<i>${k}</i>` : `<kbd>${esc(k)}</kbd>`).join('')}</span>`;
  const row = (label, list) => `<div class="help-row"><span>${label}</span>${keys(list)}</div>`;
  const group = (title, rows) => rows.length ? `<section class="help-group"><div class="help-group-title">${title}</div>${rows.join('')}</section>` : '';
  function helpHTML() {
    const where = onProject() ? 'project' : page, [title, text] = about[where] || [titles[page] || 'Stuurhut', ''];
    const tabs = document.querySelectorAll('#main .page-tabs .page-tab, #main [data-settings-tab]').length;
    const here = [];
    if (listPages.includes(page) && !onProject()) {
      const cards = !!document.querySelector('#main .row-list:not(.is-table)');
      here.push(row('Move between projects', cards ? ['↑','↓','←','→'] : ['↑','↓']), row('Open the selected project', ['Enter']), row('Logs of the selected project', ['L']), row('Pin the selected project to the top', ['P']), row('More actions for the selected project', ['.']), row('Filter projects on this page', ['F']));
      if (document.querySelector('#main .view-toggle')) here.push(row(cards ? 'Show as a list' : 'Show as cards', ['V']), row('Sort projects', ['S']));
      if (document.querySelector('#main .heading-tools .button.primary')) here.push(row('Add', ['N']));
      if (document.querySelector('#main [data-attention-filter]')) here.push(row('Show only what needs attention', ['A']));
    }
    if (onProject()) here.push(row('Back to the list', ['Backspace']));
    if (tabs > 1) here.push(row('Switch tab', ['1', 'to', String(Math.min(tabs, 9))]), row('Previous or next tab', ['←','→']));
    const everywhere = [row('Move between buttons, fields and the sidebar', ['↑','↓','←','→']), row('Open a dropdown', ['Enter']), row('Search everything', [mac ? '⌘' : 'Ctrl', 'K', 'or', '/']), row('This help', ['?'])];
    const menus = [row('Move', ['↑','↓']), row('Choose', ['Enter']), row('Jump to an option', ['A–Z']), row('Close', ['Esc'])];
    const go = goKeys.map(([k,, label]) => row(label, ['G', 'then', k.toUpperCase()]));
    const shortcuts = fine.matches ? group('On this page', here) + group('Everywhere', everywhere) + group('Menus and lists', menus) + group('Go to', go) : '';
    const tourButton = `<button type="button" class="help-tour" data-tour-start>${icon('info')}<span><strong>Take the tour</strong><small>A guided walk through everything Stuurhut can do</small></span>${icon('chevron')}</button>`;
    return `${tourButton}<header class="help-head"><h2 id="help-title">${esc(title)}</h2><p>${esc(text)}</p></header>${shortcuts}`;
  }
  function toggleHelp(at) {
    if (pop && kind === 'help') return closePop(true);
    at = at || [...document.querySelectorAll('#main [data-page-help]')].find(visible);
    if (!at) return;
    const card = document.createElement('div');
    card.className = 'help-card'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-labelledby', 'help-title'); card.tabIndex = -1;
    card.innerHTML = helpHTML();
    show(card, at, 'help', 'end');
    (card.querySelector('[data-tour-start]') || card).focus({ preventScroll: true });
  }

  // ---- Guided tour: started from the help card. A spotlight moves over each part of the site with a short explanation. ----
  // A shield covers the page while it runs, so nothing is started, stopped or changed along the way.
  let tour = null;
  function tourSteps(id) {
    const project = id ? `#/project/${encodeURIComponent(id)}` : '';
    const row = '#services-body :is(.project-trow,.project-row):not(.is-self)';
    const steps = [
      { title:'Welcome to Stuurhut', text:'Stuurhut runs the websites, game servers and bots on this computer and keeps them online. This tour shows what every part does. Nothing is started, stopped or changed along the way.' },
      { at:'#/overview', sel:'.sidebar .nav-item', title:'Five areas', text:'Projects, Monitoring, Updates & backups, Public access and Settings. Every part of Stuurhut is one step away from here.' },
      { at:'#/overview', sel:['#services-body .row-group:first-child .row-group-head', '#services-body .row-group:first-child .row-list > :nth-child(-n+5)'], fit:true, title:'Your projects', text:'Every website, game server and bot on this computer, grouped by kind. A row shows whether the project is running and where to reach it. Choose a row to open the project.' },
      { at:'#/overview', sel:'#main .page-heading .page-tabs', title:'One kind at a time', text:'These tabs show only the websites, only the game servers or only the bots. The number is how many of each you have.' },
      { at:'#/overview', sel:`${row} .row-actions`, one:true, title:'Start, stop and more', text:'Start or stop a project with one button. The ⋯ menu holds the rest: restart, logs, pin to the top, open the website or copy the join address, startup settings and config files.' },
      { at:'#/overview', sel:'#main .attention-panel', optional:true, title:'Needs attention', text:'Projects that crashed, are unhealthy or stopped unexpectedly are listed here with the reason, next to buttons for the logs and a restart.' },
      { at:'#/overview', sel:['#main .heading-tools .search-field', '#main .heading-tools .sort-field', '#main .heading-tools .view-toggle'], title:'Filter, sort and view', text:'Type to filter the projects, sort them by status, name, CPU or memory, and switch between the list and cards.' },
      { at:'#/overview', sel:'#main .heading-tools [data-adm-select]', optional:true, title:'Several projects at once', text:'Select lets you tick several projects and start, restart or stop them together, or put them in maintenance mode.' },
      { at:'#/overview', sel:'#main .heading-tools [data-action="add"]', optional:true, title:'Add a project', text:'Add an existing project from a folder or Git, host a bot, or set up a new Minecraft or SteamCMD game server. New projects stay stopped until you choose Start.' },
    ];
    if (project) steps.push(
      { at:project, sel:'#main .bento-hero', title:'Inside a project', text:'Every project has its own page. The top shows its state and address, with buttons to stop, restart, read the logs and open its settings. Maintenance mode mutes its alerts while you work on it.' },
      { at:project, sel:'#main .bento-health', optional:true, title:'Status', text:'How long the project has been up, and the state of each process behind it.' },
      { at:project, sel:'#main .bento-console', optional:true, title:'Logs', text:'The latest output of the project. Open logs shows the full, live console.' },
      { at:project, sel:['#main .bento-metric', '#main .bento-history'], fit:true, optional:true, title:'Usage', text:'CPU, memory, storage and network use of this project alone, with a chart of its recent activity.' },
      { at:project, sel:'#main .bento-ports', optional:true, title:'Addresses & ports', text:'The public address and the local port the project listens on. Change the port here, or check that the firewall lets visitors through.' },
      { at:`${project}/maintenance`, sel:['#main .bento-updates', '#main .bento-backups'], optional:true, title:'Updates & backups of a project', text:'Update the project from its GitHub branch, automatically or by hand, and back up its data so it can be restored later.' },
      { at:`${project}/settings`, sel:['#main .bento-behavior', '#main .bento-settings'], optional:true, title:'Project settings', text:'Choose whether the project starts with Stuurhut, restarts after a crash and updates itself. These save instantly. Startup settings, config files and removing the project are here too.' },
    );
    steps.push(
      { at:'#/monitor', sel:'#main .hero-lower', title:'Monitoring', text:'Live CPU, memory and network use of this computer, with the history next to it. Pick what the charts show at the top.' },
      { at:'#/monitor', sel:'#main .overview-uptime', optional:true, title:'Uptime', text:'The last 24 hours per project: when it was online, degraded, in error or stopped.' },
      { at:'#/operations', sel:'#main .maintenance-list', title:'Updates & backups', text:'One place for all projects: code updates from GitHub, data backups, and restore & recovery. Open a project in the list for the details.' },
      { at:'#/operations', sel:['#main .maintenance-haven', '#main .maintenance-tasks'], optional:true, title:'Stuurhut itself', text:'Updates for Stuurhut, and the updates, backups and restores that ran recently.' },
      { at:'#/domains', sel:'#main .page-heading .page-tabs', title:'Public access', text:'Three tabs: your domains and DNS, the connections to your websites, and the traffic they get.' },
      { at:'#/domains', sel:['#main .provider-grid', '#adm-expiry'], optional:true, title:'Providers and expiry', text:'Connect Cloudflare or Spaceship to manage DNS from here. Stuurhut warns you before an SSL certificate or a domain expires.' },
      { at:'#/domains', sel:'#main .domain-inventory', optional:true, title:'Your domains', text:'Every domain with its DNS status, renewal date and nameservers.' },
      { at:'#/network', sel:'#main > section.panel', title:'Connections', text:'Which public address leads to which local port, for every website. A Cloudflare tunnel makes a website reachable without opening ports on your router.' },
      { at:'#/traffic', sel:'#main .traffic-stats', title:'Website traffic', text:'Requests, visits and bandwidth as reported by Cloudflare, with a chart and the numbers per domain below.' },
      { at:'#/settings', sel:'#main .settings-tabs', title:'Settings', text:'Startup & app, Stuurhut updates, notifications, monitoring with Discord or webhook alerts, and advanced options such as a password for this dashboard.' },
      { sel:'[data-adm-bell]', optional:true, title:'Notifications', text:'The bell collects alerts, such as a crashed project or a domain that is about to expire, and keeps an activity log.' },
      { sel:'[data-quick-open]', optional:true, title:'Search everything', text:'Jump straight to any project, page or action by typing its name.' },
      { at:'home', sel:'#main [data-page-help]', title:'That was the tour', text:'The ? button explains the page you are on and lists its keyboard shortcuts. The tour can be taken again from there at any time.' },
    );
    return steps;
  }
  function startTour() {
    if (tour || !state || $('#modal')?.open) return;
    closePop();
    const home = parseRoute() ? location.hash : currentRoute();
    const all = state.services || [];
    const steps = tourSteps((all.find(s => s.state === 'running' && s.type === 'website') || all.find(s => s.state === 'running') || all[0])?.id);
    const root = document.createElement('div');
    root.className = 'tour';
    root.innerHTML = `<div class="tour-spot is-none" aria-hidden="true"></div><div class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text" tabindex="-1"><header class="tour-head"><span class="tour-count"></span><button type="button" class="icon-button tour-close" data-tour="close" aria-label="Close the tour">${icon('close')}</button></header><div aria-live="polite"><h2 id="tour-title"></h2><p id="tour-text"></p></div><div class="tour-progress" aria-hidden="true"><span></span></div><footer class="tour-foot"><button type="button" class="text-button tour-skip" data-tour="close">Skip tour</button><span class="tour-nav"><button type="button" class="button" data-tour="back">Back</button><button type="button" class="button primary" data-tour="next">Next</button></span></footer></div>`;
    if (topLayer) root.setAttribute('popover', 'manual');
    document.body.append(root);
    if (topLayer) root.showPopover();
    const spot = root.querySelector('.tour-spot'), card = root.querySelector('.tour-card');
    const part = sel => root.querySelector(sel);
    let index = 0, busy = false;

    // The parts a step points at. `one` keeps the first; `fit` drops parts from the end until the card fits under them.
    const targets = step => {
      const els = [].concat(step.sel || []).flatMap(sel => [...document.querySelectorAll(sel)].filter(el => visible(el) && !root.contains(el)));
      if (step.one) return els.slice(0, 1);
      if (!step.fit) return els;
      const room = innerHeight - 24 - safeArea().top - card.offsetHeight - 18;
      const height = () => { const r = union(els); return r.bottom - r.top; };
      while (els.length > 1 && height() > room) els.pop();
      return els;
    };
    const union = els => {
      const rects = els.map(el => el.getBoundingClientRect());
      const left = Math.min(...rects.map(r => r.left)), top = Math.min(...rects.map(r => r.top));
      return { left, top, right: Math.max(...rects.map(r => r.right)), bottom: Math.max(...rects.map(r => r.bottom)) };
    };
    // The bars that stay on screen (top bar, phone tab bar) are not part of the area a target is scrolled into.
    const safeArea = () => {
      let top = 0, bottom = innerHeight;
      for (const el of document.querySelectorAll('.sidebar, .topbar, .sidebar nav')) {
        const r = el.getBoundingClientRect();
        if (r.width < innerWidth * .6 || r.height > 120) continue;
        if (r.top <= 1) top = Math.max(top, r.bottom); else if (r.bottom >= innerHeight - 1) bottom = Math.min(bottom, r.top);
      }
      return { top, bottom };
    };
    const pinned = els => els.some(el => el.closest('.sidebar, .topbar'));
    const scrollerOf = el => {
      for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) return p;
      }
      return document.scrollingElement;
    };
    // Scrolls the part into view with room for the card under it; a part taller than the screen starts at the top.
    const bringIntoView = els => {
      if (pinned(els)) return;
      const r = union(els), safe = safeArea(), height = r.bottom - r.top, w = card.offsetWidth, h = card.offsetHeight + 18;
      const top = safe.top + 12, floor = innerHeight - 12, inView = r.top >= top && r.bottom <= safe.bottom - 12;
      if (inView && (r.bottom + h <= floor || r.top - h >= 12 || r.right + 18 + w <= innerWidth - 12 || r.left - 18 - w >= 12)) return;
      const both = floor - top - height - h;
      const wanted = both >= 0 ? Math.min(top + both / 2, safe.bottom - 12 - height) : height <= safe.bottom - 12 - top ? top + (safe.bottom - 12 - top - height) / 2 : top + 4;
      scrollerOf(els[0]).scrollTop += r.top - wanted;
    };
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    function layout() {
      if (busy) return;
      const step = steps[index], els = targets(step);
      const w = card.offsetWidth, h = card.offsetHeight, edge = 12, gap = 12;
      let box, left, top;
      if (!els.length) {
        box = { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
        left = (innerWidth - w) / 2; top = (innerHeight - h) / 2;
      } else {
        const r = union(els), safe = pinned(els) ? { top: 0, bottom: innerHeight } : safeArea(), pad = 6;
        const l = clamp(r.left - pad, 4, innerWidth - 4), t = clamp(r.top - pad, safe.top + 4, safe.bottom - 4);
        const rr = clamp(r.right + pad, 4, innerWidth - 4), b = clamp(r.bottom + pad, safe.top + 4, safe.bottom - 4);
        box = { left: l, top: t, width: Math.max(0, rr - l), height: Math.max(0, b - t) };
        const alongX = clamp(box.width > w ? l : l + box.width / 2 - w / 2, edge, innerWidth - w - edge);
        const alongY = clamp(t, edge, innerHeight - h - edge);
        if (b + gap + h <= innerHeight - edge) { left = alongX; top = b + gap; }
        else if (t - gap - h >= edge) { left = alongX; top = t - gap - h; }
        else if (rr + gap + w <= innerWidth - edge) { left = rr + gap; top = alongY; }
        else if (l - gap - w >= edge) { left = l - gap - w; top = alongY; }
        else { left = clamp(rr - w - 16, edge, innerWidth - w - edge); top = clamp(b - h - 16, edge, innerHeight - h - edge); }
      }
      spot.classList.toggle('is-none', !els.length);
      Object.assign(spot.style, { left: `${Math.round(box.left)}px`, top: `${Math.round(box.top)}px`, width: `${Math.round(box.width)}px`, height: `${Math.round(box.height)}px` });
      Object.assign(card.style, { left: `${Math.round(left)}px`, top: `${Math.round(top)}px` });
    }
    function fill() {
      const step = steps[index], last = index === steps.length - 1;
      part('.tour-count').textContent = `${index + 1} of ${steps.length}`;
      part('#tour-title').textContent = step.title;
      part('#tour-text').textContent = step.text;
      part('.tour-progress > span').style.width = `${(index + 1) / steps.length * 100}%`;
      part('[data-tour="next"]').textContent = last ? 'Done' : 'Next';
      part('.tour-skip').hidden = last;
      const back = part('[data-tour="back"]');
      if (index === 0 && document.activeElement === back) card.focus({ preventScroll: true });
      back.hidden = index === 0;
    }
    // Opens the page a step belongs to, waits until its part is on screen, then moves the spotlight there.
    // A part that is optional and not on this screen size or in this setup is skipped.
    async function go(to, dir = 1) {
      if (busy || to < 0) return;
      if (to >= steps.length) return end();
      const step = steps[to], route = step.at === 'home' ? home : step.at, moved = !!route && location.hash !== route;
      if (moved) { try { history.replaceState(history.state, '', route); } catch {} applyRoute(); }
      let els = step.sel ? targets(step) : [];
      if (step.sel && !els.length && (moved || !step.optional)) {
        busy = true;
        for (let tries = step.optional ? 8 : 25; tries && !els.length; tries--) {
          await new Promise(done => setTimeout(done, 80));
          if (!tour) return;
          els = targets(step);
        }
        busy = false;
      }
      if (step.sel && !els.length && step.optional) return go(to + dir, dir);
      index = to;
      fill();
      if (els.length) bringIntoView(els);
      layout();
      requestAnimationFrame(() => root.classList.add('is-ready'));
    }
    function end() {
      if (!tour) return;
      tour = null;
      clearInterval(timer);
      removeEventListener('keydown', onKey, true);
      removeEventListener('resize', layout);
      removeEventListener('scroll', layout, true);
      root.remove();
      if (location.hash !== home) { try { history.replaceState(history.state, '', home); } catch {} applyRoute(); }
      [...document.querySelectorAll('#main [data-page-help]')].find(visible)?.focus({ preventScroll: true });
    }
    // The tour owns the keyboard while it is open: the page shortcuts stay off.
    function onKey(event) {
      event.stopPropagation();
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key;
      if (key === 'Escape') { event.preventDefault(); return end(); }
      if (key === 'ArrowRight') { event.preventDefault(); return go(index + 1, 1); }
      if (key === 'ArrowLeft') { event.preventDefault(); return go(index - 1, -1); }
      if (key === 'Enter' && !document.activeElement?.closest?.('.tour-card button')) { event.preventDefault(); return go(index + 1, 1); }
      if (key === 'Tab') {
        const stops = [...card.querySelectorAll('button')].filter(visible), at = stops.indexOf(document.activeElement);
        event.preventDefault();
        (at < 0 ? stops[event.shiftKey ? stops.length - 1 : 0] : stops[(at + (event.shiftKey ? -1 : 1) + stops.length) % stops.length])?.focus();
      }
    }
    root.addEventListener('click', event => {
      const act = event.target.closest('[data-tour]')?.dataset.tour;
      if (act === 'close') end(); else if (act === 'next') go(index + 1, 1); else if (act === 'back') go(index - 1, -1);
    });
    addEventListener('keydown', onKey, true);
    addEventListener('resize', layout);
    addEventListener('scroll', layout, true);
    // The page refreshes itself underneath, so the spotlight keeps following the part it explains.
    const timer = setInterval(layout, 300);
    tour = { end };
    fill(); layout();
    card.focus({ preventScroll: true });
    go(0);
  }

  // ---- Project tiles: arrows move by position on screen, j/k in reading order ----
  const tiles = () => [...document.querySelectorAll('#main .row-list :is(.project-row, .project-trow)')].filter(visible).map(t => [t, t.getBoundingClientRect()]).sort(([, a], [, b]) => Math.abs(a.top - b.top) > 12 ? a.top - b.top : a.left - b.left).map(([t]) => t);
  const focusTile = t => { if (!t) return; const b = t.querySelector('.row-name'); b?.focus({ preventScroll: true }); t.scrollIntoView({ block: 'nearest' }); };
  function nextTile(from, key) {
    const a = from.getBoundingClientRect(), ax = a.left + a.width / 2;
    let best = null, bestD = Infinity;
    for (const t of tiles()) {
      if (t === from) continue;
      const b = t.getBoundingClientRect(), dx = b.left + b.width / 2 - ax, dy = b.top - a.top, sameRow = Math.abs(dy) < 12;
      const ok = key === 'ArrowRight' ? sameRow && dx > 4 : key === 'ArrowLeft' ? sameRow && dx < -4 : key === 'ArrowDown' ? dy >= 12 : dy <= -12;
      if (!ok) continue;
      const d = sameRow ? Math.abs(dx) : Math.abs(dy) * 10 + Math.abs(dx);
      if (d < bestD) { bestD = d; best = t; }
    }
    return best;
  }

  // ---- Everything else: arrows move focus to the nearest control in that direction ----
  const focusables = 'a[href], button:not([disabled]), input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
  // Arrows only stop on buttons, fields and cards; plain text links (logo, addresses, links in prose) are skipped.
  const textOnly = 'a.brand, .row-address-link, a[href]:not(.button):not(.nav-item):not(.row-menu-item):not(.palette-item):is(p a, small a, li a, td a, .fine-print a)';
  const reachable = el => visible(el) && !el.matches('.skip-link') && !el.matches(textOnly) && !el.closest('[hidden], [inert], .row-menu, .help-card, dialog:not([open])') && (!el.closest('details:not([open])') || el.matches('details > summary')) && getComputedStyle(el).visibility !== 'hidden';
  const scope = () => $('#modal')?.open ? $('#modal') : document;
  const landOn = el => { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); return true; };
  // Arrow keys that a control needs for itself (caret, radio group, scroll box) stay with that control.
  function ownsArrow(el, key) {
    if (el.matches?.('input[type=radio], input[type=range], [role=slider], [role=listbox], [role=listbox] *, [role=menu], [role=menu] *, #resource-focus-dropdown *')) return true;
    if (el.matches?.('[data-settings-tab]') && (key === 'ArrowLeft' || key === 'ArrowRight')) return true;
    if (el.tagName === 'SELECT') return !eligible(el);
    if (el.matches?.('#console-command, [role=combobox], input[type=number]') && (key === 'ArrowUp' || key === 'ArrowDown')) return true;
    // One-line text fields: up/down leave the field, left/right only once the caret is at that edge.
    if (el.tagName === 'INPUT' && !el.matches('[type=checkbox], [type=button], [type=submit], [type=reset], [type=file], [type=color]')) {
      if (key === 'ArrowUp' || key === 'ArrowDown') return false;
      let start, end; try { start = el.selectionStart; end = el.selectionEnd; } catch { return true; }
      if (start == null || start !== end) return true;
      return key === 'ArrowLeft' ? start > 0 : start < el.value.length;
    }
    if (typing(el) && !el.matches('input')) return true;
    const vertical = key === 'ArrowUp' || key === 'ArrowDown', box = el.matches?.('pre, .table-scroll, [tabindex="0"]') && getComputedStyle(el).overflow !== 'visible';
    if (!box) return false;
    if (vertical && el.scrollHeight > el.clientHeight + 1) return !(key === 'ArrowUp' ? el.scrollTop <= 0 : el.scrollTop + el.clientHeight >= el.scrollHeight - 1);
    if (!vertical && el.scrollWidth > el.clientWidth + 1) return !(key === 'ArrowLeft' ? el.scrollLeft <= 0 : el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
    return false;
  }
  function nearest(from, key, root) {
    const a = from.getBoundingClientRect(), down = key === 'ArrowDown', up = key === 'ArrowUp', right = key === 'ArrowRight', left = key === 'ArrowLeft';
    let best = null, bestD = Infinity;
    for (const el of root.querySelectorAll(focusables)) {
      if (el === from || from.contains(el) || el.contains(from) || !reachable(el)) continue;
      const b = el.getBoundingClientRect();
      if (!b.width && !b.height) continue;
      const gap = down ? b.top - a.bottom : up ? a.top - b.bottom : right ? b.left - a.right : a.left - b.right;
      const ahead = down ? b.top + b.height / 2 > a.top + a.height / 2 + 2 : up ? b.top + b.height / 2 < a.top + a.height / 2 - 2 : right ? b.left + b.width / 2 > a.left + a.width / 2 + 2 : b.left + b.width / 2 < a.left + a.width / 2 - 2;
      if (!ahead || gap < -Math.min(a.height, a.width, 8)) continue;
      const side = up || down ? Math.max(0, b.left - a.right, a.left - b.right) : Math.max(0, b.top - a.bottom, a.top - b.bottom);
      const center = up || down ? Math.abs(b.left + b.width / 2 - (a.left + a.width / 2)) : Math.abs(b.top + b.height / 2 - (a.top + a.height / 2));
      const d = Math.max(0, gap) + center * .05 + (side > 0 ? 1e5 + side * 4 : 0); // same row / column first
      if (d < bestD) { bestD = d; best = el; }
    }
    return best;
  }
  // Where you last were on the page; found again by its label when a refresh redrew it.
  let lastEl = null, lastLabel = '';
  document.addEventListener('focusin', event => { if (event.target.closest?.('#main')) { lastEl = event.target; lastLabel = lastEl.getAttribute('aria-label') || ''; } });
  const lastMainEl = () => { if (lastEl?.isConnected && reachable(lastEl)) return lastEl; const again = lastLabel && [...document.querySelectorAll('#main [aria-label]')].find(el => el.getAttribute('aria-label') === lastLabel && reachable(el)); return again || null; };
  const firstInMain = () => (listPages.includes(page) && !onProject() && tiles()[0]?.querySelector('.row-name')) || [...document.querySelectorAll(`#main ${focusables.split(', ').join(', #main ')}`)].find(reachable);
  function move(event, from, key) {
    const root = scope();
    if (root === document && from.closest?.('.sidebar')) {
      // From the sidebar, the arrow that points at the page goes back to where you were on it.
      const target = lastMainEl() || firstInMain();
      const toward = innerWidth >= 1000 ? 'ArrowRight' : innerWidth <= 600 ? 'ArrowUp' : 'ArrowDown';
      if (key === toward && target) { event.preventDefault(); return landOn(target); }
    }
    let next = nearest(from, key, root);
    // Into the sidebar: land on the page you are on, not on whatever happens to be closest.
    if (next?.closest('.sidebar') && !from.closest?.('.sidebar')) next = document.querySelector('.sidebar .nav-item.active') || next;
    if (!next) { if (from.tagName === 'SELECT') event.preventDefault(); return false; }
    event.preventDefault(); return landOn(next);
  }
  // ---- Wiring ----
  document.addEventListener('mousedown', event => {
    const sel = event.target.closest?.('select');
    if (sel && eligible(sel) && event.button === 0 && fine.matches) { event.preventDefault(); sel.focus({ preventScroll: true }); return openSelect(sel); }
    if (pop && !pop.contains(event.target) && !anchor?.contains(event.target)) closePop();
  }, true);
  document.addEventListener('click', event => {
    const help = event.target.closest('[data-page-help]');
    if (help) { event.preventDefault(); toggleHelp(help); }
    if (event.target.closest('[data-tour-start]')) { event.preventDefault(); closePop(); startTour(); }
  });
  // Hovering a menu row makes it the active row, so mouse and keyboard never show two highlights.
  document.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') return;
    const item = event.target.closest?.('.row-menu-item, .haven-dropdown-option');
    if (item && !item.disabled && document.activeElement !== item) item.focus({ preventScroll: true });
  });

  document.addEventListener('keydown', event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') return closePop();
    if (pop && anchor && !(anchor.isConnected && visible(anchor))) closePop(); // its window closed underneath it
    if (pop) {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); return closePop(true); }
      if (event.key === 'Tab') return closePop();
      if (kind === 'help' && event.key === '?') { event.preventDefault(); return closePop(true); }
      if (kind === 'select' && pop.contains(document.activeElement)) {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); const item = document.activeElement.closest('.row-menu-item'); if (item && !item.disabled) choose(item); return; }
        if (listKeys(event, [...pop.querySelectorAll('.row-menu-item')])) event.preventDefault();
        return;
      }
    }
    const t = event.target;
    // Enter, Space or Alt+↓ opens a dropdown; plain arrows keep moving around the page.
    if (eligible(t) && fine.matches && !event.metaKey && !event.ctrlKey && ([' ','Enter'].includes(event.key) || (event.altKey && event.key === 'ArrowDown'))) { event.preventDefault(); return openSelect(t); }
    // Type-to-jump inside the ⋯ menu (arrows are handled by the menu itself).
    const rowMenu = t.closest?.('.row-menu:not(.select-menu)');
    if (rowMenu && event.key.length === 1 && listKeys(event, [...rowMenu.querySelectorAll('.row-menu-item')])) return event.preventDefault();
  }, true);

  let goAt = 0;
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    const t = event.target;
    // Search fields: Esc clears, a second Esc leaves the field.
    if (event.key === 'Escape' && t.matches?.('#main .search-field input')) {
      if (t.value) { t.value = ''; t.dispatchEvent(new Event('input', { bubbles: true })); } else t.blur();
      return event.preventDefault();
    }
    const key = event.key, arrow = key.startsWith('Arrow');
    if (document.querySelector('dialog.palette[open]') || document.querySelector('.row-menu:not(.select-menu)') || pop) return;
    if (arrow && ownsArrow(t, key)) return;
    if ($('#modal')?.open) {
      if (!arrow) return;
      const modal = $('#modal'), from = modal.contains(t) && t !== modal ? t : null;
      if (!from) { const first = [...modal.querySelectorAll(focusables)].find(reachable); if (first) { event.preventDefault(); landOn(first); } return; }
      return move(event, from, key);
    }
    if (typing(t) && !arrow) return;

    // Tabs: left/right moves along the tab row.
    const tab = t.closest?.('#main .page-tabs .page-tab');
    if (tab && ['ArrowLeft','ArrowRight','Home','End'].includes(key)) {
      const row = [...tab.parentElement.querySelectorAll('.page-tab')], next = key === 'Home' ? row[0] : key === 'End' ? row.at(-1) : row[(row.indexOf(tab) + (key === 'ArrowRight' ? 1 : -1) + row.length) % row.length];
      event.preventDefault(); next.click();
      return requestAnimationFrame(() => document.querySelector('#main .page-tabs .page-tab.active, #main .page-tabs .page-tab[aria-current]')?.focus({ preventScroll: true }));
    }
    // Sidebar / tab bar: arrows walk the navigation.
    const nav = t.closest?.('.sidebar .nav-item');
    if (nav && arrow) {
      const items = [...document.querySelectorAll('.sidebar .nav-item')].filter(visible), i = items.indexOf(nav);
      const stacked = items.length > 1 && Math.abs(items[1].getBoundingClientRect().left - items[0].getBoundingClientRect().left) < 4;
      const along = stacked ? ['ArrowUp','ArrowDown'] : ['ArrowLeft','ArrowRight'];
      if (along.includes(key)) { event.preventDefault(); return items[(i + (key === along[1] ? 1 : -1) + items.length) % items.length]?.focus(); }
      return move(event, nav, key);
    }
    // Project tiles.
    const tile = t.closest?.('#main .row-list :is(.project-row, .project-trow)');
    if (tile) {
      if (arrow && t.matches('.row-name, .project-row, .project-trow')) { const next = nextTile(tile, key); if (next) { event.preventDefault(); return focusTile(next); } return move(event, t, key); }
      if (key === 'j' || key === 'k') { const all = tiles(), i = all.indexOf(tile); event.preventDefault(); return focusTile(all[Math.max(0, Math.min(all.length - 1, i + (key === 'j' ? 1 : -1)))]); }
      if (key === 'l' && !tile.classList.contains('is-self')) { event.preventDefault(); return fire({ 'data-action': 'logs', 'data-id': tile.dataset.cardId }); }
      if (key === '.') { event.preventDefault(); return tile.querySelector('.row-more')?.click(); }
      if (key === 'p' && !tile.classList.contains('is-self')) { event.preventDefault(); const id = tile.dataset.cardId; fire({ 'data-pin-project': id }); return focusTile(tiles().find(row => row.dataset.cardId === id)); }
    }
    const list = listPages.includes(page) && !onProject();
    if (list && !tile && key === 'j' && (t === document.body || t === document.documentElement)) { event.preventDefault(); return focusTile(tiles()[0]); }
    if (arrow) {
      if (t === document.body || t === document.documentElement || !t.closest) { const first = lastMainEl() || firstInMain(); if (first) { event.preventDefault(); landOn(first); } return; }
      return move(event, t, key);
    }

    if (key === '?') { event.preventDefault(); return toggleHelp(); }
    if (Date.now() - goAt < 1500) {
      goAt = 0;
      const hit = goKeys.find(([k]) => k === key.toLowerCase());
      if (hit) { event.preventDefault(); return fire({ 'data-page': hit[1] }); }
      return;
    }
    if (key === 'g') { goAt = Date.now(); return; }
    if (/^[1-9]$/.test(key)) {
      const tabs = [...document.querySelectorAll('#main .page-tabs .page-tab, #main [data-settings-tab]')].filter(visible), hit = tabs[Number(key) - 1];
      if (hit) { event.preventDefault(); hit.click(); }
      return;
    }
    if (key === 'Backspace' && onProject()) { const back = $('#main .hero-back'); if (back) { event.preventDefault(); back.click(); } return; }
    if (!list) return;
    if (key === 'f') { const input = $('#main .search-field input'); if (input) { event.preventDefault(); input.focus(); input.select(); } return; }
    if (key === 'n') { const add = $('#main .heading-tools .button.primary'); if (add) { event.preventDefault(); add.click(); } return; }
    if (key === 'a') { const filter = $('#main [data-attention-filter]'); if (filter) { event.preventDefault(); filter.click(); } return; }
    if (key === 'v') { const other = $('#main .view-toggle [aria-pressed="false"]'); if (other) { event.preventDefault(); other.click(); } return; }
    if (key === 's') { const sort = $('#project-sort'); if (sort && visible(sort.closest('.sort-field'))) { event.preventDefault(); sort.focus({ preventScroll: true }); openSelect(sort); } }
  });

  addEventListener('resize', () => closePop());
  addEventListener('scroll', event => { if (pop && !pop.contains(event.target)) closePop(); }, true);
})();
}
