window.HavenFolders = (() => {
  let active = false;
  function field(id, name, value = '', label = 'Project folder') {
    return `<div class="folder-field"><label id="${id}-label">${esc(label)}</label><input type="hidden" id="${id}" name="${name}" value="${esc(value)}"><div class="folder-selection"><code id="${id}-display">${esc(value || 'No folder selected')}</code><button type="button" class="button" data-folder-target="${id}" aria-labelledby="${id}-label ${id}-button" id="${id}-button">${icon('folder')}Choose folder</button></div></div>`;
  }
  function nativePick(initialPath) {
    return new Promise((resolve, reject) => {
      const requestId = crypto.randomUUID(), bridge = window.chrome.webview;
      const listener = event => {
        const result = event.data;
        if (result?.type !== 'haven:folder-selected' || result.requestId !== requestId) return;
        bridge.removeEventListener('message', listener);
        if (result.error) reject(new Error(result.error)); else resolve(result.path || null);
      };
      bridge.addEventListener('message', listener);
      try { bridge.postMessage({ type: 'haven:pick-folder', requestId, initialPath }); }
      catch (error) { bridge.removeEventListener('message', listener); reject(error); }
    });
  }
  function browserPick(initialPath) {
    return new Promise(resolve => {
      const dialog = document.createElement('dialog'); dialog.className = 'folder-dialog';
      dialog.setAttribute('aria-label', 'Choose project folder');
      dialog.innerHTML = `${modalHead('ON THIS COMPUTER', 'Choose project folder').replace('id="modal-title"','id="folder-dialog-title"')}<p class="fine-print">Choose the complete project folder on the computer running Stuurhut.</p><div class="folder-shortcuts"></div><div class="folder-location"><button type="button" class="button" data-folder-up disabled>Up</button><code aria-live="polite"></code></div><div class="folder-error" role="alert"></div><div class="folder-list" aria-label="Folders"></div><div class="modal-actions"><button type="button" class="button" data-folder-cancel>Cancel</button><button type="button" class="button primary" data-folder-select disabled>Select this folder</button></div>`;
      let current = null, parent = null, busy = false, done = false;
      const finish = value => { if (done) return; done = true; dialog.close(); dialog.remove(); resolve(value); };
      const load = async (cwd, initial = false) => {
        if (busy || done) return; busy = true;
        dialog.querySelector('[data-folder-select]').disabled = true;
        dialog.querySelector('.folder-error').textContent = '';
        try {
          let result;
          try { result = await api(`/folders${cwd ? `?cwd=${encodeURIComponent(cwd)}` : ''}`); }
          catch (error) { if (!initial || !cwd) throw error; result = await api('/folders'); }
          if (done) return;
          // An unexpected answer (old server, proxy page) must not surface as "cannot read properties of undefined".
          if (typeof result?.current !== 'string') throw new Error('Stuurhut could not read this folder.');
          const shortcuts = Array.isArray(result.shortcuts) ? result.shortcuts.filter(p => typeof p === 'string') : [], folders = Array.isArray(result.folders) ? result.folders.filter(f => f?.path) : [];
          result = { ...result, shortcuts, folders };
          current = result.current; parent = result.parent || null;
          dialog.querySelector('.folder-location code').textContent = current;
          dialog.querySelector('[data-folder-up]').disabled = !parent;
          dialog.querySelector('.folder-shortcuts').innerHTML = result.shortcuts.map((p, i) => `<button type="button" class="button" data-shortcut="${i}" title="${esc(p)}">${icon('folder')}${esc(p.split(/[\\/]/).filter(Boolean).pop() || p)}</button>`).join('');
          dialog.querySelectorAll('[data-shortcut]').forEach(button => button.onclick = () => load(result.shortcuts[Number(button.dataset.shortcut)]));
          dialog.querySelector('.folder-list').innerHTML = result.folders.map((folder, i) => `<button type="button" class="folder-item" data-folder="${i}">${icon('folder')}<span>${esc(folder.name || folder.path)}</span>${icon('chevron')}</button>`).join('') || '<p class="fine-print">No subfolders. You can select this folder.</p>';
          dialog.querySelectorAll('[data-folder]').forEach(button => button.onclick = () => load(result.folders[Number(button.dataset.folder)].path));
        } catch (error) {
          if (done) return;
          const box = dialog.querySelector('.folder-error');
          box.innerHTML = `<span>${esc(friendlyError(error, 'Stuurhut could not read this folder.'))}</span><button type="button" class="text-button" data-folder-retry>Try again</button>`;
          box.querySelector('[data-folder-retry]').onclick = () => load(cwd, initial);
        }
        finally { busy = false; if (!done) dialog.querySelector('[data-folder-select]').disabled = !current; }
      };
      dialog.querySelector('[data-action="close"]').removeAttribute('data-action');
      dialog.querySelector('.modal-head button').onclick = () => finish(null);
      dialog.querySelector('[data-folder-cancel]').onclick = () => finish(null);
      dialog.querySelector('[data-folder-up]').onclick = () => load(parent);
      dialog.querySelector('[data-folder-select]').onclick = () => finish(current);
      dialog.addEventListener('cancel', event => { event.preventDefault(); finish(null); });
      // Clicking the backdrop closes the picker, like the other dialogs.
      dialog.addEventListener('click', event => {
        if (event.target !== dialog) return;
        const r = dialog.getBoundingClientRect();
        if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) finish(null);
      });
      document.body.append(dialog); dialog.showModal();
      // A stored path may have disappeared since a server migration.
      load(initialPath, true);
    });
  }
  document.addEventListener('click', async event => {
    const button = event.target.closest('[data-folder-target]');
    if (!button || active) return;
    const input = document.getElementById(button.dataset.folderTarget); if (!input) return;
    active = true; button.disabled = true;
    let selected = null;
    try {
      selected = window.HavenNativeFolders === true && window.chrome?.webview ? await nativePick(input.value) : await browserPick(input.value);
      if (selected && input.isConnected) {
        input.value = selected;
        const display = document.getElementById(`${input.id}-display`); if (display) display.textContent = selected;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
    } catch (error) { toast(friendlyError(error, 'The folder picker could not be opened.'), true); }
    finally {
      active = false; if (button.isConnected) button.disabled = false;
      // Return focus to the form: the next step after a choice, otherwise the button that opened the picker.
      const next = selected && input.isConnected && input.form?.id === 'detect-form' ? input.form.querySelector('[type="submit"]:not(:disabled)') : null;
      (next || (button.isConnected ? button : null))?.focus();
    }
  });
  return { field };
})();

