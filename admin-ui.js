(() => {
  'use strict';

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

  window.HavenAdminUI = { presence: () => { const d = adminList(); return { count: d.others.length + 1, html: presencePanel(d) }; } };
})();
