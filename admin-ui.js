(() => {
  'use strict';

  /* ------------------------------------------------------------------
     Console peek: quiet project tiles show the newest console line.
     Only tiles on screen are polled, and only while the tab is visible.
     ------------------------------------------------------------------ */
  const consoleLines = new Map(); // id -> { text, fetchedAt }
  const inflight = new Set();
  const LIVE_EVERY = 5000, IDLE_EVERY = 60000, MAX_PARALLEL = 4;
  const quietStates = new Set(['stopped', 'error']);

  const cleanLine = text => String(text || '')
    .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')
    .replace(/§[0-9a-fk-or]/gi, '')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .trim();

  function lastLine(result) {
    const raw = Array.isArray(result?.lines) && result.lines.length ? result.lines : String(result?.text || '').split('\n');
    for (let i = raw.length - 1; i >= 0; i--) {
      const line = cleanLine(typeof raw[i] === 'string' ? raw[i] : raw[i]?.text || raw[i]?.line || '');
      if (line) return line.length > 240 ? `${line.slice(0, 240)}…` : line;
    }
    return '';
  }

  /* The line reads like a log: the time as HH:MM, without "[Server thread/INFO]:" style prefixes,
     warnings in amber and errors in red. The full line stays in the tooltip. */
  function parseLine(raw) {
    let rest = String(raw || ''), time = '', level = '';
    const t = rest.match(/^\[?(?:\d{4}-\d{2}-\d{2}[T ])?(\d{2}):(\d{2})(?::\d{2}(?:[.,]\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?\]?\s+/);
    if (t) { time = `${t[1]}:${t[2]}`; rest = rest.slice(t[0].length); }
    const p = rest.match(/^\[[^\]]*?\/?(INFO|WARN(?:ING)?|ERROR|SEVERE|FATAL|DEBUG|TRACE)\]:?\s*/i) || rest.match(/^(INFO|WARN(?:ING)?|ERROR|SEVERE|FATAL|DEBUG)\b[:\s-]+/i);
    if (p) { level = p[1].toUpperCase(); rest = rest.slice(p[0].length); }
    const tone = /^(ERROR|SEVERE|FATAL)$/.test(level) || !level && /\b(error|exception|fatal|crash(ed)?|failed)\b/i.test(rest) ? 'error'
      : /^WARN/.test(level) || !level && /\b(warn(ing)?|can't keep up|overloaded|deprecated)\b/i.test(rest) ? 'warn' : '';
    return { time, text: rest.trim() || String(raw || ''), tone };
  }

  function serviceFor(id) { return (state?.services || []).find(s => s.id === id); }

  function consoleLine(s) {
    if (!s || s.self) return '';
    const seen = consoleLines.get(s.id), text = seen?.text;
    // Not fetched yet: hold the space with a quiet placeholder bar (no text that could look stuck) so the card doesn't jump.
    if (!seen) return `<div class="row-detail row-console is-loading" aria-hidden="true"><span class="row-console-line">${icon('terminal')}<span class="row-console-text row-console-skeleton"></span></span></div>`;
    // An empty log keeps a quiet neutral line, so the tile has no unexplained gap.
    if (!text) return `<div class="row-detail row-console is-empty"><span class="row-console-line">${icon('terminal')}<span class="row-console-text">${seen.failed ? 'Logs could not be loaded' : quietStates.has(s.state) ? 'No recent log output' : 'No log output yet'}</span></span></div>`;
    const id = esc(s.id), line = parseLine(text);
    return `<div class="row-detail row-console${line.tone ? ` is-${line.tone}` : ''}"><button type="button" class="row-console-line" data-action="logs" data-id="${id}" title="Open logs · ${esc(text)}" aria-label="Latest log line of ${esc(s.name)}: ${esc(line.text)}">${icon('terminal')}${line.time ? `<time class="row-console-time">${line.time}</time>` : ''}<span class="row-console-text">${esc(line.text)}</span></button></div>`;
  }

  function paintLine(id, text) {
    const s = serviceFor(id);
    document.querySelectorAll(`.project-row[data-card-id="${CSS.escape(id)}"] > .row-console:not(.row-foot-settings)`).forEach(slot => {
      const real = !slot.matches('.is-loading, .is-empty'), button = slot.querySelector('button.row-console-line');
      // A real line updates in place, so a focused line keeps its focus.
      if (real && text && button) {
        if (button.title === `Open logs · ${text}`) return;
        const line = parseLine(text), span = button.querySelector('.row-console-text');
        slot.classList.remove('is-warn', 'is-error'); if (line.tone) slot.classList.add(`is-${line.tone}`);
        let time = button.querySelector('.row-console-time');
        if (line.time && !time) { span.insertAdjacentHTML('beforebegin', '<time class="row-console-time"></time>'); time = button.querySelector('.row-console-time'); }
        if (time) { if (line.time) time.textContent = line.time; else time.remove(); }
        span.textContent = line.text; button.title = `Open logs · ${text}`; button.setAttribute('aria-label', `Latest log line of ${s?.name || id}: ${line.text}`);
        span.classList.remove('is-fresh'); void span.offsetWidth; span.classList.add('is-fresh');
        return;
      }
      // Placeholder ↔ real line ↔ "no output": different markup, so swap the whole slot.
      const html = consoleLine(s);
      if (!html) return slot.remove();
      slot.insertAdjacentHTML('afterend', html);
      if (text) slot.nextElementSibling?.querySelector('.row-console-text')?.classList.add('is-fresh');
      slot.remove();
    });
  }

  function onScreen(el) {
    const r = el.getBoundingClientRect();
    return r.bottom > -80 && r.top < innerHeight + 80 && r.width > 0;
  }

  async function pollConsole() {
    if (document.hidden) return;
    const now = Date.now();
    const due = [...document.querySelectorAll('.row-list .project-row[data-card-id]:not(.is-self)')]
      .filter(onScreen)
      .map(el => el.dataset.cardId)
      .filter((id, i, all) => all.indexOf(id) === i && !inflight.has(id))
      .map(id => ({ id, s: serviceFor(id), seen: consoleLines.get(id) }))
      .filter(({ s, seen }) => s && !s.self && (!seen || now - seen.fetchedAt >= (quietStates.has(s.state) ? IDLE_EVERY : LIVE_EVERY)))
      .sort((a, b) => (a.seen?.fetchedAt || 0) - (b.seen?.fetchedAt || 0))
      .slice(0, Math.max(0, (consoleLines.size < 12 ? MAX_PARALLEL + 2 : MAX_PARALLEL) - inflight.size));
    await Promise.all(due.map(async ({ id }) => {
      inflight.add(id);
      try {
        // A request that hangs ends after 10 s, so the placeholder never stays forever.
        const result = await Promise.race([api(`/services/${encodeURIComponent(id)}/logs`), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 10000))]);
        const text = lastLine(result), before = consoleLines.get(id)?.text || '';
        consoleLines.set(id, { text, fetchedAt: Date.now() });
        if (text !== before || !text) paintLine(id, text);
      } catch {
        const text = consoleLines.get(id)?.text || '';
        consoleLines.set(id, { text, fetchedAt: Date.now(), failed: !text });
        paintLine(id, consoleLines.get(id).text);
      } finally { inflight.delete(id); }
    }));
  }

  setInterval(pollConsole, 1500);
  // First lines soon after the list appears, instead of up to 1.5 s later; scrolling new cards into view fetches them right away.
  [300, 900].forEach(ms => setTimeout(pollConsole, ms));
  let scrollPoll = 0;
  addEventListener('scroll', () => { clearTimeout(scrollPoll); scrollPoll = setTimeout(pollConsole, 150); }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pollConsole(); });

  /* ------------------------------------------------------------------
     Admins online: who has Stuurhut open right now and where they are.
     Every open Stuurhut tab sends a heartbeat to POST /api/presence with the
     page it shows; the server answers with all sessions it heard from in
     the last ~30 s. Without that endpoint the card simply shows "Only you".
     ------------------------------------------------------------------ */
  const BEAT_EVERY = 10000;
  let presenceOpen = false, presenceSig = '', presenceEnter = false, beatBusy = false;
  let admins = { sessions: [], supported: null };

  const sessionId = (() => {
    try {
      let v = sessionStorage.getItem('haven-presence-id');
      if (!v) { v = crypto.randomUUID?.() || `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`; sessionStorage.setItem('haven-presence-id', v); }
      return v;
    } catch { return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`; }
  })();

  const initials = name => {
    const parts = String(name).replace(/@.*$/, '').replace(/[^\p{L}\p{N} _.-]/gu, '').split(/[\s_.-]+/).filter(Boolean);
    return ((parts[0] || '?')[0] + (parts[1]?.[0] || '')).toUpperCase();
  };
  const tint = name => { let h = 0; for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 6; };
  const avatar = (name, cls = '') => `<span class="presence-avatar${cls}" data-tint="${tint(name)}" aria-hidden="true">${esc(initials(name))}</span>`;
  const seenAgo = at => { const sec = Math.max(0, Math.round((Date.now() - at) / 1000)); return sec < 15 ? 'now' : sec < 60 ? `${sec}s ago` : `${Math.round(sec / 60)}m ago`; };

  // What this tab is looking at, in words another admin understands.
  function whereAmI() {
    const p = page;
    const projectId = p === 'project' ? window.HavenProjectUI?.current?.() || '' : '';
    const project = projectId ? (state?.services || []).find(s => s.id === projectId) : null;
    const tab = project ? document.querySelector('.page-tab.active, .page-tab[aria-selected="true"]')?.textContent?.trim() || '' : '';
    const label = project ? project.name : titles[p] || 'Stuurhut';
    return { page: p, project: projectId, label, detail: tab };
  }

  async function heartbeat() {
    if (beatBusy || document.hidden) return;
    beatBusy = true;
    try {
      const result = await api('/presence', 'POST', { session: sessionId, ...whereAmI() });
      const list = Array.isArray(result) ? result : result?.sessions;
      admins = { sessions: Array.isArray(list) ? list : [], supported: Array.isArray(list) };
    } catch { admins = { sessions: [], supported: false }; }
    finally { beatBusy = false; paintPresence(); }
  }

  function adminList() {
    const me = whereAmI();
    const others = admins.sessions.filter(a => a && a.session !== sessionId && !a.you)
      .map(a => ({ name: String(a.name || a.email || 'Admin'), device: String(a.device || ''), label: String(a.label || ''), detail: String(a.detail || ''), project: String(a.project || ''), lastSeen: Number(a.lastSeen) || Date.now(), idle: Boolean(a.idle) }))
      .sort((a, b) => a.idle - b.idle || b.lastSeen - a.lastSeen);
    const mine = admins.sessions.find(a => a && (a.session === sessionId || a.you));
    return { me: { name: String(mine?.name || 'You'), ...me }, others };
  }

  function presenceButton({ others }) {
    const shown = others.slice(0, 2), extra = others.length - shown.length;
    const stack = `<span class="presence-stack">${avatar('You', ' is-you')}${shown.map(a => avatar(a.name, a.idle ? ' is-idle' : '')).join('')}${extra > 0 ? `<span class="presence-avatar is-more" aria-hidden="true">+${extra}</span>` : ''}</span>`;
    const total = others.length + 1;
    const label = others.length ? `${total} online` : 'Only you';
    const tip = others.length ? `In Stuurhut now: you, ${others.map(a => a.name).join(', ')}` : 'No other admins have Stuurhut open';
    return `<button type="button" class="workspace-presence" data-presence-toggle aria-expanded="${presenceOpen}" aria-haspopup="dialog" title="${esc(tip)}">${stack}<span class="presence-label">${esc(label)}</span>${icon('chevronDown', 'presence-chevron')}</button>`;
  }

  function presencePanel({ me, others }) {
    const where = a => `${esc(a.label || 'Stuurhut')}${a.detail ? ` · ${esc(a.detail)}` : ''}`;
    const row = (a, you = false) => {
      const tag = a.project && !you ? 'button' : 'div';
      const attrs = tag === 'button' ? ` type="button" data-open-project="${esc(a.project)}" title="Open ${esc(a.label)}"` : '';
      return `<li><${tag} class="presence-admin${tag === 'div' ? ' is-static' : ''}${a.idle ? ' is-idle' : ''}"${attrs}>
        ${avatar(you ? 'You' : a.name, you ? ' is-you' : a.idle ? ' is-idle' : '')}
        <span class="presence-who"><strong>${esc(you ? 'You' : a.name)}${a.device && !you ? `<small>${esc(a.device)}</small>` : ''}</strong><span class="presence-where">${icon(a.project ? 'folder' : 'grid')}<span>${where(a)}</span></span></span>
        <small class="presence-when">${you ? 'This tab' : a.idle ? `Idle · ${seenAgo(a.lastSeen)}` : seenAgo(a.lastSeen)}</small>
      </${tag}></li>`;
    };
    const note = admins.supported === false
      ? 'This server doesn’t report other Stuurhut sessions yet, so only this tab is shown.'
      : 'Everyone with Stuurhut open in the last 30 seconds. Updates every 10 seconds.';
    return `<div class="presence-pop${presenceEnter ? ' is-entering' : ''}" role="dialog" aria-label="Admins online">
      <div class="presence-head"><span class="presence-live" aria-hidden="true"></span><strong>Admins online</strong><small>${others.length + 1}</small></div>
      <ul class="presence-list">${row(me, true)}${others.map(a => row(a)).join('')}</ul>
      <p class="presence-note">${icon('info')}<span>${note}</span></p>
    </div>`;
  }

  function paintPresence(force = false) {
    const card = document.querySelector('.sidebar .workspace');
    if (!card || !state) return;
    const data = adminList();
    const sig = JSON.stringify([presenceOpen, admins.supported, data, Math.floor(Date.now() / 15000)]);
    if (!force && sig === presenceSig && card.querySelector('.workspace-presence')) return;
    presenceSig = sig;
    card.classList.add('has-presence');
    // Live updates repaint the panel; keep keyboard focus on the same admin row when that happens.
    const focused = document.activeElement?.closest?.('.presence-pop [data-open-project]')?.dataset.openProject;
    const toggleFocused = Boolean(document.activeElement?.closest?.('[data-presence-toggle]'));
    card.querySelectorAll('.workspace-presence, .presence-pop').forEach(n => n.remove());
    card.insertAdjacentHTML('beforeend', presenceButton(data) + (presenceOpen ? presencePanel(data) : ''));
    presenceEnter = false;
    if (focused) card.querySelector(`.presence-pop [data-open-project="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
    else if (toggleFocused) card.querySelector('[data-presence-toggle]')?.focus({ preventScroll: true });
  }

  function setPresence(open) {
    if (presenceOpen === open) return;
    presenceOpen = open; presenceEnter = open;
    paintPresence(true);
    if (open) { heartbeat(); document.querySelector('.presence-pop button.presence-admin')?.focus({ preventScroll: true }); }
  }

  // Space toggles like Enter. Handled on keydown so the repaint can't eat the keyup-click and drop focus on <body>.
  let spaceToggleAt = 0;
  document.addEventListener('keydown', event => {
    if (event.key !== ' ' || event.repeat || !event.target.closest?.('[data-presence-toggle]')) return;
    event.preventDefault(); spaceToggleAt = Date.now(); setPresence(!presenceOpen);
  });
  document.addEventListener('keyup', event => { if (event.key === ' ' && event.target.closest?.('[data-presence-toggle]')) event.preventDefault(); });

  document.addEventListener('click', event => {
    if (event.target.closest('[data-presence-toggle]')) { event.preventDefault(); if (Date.now() - spaceToggleAt < 500) return; return setPresence(!presenceOpen); }
    if (!presenceOpen) return;
    if (event.target.closest('.presence-pop [data-open-project]')) return requestAnimationFrame(() => setPresence(false));
    if (!event.target.closest('.presence-pop')) setPresence(false);
  });
  document.addEventListener('keydown', event => {
    if (presenceOpen && event.key === 'Escape') { setPresence(false); document.querySelector('[data-presence-toggle]')?.focus(); }
  });
  // Tell the others quickly when this tab moves to another page or project.
  let lastWhere = '';
  setInterval(() => {
    if (document.hidden) return;
    const w = JSON.stringify(whereAmI());
    if (w !== lastWhere) { lastWhere = w; heartbeat(); }
    else paintPresence();
  }, 1500);
  setInterval(heartbeat, BEAT_EVERY);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) heartbeat(); });

  window.HavenAdminUI = { consoleLine, presence: () => { const d = adminList(); return { count: d.others.length + 1, html: presencePanel(d) }; } };
})();
