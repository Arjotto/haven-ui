// Admin tools: notification centre, activity log, bulk actions, maintenance mode and SSL/domain expiry.
// Everything works in the browser alone. Where the Stuurhut server offers a matching endpoint
// (GET /activity, GET /maintenance-mode, GET /certificates) it is used and the data is shared between admins:
// an endpoint that doesn't answer is tried again every 30 s, the maintenance list is reloaded every minute, and
// maintenance changes are merged into the server's current list. Otherwise data is kept in this browser
// (localStorage) and the UI says so.
window.HavenAdminTools = (() => {
  Object.assign(icons, {
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  });

  // ---------- storage ----------
  const PREFIX = 'stuurhut.';
  const load = (key, fallback) => { try { const v = JSON.parse(localStorage.getItem(PREFIX + key)); return v != null && Array.isArray(v) === Array.isArray(fallback) && typeof v === typeof fallback ? v : fallback; } catch { return fallback; } };
  const save = (key, value) => { try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch {} };
  const rawApi = window.api;
  const find = id => id === 'haven' ? state?.haven : state?.services?.find(s => s.id === id);
  const nameOf = id => find(id)?.name || id;
  const listPages = ['overview', 'websites', 'games', 'bots'];
  const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
  const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const fullFmt = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  function ago(at) {
    const s = Math.max(0, (Date.now() - at) / 1000);
    if (s < 45) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    if (s < 86400 * 7) return `${Math.round(s / 86400)} d ago`;
    return dateFmt.format(at);
  }
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  // ---------- maintenance mode ----------
  let maint = load('maintenance', {}), maintServer = false;
  function inMaintenance(id) { const m = maint[id]; return !!m && (!m.until || m.until > Date.now()); }
  const serverMaintenance = r => r && typeof r.projects === 'object' && r.projects && !Array.isArray(r.projects) ? { ...r.projects } : null;
  function applyMaintenance(next) {
    if (JSON.stringify(next) === JSON.stringify(maint)) return;
    maint = next; save('maintenance', maint); redraw();
  }
  // changes: project id -> new window, or null to end it. They are merged into the server's current list,
  // so a window another admin set after this page loaded is kept.
  async function persistMaintenance(changes) {
    save('maintenance', maint);
    if (!maintServer) return;
    try {
      const merged = serverMaintenance(await rawApi('/maintenance-mode')) || {};
      for (const [id, m] of Object.entries(changes)) { if (m) merged[id] = m; else delete merged[id]; }
      await rawApi('/maintenance-mode', 'PUT', { projects: merged });
      applyMaintenance(merged);
    } catch (e) { toast(`Maintenance mode was saved in this browser, but not on the server: ${e.message}`, true); }
  }
  function setMaintenance(ids, minutes, note) {
    const since = Date.now(), until = minutes ? since + minutes * 60000 : null;
    ids.forEach(id => { maint[id] = { since, until, note: note || '' }; });
    persistMaintenance(Object.fromEntries(ids.map(id => [id, maint[id]])));
    record({ text: `Turned on maintenance mode for ${ids.map(nameOf).join(', ')}${until ? ` until ${timeFmt.format(until)}` : ''}`, project: ids.length === 1 ? ids[0] : '', ok: true });
    redraw();
  }
  function endMaintenance(ids, reason = '') {
    const ended = ids.filter(id => maint[id]);
    if (!ended.length) return;
    ended.forEach(id => delete maint[id]);
    persistMaintenance(Object.fromEntries(ended.map(id => [id, null])));
    if (reason) ended.forEach(id => notify('info', `${nameOf(id)} left maintenance mode`, reason, id));
    else record({ text: `Ended maintenance mode for ${ended.map(nameOf).join(', ')}`, project: ended.length === 1 ? ended[0] : '', ok: true });
    redraw();
  }
  function maintenanceDialog(ids) {
    ids = ids.filter(id => !find(id)?.self);
    if (!ids.length) return;
    const one = ids.length === 1, title = one ? `Maintenance: ${esc(nameOf(ids[0]))}` : `Maintenance for ${ids.length} projects`;
    const options = [[30, '30 min'], [60, '1 hour'], [120, '2 hours'], [240, '4 hours'], [0, 'Until I turn it off']];
    showModal(modalHead('MAINTENANCE MODE', title) + `<form id="adm-maintenance-editor" class="adm-form">
      ${one ? '' : `<p class="adm-form-names">${ids.map(id => esc(nameOf(id))).join(', ')}</p>`}
      <fieldset class="adm-choice"><legend>How long</legend>${options.map(([m, label], i) => `<label><input type="radio" name="minutes" value="${m}" ${i === 1 ? 'checked' : ''}><span>${label}</span></label>`).join('')}</fieldset>
      <label for="adm-maintenance-note">Note for other admins <span class="muted">(optional)</span></label>
      <input id="adm-maintenance-note" name="note" maxlength="140" autocomplete="off" placeholder="For example: updating plugins">
      <ul class="adm-facts">
        <li>Alerts for ${one ? 'this project' : 'these projects'} are muted in the notification centre.</li>
        <li>${one ? 'It doesn’t' : 'They don’t'} count as “needs attention” while maintenance is on.</li>
        <li>Stuurhut doesn’t stop or start anything: you stay in control.</li>
        <li>A maintenance page for visitors needs support in the Stuurhut server and isn’t available yet.</li>
      </ul>
      ${maintServer ? '' : '<p class="fine-print">Saved in this browser only. Other admins don’t see this maintenance window.</p>'}
      <div class="modal-actions"><button type="button" class="button" data-action="close">Cancel</button><button class="button primary" type="submit">${icon('wrench')}Start maintenance</button></div>
    </form>`);
    const form = $('#adm-maintenance-editor');
    form.addEventListener('submit', event => {
      event.preventDefault();
      const minutes = Number(form.elements.minutes.value) || 0, note = form.elements.note.value.trim();
      setMaintenance(ids, minutes, note); closeModal();
      if (selecting) stopSelecting();
      toast(`Maintenance mode on for ${one ? nameOf(ids[0]) : `${ids.length} projects`}${maint[ids[0]]?.until ? ` until ${timeFmt.format(maint[ids[0]].until)}` : ''}.`);
    });
  }
  const maintText = m => `${m.until ? `until ${timeFmt.format(m.until)}` : 'until turned off'}${m.note ? ` · ${m.note}` : ''}`;
  function badge(s) {
    const m = maint[s.id];
    return m && inMaintenance(s.id) ? `<span class="row-state is-maintenance" title="Maintenance mode ${esc(maintText(m))}">${icon('wrench')}Maintenance</span>` : '';
  }
  function projectNotice(s) {
    const m = maint[s.id];
    if (!m || !inMaintenance(s.id)) return '';
    return `<div class="adm-mm-notice" role="status">${icon('wrench')}<p><strong>Maintenance mode</strong> <span>${esc(maintText(m))}. Alerts are muted and this project doesn’t count as needing attention.</span></p><button type="button" class="button" data-adm-maintenance-end="${esc(s.id)}">End maintenance</button></div>`;
  }
  function heroButton(s) {
    if (s.self) return '';
    const on = inMaintenance(s.id);
    return `<button type="button" class="icon-button adm-hero-mm${on ? ' is-on' : ''}" ${on ? `data-adm-maintenance-end="${esc(s.id)}"` : `data-adm-maintenance="${esc(s.id)}"`} aria-label="${on ? 'End maintenance mode' : 'Maintenance mode'}" title="${on ? 'End maintenance mode' : 'Maintenance mode…'}">${icon('wrench')}<span class="adm-hero-mm-label" aria-hidden="true">Maintenance</span></button>`;
  }
  function menuItem(s) {
    if (s.self) return '';
    const on = inMaintenance(s.id), id = esc(s.id);
    return `<button type="button" class="row-menu-item" role="menuitem" tabindex="-1" ${on ? `data-adm-maintenance-end="${id}"` : `data-adm-maintenance="${id}"`}>${icon('wrench')}<span>${on ? 'End maintenance' : 'Maintenance mode…'}</span></button>`;
  }

  // ---------- notifications ----------
  let notes = load('notifications', []), seenAt = load('seenAt', 0), fired = load('fired', {}), snapshot = load('snapshot', null);
  const lastLocal = {};
  function notify(tone, title, detail = '', project = '', key = '') {
    if (key) {
      if (fired[key]) return;
      // Keys older than 90 days are forgotten so the list doesn't grow forever; disk-low is cleared by scanSystem.
      const old = Date.now() - 90 * 86400000;
      for (const k in fired) if (k !== 'disk-low' && fired[k] < old) delete fired[k];
      fired[key] = Date.now(); save('fired', fired);
    }
    const muted = !!project && inMaintenance(project);
    notes.unshift({ id: uid(), at: Date.now(), tone, title, detail, project, muted });
    notes = notes.slice(0, 150); save('notifications', notes);
    updateBell();
    if (drawerOpen && tab === 'notifications') drawDrawer();
  }
  const unread = () => notes.filter(n => n.at > seenAt && !n.muted).length;
  const rawAttention = s => ['error', 'unhealthy', 'partial', 'retrying', 'unverified'].includes(s.state) || !!window.HavenOperationsUI?.hasUpdateError?.(s);
  const transitional = ['starting', 'stopping', 'preparing', 'updating', 'installing', 'restarting', 'retrying'];
  const upStates = ['running', 'unverified', 'unhealthy', 'partial'];
  function scanProjects() {
    if (!state?.services || state.preview) return;
    const list = projectsFor('overview'), next = {}, first = !snapshot;
    for (const s of list) {
      const prev = snapshot?.[s.id], attn = rawAttention(s);
      if (transitional.includes(s.state) || s.busy) { next[s.id] = prev ? { ...prev, name: s.name } : { name: s.name, attn: false, state: s.state }; continue; }
      next[s.id] = { name: s.name, attn, state: s.state };
      const detail = s.error || stateLabels[s.state] || s.state;
      const tone = s.state === 'error' ? 'danger' : 'warning';
      if (first) { if (attn) notify(tone, `${s.name} needs attention`, detail, s.id); continue; }
      if (!prev) { notify('info', `${s.name} was added`, '', s.id); continue; }
      const local = Date.now() - (lastLocal[s.id] || 0) < 180000;
      if (attn && !prev.attn) notify(tone, `${s.name} needs attention`, detail, s.id);
      else if (!attn && prev.attn) notify('success', `${s.name} is working again`, stateLabels[s.state] || s.state, s.id);
      else if (prev.state !== s.state && !local) {
        if (s.state === 'stopped' && upStates.includes(prev.state)) notify('warning', `${s.name} stopped`, 'Stopped outside this browser, or the process exited on its own.', s.id);
        else if (upStates.includes(s.state) && prev.state === 'stopped') notify('info', `${s.name} started`, 'Started outside this browser or by its startup settings.', s.id);
      }
    }
    if (!first && list.length) for (const id in snapshot) if (!next[id]) notify('info', `${snapshot[id].name} was removed`, 'It is no longer managed by Stuurhut.');
    snapshot = next; save('snapshot', snapshot);
  }
  function scanSystem() {
    const disk = state?.system?.disk;
    if (disk?.total) {
      const free = disk.free / disk.total * 100;
      if (free < 10) notify('warning', 'Disk space is running low', `${Math.round(free)}% free on ${state.system.hostname || 'this computer'}.`, '', 'disk-low');
      else if (free > 15 && fired['disk-low']) { delete fired['disk-low']; save('fired', fired); }
    }
    const u = state?.managerUpdate?.status;
    if (u?.latest && u.current && u.latest !== u.current) notify('info', `Stuurhut ${String(u.latest).slice(0, 12)} is available`, `You run ${u.current}. Install it from the Stuurhut project page.`, 'haven', `update-${u.latest}`);
  }

  // ---------- activity log ----------
  let activity = load('activity', []), activityServer = false, serverActivity = null;
  const skip = /^\/(presence|frontend-plan|detect|discover|bots\/discover|cloudflare\/analytics|network\/inspect|manager-update\/check|storage\/scan|push\/test|webhooks\/test|auth\/logout|activity|maintenance-mode|certificates)\b|\/preview\b|\/publishing\/verify|\/game-domain\/preview|\/domain-suggestions\b|^\/network\/tunnels(?:\?|$)|\/publishing\/tunnels(?:\?|$)/;
  const svc = (re, fn) => [re, (m, data, method) => fn(nameOf(decodeURIComponent(m[1])), m, data, method), m => decodeURIComponent(m[1])];
  const describers = [
    svc(/^\/services\/([^/]+)\/(start|stop|restart|force-stop)$/, (n, m) => `${{ start: 'Started', stop: 'Stopped', restart: 'Restarted', 'force-stop': 'Force-stopped' }[m[2]]} ${n}`),
    svc(/^\/services\/([^/]+)\/ownership(\/takeover)?$/, n => `Took over management of ${n}`),
    svc(/^\/services\/([^/]+)\/backups\/[^/]+$/, n => `Deleted a backup of ${n}`),
    svc(/^\/services\/([^/]+)\/backup/, n => `Made a backup of ${n}`),
    svc(/^\/services\/([^/]+)\/automation$/, n => `Changed the update & backup schedule of ${n}`),
    svc(/^\/services\/([^/]+)\/update-settings$/, n => `Changed update settings of ${n}`),
    svc(/^\/services\/([^/]+)\/domain$/, (n, m, d) => d?.domain ? `Linked ${d.domain} to ${n}` : `Changed the domain of ${n}`),
    svc(/^\/services\/([^/]+)\/ports$/, n => `Changed ports of ${n}`),
    svc(/^\/services\/([^/]+)\/publishing/, n => `Changed publishing of ${n}`),
    svc(/^\/services\/([^/]+)\/game-domain/, n => `Changed the game address of ${n}`),
    svc(/^\/services\/([^/]+)\/config-file$/, (n, m, d) => `Edited ${d?.path || d?.file || 'a config file'} of ${n}`),
    svc(/^\/services\/([^/]+)\/jvm$/, n => `Changed Java memory of ${n}`),
    svc(/^\/services\/([^/]+)\/firewall$/, n => `Changed firewall rules for ${n}`),
    svc(/^\/services\/([^/]+)\/rcon-config$/, n => `Changed console access of ${n}`),
    svc(/^\/services\/([^/]+)\/rcon$/, n => `Ran a console command on ${n}`),
    svc(/^\/services\/([^/]+)\/preferences$/, n => `Changed preferences of ${n}`),
    svc(/^\/services\/([^/]+)\/(deploy|gameUpdate|rollback|restore|recoverRestore)$/, (n, m) => `${{ deploy: 'Started a code update of', gameUpdate: 'Started a game update of', rollback: 'Rolled back the code of', restore: 'Restored a backup of', recoverRestore: 'Recovered the original data of' }[m[2]]} ${n}`),
    svc(/^\/services\/([^/]+)$/, (n, m, d, method) => method === 'DELETE' ? `Removed ${n} from Stuurhut` : `Changed settings of ${n}`),
    [/^\/processes\/[^/]+\/console$/, () => 'Sent a console command'],
    [/^\/services$/, (m, d) => `Added ${d?.name || 'a project'}`],
    [/^\/(window-)?startup$/, () => 'Saved startup settings'],
    [/^\/clone$/, (m, d) => `Added ${d?.name || 'a project'} from GitHub`],
    [/^\/games\/jobs\/[^/]+\/cancel$/, () => 'Cancelled a game server job'],
    [/^\/games$/, (m, d) => `Created game server ${d?.name || ''}`.trim()],
    [/^\/integrations\/(\w+)/, (m, d, method) => `${method === 'DELETE' ? 'Disconnected' : 'Changed the connection to'} ${m[1][0].toUpperCase() + m[1].slice(1)}`],
    [/^\/spaceship\/nameservers$/, (m, d) => `Changed nameservers${d?.domain ? ` of ${d.domain}` : ''}`],
    [/^\/cloudflare\/zones\/[^/]+\/records/, (m, d, method) => `${method === 'DELETE' ? 'Deleted' : method === 'POST' ? 'Added' : 'Changed'} a DNS record${d?.name ? ` (${d.name})` : ''}`],
    [/^\/(cloudflare|network)\/tunnels/, () => 'Changed tunnels'],
    [/^\/network\/routing$/, () => 'Changed network routing'],
    [/^\/manager-update$/, () => 'Changed Stuurhut update settings'],
    [/^\/haven\/restart$/, () => 'Restarted Stuurhut'],
    [/^\/haven/, () => 'Changed Stuurhut access settings'],
    [/^\/settings$/, () => 'Changed app settings'],
    [/^\/webhooks/, (m, d, method) => method === 'DELETE' ? 'Removed a webhook' : 'Changed webhooks'],
    [/^\/desktop\/install$/, () => 'Installed the desktop shortcut'],
    [/^\/auth\/password$/, () => 'Changed the local password'],
    [/^\/groups\/action$/, (m, d) => `${d?.action ? d.action[0].toUpperCase() + d.action.slice(1) : 'Ran an action on'} group ${d?.group || ''}`.trim()],
    [/^\/push\//, () => 'Changed push notifications'],
  ];
  function describe(route, method, data) {
    const path = route.split('?')[0];
    for (const [re, fn, idOf] of describers) {
      const m = path.match(re);
      if (m) return { text: fn(m, data, method), project: idOf ? idOf(m) : '' };
    }
    return { text: `${method} ${path}`, project: '' };
  }
  // Server entries may carry `at` as an ISO string; entries without a valid time are left out.
  const activityList = list => list.map(a => ({ ...a, at: typeof a.at === 'string' ? Date.parse(a.at) : a.at })).filter(a => Number.isFinite(a.at));
  function record(entry) {
    const item = { id: uid(), at: Date.now(), who: 'You (this browser)', ...entry };
    activity.unshift(item); activity = activity.slice(0, 300); save('activity', activity);
    if (activityServer) {
      serverActivity = [item, ...(serverActivity || [])].slice(0, 300);
      rawApi('/activity', 'POST', { text: item.text, project: item.project, ok: item.ok, error: item.error || '' }).catch(() => {});
    }
    if (drawerOpen && tab === 'activity') drawDrawer();
  }
  window.api = async function (route, method = 'GET', data) {
    if (method === 'GET' || skip.test(route)) return rawApi.apply(this, arguments);
    const entry = describe(route, method, data);
    if (entry.project) lastLocal[entry.project] = Date.now();
    // A group action starts or stops every member; mark them all so the scan doesn't report it as done elsewhere.
    if (/^\/groups\/action(?:\?|$)/.test(route) && data?.group) for (const s of state?.services || []) if (s.group === data.group) lastLocal[s.id] = Date.now();
    try { const result = await rawApi.apply(this, arguments); record({ ...entry, ok: true }); return result; }
    catch (error) { record({ ...entry, ok: false, error: error.message }); throw error; }
  };

  // ---------- bell and drawer ----------
  let drawerOpen = false, tab = 'notifications', drawerSeenAt = 0, drawer = null, opener = null;
  function bellHTML(where) { return `<button type="button" class="icon-button adm-bell adm-bell-${where}" data-adm-bell aria-haspopup="dialog" aria-expanded="false" aria-label="Notifications" title="Notifications">${icon('bell')}<span class="adm-bell-count" hidden></span></button>`; }
  function mountBell() {
    const brand = $('.sidebar .brand');
    if (brand && !$('.adm-bell-side')) brand.insertAdjacentHTML('afterend', bellHTML('side'));
    const right = $('.topbar-right');
    if (right && !$('.adm-bell-top')) right.insertAdjacentHTML('afterbegin', bellHTML('top'));
    updateBell();
  }
  /* The number on the bell is the same as in the "Needs attention" panel: projects that need attention right now.
     Other unread news (added, recovered, expiring) shows as a dot without a number. */
  const attentionNow = () => { try { return state?.services ? projectsFor('overview').filter(needsAttention).length : 0; } catch { return 0; } };
  function updateBell() {
    const n = unread(), urgent = attentionNow();
    document.querySelectorAll('[data-adm-bell]').forEach(b => {
      const count = b.querySelector('.adm-bell-count');
      count.hidden = !n && !urgent; count.textContent = urgent ? urgent > 99 ? '99+' : String(urgent) : '';
      count.classList.toggle('is-dot', !urgent && !!n); count.classList.toggle('is-urgent', !!urgent);
      b.classList.toggle('has-unread', !!n || !!urgent);
      b.setAttribute('aria-label', [urgent ? `${urgent} ${urgent === 1 ? 'project needs' : 'projects need'} attention` : '', n ? `${n} new ${n === 1 ? 'notification' : 'notifications'}` : ''].filter(Boolean).join(', ') || 'Notifications');
      b.setAttribute('aria-expanded', String(drawerOpen));
    });
  }
  // Replaces an element's content only when it changed, and puts keyboard focus back on the same control.
  const lastHTML = new WeakMap();
  function swapHTML(el, html) {
    if (lastHTML.get(el) === html) return;
    const active = el.contains(document.activeElement) ? document.activeElement : null;
    const key = active && [...active.attributes].find(a => a.name.startsWith('data-'));
    el.innerHTML = html; lastHTML.set(el, html);
    if (key) el.querySelector(`[${key.name}="${CSS.escape(key.value)}"]`)?.focus({ preventScroll: true });
  }
  function noteHTML(n) {
    const isNew = n.at > drawerSeenAt && !n.muted, project = n.project && find(n.project);
    return `<li class="adm-note tone-${esc(n.tone)}${isNew ? ' is-new' : ''}${n.muted ? ' is-muted' : ''}"><i aria-hidden="true"></i><div><p class="adm-note-title">${esc(n.title)}</p>${n.detail ? `<p class="adm-note-detail">${esc(n.detail)}</p>` : ''}<p class="adm-note-meta"><time title="${esc(fullFmt.format(n.at))}">${ago(n.at)}</time>${n.muted ? '<span>Muted · maintenance</span>' : ''}${project ? `<button type="button" class="text-button" data-open-project="${esc(n.project)}" data-adm-close>Open ${esc(project.name)}</button>` : ''}</p></div></li>`;
  }
  function activityHTML(a) {
    return `<li class="adm-act${a.ok === false ? ' is-failed' : ''}"><time title="${esc(fullFmt.format(a.at))}">${timeFmt.format(a.at)}<small>${ago(a.at)}</small></time><div><p>${esc(a.text)}</p><p class="adm-act-meta">${esc(a.who || 'Unknown')}${a.ok === false ? ` · <span class="adm-failed">Failed${a.error ? `: ${esc(a.error)}` : ''}</span>` : ''}</p></div></li>`;
  }
  function drawDrawer() {
    if (!drawer) return;
    const scroll = drawer.querySelector('.adm-drawer-body')?.scrollTop || 0;
    const n = unread(), list = tab === 'notifications' ? notes : (serverActivity || activity);
    const body = tab === 'notifications'
      ? notes.length ? `<ul class="adm-notes">${notes.map(noteHTML).join('')}</ul>` : `<div class="adm-empty">${icon('bell')}<p>No notifications yet.</p><small>Stuurhut tells you here when a project needs attention, stops unexpectedly, recovers, or when a domain or certificate is about to expire.</small></div>`
      : list.length ? `<ul class="adm-acts">${list.map(activityHTML).join('')}</ul>` : `<div class="adm-empty">${icon('clock')}<p>No activity yet.</p><small>Starting, stopping and changing projects or settings shows up here.</small></div>`;
    const foot = tab === 'notifications'
      ? `<p>Kept in this browser while Stuurhut is open. <button type="button" class="text-button" data-page="settings" data-settings-section="notifications" data-adm-close>Push &amp; webhook alerts</button></p>`
      : activityServer ? '<p>Shared log from the Stuurhut server.</p>' : '<p>Saved in this browser only.</p>';
    swapHTML(drawer, `<div class="adm-drawer-head"><div class="adm-tabs" role="tablist"><button type="button" role="tab" aria-selected="${tab === 'notifications'}" data-adm-tab="notifications">Notifications${n ? `<span class="adm-tab-count">${n}</span>` : ''}</button><button type="button" role="tab" aria-selected="${tab === 'activity'}" data-adm-tab="activity">Activity log</button></div><button type="button" class="icon-button" data-adm-close aria-label="Close" title="Close (Esc)">${icon('close')}</button></div>
      ${list.length ? `<div class="adm-drawer-tools"><span>${tab === 'notifications' ? `${notes.length} notification${notes.length === 1 ? '' : 's'}` : `${list.length} action${list.length === 1 ? '' : 's'}`}</span>${tab === 'notifications' || !activityServer ? `<button type="button" class="text-button" data-adm-clear>Clear</button>` : ''}</div>` : ''}
      <div class="adm-drawer-body" role="tabpanel">${body}</div><div class="adm-drawer-foot">${foot}</div>`);
    drawer.querySelector('.adm-drawer-body').scrollTop = scroll;
  }
  async function loadServerActivity() {
    if (!activityServer) return;
    try { const r = await rawApi('/activity'); if (Array.isArray(r)) { serverActivity = activityList(r); if (drawerOpen && tab === 'activity') drawDrawer(); } } catch {}
  }
  function openDrawer(from) {
    if (unread()) tab = 'notifications';
    if (!drawer) { drawer = document.createElement('aside'); drawer.className = 'adm-drawer'; drawer.setAttribute('role', 'dialog'); drawer.setAttribute('aria-label', 'Notifications and activity'); document.body.append(drawer); }
    opener = from || null; drawerOpen = true; drawerSeenAt = seenAt;
    seenAt = Date.now(); save('seenAt', seenAt);
    drawDrawer(); updateBell(); loadServerActivity();
    drawer.hidden = false; requestAnimationFrame(() => drawer.classList.add('is-open'));
    drawer.querySelector(`[data-adm-tab="${tab}"]`)?.focus({ preventScroll: true });
  }
  function closeDrawer(restore = true) {
    if (!drawerOpen) return;
    drawerOpen = false; drawer.classList.remove('is-open'); drawer.hidden = true; updateBell();
    if (restore && opener?.isConnected) opener.focus({ preventScroll: true });
  }

  // ---------- bulk actions ----------
  let selecting = false, picked = new Set(), bar = null, running = false;
  const selectable = s => !!s && !s.self;
  function selectButton() {
    if (!listPages.includes(page)) return '';
    return `<button type="button" class="button adm-select-toggle${selecting ? ' is-on' : ''}" data-adm-select aria-pressed="${selecting}" title="${selecting ? 'Stop selecting' : 'Select projects to start, stop or restart them together'}" aria-label="${selecting ? 'Done selecting' : 'Select projects'}">${icon(selecting ? 'close' : 'check')}<span class="adm-select-label">${selecting ? 'Done' : 'Select'}</span></button>`;
  }
  function cardClass(s) { return `${selecting ? ' adm-selecting' : ''}${selecting && picked.has(s.id) ? ' adm-picked' : ''}${inMaintenance(s.id) ? ' adm-in-maintenance' : ''}`; }
  function cardTop(s) {
    if (!selecting) return '';
    if (!selectable(s)) return '<span class="adm-pick is-disabled" title="Stuurhut itself can’t be part of a bulk action"></span>';
    return `<label class="adm-pick"><input type="checkbox" data-adm-pick="${esc(s.id)}" ${picked.has(s.id) ? 'checked' : ''} aria-label="Select ${esc(s.name)}"></label>`;
  }
  function startSelecting() { selecting = true; picked.clear(); window.render(); drawBar(); }
  function stopSelecting() { selecting = false; picked.clear(); bar?.remove(); bar = null; if (listPages.includes(page)) window.render(); }
  function visibleIds() { return [...document.querySelectorAll('#services-body [data-card-id]')].map(el => el.dataset.cardId).filter(id => selectable(find(id))); }
  // Bulk actions use only the picked projects that are on screen; a search can hide some of them.
  function pickedIds() { const shown = new Set(visibleIds()); return [...picked].filter(id => shown.has(id)); }
  function drawBar() {
    if (!selecting) return;
    if (!bar) { bar = document.createElement('div'); bar.className = 'adm-bulkbar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Bulk actions'); document.body.append(bar); }
    const ids = pickedIds(), n = ids.length, all = visibleIds(), allPicked = all.length && all.every(id => picked.has(id));
    const dis = n && !running ? '' : 'disabled';
    const anyMaint = ids.some(inMaintenance);
    swapHTML(bar, `<span class="adm-bulk-count" aria-live="polite">${running ? esc(running) : n ? `${n} selected` : 'Select projects'}</span>
      <button type="button" class="text-button" data-adm-bulk="all" ${running ? 'disabled' : ''}>${allPicked ? 'Clear selection' : 'Select all'}</button>
      <span class="adm-bulk-sep"></span>
      <button type="button" class="button" data-adm-bulk="start" ${dis}>${icon('play')}<span>Start</span></button>
      <button type="button" class="button" data-adm-bulk="restart" ${dis}>${icon('restart')}<span>Restart</span></button>
      <button type="button" class="button" data-adm-bulk="stop" ${dis}>${icon('stop')}<span>Stop</span></button>
      <button type="button" class="button" data-adm-bulk="${anyMaint ? 'maintenance-end' : 'maintenance'}" ${dis}>${icon('wrench')}<span>${anyMaint ? 'End maintenance' : 'Maintenance'}</span></button>
      <button type="button" class="icon-button" data-adm-select aria-label="Cancel selection" title="Cancel (Esc)" ${running ? 'disabled' : ''}>${icon('close')}</button>`);
  }
  function skipReason(s, action) {
    if (!s) return 'no longer exists';
    if (s.state === 'external') return 'not managed by Stuurhut';
    if (s.busy || transitional.includes(s.state)) return 'busy';
    const up = isLive(s);
    if (action === 'start' && up) return 'already running';
    if (action === 'stop' && !up) return 'already stopped';
    if (action === 'restart' && !up) return 'not running';
    return '';
  }
  function runBulk(action) {
    const items = pickedIds().map(find);
    const go = items.filter(s => !skipReason(s, action)), skipped = items.filter(s => skipReason(s, action));
    const verb = { start: 'Start', stop: 'Stop', restart: 'Restart' }[action];
    if (!go.length) return toast(`Nothing to ${action}: ${skipped.map(s => `${s?.name || '?'} (${skipReason(s, action)})`).join(', ')}.`);
    const consequence = action === 'stop' ? 'They stay offline until you start them again; visitors and players are disconnected.' : action === 'restart' ? 'Each one is briefly unavailable while it stops and starts again.' : 'They start one after another.';
    const skipText = skipped.length ? ` Skipped: ${skipped.map(s => `${s?.name || '?'} (${skipReason(s, action)})`).join(', ')}.` : '';
    confirmDialog(`${verb} ${go.length} project${go.length === 1 ? '' : 's'}?`, `${go.map(s => s.name).join(', ')}. ${consequence}${skipText}`, async () => {
      closeModal();
      await execute(action, go);
    }, action === 'stop');
    $('#confirm-action').textContent = `${verb} ${go.length}`;
  }
  async function execute(action, list) {
    const failed = [];
    const word = { start: 'Starting', stop: 'Stopping', restart: 'Restarting' }[action];
    for (const [i, s] of list.entries()) {
      running = `${word} ${i + 1} of ${list.length}…`; drawBar();
      const id = s.id, seq = (projectActionSeq.get(id) || 0) + 1; projectActionSeq.set(id, seq);
      const pending = { action, phase: action === 'start' ? 'starting' : 'stopping', status: 'running', startedAt: Date.now() };
      pendingProjectActions.set(id, pending); renderServices();
      try {
        const result = await api(`/services/${encodeURIComponent(id)}/${action}`, 'POST', {});
        // A force stop during the request takes over this project; leave its state alone.
        if (projectActionSeq.get(id) !== seq) continue;
        if (result?.id === id) state.services = state.services.map(x => x.id === id ? { ...x, ...result } : x);
        if (result?.activity) pendingProjectActions.delete(id); else pendingProjectActions.set(id, { ...pending, phase: action === 'stop' ? 'stopping' : 'readiness' });
        statusWatch.set(id, { action, seq, name: s.name, since: Date.now(), sawChange: false });
      } catch (error) {
        if (projectActionSeq.get(id) !== seq) continue;
        failed.push(`${s.name}: ${error.message}`);
        pendingProjectActions.set(id, { ...pending, phase: 'error', status: 'error', error: error.message, finishedAt: Date.now() });
      }
    }
    running = false;
    const done = list.length - failed.length;
    stopSelecting();
    try { await refresh(); } catch {}
    if (failed.length) toast(`${{ start: 'Started', stop: 'Stopped', restart: 'Restarted' }[action]} ${done} of ${list.length}; failed: ${failed.join('; ')}`, true);
    else toast(`${word} ${done} project${done === 1 ? '' : 's'}… Waiting for status.`);
  }

  // ---------- SSL and domain expiry ----------
  let certs = load('certificates', null), certServer = null, regDomains = null, expiryAt = 0, expiryBusy = false;
  const DAY = 86400000;
  // Whole calendar days (local time) from today to the day of `at`, so "today" matches the date shown.
  const dayStart = at => new Date(at).setHours(0, 0, 0, 0);
  const daysLeft = at => Math.round((dayStart(at) - dayStart(Date.now())) / DAY);
  const isExpired = at => at <= Date.now();
  function expiryItems() {
    const items = [];
    for (const d of regDomains || (Array.isArray(domains) ? domains : [])) {
      const at = Date.parse(d.expirationDate || d.expiresAt || '');
      if (d.name && at) items.push({ kind: 'domain', host: d.name, at, auto: d.autoRenew ?? null });
    }
    for (const c of certs?.items || []) {
      const at = typeof c.expiresAt === 'number' ? c.expiresAt : Date.parse(c.expiresAt || c.validTo || '');
      if (c.host && at) items.push({ kind: 'ssl', host: c.host, at, issuer: c.issuer || '' });
    }
    return items.sort((a, b) => a.at - b.at);
  }
  const tier = x => { const days = daysLeft(x.at); return isExpired(x.at) ? 'expired' : days <= 7 ? 'danger' : days <= 30 ? 'warn' : 'ok'; };
  function expiryRow(x) {
    const days = daysLeft(x.at), t = tier(x);
    const when = isExpired(x.at) ? days === 0 ? 'Expired today' : `Expired ${-days} day${days === -1 ? '' : 's'} ago` : days === 0 ? 'Expires today' : `${days} day${days === 1 ? '' : 's'} left`;
    const extra = x.kind === 'domain' ? (x.auto === true ? 'Auto-renew on' : x.auto === false ? '<span class="adm-warn-text">Auto-renew off</span>' : '') : x.issuer ? esc(x.issuer) : '';
    return `<li class="adm-exp tier-${t}"><span class="adm-exp-icon" aria-hidden="true">${icon(x.kind === 'ssl' ? 'lock' : 'globe')}</span><div class="adm-exp-main"><strong title="${esc(x.host)}">${esc(x.host)}</strong><small>${x.kind === 'ssl' ? 'SSL certificate' : 'Domain registration'}${extra ? ` · ${extra}` : ''}</small></div><time title="${esc(fullFmt.format(x.at))}">${dateFmt.format(x.at)}</time><span class="adm-exp-pill">${when}</span></li>`;
  }
  function expiryPanel() {
    const items = expiryItems(), notesHTML = [];
    if (!state?.integrations?.spaceship) notesHTML.push('Connect Spaceship to see when your domains need renewing.');
    if (certServer === false) notesHTML.push('SSL certificate dates are not available yet.');
    const soon = items.filter(x => daysLeft(x.at) <= 30).length;
    return `<section class="panel adm-expiry" id="adm-expiry"><div class="panel-heading"><div><div class="eyebrow">RENEWALS</div><h2>SSL &amp; domain expiry</h2></div><span class="subtle-pill">${expiryBusy && !items.length ? 'Checking…' : soon ? `${soon} within 30 days` : items.length ? 'Nothing due soon' : 'No dates yet'}</span></div>
      ${items.length ? `<ul class="adm-exp-list">${items.map(expiryRow).join('')}</ul>` : expiryBusy ? skeletonInline('is-pill') : ''}
      ${notesHTML.map(t => `<p class="fine-print adm-exp-note">${t}</p>`).join('')}
      ${items.length ? '<p class="fine-print adm-exp-note">You get a notification 30, 14, 7 and 1 days before something expires.</p>' : ''}</section>`;
  }
  function redrawExpiry() { const el = $('#adm-expiry'); if (el && page === 'domains') el.outerHTML = expiryPanel(); }
  async function refreshExpiry() {
    if (expiryBusy || !state) return;
    expiryBusy = true; expiryAt = Date.now();
    try {
      const jobs = [rawApi('/certificates').then(r => { const list = Array.isArray(r) ? r : Array.isArray(r?.items) ? r.items : null; certServer = !!list; if (list) { certs = { at: Date.now(), items: list }; save('certificates', certs); } }).catch(() => { certServer = false; })];
      if (state.integrations?.spaceship) jobs.push(rawApi('/spaceship/domains').then(r => { regDomains = Array.isArray(r) ? r : Array.isArray(r?.items) ? r.items : regDomains; }).catch(() => {}));
      await Promise.all(jobs);
    } finally { expiryBusy = false; }
    redrawExpiry(); scanExpiry();
  }
  function scanExpiry() {
    for (const x of expiryItems()) {
      const days = daysLeft(x.at), expired = isExpired(x.at); if (days > 30) continue;
      const bucket = expired ? 'expired' : [0, 1, 7, 14, 30].find(b => days <= b), what = x.kind === 'ssl' ? `SSL certificate for ${x.host}` : `Domain ${x.host}`;
      const title = expired ? `${what} has expired` : days === 0 ? `${what} expires today` : `${what} expires in ${days} day${days === 1 ? '' : 's'}`;
      const detail = x.kind === 'domain' ? (x.auto === true ? 'Auto-renew is on at Spaceship.' : x.auto === false ? 'Auto-renew is off: renew it at Spaceship.' : 'Check the renewal at Spaceship.') : 'Renew the certificate or check the automatic renewal.';
      notify(days <= 7 ? 'danger' : 'warning', title, `${detail} Expiry date: ${dateFmt.format(x.at)}.`, '', `exp-${x.kind}-${x.host}-${new Date(x.at).toISOString().slice(0, 10)}-${bucket}`);
    }
  }

  // ---------- capability probes ----------
  // Runs at load and again from tick: every 30 s while an endpoint hasn't answered (for example while the
  // dashboard is locked), otherwise every 60 s to pick up maintenance windows other admins changed.
  let probeAt = 0, probing = false;
  async function probe() {
    if (probing) return;
    probing = true; probeAt = Date.now();
    try {
      try { const m = serverMaintenance(await rawApi('/maintenance-mode')); if (m) { maintServer = true; applyMaintenance(m); } } catch {}
      if (!activityServer) try { const r = await rawApi('/activity'); if (Array.isArray(r)) { activityServer = true; serverActivity = activityList(r); if (drawerOpen && tab === 'activity') drawDrawer(); } } catch {}
    } finally { probing = false; }
  }

  // ---------- render glue ----------
  function redraw() {
    if (listPages.includes(page)) renderServices();
    else if (page === 'project') window.HavenProjectUI?.render();
    drawBar();
  }
  let lastPage = page;
  function tick() {
    if (!state) return;
    mountBell();
    for (const id of Object.keys(maint)) if (maint[id]?.until && maint[id].until <= Date.now()) endMaintenance([id], 'The maintenance window ended.');
    scanProjects(); scanSystem(); updateBell();
    let pageChanged = false;
    if (page !== lastPage) { lastPage = page; pageChanged = true; if (selecting && !listPages.includes(page)) stopSelecting(); }
    if (selecting) {
      // Picks from another tab are dropped when the page changes; drawBar only repaints when the bar changes.
      const shown = new Set(visibleIds());
      for (const id of [...picked]) if (!find(id) || (pageChanged && !shown.has(id))) picked.delete(id);
      drawBar();
    }
    if (Date.now() - probeAt > (maintServer && activityServer ? 60000 : 30000)) probe();
    if (Date.now() - expiryAt > 6 * 3600000 && !expiryBusy) refreshExpiry();
  }

  // ---------- events ----------
  // Remember which admin control was really clicked. The app may re-render (morph) the page before the
  // bubble handler runs, so a reused node can carry another button's attributes by then.
  let origin = '';
  document.addEventListener('click', event => { const el = event.target.closest?.('[data-adm-select],[data-adm-bulk],[data-adm-maintenance],[data-adm-maintenance-end]'); origin = el ? [...el.attributes].map(a => a.name).filter(n => n.startsWith('data-adm-')).join(' ') : ''; }, true);
  const clicked = attr => origin.split(' ').includes(attr);
  // Capture phase: while selecting, a click on a project card picks it instead of opening it.
  document.addEventListener('click', event => {
    if (!selecting || running) return;
    const card = event.target.closest?.('#services-body [data-card-id]');
    if (!card || event.target.closest('[data-row-menu], .row-menu')) return;
    const id = card.dataset.cardId;
    if (!selectable(find(id))) return;
    if (!event.target.closest('[data-adm-pick]')) event.preventDefault();
    event.stopPropagation();
    picked.has(id) ? picked.delete(id) : picked.add(id);
    renderServices(); drawBar();
    requestAnimationFrame(() => document.querySelector(`[data-adm-pick="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }));
  }, true);
  document.addEventListener('click', event => {
    const t = event.target;
    if (!t.closest) return;
    const bell = t.closest('[data-adm-bell]');
    if (bell) { event.preventDefault(); return drawerOpen ? closeDrawer() : openDrawer(bell); }
    const tabButton = t.closest('[data-adm-tab]');
    if (tabButton) { tab = tabButton.dataset.admTab; drawDrawer(); drawer.querySelector(`[data-adm-tab="${tab}"]`)?.focus(); if (tab === 'activity') loadServerActivity(); return; }
    if (t.closest('[data-adm-clear]')) {
      const which = tab;
      confirmDialog(which === 'notifications' ? 'Clear all notifications?' : 'Clear the activity log?', which === 'notifications' ? 'This removes every notification from this browser. New ones still appear when something happens.' : 'This removes the saved activity from this browser. It cannot be undone.', () => {
        if (which === 'notifications') { notes = []; save('notifications', notes); } else { activity = []; save('activity', activity); }
        closeModal(); drawDrawer(); updateBell();
      }, true);
      $('#confirm-action').textContent = 'Clear';
      return;
    }
    if (t.closest('[data-adm-close]')) { closeDrawer(!t.closest('[data-open-project], [data-page]')); }
    else if (drawerOpen && !t.closest('.adm-drawer') && !t.closest('#modal')) closeDrawer(false);
    if (t.closest('[data-adm-select]') && clicked('data-adm-select')) { event.preventDefault(); return selecting ? stopSelecting() : startSelecting(); }
    const bulk = clicked('data-adm-bulk') && t.closest('[data-adm-bulk]');
    if (bulk && !bulk.disabled) {
      const what = bulk.dataset.admBulk;
      if (what === 'all') { const all = visibleIds(), allPicked = all.length && all.every(id => picked.has(id)); if (allPicked) picked.clear(); else all.forEach(id => picked.add(id)); renderServices(); drawBar(); return; }
      if (what === 'maintenance') return maintenanceDialog(pickedIds());
      if (what === 'maintenance-end') { const ids = pickedIds().filter(inMaintenance); endMaintenance(ids); toast(`Maintenance mode ended for ${ids.length} project${ids.length === 1 ? '' : 's'}.`); return stopSelecting(); }
      return runBulk(what);
    }
    const on = clicked('data-adm-maintenance') && t.closest('[data-adm-maintenance]');
    if (on) { event.preventDefault(); return maintenanceDialog([on.dataset.admMaintenance]); }
    const off = clicked('data-adm-maintenance-end') && t.closest('[data-adm-maintenance-end]');
    if (off) { event.preventDefault(); const id = off.dataset.admMaintenanceEnd; endMaintenance([id]); toast(`Maintenance mode ended for ${nameOf(id)}.`); }
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || $('#modal')?.open) return;
    if (drawerOpen) { event.preventDefault(); return closeDrawer(); }
    if (selecting && !running && !document.querySelector('.row-menu')) { event.preventDefault(); stopSelecting(); }
  });
  window.addEventListener('storage', event => {
    if (!event.key?.startsWith(PREFIX)) return;
    const key = event.key.slice(PREFIX.length);
    if (key === 'notifications') notes = load('notifications', []);
    else if (key === 'seenAt') seenAt = load('seenAt', 0);
    else if (key === 'fired') fired = load('fired', {});
    else if (key === 'snapshot') snapshot = load('snapshot', null);
    else if (key === 'activity') activity = load('activity', []);
    else if (key === 'maintenance') { maint = load('maintenance', {}); redraw(); }
    else return;
    updateBell(); if (drawerOpen) drawDrawer();
  });

  probe();
  setInterval(tick, 2000);
  setTimeout(tick, 300);
  return { inMaintenance, badge, projectNotice, heroButton, menuItem, selectButton, cardClass, cardTop, expiryPanel };
})();
