// Stuurhut motion: small animations that react to what happens on the server.
// The logo steers now and then and keeps turning while something starts or stops; a project that comes online glows green,
// one that goes down shakes; cards glide to their new place after sorting or pinning; players joining float a "+1";
// the bell rings when a new problem appears; copy and refresh buttons answer a click.
// A number that changes counts from its old value to the new one instead of jumping.
// Everything here uses the Web Animations API, so the DOM patching of the app never resets or repeats it.
// Nothing moves when the system asks for reduced motion.
(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reduced.matches;
  const ease = 'cubic-bezier(.2,.8,.2,1)';

  /* ---------- Logo: the ship's wheel ---------- */
  const brand = document.querySelector('.brand'), wheel = brand?.querySelector('.bm-wheel');
  let spinning = null;
  function spin(turns = 1, ms = 1100) {
    if (!wheel || still() || brand.classList.contains('is-busy') || spinning?.playState === 'running') return;
    const end = turns * 360;
    spinning = wheel.animate([{ transform:'rotate(0deg)' }, { transform:`rotate(${end + 16}deg)`, offset:.78 }, { transform:`rotate(${end - 4}deg)`, offset:.9 }, { transform:`rotate(${end}deg)` }], { duration:ms, easing:'cubic-bezier(.35,.6,.25,1)' });
  }
  brand?.addEventListener('mouseenter', () => spin(1, 1000));
  function brandState() {
    if (!brand) return;
    let busy = !!document.querySelector('#main .row-edge.tone-busy');
    try { busy = busy || !!state?.services?.some(s => projectActivity(s)?.active); } catch {}
    brand.classList.toggle('is-busy', busy);
  }

  /* ---------- Bell: rings when a new problem appears; the wheel turns once when everything is fine again ---------- */
  let lastUrgent = null;
  function ring() {
    if (still()) return;
    document.querySelectorAll('[data-adm-bell] > .icon').forEach(icon => icon.animate([
      { transform:'rotate(0)' }, { transform:'rotate(16deg)' }, { transform:'rotate(-14deg)' }, { transform:'rotate(10deg)' },
      { transform:'rotate(-7deg)' }, { transform:'rotate(3deg)' }, { transform:'rotate(0)' }], { duration:950, easing:'ease-in-out' }));
  }
  function bellCheck() {
    const count = document.querySelector('.adm-bell-count');
    if (!count) return;
    const n = count.classList.contains('is-urgent') && !count.hidden ? parseInt(count.textContent, 10) || 0 : 0;
    if (lastUrgent === null) { if (n) setTimeout(ring, 900); }
    else if (n > lastUrgent) ring();
    else if (lastUrgent > 0 && n === 0) spin(1, 1400);
    lastUrgent = n;
  }

  /* ---------- Players: "+1" floats up when someone joins, the number pops ---------- */
  const players = new Map();
  function float(target, text, tone) {
    // Measure the text itself, not the (full-width) element, so the "+1" sits right next to the number.
    const range = document.createRange(); range.selectNodeContents(target);
    const r = range.getBoundingClientRect();
    if (!r.width || r.bottom < 0 || r.top > innerHeight) return;
    const el = document.createElement('span');
    el.className = `motion-float is-${tone}`; el.textContent = text; el.setAttribute('aria-hidden', 'true');
    el.style.left = `${r.right + 4}px`; el.style.top = `${r.top - 2}px`;
    document.body.append(el);
    el.animate([{ opacity:0, transform:'translateY(6px) scale(.8)' }, { opacity:1, transform:'translateY(-4px) scale(1)', offset:.25 }, { opacity:0, transform:'translateY(-22px) scale(1)' }], { duration:1500, easing:'ease-out' }).finished.finally(() => el.remove());
  }
  function playersCheck() {
    for (const tile of document.querySelectorAll('#main .row-metric[data-stat="players"]')) {
      const id = tile.closest('[data-card-id]')?.dataset.cardId, value = tile.querySelector(':scope > strong');
      if (!id || !value) continue;
      const n = parseInt(value.textContent, 10);
      if (!Number.isFinite(n)) { players.delete(id); continue; }
      const was = players.get(id); players.set(id, n);
      if (was === undefined || was === n || still()) continue;
      value.animate([{ transform:'scale(1)' }, { transform:'scale(1.18)', offset:.3 }, { transform:'scale(1)' }], { duration:480, easing:ease });
      float(value, n > was ? `+${n - was}` : `−${was - n}`, n > was ? 'up' : 'down');
    }
  }

  /* ---------- State changes: online glows, down shakes, warning pulses, offline dims ---------- */
  const tones = new Map(), rgb = { ok:'34,197,94', bad:'239,68,68', warn:'245,165,36' };
  const halo = (c, a, inset) => `inset ${inset}px 0 30px -12px rgba(${c},${a}), 0 0 0 1px rgba(${c},${a})`;
  function react(card, edge, tone) {
    const c = rgb[tone];
    if (c) card.animate([{ boxShadow:halo(c, 0, 0) }, { boxShadow:halo(c, tone === 'ok' ? .55 : .45, 6), offset:.22 }, { boxShadow:halo(c, 0, 0) }], { duration:tone === 'ok' ? 1700 : 1300, easing:'ease-out' });
    if (tone === 'ok') edge.animate([{ width:'3px', filter:'brightness(1)' }, { width:'7px', filter:'brightness(1.8)', offset:.2 }, { width:'3px', filter:'brightness(1)' }], { duration:1100, easing:ease });
    if (tone === 'bad') card.animate([{ translate:'0' }, { translate:'-5px' }, { translate:'5px' }, { translate:'-3px' }, { translate:'2px' }, { translate:'0' }], { duration:460, easing:'ease-in-out' });
    if (tone === 'off') card.animate([{ filter:'none' }, { filter:'saturate(.2) brightness(.8)', offset:.35 }, { filter:'none' }], { duration:900, easing:'ease-out' });
  }
  function toneCheck() {
    for (const edge of document.querySelectorAll('#main .row-edge')) {
      const card = edge.parentElement, id = card?.dataset.cardId;
      if (!id) continue;
      const key = (card.classList.contains('project-trow') ? 't:' : 'c:') + id, tone = edge.className.match(/tone-(\w+)/)?.[1] || 'off';
      const was = tones.get(key); tones.set(key, tone);
      if (was && was !== tone && tone !== 'busy' && !still()) react(card, edge, tone);
    }
  }

  /* ---------- Reordering: after sorting or pinning, cards glide from their old place to the new one ---------- */
  const places = new WeakMap();
  function flipCheck() {
    for (const list of document.querySelectorAll('#main .row-list')) {
      const items = [...list.querySelectorAll('.project-row[data-card-id], .project-trow[data-card-id]')];
      const pos = new Map(items.map(el => [el.dataset.cardId, { x:el.offsetLeft, y:el.offsetTop, el }]));
      const order = items.map(el => el.dataset.cardId).join('|'), prev = places.get(list);
      places.set(list, { order, pos });
      if (!prev || prev.order === order || still() || prev.pos.size !== pos.size || ![...pos.keys()].every(k => prev.pos.has(k))) continue;
      for (const [id, p] of pos) {
        const o = prev.pos.get(id), dx = o.x - p.x, dy = o.y - p.y;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
        p.el.animate([{ transform:`translate(${dx}px,${dy}px)`, zIndex:2 }, { transform:'none', zIndex:2 }], { duration:560, easing:ease });
      }
    }
  }

  /* ---------- Page enter: the uptime bars fill in from left to right ---------- */
  function enterEffects() {
    if (still()) return;
    document.querySelectorAll('#main .uptime-row').forEach((row, r) => {
      if (r > 30) return;
      row.querySelectorAll('.uptime-bar').forEach((bar, i) => bar.animate([{ transform:'scaleY(.15)', opacity:.2 }, { transform:'none', opacity:1 }], { duration:420, delay:r * 35 + i * 9, easing:ease, fill:'backwards' }));
    });
  }

  /* ---------- Buttons answer a click: copy pops, refresh and restart turn ---------- */
  document.addEventListener('click', event => {
    if (still()) return;
    const copy = event.target.closest('[data-row-copy],[data-game-copy],.row-address-copy,[data-action*="copy"]');
    if (copy) copy.querySelector('.icon')?.animate([{ transform:'scale(1)' }, { transform:'scale(.6) rotate(-14deg)', offset:.3 }, { transform:'scale(1.25)', offset:.65 }, { transform:'scale(1)' }], { duration:460, easing:ease });
    const turn = event.target.closest('button');
    if (turn && !turn.disabled && /refresh|reload|restart|check now/i.test(`${turn.dataset.action || ''} ${turn.textContent}`)) turn.querySelector('.icon')?.animate([{ transform:'rotate(0)' }, { transform:'rotate(360deg)' }], { duration:750, easing:ease });
  }, true);

  /* ---------- Numbers: a value that changes counts from the old number to the new one ---------- */
  // app.js writes a new value straight into the existing text node. That write is caught here and played back as a
  // short count. While counting, the text carries an invisible mark, so it never equals a real value and the next
  // update from the app always comes through; the last frame writes exactly the text the app asked for.
  const MARK = '⁠', COUNT_MS = 450, rolls = new Map();
  const COUNT_SKIP = 'svg,pre,code,samp,kbd,time,textarea,[contenteditable],.row-console,.log-line,[class*="console-output"],.row-metric[data-stat="players"],[data-no-count]';
  const COUNT_IN = '#main,.sidebar,.topbar,#modal';
  const numberRe = /^(\s*)([^\p{L}\d]*)(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:[.,]\d+)?)(\D{0,14}?)(\s*)$/u;
  function readNumber(text) {
    const m = numberRe.exec(text);
    if (!m || /^0\d/.test(m[3])) return null;
    const raw = m[3], grouped = /^\d{1,3}(,\d{3})+/.test(raw), comma = !grouped && raw.includes(',');
    const value = parseFloat(grouped ? raw.replace(/,/g, '') : raw.replace(',', '.'));
    if (!Number.isFinite(value)) return null;
    return { value, grouped, comma, decimals:(raw.split(grouped ? '.' : /[.,]/)[1] || '').length, head:m[1] + m[2], tail:m[4] + m[5] };
  }
  function showNumber(value, as) {
    let text = value.toFixed(as.decimals);
    if (as.grouped) { const [whole, rest] = text.split('.'); text = whole.replace(/\B(?=(\d{3})+$)/g, ',') + (rest ? '.' + rest : ''); }
    if (as.comma) text = text.replace('.', ',');
    return as.head + text + as.tail + MARK;
  }
  function put(roll, text) { if (roll.node.nodeValue !== text) { roll.shown = text; roll.node.nodeValue = text; } }
  let counting = false;
  function count(now) {
    let live = false;
    for (const roll of rolls.values()) {
      if (roll.done) continue;
      if (!roll.node.isConnected) { rolls.delete(roll.node); continue; }
      const k = Math.max(0, Math.min(1, (now - roll.start) / COUNT_MS));
      if (k >= 1) { roll.value = roll.to.value; roll.done = true; put(roll, roll.text); continue; }
      roll.value = roll.from + (roll.to.value - roll.from) * (1 - Math.pow(1 - k, 3));
      put(roll, showNumber(roll.value, roll.to)); live = true;
    }
    if (live) requestAnimationFrame(count); else counting = false;
  }
  function settle() { for (const roll of rolls.values()) if (!roll.done) { roll.value = roll.to.value; roll.done = true; if (roll.node.isConnected) put(roll, roll.text); } }
  function onText(records) {
    const seen = new Set();
    for (const record of records) {
      const node = record.target;
      if (node.nodeType !== 3 || seen.has(node)) continue;
      seen.add(node);
      const text = node.nodeValue, roll = rolls.get(node);
      if (roll && text === roll.shown) { if (roll.done) rolls.delete(node); continue; } // our own frame
      if (roll) rolls.delete(node);
      const el = node.parentElement;
      if (!el || still() || document.hidden || el.closest(COUNT_SKIP) || !el.closest(COUNT_IN)) continue;
      const to = readNumber(text), was = roll ? roll.to : readNumber((record.oldValue || '').replace(MARK, ''));
      if (!to || !was || was.head !== to.head || was.tail !== to.tail) continue;
      const from = roll ? roll.value : was.value;
      if (from === to.value) continue;
      const next = { node, from, to, value:from, text, shown:text, done:false, start:performance.now() };
      rolls.set(node, next);
      put(next, showNumber(from, to)); // keep showing the old number until the count starts, so the new one does not flash first
      if (!counting) { counting = true; requestAnimationFrame(count); }
    }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) settle(); });
  reduced.addEventListener?.('change', settle);

  /* ---------- Wiring ---------- */
  let route = location.hash;
  function onChange(records = []) {
    const main = document.getElementById('main');
    if (!main) return;
    // Frames of a counting number are not a change in the page: skip the card checks for those.
    if (records.length && records.every(r => r.type === 'characterData' && rolls.has(r.target))) return;
    // Another page: forget what the last one showed, so nothing "changes" by just navigating.
    if (location.hash !== route) { route = location.hash; players.clear(); tones.clear(); }
    // app.js re-adds .page-enter in one go when pages follow each other quickly, so look for the moment it was added, not for the class alone.
    if (main.classList.contains('page-enter') && records.some(r => r.target === main && r.attributeName === 'class' && !/(^|\s)page-enter(\s|$)/.test(r.oldValue || ''))) enterEffects();
    flipCheck(); toneCheck(); playersCheck();
  }
  function start() {
    const main = document.getElementById('main');
    if (!main) return;
    new MutationObserver(onChange).observe(main, { subtree:true, childList:true, attributes:true, attributeOldValue:true, characterData:true, attributeFilter:['class', 'data-card-id'] });
    onChange();
    new MutationObserver(onText).observe(document.body, { subtree:true, characterData:true, characterDataOldValue:true });
    // Card changes (states, players, order) arrive through the observer; the logo and the bell sit outside #main.
    setInterval(() => { brandState(); bellCheck(); }, 1000);
    brandState(); bellCheck();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
