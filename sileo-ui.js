/* Sileo-inspired toast notifications, custom tooltips (all 6 positional variants), and topbar status island. */
window.HavenSileo = (() => {
  const NAV_HINTS = {
    overview: ['Overview', 'Live host utilization & all managed projects'],
    websites: ['Websites', 'Start, stop, deploy & link domains for web apps'],
    games: ['Game servers', 'Dedicated servers, join addresses & world backups'],
    operations: ['Updates & backups', 'Automated GitHub releases, snapshots & recovery'],
    domains: ['Domains & DNS', 'Cloudflare zones, DNS records & Spaceship domains'],
    network: ['Connections', 'Cloudflare Tunnels, Caddy routes & local ports'],
    traffic: ['Website traffic', 'Cloudflare requests, visitors & bandwidth'],
    settings: ['App settings', 'Windows startup, manager updates & credentials'],
  };
  const STATE_HINTS = {
    running: ['Running', 'Process is active and verified by Haven'],
    stopped: ['Stopped', 'Process is not running · ready to start'],
    starting: ['Starting', 'Launching process and waiting for readiness'],
    stopping: ['Stopping', 'Gracefully shutting down owned processes'],
    external: ['Unmanaged', 'Port is occupied by an unverified process'],
    unverified: ['Readiness unverified', 'Haven cannot yet match the responding endpoint to this service'],
    unhealthy: ['Unhealthy', 'Health check endpoint did not respond as expected'],
    retrying: ['Restart scheduled', 'Haven will automatically restart this project'],
    error: ['Needs attention', 'Check the project logs or configuration'],
  };
  const ACTION_HINTS = {
    start: 'Launch this project under Haven',
    stop: 'Gracefully stop all owned processes',
    restart: 'Stop and relaunch with readiness verification',
    logs: 'Open live console output and log history',
    edit: 'Configure startup command, folder, port & env',
    'ops-updates': 'Check GitHub commits or trigger an update',
    'ops-config': 'Configure automatic updates & scheduled backups',
    'take-ownership': 'Adopt or restart the process on this port',
    'force-stop': 'Cancel the running action and force-stop owned processes',
  };

  /* Exact Sileo layout constants (packages/sileo/src/constants.ts & sileo.tsx) */
  const TOAST_W = 350, TOAST_H_PILL = 40, TOAST_RX = 16, TOAST_BLUR = 8;
  const TIP_W = 380, TIP_H_PILL = 32, TIP_RX = 14, TIP_BLUR = 7;
  const ISLAND_W = 268, ISLAND_H_PILL = 32, ISLAND_RX = 15, ISLAND_BLUR = 7.5;
  const HOVER_DELAY = 450;
  const TARGET_SELECTOR = '[title], [data-tooltip], [data-sileo-title], .nav-item, .status, [data-project-chart], .card-open, [data-project-domain-link], [data-haven-settings], [data-haven-tunnel], [data-haven-updates], .card-stat, .bento-metric, .chart-point, .traffic-bar';

  let mounted = false, tipEl = null, tipRefs = null, tipSpring = null, activeTarget = null, activeTargetKey = '';
  let hoverTimer = 0, stageTimer = 0, hideTimer = 0, collapseTimer = 0, openRaf = 0, tipOpen = false;
  let curTipExpand = 'bottom', curTipAlign = 'center', curTipBodyH = 38;
  let lastPointer = { x: -1, y: -1 };
  const suppressedNodes = new Set();
  const suppressedSvgTitles = new Map();
  let islandEl = null, islandRefs = null, islandSpring = null, islandExpanded = false, islandTimer = 0;

  const animMap = new WeakMap();
  function setFrame(el, frame) {
    if (!el) return;
    let anim = animMap.get(el);
    if (!anim) {
      anim = el.animate([frame, frame], { duration: 1, fill: 'forwards' });
      anim.pause();
      animMap.set(el, anim);
    } else {
      anim.effect.setKeyframes([frame, frame]);
    }
  }

  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  function createSpring(initial, defaultStiffness = 300, defaultDamping = 32) {
    const state = {};
    for (const [k, v] of Object.entries(initial)) {
      state[k] = { val: v, target: v, vel: 0, k: defaultStiffness, c: defaultDamping };
    }
    let raf = 0, last = 0, onFrame = null;
    function step(now) {
      const dt = Math.min(0.028, (now - last) / 1000 || 0.016);
      last = now;
      let moving = false;
      for (const s of Object.values(state)) {
        const disp = s.val - s.target;
        const acc = -s.k * disp - s.c * s.vel;
        s.vel += acc * dt;
        s.val += s.vel * dt;
        if (Math.abs(s.vel) > 0.015 || Math.abs(s.target - s.val) > 0.015) moving = true;
        else { s.val = s.target; s.vel = 0; }
      }
      if (onFrame) onFrame(state);
      if (moving) raf = requestAnimationFrame(step);
      else raf = 0;
    }
    return {
      state,
      set(targets, opts = {}) {
        const immediate = opts === true || opts.immediate === true;
        const k = opts.stiffness || defaultStiffness;
        const c = opts.damping || defaultDamping;
        for (const [key, v] of Object.entries(targets)) {
          if (!state[key]) state[key] = { val: v, target: v, vel: 0, k, c };
          state[key].k = k;
          state[key].c = c;
          state[key].target = v;
          if (immediate) { state[key].val = v; state[key].vel = 0; }
        }
        if (immediate && onFrame) onFrame(state);
        if (!raf && !immediate) { last = performance.now(); raf = requestAnimationFrame(step); }
      },
      bind(fn) { onFrame = fn; fn(state); },
      stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
    };
  }

  function splitMessage(raw) {
    const text = String(raw || '').trim();
    const nl = text.indexOf('\n');
    if (nl > 0) return { title: text.slice(0, nl).trim(), body: text.slice(nl + 1).trim(), sep: '\n' };
    const dot = text.match(/^([^.!?]+[.!?])\s+([\s\S]+)$/);
    if (dot) return { title: dot[1], body: dot[2], sep: ' ' };
    return { title: text, body: '', sep: '' };
  }

  /* Exact GooeyDefs filter from packages/sileo/src/sileo.tsx */
  function ensureFilters() {
    if (document.getElementById('sileo-svg-defs')) return;
    const holder = document.createElement('div');
    holder.className = 'sileo-defs-holder';
    holder.setAttribute('aria-hidden', 'true');
    holder.innerHTML = `<svg id="sileo-svg-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <filter id="sileo-goo" filterUnits="userSpaceOnUse" x="-20" y="-20" width="400" height="220" color-interpolation-filters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="${TOAST_BLUR}" result="blur"/>
          <feColorMatrix in="blur" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -10" result="goo"/>
          <feComposite in="SourceGraphic" in2="goo" operator="atop"/>
        </filter>
        <filter id="sileo-goo-tip" filterUnits="userSpaceOnUse" x="-18" y="-18" width="380" height="200" color-interpolation-filters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="${TIP_BLUR}" result="blur"/>
          <feColorMatrix in="blur" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -10" result="goo"/>
          <feComposite in="SourceGraphic" in2="goo" operator="atop"/>
        </filter>
        <filter id="sileo-goo-island" filterUnits="userSpaceOnUse" x="-18" y="-18" width="310" height="160" color-interpolation-filters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="${ISLAND_BLUR}" result="blur"/>
          <feColorMatrix in="blur" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -10" result="goo"/>
          <feComposite in="SourceGraphic" in2="goo" operator="atop"/>
        </filter>
      </defs>
    </svg>`;
    document.body.append(holder);
  }

  /* ---------- 1. Sileo Toasts (top-center, expand="bottom") ---------- */
  function toast(message, error = false) {
    ensureFilters();
    const container = $($('#modal')?.open ? '#modal-toasts' : '#toasts');
    if (!container) return;
    const rawKey = `${error ? 'err' : 'ok'}:${String(message || '').trim()}`;
    const existing = [...container.querySelectorAll('.sileo-toast:not(.is-leaving)')].find(node => node.dataset.sileoRaw === rawKey);
    if (existing && existing._sileoBump) { existing._sileoBump(); return; }
    const { title, body, sep } = splitMessage(message);
    const tone = error ? 'error' : /queued|starting|restarting|cloning|checking|recalculated/i.test(title) ? 'info' : 'success';
    const glyph = error ? 'close' : tone === 'info' ? 'activity' : 'shield';
    const fallbackHint = error ? 'Check the settings or logs and try again' : 'Saved to your local Haven workspace';

    const el = document.createElement('div');
    el.className = `toast sileo-toast sileo-tone-${tone} ${error ? 'error' : ''}`;
    el.dataset.sileoRaw = rawKey;
    el.setAttribute('data-sileo-toast', tone);
    el.setAttribute('data-expanded', 'false');
    el.innerHTML = `<svg class="sileo-canvas" width="${TOAST_W}" height="165" viewBox="0 0 ${TOAST_W} 165" aria-hidden="true">
        <g filter="url(#sileo-goo)">
          <rect class="sileo-blob sileo-blob-pill" x="85" y="0" width="180" height="${TOAST_H_PILL}" rx="${TOAST_RX}" ry="${TOAST_RX}"/>
          <rect class="sileo-blob sileo-blob-body" x="0" y="${TOAST_H_PILL}" width="${TOAST_W}" height="0" rx="${TOAST_RX}" ry="${TOAST_RX}"/>
        </g>
      </svg>
      <div class="sileo-content">
        <div class="sileo-pill" data-sileo-pill>
          <span class="sileo-badge" data-sileo-badge aria-hidden="true">${icon(glyph)}</span>
          <span class="sileo-title" data-sileo-header>${esc(title)}</span>
        </div>
        <div class="sileo-body" data-sileo-body>${body ? `<span class="sileo-desc" data-sileo-description>${esc(sep)}${esc(body)}</span>` : `<span class="sileo-desc sileo-hint" aria-hidden="true">${esc(fallbackHint)}</span>`}</div>
      </div>`;
    container.append(el);

    const pillRect = el.querySelector('.sileo-blob-pill');
    const bodyRect = el.querySelector('.sileo-blob-body');
    const pillEl = el.querySelector('.sileo-pill');
    const bodyEl = el.querySelector('.sileo-body');

    const pillW = Math.min(TOAST_W - 24, Math.max(140, pillEl.scrollWidth + 14));
    const pillX = (TOAST_W - pillW) / 2;
    const hasBody = Boolean(body);
    const expandedContent = Math.max(46, (bodyEl?.scrollHeight || 36) + 4);
    const openPillH = TOAST_H_PILL + TOAST_BLUR * 3;

    const spring = createSpring({
      pillX,
      pillW,
      pillH: TOAST_H_PILL,
      bodyH: 0,
      dragX: 0,
      dragY: -8,
      scale: 0.95,
      pillProgress: 0,
      bodyProgress: 0,
    }, 300, 32);

    spring.bind(s => {
      const pp = clamp(s.pillProgress.val, 0, 1);
      const bp = clamp(s.bodyProgress.val, 0, 1);
      pillRect.setAttribute('x', s.pillX.val.toFixed(1));
      pillRect.setAttribute('y', '0');
      pillRect.setAttribute('width', Math.max(40, s.pillW.val).toFixed(1));
      pillRect.setAttribute('height', Math.max(TOAST_H_PILL, s.pillH.val).toFixed(1));
      bodyRect.setAttribute('x', '0');
      bodyRect.setAttribute('y', String(TOAST_H_PILL));
      bodyRect.setAttribute('width', String(TOAST_W));
      bodyRect.setAttribute('height', Math.max(0, s.bodyH.val).toFixed(1));
      bodyRect.setAttribute('opacity', bp > 0.01 ? '1' : '0');

      setFrame(el, {
        transform: `translate3d(${s.dragX.val.toFixed(1)}px, ${s.dragY.val.toFixed(1)}px, 0) scale(${s.scale.val.toFixed(3)})`,
        opacity: pp,
      });
      setFrame(pillEl, {
        transform: `translate3d(0, ${(bp * 2.5).toFixed(1)}px, 0) scale(${(1 - bp * 0.08).toFixed(3)})`,
        opacity: pp,
      });
      setFrame(bodyEl, {
        opacity: clamp((bp - 0.18) * 1.25, 0, 1),
      });
    });

    function morphBody(open) {
      el.setAttribute('data-expanded', open ? 'true' : 'false');
      spring.set({
        pillH: open ? openPillH : TOAST_H_PILL,
        bodyH: open ? expandedContent : 0,
        bodyProgress: open ? 1 : 0,
      }, { stiffness: 280, damping: 30 });
    }

    requestAnimationFrame(() => {
      el.classList.add('is-ready');
      spring.set({ dragY: 0, scale: 1, pillProgress: 1 }, { stiffness: 320, damping: 34 });
    });

    let bodyStageTimer = 0;
    if (hasBody) {
      bodyStageTimer = setTimeout(() => morphBody(true), 150);
    }

    let duration = error ? 10000 : 4500, remaining = duration, startedAt = Date.now(), timer = 0, closed = false;
    function dismiss() {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      clearTimeout(bodyStageTimer);
      morphBody(false);
      setTimeout(() => {
        el.classList.add('is-leaving');
        spring.set({ dragY: -8, scale: 0.95, pillProgress: 0 }, { stiffness: 330, damping: 35 });
      }, hasBody ? 130 : 10);
      setTimeout(() => { spring.stop(); el.remove(); }, hasBody ? 310 : 190);
    }
    timer = setTimeout(dismiss, remaining);
    el._sileoBump = () => {
      if (closed) return;
      clearTimeout(timer);
      startedAt = Date.now();
      remaining = duration;
      timer = setTimeout(dismiss, remaining);
    };

    el.addEventListener('pointerenter', () => {
      clearTimeout(timer);
      remaining = Math.max(1500, remaining - (Date.now() - startedAt));
      morphBody(true);
    });
    el.addEventListener('pointerleave', () => {
      startedAt = Date.now();
      if (!hasBody) morphBody(false);
      timer = setTimeout(dismiss, remaining);
    el._sileoBump = () => {
      if (closed) return;
      clearTimeout(timer);
      startedAt = Date.now();
      remaining = duration;
      timer = setTimeout(dismiss, remaining);
    };
    });

    let dragStart = null;
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      dragStart = { x: e.clientX, y: e.clientY };
      el.setPointerCapture?.(e.pointerId);
    });
    el.addEventListener('pointermove', e => {
      if (!dragStart) return;
      const dx = e.clientX - dragStart.x, dy = Math.min(20, e.clientY - dragStart.y);
      spring.set({ dragX: dx * 0.8, dragY: dy * 0.4, scale: 0.98 }, { stiffness: 360, damping: 36 });
    });
    el.addEventListener('pointerup', e => {
      if (!dragStart) return;
      const dx = e.clientX - dragStart.x, dy = e.clientY - dragStart.y;
      dragStart = null;
      if (Math.hypot(dx, dy) < 6 || Math.abs(dx) > 56 || dy < -32) dismiss();
      else spring.set({ dragX: 0, dragY: 0, scale: 1 }, { stiffness: 310, damping: 34 });
    });
  }

  /* ---------- 2. Custom Sileo Tooltips (All 6 Positional Variants) ---------- */
  function ensureTooltip() {
    if (tipEl) return;
    ensureFilters();
    tipEl = document.createElement('div');
    tipEl.id = 'sileo-tooltip';
    tipEl.className = 'sileo-tooltip';
    tipEl.setAttribute('aria-hidden', 'true');
    tipEl.innerHTML = `<svg class="sileo-tooltip-canvas" width="${TIP_W}" height="150" viewBox="0 0 ${TIP_W} 150" aria-hidden="true">
        <g filter="url(#sileo-goo-tip)">
          <rect class="sileo-tip-blob sileo-tip-pill" x="110" y="0" width="120" height="${TIP_H_PILL}" rx="${TIP_RX}" ry="${TIP_RX}"/>
          <rect class="sileo-tip-blob sileo-tip-body" x="40" y="${TIP_H_PILL}" width="260" height="0" rx="${TIP_RX}" ry="${TIP_RX}"/>
        </g>
      </svg>
      <div class="sileo-tooltip-inner">
        <div class="sileo-tooltip-pill"><span class="sileo-tooltip-dot"></span><strong class="sileo-tooltip-title"></strong></div>
        <div class="sileo-tooltip-body"><span class="sileo-tooltip-sub"></span></div>
      </div>`;
    document.body.append(tipEl);
    tipRefs = {
      pill: tipEl.querySelector('.sileo-tip-pill'),
      body: tipEl.querySelector('.sileo-tip-body'),
      inner: tipEl.querySelector('.sileo-tooltip-inner'),
      pillBox: tipEl.querySelector('.sileo-tooltip-pill'),
      subBox: tipEl.querySelector('.sileo-tooltip-body'),
      title: tipEl.querySelector('.sileo-tooltip-title'),
      sub: tipEl.querySelector('.sileo-tooltip-sub'),
    };
    tipSpring = createSpring({
      x: 0, y: 0, scale: 0.94,
      pillX: 110, pillY: 0, pillW: 120, pillH: TIP_H_PILL,
      bodyX: 40, bodyY: TIP_H_PILL, bodyW: 260, bodyH: 0,
      pillProgress: 0, bodyProgress: 0,
    }, 300, 32);
    tipSpring.bind(s => {
      const pp = clamp(s.pillProgress.val, 0, 1);
      const bp = clamp(s.bodyProgress.val, 0, 1);
      tipRefs.pill.setAttribute('x', s.pillX.val.toFixed(1));
      tipRefs.pill.setAttribute('y', s.pillY.val.toFixed(1));
      tipRefs.pill.setAttribute('width', Math.max(40, s.pillW.val).toFixed(1));
      tipRefs.pill.setAttribute('height', Math.max(TIP_H_PILL, s.pillH.val).toFixed(1));
      tipRefs.body.setAttribute('x', s.bodyX.val.toFixed(1));
      tipRefs.body.setAttribute('y', s.bodyY.val.toFixed(1));
      tipRefs.body.setAttribute('width', Math.max(40, s.bodyW.val).toFixed(1));
      tipRefs.body.setAttribute('height', Math.max(0, s.bodyH.val).toFixed(1));
      tipRefs.body.setAttribute('opacity', bp > 0.01 ? '1' : '0');

      const shiftDir = curTipExpand === 'bottom' ? 1 : -1;
      const originX = curTipAlign === 'left' ? 'left' : curTipAlign === 'right' ? 'right' : 'center';
      const originY = curTipExpand === 'bottom' ? 'top' : 'bottom';
      setFrame(tipEl, {
        transform: `translate3d(${s.x.val.toFixed(1)}px, ${s.y.val.toFixed(1)}px, 0) scale(${s.scale.val.toFixed(3)})`,
        transformOrigin: `${originX} ${originY}`,
        opacity: pp,
      });
      setFrame(tipRefs.pillBox, {
        transform: `translate3d(0, ${(bp * shiftDir).toFixed(1)}px, 0)`,
        opacity: pp,
      });
      setFrame(tipRefs.subBox, {
        width: `${Math.round(s.bodyW.val)}px`,
        opacity: clamp((bp - 0.18) * 1.25, 0, 1),
      });
    });
  }

  function suppressNativeTitles(startNode) {
    let node = startNode instanceof Element ? startNode : null;
    while (node && node !== document.body && node !== document.documentElement) {
      if (node.hasAttribute('title')) {
        const val = node.getAttribute('title') || '';
        if (val && !node.hasAttribute('data-sileo-title')) node.setAttribute('data-sileo-title', val);
        node.removeAttribute('title');
        suppressedNodes.add(node);
      }
      if (node.tagName === 'svg' || node.namespaceURI === 'http://www.w3.org/2000/svg') {
        const svgRoot = node.closest('svg') || node;
        for (const t of svgRoot.querySelectorAll('title')) {
          const text = t.textContent;
          if (text) {
            const parent = t.parentElement;
            if (parent && (parent.classList.contains('chart-point') || parent.classList.contains('traffic-bar')) && !parent.hasAttribute('data-sileo-title')) {
              parent.setAttribute('data-sileo-title', text.trim());
            }
            if (!suppressedSvgTitles.has(t)) suppressedSvgTitles.set(t, text);
            t.textContent = '';
          }
        }
      }
      node = node.parentElement;
    }
  }

  function restoreAllTitles() {
    for (const node of suppressedNodes) {
      if (node?.hasAttribute('data-sileo-title') && !node.classList.contains('nav-item')) {
        node.setAttribute('title', node.getAttribute('data-sileo-title'));
        node.removeAttribute('data-sileo-title');
      }
    }
    suppressedNodes.clear();
    for (const [t, text] of suppressedSvgTitles) {
      if (t.isConnected) t.textContent = text;
    }
    suppressedSvgTitles.clear();
  }

  function resolveTooltipData(el) {
    if (!el || el.closest('#sileo-tooltip, .sileo-toast, .sileo-island, .haven-dropdown-menu')) return null;
    suppressNativeTitles(el);
    if (el.id === 'build-info') {
      const raw = el.getAttribute('data-sileo-title') || el.getAttribute('title') || '';
      if (!raw) return null;
      const lines = raw.split('\n').map(s => s.trim()).filter(Boolean);
      return { title: lines[0] || 'Build info', sub: lines.slice(1).join(' · '), tone: 'lavender' };
    }
    if (el.classList.contains('nav-item') && el.dataset.page && NAV_HINTS[el.dataset.page]) {
      const [title, sub] = NAV_HINTS[el.dataset.page];
      return { title, sub, tone: 'lavender' };
    }
    if (el.classList.contains('status')) {
      if (el.closest('.dash-card')) return null;
      const key = [...el.classList].find(c => STATE_HINTS[c]);
      if (key) return { title: STATE_HINTS[key][0], sub: STATE_HINTS[key][1], tone: key === 'running' ? 'lime' : key === 'error' || key === 'unhealthy' ? 'coral' : 'cyan' };
    }
    if (el.dataset.projectChart) {
      const metric = el.dataset.projectChart;
      return {
        title: `${metric.toUpperCase()} history`,
        sub: metric === 'cpu' ? 'Percentage of total host CPU' : metric === 'memory' ? 'Working set RAM used by project' : 'Live receiving & sending throughput',
        tone: metric === 'memory' ? 'cyan' : metric === 'network' ? 'lime' : 'lavender',
      };
    }
    if (el.classList.contains('uptime-bar')) {
      const raw = el.getAttribute('data-tooltip') || '';
      if (!raw) return null;
      const sepIdx = raw.indexOf('·');
      const st = el.dataset.uptimeState;
      const tone = st === 'up' ? 'lime' : st === 'down' ? 'coral' : st === 'degraded' ? 'amber' : 'cyan';
      if (sepIdx > 0) return { title: raw.slice(0, sepIdx).trim(), sub: raw.slice(sepIdx + 1).trim(), tone };
      return { title: raw, sub: '', tone };
    }
    if (el.classList.contains('chart-point') || el.classList.contains('traffic-bar')) {
      const raw = el.getAttribute('data-sileo-title') || '';
      if (!raw) return null;
      const sepIdx = raw.indexOf('·') > 0 ? raw.indexOf('·') : raw.lastIndexOf(':');
      if (sepIdx > 0) {
        return { title: raw.slice(0, sepIdx).trim(), sub: raw.slice(sepIdx + 1).trim(), tone: 'cyan' };
      }
      return { title: raw, sub: '', tone: 'cyan' };
    }
    if (el.classList.contains('card-stat')) {
      const rawTitle = el.getAttribute('data-sileo-title') || el.getAttribute('title') || '';
      const label = el.querySelector('.card-stat-label')?.textContent.trim() || 'Metric';
      const val = el.querySelector('strong')?.textContent.trim() || '—';
      const detail = el.querySelector('small')?.textContent.trim() || '';
      return { title: `${label} · ${val}`, sub: [detail, rawTitle].filter(Boolean).join(' · '), tone: label === 'Memory' ? 'cyan' : label === 'Network' ? 'lime' : 'lavender' };
    }
    if (el.classList.contains('bento-metric')) {
      const label = el.getAttribute('aria-label') || 'Resource';
      const val = el.querySelector('.bento-metric-value')?.textContent.trim() || '—';
      const detail = el.querySelector('.bento-metric-detail')?.textContent.trim() || '';
      const chip = el.querySelector('.bento-chip')?.textContent.trim() || '';
      return { title: `${label} · ${val}`, sub: [detail, chip].filter(Boolean).join(' · '), tone: label === 'Memory' ? 'cyan' : label === 'CPU' ? 'lavender' : 'lime' };
    }
    if (el.hasAttribute('data-haven-settings')) {
      return { title: 'Access settings', sub: 'Configure Cloudflare Access & allowed emails', tone: 'lavender' };
    }
    if (el.hasAttribute('data-haven-tunnel')) {
      return { title: 'Domain & tunnel', sub: 'Publish Haven securely through Cloudflare', tone: 'cyan' };
    }
    if (el.hasAttribute('data-haven-updates')) {
      return { title: 'Update settings', sub: 'Configure Haven automatic updates & branch', tone: 'lime' };
    }
    const raw = el.getAttribute('data-tooltip') || el.getAttribute('data-sileo-title') || el.getAttribute('title') || '';
    if (raw) {
      const action = el.dataset.action;
      if (action && ACTION_HINTS[action] && !raw.includes('\n') && raw.length < 28) {
        return { title: raw, sub: ACTION_HINTS[action], tone: action === 'stop' ? 'coral' : action === 'start' ? 'lime' : 'lavender' };
      }
      const parts = splitMessage(raw);
      return { title: parts.title, sub: parts.body, tone: el.disabled ? 'amber' : 'lavender' };
    }
    if (el.dataset.openProject && el.classList.contains('card-open')) {
      return { title: 'Open bento view', sub: 'Live metrics, console, ports & behavior switches', tone: 'lavender' };
    }
    if (el.dataset.projectDomainLink) {
      return { title: el.textContent.trim() || 'Link domain', sub: 'Connect a Cloudflare hostname & automatic tunnel', tone: 'cyan' };
    }
    return null;
  }

  function getTargetKey(el) {
    if (!el) return '';
    if (el.id) return `id:${el.id}`;
    if (el.dataset.page) return `nav:${el.dataset.page}`;
    const scope = el.closest('[data-service-id]')?.dataset.serviceId
      || el.closest('[data-project-id]')?.dataset.projectId
      || el.closest('.project-card')?.getAttribute('aria-label')
      || el.closest('[data-open-project]')?.dataset.openProject
      || el.closest('.bento')?.getAttribute('aria-label')
      || el.closest('.panel, .card')?.getAttribute('aria-label')
      || 'global';
    if (el.classList.contains('uptime-bar')) {
      const rowKey = el.closest('[data-uptime-id]')?.dataset.uptimeId || scope;
      return `${rowKey}:uptime:${el.dataset.slot || '0'}`;
    }
    if (el.classList.contains('card-stat')) {
      return `${scope}:stat:${el.querySelector('.card-stat-label')?.textContent.trim() || ''}`;
    }
    if (el.classList.contains('bento-metric')) {
      return `${scope}:bento:${el.getAttribute('aria-label') || ''}`;
    }
    if (el.dataset.projectChart) return `${scope}:chart:${el.dataset.projectChart}`;
    if (el.dataset.action) return `${scope}:action:${el.dataset.action}`;
    if (el.dataset.openProject) return `open:${el.dataset.openProject}:${el.className}`;
    if (el.dataset.projectDomainLink) return `domain:${el.dataset.projectDomainLink}`;
    if (el.classList.contains('status')) return `${scope}:status`;
    const idx = Array.from(el.parentElement?.children || []).indexOf(el);
    return `${scope}:${el.tagName}:${el.className}:${idx}`;
  }

  function computeTooltipGeometry(hasSub, align, expand) {
    setFrame(tipRefs.subBox, { width: 'max-content', opacity: 0 });
    const rawPillW = Math.min(TIP_W - 12, Math.max(88, Math.ceil(tipRefs.pillBox.scrollWidth) + 10));
    const rawBodyW = hasSub ? Math.min(TIP_W - 12, Math.max(88, Math.ceil(tipRefs.subBox.offsetWidth) + 10)) : rawPillW;
    let pillW = rawPillW, bodyW = rawBodyW;
    if (hasSub && Math.abs(rawPillW - rawBodyW) < 26) {
      pillW = bodyW = Math.max(rawPillW, rawBodyW);
    }
    const bodyH = hasSub ? Math.max(34, tipRefs.subBox.offsetHeight) : 0;
    const totalH = TIP_H_PILL + bodyH;
    const overlap = TIP_BLUR * 3;
    const pillX = align === 'left' ? 0 : align === 'right' ? TIP_W - pillW : (TIP_W - pillW) / 2;
    const bodyX = align === 'left' ? 0 : align === 'right' ? TIP_W - bodyW : (TIP_W - bodyW) / 2;
    const closedPillY = expand === 'bottom' ? 0 : bodyH;
    const closedBodyY = expand === 'bottom' ? TIP_H_PILL : bodyH;
    let openPillY = closedPillY, openPillH = TIP_H_PILL, openBodyY = expand === 'bottom' ? TIP_H_PILL : 0, openBodyH = bodyH;
    if (hasSub) {
      if (pillW <= bodyW) {
        if (expand === 'bottom') {
          openPillY = 0;
          openPillH = Math.min(totalH, TIP_H_PILL + overlap);
          openBodyY = TIP_H_PILL;
          openBodyH = bodyH;
        } else {
          openBodyY = 0;
          openBodyH = bodyH;
          openPillY = Math.max(0, bodyH - overlap);
          openPillH = TIP_H_PILL + (bodyH - openPillY);
        }
      } else {
        if (expand === 'bottom') {
          openPillY = 0;
          openPillH = TIP_H_PILL;
          openBodyY = Math.max(0, TIP_H_PILL - overlap);
          openBodyH = bodyH + (TIP_H_PILL - openBodyY);
        } else {
          openBodyY = 0;
          openBodyH = Math.min(totalH, bodyH + overlap);
          openPillY = bodyH;
          openPillH = TIP_H_PILL;
        }
      }
    }
    return { pillW, bodyW, maxW: Math.max(pillW, bodyW), bodyH, totalH, pillX, bodyX, closedPillY, closedBodyY, openPillY, openPillH, openBodyY, openBodyH };
  }

  /* Update an already-open tooltip in-place on live data ticks without collapsing or re-animating */
  function updateTooltipInPlace(el, info) {
    if (!tipEl || !tipOpen || !info) return;
    tipEl.dataset.tone = info.tone || 'lavender';
    if (tipRefs.title.textContent !== info.title) tipRefs.title.textContent = info.title;
    const nextSub = info.sub || '';
    if (tipRefs.sub.textContent !== nextSub) tipRefs.sub.textContent = nextSub;
    if (tipEl.dataset.hasSub === 'true') {
      const g = computeTooltipGeometry(Boolean(nextSub), curTipAlign, curTipExpand);
      curTipBodyH = g.bodyH;
      tipSpring.set({
        pillX: g.pillX, pillY: g.openPillY, pillW: g.pillW, pillH: g.openPillH,
        bodyX: g.bodyX, bodyY: g.openBodyY, bodyW: g.bodyW, bodyH: g.openBodyH,
      }, { stiffness: 300, damping: 32 });
    }
  }

  function syncDetachedTarget() {
    if (!activeTargetKey || (activeTarget && activeTarget.isConnected)) return false;
    if (lastPointer.x < 0 || lastPointer.y < 0) return false;
    const hit = document.elementFromPoint(lastPointer.x, lastPointer.y);
    const candidate = hit?.closest?.(TARGET_SELECTOR) || null;
    if (candidate && getTargetKey(candidate) === activeTargetKey) {
      activeTarget = candidate;
      if (tipOpen) {
        clearTimeout(hideTimer); hideTimer = 0;
        clearTimeout(collapseTimer); collapseTimer = 0;
        const info = resolveTooltipData(candidate);
        if (info) updateTooltipInPlace(candidate, info);
      }
      return true;
    }
    return false;
  }

  function openTooltip(el, info) {
    if (openRaf) { cancelAnimationFrame(openRaf); openRaf = 0; }
    clearTimeout(stageTimer); stageTimer = 0;
    clearTimeout(hideTimer); hideTimer = 0;
    clearTimeout(collapseTimer); collapseTimer = 0;
    ensureTooltip();

    tipOpen = true;
    tipEl.dataset.tone = info.tone || 'lavender';
    tipEl.dataset.hasSub = 'false';
    tipRefs.title.textContent = info.title;
    tipRefs.sub.textContent = info.sub || '';
    tipEl.classList.remove('is-collapsing');
    tipEl.classList.add('is-visible');

    const hasSub = Boolean(info.sub);
    tipEl.dataset.empty = hasSub ? 'false' : 'true';
    const initial = computeTooltipGeometry(hasSub, 'center', 'top');
    const { pillW, bodyW, maxW, bodyH, totalH } = initial;
    curTipBodyH = bodyH;

    const rect = el.getBoundingClientRect();
    const isSidebar = Boolean(el.closest('.sidebar'));
    const vw = window.innerWidth, vh = window.innerHeight;
    const mainEl = document.querySelector('.main');
    const mainLeft = mainEl && vw > 760 ? mainEl.getBoundingClientRect().left : 0;
    const minLeftEdge = Math.max(12, mainLeft + 10);
    const maxRightEdge = vw - 12;
    const halfW = maxW / 2;
    const elCenterX = rect.left + rect.width / 2;

    let align = 'center'; // 'left' | 'center' | 'right'
    let expand = 'top';   // 'bottom' (top-*) | 'top' (bottom-*)
    let x = 0, y = 0, spawnOffsetX = 0, spawnOffsetY = 6;

    if (isSidebar && vw > 760) {
      align = 'left';
      // Expand downward (top-left) unless it would clip off the bottom of the viewport
      expand = (rect.top + totalH + 14 > vh) ? 'top' : 'bottom';
      x = rect.right + 12;
      y = expand === 'bottom'
        ? rect.top + (rect.height - TIP_H_PILL) / 2
        : rect.bottom - totalH - (rect.height - TIP_H_PILL) / 2;
      spawnOffsetX = -6;
      spawnOffsetY = 0;
    } else {
      // Smart horizontal alignment: always prefer 'center' whenever it fits within bounds!
      // Only switch to 'left' or 'right' when a centered tooltip would overflow/collide.
      if (elCenterX - halfW < minLeftEdge) {
        align = 'left';
      } else if (elCenterX + halfW > maxRightEdge) {
        align = 'right';
      } else {
        align = 'center';
      }

      // Smart vertical placement: place above (expand="top") if it fits, otherwise below (expand="bottom")
      if (rect.top - totalH - 10 < 8) {
        expand = 'bottom';
        y = rect.bottom + 8;
        spawnOffsetY = -6;
      } else {
        expand = 'top';
        y = rect.top - totalH - 8;
        spawnOffsetY = 6;
      }

      if (align === 'left') {
        const anchorLeft = Math.max(minLeftEdge, rect.left);
        x = Math.min(maxRightEdge - maxW, anchorLeft);
      } else if (align === 'right') {
        const anchorRight = Math.min(maxRightEdge, rect.right);
        x = Math.max(minLeftEdge + maxW - TIP_W, anchorRight - TIP_W);
      } else {
        x = elCenterX - TIP_W / 2;
      }
    }

    y = Math.max(6, Math.min(vh - totalH - 6, y));
    curTipAlign = align;
    curTipExpand = expand;

    const posName = `${expand === 'bottom' ? 'top' : 'bottom'}-${align}`;
    tipEl.dataset.position = posName;
    tipEl.dataset.align = align;
    tipEl.dataset.expand = expand;

    const g = computeTooltipGeometry(hasSub, align, expand);
    const { pillX, bodyX, closedPillY, closedBodyY, openPillY, openPillH, openBodyY, openBodyH } = g;

    // Seed fresh at the target position as a compact pill
    tipSpring.set({
      x: x + spawnOffsetX,
      y: y + spawnOffsetY,
      scale: 0.94,
      pillX,
      pillY: closedPillY,
      pillW,
      pillH: TIP_H_PILL,
      bodyX,
      bodyY: closedBodyY,
      bodyW,
      bodyH: 0,
      pillProgress: 0,
      bodyProgress: 0,
    }, true);

    // Stage 1: Pill glides & fades in
    openRaf = requestAnimationFrame(() => {
      openRaf = 0;
      if (!tipOpen) return;
      tipSpring.set({
        x,
        y,
        scale: 1,
        pillX,
        pillY: closedPillY,
        pillW,
        pillH: TIP_H_PILL,
        bodyX,
        bodyY: closedBodyY,
        bodyW,
        bodyH: 0,
        pillProgress: 1,
      }, { stiffness: 310, damping: 33 });
    });

    // Stage 2: Body expands from the pill with narrower-into-wider overlap
    if (hasSub) {
      stageTimer = setTimeout(() => {
        stageTimer = 0;
        if (!tipOpen) return;
        tipEl.dataset.hasSub = 'true';
        tipSpring.set({
          pillY: openPillY,
          pillH: openPillH,
          bodyX,
          bodyY: openBodyY,
          bodyW,
          bodyH: openBodyH,
          bodyProgress: 1,
        }, { stiffness: 280, damping: 30 });
      }, 115);
    }
  }

  function collapseActiveTooltip(immediate = false) {
    clearTimeout(hoverTimer); hoverTimer = 0;
    clearTimeout(stageTimer); stageTimer = 0;
    if (openRaf) { cancelAnimationFrame(openRaf); openRaf = 0; }
    if (!tipEl) return;
    if (immediate) {
      clearTimeout(hideTimer); hideTimer = 0;
      clearTimeout(collapseTimer); collapseTimer = 0;
      tipOpen = false;
      tipEl.dataset.hasSub = 'false';
      tipEl.classList.remove('is-visible', 'is-collapsing');
      tipSpring.set({ scale: 0.94, pillProgress: 0, bodyProgress: 0, bodyH: 0 }, true);
      return;
    }
    if (!tipOpen) {
      if (!collapseTimer && !hideTimer && tipEl.classList.contains('is-visible')) {
        tipEl.classList.remove('is-visible', 'is-collapsing');
        tipSpring.set({ scale: 0.94, pillProgress: 0, bodyProgress: 0, bodyH: 0 }, true);
      }
      return;
    }
    clearTimeout(hideTimer); hideTimer = 0;
    clearTimeout(collapseTimer); collapseTimer = 0;
    tipOpen = false;
    tipEl.dataset.hasSub = 'false';
    tipEl.classList.add('is-collapsing');
    const closedPillY = curTipExpand === 'bottom' ? 0 : curTipBodyH;
    const closedBodyY = curTipExpand === 'bottom' ? TIP_H_PILL : curTipBodyH;
    tipSpring.set({
      pillY: closedPillY,
      pillH: TIP_H_PILL,
      bodyY: closedBodyY,
      bodyH: 0,
      bodyProgress: 0,
    }, { stiffness: 320, damping: 34 });
    collapseTimer = setTimeout(() => {
      collapseTimer = 0;
      if (tipOpen) return;
      tipSpring.set({
        scale: 0.94,
        pillProgress: 0,
      }, { stiffness: 330, damping: 35 });
      hideTimer = setTimeout(() => {
        hideTimer = 0;
        if (!tipOpen) tipEl?.classList.remove('is-visible', 'is-collapsing');
      }, 140);
    }, 85);
  }

  function showTooltipFor(el) {
    const info = resolveTooltipData(el);
    if (!info) return scheduleHideTooltip(true);
    const targetKey = getTargetKey(el);
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => {
      hoverTimer = 0;
      if (activeTarget && !activeTarget.isConnected) syncDetachedTarget();
      if (activeTarget && activeTarget.isConnected && activeTargetKey === targetKey) {
        const freshInfo = resolveTooltipData(activeTarget) || info;
        openTooltip(activeTarget, freshInfo);
      }
    }, HOVER_DELAY);
  }

  function scheduleHideTooltip(immediate = false) {
    if (!immediate && activeTarget && !activeTarget.isConnected && syncDetachedTarget()) return;
    restoreAllTitles();
    activeTarget = null;
    activeTargetKey = '';
    collapseActiveTooltip(immediate);
  }

  /* ---------- 3. Topbar Sileo Status Island (top-right Sileo position) ---------- */
  function setupStatusIsland() {
    const conn = document.querySelector('.topbar-right .connection');
    if (!conn || conn.dataset.sileoIsland) return;
    conn.dataset.sileoIsland = 'true';
    conn.classList.add('sileo-island');
    conn.insertAdjacentHTML('afterbegin', `<svg class="sileo-island-canvas" width="${ISLAND_W}" height="100" viewBox="0 0 ${ISLAND_W} 100" aria-hidden="true">
      <g filter="url(#sileo-goo-island)">
        <rect class="sileo-island-blob sileo-island-pill" x="120" y="0" width="148" height="${ISLAND_H_PILL}" rx="${ISLAND_RX}" ry="${ISLAND_RX}"/>
        <rect class="sileo-island-blob sileo-island-body" x="0" y="${ISLAND_H_PILL}" width="${ISLAND_W}" height="0" rx="${ISLAND_RX}" ry="${ISLAND_RX}"/>
      </g>
    </svg>`);
    const drawer = document.createElement('div');
    drawer.className = 'sileo-island-drawer';
    drawer.setAttribute('aria-hidden', 'true');
    conn.append(drawer);
    islandEl = conn;
    islandRefs = {
      pill: conn.querySelector('.sileo-island-pill'),
      body: conn.querySelector('.sileo-island-body'),
      dot: conn.querySelector('.machine-dot'),
      label: conn.querySelector('#connection-label'),
      drawer,
    };
    islandSpring = createSpring({
      pillX: ISLAND_W - 148,
      pillW: 148,
      pillH: ISLAND_H_PILL,
      bodyH: 0,
      drawerProgress: 0,
    }, 300, 32);
    islandSpring.bind(s => {
      const dp = clamp(s.drawerProgress.val, 0, 1);
      islandRefs.pill.setAttribute('x', s.pillX.val.toFixed(1));
      islandRefs.pill.setAttribute('width', s.pillW.val.toFixed(1));
      islandRefs.pill.setAttribute('height', Math.max(ISLAND_H_PILL, s.pillH.val).toFixed(1));
      islandRefs.body.setAttribute('height', Math.max(0, s.bodyH.val).toFixed(1));
      islandRefs.body.setAttribute('opacity', dp > 0.01 ? '1' : '0');

      const headerTuck = `translate3d(${(dp * -3).toFixed(1)}px, ${(dp * 2).toFixed(1)}px, 0) scale(${(1 - dp * 0.06).toFixed(3)})`;
      setFrame(islandRefs.dot, { transform: headerTuck });
      setFrame(islandRefs.label, { transform: headerTuck });
      setFrame(islandRefs.drawer, {
        opacity: clamp((dp - 0.18) * 1.25, 0, 1),
      });
    });
    conn.addEventListener('pointerenter', () => {
      scheduleHideTooltip(true);
      clearTimeout(islandTimer);
      islandTimer = setTimeout(() => {
        islandExpanded = true;
        syncIsland();
      }, 220);
    });
    conn.addEventListener('pointerleave', () => {
      clearTimeout(islandTimer);
      islandExpanded = false;
      syncIsland();
    });
  }

  function syncIsland() {
    if (!islandEl || !islandRefs || typeof state === 'undefined' || !state) return;
    const services = state.services?.filter(s => !s.cloudflareTunnel) || [];
    const runningCount = services.filter(s => ['running', 'unverified'].includes(s.state)).length;
    const activeJobs = (state.operations?.jobs || []).filter(j => ['queued', 'running'].includes(j.state)).length
      + (state.jobs || []).filter(j => j.state === 'running').length
      + services.filter(s => projectActivity(s)?.active).length;
    const cpu = percent(state.system?.cpu);
    const ram = bytes(state.system?.memoryUsed);
    islandRefs.drawer.innerHTML = `<span><strong>${runningCount}/${services.length}</strong> active</span><span>CPU <strong>${cpu}</strong></span><span>RAM <strong>${ram}</strong></span>${activeJobs ? `<span class="sileo-island-live">${activeJobs} task${activeJobs === 1 ? '' : 's'}</span>` : ''}`;
    const labelW = islandRefs.label?.offsetWidth || 96;
    const pillW = Math.min(220, Math.max(124, labelW + 40));
    const pillX = ISLAND_W - pillW;
    const openPillH = ISLAND_H_PILL + ISLAND_BLUR * 3;

    if (islandExpanded) {
      islandEl.classList.add('is-expanded');
      islandSpring.set({
        pillX,
        pillW,
        pillH: openPillH,
        bodyH: 38,
        drawerProgress: 1,
      }, { stiffness: 280, damping: 30 });
    } else {
      islandEl.classList.remove('is-expanded');
      islandSpring.set({
        pillX,
        pillW,
        pillH: ISLAND_H_PILL,
        bodyH: 0,
        drawerProgress: 0,
      }, { stiffness: 310, damping: 33 });
    }
  }

  function mount() {
    if (mounted) return;
    mounted = true;
    ensureFilters();
    setupStatusIsland();

    document.addEventListener('pointermove', e => {
      lastPointer.x = e.clientX;
      lastPointer.y = e.clientY;
      if ((tipOpen || activeTarget) && e.target instanceof Element && !e.target.closest(TARGET_SELECTOR)) {
        scheduleHideTooltip();
      }
    }, { passive: true });

    document.addEventListener('pointerover', e => {
      lastPointer.x = e.clientX;
      lastPointer.y = e.clientY;
      suppressNativeTitles(e.target);
      const candidate = e.target.closest?.(TARGET_SELECTOR) || null;
      if (candidate === activeTarget && (tipOpen || hoverTimer || !candidate)) return;
      const nextKey = getTargetKey(candidate);
      if (candidate && nextKey && nextKey === activeTargetKey && tipOpen) {
        activeTarget = candidate;
        clearTimeout(hideTimer); hideTimer = 0;
        clearTimeout(collapseTimer); collapseTimer = 0;
        const info = resolveTooltipData(candidate);
        if (info) updateTooltipInPlace(candidate, info);
        return;
      }
      if (!candidate && activeTarget && !activeTarget.isConnected && syncDetachedTarget()) return;
      restoreAllTitles();
      suppressNativeTitles(e.target);
      collapseActiveTooltip();
      activeTarget = candidate;
      activeTargetKey = nextKey;
      if (candidate) showTooltipFor(candidate);
    });
    document.documentElement.addEventListener('pointerleave', () => {
      lastPointer.x = -1;
      lastPointer.y = -1;
      scheduleHideTooltip(true);
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') scheduleHideTooltip(true); }, true);
    document.addEventListener('pointerdown', () => scheduleHideTooltip(true), true);
    document.addEventListener('scroll', () => scheduleHideTooltip(true), true);
    window.addEventListener('blur', () => scheduleHideTooltip(true));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();

  return {
    toast,
    refresh: () => {
      for (const node of suppressedNodes) if (!node?.isConnected) suppressedNodes.delete(node);
      for (const [t] of suppressedSvgTitles) if (!t?.isConnected) suppressedSvgTitles.delete(t);
      setupStatusIsland();
      syncIsland();
      if (activeTarget && !activeTarget.isConnected) {
        if (!syncDetachedTarget()) scheduleHideTooltip(true);
      } else if (activeTarget) {
        if (lastPointer.x >= 0 && lastPointer.y >= 0) {
          const under = document.elementFromPoint(lastPointer.x, lastPointer.y)?.closest?.(TARGET_SELECTOR) || null;
          if (!under || getTargetKey(under) !== activeTargetKey) {
            scheduleHideTooltip(true);
            return;
          }
        }
        suppressNativeTitles(activeTarget);
        if (tipOpen) {
          const info = resolveTooltipData(activeTarget);
          if (info) updateTooltipInPlace(activeTarget, info);
        }
      }
    },
    hideTooltip: () => scheduleHideTooltip(true),
  };
})();

