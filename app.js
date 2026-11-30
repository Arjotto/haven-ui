const $ = (selector, scope = document) => scope.querySelector(selector);
const icons = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a18 18 0 0 1 0 18 18 18 0 0 1 0-18Z"/>',
  game: '<path d="M7 7h10c3 0 4 4 5 9s-3 6-6 1H8c-3 5-7 4-6-1s2-9 5-9Z"/><path d="M6 12h4m-2-2v4m8-3h.01M18 14h.01"/>',
  network: '<rect x="8" y="2" width="8" height="6" rx="1"/><rect x="2" y="16" width="7" height="6" rx="1"/><rect x="15" y="16" width="7" height="6" rx="1"/><path d="M12 8v4M5 16v-4h14v4"/>',
  activity: '<path d="M2 12h5l3-8 4 16 3-8h5"/>',
  settings: '<path d="m9 3 1-1h4l1 3 3 1 3 1-1 4v2l1 4-3 1-3 1-1 3h-4l-1-3-3-1-3-1 1-4v-2L3 7l3-1 3-1Z"/><circle cx="12" cy="12" r="3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrow: '<path d="M7 17 17 7M7 7h10v10"/>',
  play: '<path d="m8 5 11 7-11 7Z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1"/>',
  restart: '<path d="M20 8a9 9 0 1 0 1 7M20 3v6h-6"/>',
  terminal: '<path d="m5 7 5 5-5 5m8 0h6"/>',
  cpu: '<rect x="5" y="5" width="14" height="14" rx="3"/><path d="M9 1v4m6-4v4M9 19v4m6-4v4M1 9h4m-4 6h4m14-6h4m-4 6h4"/><rect x="9" y="9" width="6" height="6" rx="1"/>',
  memory: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10v4m5-4v4m5-4v4M7 18v3m5-3v3m5-3v3"/>',
  disk: '<path d="m6 3-4 12v5h20v-5L18 3Z M2 15h20m-5 3h.01"/>',
  bot: '<rect x="4" y="7" width="16" height="14" rx="4"/><path d="M12 3v4M1 12v5m22-5v5M8 12h.01M16 12h.01M8 17h8"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  folder: '<path d="M3 5h7l2 3h9v12H3Z"/>',
  cloud: '<path d="M7 18a5 5 0 1 1 1-10 7 7 0 0 1 13 4 3 3 0 0 1-1 6Z"/>',
  shield: '<path d="m12 2 9 4v6c0 5-9 10-9 10S3 17 3 12V6Z"/><path d="m8 12 3 3 5-6"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 21h16"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
};
function icon(name, cls = '') { return `<svg class="icon ${cls}" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.globe}</svg>`; }
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const bytes = (n, digits = 1) => { if (n === null || n === undefined || !Number.isFinite(n)) return '—'; if (n === 0) return '0 B'; const unit = Math.min(4, Math.floor(Math.log(Math.max(1, n)) / Math.log(1024))); return `${(n / 1024 ** unit).toLocaleString('en-GB', { maximumFractionDigits: digits })} ${['B', 'KB', 'MB', 'GB', 'TB'][unit]}`; };
const percent = n => n === null || n === undefined ? '—' : `${n.toLocaleString('en-GB', { maximumFractionDigits: 1 })}%`;
const duration = seconds => seconds > 86400 ? `${Math.floor(seconds / 86400)}d ${Math.floor(seconds % 86400 / 3600)}h` : seconds > 3600 ? `${Math.floor(seconds / 3600)}h ${Math.floor(seconds % 3600 / 60)}m` : `${Math.max(0, Math.floor(seconds / 60))}m`;
const stateLabels = { running: 'Running', unverified:'Readiness unverified', unhealthy:'Unhealthy', external: 'Unmanaged', starting: 'Starting', preparing: 'Preparing', partial: 'Partially running', stopped: 'Stopped', stopping: 'Stopping', retrying: 'Restart scheduled', error: 'Needs attention' };
const typeLabels = { bot:'Bot', website: 'Website', minecraft: 'Minecraft Java', valheim: 'Valheim', ark: 'ARK: Survival Evolved', palworld:'Palworld', rust:'Rust', steamcmd:'SteamCMD game server', custom: 'Custom server' };
const titles = { project: 'Project', overview: 'Overview', websites: 'Websites', games: 'Game servers', bots:'Bots', domains: 'Domains & DNS', traffic: 'Website traffic', settings: 'App settings', operations:'Updates & backups', network:'Connections' };
document.querySelectorAll('.nav-item').forEach(item => { item.setAttribute('aria-label', titles[item.dataset.page] || ''); });
let restoredPage = '';
try { restoredPage = sessionStorage.getItem('haven-restart-page') || ''; sessionStorage.removeItem('haven-restart-page'); } catch {}
let state = null, page = Object.hasOwn(titles,restoredPage) ? restoredPage : 'overview', query = '', selectedId = null, selectedLogProcess = '', logsPaused = false, refreshBusy = false, reloadingManager = false;
let zones = [], dnsRecords = [], domains = [], selectedZone = '', traffic = null;
const logCursors = new Map();
let lastLogText = '';
const pendingProjectActions = new Map();
const projectActionSeq = new Map();

window.__havenBooted = true;
let initialStateResponse = window.__havenInitialState || null;
delete window.__havenInitialState;

async function api(route, method = 'GET', data) {
  const request = () => fetch(`/api${route}`, { method, headers: { 'X-Haven-Client': '1', ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}) }, ...(data !== undefined ? { body: JSON.stringify(data) } : {}) });
  let response = null;
  if (initialStateResponse && route === '/state' && method === 'GET' && data === undefined) {
    const pending = initialStateResponse;
    initialStateResponse = null;
    response = await pending;
  }
  if (!response) response = await request();
  if (response.status === 403) { await fetch('/',{cache:'no-store'}); response = await request(); }
  const result = await response.json();
  if (response.status === 401 && result.passwordRequired) window.HavenServerTools?.promptUnlock(result.error);
  if (!response.ok) throw Object.assign(new Error(result.error || 'Request failed.'),{code:result.code,issues:result.issues});
  return result;
}
function toast(message, error = false) {
  if (window.HavenSileo?.toast) return window.HavenSileo.toast(message, error);
  const el = document.createElement('div'); el.className = `toast ${error ? 'error' : ''}`; el.textContent = message; $($('#modal').open ? '#modal-toasts' : '#toasts').append(el); setTimeout(() => el.remove(), error ? 10000 : 4500);
}
function showModal(html, wide = false) { $('#modal').classList.toggle('wide', wide); $('#modal-toasts').innerHTML = ''; $('#modal-content').innerHTML = html; if (!$('#modal').open) $('#modal').showModal(); }
function closeModal() { $('#modal').close(); selectedId = null; }
function modalHead(eyebrow, title) { return `<div class="modal-head"><div><div class="eyebrow">${eyebrow}</div><h2 id="modal-title">${title}</h2></div><button class="icon-button" data-action="close" aria-label="Close">${icon('close')}</button></div>`; }
function heading(eyebrow, title, description, action = '') { return `<div class="page-heading"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${description}</p></div>${action}</div>`; }
function projectActivity(s) {
  if (s.self) return null;
  let local = pendingProjectActions.get(s.id), remote = s.activity;
  if (local?.finishedAt && Date.now()-local.finishedAt > (local.status === 'error' ? 30000 : 10000)) { pendingProjectActions.delete(s.id); local = null; }
  let activity = local?.status === 'running' && remote?.status !== 'running' ? local : ['running','waiting'].includes(remote?.status) ? remote : local && (!remote || local.startedAt > remote.startedAt) ? local : remote;
  if (s.state === 'unverified' && !s.busy && activity?.status !== 'error') return {...activity,status:'unverified',phase:'readiness',active:false};
  // A state-derived "starting" without a running action (no lock) is only waiting for
  // readiness; it must never disable Stop. Maintenance locks have no project activity.
  const maintenance = s.busy && !remote && !local;
  if (!activity && !maintenance && ['starting','preparing','stopping','retrying'].includes(s.state)) activity = {action:s.state === 'stopping' ? 'stop' : 'start',phase:s.state === 'retrying' ? 'queued' : !s.busy && s.state === 'starting' ? 'readiness' : s.state,status:s.busy || s.state === 'stopping' ? 'running' : 'waiting',startedAt:s.startedAt || null};
  if (!activity) return null;
  if (activity.status === 'complete' && activity.action !== 'stop' && ['starting','preparing','partial','retrying'].includes(s.state)) activity = {...activity,status:'waiting',phase:'readiness',finishedAt:null};
  return {...activity,active:['running','waiting'].includes(activity.status)};
}
function activityPanel(s) {
  const a = projectActivity(s); if (!a) return '';
  if (a.status === 'unverified') {
    const checks = (s.components || [s]).filter(part => part.healthStatus?.verification === 'unverified');
    const detail = checks.map(part => `${part.label || part.name}: ${part.healthStatus.error || 'Health-check ownership is not verified.'}`).join(' ');
    return `<section class="notice warning" role="status" aria-label="${esc(s.name)} action progress"><strong>Readiness unverified</strong><p>${esc(detail || `The service is running, but Haven cannot yet verify which process answers ${isGame(s) ? 'on its port' : 'its health check'}.`)} Haven will check again automatically.</p><button class="text-button" data-action="logs" data-id="${s.id}">View logs ${icon('chevron')}</button></section>`;
  }
  const noun = isGame(s) ? 'server' : s.type === 'bot' ? 'bot' : 'website', failed = a.status === 'error', complete = a.status === 'complete', cleanup = a.phase === 'cleanup' && a.active;
  const title = cleanup ? 'Startup failed; stopping new processes…' : failed ? `${a.action === 'restart' ? 'Restart' : a.action === 'stop' ? 'Stop' : 'Start'} failed` : complete ? a.action === 'restart' ? 'Restart complete' : a.action === 'stop' ? 'Stopped' : 'Started' : `${a.action === 'restart' ? 'Restarting' : a.action === 'stop' ? 'Stopping' : 'Starting'} ${noun}…`;
  const readinessLabel = complete ? 'Ready' : 'Checking readiness';
  const phases = a.action === 'restart' ? ['Stopping','Starting',readinessLabel] : a.action === 'stop' ? ['Stopping','Stopped'] : ['Starting',readinessLabel];
  const step = complete ? phases.length : a.phase === 'stopping' || a.phase === 'queued' ? 0 : a.phase === 'readiness' ? phases.length-1 : a.action === 'restart' ? 1 : 0;
  const message = cleanup ? `${a.detail || 'The application did not become ready.'} Stopping only the processes launched by this attempt. Waiting for graceful shutdown.` : failed ? a.error || 'The action could not finish. Open the logs for details.' : complete ? a.action === 'stop' ? 'The project has stopped.' : `The ${noun} is running.` : a.phase === 'stopping' ? 'Saving data and waiting for processes to stop.' : a.phase === 'preparing' ? `Preparing startup${a.detail || s.currentStep ? ': '+(a.detail || s.currentStep) : ''}.` : a.phase === 'readiness' ? `Waiting for ${a.detail || `the ${noun}`} to become ready.` : a.phase === 'queued' ? 'Waiting to start.' : `Launching ${a.detail || `the ${noun}`}.`;
  const readiness = a.phase === 'readiness' && a.active ? (s.components || [s]).filter(part => part.readinessStatus).map(part => {
    const check = part.readinessStatus, expected = `${String(check.protocol || 'tcp').toUpperCase()} :${check.port}`;
    const observed = (check.observed || []).map(port => `${String(port.protocol || 'tcp').toUpperCase()} :${port.port}`);
    return `${part.label || part.name}: waiting for ${expected}; timeout ${check.timeoutSec}s.${observed.length ? ` Its process is listening on ${observed.join(', ')} instead. Match the startup port or PORT environment variable to ${check.port}.` : ' No matching listener has been verified yet. Check the application log for its listening address or a startup error.'}`;
  }).join(' ') : '';
  const seconds = a.startedAt ? Math.max(0,Math.floor((Date.now()-a.startedAt)/1000)) : null;
  const elapsed = seconds === null || !a.active ? '' : `<small>${seconds < 60 ? `${seconds}s` : `${Math.floor(seconds/60)}m ${seconds%60}s`} elapsed</small>`;
  const maintenance = s.busy && !s.activity && !pendingProjectActions.has(s.id);
  const canForce = !s.self && !s.cloudflareTunnel && !maintenance && s.state !== 'external' && (a.active || failed && s.managed);
  const forceAction = canForce ? `<button class="text-button danger" data-action="force-stop" data-id="${s.id}">${a.active && a.action === 'start' ? 'Cancel &amp; force stop' : 'Force stop'}</button>` : '';
  return `<section class="project-action-status ${a.active ? 'is-active' : failed ? 'has-error' : 'is-complete'}" role="${failed ? 'alert' : 'status'}" aria-label="${esc(s.name)} action progress"><div class="project-action-heading"><span class="action-indicator">${icon(failed ? 'close' : complete ? 'shield' : 'restart')}</span><strong>${esc(title)}</strong>${elapsed}</div>${!failed && !cleanup ? `<ol class="action-steps">${phases.map((label,index)=>`<li class="${index < step ? 'done' : index === step ? 'current' : ''}" ${index === step ? 'aria-current="step"' : ''}><span></span>${label}</li>`).join('')}</ol>` : ''}<p>${esc(message)}</p>${readiness ? `<p>${esc(readiness)}</p>` : ''}${failed || cleanup || a.active ? `<button class="text-button" data-action="logs" data-id="${s.id}">View logs ${icon('chevron')}</button>${a.action !== 'stop' && (failed || cleanup || a.phase === 'readiness') ? window.HavenProjectPorts.conflictAction(s,message) : ''}${forceAction}` : ''}</section>`;
}
function activityClass(s) { return projectActivity(s)?.active ? 'is-action-active' : ''; }
function badge(s) { const a = projectActivity(s), working = a?.active, label = working ? a.phase === 'cleanup' ? 'Stopping' : a.action === 'restart' ? 'Restarting' : a.action === 'stop' ? 'Stopping' : 'Starting' : stateLabels[s.state] || s.state; return `<span class="status ${working ? 'starting action-in-progress' : esc(s.state)}" aria-label="${esc(label)}"><span></span><b class="status-label">${esc(label)}</b></span>`; }
function unmanagedMessage(s) {
  if (s.type === 'bot') return `This bot is already running outside Haven${s.pid ? ` (PID ${s.pid})` : ''}. Its resources can be monitored, but Start is blocked to prevent a second copy. Disable its original launcher, then use Take ownership to review a restart through Haven. Logs become available after Haven starts it.`;
  const parts = (s.components?.length ? s.components : [s]).filter(part => part.state === 'external');
  const endpoints = [...new Set(parts.flatMap(part => (part.listeners?.length ? part.listeners : [part]).map(listener => {
    const port = listener.port || part.port, pid = listener.pid || part.pid;
    return `${String(listener.protocol || part.protocol || 'tcp').toUpperCase()}${port ? ` :${port}` : ''}${pid ? ` (PID ${pid})` : ''}`;
  })))];
  return `Haven cannot verify ownership of the process using ${endpoints.join(', ') || 'this project’s port'}. It may be a surviving Haven process or an external launcher; a visible terminal is not required. Use Take ownership to reconnect a verified Haven process or review moving an external process under Haven.`;
}
function preserveMainFocus() {
  const active = document.activeElement;
  if (!active || !$('#main').contains(active) || active.id === 'search') return () => {};
  const identity = [...active.attributes].filter(a => a.name === 'id' || a.name === 'href' || a.name === 'aria-label' || a.name.startsWith('data-'));
  if (!identity.length) return () => {};
  return () => {
    if (active.isConnected && document.activeElement === active) return;
    const replacement = [...$('#main').querySelectorAll(active.tagName)].find(el => identity.every(a => el.getAttribute(a.name) === a.value));
    replacement?.focus({ preventScroll:true });
  };
}
function nodeKey(node) {
  if (node?.nodeType !== 1) return '';
  if (node.id) return `id:${node.id}`;
  for (const attr of ['data-card-id', 'data-stat', 'data-project-page', 'data-overview-panel', 'data-resource', 'data-open-project', 'data-project-chart', 'data-network-scope', 'data-haven-tab', 'data-project-address', 'data-uptime-id', 'data-focus-option']) {
    const val = node.getAttribute(attr);
    if (val) return `${attr}:${node.tagName}:${val}`;
  }
  const act = node.getAttribute('data-action');
  if (act) return `act:${node.tagName}:${act}:${node.getAttribute('data-id') || ''}`;
  const pref = node.getAttribute('data-project-preference');
  if (pref) return `pref:${node.tagName}:${pref}:${node.getAttribute('data-id') || ''}`;
  const aria = node.getAttribute('aria-label');
  if (aria) return `aria:${node.tagName}:${aria}`;
  return '';
}
function canPatch(oldNode, newNode) {
  if (!oldNode || !newNode || oldNode.nodeType !== newNode.nodeType) return false;
  if (oldNode.nodeType !== 1) return true;
  if (oldNode.tagName !== newNode.tagName || oldNode.namespaceURI !== newNode.namespaceURI) return false;
  return nodeKey(oldNode) === nodeKey(newNode);
}
function patchElement(oldEl, newEl) {
  if (oldEl.id === 'services-body' && !newEl.childNodes.length && oldEl.childNodes.length) {
    for (const attr of [...newEl.attributes]) if (oldEl.getAttribute(attr.name) !== attr.value) oldEl.setAttribute(attr.name, attr.value);
    for (const attr of [...oldEl.attributes]) if (!newEl.hasAttribute(attr.name)) oldEl.removeAttribute(attr.name);
    return;
  }
  const titleSuppressed = oldEl.hasAttribute('data-sileo-title') && !oldEl.hasAttribute('title');
  for (const attr of [...newEl.attributes]) {
    if (attr.name === 'title' && titleSuppressed) {
      if (oldEl.getAttribute('data-sileo-title') !== attr.value) oldEl.setAttribute('data-sileo-title', attr.value);
      continue;
    }
    if (oldEl.getAttribute(attr.name) !== attr.value) oldEl.setAttribute(attr.name, attr.value);
  }
  for (const attr of [...oldEl.attributes]) {
    if (attr.name === 'data-sileo-title' && (titleSuppressed || newEl.hasAttribute('title'))) continue;
    if (attr.name === 'open' && oldEl.tagName === 'DETAILS') continue;
    if (!newEl.hasAttribute(attr.name)) oldEl.removeAttribute(attr.name);
  }
  if (oldEl.tagName === 'INPUT') {
    if (oldEl.type === 'checkbox' || oldEl.type === 'radio') {
      if (oldEl.checked !== newEl.checked) oldEl.checked = newEl.checked;
    } else if (document.activeElement !== oldEl && oldEl.value !== newEl.value) {
      oldEl.value = newEl.value;
    }
  } else if (oldEl.tagName === 'TEXTAREA' && document.activeElement !== oldEl) {
    if (oldEl.value !== newEl.value) oldEl.value = newEl.value;
  } else if (oldEl.tagName === 'DETAILS') {
    if (newEl.hasAttribute('open') && !oldEl.open) oldEl.open = true;
  }
  if (oldEl.tagName === 'title' && oldEl.namespaceURI === 'http://www.w3.org/2000/svg') {
    const parent = oldEl.parentElement;
    if (parent && parent.hasAttribute('data-sileo-title') && oldEl.textContent === '') {
      const nextText = (newEl.textContent || '').trim();
      if (nextText && parent.getAttribute('data-sileo-title') !== nextText) parent.setAttribute('data-sileo-title', nextText);
      return;
    }
  }
  patchChildren(oldEl, newEl);
  if (oldEl.tagName === 'SELECT' && document.activeElement !== oldEl && oldEl.value !== newEl.value) {
    oldEl.value = newEl.value;
  }
}
function patchChildren(oldParent, newParent) {
  const newNodes = [...newParent.childNodes];
  for (let i = 0; i < newNodes.length; i++) {
    const newNode = newNodes[i];
    const cursor = oldParent.childNodes[i] || null;
    let match = null;
    if (canPatch(cursor, newNode)) {
      match = cursor;
    } else {
      const k = nodeKey(newNode);
      const maxScan = k ? oldParent.childNodes.length : Math.min(oldParent.childNodes.length, i + 4);
      for (let j = i + 1; j < maxScan; j++) {
        if (canPatch(oldParent.childNodes[j], newNode)) {
          match = oldParent.childNodes[j];
          break;
        }
      }
    }
    if (match) {
      if (match !== cursor) oldParent.insertBefore(match, cursor);
      if (match.nodeType === 1) patchElement(match, newNode);
      else if (match.nodeValue !== newNode.nodeValue) match.nodeValue = newNode.nodeValue;
    } else {
      oldParent.insertBefore(newNode, cursor);
    }
  }
  while (oldParent.childNodes.length > newNodes.length) {
    oldParent.removeChild(oldParent.lastChild);
  }
}
function patchHTML(container, html) {
  if (!container) return;
  if (!container.firstChild) { container.innerHTML = html; return; }
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  patchChildren(container, tpl.content);
}
const isGame = s => ['minecraft', 'valheim', 'ark','palworld','rust','steamcmd'].includes(s.type);
function statCard(label, value, sub, glyph, extra = '') { return `<div class="stat-card"><div class="stat-label">${label}<span>${icon(glyph)}</span></div><div class="stat-value">${value}</div><div class="stat-sub">${sub}</div>${extra}</div>`; }
function actions(s, group = 'all') {
  const activity = projectActivity(s), owned = s.managed || ['running', 'starting', 'retrying'].includes(s.state) || activity?.active && activity.action === 'restart', waiting = activity?.status === 'waiting' && !s.busy, disabled = s.busy || activity?.active || s.state === 'stopping';
  const pendingLabel = activity?.active && !waiting ? activity.phase === 'cleanup' ? 'Stopping...' : activity.action === 'restart' ? 'Restarting…' : activity.action === 'stop' ? 'Stopping…' : 'Starting…' : '';
  const primary = `<button class="service-toggle ${owned ? 'is-running' : ''}" data-action="${owned ? 'stop' : 'start'}" data-id="${s.id}" ${(disabled && !waiting) || s.state === 'external' ? 'disabled' : ''} title="${s.state === 'external' ? s.type === 'bot' ? 'Another copy of this bot is running outside Haven' : 'Port is in use; Haven cannot verify process ownership' : owned ? 'Stop' : 'Start'}">${icon(pendingLabel ? 'restart' : owned ? 'stop' : 'play',pendingLabel ? 'action-spinner' : '')}${pendingLabel || (owned ? 'Stop' : 'Start')}</button><button class="button small" data-action="logs" data-id="${s.id}" aria-label="Logs for ${esc(s.name)}">${icon('terminal')}Logs</button>`;
  // Escape hatch in project hero while an action runs or the project is in a non-normal state.
  const maintenance = s.busy && !s.activity && !pendingProjectActions.has(s.id);
  const forceable = !s.self && !s.cloudflareTunnel && !maintenance && s.state !== 'external' && (activity?.active || s.managed && !['running','stopped'].includes(s.state));
  const force = forceable ? `<button class="button small danger" data-action="force-stop" data-id="${s.id}" title="Cancel the current action and force-stop every process Haven started for this project">${icon('close')}${activity?.active && activity.action === 'start' ? 'Cancel start' : 'Force stop'}</button>` : '';
  const compact = group === 'secondary-compact';
  const unmanaged = s.state === 'external' || s.components?.some(component => component.state === 'external');
  const ownership = unmanaged && !s.self && !s.cloudflareTunnel ? `<button class="button small" data-action="take-ownership" data-id="${s.id}" ${disabled ? 'disabled' : ''}>Take ownership</button>` : '';
  const secondary = `${owned ? `<button class="${compact ? 'icon-button' : 'button small'}" data-action="restart" data-id="${s.id}" ${disabled ? 'disabled' : ''} aria-label="Restart ${esc(s.name)}" title="Restart">${icon('restart')}${compact ? '<span>Restart</span>' : 'Restart'}</button>` : ''}<button class="${compact ? 'icon-button' : 'button small'}" data-action="edit" data-id="${s.id}" aria-label="Settings for ${esc(s.name)}" title="Startup settings">${icon('settings')}${compact ? '<span>Settings</span>' : 'Startup settings'}</button>`;
  return group === 'primary' ? primary + ownership : group === 'secondary' || compact ? secondary : primary + force + ownership + secondary;
}
function serviceTable(services) { return window.HavenDashboardUI.table(services); }
const projectPages = ['overview', 'websites', 'games', 'bots', 'project'];
function renderServices() {
  if (page === 'project') return window.HavenProjectUI.render();
  if (!$('#services-body')) return;
  const restoreFocus = preserveMainFocus();
  const services = state.services.filter(s => !s.cloudflareTunnel).filter(s => page === 'games' ? isGame(s) : page === 'bots' ? s.type === 'bot' : page === 'websites' ? !isGame(s) && s.type !== 'bot' : true);
  if (['websites','overview'].includes(page) && state.haven) services.unshift(state.haven);
  patchHTML($('#services-body'), page === 'overview' ? window.HavenOverviewUI.projectGroups(services) : serviceTable(services));
  restoreFocus();
}
function overview() { return window.HavenDashboardUI.overview(); }
function renderDomains() { return window.HavenDashboardUI.domains(); }
function renderTraffic() { return window.HavenDashboardUI.traffic(); }
function renderSettings() {
  $('#main').innerHTML = heading('THIS MANAGER','App settings','Windows startup, manager updates, and monitoring. Website, game and bot settings are on their own pages.') + window.HavenManagerUI.settings();
  window.HavenManagerUI.mounted();
}
function renderBuildInfo() {
  const build = state.build || {}, label = $('#build-commit'), age = $('#build-age'), footer = $('#build-info');
  $('#app-version').textContent = `v${state.version}`;
  if (!/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/i.test(build.commit || '')) {
    label.textContent = 'Commit unavailable'; age.hidden = true; age.removeAttribute('datetime');
    footer.title = 'Commit information is unavailable for this copy.'; return;
  }
  label.textContent = build.commit.slice(0,7); age.hidden = false;
  const timestamp = Date.parse(build.committedAt);
  if (Number.isFinite(timestamp)) {
    const seconds = Math.max(0,((build.serverTime || Date.now())-timestamp)/1000);
    const units = [[365*86400,'y'],[30*86400,'mo'],[86400,'d'],[3600,'h'],[60,'m']];
    const unit = units.find(([size]) => seconds >= size);
    age.textContent = unit ? `${Math.floor(seconds/unit[0])}${unit[1]} ago` : 'just now';
    age.dateTime = new Date(timestamp).toISOString();
    footer.title = `Running commit ${build.commit}\nCommitted ${new Date(timestamp).toLocaleString('en-GB')}${build.subject ? `\n${build.subject}` : ''}`;
  } else { age.textContent = 'Date unknown'; age.removeAttribute('datetime'); footer.title = `Running commit ${build.commit}\nCommit date unavailable`; }
}
function render() {
  if (!state) return;
  const restoreFocus = preserveMainFocus();
  $('#breadcrumb').textContent = titles[page];
  document.title = `${titles[page]} · Haven`;
  renderBuildInfo();
  document.querySelectorAll('.nav-item').forEach(el => {
    const active = el.dataset.page === page;
    el.classList.toggle('active', active);
    if (active) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current');
  });
  $('#machine-name').textContent = state.system.hostname || 'This computer';
  $('#website-count').textContent = state.services.filter(s => !isGame(s) && s.type !== 'bot' && !s.cloudflareTunnel).length + (state.haven ? 1 : 0);
  $('#bot-count').textContent = state.services.filter(s => s.type === 'bot').length;
  $('#game-count').textContent = state.services.filter(isGame).length;
  if (page === 'project') window.HavenProjectUI.render();
  else if (['overview', 'websites', 'games', 'bots'].includes(page)) overview();
  else if (page === 'domains') renderDomains();
  else if (page === 'traffic') renderTraffic();
  else if (page === 'operations') window.HavenOperationsUI.render();
  else if (page === 'network') window.HavenOperationsUI.renderNetwork();
  else renderSettings();
  restoreFocus();
  window.HavenSileo?.refresh();
}
async function refresh() {
  if (refreshBusy || reloadingManager) return; refreshBusy = true;
  try {
    const next = await api('/state');
    const restarted = state && (next.runtime?.id || state.runtime?.id ? next.runtime?.id !== state.runtime?.id : next.root !== state.root || next.version !== state.version || next.build?.commit !== state.build?.commit);
    if (restarted) {
      reloadingManager = true;
      try { sessionStorage.setItem('haven-restart-page',page); if (page === 'project') sessionStorage.setItem('haven-restart-project',window.HavenProjectUI.current() || ''); if (page === 'settings') sessionStorage.setItem('haven-restart-settings-tab',window.HavenManagerUI.selectedTab()); } catch {}
      location.reload(); return;
    }
    state = next;
    renderBuildInfo();
    window.HavenOperationsUI?.refresh();
    window.HavenManagerUI?.refresh();
    window.HavenSelfUI?.refresh();
    window.HavenTunnelUI?.refresh();
    window.HavenDashboardUI?.refreshProviders();
    $('#connection-label').textContent = state.remote ? 'Protected remote connection' : 'Local connection'; $('.connection').classList.remove('offline');
    window.HavenSileo?.refresh();
    $('.sidebar-access').innerHTML = `<span class="machine-dot"></span>${state.haven?.access.enabled ? 'Protected remote access' : 'Local access only'}`;
    $('#last-update').textContent = `Measurements updated ${state.sampleAt ? new Date(state.sampleAt).toLocaleTimeString('en-GB') : 'when available'}`;
    if ((projectPages.includes(page) && !$('#main select:focus')) || !$('#main').innerHTML) {
      const focused = document.activeElement?.id === 'search', start = focused ? $('#search').selectionStart : 0;
      render(); if (focused) { $('#search').focus(); $('#search').setSelectionRange(start, start); }
    }
    if (selectedId && $('#modal').open && $('#log-output')) {
      const service = state.services.find(s => s.id === selectedId);
      if (service) updateDetailMetrics(service);
      if (!logsPaused) await refreshLogs();
    }
  } catch (e) { $('#connection-label').textContent = 'Disconnected'; $('.connection').classList.add('offline'); if (!state) $('#main').innerHTML = `<div class="notice warning">${esc(e.message)} Reload this window when Haven is running.</div>`; }
  finally { refreshBusy = false; }
}
function addDialog() {
  showModal(modalHead('ADD TO WORKSPACE', 'What would you like to manage?') + `<div class="choice-grid"><button class="choice" data-action="import"><span class="empty-icon choice-icon-web">${icon('folder')}</span><strong>Existing project</strong><p>Connect a website, Python application, Node project, or custom server.</p><span class="text-button">Select project ${icon('arrow')}</span></button><button class="choice" data-action="add-bot"><span class="empty-icon">${icon('bot')}</span><strong>Host a bot</strong><p>Add a Discord, Telegram or other bot from a folder or GitHub.</p><span class="text-button">Add bot ${icon('arrow')}</span></button><button class="choice" data-action="new-game"><span class="empty-icon choice-icon-game">${icon('game')}</span><strong>New game server</strong><p>Install Minecraft Java or a Windows SteamCMD dedicated server.</p><span class="text-button">Create server ${icon('arrow')}</span></button></div><p class="fine-print">New projects remain stopped until you choose Start.</p>`);
}
function importDialog(type = '') {
  const bot = type === 'bot', game = type === 'game';
  showModal(modalHead(bot ? 'HOST A BOT' : game ? 'EXISTING GAME SERVER' : 'EXISTING PROJECT', bot ? 'Add your bot' : game ? 'Import a game server folder' : 'Connect your project') + `<form id="detect-form" class="modal-bento-section">${bot ? '<input type="hidden" name="type" value="bot">' : game ? '<input type="hidden" name="type" value="game">' : ''}<div class="plan-section-title"><h3>Local ${game ? 'server' : 'project'} folder</h3><span class="subtle-pill">On this computer</span></div>${window.HavenFolders.field('project-path', 'cwd')}<p class="fine-print">Select the complete ${game ? 'game server' : 'project'} folder. ${bot ? 'Haven detects the bot command, dependencies and build steps. Most Discord and Telegram bots need no listening port.' : game ? 'Haven detects Minecraft, Paper, Purpur, Fabric, Velocity, Valheim, Rust, Palworld, ARK, Enshrouded and other dedicated server folders automatically.' : 'Haven proposes the frontend/backend processes and build steps for you to review.'} Check required runtimes, .env and database settings before starting.</p><div class="modal-actions"><button type="button" class="button" data-action="${bot ? 'discover-bots' : 'discover'}">${bot ? 'Find existing bots' : 'Search Documents'}</button><button class="button primary" type="submit" disabled>Detect ${game ? 'server' : 'project'} ${icon('arrow')}</button></div></form>${game ? '' : `<div class="or-divider"><span>or</span></div><form id="clone-form" class="modal-bento-section">${bot ? '<input type="hidden" name="type" value="bot">' : ''}<div class="plan-section-title"><h3>Clone from Git</h3><span class="subtle-pill">Remote repository</span></div><div class="form-grid"><div><label for="clone-url">Git repository URL</label><input id="clone-url" name="url" required autocomplete="off" spellcheck="false" placeholder="https://github.com/owner/repo"></div><div><label for="clone-branch">Branch (optional)</label><input id="clone-branch" name="branch" autocomplete="off" spellcheck="false" placeholder="Default branch"></div></div><p class="fine-print">Haven clones GitHub, GitLab, Bitbucket or Codeberg HTTPS repositories into <code>Documents\\Haven Projects</code> and detects how to run them.</p><div class="modal-actions"><span></span><button class="button primary" type="submit" id="clone-submit">Clone and detect ${icon('arrow')}</button></div></form>`}${bot ? '<div class="modal-actions"><span class="fine-print">Use your own token in the project .env file.</span><button class="button" type="button" data-action="manual-bot">Manual setup</button></div>' : ''}<div id="discovered"></div>`);
}
function serviceForm(s = {}, setupKey = '') {
  if (s.repository?.url && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+(?:\.git)?$/i.test(s.repository.url)) s = {...s,automation:{...s.automation,deploy:{...s.automation?.deploy,repository:s.repository.url,branch:s.repository.branch || 'main'}}};
  selectedId = null;
  const defaults = { type: 'website', executable: 'node', args: ['server.js'], env: {}, autoRestart: true, group: s.group || '', ...window.HavenProcessEditor.primary(s) };
  showModal(modalHead(s.id ? 'PROJECT SETTINGS' : 'ADD PROJECT', esc(s.name || 'Configure your server')) + `<form id="service-form" data-id="${s.id || ''}"><div class="form-grid"><div><label for="service-name">Name</label><input id="service-name" name="name" required value="${esc(defaults.name)}"></div><div><label for="service-type">Type</label><select id="service-type" name="type">${Object.entries(typeLabels).map(([v, label]) => `<option value="${v}" ${defaults.type === v ? 'selected' : ''}>${label}</option>`).join('')}</select></div><div class="full"><label for="service-cwd">Working directory (full path)</label><input id="service-cwd" name="cwd" required value="${esc(defaults.cwd)}" placeholder="C:\\Servers\\project"></div><div class="full"><label for="service-exe">Executable or full path to .exe / .bat</label><input id="service-exe" name="executable" required value="${esc(defaults.executable)}" placeholder="node, java or C:\\Python313\\python.exe"></div><div class="full"><label for="service-args">Arguments as a JSON array</label><textarea id="service-args" name="args" rows="2" spellcheck="false">${esc(JSON.stringify(defaults.args))}</textarea><small>For example ["server.js"] or ["-Xmx4G", "-jar", "server.jar", "nogui"]. Use a process that stays in the foreground.</small></div><div><label for="service-port">Primary port</label><input id="service-port" name="port" type="number" min="1" max="65535" value="${defaults.port || ''}" placeholder="Automatic"><small>${defaults.type === 'bot' ? 'Leave blank for an outbound bot. No port is assigned.' : 'For new websites, leave blank to assign a free port.'}</small></div><div><label for="service-protocol">Protocol</label><select id="service-protocol" name="protocol"><option value="tcp" ${defaults.protocol !== 'udp' ? 'selected' : ''}>TCP</option><option value="udp" ${defaults.protocol === 'udp' ? 'selected' : ''}>UDP</option></select></div><div><label for="service-domain">Domain / hostname (optional)</label><input id="service-domain" name="domain" value="${esc(defaults.domain)}" placeholder="anime.example.com"></div><div><label for="service-group">Group / stack (optional)</label><input id="service-group" name="group" maxlength="60" value="${esc(defaults.group || '')}" placeholder="e.g. Bungee network"></div><div class="full checkbox-row"><label><input name="autoStart" type="checkbox" ${defaults.autoStart ? 'checked' : ''}> Start when Haven starts</label><label><input name="autoRestart" type="checkbox" ${defaults.autoRestart ? 'checked' : ''}> Restart after unexpected exit</label></div><div class="full"><details id="service-advanced-details"><summary>Advanced settings</summary><label for="service-env">Additional environment variables (JSON)</label><textarea id="service-env" name="env" rows="3" spellcheck="false">${esc(JSON.stringify(defaults.env, null, 2))}</textarea><small>Stored locally in config.json. Keep application secrets in the project .env file where possible.</small><label for="service-stop">Graceful shutdown command (optional)</label><input id="service-stop" name="stopInput" value="${esc(defaults.stopInput)}" placeholder="stop (Minecraft)"><label for="service-notes">Notes</label><textarea id="service-notes" name="notes" rows="3">${esc(defaults.notes)}</textarea></details></div></div><p class="fine-print">${s.state === 'external' ? 'This port is in use, but Haven cannot verify ownership. Check the PID in Task Manager before stopping the process.' : s.id ? 'Stop the server before saving changes.' : 'Review the detected command and port. Saving does not start the server.'}</p><div class="modal-actions">${s.id ? `<button class="button danger" type="button" data-action="delete-service" data-id="${s.id}">Remove</button>` : '<span></span>'}<button class="button primary" type="submit">${s.id ? 'Save settings' : 'Add project'}</button></div></form>`, true);
  $('#service-advanced-details').insertAdjacentHTML('afterbegin', `<label for="service-storage">Storage directory (defaults to working directory)</label><input id="service-storage" name="storagePath" value="${esc(defaults.storagePath || defaults.cwd)}" placeholder="Full project directory"><small>Measure the entire project even when the backend runs from a subdirectory.</small>`);
  window.HavenProcessEditor.mount($('#service-form'), { ...defaults, processes: s.processes, setup: s.setup });
  window.HavenOperationsUI.mountService($('#service-form'),defaults);
  window.HavenGameUI.mountService($('#service-form'),defaults);
  if (defaults.type === 'bot') { $('#service-port').placeholder = 'No port required'; $('#service-domain').parentElement.hidden = true; }
  if (defaults.portBinding) $('#service-form').dataset.portBinding = JSON.stringify(defaults.portBinding);
  if (s.gamePreset) $('#service-form').dataset.gamePreset = s.gamePreset;
  if (setupKey) $('#service-form').dataset.setupKey = setupKey;
}
function serviceFormValue(form, data = Object.fromEntries(new FormData(form))) {
  const service = { ...data, group: (data.group || '').trim(), args: JSON.parse(data.args || '[]'), env: JSON.parse(data.env || '{}'), health:JSON.parse(data.health || '{}'), automation:JSON.parse(form.dataset.automation || '{}'), autoStart: data.autoStart === 'on', autoRestart: data.autoRestart === 'on', ...window.HavenProcessEditor.collect(form, data), ...window.HavenGameUI.serviceConfig(data) };
  if (form.dataset.portBinding) service.portBinding = JSON.parse(form.dataset.portBinding);
  if (form.dataset.gamePreset && service.type === 'minecraft') service.gamePreset = form.dataset.gamePreset;
  return service;
}
function gameDialog() { return window.HavenGameUI.open(); }
async function logsDialog(id) {
  const s = state.services.find(s => s.id === id); selectedId = id; selectedLogProcess = ''; logsPaused = false; lastLogText = '';
  showModal(modalHead(esc(typeLabels[s.type]), esc(s.name)) + `<div class="server-detail"><div class="detail-status-strip">${badge(s)}<span class="detail-metric">${s.pid ? `PID ${s.pid}` : 'No process'}</span><span class="detail-metric">${s.port ? `${s.protocol.toUpperCase()} :${s.port}` : s.type === 'bot' ? 'No listening port required' : 'Port not configured'}</span></div><code>${esc(s.cwd)}</code>${s.notes ? `<p class="detail-notes">${esc(s.notes)}</p>` : ''}${s.state === 'external' ? `<div class="notice">${esc(unmanagedMessage(s))}</div>` : ''}${s.error ? `<div class="notice warning">${esc(s.error)}</div>` : ''}<div class="console-card"><div class="log-toolbar"><strong>${icon('terminal')}Live console</strong><div class="inline"><input id="log-filter" class="log-filter-input" type="search" placeholder="Filter logs…" aria-label="Filter logs" autocomplete="off"><button class="text-button" data-action="download-logs" data-id="${s.id}">Download</button><button class="button small" data-action="pause-logs">Pause</button></div></div><pre id="log-output" class="log-output" tabindex="0">Loading logs…</pre></div><div class="modal-actions"><span class="fine-print">Last 96 KB · refreshes every 3 seconds</span><div class="row-actions">${actions(s)}</div></div></div>`, true);
  ($('.server-detail>.detail-notes') || $('.server-detail>code')).insertAdjacentHTML('afterend', detailMetadata(s));
  $('.server-detail .modal-actions').insertAdjacentHTML('beforebegin',window.HavenOperationsUI.consoleForm(s));
  if (s.components) {
    $('.server-meta').insertAdjacentHTML('afterend', `<div class="plan-progress notice" ${s.currentStep ? '' : 'hidden'}>${esc(s.currentStep)}</div>` + componentTable(s));
    $('.log-toolbar .inline').insertAdjacentHTML('afterbegin', `<select id="log-process" aria-label="Log process"><option value="">All processes</option>${[...s.components, ...(s.startupSteps || [])].map(c => `<option value="${esc(`${c.role}:${c.componentId}`)}">${esc(c.label || c.name)}</option>`).join('')}</select>`);
  }
  await refreshLogs(true);
}
function componentTable(s) {
  return `<div class="component-table table-scroll" tabindex="0" role="region" aria-label="${s.type === 'bot' ? 'Bot' : 'Website'} processes"><table aria-label="${s.type === 'bot' ? 'Bot' : 'Website'} process status"><thead><tr><th>PROCESS</th><th>STATUS</th><th>PORT / PID</th><th>CPU / RAM</th></tr></thead><tbody>${(s.components || []).map(c => `<tr><td><strong>${esc(c.label || c.name)}</strong><small>${esc(c.cwd)}</small></td><td>${badge(c)}${c.error ? `<small class="error-text">${esc(c.error)}</small>` : ''}</td><td>${c.port ? `${c.protocol.toUpperCase()} :${c.port}` : 'No port'}<small>${c.pid ? `PID ${c.pid}` : 'Not running'}</small></td><td>${percent(c.cpu)}<small>${bytes(c.memory)}</small></td></tr>`).join('')}</tbody></table></div>`;
}
function portsText(s) {
  return (s.components || [s]).filter(c => c.port).map(c => `${c.label ? c.label + ' ' : ''}${c.protocol.toUpperCase()} :${c.port}`).join(' · ') || 'No port configured';
}
function logRoute(id) { return `/services/${id}/logs${selectedLogProcess ? `?process=${encodeURIComponent(selectedLogProcess)}` : ''}`; }
function healthSummary(c) {
  const result = c.healthStatus;
  return `${c.label || c.name}: ${!result ? 'Waiting for sample' : result.verification === 'unverified' ? result.error : result.ok ? `Healthy · ${result.latency}ms` : `Failed ${result.failures} checks${result.error ? ': '+result.error : ''}`}`;
}
function detailMetadata(s) {
  const bindings = (s.components || [s]).flatMap(c => c.listeners?.length ? c.listeners.map(l => `${l.protocol.toUpperCase()} ${l.address}:${l.port}`) : c.verifiedEndpoint ? [`TCP ${c.verifiedEndpoint.address}:${c.verifiedEndpoint.port} · owned connection verified`] : []);
  return `<dl class="server-meta"><div class="meta-cell"><dt>Listening address</dt><dd>${esc(bindings.length ? [...new Set(bindings)].join(', ') : s.state === 'unverified' ? 'Another program is reported on the health-check port' : 'No listening port detected yet')}</dd></div><div class="meta-cell"><dt>Uptime</dt><dd>${s.startedAt ? duration((Date.now() - s.startedAt) / 1000) : 'Unknown / no verified start time'}</dd></div><div class="meta-cell"><dt>Processes</dt><dd>${s.processCount || 0} · CPU ${percent(s.cpu)} · RAM ${bytes(s.memory)}</dd></div><div class="meta-cell"><dt>Application health</dt><dd>${esc((s.components || [s]).filter(c => c.health).map(healthSummary).join(' · ') || 'Not configured')}</dd></div><div class="meta-cell meta-cell-wide"><dt>Storage directory</dt><dd><code>${esc(s.storagePath || s.cwd)}</code></dd></div></dl>`;
}
function updateDetailMetrics(s) {
  const detail = $('.server-detail'); if (!detail) return;
  $('.status', detail).outerHTML = badge(s);
  const metrics = detail.querySelectorAll('.detail-metric');
  metrics[0].textContent = s.pid ? `PID ${s.pid}` : 'No process';
  metrics[1].textContent = s.port ? `${s.protocol.toUpperCase()} :${s.port}` : s.type === 'bot' ? 'No listening port required' : 'Port not configured';
  $('.server-meta', detail).outerHTML = detailMetadata(s);
  $('.modal-actions .row-actions', detail).innerHTML = actions(s);
  if (s.components && $('.component-table', detail)) $('.component-table', detail).outerHTML = componentTable(s);
  const progress = $('.plan-progress', detail);
  if (progress) { progress.hidden = !s.currentStep; progress.textContent = s.currentStep; }
}
function renderLogOutput(forceScroll = false) {
  const el = $('#log-output'); if (!el) return;
  const atEnd = forceScroll || el.scrollTop + el.clientHeight >= el.scrollHeight - 35;
  const filter = $('#log-filter')?.value || '';
  if (window.HavenServerTools?.formatConsoleHtml) {
    el.innerHTML = lastLogText ? window.HavenServerTools.formatConsoleHtml(lastLogText, filter) : esc('No log output yet.');
  } else {
    el.textContent = lastLogText;
  }
  if (atEnd) el.scrollTop = el.scrollHeight;
}
async function refreshLogs(force = false) {
  const id = selectedId, requestedProcess = selectedLogProcess; if (!id) return;
  const route = logRoute(id), cursor = logCursors.get(route);
  const result = await api(route + (!force && cursor ? `${route.includes('?') ? '&' : '?'}cursor=${cursor}` : ''));
  const el = $('#log-output'); if (!el || selectedId !== id || selectedLogProcess !== requestedProcess) return;
  if (result.cursor) logCursors.set(route,result.cursor);
  if (result.unchanged) return;
  lastLogText = result.text || '';
  renderLogOutput(force);
}
function connectDialog(provider) {
  const cf = provider === 'cloudflare';
  showModal(modalHead('INTEGRATION', cf ? 'Connect Cloudflare' : 'Connect Spaceship') + `<form id="credentials-form" data-provider="${provider}"><p>${cf ? 'Use Zone > Zone > Read and Zone > DNS > Edit for your domains. Zone > Analytics > Read enables traffic graphs. Automatic tunnels also need Account > Cloudflare Tunnel > Edit. For Haven remote access, add Account > Access: Organizations > Read and Account > Access: Apps and Policies > Edit, and complete Cloudflare Zero Trust onboarding once in the same account.' : 'Create credentials with domains:read. Changing nameservers also requires domains:write.'}</p>${cf ? '<label for="api-token">API-token</label><input id="api-token" name="token" type="password" required autocomplete="off">' : '<label for="api-key">API-key</label><input id="api-key" name="key" type="password" required autocomplete="off"><label for="api-secret">API-secret</label><input id="api-secret" name="secret" type="password" required autocomplete="off">'}<p class="fine-print">Encrypted using Windows DPAPI for this Windows account and computer. Saving credentials does not validate the connection.</p><a class="text-button" href="${cf ? 'https://dash.cloudflare.com/profile/api-tokens' : 'https://www.spaceship.com/application/api-manager/'}" target="_blank" rel="noopener noreferrer">Open API settings ${icon('arrow')}</a><div class="modal-actions"><span></span><button class="button primary" type="submit">Save encrypted credentials</button></div></form>`);
}
function recordDialog(r = {}) {
  const zone = zones.find(z => z.id === selectedZone);
  showModal(modalHead('CLOUDFLARE DNS', r.id ? 'Edit DNS record' : 'Add DNS record') + `<form id="record-form" data-id="${r.id || ''}"><div class="form-grid"><div><label for="record-type">Type</label><select id="record-type" name="type">${['A', 'AAAA', 'CNAME', 'TXT', 'MX'].map(t => `<option ${t === r.type ? 'selected' : ''}>${t}</option>`).join('')}</select></div><div><label for="record-ttl">TTL (1 = automatic)</label><input id="record-ttl" name="ttl" type="number" value="${r.ttl || 1}"></div><div class="full"><label for="record-name">Full hostname</label><input id="record-name" name="name" required value="${esc(r.name || zone?.name)}"></div><div class="full"><label for="record-content">Value / IP address</label><textarea id="record-content" name="content" required rows="2">${esc(r.content)}</textarea></div><div><label for="record-priority">MX priority</label><input id="record-priority" name="priority" type="number" value="${r.priority ?? 10}"></div><div class="checkbox-row"><label><input name="proxied" type="checkbox" ${r.proxied ? 'checked' : ''}> Cloudflare proxy (A/AAAA/CNAME)</label></div></div><div class="notice">Game servers should use DNS only. Websites also need a reverse proxy or tunnel to route the hostname to the correct local port.</div><div class="modal-actions"><button class="button" type="button" data-action="close">Cancel</button><button class="button primary" type="submit">${r.id ? 'Apply changes' : 'Create record'}</button></div></form>`);
}
function confirmDialog(title, text, onConfirm, danger = false) {
  showModal(modalHead('CONFIRM ACTION', esc(title)) + `<p>${esc(text)}</p><div class="modal-actions"><button class="button" data-action="close">Cancel</button><button class="button ${danger ? 'danger' : 'primary'}" id="confirm-action">Confirm</button></div>`);
  $('#confirm-action').addEventListener('click', async event => { event.currentTarget.disabled = true; try { await onConfirm(); } catch (e) { toast(e.message, true); if ($('#confirm-action')) $('#confirm-action').disabled = false; } });
}
async function loadDomains() { await window.HavenDashboardUI.loadDomains(); window.HavenTunnelUI?.reload(); }
document.addEventListener('input', event => {
  if (event.target.id === 'search') { query = event.target.value; renderServices(); }
  if (event.target.id === 'log-filter') renderLogOutput(false);
});
document.addEventListener('change', async event => {
  try {
    if (event.target.id === 'project-path') $('#detect-form [type="submit"]').disabled = !event.target.value;
    if (event.target.id === 'log-process') { selectedLogProcess = event.target.value; await refreshLogs(true); }
    if (event.target.id === 'zone-select') await window.HavenDashboardUI.loadRecords(event.target.value);

  } catch (e) { toast(e.message, true); }
});
document.addEventListener('click', async event => {
  const nav = event.target.closest('[data-page]'); if (nav) { page = nav.dataset.page; query = ''; render(); if (nav.dataset.settingsSection) window.HavenManagerUI.showTab(nav.dataset.settingsSection); window.scrollTo(0,0); return; }
  const button = event.target.closest('[data-action]'); if (!button || button.disabled) return;
  const { action, id } = button.dataset;
  try {
    if (action === 'close') return closeModal();
    if (action === 'add') return addDialog();
    if (action === 'import') return importDialog();
    if (action === 'import-game') return importDialog('game');
    if (action === 'add-bot') return importDialog('bot');
    if (action === 'manual-bot') return serviceForm({type:'bot',name:'My bot',args:['bot.js'],shutdown:'ctrlC'});
    if (action === 'discover-bots') { closeModal(); page = 'bots'; render(); return window.HavenBotUI.scan(); }
    if (action === 'new-game') return gameDialog();
    if (action === 'add-vite-frontend') {
      const form = $('#service-form'), id = form.dataset.id, setupKey = form.dataset.setupKey;
      button.disabled = true;
      const plan = await api('/frontend-plan','POST',serviceFormValue(form));
      serviceForm({...plan,id:id || undefined,state:state.services.find(s => s.id === id)?.state},setupKey);
      toast('Frontend on 5173 added to the plan. Save settings to apply it.');
      return;
    }
    if (action === 'detect-plan') {
      const form = $('#service-form'), data = Object.fromEntries(new FormData(form));
      button.disabled = true;
      const targetCwd = data.storagePath || data.cwd;
      const prevService = form.dataset.id ? state.services.find(s => s.id === form.dataset.id) : null;
      const detected = await api('/detect', 'POST', { cwd: targetCwd, type:data.type });
      const prevAutomation = JSON.parse(form.dataset.automation || '{}');
      if (prevService && prevService.cwd && targetCwd && prevService.cwd.toLowerCase() !== targetCwd.toLowerCase() && prevAutomation.deploy) {
        delete prevAutomation.deploy.repository;
      }
      detected.automation = prevAutomation;
      serviceForm({ ...detected, id: form.dataset.id || undefined, name: data.name || detected.name, domain: data.domain || '', group: data.group || '', autoStart: data.autoStart === 'on', autoRestart: data.autoRestart === 'on', env: JSON.parse(data.env || '{}') });
      return;
    }
    if (action === 'edit') return serviceForm(state.services.find(s => s.id === id));
    if (action === 'logs') return await logsDialog(id);
    if (action === 'take-ownership') {
      button.disabled = true;
      const review = await api(`/services/${id}/ownership`,'POST',{});
      if (review.recovered) { await refresh(); toast('Reconnected to the verified Haven process. No restart was needed.'); return; }
      const service = state.services.find(s => s.id === id);
      showModal(modalHead('TAKE PROCESS OWNERSHIP',esc(service?.name || 'Project')) + `<p class="notice warning">${esc(review.warning)}</p><div class="modal-bento-section"><h3>Reviewed ${service?.type === 'bot' ? 'bot' : 'listening'} processes to stop</h3><p class="fine-print">Only these reviewed ${service?.type === 'bot' ? 'bot' : 'listening'} processes will be stopped:</p><ul class="ownership-list">${review.processes.map(p => `<li><strong>${esc(p.name)} · PID ${p.pid}</strong><br><code>${esc(p.executable)}</code><br>${esc(p.ports.join(', '))}<br><small>Started ${esc(p.created)}</small></li>`).join('')}</ul></div><div class="modal-bento-section"><h3>Haven startup configuration</h3><p class="fine-print">Haven will then use the saved Startup settings and persistent configuration:</p><ul class="ownership-list">${review.startup.map(p => `<li><strong>${esc(p.name)}</strong>: <code>${esc(p.executable)}</code><br><code>${esc(p.cwd)}</code></li>`).join('')}</ul></div><label class="checkbox-row"><input id="ownership-confirm" type="checkbox"> I disabled competing launchers and accept stopping these processes, including possible loss of unsaved work.</label><p id="ownership-result" role="status"></p><div class="modal-actions"><button class="button" data-action="close">Cancel</button><button class="button danger" id="ownership-takeover" disabled>Stop reviewed processes & start with Haven</button></div>`);
      const confirm = $('#ownership-confirm'), take = $('#ownership-takeover');
      confirm.addEventListener('change',() => {take.disabled = !confirm.checked;});
      take.addEventListener('click',async () => {
        take.disabled = true; confirm.disabled = true;
        try {
          await api(`/services/${id}/ownership/takeover`,'POST',{token:review.token,confirmRestart:confirm.checked});
          closeModal(); await refresh(); toast('Project started through Haven. Future starts and restarts use Haven.');
        } catch (error) {
          if ($('#ownership-result')) $('#ownership-result').textContent = `${error.message} Close this dialog and review ownership again before retrying.`;
          await refresh();
        }
      });
      return;
    }
    if (action === 'pause-logs') { logsPaused = !logsPaused; button.textContent = logsPaused ? 'Resume' : 'Pause'; return; }
    if (action === 'connect-cf') return connectDialog('cloudflare');
    if (action === 'connect-spaceship') return connectDialog('spaceship');
    if (action === 'force-stop') {
      const s = state.services.find(s => s.id === id) || {};
      return confirmDialog(`Force stop ${s.name || 'project'}?`, `This cancels any start, stop or restart that is still running and immediately ends every process Haven started for this project. ${isGame(s) ? 'Unsaved world progress since the last autosave can be lost. ' : ''}You can start it again afterwards.`, async () => {
        projectActionSeq.set(id, (projectActionSeq.get(id) || 0) + 1);
        await api(`/services/${id}/force-stop`, 'POST', {}); pendingProjectActions.delete(id); closeModal(); await refresh(); toast('Project force-stopped. You can start it again.');
      }, true);
    }
    if (action === 'start' || action === 'stop' || action === 'restart') {
      const current = state.services.find(s=>s.id===id) || {}, activity = projectActivity(current);
      if (activity?.active && !(action === 'stop' && activity.status === 'waiting' && !current.busy)) return;
      const seq = (projectActionSeq.get(id) || 0) + 1; projectActionSeq.set(id, seq);
      const pending = {action,phase:action === 'start' ? 'starting' : 'stopping',status:'running',startedAt:Date.now()};
      pendingProjectActions.set(id,pending);button.disabled = true;
      if (projectPages.includes(page)) renderServices();
      try {
        const result = await api(`/services/${id}/${action}`, 'POST', {});
        if (projectActionSeq.get(id) !== seq) return;
        if (result.id === id) state.services = state.services.map(s=>s.id===id ? {...s,...result} : s);
        if (result.activity) pendingProjectActions.delete(id); else pendingProjectActions.set(id,{...pending,phase:'complete',status:'complete',finishedAt:Date.now()});
        toast(action === 'stop' ? 'Project stopped.' : result.state === 'starting' ? 'Process started. Waiting for readiness.' : action === 'restart' ? 'Project restarted.' : 'Project started.');
      } catch (error) {
        if (projectActionSeq.get(id) !== seq) return;
        pendingProjectActions.set(id,{...pending,phase:'error',status:'error',error:error.message,finishedAt:Date.now()}); throw error;
      }
      finally { if (projectPages.includes(page)) renderServices(); }
      if (selectedId) { const oldId = selectedId; await refresh(); await logsDialog(oldId); } else await refresh();
      return;
    }
    if (action === 'discover') {
      importDialog(); $('#discovered').innerHTML = '<p class="fine-print">Discovering projects…</p>';
      const projects = await api('/discover', 'POST', {});
      const holder = $('#discovered'); if (!holder) return;
      holder.innerHTML = projects.length ? `<div class="discovered-list">${projects.map((p, i) => `<button class="choice compact" data-index="${i}"><strong>${esc(p.name)}</strong><code>${esc(p.cwd)}</code>${icon('chevron')}</button>`).join('')}</div>` : '<p class="fine-print">No projects found. Use Choose folder above to select your project.</p>';
      holder.querySelectorAll('button').forEach(el => el.addEventListener('click', () => serviceForm(projects[Number(el.dataset.index)]))); return;
    }
    if (action === 'delete-service') { const s = state.services.find(s => s.id === id); return confirmDialog('Remove project?', `${s.name} will be removed from Haven. Project files and world data will remain on disk.`, async () => { await api(`/services/${id}`, 'DELETE'); closeModal(); await refresh(); toast('Project removed from Haven.'); }, true); }
    if (action === 'download-logs') { const result = await api(logRoute(id)); const url = URL.createObjectURL(new Blob([result.text], { type: 'text/plain' })); const link = document.createElement('a'); link.href = url; link.download = 'haven-server.log'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); return; }
    if (action === 'load-domains') { button.disabled = true; await loadDomains(); return; }
    if (action === 'add-record') return recordDialog();
    if (action === 'edit-record') { const r = dnsRecords.find(r => r.id === id); if (!['A', 'AAAA', 'CNAME', 'TXT', 'MX'].includes(r.type)) throw new Error('Edit this record type in the Cloudflare dashboard.'); return recordDialog(r); }
    if (action === 'delete-record') { const r = dnsRecords.find(r => r.id === id); return confirmDialog('Delete DNS record?', `${r.type} ${r.name} → ${r.content}. This changes live DNS and may affect availability.`, async () => { await api(`/cloudflare/zones/${selectedZone}/records/${id}`, 'DELETE'); closeModal(); await loadDomains(); toast('DNS record deleted.'); }, true); }
    if (action === 'nameservers') {
      const d = domains[Number(button.dataset.index)];
      showModal(modalHead('SPACESHIP', `Nameservers for ${esc(d.name)}`) + `<form id="nameservers-form" data-domain="${esc(d.name)}"><label for="nameserver-hosts">Two to six hostnames, one per line</label><textarea id="nameserver-hosts" name="hosts" rows="5" required>${esc(d.nameservers?.hosts?.join('\n'))}</textarea><div class="notice warning">This replaces the nameservers of your live domain. All DNS records must already exist at the new provider. Email delivery may also be affected.</div><div class="modal-actions"><button class="button" type="button" data-action="close">Cancel</button><button class="button primary" type="submit">Review changes</button></div></form>`); return;
    }
    if (action === 'enable-startup' || action === 'disable-startup') { button.disabled = true; await api('/startup', 'POST', { enabled: action === 'enable-startup' }); toast(action === 'enable-startup' ? 'Haven will start in the background after sign-in.' : 'Haven startup disabled.'); render(); return; }
    if (action === 'scan-storage') { await api('/storage/scan', 'POST', {}); toast('Storage usage is being recalculated in the background.'); }
  } catch (e) { toast(e.message, true); }
  finally { if (button.isConnected) button.disabled = false; }
});
document.addEventListener('submit', async event => {
  const form = event.target; if (!form.id.endsWith('-form')) return;
  event.preventDefault(); const submit = $('[type="submit"]', form); if (submit) submit.disabled = true;
  const data = Object.fromEntries(new FormData(form));
  try {
    if (form.id === 'detect-form') serviceForm(await api('/detect', 'POST', data));
    if (form.id === 'clone-form') {
      const label = submit.innerHTML; submit.textContent = 'Cloning repository…';
      try { const detected = await api('/clone', 'POST', data); serviceForm(detected); toast(`Cloned into ${detected.cwd}. Review the detected settings.`); }
      finally { if (submit.isConnected) submit.innerHTML = label; }
    }
    if (form.id === 'service-form') {
      const service = serviceFormValue(form,data);
      const id = form.dataset.id, setupKey = form.dataset.setupKey; const saved = await api(id ? `/services/${id}` : '/services', id ? 'PUT' : 'POST', service); closeModal(); await refresh(); if (setupKey) await window.HavenOnboarding.projectSaved(setupKey,saved.id); toast('Project saved.');
    }
    if (form.id === 'game-form') { await api('/games', 'POST', window.HavenGameUI.collect(form,data)); closeModal(); page = 'games'; await refresh(); toast('Installation started. Follow progress under Game servers.'); }
    if (form.id === 'credentials-form') { await api(`/integrations/${form.dataset.provider}`, 'POST', data); closeModal(); await refresh(); render(); await loadDomains(); toast('Credentials saved. Provider data refreshed.'); }
    if (form.id === 'record-form') {
      const id = form.dataset.id, zone = selectedZone, payload = { ...data, proxied: data.proxied === 'on' };
      confirmDialog(id ? 'Update DNS record?' : 'Create DNS record?', `${payload.type} ${payload.name} → ${payload.content}. This change will be sent directly to Cloudflare.`, async () => { await api(`/cloudflare/zones/${zone}/records${id ? `/${id}` : ''}`, id ? 'PUT' : 'POST', payload); closeModal(); await loadDomains(); toast('DNS record saved.'); });
    }
    if (form.id === 'nameservers-form') {
      const domain = form.dataset.domain, hosts = data.hosts.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
      confirmDialog('Replace nameservers?', `${domain} will use ${hosts.join(', ')}. Make sure DNS is configured at the new provider.`, async () => { await api('/spaceship/nameservers', 'PUT', { domain, hosts }); closeModal(); await loadDomains(); toast('Nameservers updated. DNS propagation may take time.'); });
    }
  } catch (e) { toast(e.message, true); }
  finally { if (submit?.isConnected) submit.disabled = false; }
});
$('#modal').addEventListener('close', () => { selectedId = null; });
$('#modal').addEventListener('click', event => { if (event.target === $('#modal')) { const r = $('#modal').getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) closeModal(); } });
window.addEventListener('DOMContentLoaded', () => {
  refresh();
  let lastRefresh = Date.now();
  setInterval(() => { const active = state?.services.some(s=>projectActivity(s)?.active); if (Date.now() - lastRefresh >= (document.hidden ? 15000 : active ? 1000 : 3000)) { lastRefresh = Date.now(); refresh(); } },1000);
}, { once: true });

