/* global state, api, esc, $, toast, render, confirmDialog, closeModal */
window.HavenPushUI = (() => {
  const PUSH_TOGGLES = [
    ['serviceCrashed', 'Project crashed or failed to start', 'When a project exits unexpectedly, fails to start or restart, or stops responding.'],
    ['serviceStopped', 'Project stopped', 'When a running project stops or is shut down.'],
    ['serviceUpdated', 'Project updated', 'When a project installs a new Git commit or game update.'],
    ['havenUpdated', 'Stuurhut updated', 'When Stuurhut updates itself to a newer commit.'],
    ['havenCrashed', 'Stuurhut crashed', 'When Stuurhut crashes or recovers from an unexpected stop.'],
    ['havenStopped', 'Stuurhut turned off or restarted', 'When Stuurhut shuts down or restarts.'],
    ['alerts', 'Backup failures & resource alerts', 'When a backup or restore fails, or CPU, memory or disk usage runs high.'],
  ];

  let localSubEndpoint = '';
  let localSubId = '';
  // The server id of this browser's subscription, kept with its endpoint so a reload still knows which device it is.
  const DEVICE_KEY = 'haven-push-device';
  const rememberDevice = (id, endpoint) => { try { if (id && endpoint) localStorage.setItem(DEVICE_KEY, JSON.stringify({ id, endpoint })); else localStorage.removeItem(DEVICE_KEY); } catch { /* Storage can be unavailable; the device then shows as not enabled after a reload. */ } };
  const rememberedId = endpoint => { try { const saved = JSON.parse(localStorage.getItem(DEVICE_KEY) || 'null'); return saved?.endpoint === endpoint ? saved.id || '' : ''; } catch { return ''; } };
  let checkedOnce = false;
  let subscriptionSynced = false;
  let recentSeeded = false;
  const seenRecentIds = new Set();
  const FOREGROUND_MAX_AGE_MS = 120000;

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(base64);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  function browserSupport() {
    const hasNotification = typeof window !== 'undefined' && 'Notification' in window;
    const secure = typeof window !== 'undefined' && !!window.isSecureContext;
    const hasSw = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
    const hasPush = typeof window !== 'undefined' && 'PushManager' in window;
    const isIOS = typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent || '');
    const standalone = typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator?.standalone === true);
    return {
      supported: secure && hasSw && hasPush && hasNotification,
      secure,
      permission: hasNotification ? Notification.permission : 'unsupported',
      needsHomeScreen: isIOS && !standalone && !(hasSw && hasPush),
    };
  }

  async function syncLocalSubscription() {
    const sup = browserSupport();
    try {
      if (!sup.supported || sup.permission !== 'granted') {
        localSubEndpoint = '';
        localSubId = '';
        return null;
      }
      const reg = await navigator.serviceWorker.getRegistration('/');
      if (!reg) { localSubEndpoint = ''; localSubId = ''; return null; }
      const sub = await reg.pushManager.getSubscription();
      localSubEndpoint = sub?.endpoint || '';
      if (!localSubEndpoint) { localSubId = ''; return null; }
      localSubId = rememberedId(localSubEndpoint);
      return sub;
    } catch {
      return null;
    } finally {
      subscriptionSynced = true;
    }
  }

  async function enableOnThisDevice() {
    const sup = browserSupport();
    if (!sup.secure) {
      throw new Error('Push notifications need HTTPS (such as your Stuurhut domain) or localhost.');
    }
    if (sup.needsHomeScreen) {
      throw new Error('On iPhone or iPad, tap Share and choose "Add to Home Screen", then open Stuurhut from your Home Screen to enable push notifications.');
    }
    if (!sup.supported) {
      throw new Error('This browser does not support Web Push notifications.');
    }
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      throw new Error('Allow notifications in your browser settings to receive alerts on this device.');
    }
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;
    const { publicKey } = await api('/push/vapid-public-key');
    if (!publicKey) throw new Error('Server VAPID key could not be loaded.');

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }
    const saved = await api('/push/subscribe', 'POST', {
      subscription: sub.toJSON ? sub.toJSON() : sub,
    });
    localSubEndpoint = sub.endpoint || '';
    localSubId = saved.id || '';
    rememberDevice(localSubId, localSubEndpoint);
    await window.refresh();
    render();
    return saved;
  }

  async function disableOnThisDevice() {
    try {
      const reg = await navigator.serviceWorker?.getRegistration('/');
      const sub = await reg?.pushManager?.getSubscription();
      if (sub) {
        const endpoint = sub.endpoint;
        await sub.unsubscribe().catch(() => {});
        await api('/push/unsubscribe', 'POST', { endpoint });
      } else if (localSubId || localSubEndpoint) {
        await api('/push/unsubscribe', 'POST', { id: localSubId, endpoint: localSubEndpoint });
      }
    } finally {
      localSubEndpoint = '';
      localSubId = '';
      rememberDevice('', '');
      await window.refresh();
      render();
    }
  }

  function deviceSubscribedInState() {
    if (!localSubEndpoint) return false;
    const devices = state.pushNotifications?.devices || [];
    return devices.some(d => (localSubId && d.id === localSubId) || (d.endpoint && d.endpoint === localSubEndpoint));
  }

  function checkForegroundFallback() {
    const recent = state.pushNotifications?.recent || [];
    if (!recentSeeded) {
      for (const item of recent) if (item?.id) seenRecentIds.add(item.id);
      recentSeeded = true;
      return;
    }
    if (!subscriptionSynced) return;
    const now = state.build?.serverTime || Date.now();
    for (const item of recent) {
      if (!item?.id || seenRecentIds.has(item.id)) continue;
      seenRecentIds.add(item.id);
      if (deviceSubscribedInState()) continue;
      if (Number.isFinite(item.at) && now - item.at > FOREGROUND_MAX_AGE_MS) continue;
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(item.title || 'Stuurhut Server Manager', {
            body: item.body || '',
            icon: '/icon.svg',
            tag: item.tag || item.id,
          });
        } catch { /* Mobile browsers require ServiceWorkerRegistration.showNotification */ }
      }
    }
  }

  function renderSettingsPanel() {
    if (!checkedOnce) {
      checkedOnce = true;
      syncLocalSubscription().then(sub => { if (sub && $('#settings-notifications') && !$('#settings-notifications').hidden) render(); });
    }
    const push = state.pushNotifications || { enabled: false, subscriptionCount: 0, devices: [], preferences: {} };
    const prefs = push.preferences || {};
    const sup = browserSupport();
    const activeHere = deviceSubscribedInState();
    const statusLabel = activeHere
      ? 'Active on this device'
      : sup.permission === 'denied'
        ? 'Blocked in browser'
        : push.subscriptionCount > 0
          ? `${push.subscriptionCount} device${push.subscriptionCount === 1 ? '' : 's'} subscribed`
          : 'Not enabled yet';

    const contextNotice = !sup.secure
      ? `<div class="notice warning"><strong>Open Stuurhut over HTTPS</strong><p>Browsers only allow push notifications on <code>https://</code> addresses (such as your Stuurhut domain) or <code>localhost</code>.</p></div>`
      : sup.needsHomeScreen
        ? `<div class="notice"><strong>On iPhone and iPad</strong><p>Tap <strong>Share &rarr; Add to Home Screen</strong> in Safari, then open Stuurhut from your Home Screen to enable push notifications.</p></div>`
        : sup.permission === 'denied'
          ? `<div class="notice warning"><strong>Notifications are blocked in this browser</strong><p>Open your browser site permissions for Stuurhut, set Notifications to <strong>Allow</strong>, and try again.</p></div>`
          : '';

    const devicesHtml = (push.devices || []).length
      ? `<div class="stack-list">${push.devices.map(d => `<div class="preference-row"><div><strong>${esc(d.label || 'Subscribed device')}</strong><p>${d.lastError ? `Last delivery error: ${esc(d.lastError)}` : d.lastSuccessAt ? `Last delivered ${esc(new Date(d.lastSuccessAt).toLocaleString('en-GB'))}` : `Added ${esc(new Date(d.createdAt).toLocaleString('en-GB'))}`}</p></div><button type="button" class="button small danger" data-push-remove="${esc(d.id)}">Remove</button></div>`).join('')}</div>`
      : `<p class="fine-print">No devices subscribed yet. Open Stuurhut on a phone or computer and choose <strong>Enable push notifications</strong>.</p>`;

    return `<section class="panel settings-panel">
      <div class="settings-section-heading">
        <div>
          <h2>Push notifications</h2>
          <p>Get alerts on your phone or computer, even when Stuurhut's tab is closed.</p>
        </div>
        <span class="subtle-pill">${esc(statusLabel)}</span>
      </div>
      ${contextNotice}
      <div class="settings-form-actions">
        ${activeHere
          ? `<button type="button" class="button primary" data-push-action="test">Send test notification</button><button type="button" class="button danger" data-push-action="disable">Disable on this device</button>`
          : `<button type="button" class="button primary" data-push-action="enable" ${!sup.secure || sup.permission === 'denied' ? 'disabled' : ''}>Enable push notifications</button>${push.subscriptionCount > 0 ? `<button type="button" class="button" data-push-action="test">Send test to subscribed devices</button>` : ''}`}
      </div>
      <h3>Subscribed devices (${push.subscriptionCount || 0})</h3>
      ${devicesHtml}
    </section>
    <section class="panel settings-panel">
      <div class="settings-section-heading">
        <div>
          <h2>Notification types</h2>
          <p>All are on by default. Turn off the ones you do not want.</p>
        </div>
        <span class="subtle-pill">Saved automatically</span>
      </div>
      ${PUSH_TOGGLES.map(([key, title, desc]) => {
        const checked = prefs[key] !== false;
        const id = `push-pref-${key}`;
        return `<div class="preference-row"><div><label for="${id}">${esc(title)}</label><p id="${id}-help">${esc(desc)}</p></div><input class="preference-switch" id="${id}" data-push-pref="${esc(key)}" type="checkbox" role="switch" aria-describedby="${id}-help" ${checked ? 'checked' : ''}></div>`;
      }).join('')}
    </section>`;
  }

  document.addEventListener('click', async event => {
    const actionBtn = event.target.closest('[data-push-action]');
    if (actionBtn && !actionBtn.disabled) {
      const action = actionBtn.dataset.pushAction;
      actionBtn.disabled = true;
      try {
        if (action === 'enable') {
          await enableOnThisDevice();
          toast('Push notifications enabled on this device.');
        } else if (action === 'disable') {
          await disableOnThisDevice();
          toast('Push notifications disabled on this device.');
        } else if (action === 'test') {
          await api('/push/test', 'POST', {});
          await window.refresh();
          render();
          toast('Test notification sent.');
        }
      } catch (error) {
        toast(error.message, true);
      } finally {
        if (actionBtn.isConnected) actionBtn.disabled = false;
      }
      return;
    }

    const removeBtn = event.target.closest('[data-push-remove]');
    if (removeBtn && !removeBtn.disabled) {
      const id = removeBtn.dataset.pushRemove;
      confirmDialog('Remove subscribed device?', 'This device stops getting push notifications until you enable them again in its browser.', async () => {
        await api('/push/unsubscribe', 'POST', { id });
        if (id === localSubId) { localSubId = ''; localSubEndpoint = ''; rememberDevice('', ''); }
        closeModal();
        await window.refresh();
        render();
        toast('Device removed.');
      }, true);
    }
  });

  document.addEventListener('change', async event => {
    const input = event.target;
    const key = input?.dataset?.pushPref;
    if (!key) return;
    const previous = !input.checked;
    input.disabled = true;
    try {
      await api('/push/preferences', 'PUT', { [key]: input.checked });
      await window.refresh();
      toast('Notification preference saved.');
    } catch (error) {
      input.checked = previous;
      toast(error.message, true);
    } finally {
      if (input.isConnected) input.disabled = false;
    }
  });

  syncLocalSubscription().catch(() => {});

  setInterval(() => {
    if (typeof state !== 'undefined' && state?.pushNotifications) checkForegroundFallback();
  }, 4000);

  return { renderSettingsPanel };
})();


