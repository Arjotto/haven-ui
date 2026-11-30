if (!window.__havenBooted) {
  window.__havenBooted = true;
  window.__havenInitialState = fetch('/api/state', { headers: { 'X-Haven-Client': '1' } }).catch(() => null);
}


