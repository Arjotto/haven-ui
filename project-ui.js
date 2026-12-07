/* Project rows for the lists and the tabbed project page. All values come from real collector samples. */
window.HavenProjectUI = (() => {
  const known = Number.isFinite;
  const share = (value,total) => known(value) && total > 0 ? Math.min(100,Math.max(0,value / total * 100)) : null;
  const rate = value => known(value) ? `${bytes(value)}/s` : '—';
  const logs = new Map();
  let currentId = '', origin = 'overview', chartMetric = 'cpu', projectTab = 'overview';
  const listPages = ['overview','websites','games','bots','monitor'];
  try { currentId = sessionStorage.getItem('haven-restart-project') || ''; sessionStorage.removeItem('haven-restart-project'); } catch {}
  const find = id => id && (state.haven?.id === id ? state.haven : state.services.find(s => s.id === id));
  const running = s => !['stopped','error'].includes(s.state);
  const networkRate = network => network?.available && known(network.received) && known(network.sent) ? network.received + network.sent : null;
  /* List preferences, kept on this computer: sort order, cards or list, and pinned projects first. */
  Object.assign(icons, {
    pin:'<path d="M12 16v6"/><path d="M8.5 3h7l-1 6 3.5 4v3H6v-3l3.5-4Z"/>',
    list:'<path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    sort:'<path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"/>',
    logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  });
  const pref = (key, fallback) => { try { return localStorage.getItem(`haven.${key}`) ?? fallback; } catch { return fallback; } };
  const setPref = (key, value) => { try { localStorage.setItem(`haven.${key}`, value); } catch {} };
  let pins = new Set(); try { pins = new Set(JSON.parse(pref('pins', '[]'))); } catch {}
  // The list is the default layout; cards stay one click away.
  const view = () => pref('view', 'list') === 'cards' ? 'cards' : 'list';
  const sorts = { default:'Default', status:'Status', name:'Name', cpu:'CPU', memory:'Memory' };
  const sortBy = () => Object.hasOwn(sorts, pref('sort', 'default')) ? pref('sort', 'default') : 'default';
  const statusRank = s => needsAttention(s) ? 0 : /^(starting|stopping|restarting|retrying|preparing)/.test(s.state) ? 1 : running(s) ? 2 : 3;
  const usage = (s, key) => running(s) && known(s[key]) ? s[key] : -1;
  // Pinned first, then the chosen order; ties keep the server's order. Stuurhut itself always stays last.
  function arrange(items) {
    const by = sortBy();
    const cmp = by === 'name' ? (a, b) => a.name.localeCompare(b.name, 'en', { numeric:true, sensitivity:'base' })
      : by === 'status' ? (a, b) => statusRank(a) - statusRank(b)
      : by === 'cpu' || by === 'memory' ? (a, b) => usage(b, by) - usage(a, by) : () => 0;
    return items.map((s, i) => [s, i]).sort(([a, i], [b, j]) => (!!a.self - !!b.self) || (pins.has(b.id) - pins.has(a.id)) || cmp(a, b) || i - j).map(([s]) => s);
  }
  function togglePin(id) {
    if (pins.has(id)) pins.delete(id); else pins.add(id);
    setPref('pins', JSON.stringify([...pins]));
    window.render();
    toast(pins.has(id) ? 'Pinned to the top of the list.' : 'Unpinned.');
  }
  // Sort and layout controls next to the page search.
  function listTools() {
    const v = view(), by = sortBy();
    return `<label class="sort-field${by !== 'default' ? ' is-set' : ''}" title="Sort projects: ${sorts[by] || sorts.default}">${icon('sort')}<span class="sr-only">Sort projects</span><select id="project-sort" aria-label="Sort projects">${Object.entries(sorts).map(([key, label]) => `<option value="${key}"${key === by ? ' selected' : ''}>${label}</option>`).join('')}</select></label><div class="view-toggle" role="group" aria-label="Layout"><button type="button" class="icon-button${v === 'list' ? ' is-on' : ''}" data-list-view="list" aria-pressed="${v === 'list'}" aria-label="Show as list" title="List">${icon('list')}</button><button type="button" class="icon-button${v === 'cards' ? ' is-on' : ''}" data-list-view="cards" aria-pressed="${v === 'cards'}" aria-label="Show as cards" title="Cards">${icon('grid')}</button></div>`;
  }
  // Tile numbers stay short so three tiles fit side by side: 1,009 B/s -> 1 KB/s, 12.4 MB/s -> 12 MB/s, 1.2 GB stays.
  function tileBytes(n) {
    if (!known(n)) return '—';
    if (n <= 0) return '0 B';
    let unit = Math.max(0, Math.min(4, Math.floor(Math.log(n) / Math.log(1024))));
    if (unit < 4 && n / 1024 ** unit >= 1000) unit++;
    const v = n / 1024 ** unit;
    return `${v >= 10 ? Math.round(v) : Math.round(v * 10) / 10} ${['B','KB','MB','GB','TB'][unit]}`;
  }
  /* Project icon: Minecraft ping icon, the site's favicon, or Stuurhut's /api/services/:id/icon (server-icon.png, bot avatar).
     Candidates are tried in order; a source that fails is skipped from then on. Falls back to the glyph. */
  const avatars = new Map(), brokenSrc = new Set();
  const avatarSrc = id => `/api/services/${encodeURIComponent(id)}/icon`;
  // Common favicon paths first; DuckDuckGo's resolver (reads <link rel=icon>) last, since it answers a miss with a placeholder image.
  const faviconSrcs = d => [`https://${d}/favicon.ico`, `https://${d}/favicon.svg`, `https://${d}/assets/favicon.svg`, `https://${d}/static/favicon.svg`, `https://icons.duckduckgo.com/ip3/${d}.ico`];
  /* Icon backdrop: a round or transparent icon leaves bare corners in the square tile.
     Read the icon's pixels once per source and pick the fill: the colour of a round badge's rim,
     the edge colour of a square image, or a light/dark plate that keeps a bare glyph readable.
     Rules go into a constructed stylesheet so polling redraws keep them (CSP blocks inline styles). */
  const backdropSheet = (() => { try { const sheet = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; return sheet; } catch { return null; } })();
  const backdropDone = new Set();
  function iconBackdrop(src) {
    if (!backdropSheet || !src || backdropDone.has(src)) return;
    backdropDone.add(src);
    const sel = `.dash-card-icon:has(> img.project-avatar[src="${CSS.escape(src)}"])`;
    // Pixels out of reach (another site without CORS): blow the icon's left rim up 20x so its own edge colour fills the corners
    const blurFill = () => { try { backdropSheet.insertRule(`${sel}::after { content:""; position:absolute; inset:-10%; z-index:0; background:url("${src.replace(/["\\\n]/g, '')}") 2.5% 50% / 2000% 2000% no-repeat; filter:blur(3px); pointer-events:none; }`, backdropSheet.cssRules.length); backdropSheet.insertRule(`${sel} > img.project-avatar { z-index:1; }`, backdropSheet.cssRules.length); } catch {} };
    const probe = new Image(); probe.crossOrigin = 'anonymous'; probe.referrerPolicy = 'no-referrer'; probe.decoding = 'async';
    probe.onload = () => {
      try {
        const n = 48, canvas = document.createElement('canvas'); canvas.width = canvas.height = n;
        const ctx = canvas.getContext('2d', { willReadFrequently:true }); ctx.drawImage(probe, 0, 0, n, n);
        const px = ctx.getImageData(0, 0, n, n).data, at = (x, y) => (y * n + x) * 4, c = (n - 1) / 2;
        const mix = test => { let r = 0, g = 0, b = 0, k = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = at(x,y); if (px[i + 3] > 200 && test(x, y)) { r += px[i]; g += px[i + 1]; b += px[i + 2]; k++; } } return k ? [r / k, g / k, b / k, k] : null; };
        const alpha = test => { let a = 0, k = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (test(x, y)) { a += px[at(x,y) + 3]; k++; } return k ? a / k / 255 : 0; };
        const dist = (x, y) => Math.hypot(x - c, y - c) / n;
        const corner = (x, y) => Math.min(x, n - 1 - x) < 4 && Math.min(y, n - 1 - y) < 4;
        let fill = null, glyph = false;
        if (alpha(corner) > .8) {
          const edge = mix((x, y) => Math.min(x, y, n - 1 - x, n - 1 - y) < 2);   // square image: carry its edge outwards
          if (edge) fill = edge;
        } else if (alpha((x, y) => dist(x, y) < .44) > .9) {
          fill = mix((x, y) => { const d = dist(x, y); return d > .39 && d < .46; });   // round badge: continue its rim
        } else {
          glyph = true;   // bare glyph on transparency: inset it on a plate that contrasts with the ink
          const ink = mix(() => true);
          if (ink) { const lum = (.2126 * ink[0] + .7152 * ink[1] + .0722 * ink[2]) / 255; fill = lum < .45 ? [236, 236, 239] : null; }
        }
        if (fill) backdropSheet.insertRule(`${sel} { background:rgb(${fill.slice(0,3).map(Math.round).join(' ')}) !important; }`, backdropSheet.cssRules.length);
        if (glyph) backdropSheet.insertRule(`${sel} > img.project-avatar { inset:18%; width:64%; height:64%; object-fit:contain; border-radius:0; }`, backdropSheet.cssRules.length);
      } catch { blurFill(); }
    };
    probe.onerror = blurFill;
    probe.src = src;
  }
  document.addEventListener('load', e => { const img = e.target; if (!img.matches?.('img.project-avatar')) return; avatars.set(img.dataset.avatar, img.getAttribute('src')); img.parentElement?.classList.add('has-avatar'); iconBackdrop(img.getAttribute('src')); }, true);
  document.addEventListener('error', e => {
    const img = e.target; if (!img.matches?.('img.project-avatar')) return;
    brokenSrc.add(img.getAttribute('src'));
    const rest = (img.dataset.next || '').split(' ').filter(src => src && !brokenSrc.has(src));
    if (rest.length) { img.dataset.next = rest.slice(1).join(' '); img.src = rest[0]; return; }
    avatars.delete(img.dataset.avatar); img.parentElement?.classList.remove('has-avatar'); img.remove();
  }, true);
  function projectIcon(s, kind, glyph, large = false) {
    const id = s.self ? 'haven' : s.id;
    const ping = [onlineStatus(s)?.icon, s.favicon, s.players?.favicon, s.status?.favicon].find(v => typeof v === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,/.test(v));
    const site = s.type === 'website' && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(s.domain || '') ? faviconSrcs(s.domain.toLowerCase()) : [];
    // Game servers show the icon Stuurhut keeps for them first, so a proxy and the servers behind it look alike;
    // the icon from the public server list is the fallback.
    const srcs = s.self ? ['/icon.svg'] : (s.type === 'minecraft' ? [avatarSrc(id), ping] : [ping, ...site, avatarSrc(id)]).filter(src => src && !brokenSrc.has(src));
    const loaded = srcs.length && avatars.get(id) === srcs[0];
    const img = srcs.length ? `<img class="project-avatar" data-avatar="${esc(id)}" src="${esc(srcs[0])}" data-next="${esc(srcs.slice(1).join(' '))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : '';
    return `<span class="dash-card-icon${large ? ' large' : ''}${kind ? ' ' + kind : ''}${loaded ? ' has-avatar' : ''}">${icon(glyph)}${img}</span>`;
  }
  /* Live MOTD and server icon as players see them, from the public mcstatus.io API (join address only, cached 5 min).
     Falls back to what Stuurhut itself reports when the lookup fails or is blocked. */
  const online = new Map();
  function onlineStatus(s) {
    if (s.type !== 'minecraft' || !window.HavenGameDomains) return null;
    const addr = window.HavenGameDomains.address(s);
    if (!addr) return null;
    const hit = online.get(addr);
    if (hit && Date.now() - hit.at < 300000) return hit.data;
    if (!hit?.pending) {
      online.set(addr, { at: hit?.at || 0, data: hit?.data || null, pending: true });
      const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 8000);
      fetch(`https://api.mcstatus.io/v2/status/java/${encodeURIComponent(addr)}`, { signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
        .then(r => r.ok ? r.json() : null)
        .then(j => {
          const data = j?.online ? { motd: typeof j.motd?.raw === 'string' ? j.motd.raw : '', icon: typeof j.icon === 'string' ? j.icon : '' } : null;
          const changed = JSON.stringify(data) !== JSON.stringify(hit?.data || null);
          online.set(addr, { at: Date.now(), data });
          // renderServices repaints whatever shows the project now; this module's render() covers only the project page.
          if (changed && data) window.renderServices?.();
        })
        .catch(() => online.set(addr, { at: Date.now(), data: hit?.data || null }))
        .finally(() => clearTimeout(timer));
    }
    return hit?.data || null;
  }
  /* Minecraft MOTD from the status ping: plain text with § codes, or a chat component. Rendered with classes, never inline style. */
  function motdText(s) {
    const raw = [onlineStatus(s)?.motd, s.motd, s.players?.motd, s.status?.motd, s.description].find(v => v && (typeof v === 'string' || typeof v === 'object'));
    if (!raw || !isGame(s)) return '';
    const codes = { black:'0', dark_blue:'1', dark_green:'2', dark_aqua:'3', dark_red:'4', dark_purple:'5', gold:'6', gray:'7', dark_gray:'8', blue:'9', green:'a', aqua:'b', red:'c', light_purple:'d', yellow:'e', white:'f' };
    // Children inherit the parent's colour and format: each child starts from a reset plus the parent's codes.
    const flat = (c, parent = {}) => {
      if (typeof c === 'string') return c;
      if (!c || typeof c !== 'object') return '';
      const style = { color: codes[c.color] || parent.color, bold: c.bold ?? parent.bold, italic: c.italic ?? parent.italic };
      const prefix = (style.color ? '§' + style.color : '') + (style.bold ? '§l' : '') + (style.italic ? '§o' : '');
      return prefix + (c.text || '') + (Array.isArray(c.extra) ? c.extra.map(x => '§r' + prefix + flat(x, style)).join('') : '');
    };
    // Servers centre their MOTD with spaces; drop that padding so it lines up in the UI.
    return flat(raw).replace(/\r/g, '').split('\n').map(l => l.replace(/^(?:\s|§[0-9a-fk-or])*/i, m => m.replace(/\s/g, '')).trimEnd()).join('\n').trim();
  }
  function motdHTML(text) {
    return text.split('\n').slice(0, 2).map(line => {
      let color = '', fmt = new Set(), html = '';
      for (const part of line.split(/(§[0-9a-fk-or])/i)) {
        const m = /^§([0-9a-fk-or])$/i.exec(part);
        if (m) { const c = m[1].toLowerCase(); if (/[0-9a-f]/.test(c)) { color = c; fmt = new Set(); } else if (c === 'r') { color = ''; fmt = new Set(); } else if ('lmno'.includes(c)) fmt.add(c); continue; }
        if (!part) continue;
        const cls = [color && `mc-${color}`, ...[...fmt].map(f => `mc-${f}`)].filter(Boolean).join(' ');
        html += cls ? `<span class="${cls}">${esc(part)}</span>` : esc(part);
      }
      return `<span class="motd-line">${html}</span>`;
    }).join('');
  }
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
  function spark(values, tone, kind = '') {
    const measured = values.filter(known);
    if (measured.length < 2) return `<svg class="spark spark-${tone} spark-empty" viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden="true"><line class="spark-grid" x1="0" x2="120" y1="20" y2="20" vector-effect="non-scaling-stroke"/><line class="spark-base" x1="0" x2="120" y1="36.5" y2="36.5" vector-effect="non-scaling-stroke"/></svg>`;
    const seriesVals = resampleSpark(values), hi = Math.max(...measured), lo = Math.min(...measured);
    const topY = 5, botY = 36, spanY = botY - topY, width = 120;
    let yOf;
    if (hi <= 0) {
      yOf = () => botY;
    } else if (kind === 'memory') {
      const minSpan = Math.max(hi * .14, 24 * 1024 * 1024);
      const mid = (lo + hi) / 2, half = Math.max((hi - lo) / 2 * 1.45, minSpan / 2);
      const floor = Math.max(0, mid - half), ceil = Math.max(floor + 1, mid + half);
      yOf = v => v <= 0 ? botY : botY - Math.min(.94, Math.max(.16, (v - floor) / (ceil - floor))) * spanY;
    } else if (kind === 'network') {
      const pos = measured.filter(v => v > 0).sort((a, b) => a - b);
      const med = pos.length ? pos[Math.floor(pos.length / 2)] : 0;
      const ceil = hi * 1.15 || 1, soft = med > 0 && hi / med > 3.5;
      yOf = v => {
        if (v <= 0) return botY;
        const r = Math.min(1, Math.max(0, v / ceil));
        return botY - (soft ? Math.max(.06, Math.pow(r, .62)) : r) * spanY;
      };
    } else {
      const ceil = Math.min(100, Math.max(10, hi * 1.22));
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
    // Square segments inside one rounded track (clipped by CSS): this project first, then the rest of the used drive.
    const used = clamp(driveUsed), mine = known(project) && project > 0 ? Math.min(used || 100, Math.max(1.2, clamp(project))) : 0, gap = mine && used - mine > 0.8 ? 0.5 : 0;
    return `<svg class="bento-bar bento-drive-bar" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><rect class="bar-track" width="100" height="10"/><rect class="bar-drive" x="${(mine + gap).toFixed(2)}" width="${Math.max(0, used - mine - gap).toFixed(2)}" height="10"/><rect class="bar-project" width="${mine.toFixed(2)}" height="10"/></svg>`;
  }
  // Minecraft server kinds: [word on the card, name on the project page, card tooltip].
  const presets = { paper:['Paper','PaperMC','PaperMC server'], purpur:['Purpur','Purpur','Purpur server'], fabric:['Fabric','Fabric','Fabric server'], velocity:['Velocity','Velocity Proxy','Velocity proxy: players join here and move on to the servers behind it'] };
  function playerBadge(s) {
    if (!isGame(s) || s.state !== 'running' || !known(s.players?.online)) return '';
    const max = known(s.players.max) && s.players.max > 0 ? `/${s.players.max}` : '';
    const list = Array.isArray(s.players.sample) ? s.players.sample.filter(Boolean) : [];
    const names = list.length ? `Online: ${list.join(', ')}` : 'Live player count';
    return `<span class="meta-item player-chip" title="${esc(names)}">${icon('users')}${s.players.online}${max} online${list.length ? `<span class="player-names">${esc(list.join(', '))}</span>` : ''}</span>`;
  }
  function metaStrip(s) {
    const typeLabel = s.self ? `This manager · v${s.version}` : presets[s.gamePreset]?.[1] || typeLabels[s.type] || s.type;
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
  function alerts(s) {
    const items = [];
    if (s.frontendSetupError) items.push(s.frontendSetupError);
    if (s.error) items.push(s.error);
    if (s.state === 'external') items.push(s.type === 'bot' ? 'An existing bot process is running outside Stuurhut. Review ownership before starting.' : 'Port in use by a process Stuurhut cannot verify. Open the project to take ownership.');
    if (!s.self && window.HavenOperationsUI.hasUpdateError(s)) items.push('The latest update needs attention.');
    if (!s.self && s.automation?.backup?.intervalHours > 0 && !(s.automation?.backup?.paths?.length)) items.push(`Scheduled backups (every ${s.automation.backup.intervalHours}h) are paused because no backup folder is set. Add one in Backup settings.`);
    return items;
  }
  /* ---------- project rows ---------- */
  // Only Stuurhut adds its version to the line under the name.
  const rowMeta = s => s.self ? `v${s.version}` : '';
  // What kind of Minecraft server it is, as a word in the line under the name.
  const kindText = s => { const k = s.type === 'minecraft' && presets[s.gamePreset]; return k ? `<span class="row-kind" title="${esc(k[2])}">${k[0]}</span>` : ''; };
  // Every listening port the project uses (configured and observed), once per protocol and port.
  const openPorts = new Set();
  function portsOf(s) {
    if (!s || s.type === 'bot' && !window.HavenProjectPorts.inbound(s.endpoints || [])) return [];
    const list = s.self ? [{ port:s.port, protocol:s.protocol }] : s.endpoints || (s.components || [s]).filter(p => p.port);
    const seen = new Set(), ports = [];
    for (const e of list) {
      const proto = String(e?.protocol || 'tcp').toUpperCase(), key = `${proto} ${e?.port}`;
      if (!e?.port || seen.has(key)) continue;
      seen.add(key); ports.push([proto, e.port]);
    }
    return ports;
  }
  const portList = s => portsOf(s).map(p => p.join(' ')).join(' · ');
  function rowPorts(s) {
    const ports = portsOf(s);
    if (!ports.length) return '';
    // One chip keeps the address readable; "+N" is a button that shows every port in place of the address.
    const chip = ([proto, port]) => `<span class="row-port${proto === 'TCP' ? ' is-tcp' : ''}">${proto === 'TCP' ? `<b>:</b>${esc(port)}` : `<b>${esc(proto)}</b>${esc(port)}`}</span>`;
    const all = esc(ports.map(p => p.join(' ')).join(', ')), open = openPorts.has(s.id), more = ports.length - 1;
    if (!more) return `<span class="row-ports" title="${all}">${chip(ports[0])}</span>`;
    return `<span class="row-ports">${(open ? ports : ports.slice(0, 1)).map(chip).join('')}<button type="button" class="row-port row-port-more" data-row-ports="${esc(s.id)}" aria-expanded="${open}" aria-label="${open ? 'Show the address again' : `Show all ${ports.length} ports`}" title="${open ? 'Show the address' : all}">${open ? icon('close') : `+${more}`}</button></span>`;
  }
  function rowAddress(s) {
    return `<span class="row-address-main">${rowAddressLink(s)}</span>${rowPorts(s)}`;
  }
  // The address as plain text, for places where it is not a link.
  function addressText(s) {
    if (s.type === 'bot') return 'Outbound only';
    if (!isGame(s)) return s.domain || 'No address';
    const own = window.HavenGameDomains.address(s); if (own) return own;
    const proxy = s.group ? state.services.find(p => p.id !== s.id && p.group === s.group && p.gamePreset === 'velocity') : null, via = proxy && window.HavenGameDomains.address(proxy);
    return via ? `via ${via}` : 'No address';
  }
  function rowAddressLink(s) {
    if (s.type === 'bot') return '<span class="row-address-none" title="This bot only connects outbound, so it needs no address">Outbound only</span>';
    const game = isGame(s), address = game ? window.HavenGameDomains.address(s) : s.domain || '';
    if (address && !game) return `<a class="row-address-link" href="https://${esc(address)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${esc(address)}"><span>${esc(address)}</span>${icon('arrow')}</a><button type="button" class="row-address-copy" data-row-copy="${esc(address)}" aria-label="Copy ${esc(address)}" title="Copy address">${icon('copy')}</button>`;
    if (address) return `<button type="button" class="row-address-link" data-game-copy="${esc(s.id)}" aria-label="Copy join address for ${esc(s.name)}" title="Copy join address"><span>${esc(address)}</span>${icon('copy')}</button>`;
    // A server behind a Velocity proxy in the same stack is joined through the proxy's address.
    const proxy = game && s.group ? state.services.find(p => p.id !== s.id && p.group === s.group && p.gamePreset === 'velocity') : null, via = proxy && window.HavenGameDomains.address(proxy);
    if (via) return `<button type="button" class="row-address-link is-via" data-row-copy="${esc(via)}" aria-label="Copy join address ${esc(via)}, players join through ${esc(proxy.name)}" title="Players join through ${esc(proxy.name)} · copy address"><span><small>via </small>${esc(via)}</span>${icon('copy')}</button>`;
    return `<button type="button" class="row-link-domain" data-project-domain-link="${s.self ? 'haven' : esc(s.id)}" aria-label="Link domain for ${esc(s.name)}">${icon('plus')}Link domain</button>`;
  }
  // Card tiles: CPU and memory always sit in the same place so cards compare at a glance; the third tile fits the type.
  //   website: traffic · game server: players · bot: online time. Phones show the same three inline, with a short label.
  const tileKeys = s => ['cpu','memory', isGame(s) ? 'players' : s.type === 'bot' ? 'uptime' : 'network'];
  const tileShort = { cpu:'CPU', memory:'RAM', network:'Net', players:'Players', uptime:'Since' };
  const tileLabels = { cpu:'CPU', memory:'Memory', network:'Traffic', players:'Players', uptime:'Online since' };
  // The graph tooltip names the period the samples cover.
  function sparkPeriod() {
    const list = state.workloadSamples || [], span = list.length > 1 ? (list.at(-1).at - list[0].at) / 1000 : 0;
    return span >= 5400 ? `last ${Math.round(span / 3600)} h` : span >= 60 ? `last ${Math.round(span / 60)} min` : span > 0 ? `last ${Math.round(span)} s` : '';
  }
  // One short value per tile, the same on the cards and in the list view. An offline project shows "—".
  function metricValue(s, key) {
    const on = running(s);
    if (key === 'cpu' || key === 'memory' || key === 'network') {
      const value = on ? key === 'network' ? networkRate(s.network) : s[key] : null;
      return { value, text: !known(value) ? '—' : key === 'cpu' ? percent(value) : key === 'memory' ? tileBytes(value) : `${tileBytes(value)}/s`, full: !known(value) ? '' : key === 'cpu' ? percent(value) : key === 'memory' ? bytes(value) : rate(value) };
    }
    if (key === 'players') {
      const p = s.players || {}, online = on && known(p.online) ? p.online : null, max = known(p.max) && p.max > 0 ? p.max : null;
      return { value: online, max, text: known(online) ? `${online}${max ? `/${max}` : ''}` : '—', names: on && Array.isArray(p.sample) ? p.sample.filter(Boolean) : [] };
    }
    const since = on && s.startedAt ? new Date(s.startedAt) : null, today = since && since.toDateString() === new Date().toDateString();
    const time = since && since.toLocaleTimeString('en-GB', { hour:'2-digit', minute:'2-digit' }), day = since && since.toLocaleDateString('en-GB', { day:'numeric', month:'short' });
    return { value: since, text: !since ? '—' : today ? time : day, sub: !since ? 'Not running' : today ? 'Today' : `at ${time}`, full: since ? since.toLocaleString('en-GB', { dateStyle:'medium', timeStyle:'short' }) : '' };
  }
  function rowMetric(s, key, rank = 1) {
    const m = metricValue(s, key), glyph = key === 'players' ? 'users' : key === 'uptime' ? 'clock' : key;
    const cell = (value, foot, title = '', attrs = '') => `<div class="row-metric${m.text === '—' ? ' is-empty' : ''}" data-stat="${key}" data-rank="${rank}" data-short="${tileShort[key]}"${title ? ` title="${esc(title)}"` : ''}${attrs}><span class="row-metric-label">${icon(glyph)}${tileLabels[key]}</span><strong>${value}</strong>${foot}</div>`;
    if (key === 'cpu' || key === 'memory' || key === 'network') {
      // Offline: no graph, just "—". Online: a small graph whose tooltip names the period.
      const values = series(s.id, key), tone = key === 'cpu' ? 'lavender' : key === 'memory' ? 'cyan' : 'lime', period = sparkPeriod();
      const traffic = key === 'network' && known(m.value) && s.network?.available ? `in ${rate(s.network.received)} · out ${rate(s.network.sent)}` : '';
      const title = known(m.value) ? `${tileLabels[key]} ${m.full}${traffic ? ` (${traffic})` : ''}${period ? ` · graph: ${period}` : ''}` : `${tileLabels[key]}: not running`;
      return cell(m.text, known(m.value) ? spark(values, tone, key) : '', title);
    }
    if (key === 'players') {
      // Names wrap under the number (no graph); with names the tile opens the full list.
      const more = known(m.value) && m.value > m.names.length ? m.value - m.names.length : 0;
      const sub = !running(s) ? 'Offline' : !known(m.value) ? 'Not reported' : m.names.length ? `${esc(m.names.join(', '))}${more ? ` +${more}` : ''}` : m.value ? `${m.value} online` : 'No players';
      const value = known(m.value) ? `${m.value}${m.max ? `<small>/${m.max}</small>` : ''}` : '—';
      const open = m.names.length ? ` tabindex="0" role="button" data-row-players="${esc(s.id)}" aria-label="${esc(`${m.value} ${m.value === 1 ? 'player' : 'players'} online on ${s.name}: ${m.names.join(', ')}. Show the list`)}"` : '';
      return cell(value, `<span class="row-metric-foot is-names"><span class="row-metric-sub row-player-names">${sub}</span></span>`, m.names.length ? `Online: ${m.names.join(', ')}` : '', open);
    }
    // Bots: when the bot came online. The time since then is already in the line under the name.
    return cell(m.text, `<span class="row-metric-foot"><span class="row-metric-sub">${m.sub}</span></span>`, m.full ? `Online without a restart since ${m.full}` : '');
  }
  function showPlayers(id) {
    const s = find(id), m = s && metricValue(s, 'players');
    if (!m?.names.length) return;
    const more = m.value > m.names.length ? m.value - m.names.length : 0;
    // Kick sends "kick <name>" to the server console (RCON when it is set up, otherwise the process input). Velocity has no built-in kick command.
    const proxy = s.gamePreset === 'velocity', canKick = s.state === 'running' && !proxy;
    const kick = n => canKick && kickable(n) ? `<button type="button" class="button small player-kick" data-kick-player="${esc(n)}" data-kick-id="${esc(s.id)}" aria-label="Kick ${esc(n)}">${icon('logout')}<span>Kick</span></button>` : '';
    showModal(modalHead('PLAYERS ONLINE', esc(s.name)) + `<p class="fine-print player-count">${m.value}${m.max ? ` of ${m.max}` : ''} online right now.</p><ul class="player-list">${m.names.map(n => `<li data-player="${esc(n)}">${icon('users')}<span class="player-name">${esc(n)}</span>${kick(n)}</li>`).join('')}</ul>${more ? `<p class="fine-print">And ${more} more: the server only shares part of the list.</p>` : ''}${proxy ? `<p class="fine-print">Velocity has no built-in kick command. Kick a player on the server they are playing on.</p>` : ''}<div class="modal-actions"><button class="button" data-action="close">Close</button></div>`);
  }
  // A name goes into a console command: only a player name (optional Floodgate "." prefix), never a selector such as @a.
  const kickable = n => /^\.?\w{1,16}$/.test(n);
  const kickTimers = new WeakMap();
  function resetKick(button) { clearTimeout(kickTimers.get(button)); button.classList.remove('is-confirm'); button.querySelector('span').textContent = 'Kick'; button.setAttribute('aria-label', `Kick ${button.dataset.kickPlayer}`); }
  // First press asks "Sure?" for a few seconds, the second press kicks.
  async function kickPlayer(button) {
    const name = button.dataset.kickPlayer, s = find(button.dataset.kickId);
    if (!s || !kickable(name) || button.disabled) return;
    if (!button.classList.contains('is-confirm')) {
      document.querySelectorAll('.player-kick.is-confirm').forEach(resetKick);
      button.classList.add('is-confirm'); button.querySelector('span').textContent = 'Sure?'; button.setAttribute('aria-label', `Press again to kick ${name}`);
      kickTimers.set(button, setTimeout(() => button.isConnected && resetKick(button), 4000));
      return;
    }
    clearTimeout(kickTimers.get(button)); button.disabled = true; button.querySelector('span').textContent = 'Kicking…';
    const command = `kick ${name}`, target = (s.components?.[0] || s).id;
    try {
      if (s.rconConfigured) await api(`/services/${s.id}/rcon`, 'POST', { command });
      else await api(`/processes/${target}/console`, 'POST', { command });
      toast(`Kicked ${name}.`);
      const row = button.closest('li'), list = row?.parentElement;
      const gone = () => { row?.remove(); const left = list?.children.length ?? 0, count = document.querySelector('#modal-content .player-count'); if (count) count.textContent = left ? `${left} still in the list. The count on the card updates with the next check.` : 'Nobody left in the list.'; (document.querySelector('#modal-content .player-kick:not(:disabled)') || document.querySelector('#modal-content .modal-actions [data-action="close"]'))?.focus(); };
      if (row && !matchMedia('(prefers-reduced-motion: reduce)').matches) row.animate([{ opacity:1, transform:'none', height:`${row.offsetHeight}px` }, { opacity:0, transform:'translateX(24px)', height:`${row.offsetHeight}px`, offset:.55 }, { opacity:0, transform:'translateX(24px)', height:'0px', minHeight:'0px' }], { duration:420, easing:'cubic-bezier(.4,0,.2,1)' }).finished.then(gone, gone);
      else gone();
    } catch (error) {
      toast(error?.message || `Could not kick ${name}.`, true);
      button.disabled = false; resetKick(button);
    }
  }
  // State in plain words, for the list view and screen readers.
  const cardStateWords = { running:'Online', stopped:'Offline', partial:'Partial', unverified:'Unverified', retrying:'Retrying', external:'Unmanaged' };
  const cardStateWord = (stateClass, label) => cardStateWords[stateClass.split(' ')[0]] || label;
  const crashed = s => s.state === 'error' && /crash|exit(ed)? (with )?code/i.test(s.error || '');
  // Very long names keep their end ("… - S11"): that is usually the part that tells two servers apart.
  const cardName = n => n.length > 40 ? `${n.slice(0, 27).trimEnd()}…${n.slice(-10).trimStart()}` : n;
  // The band says why in a few words; the full message stays in the tooltip and the logs.
  const shortReason = t => String(t).replace(/\s*\(exit code (-?\d+)\)/i, ' (exit $1)').replace(/\b(?:[a-z_$][\w$]*\.)+([A-Z][\w$]*(?:Error|Exception))\b/g, '$1').replace(/^Server crashed:\s*/i, '').replace(/^Health check failed:\s*[A-Z]+ \S+ returned\s+/i, 'HTTP ').replace(/^Health check failed:\s*/i, 'Health check: ');
  function cardState(s) {
    const stateBadge = badge(s), stateClass = (stateBadge.match(/class="status ([^"]+)"/) || [])[1] || '';
    return { stateClass, stateWord: crashed(s) && !/^starting/.test(stateClass) ? 'Crashed' : cardStateWord(stateClass, (stateBadge.match(/aria-label="([^"]+)"/) || [])[1] || s.state) };
  }
  // The coloured edge on the left of the card carries the state.
  const edgeTone = (s, stateClass, busyNow) => busyNow || /^(starting|stopping|restarting|preparing)/.test(stateClass) ? 'busy' : /^(error|crashed)/.test(stateClass) || crashed(s) ? 'bad' : /^(unhealthy|partial|retrying|unverified|external)/.test(stateClass) ? 'warn' : /^running/.test(stateClass) ? 'ok' : 'off';
  const edgeLabels = { ok:'Online', off:'Offline', busy:'Busy', warn:'Needs a look', bad:'Down' };
  // The edge, the main button and the band show the state, so the card only reads the word out (last in the meta line).
  const stateSr = stateWord => `<span class="sr-only">${stateWord}</span>`;
  const iconFor = (s, large = false) => projectIcon(s, s.type === 'bot' ? 'bot' : isGame(s) ? 'game' : s.self ? 'self' : '', s.self ? 'shield' : s.type === 'bot' ? 'bot' : isGame(s) ? 'game' : 'globe', large);
  const pinMark = s => pins.has(s.id) ? `<i class="row-pin" role="img" aria-label="Pinned" title="Pinned to the top">${icon('pin')}</i>` : '';
  function row(s) {
    const self = !!s.self, game = isGame(s), bot = s.type === 'bot', id = esc(s.id);
    // Unverified readiness is no running action: it gets one line like a problem, so the band keeps its height.
    const current = projectActivity(s), unverified = current?.status === 'unverified';
    const problems = alerts(s), activity = unverified ? '' : activityPanel(s);
    const update = self ? window.HavenSelfUI.updateStatus(true) : window.HavenOperationsUI.updateStatus(s,false,true);
    // A problem shows on the card itself: the reason in a few words, Logs, and the fix the "Needs attention" panel offers.
    const reason = problems[0] || '', on = s.managed || ['running','starting','retrying'].includes(s.state), busy = s.busy || s.state === 'stopping' || s.state === 'external';
    const ownership = self ? '' : actions(s,'ownership'), conflict = !current ? window.HavenProjectPorts.conflictAction(s,s.error || '') : '';
    // The band offers Restart while the project runs (the main toggle is Stop then); Start would only repeat the main button.
    const fix = ownership || conflict || (!self && on && s.error && reason === s.error ? `<button type="button" class="button small primary row-note-fix" data-action="restart" data-id="${id}" ${busy ? 'disabled' : ''} aria-label="Restart ${esc(s.name)}" title="Restart">${icon('restart')}<span class="row-note-fix-label">Restart</span></button>` : '');
    const logsButton = self ? '' : `<button type="button" class="text-button row-note-logs" data-action="logs" data-id="${id}" aria-label="Logs for ${esc(s.name)}">Logs</button>`;
    const checkNote = unverified ? `<p class="card-alert" role="status" title="${esc(`The project is running, but Stuurhut cannot yet verify which process answers ${game ? 'on its port' : 'its health check'}. Stuurhut will check again.`)}">${icon('activity')}<span>Readiness unverified</span>${logsButton}</p>` : '';
    const alert = reason ? `<p class="card-alert" role="status" title="${esc(reason)}">${icon('activity')}<span>${esc(shortReason(reason))}</span>${logsButton}${fix}</p>` : '';
    // One message at a time: a running action (Starting…) wins over the problem it is fixing, a problem wins over an update.
    const note = activity || checkNote || alert || update, noteTone = activity || !(checkNote || alert) ? '' : s.state === 'error' ? ' note-danger' : ' note-warning';
    const { stateClass, stateWord } = cardState(s), tone = edgeTone(s, stateClass, !!current?.active);
    const uptime = s.startedAt && running(s) && !/^(starting|stopping|restarting|preparing)/.test(stateClass) ? duration((Date.now() - s.startedAt) / 1000) : '', meta = rowMeta(s), mmState = window.HavenAdminTools?.badge?.(s) || '';
    return `<article class="project-row ${bot ? 'is-bot' : game ? 'is-game' : 'is-website'} ${self ? 'is-self' : ''} ${activityClass(s)} state-${esc(s.state)}${window.HavenAdminTools?.cardClass?.(s) || ''}" data-card-id="${id}" aria-label="${esc(s.name)}">${window.HavenAdminTools?.cardTop?.(s) || ''}<span class="row-edge tone-${tone}" aria-hidden="true" title="${edgeLabels[tone]}"></span>
      <div class="row-main">${iconFor(s)}<div class="row-title"><button class="row-name" data-open-project="${id}" aria-label="View ${esc(s.name)}" title="${esc(s.name)}"><strong>${esc(cardName(s.name)).replace(/([_.-])(?=.)/g, '$1<wbr>')}</strong></button><small class="row-meta">${pinMark(s)}${mmState}${kindText(s)}${uptime ? `<span class="row-uptime" title="Up ${uptime}">${icon('clock')}${uptime}</span>` : ''}${meta ? `<span class="row-meta-text">${esc(meta)}</span>` : ''}${stateSr(stateWord)}</small></div></div>
      <div class="row-actions">${self ? `<button class="icon-button row-head-settings" data-haven-settings aria-label="Access settings" title="Access settings">${icon('settings')}<span class="row-action-label">Access</span></button>` : actions(s,'row')}<button class="icon-button row-more" data-row-menu="${id}" aria-haspopup="menu" aria-expanded="false" aria-label="More actions for ${esc(s.name)}" title="More">${icon('more')}</button></div>
      <div class="row-address${openPorts.has(s.id) ? ' show-ports' : ''}" data-project-address="${id}">${rowAddress(s)}</div>
      ${tileKeys(s).map((key, i) => rowMetric(s,key,i + 1)).join('')}
      ${self ? `<div class="row-detail row-console row-foot-settings"><button type="button" class="row-console-line" data-haven-settings>${icon('settings')}<span class="row-console-text">Access settings</span></button></div>` : window.HavenAdminUI?.consoleLine?.(s) || ''}${note ? `<div class="row-detail row-note${noteTone}">${note}</div>` : ''}
    </article>`;
  }
  /* List view: one line per project with the same facts as the card, for comparing many projects at once. */
  function tableRow(s) {
    const self = !!s.self, game = isGame(s), bot = s.type === 'bot', id = esc(s.id), { stateClass, stateWord } = cardState(s);
    const uptime = s.startedAt && running(s) && !/^(starting|stopping|restarting|preparing)/.test(stateClass) ? duration((Date.now() - s.startedAt) / 1000) : '', mmState = window.HavenAdminTools?.badge?.(s) || '';
    // Phone: a second line under the name with the two key numbers while it runs, otherwise where it lives.
    // Each fact is its own item, so one that does not fit is left out whole instead of being cut in half.
    const subKeys = game ? ['players','memory'] : ['cpu','memory'];
    const subItems = (running(s) ? subKeys.map(key => `${tileShort[key]} ${metricValue(s, key).text}`) : [addressText(s)]).filter(Boolean);
    // On the phone the Status column is hidden, so a state that is not plain Online leads the second line.
    const subState = mmState ? 'Maintenance' : stateWord !== 'Online' ? stateWord : '';
    const num = (key, cls = '') => { const m = metricValue(s, key); return `<span class="trow-cell trow-num${cls}${m.text === '—' ? ' is-empty' : ''}" role="cell" data-label="${tileShort[key]}"${m.names?.length ? ` title="${esc(`Online: ${m.names.join(', ')}`)}"` : ''}>${m.text}</span>`; };
    return `<div class="project-trow ${bot ? 'is-bot' : game ? 'is-game' : 'is-website'}${self ? ' is-self' : ''} state-${esc(s.state)}${window.HavenAdminTools?.cardClass?.(s) || ''}" role="row" data-card-id="${id}" aria-label="${esc(s.name)}">
      <span class="row-edge tone-${edgeTone(s, stateClass, !!projectActivity(s)?.active)}" aria-hidden="true"></span><span class="trow-cell trow-name" role="cell">${window.HavenAdminTools?.cardTop?.(s) || ''}${iconFor(s)}<span class="trow-title"><button class="row-name" data-open-project="${id}" aria-label="View ${esc(s.name)}" title="${esc(s.name)}"><strong>${esc(s.name)}</strong></button><small class="trow-sub${running(s) ? ' is-metrics' : ''}">${subState ? `<span class="trow-sub-state ${mmState ? 'is-maintenance' : stateClass}">${subState}</span>` : `<span class="sr-only">${stateWord}, </span>`}${subItems.map(text => `<span>${esc(text)}</span>`).join('')}</small></span>${pinMark(s)}</span>
      <span class="trow-cell trow-state" role="cell">${mmState ? `${mmState}<span class="sr-only">, ${stateWord}</span>` : `<span class="row-state ${stateClass}${stateWord === 'Online' ? ' is-normal' : ''}">${stateWord}</span>`}${uptime && !bot ? `<span class="trow-uptime">${uptime}</span>` : ''}</span>
      <span class="trow-cell trow-address" role="cell"><span class="row-address-main">${rowAddressLink(s)}</span></span>
      ${num('cpu')}${num('memory')}${num(tileKeys(s)[2], ' trow-third')}
      <span class="trow-cell trow-actions row-actions" role="cell">${self ? `<button class="icon-button row-head-settings" data-haven-settings aria-label="Access settings" title="Access settings">${icon('settings')}</button>` : actions(s,'row')}<button class="icon-button row-more" data-row-menu="${id}" aria-haspopup="menu" aria-expanded="false" aria-label="More actions for ${esc(s.name)}" title="More">${icon('more')}</button></span>
    </div>`;
  }
  function tableList(items) {
    const thirds = [...new Set(items.map(s => tileKeys(s)[2]))], third = thirds.length === 1 ? tileLabels[thirds[0]] : 'Activity';
    // Project, Status, CPU and Memory sort the list; a second click on the active one returns to the default order.
    const by = sortBy(), hint = { name:'name', status:'status', cpu:'CPU', memory:'memory' };
    const head = (key, label) => `<span role="columnheader"${by === key ? ` aria-sort="${key === 'name' ? 'ascending' : key === 'status' ? 'other' : 'descending'}"` : ''}><button type="button" class="trow-sort${by === key ? ' is-on' : ''}${key === 'name' ? ' is-up' : ''}" data-sort-by="${key}" title="${by === key ? 'Back to the default order' : `Sort by ${hint[key]}`}">${label}</button></span>`;
    return `<div class="row-list is-table" role="table" aria-label="Projects"><div class="trow-head" role="row">${head('name','Project')}${head('status','Status')}<span role="columnheader" class="trow-address">Address</span>${head('cpu','CPU')}${head('memory','Memory')}<span role="columnheader" class="trow-third">${third}</span><span role="columnheader"><span class="sr-only">Actions</span></span></div>${items.map(tableRow).join('')}</div>`;
  }
  const rowList = items => view() === 'list' ? tableList(items) : `<div class="row-list">${items.map(row).join('')}</div>`;
  // The section counter is written out: "4 of 7 online".
  const onlineCount = items => { const up = items.filter(s => ['running','unverified'].includes(s.state)).length; return `<span class="row-group-sub${up === items.length ? ' is-all' : ''}" title="${up} of ${items.length} online"><i aria-hidden="true"></i>${up} of ${items.length} online</span>`; };
  function rowGroup(label, glyph, items, extra = '') {
    return `<section class="row-group" aria-label="${esc(label)}"><header class="row-group-head"><h2>${icon(glyph)}${esc(label)}</h2>${onlineCount(items)}${extra}</header>${rowList(items)}</section>`;
  }
  function list(services) {
    if (page === 'overview') {
      const groups = [[services.filter(s => !isGame(s) && s.type !== 'bot'),'Websites','globe'],[services.filter(isGame),'Game servers','game'],[services.filter(s => s.type === 'bot'),'Bots','bot']].filter(([items]) => items.length);
      return groups.map(([items,label,glyph]) => rowGroup(label,glyph,items)).join('');
    }
    if (!services.some(s => s.group)) return rowList(services);
    const stacks = new Map(), loose = [];
    for (const s of services) {
      if (!s.group) { loose.push(s); continue; }
      if (!stacks.has(s.group)) stacks.set(s.group, []);
      stacks.get(s.group).push(s);
    }
    const sections = [...stacks.entries()].map(([name, items]) => rowGroup(name,'folder',items,`<div class="row-group-actions" role="group" aria-label="Stack ${esc(name)}"><button type="button" class="icon-button" data-group-action="start" data-group="${esc(name)}" aria-label="Start all in ${esc(name)}" title="Start all">${icon('play')}</button><button type="button" class="icon-button" data-group-action="restart" data-group="${esc(name)}" aria-label="Restart all in ${esc(name)}" title="Restart all">${icon('restart')}</button><button type="button" class="icon-button is-stop" data-group-action="stop" data-group="${esc(name)}" aria-label="Stop all in ${esc(name)}" title="Stop all">${icon('stop')}</button></div>`));
    if (loose.length) sections.push(rowGroup('Not in a stack',page === 'bots' ? 'bot' : page === 'games' ? 'game' : page === 'websites' ? 'globe' : 'grid',loose));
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
      metricTile('CPU','cpu','lavender',percent(cpu),'Share of total CPU',cpuSeries.filter(known).length >= 2 ? spark(cpuSeries,'lavender','cpu') : meter(cpu,'lavender'),`Computer ${percent(sys.cpu)}`),
      metricTile('Memory','memory','cyan',bytes(memory),known(memShare) ? `${percent(memShare)} of ${bytes(sys.memoryTotal)} RAM` : 'Not measured',memSeries.filter(known).length >= 2 ? spark(memSeries,'cyan','memory') : meter(memShare,'cyan'),`Computer ${percent(share(sys.memoryUsed,sys.memoryTotal))}`),
      metricTile('Storage','disk','lime',bytes(storage?.bytes),storageDetail,`${driveBar(driveUsed,diskShare)}<div class="bento-bar-legend"><span>This project</span><span>Drive used ${known(driveUsed) ? percent(driveUsed) : '—'}</span></div>`),
      s.network?.available
        ? metricTile('Network','network','lime',rate(networkRate(s.network)),`↓ ${rate(s.network.received)} · ↑ ${rate(s.network.sent)}`,netSeries.filter(known).length >= 2 ? spark(netSeries,'lime','network') : meter(networkRate(s.network) > 0 ? 15 : 0,'lime'),'Live')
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
    const body = data.length ? chart(data,lines,max,`Recent ${label.toLowerCase()} for ${s.name}. Missing samples are gaps.`,format,innerWidth > 1040 ? 1160 : innerWidth > 600 ? 760 : 420) + legend + `<p class="bento-muted">Last ${data.length} samples · resets when Stuurhut restarts</p>` : '<div class="chart-wait">History is not recorded for this project.</div>';
    return tile('bento-history','Recent activity',body,`<div class="segmented" role="group" aria-label="Chart metric">${Object.entries(options).map(([key,[name]]) => `<button data-project-chart="${key}" aria-pressed="${chartMetric === key}">${name}</button>`).join('')}</div>`,'activity');
  }
  function healthTile(s) {
    const parts = s.components?.length ? s.components : [s];
    const rows = parts.map(c => `<li><span class="health-dot state-${esc(c.state)}"></span><div><strong>${esc(c.label || c.name)}</strong><small>${c.port ? `${String(c.protocol || 'tcp').toUpperCase()} :${c.port}` : s.type === 'bot' ? 'No listening port required' : 'No port'}${c.pid ? ` · PID ${c.pid}` : ''}</small></div><span class="health-state">${esc(stateLabels[c.state] || c.state)}</span></li>`).join('');
    const uptime = s.startedAt && running(s) ? duration((Date.now() - s.startedAt) / 1000) : '—';
    return tile('bento-health','Status',`<div class="bento-uptime"><span>Uptime</span><strong>${uptime}</strong><small>${s.startedAt && running(s) ? `Since ${new Date(s.startedAt).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'})}` : 'Not running'}</small></div><ul class="health-list">${rows}</ul>`,'','shield');
  }
  function accessTile(s) {
    return tile('bento-health','Remote access',`<div class="bento-uptime"><span>Uptime</span><strong>${s.startedAt ? duration((Date.now() - s.startedAt) / 1000) : '—'}</strong><small>Version ${esc(s.version)}</small></div><ul class="health-list"><li><span class="health-dot state-${s.access?.enabled ? 'running' : 'stopped'}"></span><div><strong>${s.access?.enabled ? 'Protected remote access' : 'Local access only'}</strong><small>${s.access?.enabled ? 'Cloudflare Access with allowed emails' : 'Configure remote access to use Stuurhut away from home'}</small></div></li>${s.tunnel ? `<li><span class="health-dot state-running"></span><div><strong>Saved tunnel</strong><small><code>${esc(s.tunnel)}</code></small></div></li>` : ''}</ul>`,`<button class="text-button" data-haven-settings>Configure ${icon('chevron')}</button>`,'shield');
  }
  function formatLines(raw) {
    return window.HavenServerTools?.formatConsoleHtml ? window.HavenServerTools.formatConsoleHtml(raw) : esc(raw);
  }
  const logTail = entry => entry?.text ? entry.text.replace(/\s+$/,'').split(/\r?\n/).slice(-14).join('\n') : '';
  function consoleTile(s) {
    const entry = logs.get(s.id), lines = logTail(entry);
    const rendered = lines ? formatLines(lines) : (entry ? esc(entry.error || 'No output yet.') : skeleton('lines',5));
    return tile('bento-console','Logs',`<pre class="bento-console-output" id="project-console" tabindex="0" aria-label="Latest log output">${rendered}</pre>`,`<button class="button small" data-action="logs" data-id="${esc(s.id)}">${icon('terminal')}Open logs</button>`,'terminal');
  }
  function backupStorageChart(items = [], name = '') {
    if (!items.length) {
      return '<div class="backup-chart-empty">No backups yet. Set a backup folder and run a backup to see sizes here.</div>';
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
      const tip = `${fullDate(item.at)} · ${bytes(item.bytes)}${item.online ? ' · Hot backup' : ''}${item.pathCount ? ` · ${item.pathCount} path${item.pathCount === 1 ? '' : 's'}` : ''}`;
      return `<rect class="backup-chart-bar ${latest ? 'is-latest' : ''}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="4"><title>${esc(tip)}</title></rect>${showLabel ? `<text class="backup-chart-x" x="${(x + barW / 2).toFixed(1)}" y="${height - 8}" text-anchor="middle">${esc(shortDate(item.at))}</text>` : ''}`;
    }).join('');
    return `<svg class="backup-storage-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Backup storage size history for ${esc(name)}"><title>Backup sizes, oldest to newest</title>${grid}${bars}</svg>`;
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
    const latest = items[0] || (summary.count > 0 && summary.latestAt ? { at: summary.latestAt, bytes: null } : null);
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
      ? `Every ${intervalHours}h · Keep ${keep} · Folder missing`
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
      ? `${Math.round((totalBackupBytes / projectBytes) * 100)}% of project size`
      : known(backupDriveShare)
        ? `${percent(backupDriveShare)} of drive`
        : 'No backups yet';
    const missingBanner = missingPaths
      ? `<div class="backup-missing-alert" role="alert"><div><strong>Backup folder missing</strong><p>Scheduled backups are on (every ${intervalHours}h, keeping ${keep} backup${keep === 1 ? '' : 's'}), but no folder is set. They are paused until you add a folder or turn off the schedule.</p></div><div class="inline"><button type="button" class="button small primary" data-action="ops-backup-config" data-id="${id}" data-autodetect="1">Auto-detect folders</button><button type="button" class="button small" data-action="ops-disable-backup-schedule" data-id="${id}">Turn off schedule</button></div></div>`
      : '';
    const pathChips = paths.length
      ? `<div class="backup-paths-list">${paths.map(p => `<code title="${esc(p)}">${esc(p.split(/[\\/]/).filter(Boolean).pop() || p)}</code>`).join('')}</div>`
      : '<p class="bento-muted">No backup folders yet. Open Backup settings to detect your world or app data folders.</p>';
    const recentRows = items.slice(0, 4).map(item => `
      <div class="bento-backup-row">
        <div class="bento-backup-row-meta">
          <strong>${esc(new Date(item.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }))}</strong>
          <small>${bytes(item.bytes)}${item.pathCount ? ` · ${item.pathCount} path${item.pathCount === 1 ? '' : 's'}` : ''}${item.online ? ' · Hot backup' : ''}</small>
        </div>
        <div class="inline">
          <button type="button" class="button small" data-action="ops-backup-download" data-id="${id}" data-backup="${esc(item.id)}" title="Download .zip archive">${icon('download')}.zip</button>
          <button type="button" class="button small" data-action="ops-restore" data-id="${id}" data-backup="${esc(item.id)}" ${busy || recovery ? 'disabled' : ''}>Restore</button>
          <button type="button" class="button small danger" data-action="ops-backup-delete" data-id="${id}" data-backup="${esc(item.id)}" ${busy ? 'disabled' : ''}>Delete</button>
        </div>
      </div>`).join('');
    const headerExtra = `<div class="bento-backup-head-actions">
      <span class="backup-schedule-pill ${missingPaths ? 'is-error' : intervalHours > 0 ? 'is-active' : ''}">${esc(scheduleLabel)}</span>
      ${paths.length ? `<button type="button" class="button small primary" data-action="ops-backup" data-id="${id}" ${busy || recovery ? 'disabled' : ''} title="Create a backup now">Back up now</button>` : `<button type="button" class="button small primary" data-action="ops-backup-config" data-id="${id}" ${busy ? 'disabled' : ''}>Set up backups</button>`}
      ${paths.length ? `<button type="button" class="button small" data-action="ops-backup-config" data-id="${id}" ${busy ? 'disabled' : ''}>Backup settings</button>` : ''}
      ${summary.count > 0 ? `<button type="button" class="button small" data-action="ops-backups" data-id="${id}">All backups (${summary.count})</button>` : ''}
    </div>`;
    const body = `${missingBanner}${taskBanner}<div class="bento-backups-grid">
      <div class="bento-backups-chart-col">
        <div class="backup-storage-kpis">
          <div><span>Backup storage</span><strong>${bytes(totalBackupBytes)}</strong><small>${summary.count ? `${summary.count} stored · keeps newest ${keep}` : `Keeps newest ${keep}`}</small></div>
          <div><span>Latest backup</span><strong>${latest && known(latest.bytes) ? bytes(latest.bytes) : summary.count ? `${summary.count} saved` : '—'}</strong><small>${latest ? esc(new Date(latest.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })) : summary.count ? 'Open All backups to see them' : 'No backups yet'}</small></div>
          <div><span>Relative size</span><strong>${esc(compareLabel)}</strong><small>${known(s.storage?.volume?.free) ? `${bytes(s.storage.volume.free)} free on drive` : 'Drive stats pending'}</small></div>
        </div>
        ${combinedBytes > 0 ? `<div class="backup-split-bar" aria-label="Project vs backup storage">
          <svg class="bento-bar" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
            <rect class="bar-track" width="100" height="10" rx="5"/>
            <rect class="bar-project" width="${clamp(projectPct).toFixed(1)}" height="10" rx="5"/>
            ${totalBackupBytes > 0 ? `<rect class="bar-backups" x="${clamp(projectPct).toFixed(1)}" width="${Math.max(2, clamp(backupPct)).toFixed(1)}" height="10" rx="5"/>` : ''}
          </svg>
          <div class="bento-bar-legend backup-split-legend">
            <span><i class="swatch-project"></i>Project files · ${bytes(projectBytes)}</span>
            ${totalBackupBytes > 0 ? `<span><i class="swatch-backups"></i>Backups · ${bytes(totalBackupBytes)}</span>` : '<span class="backup-split-empty">No backups stored yet</span>'}
          </div>
        </div>` : ''}
        <div class="backup-chart-wrap">${backupStorageChart(items, s.name)}</div>
      </div>
      <div class="bento-backups-manage-col">
        <div class="bento-backups-subhead"><strong>Backed up folders</strong><span class="fine-print">${paths.length ? `${paths.length} configured` : 'None yet'}</span></div>
        ${pathChips}
        <div class="bento-backups-subhead"><strong>Recent backups</strong>${summary.count > 4 ? `<button type="button" class="text-button" data-action="ops-backups" data-id="${id}">View all ${summary.count}</button>` : `<span class="fine-print">${summary.count ? `${summary.count} saved` : 'None saved'}</span>`}</div>
        ${recentRows ? `<div class="bento-backup-list">${recentRows}</div>` : '<p class="bento-muted">Your latest backups will appear here.</p>'}
      </div>
    </div>`;
    return tile('bento-backups', 'Backups & storage', body, headerExtra, 'shield');
  }
  function updatesTile(s) {
    if (s.self) return tile('bento-updates','Updates',`${window.HavenOperationsUI.commitInfo(s)}${window.HavenSelfUI.updateStatus()}`,'','restart');
    const id = esc(s.id), game = isGame(s), deploy = s.automation?.deploy || {};
    const info = window.HavenOperationsUI.updateStatus(s,'parts') || null;
    const busy = info && (info.working || info.active), attention = info && (info.failed || info.setup);
    const pill = attention ? ['is-error', info.setup ? 'Setup needed' : 'Needs attention'] : busy ? ['is-working', 'Updating'] : info?.pending ? ['is-working', 'Applying settings'] : game ? (s.automation?.maintenance?.updateHours ? ['is-active', 'Scheduled'] : ['', 'Manual']) : deploy.enabled ? ['is-active', `Automatic · every ${deploy.intervalMinutes || 10} min`] : ['', deploy.repository ? 'Manual' : 'Not connected'];
    const head = `<div class="bento-backup-head-actions bento-update-head-actions"><span class="backup-schedule-pill update-mode-pill ${pill[0]}">${esc(pill[1])}</span>${window.HavenOperationsUI.updateNowButton(s)}<button type="button" class="button small" data-action="ops-updates" data-id="${id}" aria-label="Update settings for ${esc(s.name)}">Update settings</button></div>`;
    if (game) {
      const note = info?.html || `<p class="update-line">${icon('info')}<span>Game updates and world backups run on the maintenance schedule.</span></p>`;
      return tile('bento-updates bento-updates-v2', 'Updates', note, head, 'restart');
    }
    const release = state.operations?.deployments?.[s.id];
    const version = s.codeVersion?.commit ? s.codeVersion : release?.sha ? { commit: release.sha, committedAt: release.committedAt } : null;
    const valid = /^[a-f0-9]{40}(?:[a-f0-9]{24})?$/i.test(version?.commit || '');
    const committed = valid ? Date.parse(version.committedAt) : NaN;
    const repo = String(deploy.repository || '').replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\.git$/i, '');
    const nextValue = info?.next ? info.next.replace(/^(First check within|Next check in|Automatic retry in)\s*/i, '') || info.next : deploy.enabled ? 'Soon' : 'Off';
    const nextNote = info?.when || (info?.next?.startsWith('First') ? 'First check pending' : deploy.enabled ? 'Not checked yet' : 'Automatic updates off');
    const kpis = `<div class="backup-storage-kpis update-kpis">
      <div title="${valid ? esc(version.commit) : ''}"><span>Version</span><strong>${valid ? `<code>${esc(version.commit.slice(0, 7))}</code>` : 'Not detected'}</strong><small>${valid ? Number.isFinite(committed) ? `Committed ${esc(duration(Math.max(0, (Date.now() - committed) / 1000)))} ago` : 'Commit date unknown' : 'Shown after the first update'}</small></div>
      <div title="${esc(deploy.repository || '')}"><span>Source</span><strong>${repo ? esc(deploy.branch || 'main') : '—'}</strong><small>${repo ? esc(repo) : 'No repository connected'}</small></div>
      <div><span>Next check</span><strong>${esc(nextValue)}</strong><small>${esc(nextNote)}</small></div>
    </div>`;
    const detail = info && (busy || attention || info.pending) ? info.html : `<p class="update-line ${deploy.enabled ? 'is-on' : ''}">${icon(deploy.enabled ? 'shield' : 'info')}<span>${esc(info?.message || (repo ? 'Automatic updates are off. Use Update now to install the newest commit.' : 'Connect a GitHub repository to install new commits automatically.'))}</span></p>`;
    return tile('bento-updates bento-updates-v2', 'Updates', `${kpis}${detail}`, head, 'restart');
  }
  function behaviorTile(s) {
    return tile('bento-behavior','Startup & updates',s.self ? window.HavenSelfUI.behavior(s) : window.HavenDashboardUI.controls(s),s.self ? `<button class="text-button" data-haven-updates>Update settings ${icon('chevron')}</button>` : '<span class="bento-chip">Saves instantly</span>','settings');
  }
  function shortcut(attrs, glyph, title, text, danger = false) {
    return `<button class="bento-shortcut ${danger ? 'danger' : ''}" ${attrs}><span class="bento-shortcut-icon">${icon(glyph)}</span><span><strong>${title}</strong><small>${text}</small></span>${icon('chevron')}</button>`;
  }
  function settingsTile(s) {
    const id = esc(s.id), game = isGame(s);
    const items = s.self ? [
      shortcut('data-haven-settings','shield','Access settings','Remote access and allowed emails'),
      shortcut('data-haven-tunnel','cloud','Domain & tunnel','Publish Stuurhut through Cloudflare'),
      shortcut('data-page="settings" data-settings-section="startup"','settings','Startup settings','Windows service and sign-in startup'),
      shortcut('data-haven-updates','restart','Stuurhut updates','Branch, interval and update checks'),
    ] : [
      shortcut(`data-action="edit" data-id="${id}"`,'settings','Startup settings','Command, folder, port and environment'),
      shortcut(`data-action="ops-config" data-id="${id}"`,'shield','Updates & backups',game ? 'World backups and maintenance' : 'Repository, data and schedule'),
      shortcut(`data-action="config-files" data-id="${id}"`,'folder','Config files',game ? 'server.properties, YAML & TOML' : 'Environment & app config files'),
      ...(s.type === 'minecraft' ? [shortcut(`data-action="jvm-settings" data-id="${id}"`,'memory','JVM & Java','Heap RAM, Java version & Aikar flags')] : []),
      shortcut(`data-action="logs" data-id="${id}"`,'terminal','Logs',game ? 'Live output and server commands' : 'Live output and log download'),
      shortcut(`data-action="delete-service" data-id="${id}"`,'close','Remove from Stuurhut','Files and data stay on disk',true),
    ];
    return tile('bento-settings','Settings',`<div class="bento-shortcuts">${items.join('')}</div>`,'','settings');
  }
  function hero(s, back) {
    const self = !!s.self, game = isGame(s), motd = motdText(s);
    const address = s.type === 'bot' ? '<span class="muted address-text">Outbound connection, no public address needed</span>' : game ? window.HavenGameDomains.connection(s) : s.domain ? `<a class="domain-link" href="https://${esc(s.domain)}" target="_blank" rel="noopener noreferrer">${esc(s.domain)} ${icon('arrow')}</a>` : `<span class="muted address-text">${self ? 'No remote address connected' : 'No public address connected'}</span>`;
    const domainButton = s.type === 'bot' ? '' : `<button class="text-button" type="button" data-project-domain-link="${esc(s.id)}" aria-label="${s.domain ? 'Change' : 'Link'} domain for ${esc(s.name)}">${s.domain ? 'Change domain' : 'Link domain'}</button>`;
    return `<section class="bento-tile bento-hero ${s.type === 'bot' ? 'bot-tile' : game ? 'game-tile' : 'website-tile'} ${self ? 'haven-self-card' : ''}" aria-label="${esc(s.name)} overview">
      <button type="button" class="icon-button hero-back" data-page="${back}" aria-label="Back to ${esc(titles[back])}" title="Back to ${esc(titles[back])}">${icon('chevron','flip')}</button>
      <div class="bento-hero-top">${iconFor(s, true)}<div class="bento-hero-title"><div class="eyebrow">${self ? 'BUILT-IN MANAGER' : s.type === 'bot' ? 'BOT' : game ? 'GAME SERVER' : 'WEBSITE'}</div><h1 title="${esc(s.name)}">${esc(s.name).replace(/([_.-])(?=.)/g, '$1<wbr>')}</h1>${motd ? `<div class="hero-motd">${motdHTML(motd)}</div>` : ''}${metaStrip(s)}</div>${badge(s)}</div>
      <div class="project-address bento-address" data-project-address="${esc(s.id)}"><span class="field-caption">${self ? 'Manager address' : s.type === 'bot' ? 'Connection' : game ? 'Game connection' : 'Public address'}</span>${address}${domainButton}</div>
      <div class="bento-hero-actions project-actions">${self ? window.HavenSelfUI.actionButtons() : actions(s)}${window.HavenAdminTools?.heroButton?.(s) || ''}${helpButton()}</div>
    </section>`;
  }
  function render() {
    const s = find(currentId);
    if (!s) { page = listPages.includes(origin) ? origin : 'overview'; return window.render(); }
    const restoreFocus = preserveMainFocus(), self = !!s.self;
    $('#breadcrumb').textContent = s.name; document.title = `${s.name} · Stuurhut`;
    const back = listPages.includes(origin) ? origin : 'overview';
    const problems = alerts(s);
    const tabs = [['overview','Overview'],['maintenance',self ? 'Updates' : 'Updates &amp; backups'],['settings','Settings']];
    if (!tabs.some(([key]) => key === projectTab)) projectTab = 'overview';
    const ports = tile('bento-ports','Addresses & ports',window.HavenProjectPorts.card(s, s.type !== 'bot' && !isGame(s) && window.HavenPublishingUI?.status ? window.HavenPublishingUI.status(s) : ''),'','network');
    const content = projectTab === 'maintenance' ? `${updatesTile(s)}${self ? '' : backupsTile(s)}`
      : projectTab === 'settings' ? `${behaviorTile(s)}${settingsTile(s)}`
      : `${self ? accessTile(s) : healthTile(s)}${self ? ports : consoleTile(s)}${metrics(s)}${historyTile(s)}${self ? '' : ports}`;
    patchHTML($('#main'), `<div class="project-page" data-project-page="${esc(s.id)}">
      ${state.telemetryError ? `<div class="notice warning">${esc(state.telemetryError)}</div>` : ''}
      <article class="project-card project-detail ${activityClass(s)}" aria-label="${esc(s.name)}">
      ${hero(s,back)}
      ${activityPanel(s)}${window.HavenAdminTools?.projectNotice?.(s) || ''}${problems.map(text => `<p class="notice warning">${esc(text)}</p>`).join('')}${s.state === 'external' ? `<p class="notice warning">${esc(unmanagedMessage(s))}</p>` : ''}
      <nav class="page-tabs project-tabs" aria-label="Project sections">${tabs.map(([key,label]) => `<button type="button" class="page-tab${key === projectTab ? ' active' : ''}" data-project-tab="${key}" ${key === projectTab ? 'aria-current="page"' : ''}>${label}</button>`).join('')}</nav>
      <div class="bento bento-tabbed tab-${projectTab} ${self ? 'bento-self' : ''}">${content}
      </div></article></div>`);
    restoreFocus();
    if (!self && projectTab === 'overview') loadLogs(s.id);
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
        const lines = logTail(entry);
        const html = lines ? formatLines(lines) : esc(entry.error || 'No output yet.');
        if (holder.innerHTML !== html) {
          const atBottom = holder.scrollHeight - holder.scrollTop - holder.clientHeight < 24;
          holder.innerHTML = html;
          if (atBottom) holder.scrollTop = holder.scrollHeight;
        }
      }
    }
  }
  // Back from a project returns to the same spot in the list, with focus on that card.
  let spot = null;
  function restore(to) {
    const here = spot; spot = null;
    if (!here || here.page !== to) return false;
    const shell = document.querySelector('.main-shell'); if (shell) shell.scrollTop = here.scroll; window.scrollTo(0, here.y);
    document.querySelector(`#main [data-card-id="${CSS.escape(here.id)}"] .row-name`)?.focus({ preventScroll:true });
    return true;
  }
  function open(id) {
    if (!find(id)) return;
    if (listPages.includes(page)) spot = { page, id, scroll:document.querySelector('.main-shell')?.scrollTop || 0, y:window.scrollY };
    origin = listPages.includes(page) ? page : origin;
    currentId = id; page = 'project'; query = ''; chartMetric = 'cpu'; projectTab = 'overview';
    window.render(); const shell=document.querySelector('.main-shell'); if (shell) shell.scrollTop=0; window.scrollTo(0,0);
    $('#main').focus({preventScroll:true});
  }
  document.addEventListener('click',event => {
    const opener = event.target.closest('[data-open-project]');
    if (opener) { event.preventDefault(); return open(opener.dataset.openProject); }
    const players = event.target.closest('[data-row-players]');
    if (players) return showPlayers(players.dataset.rowPlayers);
    const kickButton = event.target.closest('[data-kick-player]');
    if (kickButton) return kickPlayer(kickButton);
    const pin = event.target.closest('[data-pin-project]');
    if (pin) return togglePin(pin.dataset.pinProject);
    const sortHead = event.target.closest('[data-sort-by]');
    if (sortHead) {
      const key = sortHead.dataset.sortBy;
      setPref('sort', sortBy() === key ? 'default' : key); window.render();
      return document.querySelector(`#main [data-sort-by="${key}"]`)?.focus({ preventScroll:true });
    }
    const layout = event.target.closest('[data-list-view]');
    if (layout) { if (layout.dataset.listView !== view()) { setPref('view', layout.dataset.listView); window.render(); } return; }
    const copy = event.target.closest('[data-row-copy]');
    if (copy) { navigator.clipboard?.writeText(copy.dataset.rowCopy).then(() => toast('Address copied.'), () => toast('Could not copy the address.', true)); return; }
    const ports = event.target.closest('[data-row-ports]');
    if (ports) {
      const id = ports.dataset.rowPorts, box = ports.closest('.row-address'), s = find(id);
      if (openPorts.has(id)) openPorts.delete(id); else openPorts.add(id);
      if (box && s) { box.classList.toggle('show-ports', openPorts.has(id)); box.innerHTML = rowAddress(s); box.querySelector('[data-row-ports]')?.focus(); }
      return;
    }
    const metric = event.target.closest('[data-project-chart]');
    if (metric && metric.dataset.projectChart !== chartMetric) { chartMetric = metric.dataset.projectChart; render(); }
    const tab = event.target.closest('[data-project-tab]');
    if (tab && tab.dataset.projectTab !== projectTab) { projectTab = tab.dataset.projectTab; render(); return; }
    // Clicking empty row space opens the project; controls inside the row keep their own behavior.
    // The gap between the buttons and around them is not a click target (no accidental project page).
    const shell = event.target.closest('.project-row, .project-trow');
    if (shell && !event.target.closest('button,a,input,select,label,summary,details,code,.row-detail,.row-actions,[role="button"]')) shell.querySelector('[data-open-project]')?.click();
  });
  document.addEventListener('keydown', event => {
    const players = (event.key === 'Enter' || event.key === ' ') && event.target.closest?.('[data-row-players]');
    if (players) { event.preventDefault(); showPlayers(players.dataset.rowPlayers); }
  });
  document.addEventListener('change', event => {
    if (event.target.id !== 'project-sort') return;
    setPref('sort', event.target.value); window.render();
  });
  return { list, render, open, restore, current:() => currentId, arrange, listTools, portList, pinned:id => pins.has(id) };
})();

