/* global state, api, esc, $, toast, render, confirmDialog, closeModal */
window.HavenPushUI = (() => {
  const PUSH_TOGGLES = [
    ['serviceCrashed', 'Server, bot or website crashed or failed to start', 'Notify immediately when a managed project exits unexpectedly, fails to start or restart, or stops responding.'],
    ['serviceStopped', 'Server, bot or website turned off', 'Notify when a running game server, bot, or website stops or is shut down.'],
    ['serviceUpdated', 'Project updated via new commit or game update', 'Notify when a website, bot, or game server installs a new Git commit or update.'],
    ['havenUpdated', 'Haven updated via a new commit', 'Notify when Haven Server Manager updates itself to a newer commit.'],
    ['havenCrashed', 'Haven crashed', 'Notify if Haven encounters a fatal crash or recovers from an unexpected stop.'],
    ['havenStopped', 'Haven turned off or restarted', 'Notify when Haven Server Manager shuts down or restarts.'],
    ['alerts', 'Backup failures & resource alerts', 'Notify on failed backups/restores or high CPU, memory, and disk usage.'],
  ];

  let localSubEndpoint = '';
  let localSubId = '';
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
      hasNotification,
      permission: hasNotification ? Notification.permission : 'unsupported',
      isIOS,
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
      throw new Error('Push notifications require HTTPS (such as your Haven Cloudflare Tunnel domain) or localhost.');
    }
    if (sup.needsHomeScreen) {
      throw new Error('On iPhone or iPad, tap Share and choose "Add to Home Screen", then open Haven from your Home Screen to enable push notifications.');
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
      await window.refresh();
      render();
    }
  }

  function deviceSubscribedInState() {
    const devices = state.pushNotifications?.devices || [];
    if (localSubId && devices.some(d => d.id === localSubId)) return true;
    return Boolean(localSubEndpoint && devices.length > 0);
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
      if (localSubEndpoint) continue;
      if (Number.isFinite(item.at) && now - item.at > FOREGROUND_MAX_AGE_MS) continue;
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(item.title || 'Haven Server Manager', {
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
      ? `<div class="notice warning"><strong>Open Haven via HTTPS on your phone</strong><p>Mobile browsers only allow background push notifications on secure <code>https://</code> addresses (such as your Haven Cloudflare Tunnel domain) or <code>localhost</code>.</p></div>`
      : sup.needsHomeScreen
        ? `<div class="notice"><strong>iPhone &amp; iPad tip</strong><p>Tap <strong>Share &rarr; Add to Home Screen</strong> in Safari, then open Haven from your Home Screen to enable lock-screen push notifications.</p></div>`
        : sup.permission === 'denied'
          ? `<div class="notice warning"><strong>Notifications are blocked in this browser</strong><p>Open your browser site permissions for Haven, set Notifications to <strong>Allow</strong>, and try again.</p></div>`
          : '';

    const devicesHtml = (push.devices || []).length
      ? `<div class="stack-list">${push.devices.map(d => `<div class="preference-row"><div><strong>${esc(d.label || 'Subscribed device')}</strong><p>${d.lastError ? `Last delivery error: ${esc(d.lastError)}` : d.lastSuccessAt ? `Last delivered ${esc(new Date(d.lastSuccessAt).toLocaleString('en-GB'))}` : `Added ${esc(new Date(d.createdAt).toLocaleString('en-GB'))}`}</p></div><button type="button" class="button small danger" data-push-remove="${esc(d.id)}">Remove</button></div>`).join('')}</div>`
      : `<p class="fine-print">No phones or browsers subscribed yet. Click <strong>Enable push notifications</strong> on your phone or browser to start receiving alerts.</p>`;

    return `<section class="panel settings-panel">
      <div class="settings-section-heading">
        <div>
          <h2>Phone &amp; browser push notifications</h2>
          <p>Receive instant push alerts on your phone or computer even when Haven's tab is closed.</p>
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
          <h2>What notifications to receive</h2>
          <p>All notification categories are enabled by default. Turn off any alerts you do not want to receive.</p>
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
          toast('Test push notification sent.');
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
      confirmDialog('Remove subscribed device?', 'This device will stop receiving push notifications until re-enabled in its browser.', async () => {
        await api('/push/unsubscribe', 'POST', { id });
        if (id === localSubId) { localSubId = ''; localSubEndpoint = ''; }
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

  return { renderSettingsPanel, syncLocalSubscription };
})();


