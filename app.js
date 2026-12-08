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
  wheel: '<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.8"/><path d="M12 2.5v7.7M12 13.8v7.7M2.5 12h7.7M13.8 12h7.7M5.3 5.3l5.4 5.4M13.3 13.3l5.4 5.4M18.7 5.3l-5.4 5.4M10.7 13.3l-5.4 5.4"/>',
  shield: '<path d="m12 2 9 4v6c0 5-9 10-9 10S3 17 3 12V6Z"/><path d="m8 12 3 3 5-6"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 21h16"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  command: '<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3Z"/>',
};
// Placeholder frames shown while something loads; the shapes match what will appear.
function skeleton(kind = 'lines', count = 3) {
  const n = Math.max(1, count), lines = Array.from({ length:n }, (_, i) => `<span class="sk sk-line" data-sk="${i % 4}"></span>`).join('');
  const body = kind === 'cards' ? Array.from({ length:n }, () => '<span class="sk sk-card"><span class="sk sk-dot"></span><span class="sk sk-line" data-sk="1"></span><span class="sk sk-line" data-sk="3"></span></span>').join('')
    : kind === 'stats' ? Array.from({ length:n }, () => '<span class="sk sk-stat"><span class="sk sk-line" data-sk="2"></span><span class="sk sk-num"></span></span>').join('')
    : kind === 'rows' ? Array.from({ length:n }, () => '<span class="sk sk-row"><span class="sk sk-dot"></span><span class="sk sk-line" data-sk="0"></span><span class="sk sk-pill"></span></span>').join('')
    : lines;
  return `<span class="skeleton skeleton-${kind}" role="status" aria-label="Loading">${body}</span>`;
}
// A short pulsing bar for status text that is still loading, such as a "Synced …" pill or a caption.
function skeletonInline(cls = '') { return `<span class="sk sk-inline ${cls}" role="status" aria-label="Loading"></span>`; }
function icon(name, cls = '') { return `<svg class="icon ${cls}" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.globe}</svg>`; }
// Connection state for the icon rail; the top bar that normally shows it is hidden on wide screens.
document.querySelector('.sidebar-bottom')?.insertAdjacentHTML('afterbegin','<span class="rail-connection" id="rail-connection" role="img" aria-label="Connecting…" title="Connecting…"><span class="machine-dot"></span></span>');
function syncRailConnection() {
  const rail = document.querySelector('#rail-connection'), source = document.querySelector('.connection'); if (!rail || !source) return;
  const label = document.querySelector('#connection-label').textContent;
  rail.title = label; rail.setAttribute('aria-label', label); rail.classList.toggle('offline', source.classList.contains('offline'));
}
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const bytes = (n, digits = 1) => { if (n === null || n === undefined || !Number.isFinite(n)) return '—'; if (n === 0) return '0 B'; const unit = Math.min(4, Math.floor(Math.log(Math.max(1, n)) / Math.log(1024))); return `${(n / 1024 ** unit).toLocaleString('en-GB', { maximumFractionDigits: digits })} ${['B', 'KB', 'MB', 'GB', 'TB'][unit]}`; };
const percent = n => n === null || n === undefined ? '—' : `${n.toLocaleString('en-GB', { maximumFractionDigits: 1 })}%`;
const duration = seconds => seconds > 86400 ? `${Math.floor(seconds / 86400)}d ${Math.floor(seconds % 86400 / 3600)}h` : seconds > 3600 ? `${Math.floor(seconds / 3600)}h ${Math.floor(seconds % 3600 / 60)}m` : `${Math.max(0, Math.floor(seconds / 60))}m`;
const stateLabels = { running: 'Online', unverified:'Readiness unverified', unhealthy:'Unhealthy', external: 'Unmanaged', starting: 'Starting', preparing: 'Preparing', partial: 'Partially running', stopped: 'Offline', stopping: 'Stopping', retrying: 'Restart scheduled', error: 'Needs attention' };
const typeLabels = { bot:'Bot', website: 'Website', minecraft: 'Minecraft Java', valheim: 'Valheim', ark: 'ARK: Survival Evolved', palworld:'Palworld', rust:'Rust', steamcmd:'SteamCMD game server', custom: 'Custom server' };
const titles = { project: 'Project', overview: 'Projects', websites: 'Websites', games: 'Game servers', bots:'Bots', monitor:'Monitoring', domains: 'Domains & DNS', traffic: 'Website traffic', settings: 'Settings', operations:'Updates & backups', network:'Connections' };
// Pages that share one heading and switch with tabs underneath it.
const pageSections = [
  { title:'Projects', tabs:[['overview','All'],['websites','Websites'],['games','Game servers'],['bots','Bots']] },
  { title:'Public access', tabs:[['domains','Domains &amp; DNS'],['network','Connections'],['traffic','Traffic']] },
];
let restoredPage = '';
try { restoredPage = sessionStorage.getItem('haven-restart-page') || ''; sessionStorage.removeItem('haven-restart-page'); } catch {}
/* The address bar carries page, tab and project (#/domains, #/project/<id>/settings, #/settings/updates), so reload,
   back/forward and shared links land on the same view. The sessionStorage restart keys stay as a fallback. */
const projectTabs = ['overview','maintenance','settings'], settingsTabs = ['startup','updates','notifications','monitoring','advanced'];
function parseRoute(hash = location.hash) {
  const [p = '', a = '', b = ''] = String(hash).replace(/^#\/?/, '').split('/').map(part => { try { return decodeURIComponent(part); } catch { return ''; } });
  if (p === 'project' && a) return { page:'project', project:a, tab:projectTabs.includes(b) ? b : 'overview' };
  if (p && p !== 'project' && Object.hasOwn(titles, p)) return { page:p, tab:p === 'settings' && settingsTabs.includes(a) ? a : '' };
  return null;
}
const initialRoute = parseRoute();
let pendingProjectTab = '';
if (initialRoute) {
  restoredPage = initialRoute.page;
  // project-ui.js and manager-ui.js load after this file and pick these keys up.
  try {
    if (initialRoute.project) sessionStorage.setItem('haven-restart-project', initialRoute.project);
    if (initialRoute.tab && initialRoute.page === 'settings') sessionStorage.setItem('haven-restart-settings-tab', initialRoute.tab);
  } catch {}
  if (initialRoute.project && initialRoute.tab !== 'overview') pendingProjectTab = initialRoute.tab;
}
let state = null, page = Object.hasOwn(titles,restoredPage) ? restoredPage : 'overview', query = '', selectedId = null, selectedLogProcess = '', logsPaused = false, reloadingManager = false;
let zones = [], dnsRecords = [], domains = [], selectedZone = '', traffic = null;
const logCursors = new Map();
let lastLogText = '';
const pendingProjectActions = new Map();
const projectActionSeq = new Map();
// Start/stop/restart requests wait here until polled /state confirms the result.
const statusWatch = new Map();
function resolveStatusWatches() {
  for (const [id, watch] of statusWatch) {
    const s = state?.services.find(item => item.id === id), pending = pendingProjectActions.get(id);
    if (!s || projectActionSeq.get(id) !== watch.seq) { statusWatch.delete(id); continue; }
    const remoteBusy = s.busy || ['running','waiting'].includes(s.activity?.status), up = ['running','unverified'].includes(s.state);
    if (remoteBusy || !up) watch.sawChange = true;
    const failed = !remoteBusy && s.state === 'error' && Date.now() - watch.since > 6000 || s.activity?.status === 'error' && s.activity.startedAt >= watch.since - 2000;
    const done = !remoteBusy && (watch.action === 'stop' ? s.state === 'stopped' : up && (watch.action === 'start' || watch.sawChange || Date.now() - watch.since > 8000));
    const finish = status => { statusWatch.delete(id); if (pending && !pending.finishedAt) pendingProjectActions.set(id, {...pending, phase:status, status, finishedAt:Date.now()}); };
    if (failed) { finish('error'); toast(`${watch.name} did not ${watch.action}. Open the logs for details.`, true); }
    else if (done) { finish('complete'); toast(watch.action === 'stop' ? `${watch.name} stopped.` : watch.action === 'restart' ? `${watch.name} restarted and is running.` : `${watch.name} is running.`); }
    else if (Date.now() - watch.since > 120000) { statusWatch.delete(id); if (pending && !pending.finishedAt) pendingProjectActions.delete(id); toast(`${watch.name} did not report a new status within 2 minutes. Open it to check the console.`, true); }
  }
}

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
  // Network failures and non-JSON replies (proxy error pages, HTML) become plain-language errors, never raw exception text.
  const unreachable = () => Object.assign(new Error('Cannot reach Stuurhut. Check the connection and try again.'),{code:'NETWORK',network:true});
  try {
    if (!response) response = await request();
    if (response.status === 403) { await fetch('/',{cache:'no-store'}); response = await request(); }
  } catch { throw unreachable(); }
  if (!response) throw unreachable();
  let result;
  try { const text = await response.text(); result = text ? JSON.parse(text) : {}; if (!result || typeof result !== 'object') throw 0; }
  catch { throw Object.assign(new Error(`Stuurhut returned an unexpected response (HTTP ${response.status}).`),{code:'BAD_RESPONSE',status:response.status}); }
  if (response.status === 401 && result.passwordRequired) window.HavenServerTools?.promptUnlock(result.error);
  if (!response.ok) throw Object.assign(new Error(typeof result.error === 'string' && result.error ? result.error : `Request failed (HTTP ${response.status}).`),{code:result.code,issues:result.issues,status:response.status});
  return result;
}
// Raw JS exception text ("Cannot read properties of undefined…") is never shown to people.
const technicalError = /\b(TypeError|SyntaxError|ReferenceError|RangeError)\b|Cannot read propert|is not a function|is not defined|is not iterable|of (undefined|null) \(reading|Unexpected token|JSON\.parse|Failed to fetch|NetworkError|Load failed/i;
function userMessage(message) {
  const text = String(message ?? '').trim();
  if (/Failed to fetch|NetworkError|Load failed/i.test(text)) return 'Cannot reach Stuurhut. Check the connection and try again.';
  return technicalError.test(text) ? 'Something went wrong in Stuurhut. Try again, or reload the window.' : text;
}
function toast(message, error = false) {
  if (error) message = userMessage(message);
  if (window.HavenSileo?.toast) return window.HavenSileo.toast(message, error);
  const el = document.createElement('div'); el.className = `toast ${error ? 'error' : ''}`; el.textContent = message; $($('#modal').open ? '#modal-toasts' : '#toasts').append(el); setTimeout(() => el.remove(), error ? 10000 : 4500);
}
/* Modal shell: one <dialog>. Remembers its opener, starts at the top, keeps earlier toasts visible
   above the backdrop and asks before Escape/backdrop throw away edited fields. */
let modalOpener = null, modalOpenerSel = '', modalDirty = false, lastOutsideFocus = null, lastOutsideFocusAt = 0;
document.addEventListener('focusin', event => { if (!event.target.closest?.('#modal')) { lastOutsideFocus = event.target; lastOutsideFocusAt = Date.now(); } }, true);
function moveToasts(from, to) { const target = $(to); if (target) $(from)?.querySelectorAll(':scope > *:not(.is-leaving)').forEach(node => target.append(node)); }
// A stable way to find the opener again if a re-render replaced it (⋯ menu items vanish when the menu closes).
function openerSelector(el) {
  if (!el?.dataset) return '';
  const q = v => CSS.escape(v);
  if (el.id) return `#${q(el.id)}`;
  if (el.dataset.focusKey) return `#main [data-focus-key="${q(el.dataset.focusKey)}"]`;
  if (el.dataset.rowMenu) return `[data-row-menu="${q(el.dataset.rowMenu)}"]`;
  if (el.closest('.row-menu') && el.dataset.id) return `[data-row-menu="${q(el.dataset.id)}"]`;
  if (el.dataset.action) return `#main [data-action="${q(el.dataset.action)}"]${el.dataset.id ? `[data-id="${q(el.dataset.id)}"]` : ''}`;
  if (el.dataset.page) return `.sidebar [data-page="${q(el.dataset.page)}"]`;
  return '';
}
function showModal(html, wide = false) {
  const modal = $('#modal'), wasOpen = modal.open;
  if (!wasOpen) {
    let active = document.activeElement;
    if (!active || active === document.body || modal.contains(active) || !active.isConnected) active = Date.now() - lastOutsideFocusAt < 8000 ? lastOutsideFocus : null;
    if (active?.closest?.('.row-menu')) active = document.querySelector('[data-row-menu][aria-expanded="true"]') || active;
    modalOpener = active && active !== document.body ? active : null; modalOpenerSel = openerSelector(modalOpener);
  }
  modal.classList.toggle('wide', wide);
  if (!wasOpen) $('#modal-toasts').innerHTML = '';
  $('#modal-content').innerHTML = html;
  modalDirty = false;
  if (!wasOpen) { modal.showModal(); moveToasts('#toasts', '#modal-toasts'); }
  modal.scrollTop = 0; $('#modal-content').scrollTop = 0;
  // After swapping content in an open dialog the old focus target is gone: land on the first field, else the heading.
  // A fresh dialog starts on its first field instead of the close button (desktop only, so phones don't pop the keyboard).
  if (wasOpen && (!document.activeElement || document.activeElement === document.body || !modal.contains(document.activeElement))) focusModalStart();
  else if (!wasOpen && document.activeElement?.matches?.('#modal [data-action="close"]') && matchMedia('(pointer: fine)').matches) focusModalStart(true);
}
function focusModalStart(fieldOnly = false) {
  const modal = $('#modal'); if (!modal.open) return;
  const field = [...modal.querySelectorAll('#modal-content :is(input:not([type=hidden]):not([type=checkbox]):not([type=radio]),select,textarea):not(:disabled):not([readonly])')].find(el => el.checkVisibility ? el.checkVisibility() : el.offsetParent);
  const title = modal.querySelector('#modal-content h2');
  const target = field || (fieldOnly ? null : title); if (!target) return;
  if (target === title && !title.hasAttribute('tabindex')) title.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
}
function closeModal() {
  if ($('#modal').open) $('#modal').close();
  afterModalClose();
}
// Also runs from the dialog's own close event, so a close from anywhere returns toasts and focus and forgets the
// dialog's state (logs project, back step, saved log view). Idempotent, and a no-op once another dialog is open.
function afterModalClose() {
  if ($('#modal').open) return;
  selectedId = null; serviceBack = null; logView = null;
  moveToasts('#modal-toasts', '#toasts'); modalDirty = false;
  const opener = modalOpener?.isConnected && !modalOpener.closest('.row-menu') ? modalOpener : modalOpenerSel ? document.querySelector(modalOpenerSel) : null;
  modalOpener = null; modalOpenerSel = '';
  const lost = !document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected || document.activeElement.closest('.row-menu');
  if (opener && !opener.closest('[inert],[hidden]') && (lost || document.activeElement === opener)) opener.focus({ preventScroll: true });
}
// Escape and backdrop clicks go through here; edited forms ask first with an inline question.
function requestCloseModal() {
  if (!$('#modal').open) return;
  const asking = $('#modal-discard');
  if (asking) { asking.remove(); focusModalStart(); return; }
  if (!modalDirty) return closeModal();
  $('#modal-content').insertAdjacentHTML('afterbegin', `<div class="modal-discard" id="modal-discard" role="alertdialog" aria-labelledby="modal-discard-title" aria-describedby="modal-discard-text"><div><strong id="modal-discard-title">Discard changes?</strong><span id="modal-discard-text">Your edits in this dialog will be lost.</span></div><div class="modal-discard-actions"><button type="button" class="button" data-discard-keep>Keep editing</button><button type="button" class="button danger" data-discard-confirm>Discard</button></div></div>`);
  $('#modal').scrollTop = 0; $('#modal-content').scrollTop = 0;
  $('#modal-discard [data-discard-keep]').focus({ preventScroll: true });
}
function modalHead(eyebrow, title) { return `<div class="modal-head"><div><div class="eyebrow">${eyebrow}</div><h2 id="modal-title">${title}</h2></div><button class="icon-button" data-action="close" aria-label="Close">${icon('close')}</button></div>`; }
const needsAttention = s => !window.HavenAdminTools?.inMaintenance?.(s.id) && (['error','unhealthy','partial','retrying','unverified'].includes(s.state) || !!window.HavenOperationsUI?.hasUpdateError(s));
function projectsFor(view) {
  if (!state) return [];
  const list = state.services.filter(s => !s.cloudflareTunnel).filter(s => view === 'games' ? isGame(s) : view === 'bots' ? s.type === 'bot' : view === 'websites' ? !isGame(s) && s.type !== 'bot' : true);
  if (['websites','overview'].includes(view) && state.haven) list.unshift(state.haven);
  return list;
}
function sectionTabs(section) {
  const counted = section.title === 'Projects';
  return `<nav class="page-tabs" aria-label="${section.title} sections">${section.tabs.map(([key,label]) => `<button type="button" class="page-tab${key === page ? ' active' : ''}" data-page="${key}" ${key === page ? 'aria-current="page"' : ''}>${label}${counted ? `<span class="count-pill">${projectsFor(key).length}</span>` : ''}</button>`).join('')}</nav>`;
}
// The first and third arguments are no longer shown; callers in other files still pass them.
function heading(_eyebrow, title, _description, action = '') {
  const section = pageSections.find(item => item.tabs.some(([key]) => key === page));
  // What the page does and its keyboard shortcuts live behind one ? button next to the search and actions.
  const help = helpButton();
  const end = action.includes('<div class="heading-tools">') ? action.replace('<div class="heading-tools">', `<div class="heading-tools">${help}`) : `<div class="heading-tools">${help}${action}</div>`;
  return `<div class="page-heading${section ? ' has-tabs' : ''}"><div class="heading-title"><h1>${section ? section.title : title}</h1></div>${section ? sectionTabs(section) : ''}${end}</div>`;
}
function helpButton() {
  const keys = matchMedia('(pointer: fine)').matches && !matchMedia('(max-width:600px)').matches;
  return `<button type="button" class="help-button" data-page-help aria-haspopup="dialog" aria-expanded="false" aria-label="About this page${keys ? ' and keyboard shortcuts' : ''}" title="Help">?</button>`;
}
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
  if (a.status === 'complete' && (!a.finishedAt || Date.now() - a.finishedAt > 10000)) return '';
  if (a.status === 'unverified') {
    const checks = (s.components || [s]).filter(part => part.healthStatus?.verification === 'unverified');
    const detail = checks.map(part => `${part.label || part.name}: ${part.healthStatus.error || 'Health-check ownership is not verified.'}`).join(' ');
    return `<section class="notice warning" role="status" aria-label="${esc(s.name)} action progress"><strong>Readiness unverified</strong><p>${esc(detail || `The project is running, but Stuurhut cannot yet verify which process answers ${isGame(s) ? 'on its port' : 'its health check'}.`)} Stuurhut will check again.</p><button class="text-button" data-action="logs" data-id="${esc(s.id)}">View logs ${icon('chevron')}</button></section>`;
  }
  const noun = isGame(s) ? 'server' : s.type === 'bot' ? 'bot' : 'website', failed = a.status === 'error', complete = a.status === 'complete', cleanup = a.phase === 'cleanup' && a.active;
  const title = cleanup ? 'Startup failed. Stopping new processes…' : failed ? `${a.action === 'restart' ? 'Restart' : a.action === 'stop' ? 'Stop' : 'Start'} failed` : complete ? a.action === 'restart' ? 'Restart complete' : a.action === 'stop' ? 'Stopped' : 'Started' : `${a.action === 'restart' ? 'Restarting' : a.action === 'stop' ? 'Stopping' : 'Starting'} ${noun}…`;
  const readinessLabel = complete ? 'Ready' : 'Checking readiness';
  const phases = a.action === 'restart' ? ['Stopping','Starting',readinessLabel] : a.action === 'stop' ? ['Stopping','Stopped'] : ['Starting',readinessLabel];
  const step = complete ? phases.length : a.phase === 'stopping' || a.phase === 'queued' ? 0 : a.phase === 'readiness' ? phases.length-1 : a.action === 'restart' ? 1 : 0;
  const message = cleanup ? `${a.detail || 'The application did not become ready.'} Stopping only the processes launched by this attempt. Waiting for graceful shutdown.` : failed ? a.error || 'The action could not finish. Open the logs for details.' : complete ? a.action === 'stop' ? 'The project has stopped.' : `The ${noun} is running.` : a.phase === 'stopping' ? 'Saving data and waiting for processes to stop.' : a.phase === 'preparing' ? `Preparing startup${a.detail || s.currentStep ? ': '+(a.detail || s.currentStep) : ''}.` : a.phase === 'readiness' ? `Waiting for ${a.detail || `the ${noun}`} to become ready.` : a.phase === 'queued' ? 'Waiting to start.' : `Launching ${a.detail || `the ${noun}`}.`;
  const readiness = a.phase === 'readiness' && a.active ? (s.components || [s]).filter(part => part.readinessStatus).map(part => {
    const check = part.readinessStatus, expected = `${protoLabel(check)} :${check.port}`;
    const observed = (check.observed || []).map(port => `${protoLabel(port)} :${port.port}`);
    return `${part.label || part.name}: waiting for ${expected} (timeout ${check.timeoutSec}s).${observed.length ? ` Its process is listening on ${observed.join(', ')} instead. Match the startup port or PORT environment variable to ${check.port}.` : ' No matching listener found yet. Check the logs for its listening address or a startup error.'}`;
  }).join(' ') : '';
  const seconds = a.startedAt ? Math.max(0,Math.floor((Date.now()-a.startedAt)/1000)) : null;
  const elapsed = seconds === null || !a.active ? '' : `<small>${seconds < 60 ? `${seconds}s` : `${Math.floor(seconds/60)}m ${seconds%60}s`} elapsed</small>`;
  const maintenance = maintenanceLocked(s);
  const canForce = !s.self && !s.cloudflareTunnel && !maintenance && s.state !== 'external' && (a.active || failed && s.managed);
  const forceAction = canForce ? `<button class="text-button danger" data-action="force-stop" data-id="${esc(s.id)}">${a.active && a.action === 'start' ? 'Cancel &amp; force stop' : 'Force stop'}</button>` : '';
  return `<section class="project-action-status ${a.active ? 'is-active' : failed ? 'has-error' : 'is-complete'}" role="${failed ? 'alert' : 'status'}" aria-label="${esc(s.name)} action progress"><div class="project-action-heading"><span class="action-indicator">${icon(failed ? 'close' : complete ? 'shield' : 'restart')}</span><strong>${esc(title)}</strong>${elapsed}</div>${!failed && !cleanup ? `<ol class="action-steps">${phases.map((label,index)=>`<li class="${index < step ? 'done' : index === step ? 'current' : ''}" ${index === step ? 'aria-current="step"' : ''}><span></span>${label}</li>`).join('')}</ol>` : ''}<p>${esc(message)}</p>${readiness ? `<p>${esc(readiness)}</p>` : ''}${failed || cleanup || a.active ? `<button class="text-button" data-action="logs" data-id="${esc(s.id)}">View logs ${icon('chevron')}</button>${a.action !== 'stop' && (failed || cleanup || a.phase === 'readiness') ? window.HavenProjectPorts.conflictAction(s,message) : ''}${forceAction}` : ''}</section>`;
}
// Busy without an action of its own: a maintenance job holds the project, so Force stop is not offered.
function maintenanceLocked(s) { return s.busy && !s.activity && !pendingProjectActions.has(s.id); }
function activityClass(s) { return projectActivity(s)?.active ? 'is-action-active' : ''; }
function badge(s) { const a = projectActivity(s), working = a?.active, label = working ? a.phase === 'cleanup' ? 'Stopping' : a.action === 'restart' ? 'Restarting' : a.action === 'stop' ? 'Stopping' : 'Starting' : stateLabels[s.state] || s.state; return `<span class="status ${working ? 'starting action-in-progress' : esc(s.state)}" aria-label="${esc(label)}"><span></span><b class="status-label">${esc(label)}</b></span>`; }
function unmanagedMessage(s) {
  if (s.type === 'bot') return `This bot is already running outside Stuurhut${s.pid ? ` (PID ${s.pid})` : ''}. Start is blocked to prevent a second copy. Disable its original launcher, then use Take ownership to review a restart through Stuurhut. Logs are available once Stuurhut starts it.`;
  const parts = (s.components?.length ? s.components : [s]).filter(part => part.state === 'external');
  const endpoints = [...new Set(parts.flatMap(part => (part.listeners?.length ? part.listeners : [part]).map(listener => {
    const port = listener.port || part.port, pid = listener.pid || part.pid;
    return `${protoLabel(listener.protocol ? listener : part)}${port ? ` :${port}` : ''}${pid ? ` (PID ${pid})` : ''}`;
  })))];
  return `Stuurhut cannot verify ownership of the process using ${endpoints.join(', ') || 'this project’s port'}. It may be a leftover Stuurhut process or one started outside Stuurhut, even with no terminal window open. Use Take ownership to reconnect it or to review moving it under Stuurhut.`;
}
// Start/Stop is disabled while the action runs and cannot hold focus then; the claim brings focus back once it is enabled again.
let focusClaim = '', focusClaimTimer = 0;
const claimTarget = key => $('#main')?.querySelector(`[data-focus-key="${CSS.escape(key)}"]`);
// Keeps checking for up to a minute (the toggle can be disabled again between steps); stops as soon as the user puts focus somewhere else.
function claimFocus(key) {
  focusClaim = key; clearInterval(focusClaimTimer);
  const until = Date.now() + 60000;
  focusClaimTimer = setInterval(() => {
    const active = document.activeElement, idle = !active || active === document.body;
    if (!focusClaim || !idle || Date.now() > until) { if (!idle && active?.dataset?.focusKey !== focusClaim) focusClaim = ''; if (!focusClaim || Date.now() > until) clearInterval(focusClaimTimer); return; }
    const target = claimTarget(focusClaim);
    if (target && !target.disabled) target.focus({ preventScroll:true });
  }, 200);
}
function focusByKey(key) {
  const target = claimTarget(key);
  if (target && !target.disabled) { target.focus({ preventScroll:true }); focusClaim = ''; }
  else if (target) claimFocus(key);
}
function preserveMainFocus() {
  const active = document.activeElement;
  if (focusClaim && (!active || active === document.body)) { const key = focusClaim; return () => { if (!document.activeElement || document.activeElement === document.body) focusByKey(key); else focusClaim = ''; }; }
  if (!active || !$('#main').contains(active) || active.id === 'search') return () => {};
  // A control whose label changes with the state (Start ↔ Stop) carries a stable key, so focus stays on it after a redraw.
  const key = active.dataset?.focusKey;
  if (key) return () => { if (!(active.isConnected && document.activeElement === active && !active.disabled)) focusByKey(key); };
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
    if (attr.name === 'aria-expanded' && oldEl.hasAttribute('data-row-menu')) continue; // the open ⋯ menu owns this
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
  const pendingLabel = activity?.active && !waiting ? activity.phase === 'cleanup' ? 'Stopping…' : activity.action === 'restart' ? 'Restarting…' : activity.action === 'stop' ? 'Stopping…' : 'Starting…' : '';
  const label = pendingLabel || (owned ? 'Stop' : 'Start'), toggleAction = owned ? 'stop' : 'start', toggleDisabled = (disabled && !waiting) || s.state === 'external' ? 'disabled' : '';
  const blocked = s.state === 'external' ? s.type === 'bot' ? 'Another copy of this bot is running outside Stuurhut' : 'Port is in use and Stuurhut cannot verify process ownership' : '';
  if (group === 'row') return `<button class="service-toggle is-icon ${owned ? 'is-running' : ''}" data-focus-key="toggle-${esc(s.id)}" data-action="${toggleAction}" data-id="${esc(s.id)}" ${toggleDisabled} aria-label="${label} ${esc(s.name)}" title="${blocked || label}">${pendingLabel ? '<span class="row-spinner" aria-hidden="true"></span>' : icon(owned ? 'stop' : 'play')}<span class="row-action-label">${label}</span></button><button class="icon-button" data-action="restart" data-id="${esc(s.id)}" ${disabled || !owned ? 'disabled' : ''} aria-label="Restart ${esc(s.name)}" title="Restart">${icon('restart')}</button>`;
  const unmanaged = s.state === 'external' || s.components?.some(component => component.state === 'external');
  const ownership = unmanaged && !s.self && !s.cloudflareTunnel ? `<button class="button small" data-action="take-ownership" data-id="${esc(s.id)}" ${disabled ? 'disabled' : ''}>Take ownership</button>` : '';
  if (group === 'ownership') return ownership;
  const toggle = `<button class="service-toggle ${owned ? 'is-running' : ''}" data-action="${toggleAction}" data-id="${esc(s.id)}" ${toggleDisabled} title="${blocked || (owned ? 'Stop' : 'Start')}">${icon(pendingLabel ? 'restart' : owned ? 'stop' : 'play',pendingLabel ? 'action-spinner' : '')}${label}</button>`;
  const logs = `<button class="button small" data-action="logs" data-id="${esc(s.id)}" aria-label="Logs for ${esc(s.name)}">${icon('terminal')}Logs</button>`;
  // Escape hatch in project hero while an action runs or the project is in a non-normal state.
  const forceable = !s.self && !s.cloudflareTunnel && !maintenanceLocked(s) && s.state !== 'external' && (activity?.active || s.managed && !['running','stopped'].includes(s.state));
  const force = forceable ? `<button class="button small danger" data-action="force-stop" data-id="${esc(s.id)}" title="Cancel the current action and force-stop every process Stuurhut started for this project">${icon('close')}${activity?.active && activity.action === 'start' ? 'Cancel start' : 'Force stop'}</button>` : '';
  const restart = owned ? `<button class="button small" data-action="restart" data-id="${esc(s.id)}" ${disabled ? 'disabled' : ''} aria-label="Restart ${esc(s.name)}" title="Restart">${icon('restart')}Restart</button>` : '';
  const settings = `<button class="button small" data-action="edit" data-id="${esc(s.id)}" aria-label="Settings for ${esc(s.name)}" title="Startup settings">${icon('settings')}Settings</button>`;
  return toggle + logs + force + ownership + restart + settings;
}
const projectPages = ['overview', 'websites', 'games', 'bots', 'project', 'monitor'];
function renderServices() {
  if (page === 'project') return window.HavenProjectUI.render();
  if (!$('#services-body')) return;
  const restoreFocus = preserveMainFocus();
  patchHTML($('#services-body'), window.HavenDashboardUI.table(projectsFor(page)));
  restoreFocus();
}
function overview() { return window.HavenDashboardUI.overview(); }
function renderSettings() {
  $('#main').innerHTML = heading('', 'Settings', '') + window.HavenManagerUI.settings();
  const settingsTabs = $('.settings-tabs'), settingsHeading = $('.page-heading');
  if (settingsTabs && settingsHeading) { settingsHeading.classList.add('has-tabs'); settingsHeading.append(settingsTabs); }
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
  // Tabbed sections name both levels, e.g. "Public access / Domains & DNS".
  const section = pageSections.find(s => s.tabs.some(([key]) => key === page)), crumb = section && section.title !== titles[page] ? `${section.title} / ${titles[page]}` : titles[page];
  $('#breadcrumb').textContent = crumb;
  document.title = `${crumb} · Stuurhut`;
  renderBuildInfo();
  document.querySelectorAll('.nav-item').forEach(el => {
    const active = (el.dataset.nav || el.dataset.page || '').split(' ').includes(page);
    el.classList.toggle('active', active);
    if (active) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current');
  });
  $('#machine-name').textContent = state.system.hostname || 'This computer';
  $('.brand').title = `${state.system.hostname || 'This computer'} · Stuurhut v${state.version}`;
  const everything = projectsFor('overview'), attention = everything.filter(needsAttention).length, attentionBadge = $('#attention-count');
  if ($('#project-count')) $('#project-count').textContent = everything.length;
  if (attentionBadge) { attentionBadge.hidden = !attention; attentionBadge.textContent = attention; attentionBadge.title = attention ? `${attention} ${attention === 1 ? 'project needs' : 'projects need'} attention` : ''; }
  if (page === 'project') window.HavenProjectUI.render();
  else if (['overview', 'websites', 'games', 'bots', 'monitor'].includes(page)) overview();
  else if (page === 'domains') window.HavenDashboardUI.domains();
  else if (page === 'traffic') window.HavenDashboardUI.traffic();
  else if (page === 'operations') window.HavenOperationsUI.render();
  else if (page === 'network') window.HavenOperationsUI.renderNetwork();
  else renderSettings();
  restoreFocus();
  if (page === 'project' && pendingProjectTab) { const tab = $(`#main [data-project-tab="${pendingProjectTab}"]`); pendingProjectTab = ''; tab?.click(); }
  scrollMainOnPageChange();
  playPageEnter();
  window.HavenSileo?.refresh();
  window.HavenQuick?.sync();
  syncHash();
}
// Only the main column scrolls on wide screens, so page changes reset that scroller (and the window, for narrow layouts).
let lastScrollKey = '';
function scrollMainTop() { const shell = $('.main-shell'); if (shell) shell.scrollTop = 0; window.scrollTo(0, 0); }
function scrollMainOnPageChange() {
  const key = `${page}|${page === 'project' ? window.HavenProjectUI?.current?.() || '' : ''}`;
  if (key !== lastScrollKey) { if (lastScrollKey) scrollMainTop(); lastScrollKey = key; }
}
function currentRoute() {
  if (page === 'project') {
    const id = window.HavenProjectUI?.current?.(); if (!id) return '#/overview';
    const tab = $('#main .project-tabs [data-project-tab][aria-current], #main .project-tabs [data-project-tab].active')?.dataset.projectTab;
    return `#/project/${encodeURIComponent(id)}${tab && tab !== 'overview' ? `/${tab}` : ''}`;
  }
  if (page === 'settings') { const tab = window.HavenManagerUI?.selectedTab?.(); return `#/settings${tab && tab !== 'startup' ? `/${tab}` : ''}`; }
  return `#/${page}`;
}
// A route change right after a click or key press is a new history entry; changes the app makes itself replace the entry,
// and so does leaving an address that is not a route (none yet, or an in-page anchor).
let routeIntentAt = 0, applyingRoute = false;
function syncHash() {
  if (applyingRoute || !state) return;
  const next = currentRoute(); if (next === location.hash) return;
  try { history[Date.now() - routeIntentAt < 1500 && parseRoute() ? 'pushState' : 'replaceState'](history.state, '', next); } catch {}
}
function applyRoute() {
  const route = parseRoute(); if (!route || !state || location.hash === currentRoute()) return;
  applyingRoute = true;
  try {
    if ($('#modal').open) {
      // Back/forward with unsaved edits in a dialog: stay on this page and ask first, like Escape does.
      if (modalDirty) { try { history.pushState(history.state, '', currentRoute()); } catch {} if (!$('#modal-discard')) requestCloseModal(); return; }
      closeModal();
    }
    if (route.page === 'project') {
      if (window.HavenProjectUI?.current?.() !== route.project || page !== 'project') window.HavenProjectUI?.open(route.project);
      if (page === 'project') { const tab = $(`#main [data-project-tab="${route.tab}"]`); if (tab && !tab.matches('.active,[aria-current]')) tab.click(); }
    } else {
      page = route.page; query = ''; render();
      if (route.page === 'settings') window.HavenManagerUI?.showTab(route.tab || 'startup');
    }
  } finally { applyingRoute = false; }
  if (route.page === 'project' || !window.HavenProjectUI?.restore?.(page)) scrollMainTop();
  if (location.hash !== currentRoute()) try { history.replaceState(history.state, '', currentRoute()); } catch {}
}
window.addEventListener('popstate', applyRoute);
window.addEventListener('hashchange', applyRoute);
// Project and settings tabs switch without a full render(), so pick those up after any click or key press.
['click','keyup'].forEach(type => document.addEventListener(type, event => {
  if (event.isTrusted) routeIntentAt = Date.now();
  if (state && !applyingRoute) setTimeout(syncHash);
}, true));
// Fade the page in when the visible page or tab changes, not on live data refreshes.
let lastPageKey = '';
function playPageEnter() {
  const main = $('#main'); if (!main) return;
  const tab = main.querySelector('.project-tabs [aria-selected="true"], .project-tabs .active, .page-heading .page-tab.active, .page-heading .page-tab[aria-current]');
  const key = `${page}|${main.querySelector('h1')?.textContent || ''}|${tab?.textContent || ''}`;
  if (key === lastPageKey) return;
  const first = !lastPageKey; lastPageKey = key;
  if (first) return;
  main.classList.remove('page-enter'); void main.offsetWidth; main.classList.add('page-enter');
  clearTimeout(playPageEnter.timer); playPageEnter.timer = setTimeout(() => main.classList.remove('page-enter'), 700);
}
// One /state request runs at a time. A refresh asked for while one is running (for example right after an action)
// waits for it and then loads again, so the caller always sees the result of its own change.
let refreshRun = null, refreshFollowUp = null, renderFailed = false;
function refresh() {
  if (reloadingManager) return Promise.resolve();
  if (!refreshRun) { refreshRun = loadState().finally(() => { refreshRun = null; }); return refreshRun; }
  refreshFollowUp ??= refreshRun.then(() => { refreshFollowUp = null; return refresh(); });
  return refreshFollowUp;
}
async function loadState() {
  let next;
  try {
    // A hung request must not block polling forever: give up after 15 s and let the next tick retry.
    let hang = 0;
    next = await Promise.race([api('/state'), new Promise((_, reject) => { hang = setTimeout(() => reject(new Error('Cannot reach Stuurhut. Check the connection and try again.')), 15000); })]).finally(() => clearTimeout(hang));
  } catch (e) {
    $('#connection-label').textContent = state ? 'Disconnected' : 'Connecting…'; $('.connection').classList.toggle('offline', !!state); syncRailConnection();
    setConnectionState(state ? 'lost' : 'booting', userMessage(e?.message));
    return;
  }
  const restarted = state && (next.runtime?.id || state.runtime?.id ? next.runtime?.id !== state.runtime?.id : next.root !== state.root || next.version !== state.version || next.build?.commit !== state.build?.commit);
  if (restarted) {
    reloadingManager = true;
    try { sessionStorage.setItem('haven-restart-page',page); if (page === 'project') sessionStorage.setItem('haven-restart-project',window.HavenProjectUI.current() || ''); if (page === 'settings') sessionStorage.setItem('haven-restart-settings-tab',window.HavenManagerUI.selectedTab()); } catch {}
    location.reload(); return;
  }
  const firstState = !state || !!$('#main .boot-notice');
  state = next;
  // The backend still calls its own entry "Haven"; the app is named Stuurhut now.
  [state.haven, ...(state.services || [])].forEach(s => { if (s?.self && /^haven$/i.test(s.name || '')) s.name = 'Stuurhut'; });
  $('#connection-label').textContent = state.remote ? 'Protected remote connection' : 'Local connection'; $('.connection').classList.remove('offline'); syncRailConnection();
  lastStateAt = Date.now(); setConnectionState('online');
  // A fault while drawing the page is not a lost connection: log it, say so once, and keep polling.
  try {
    resolveStatusWatches();
    window.HavenOperationsUI?.refresh();
    window.HavenManagerUI?.refresh();
    window.HavenSelfUI?.refresh();
    window.HavenTunnelUI?.refresh();
    window.HavenDashboardUI?.refreshProviders();
    $('.sidebar-access').innerHTML = `<span class="machine-dot"></span>${state.haven?.access?.enabled ? 'Protected remote access' : 'Local access only'}`;
    $('#last-update').textContent = `Measurements updated ${state.sampleAt ? new Date(state.sampleAt).toLocaleTimeString('en-GB') : 'when available'}`;
    if ((projectPages.includes(page) && !$('#main select:focus')) || !$('#main').innerHTML || firstState) {
      const focused = document.activeElement?.id === 'search', start = focused ? $('#search').selectionStart : 0;
      render(); if (focused) { $('#search').focus(); $('#search').setSelectionRange(start, start); }
    } else {
      // render() does these itself.
      renderBuildInfo();
      window.HavenSileo?.refresh();
      window.HavenQuick?.sync();
    }
    if (selectedId && $('#modal').open && $('#log-output')) {
      const service = state.services.find(s => s.id === selectedId);
      if (service) updateDetailMetrics(service);
      // Logs load on their own: a slow or failing logs route must not mark the whole app as disconnected.
      if (!logsPaused) refreshLogs().catch(() => {});
    }
    renderFailed = false;
  } catch (e) {
    console.error(e);
    if (!renderFailed) try { toast('Part of the page could not be updated. Reload the window if something looks out of date.', true); } catch {}
    renderFailed = true;
  }
}
/* One place that tells people whether Stuurhut is reachable.
   online: nothing shown. lost: banner above the page, live values greyed, actions blocked. booting: no state yet. */
let lastStateAt = 0, bootTimer = 0, connectionMode = '';
function setConnectionState(mode, detail = '') {
  const body = document.body, banner = $('#connection-banner');
  body.classList.toggle('has-state', !!state);
  body.classList.toggle('is-offline', mode === 'lost');
  if (mode === 'online') { clearTimeout(bootTimer); if (banner) { banner.hidden = true; banner.textContent = ''; } if (connectionMode === 'lost') toast('Connection restored.'); connectionMode = mode; return; }
  connectionMode = mode;
  if (mode === 'lost' && banner) {
    const at = lastStateAt ? new Date(lastStateAt).toLocaleTimeString('en-GB') : '';
    banner.innerHTML = `<span class="machine-dot" aria-hidden="true"></span><div><strong>Connection lost — retrying…</strong><span>${at ? `Showing data from ${esc(at)}.` : ''} ${esc(detail && !/^Cannot reach/.test(detail) ? detail : 'Actions are paused until Stuurhut answers again.')}</span></div><button type="button" class="button" data-action="retry-connect">Retry now</button>`;
    banner.hidden = false;
  }
  if (mode === 'booting') showBootNotice(detail);
}
// Before the first /state: neutral dots, and after ~8 s (or a failure) a clear "still connecting" message with Retry.
function showBootNotice(detail = '') {
  if (state) return;
  $('#main').innerHTML = `<section class="boot-notice" role="status"><span class="boot-spinner" aria-hidden="true"></span><h1>Still connecting to Stuurhut…</h1><p>${esc(detail || 'This is taking longer than usual. Stuurhut keeps trying in the background.')}</p><button type="button" class="button primary" data-action="retry-connect">Retry</button></section>`;
}
function addDialog() {
  serviceBack = null;
  showModal(modalHead('ADD TO STUURHUT', 'Add a project') + `<div class="choice-grid"><button class="choice" data-action="import"><span class="empty-icon choice-icon-web">${icon('folder')}</span><strong>Existing project</strong><p>Add a website or custom server from a folder or Git.</p><span class="text-button">Select project ${icon('chevron')}</span></button><button class="choice" data-action="add-bot"><span class="empty-icon">${icon('bot')}</span><strong>Host a bot</strong><p>Add a bot from a folder or GitHub.</p><span class="text-button">Add bot ${icon('chevron')}</span></button><button class="choice" data-action="new-game"><span class="empty-icon choice-icon-game">${icon('game')}</span><strong>New game server</strong><p>Install Minecraft Java or a Windows SteamCMD dedicated server.</p><span class="text-button">Create server ${icon('chevron')}</span></button></div><p class="fine-print">New projects remain stopped until you choose Start.</p>`);
}
// Moves focus into the modal after its content was swapped, so keyboard users do not land on <body>.
function focusModal(selector) {
  const el = (selector && $(selector, $('#modal'))) || $('#modal h2'); if (!el) return;
  if (!el.matches('a[href],button,input,select,textarea,[tabindex]')) el.tabIndex = -1;
  el.focus();
}
// Step to return to from the service form (import step or discovery results); cleared when the modal closes.
let serviceBack = null;
function addStep(go, project, label = 'Back') { serviceBack = { go, label }; serviceForm(project); }
const discoverSearchButton = () => $('#modal').open ? $('#detect-form [data-action="discover"]') : null;
function showDiscovered(projects) {
  if (!discoverSearchButton()) importDialog();
  const holder = $('#discovered'), search = discoverSearchButton(); if (!holder) return;
  search.disabled = false; search.textContent = 'Search Documents';
  holder.innerHTML = projects.length ? `<div class="discovered-list">${projects.map((p, i) => `<button type="button" class="choice compact" data-index="${i}"><strong>${esc(p.name || 'Unnamed project')}</strong><code>${esc(p.cwd || '')}</code>${icon('chevron')}</button>`).join('')}</div>` : '<p class="fine-print">No projects found. Use Choose folder above to select your project.</p>';
  holder.querySelectorAll('button').forEach(el => el.addEventListener('click', () => addStep(() => showDiscovered(projects), projects[Number(el.dataset.index)], 'Back to results')));
  focusModal(projects.length ? '#discovered button' : '[data-action="discover"]');
}
// Exception text from a broken response is not a message for people.
const friendlyError = (e, fallback) => !e?.message || e instanceof TypeError || e instanceof SyntaxError || technicalError.test(e.message) ? fallback : e.message;
function importDialog(type = '', path = '') {
  const bot = type === 'bot', game = type === 'game';
  showModal(modalHead(bot ? 'HOST A BOT' : game ? 'EXISTING GAME SERVER' : 'EXISTING PROJECT', bot ? 'Add a bot' : game ? 'Import a game server folder' : 'Add a project') + `<form id="detect-form" class="modal-bento-section">${bot ? '<input type="hidden" name="type" value="bot">' : game ? '<input type="hidden" name="type" value="game">' : ''}<div class="plan-section-title"><h3>Local ${game ? 'server' : 'project'} folder</h3><span class="subtle-pill">On this computer</span></div>${window.HavenFolders.field('project-path', 'cwd', path)}<p class="fine-print">Select the complete ${game ? 'game server' : 'project'} folder. ${bot ? 'Stuurhut detects the bot command, dependencies and build steps. Most bots need no listening port.' : game ? 'Stuurhut detects Minecraft, Steam and other dedicated server folders.' : 'Stuurhut proposes the processes and build steps for you to review.'} Check required runtimes, .env and database settings before starting.</p><div class="modal-actions"><button type="button" class="button" data-action="${bot ? 'discover-bots' : 'discover'}">${bot ? 'Find existing bots' : 'Search Documents'}</button><button class="button primary" type="submit" ${path ? '' : 'disabled'}>Detect ${game ? 'server' : 'project'} ${icon('chevron')}</button></div></form><div id="discovered" class="discovered-results"></div>${game ? '' : `<div class="or-divider"><span>or</span></div><form id="clone-form" class="modal-bento-section">${bot ? '<input type="hidden" name="type" value="bot">' : ''}<div class="plan-section-title"><h3>Clone from Git</h3><span class="subtle-pill">Remote repository</span></div><div class="form-grid"><div><label for="clone-url">Git repository URL</label><input id="clone-url" name="url" type="url" required pattern="https://.+" title="Use an HTTPS repository URL, for example https://github.com/owner/repo" autocomplete="off" spellcheck="false" placeholder="https://github.com/owner/repo"></div><div><label for="clone-branch">Branch (optional)</label><input id="clone-branch" name="branch" autocomplete="off" spellcheck="false" placeholder="Default branch"></div></div><p class="fine-print">Clones HTTPS repositories from GitHub, GitLab, Bitbucket or Codeberg into <code>Documents\\Stuurhut Projects</code>.</p><div class="modal-actions"><span></span><button class="button primary" type="submit" id="clone-submit">Clone and detect ${icon('chevron')}</button></div></form>`}${bot ? '<div class="modal-actions"><span class="fine-print">Put your bot token in the project .env file.</span><button class="button" type="button" data-action="manual-bot">Manual setup</button></div>' : ''}`);
  focusModal('#project-path-button');
}
function serviceForm(s = {}) {
  if (s.repository?.url && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+(?:\.git)?$/i.test(s.repository.url)) s = {...s,automation:{...s.automation,deploy:{...s.automation?.deploy,repository:s.repository.url,branch:s.repository.branch || 'main'}}};
  selectedId = null;
  const defaults = { type: 'website', executable: 'node', args: ['server.js'], env: {}, autoRestart: true, group: s.group || '', ...window.HavenProcessEditor.primary(s) };
  const back = !s.id && serviceBack ? `<button type="button" class="text-button service-back" data-action="service-back">${icon('chevron','icon-back')}${esc(serviceBack.label)}</button>` : '';
  showModal(modalHead(s.id ? 'PROJECT SETTINGS' : 'ADD PROJECT', esc(s.name || 'New project')) + back + `<form id="service-form" data-id="${esc(s.id)}"><div class="form-grid"><div><label for="service-name">Name</label><input id="service-name" name="name" required value="${esc(defaults.name)}"></div><div><label for="service-type">Type</label><select id="service-type" name="type">${Object.entries(typeLabels).map(([v, label]) => `<option value="${v}" ${defaults.type === v ? 'selected' : ''}>${label}</option>`).join('')}</select></div><div class="full"><label for="service-cwd">Working directory (full path)</label><input id="service-cwd" name="cwd" required value="${esc(defaults.cwd)}" placeholder="C:\\Servers\\project"></div><div class="full"><label for="service-exe">Executable or full path to .exe / .bat</label><input id="service-exe" name="executable" required value="${esc(defaults.executable)}" placeholder="node, java or C:\\Python313\\python.exe"></div><div class="full"><label for="service-args">Arguments as a JSON array</label><textarea id="service-args" name="args" rows="2" spellcheck="false">${esc(JSON.stringify(defaults.args))}</textarea><small>For example ["server.js"] or ["-Xmx4G", "-jar", "server.jar", "nogui"]. Use a process that stays in the foreground.</small></div><div><label for="service-port">Primary port</label><input id="service-port" name="port" type="number" min="1" max="65535" value="${defaults.port || ''}" placeholder="Automatic"><small>${defaults.type === 'bot' ? 'Leave blank for an outbound-only bot.' : 'For new websites, leave blank to assign a free port.'}</small></div><div><label for="service-protocol">Protocol</label><select id="service-protocol" name="protocol"><option value="tcp" ${defaults.protocol !== 'udp' ? 'selected' : ''}>TCP</option><option value="udp" ${defaults.protocol === 'udp' ? 'selected' : ''}>UDP</option></select></div><div><label for="service-domain">Domain / hostname (optional)</label><input id="service-domain" name="domain" value="${esc(defaults.domain)}" placeholder="anime.example.com"></div><div><label for="service-group">Group / stack (optional)</label><input id="service-group" name="group" maxlength="60" value="${esc(defaults.group || '')}" placeholder="e.g. Bungee network"></div><div class="full checkbox-row"><label><input name="autoStart" type="checkbox" ${defaults.autoStart ? 'checked' : ''}> Start with Stuurhut</label><label><input name="autoRestart" type="checkbox" ${defaults.autoRestart ? 'checked' : ''}> Restart after a crash</label></div><div class="full"><details id="service-advanced-details"><summary>Advanced settings</summary><label for="service-env">Additional environment variables (JSON)</label><textarea id="service-env" name="env" rows="3" spellcheck="false">${esc(JSON.stringify(defaults.env, null, 2))}</textarea><small>Stored locally in config.json. Keep application secrets in the project .env file where possible.</small><label for="service-stop">Graceful shutdown command (optional)</label><input id="service-stop" name="stopInput" value="${esc(defaults.stopInput)}" placeholder="stop (Minecraft)"><label for="service-notes">Notes</label><textarea id="service-notes" name="notes" rows="3">${esc(defaults.notes)}</textarea></details></div></div><p class="fine-print">${s.state === 'external' ? 'This port is in use, but Stuurhut cannot verify ownership. Check the PID in Task Manager before stopping the process.' : s.id ? 'Stop the project before saving changes.' : 'Review the detected command and port. Saving does not start the project.'}</p><div class="modal-actions">${s.id ? `<button class="button danger" type="button" data-action="delete-service" data-id="${esc(s.id)}">Remove</button>` : '<span></span>'}<div class="inline"><button class="button" type="button" data-action="close">Cancel</button><button class="button primary" type="submit">${s.id ? 'Save settings' : 'Add project'}</button></div></div></form>`, true);
  $('#service-advanced-details').insertAdjacentHTML('afterbegin', `<label for="service-storage">Storage directory (defaults to working directory)</label><input id="service-storage" name="storagePath" value="${esc(defaults.storagePath || defaults.cwd)}" placeholder="Full project directory"><small>Measure the entire project even when the backend runs from a subdirectory.</small>`);
  window.HavenProcessEditor.mount($('#service-form'), { ...defaults, processes: s.processes, setup: s.setup });
  window.HavenOperationsUI.mountService($('#service-form'),defaults);
  window.HavenGameUI.mountService($('#service-form'),defaults);
  if (defaults.type === 'bot') { $('#service-port').placeholder = 'No port required'; $('#service-domain').parentElement.hidden = true; }
  if (defaults.portBinding) $('#service-form').dataset.portBinding = JSON.stringify(defaults.portBinding);
  if (s.gamePreset) $('#service-form').dataset.gamePreset = s.gamePreset;
  focusModal('#service-name');
}
// Marks the first JSON field that does not parse (or has the wrong shape) instead of showing the parser's message in a toast.
// Pass fields to check only some of them (for example only the ones an action reads).
function invalidJsonField(form, fields = 'textarea[name="args"],textarea[name="env"],textarea[name="health"],#main-process-env,[data-field="args"],[data-field="env"],[data-field="health"],[data-field="watch"]') {
  for (const el of form.querySelectorAll(fields)) {
    if (el.disabled) continue;
    const key = el.name || el.dataset.field || 'env', array = ['args', 'watch'].includes(key), object = key === 'env' || el.id === 'main-process-env';
    let ok = true;
    try { const value = JSON.parse(el.value.trim() || (array ? '[]' : '{}')); ok = array ? Array.isArray(value) : object ? !!value && typeof value === 'object' && !Array.isArray(value) : true; } catch { ok = false; }
    el.setCustomValidity(ok ? '' : array ? 'Enter a JSON array, for example ["server.js"].' : object ? 'Enter a JSON object, for example {"PORT": "3000"}.' : 'Enter valid JSON.');
    if (ok) continue;
    for (let d = el.closest('details'); d; d = d.parentElement?.closest('details')) d.open = true;
    el.focus(); el.reportValidity(); return el;
  }
  return null;
}
document.addEventListener('input', event => { if (event.target.matches?.('textarea') && event.target.validity?.customError) event.target.setCustomValidity(''); });
function serviceFormValue(form, data = Object.fromEntries(new FormData(form))) {
  const service = { ...data, group: (data.group || '').trim(), args: JSON.parse(data.args || '[]'), env: JSON.parse(data.env || '{}'), health:JSON.parse(data.health || '{}'), automation:JSON.parse(form.dataset.automation || '{}'), autoStart: data.autoStart === 'on', autoRestart: data.autoRestart === 'on', ...window.HavenProcessEditor.collect(form, data), ...window.HavenGameUI.serviceConfig(data) };
  if (form.dataset.portBinding) service.portBinding = JSON.parse(form.dataset.portBinding);
  if (form.dataset.gamePreset && service.type === 'minecraft') service.gamePreset = form.dataset.gamePreset;
  return service;
}
async function logsDialog(id) {
  const s = state.services.find(s => s.id === id); if (!s) throw new Error('This project is no longer in Stuurhut.');
  const keep = $('#modal').open && logView?.id === id ? logView : null;
  selectedId = id; selectedLogProcess = ''; logsPaused = false; lastLogText = ''; logPendingRender = false;
  showModal(modalHead(esc(typeLabels[s.type]), esc(s.name)) + `<div class="server-detail"><div class="detail-status-strip">${badge(s)}<span class="detail-metric"></span><span class="detail-metric"></span></div><div class="console-card"><div class="log-toolbar"><strong>${icon('terminal')}Live console</strong><div class="inline"><input id="log-filter" class="log-filter-input" type="search" placeholder="Filter logs…" aria-label="Filter logs" autocomplete="off"><button class="text-button" type="button" data-action="copy-logs">Copy</button><button class="text-button" type="button" data-action="download-logs" data-id="${esc(s.id)}">Download</button><button class="button small" type="button" data-action="pause-logs" aria-pressed="false">Pause</button></div></div><div id="log-error" class="log-error" role="alert" hidden></div><pre id="log-output" class="log-output" tabindex="0" role="log" aria-label="Console output">${skeleton('lines',6)}</pre>${isGame(s) ? window.HavenOperationsUI.consoleQuick(s) : ''}</div>${s.notes ? `<p class="detail-notes">${esc(s.notes)}</p>` : ''}${s.state === 'external' ? `<div class="notice">${esc(unmanagedMessage(s))}</div>` : ''}${s.error ? `<div class="notice warning">${esc(s.error)}</div>` : ''}<div class="modal-actions"><span class="fine-print log-refresh-note">${logRefreshNote()}</span><div class="row-actions"></div></div></div>`, true);
  $('.server-detail>.modal-actions').insertAdjacentHTML('beforebegin', detailMetadata(s));
  if (!isGame(s)) $('.server-detail .modal-actions').insertAdjacentHTML('beforebegin',window.HavenOperationsUI.consoleForm(s));
  else if (isLive(s) && !matchMedia('(pointer:coarse)').matches) setTimeout(() => { const input = $('#console-command'); if (input && !input.disabled) input.focus({ preventScroll:true }); }, 80);
  // Copy keeps the user's text selection: a mousedown on the button would otherwise collapse it.
  $('[data-action="copy-logs"]').addEventListener('mousedown', e => e.preventDefault());
  if (s.components) {
    $('.server-meta').insertAdjacentHTML('afterend', `<div class="plan-progress notice" ${s.currentStep ? '' : 'hidden'}>${esc(s.currentStep)}</div>` + componentTable(s));
    const procs = [...s.components, ...(s.startupSteps || [])];
    if (procs.length > 1) $('.log-toolbar .inline').insertAdjacentHTML('afterbegin', `<select id="log-process" aria-label="Log process"><option value="">All processes</option>${procs.map(c => `<option value="${esc(`${c.role}:${c.componentId}`)}">${esc(c.label || c.name)}</option>`).join('')}</select>`);
  }
  updateDetailMetrics(s);
  if (keep) {
    $('#log-filter').value = keep.filter;
    if (keep.process && $(`#log-process option[value="${CSS.escape(keep.process)}"]`)) { $('#log-process').value = keep.process; selectedLogProcess = keep.process; }
    if (keep.paused) { logsPaused = true; const pause = $('[data-action="pause-logs"]'); pause.textContent = 'Resume'; pause.setAttribute('aria-pressed', 'true'); $('.server-detail .console-card').classList.add('is-paused'); $('.log-refresh-note').textContent = logRefreshNote(); }
  }
  saveLogView();
  await refreshLogs(true);
}
// Pause, filter and process survive when the logs dialog is shown again inside the same open modal
// (for example after a Restart confirmation), but not when it is opened fresh.
let logView = null;
const saveLogView = () => { logView = selectedId ? { id:selectedId, filter:$('#log-filter')?.value || '', process:selectedLogProcess, paused:logsPaused } : null; };
const liveStates = ['running','starting','unhealthy','unverified','partial'];
const procPids = s => (s.components?.length ? s.components : [s]).map(c => c.pid).filter(Boolean);
const isLive = s => !!(procPids(s).length || liveStates.includes(s.state) || (s.state === 'external' && s.rconConfigured));
const protoLabel = c => String(c?.protocol || 'tcp').toUpperCase();
const logRefreshNote = () => `Last 96 KB · ${logsPaused ? 'Paused – click Resume' : 'refreshes every 3 seconds'}`;
function stripMetrics(s) {
  const pids = procPids(s), ports = [...new Set((s.components?.length ? s.components : [s]).filter(c => c.port).map(c => `${protoLabel(c)} :${c.port}`))];
  return { pid: pids.length > 1 ? `${pids.length} processes` : pids.length ? `PID ${pids[0]}` : 'No process', pidTitle: pids.length > 1 ? `PIDs ${pids.join(', ')}` : '', port: ports.join(' · ') || (s.type === 'bot' ? 'No listening port required' : 'Port not configured') };
}
function syncConsole(s) {
  const live = isLive(s), form = $('#console-form');
  $('.server-detail .console-card')?.classList.toggle('is-idle', !live);
  if (!form) return;
  form.querySelectorAll('#console-command,#console-target,[type="submit"]').forEach(el => { el.disabled = !live; });
  const input = $('#console-command', form);
  if (input) { input.dataset.placeholder ??= input.placeholder; input.placeholder = live ? input.dataset.placeholder : 'Start the server to send commands'; }
}
function componentTable(s) {
  const kind = isGame(s) ? 'Server' : s.type === 'bot' ? 'Bot' : 'Website';
  return `<div class="component-table table-scroll" tabindex="0" role="region" aria-label="${kind} processes"><table aria-label="${kind} process status"><thead><tr><th>PROCESS</th><th>STATUS</th><th>PORT / PID</th><th>CPU / RAM</th></tr></thead><tbody>${(s.components || []).map(c => `<tr><td><strong>${esc(c.label || c.name)}</strong><small>${esc(c.cwd)}</small></td><td>${badge(c)}${c.error ? `<small class="error-text">${esc(c.error)}</small>` : ''}</td><td>${c.port ? `${protoLabel(c)} :${c.port}` : 'No port'}<small>${c.pid ? `PID ${c.pid}` : 'Not running'}</small></td><td>${percent(c.cpu)}<small>${bytes(c.memory)}</small></td></tr>`).join('')}</tbody></table></div>`;
}
function portsText(s) {
  return (s.components || [s]).filter(c => c.port).map(c => `${c.label ? c.label + ' ' : ''}${protoLabel(c)} :${c.port}`).join(' · ') || 'No port configured';
}
function logRoute(id) { return `/services/${id}/logs${selectedLogProcess ? `?process=${encodeURIComponent(selectedLogProcess)}` : ''}`; }
function healthSummary(c) {
  const result = c.healthStatus;
  return `${c.label || c.name}: ${!result ? 'Waiting for sample' : result.verification === 'unverified' ? result.error : result.ok ? `Healthy · ${result.latency}ms` : `Failed ${result.failures} checks${result.error ? ': '+result.error : ''}`}`;
}
function detailMetadata(s) {
  const bindings = (s.components || [s]).flatMap(c => c.listeners?.length ? c.listeners.map(l => `${protoLabel(l)} ${l.address}:${l.port}`) : c.verifiedEndpoint ? [`TCP ${c.verifiedEndpoint.address}:${c.verifiedEndpoint.port} · owned connection verified`] : []);
  const configured = (s.components || [s]).some(c => c.port);
  const address = bindings.length ? [...new Set(bindings)].join(', ') : s.state === 'unverified' ? 'Another program is reported on the health-check port' : !isLive(s) ? 'Not running' : configured ? `Configured ${portsText(s)} · not confirmed listening yet` : s.type === 'bot' ? 'None (outbound-only bot)' : 'No listening port detected yet';
  return `<dl class="server-meta"><div class="meta-cell"><dt>Listening address</dt><dd>${esc(address)}</dd></div><div class="meta-cell"><dt>Uptime</dt><dd>${s.startedAt ? duration((Date.now() - s.startedAt) / 1000) : 'Unknown'}</dd></div><div class="meta-cell"><dt>Processes</dt><dd>${s.processCount || 0} · CPU ${percent(s.cpu)} · RAM ${bytes(s.memory)}</dd></div><div class="meta-cell"><dt>Application health</dt><dd>${esc((s.components || [s]).filter(c => c.health).map(healthSummary).join(' · ') || 'Not configured')}</dd></div><div class="meta-cell meta-cell-wide"><dt>Folder</dt><dd><code>${esc(s.cwd)}</code></dd></div>${s.storagePath && s.storagePath !== s.cwd ? `<div class="meta-cell meta-cell-wide"><dt>Storage directory</dt><dd><code>${esc(s.storagePath)}</code></dd></div>` : ''}</dl>`;
}
function updateDetailMetrics(s) {
  const detail = $('.server-detail'); if (!detail) return;
  $('.status', detail).outerHTML = badge(s);
  const metrics = detail.querySelectorAll('.detail-metric'), m = stripMetrics(s);
  metrics[0].textContent = m.pid; metrics[0].title = m.pidTitle; metrics[1].textContent = m.port;
  $('.server-meta', detail).outerHTML = detailMetadata(s);
  // Only rebuild the action buttons when they change, so keyboard focus is not lost every refresh.
  const row = $('.modal-actions .row-actions', detail), html = actions(s);
  if (row.havenHtml !== html) {
    const active = row.contains(document.activeElement) ? document.activeElement : null;
    const focused = active ? active.matches('.service-toggle') ? '.service-toggle' : `[data-action="${active.dataset.action}"]` : '';
    row.innerHTML = html; row.havenHtml = html;
    row.querySelector('[data-action="logs"]')?.remove();
    if (focused) row.querySelector(focused)?.focus();
  }
  syncConsole(s);
  // Patched in place: the table can hold keyboard focus and has its own scroll position.
  const table = $('.component-table', detail);
  if (s.components && table) { const next = document.createElement('template'); next.innerHTML = componentTable(s); patchElement(table, next.content.firstElementChild); }
  const progress = $('.plan-progress', detail);
  if (progress) { progress.hidden = !s.currentStep; progress.textContent = s.currentStep; }
}
function renderLogOutput(forceScroll = false) {
  const el = $('#log-output'); if (!el) return; logPendingRender = false;
  const atEnd = forceScroll || el.scrollTop + el.clientHeight >= el.scrollHeight - 35;
  const filter = $('#log-filter')?.value || '';
  if (window.HavenServerTools?.formatConsoleHtml) {
    el.innerHTML = lastLogText ? window.HavenServerTools.formatConsoleHtml(lastLogText, filter) : 'No log output yet.';
  } else {
    el.textContent = lastLogText;
  }
  if (atEnd) el.scrollTop = el.scrollHeight;
}
let logRequestSeq = 0, logInFlight = false, logPendingRender = false;
const logTimeoutMs = 10000;
function logSelectionActive() {
  const el = $('#log-output'), sel = getSelection();
  return !!(el && sel?.rangeCount && !sel.isCollapsed && el.contains(sel.getRangeAt(0).commonAncestorContainer));
}
function setLogError(message) {
  const box = $('#log-error'); if (!box) return;
  $('.server-detail .console-card')?.classList.toggle('has-error', !!message);
  box.hidden = !message;
  // Repeated failures leave the box (and a focused Retry button) alone.
  if (box.dataset.message === message) return;
  box.dataset.message = message;
  box.innerHTML = message ?`<span>${esc(message)}</span><button class="text-button" type="button" data-action="retry-logs">Retry</button>` : '';
  if (message && !lastLogText && $('#log-output')) $('#log-output').textContent = 'No log output loaded.';
}
async function refreshLogs(force = false) {
  const id = selectedId, requestedProcess = selectedLogProcess; if (!id || (logInFlight && !force)) return;
  const seq = ++logRequestSeq, route = logRoute(id), cursor = logCursors.get(route); logInFlight = true;
  let timer;
  try {
    const result = await Promise.race([
      api(route + (!force && cursor ? `${route.includes('?') ? '&' : '?'}cursor=${cursor}` : '')),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('The logs took too long to respond.')), logTimeoutMs); })
    ]);
    const el = $('#log-output'); if (seq !== logRequestSeq || !el || selectedId !== id || selectedLogProcess !== requestedProcess) return;
    setLogError('');
    if (result?.cursor) logCursors.set(route,result.cursor);
    if (result?.unchanged) return;
    lastLogText = result?.text || '';
    // Never replace the output under an active text selection; render once the selection is cleared.
    if (!force && logSelectionActive()) { logPendingRender = true; return; }
    renderLogOutput(force);
  } catch (e) {
    if (seq === logRequestSeq && selectedId === id && selectedLogProcess === requestedProcess) setLogError(friendlyError(e, 'Logs could not be loaded. Check that Stuurhut is running.'));
  } finally { clearTimeout(timer); if (seq === logRequestSeq) logInFlight = false; }
}
document.addEventListener('selectionchange', () => { if (logPendingRender && !logSelectionActive()) renderLogOutput(false); });
function connectDialog(provider) {
  const cf = provider === 'cloudflare';
  showModal(modalHead('INTEGRATION', cf ? 'Connect Cloudflare' : 'Connect Spaceship') + `<form id="credentials-form" data-provider="${provider}"><p>${cf ? 'Use Zone > Zone > Read and Zone > DNS > Edit for your domains. Zone > Analytics > Read enables traffic graphs. Tunnels also need Account > Cloudflare Tunnel > Edit. For Stuurhut remote access, add Account > Access: Organizations > Read and Account > Access: Apps and Policies > Edit, and complete Cloudflare Zero Trust onboarding once in the same account.' : 'Create credentials with domains:read. Changing nameservers also requires domains:write.'}</p>${cf ? '<label for="api-token">API token</label><input id="api-token" name="token" type="password" required autocomplete="off">' : '<label for="api-key">API key</label><input id="api-key" name="key" type="password" required autocomplete="off"><label for="api-secret">API secret</label><input id="api-secret" name="secret" type="password" required autocomplete="off">'}<p class="fine-print">Encrypted with Windows DPAPI for this Windows account and computer. Saving does not test the connection.</p><a class="text-button" href="${cf ? 'https://dash.cloudflare.com/profile/api-tokens' : 'https://www.spaceship.com/application/api-manager/'}" target="_blank" rel="noopener noreferrer">Open API settings ${icon('arrow')}</a><div class="modal-actions"><span></span><button class="button primary" type="submit">Save credentials</button></div></form>`);
}
const dnsEditableTypes = ['A', 'AAAA', 'CNAME', 'TXT', 'MX'];
function recordDialog(r = {}) {
  const zone = zones.find(z => z.id === selectedZone);
  showModal(modalHead('CLOUDFLARE DNS', r.id ? 'Edit DNS record' : 'Add DNS record') + `<form id="record-form" data-id="${esc(r.id)}"><div class="form-grid"><div><label for="record-type">Type</label><select id="record-type" name="type">${dnsEditableTypes.map(t => `<option ${t === r.type ? 'selected' : ''}>${t}</option>`).join('')}</select></div><div><label for="record-ttl">TTL (1 = automatic)</label><input id="record-ttl" name="ttl" type="number" min="1" max="86400" step="1" required value="${r.ttl || 1}"><small>1 for automatic, or 60–86400 seconds.</small></div><div class="full"><label for="record-name">Full hostname</label><input id="record-name" name="name" required value="${esc(r.name || zone?.name)}"></div><div class="full"><label for="record-content">Value / IP address</label><textarea id="record-content" name="content" required rows="2">${esc(r.content)}</textarea></div><div id="record-priority-field"><label for="record-priority">MX priority</label><input id="record-priority" name="priority" type="number" min="0" max="65535" step="1" value="${r.priority ?? 10}"></div><div id="record-proxied-field" class="checkbox-row"><label><input id="record-proxied" name="proxied" type="checkbox" ${r.proxied ? 'checked' : ''}> Cloudflare proxy</label></div></div><div class="notice">Game servers should use DNS only. Websites also need a reverse proxy or tunnel to route the hostname to the correct local port.</div><div class="modal-actions"><button class="button" type="button" data-action="close">Cancel</button><button class="button primary" type="submit">${r.id ? 'Apply changes' : 'Create record'}</button></div></form>`);
  // Only show the fields Cloudflare accepts for the chosen type; priority stays in the payload as before.
  const type = $('#record-type'), ttl = $('#record-ttl');
  const syncType = () => {
    $('#record-priority-field').hidden = type.value !== 'MX';
    const proxiable = ['A', 'AAAA', 'CNAME'].includes(type.value), proxied = $('#record-proxied');
    $('#record-proxied-field').hidden = !proxiable; proxied.disabled = !proxiable; if (!proxiable) proxied.checked = false;
  };
  type.addEventListener('change', syncType); syncType();
  ttl.addEventListener('input', () => { const v = Number(ttl.value); ttl.setCustomValidity(v > 1 && v < 60 ? 'Use 1 for automatic, or 60–86400 seconds.' : ''); });
  focusModal('#record-type');
}
function confirmDialog(title, text, onConfirm, danger = false) {
  showModal(modalHead('CONFIRM ACTION', esc(title)) + `<p>${esc(text)}</p><div class="modal-actions"><button class="button" data-action="close">Cancel</button><button class="button ${danger ? 'danger' : 'primary'}" id="confirm-action">Confirm</button></div>`);
  // Focus starts on the safe choice for a destructive action (Cancel), otherwise on the main button.
  requestAnimationFrame(() => (danger ? $('#modal-content .modal-actions [data-action="close"]') : $('#confirm-action'))?.focus());
  $('#confirm-action').addEventListener('click', async event => { event.currentTarget.disabled = true; try { await onConfirm(); } catch (e) { toast(e.message, true); if ($('#confirm-action')) $('#confirm-action').disabled = false; } });
}
async function loadDomains() { await window.HavenDashboardUI.loadDomains(); window.HavenTunnelUI?.reload(); }
document.addEventListener('input', event => {
  if (event.target.id === 'search') { query = event.target.value; renderServices(); }
  if (event.target.id === 'log-filter') { renderLogOutput(false); saveLogView(); }
});
document.addEventListener('change', async event => {
  try {
    if (event.target.id === 'project-path') $('#detect-form [type="submit"]').disabled = !event.target.value;
    if (event.target.id === 'log-process') { selectedLogProcess = event.target.value; saveLogView(); await refreshLogs(true); }
    if (event.target.id === 'zone-select') await window.HavenDashboardUI.loadRecords(event.target.value);

  } catch (e) { toast(e.message, true); }
});
document.addEventListener('click', async event => {
  // The skip link moves focus without adding #main to the address bar and the history.
  if (event.target.closest('.skip-link')) { event.preventDefault(); $('#main').focus(); return; }
  const nav = event.target.closest('[data-page]'); if (nav) { page = nav.dataset.page; query = ''; render(); if (nav.dataset.settingsSection) window.HavenManagerUI.showTab(nav.dataset.settingsSection); if (!window.HavenProjectUI?.restore?.(page)) scrollMainTop(); return; }
  const button = event.target.closest('[data-action]'); if (!button || button.disabled) return;
  const { action, id } = button.dataset;
  let keepDisabled = false;
  try {
    if (action === 'close') return closeModal();
    if (action === 'retry-connect') { if (!state) return location.reload(); button.disabled = true; try { await refresh(); } finally { button.disabled = false; } return; }
    // While the connection is down, actions can't reach Stuurhut; say so instead of failing one by one.
    if (document.body.classList.contains('is-offline') && !/^(copy|pause|resume|filter|toggle)/.test(action)) return toast('Stuurhut is not reachable right now. This will work again once the connection is back.', true);
    if (action === 'add') return addDialog();
    if (action === 'import') return importDialog();
    if (action === 'import-game') return importDialog('game');
    if (action === 'add-bot') return importDialog('bot');
    if (action === 'manual-bot') return addStep(() => importDialog('bot'), {type:'bot',name:'My bot',args:['bot.js'],shutdown:'ctrlC'});
    if (action === 'service-back') return serviceBack?.go();
    if (action === 'retry-logs') return await refreshLogs(true);
    if (action === 'copy-logs') {
      const el = $('#log-output'), selected = logSelectionActive(), text = selected ? getSelection().toString() : (lastLogText ? el?.innerText : '') || '';
      if (!text.trim()) throw new Error('There is no log output to copy yet.');
      const copied = await (navigator.clipboard?.writeText(text).then(() => true, () => false) ?? false);
      if (!copied) {
        if (!selected) { const range = document.createRange(); range.selectNodeContents(el); getSelection().removeAllRanges(); getSelection().addRange(range); }
        if (!document.execCommand('copy')) throw new Error('Copy failed. Select the text and press Ctrl+C.');
      }
      toast(selected ? 'Selection copied.' : 'Logs copied.'); return;
    }
    if (action === 'discover-bots') return await window.HavenBotUI.scan();
    if (action === 'new-game') return window.HavenGameUI.open();
    if (action === 'add-vite-frontend') {
      const form = $('#service-form'), id = form.dataset.id;
      if (invalidJsonField(form)) return;
      button.disabled = true;
      const plan = await api('/frontend-plan','POST',serviceFormValue(form));
      serviceForm({...plan,id:id || undefined,state:state.services.find(s => s.id === id)?.state});
      toast('Frontend on 5173 added to the plan. Save settings to apply it.');
      return;
    }
    if (action === 'detect-plan') {
      const form = $('#service-form'), data = Object.fromEntries(new FormData(form));
      if (invalidJsonField(form, '#service-env')) return;
      button.disabled = true;
      const targetCwd = data.storagePath || data.cwd;
      const prevService = form.dataset.id ? state.services.find(s => s.id === form.dataset.id) : null;
      const detected = await api('/detect', 'POST', { cwd: targetCwd, type:data.type });
      const prevAutomation = JSON.parse(form.dataset.automation || '{}');
      if (prevService && prevService.cwd && targetCwd && prevService.cwd.toLowerCase() !== targetCwd.toLowerCase() && prevAutomation.deploy) {
        delete prevAutomation.deploy.repository;
      }
      detected.automation = prevAutomation;
      serviceForm({ ...detected, id: form.dataset.id || undefined, name: data.name || detected.name, domain: data.domain || '', group: data.group || '', autoStart: data.autoStart === 'on', autoRestart: data.autoRestart === 'on', env: JSON.parse(data.env || '{}'), notes: data.notes, stopInput: data.stopInput });
      return;
    }
    if (action === 'edit') return serviceForm(state.services.find(s => s.id === id));
    if (action === 'logs') return await logsDialog(id);
    if (action === 'take-ownership') {
      button.disabled = true;
      const review = await api(`/services/${id}/ownership`,'POST',{});
      if (review.recovered) { await refresh(); toast('Reconnected to the verified Stuurhut process. No restart was needed.'); return; }
      const service = state.services.find(s => s.id === id);
      showModal(modalHead('TAKE OWNERSHIP',esc(service?.name || 'Project')) + `<p class="notice warning">${esc(review.warning)}</p><div class="modal-bento-section"><h3>Reviewed ${service?.type === 'bot' ? 'bot' : 'listening'} processes to stop</h3><p class="fine-print">Only these ${service?.type === 'bot' ? 'bot' : 'listening'} processes will be stopped:</p><ul class="ownership-list">${review.processes.map(p => `<li><strong>${esc(p.name)} · PID ${p.pid}</strong><br><code>${esc(p.executable)}</code><br>${esc(p.ports.join(', '))}<br><small>Started ${esc(p.created)}</small></li>`).join('')}</ul></div><div class="modal-bento-section"><h3>Stuurhut startup configuration</h3><p class="fine-print">Stuurhut will then start these from the saved Startup settings:</p><ul class="ownership-list">${review.startup.map(p => `<li><strong>${esc(p.name)}</strong>: <code>${esc(p.executable)}</code><br><code>${esc(p.cwd)}</code></li>`).join('')}</ul></div><label class="checkbox-row"><input id="ownership-confirm" type="checkbox"> I disabled other launchers and accept that stopping these processes can lose unsaved work.</label><p id="ownership-result" role="status"></p><div class="modal-actions"><button class="button" data-action="close">Cancel</button><button class="button danger" id="ownership-takeover" disabled>Stop processes & start with Stuurhut</button></div>`);
      const confirm = $('#ownership-confirm'), take = $('#ownership-takeover');
      confirm.addEventListener('change',() => {take.disabled = !confirm.checked;});
      take.addEventListener('click',async () => {
        take.disabled = true; confirm.disabled = true;
        try {
          await api(`/services/${id}/ownership/takeover`,'POST',{token:review.token,confirmRestart:confirm.checked});
          closeModal(); await refresh(); toast('Project started through Stuurhut. Future starts and restarts use Stuurhut.');
        } catch (error) {
          if ($('#ownership-result')) $('#ownership-result').textContent = `${error.message} Close this dialog and review ownership again before retrying.`;
          await refresh();
        }
      });
      return;
    }
    if (action === 'pause-logs') {
      logsPaused = !logsPaused; button.textContent = logsPaused ? 'Resume' : 'Pause'; button.setAttribute('aria-pressed', String(logsPaused));
      button.closest('.console-card')?.classList.toggle('is-paused', logsPaused);
      if ($('.log-refresh-note')) $('.log-refresh-note').textContent = logRefreshNote();
      saveLogView();
      if (!logsPaused) refreshLogs().catch(() => {});
      return;
    }
    if (action === 'connect-cf') return connectDialog('cloudflare');
    if (action === 'connect-spaceship') return connectDialog('spaceship');
    if (action === 'force-stop') {
      const s = state.services.find(s => s.id === id) || {};
      return confirmDialog(`Force stop ${s.name || 'project'}?`, `This cancels any action still running and immediately ends every process Stuurhut started for this project. ${isGame(s) ? 'Unsaved world progress since the last autosave can be lost. ' : ''}You can start it again afterwards.`, async () => {
        projectActionSeq.set(id, (projectActionSeq.get(id) || 0) + 1);
        await api(`/services/${id}/force-stop`, 'POST', {}); pendingProjectActions.delete(id); closeModal(); await refresh(); toast('Project force-stopped. You can start it again.');
      }, true);
    }
    if (action === 'start' || action === 'stop' || action === 'restart') {
      const current = state.services.find(s=>s.id===id) || {}, activity = projectActivity(current);
      if (activity?.active && !(action === 'stop' && activity.status === 'waiting' && !current.busy)) return;
      // Stopping or restarting something that is up asks first.
      if (action !== 'start' && !button.dataset.confirmed && ['running','unverified','unhealthy','partial'].includes(current.state)) {
        const fromLogs = $('#modal').open && selectedId === id, name = current.name || 'this project';
        const noun = isGame(current) ? 'server' : current.type === 'bot' ? 'bot' : 'website';
        const consequence = action === 'stop'
          ? isGame(current) ? 'Players are disconnected and the server stays offline until you start it again.' : current.type === 'bot' ? 'The bot goes offline until you start it again.' : 'Visitors cannot reach the website until you start it again.'
          : `The ${noun} is briefly unavailable while it stops and starts again.`;
        confirmDialog(`${action === 'stop' ? 'Stop' : 'Restart'} ${name}?`, consequence, async () => {
          const again = Object.assign(document.createElement('button'), { hidden:true }); again.dataset.action = action; again.dataset.id = id; again.dataset.confirmed = '1';
          if (fromLogs) await logsDialog(id); else closeModal();
          document.body.append(again); try { again.click(); } finally { setTimeout(() => again.remove(), 0); }
        }, action === 'stop');
        $('#confirm-action').textContent = action === 'stop' ? 'Stop' : 'Restart';
        // Opened from the logs dialog: Cancel and × go back to the logs instead of closing everything.
        if (fromLogs) $('#modal-content').querySelectorAll('[data-action="close"]').forEach(el => { el.dataset.action = 'logs'; el.dataset.id = id; });
        return;
      }
      const seq = (projectActionSeq.get(id) || 0) + 1; projectActionSeq.set(id, seq);
      const pending = {action,phase:action === 'start' ? 'starting' : 'stopping',status:'running',startedAt:Date.now()};
      // The toggle is disabled while the action runs; keep a claim so focus returns to it (also after the confirm dialog).
      const toggleKey = `toggle-${id}`;
      if (document.activeElement === button && button.dataset.focusKey || button.dataset.confirmed && claimTarget(toggleKey)) claimFocus(button.dataset.focusKey || toggleKey);
      pendingProjectActions.set(id,pending);button.disabled = true;
      if (projectPages.includes(page)) renderServices();
      try {
        const result = await api(`/services/${id}/${action}`, 'POST', {});
        if (projectActionSeq.get(id) !== seq) return;
        if (result.id === id) state.services = state.services.map(s=>s.id===id ? {...s,...result} : s);
        // Don't claim success yet: keep the action pending until polled /state shows the new status.
        if (result.activity) pendingProjectActions.delete(id); else pendingProjectActions.set(id,{...pending,phase:action === 'stop' ? 'stopping' : 'readiness'});
        statusWatch.set(id, { action, seq, name:current.name || 'Project', since:Date.now(), sawChange:false });
        // The card and the project page show the progress themselves (spinner and progress panel); only the logs dialog hides them.
        if ($('#modal').open) toast(`${action === 'stop' ? 'Stopping' : action === 'restart' ? 'Restarting' : 'Starting'} ${current.name || 'project'}… Waiting for status.`);
      } catch (error) {
        if (projectActionSeq.get(id) !== seq) return;
        pendingProjectActions.set(id,{...pending,phase:'error',status:'error',error:error.message,finishedAt:Date.now()}); throw error;
      }
      finally { if (projectPages.includes(page)) renderServices(); }
      // refresh() updates an open logs dialog in place, keeping pause, filter and process selection.
      await refresh();
      // The redraw has just set this toggle's state (disabled while the action runs); the finally below must not undo it.
      keepDisabled = projectPages.includes(page) && $('#main').contains(button);
      return;
    }
    if (action === 'discover') {
      if (!discoverSearchButton()) importDialog();
      $('#discovered').innerHTML = skeleton('rows', 2);
      const form = $('#detect-form'), search = discoverSearchButton(); search.disabled = true; search.textContent = 'Searching…';
      // Closed or replaced while searching: drop the answer instead of reopening the dialog.
      const gone = () => !$('#modal').open || !form.isConnected;
      let projects;
      try { projects = await api('/discover', 'POST', {}); }
      catch (e) {
        if (!gone()) $('#discovered').innerHTML = `<div class="notice warning">${esc(friendlyError(e, 'Stuurhut could not search for projects.'))} <button type="button" class="text-button" data-action="discover">Try again</button></div>`;
        if (search.isConnected) { search.disabled = false; search.textContent = 'Search Documents'; }
        return;
      }
      if (gone()) return;
      return showDiscovered(Array.isArray(projects) ? projects : []);
    }
    if (action === 'delete-service') {
      const s = state.services.find(s => s.id === id); if (!s) throw new Error('This project is no longer in Stuurhut.');
      confirmDialog('Remove project?', `${s.name} will be removed from Stuurhut. ${isGame(s) ? 'Project files and world data will remain on disk.' : 'Project files will remain on disk.'}`, async () => { await api(`/services/${id}`, 'DELETE'); closeModal(); await refresh(); toast('Project removed from Stuurhut.'); }, true);
      if ($('#confirm-action')) $('#confirm-action').textContent = 'Remove project';
      return;
    }
    if (action === 'download-logs') {
      const result = await api(logRoute(id)), s = state.services.find(s => s.id === id), slug = v => String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      const name = [slug(s?.name) || 'project', selectedLogProcess && slug($('#log-process')?.selectedOptions[0]?.textContent), new Date().toLocaleDateString('sv-SE')].filter(Boolean).join('-');
      const url = URL.createObjectURL(new Blob([result?.text ?? ''], { type: 'text/plain' })); const link = document.createElement('a'); link.href = url; link.download = `${name}.log`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); return;
    }
    if (action === 'load-domains') { button.disabled = true; await loadDomains(); return; }
    if (action === 'add-record') return recordDialog();
    if (action === 'edit-record') { const r = dnsRecords.find(r => r.id === id); if (!r) throw new Error('This DNS record is no longer listed. Reload the domains.'); if (!dnsEditableTypes.includes(r.type)) throw new Error(`Stuurhut can edit ${dnsEditableTypes.join(', ')} records. Edit this ${r.type} record in the Cloudflare dashboard.`); return recordDialog(r); }
    if (action === 'delete-record') { const r = dnsRecords.find(r => r.id === id); if (!r) throw new Error('This DNS record is no longer listed. Reload the domains.'); return confirmDialog('Delete DNS record?', `${r.type} ${r.name} → ${r.content}. This changes live DNS and may affect availability.`, async () => { await api(`/cloudflare/zones/${selectedZone}/records/${id}`, 'DELETE'); closeModal(); await loadDomains(); toast('DNS record deleted.'); }, true); }
    if (action === 'nameservers') {
      const d = domains[Number(button.dataset.index)];
      showModal(modalHead('SPACESHIP', `Nameservers for ${esc(d.name)}`) + `<form id="nameservers-form" data-domain="${esc(d.name)}"><label for="nameserver-hosts">Two to six hostnames, one per line</label><textarea id="nameserver-hosts" name="hosts" rows="5" required>${esc(d.nameservers?.hosts?.join('\n'))}</textarea><div class="notice warning">This replaces the nameservers of your live domain. All DNS records must already exist at the new provider. Email delivery may also be affected.</div><div class="modal-actions"><button class="button" type="button" data-action="close">Cancel</button><button class="button primary" type="submit">Review changes</button></div></form>`); return;
    }
    if (action === 'enable-startup' || action === 'disable-startup') { button.disabled = true; await api('/startup', 'POST', { enabled: action === 'enable-startup' }); toast(action === 'enable-startup' ? 'Stuurhut will start in the background after sign-in.' : 'Stuurhut startup disabled.'); render(); return; }
    if (action === 'scan-storage') { await api('/storage/scan', 'POST', {}); toast('Storage usage is being recalculated.'); }
  } catch (e) { toast(e.message, true); }
  finally { if (button.isConnected && !keepDisabled) button.disabled = false; }
});
// Only the forms below; other modules handle their own forms and buttons.
const appForms = ['detect-form', 'clone-form', 'service-form', 'game-form', 'credentials-form', 'record-form', 'nameservers-form'];
document.addEventListener('submit', async event => {
  const form = event.target; if (!appForms.includes(form.id)) return;
  if (document.body.classList.contains('is-offline')) { event.preventDefault(); return toast('Stuurhut is not reachable right now. Your changes are kept here; save again once the connection is back.', true); }
  event.preventDefault(); const submit = $('[type="submit"]', form); if (submit) submit.disabled = true;
  const data = Object.fromEntries(new FormData(form));
  try {
    const importType = data.type === 'bot' || data.type === 'game' ? data.type : '';
    if (form.id === 'detect-form') { const detected = await api('/detect', 'POST', data); addStep(() => importDialog(importType, data.cwd), detected || {}); }
    if (form.id === 'clone-form') {
      const label = submit.innerHTML; submit.textContent = 'Cloning repository…';
      try {
        const detected = await api('/clone', 'POST', data) || {};
        addStep(() => importDialog(importType, detected.cwd || ''), detected);
        toast(detected.cwd ? `Cloned into ${detected.cwd}. Review the detected settings.` : 'Repository cloned. Review the detected settings.');
      }
      finally { if (submit.isConnected) submit.innerHTML = label; }
    }
    if (form.id === 'service-form') {
      if (invalidJsonField(form)) return;
      const service = serviceFormValue(form,data);
      const id = form.dataset.id; await api(id ? `/services/${id}` : '/services', id ? 'PUT' : 'POST', service); closeModal(); await refresh(); toast('Project saved.');
    }
    if (form.id === 'game-form') { if (invalidJsonField(form)) return; await api('/games', 'POST', window.HavenGameUI.collect(form,data)); closeModal(); page = 'games'; await refresh(); toast('Installation started. Follow progress under Game servers.'); }
    if (form.id === 'credentials-form') { await api(`/integrations/${form.dataset.provider}`, 'POST', data); closeModal(); await refresh(); render(); await loadDomains(); toast('Credentials saved. Provider data refreshed.'); }
    if (form.id === 'record-form') {
      const id = form.dataset.id, zone = selectedZone, payload = { ...data, proxied: data.proxied === 'on' };
      confirmDialog(id ? 'Update DNS record?' : 'Create DNS record?', `${payload.type} ${payload.name} → ${payload.content}. This change will be sent directly to Cloudflare.`, async () => { await api(`/cloudflare/zones/${zone}/records${id ? `/${id}` : ''}`, id ? 'PUT' : 'POST', payload); closeModal(); await loadDomains(); toast('DNS record saved.'); });
      // Going back keeps what was typed instead of closing the whole flow.
      const back = $('#modal .modal-actions [data-action="close"]');
      if (back) { back.removeAttribute('data-action'); back.type = 'button'; back.textContent = 'Back to form'; back.addEventListener('click', () => recordDialog({ ...payload, id: id || undefined })); }
    }
    if (form.id === 'nameservers-form') {
      const domain = form.dataset.domain, hosts = data.hosts.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
      confirmDialog('Replace nameservers?', `${domain} will use ${hosts.join(', ')}. Make sure DNS is configured at the new provider.`, async () => { await api('/spaceship/nameservers', 'PUT', { domain, hosts }); closeModal(); await loadDomains(); toast('Nameservers updated. DNS propagation may take time.'); });
    }
  } catch (e) { toast(e.message, true); }
  finally { if (submit?.isConnected) submit.disabled = false; }
});
$('#modal').addEventListener('close', afterModalClose);
// Escape: same path as the backdrop, so edited forms ask before closing.
$('#modal').addEventListener('cancel', event => { event.preventDefault(); requestCloseModal(); });
// Handle Escape ourselves: Chrome stops honouring preventDefault on repeated 'cancel' events without a click in between.
$('#modal').addEventListener('keydown', event => {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || document.querySelector(':popover-open') || $('#modal [aria-expanded="true"]')) return;
  event.preventDefault(); requestCloseModal();
});
$('#modal').addEventListener('input', event => { if (event.target.closest?.('form') && !event.target.matches('[type=search], #console-form *, #modal-discard *')) modalDirty = true; });
$('#modal').addEventListener('click', event => {
  if (event.target.closest('[data-discard-confirm]')) return closeModal();
  if (event.target.closest('[data-discard-keep]')) { $('#modal-discard')?.remove(); return focusModalStart(); }
  if (event.target === $('#modal') && modalDownOutside) { const r = $('#modal').getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) requestCloseModal(); }
});
// A text selection that starts inside the dialog and ends on the backdrop is not a backdrop click.
let modalDownOutside = false;
$('#modal').addEventListener('pointerdown', event => { const r = $('#modal').getBoundingClientRect(); modalDownOutside = event.target === $('#modal') && (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom); });
window.addEventListener('DOMContentLoaded', () => {
  bootTimer = setTimeout(() => { if (!state) showBootNotice(); }, 8000);
  refresh();
  let lastRefresh = Date.now();
  setInterval(() => { if (refreshRun) return; const active = state?.services.some(s=>projectActivity(s)?.active); if (Date.now() - lastRefresh >= (document.hidden ? 15000 : active ? 1000 : 3000)) { lastRefresh = Date.now(); refresh(); } },1000);
}, { once: true });

