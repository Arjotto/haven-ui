// Process-plan form controls. No commands run until the user starts the website.
window.HavenProcessEditor = (() => {
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const field = (key, label, value, options = {}) => {
    const id = `${options.prefix}-${key}`;
    const attrs = `id="${id}" data-field="${key}" ${options.required ? 'required' : ''}`;
    return `<div class="${options.full ? 'full' : ''}"><label for="${id}">${label}</label>${options.area ? `<textarea ${attrs} rows="${options.rows || 2}" spellcheck="false">${escape(value)}</textarea>` : `<input ${attrs} type="${options.number ? 'number' : 'text'}" value="${escape(value)}" ${options.number ? 'min="0"' : ''}>`}</div>`;
  };
  function primary(service) {
    const p = service.processes?.[0];
    return p ? { ...service, cwd: p.cwd, executable: p.executable, args: p.args, port: p.port, protocol: p.protocol, stopInput: p.stopInput, shutdown:p.shutdown, health:p.health } : service;
  }
  function card(command, setup = false) {
    const key = command.id || `process-${crypto.randomUUID().slice(0, 8)}`, prefix = `${setup ? 'setup' : 'process'}-${key}`;
    const wrap = document.createElement('fieldset');
    wrap.className = setup ? 'startup-card' : 'process-card'; wrap.dataset.key = key;
    if (command.portBinding) wrap.dataset.portBinding = JSON.stringify(command.portBinding);
    wrap.innerHTML = `<legend>${setup ? 'Startup step' : 'Additional process'}</legend><div class="plan-card-header"><strong>${setup ? 'Preparation command' : 'Managed process'}</strong><button class="text-button danger" type="button" data-plan-remove>Remove</button></div><div class="form-grid">${field('name', setup ? 'Step name' : 'Process name', command.name || (setup ? 'Build frontend' : 'Frontend'), { prefix, required: true })}${field('cwd', 'Working directory', command.cwd, { prefix, required: true })}${field('executable', 'Executable', command.executable || 'node', { prefix, full: true, required: true })}${field('args', 'Arguments (JSON)', JSON.stringify(command.args || []), { prefix, full: true, area: true })}${setup ? field('ifMissing', 'Skip if this relative path exists (optional)', command.ifMissing || '', { prefix }) + field('expectPath', 'Required output path after success (optional)', command.expectPath || '', { prefix }) + field('timeoutSec', 'Step timeout (seconds)', command.timeoutSec || 900, { prefix, number: true }) : field('port', 'Listening port (blank = automatic for new sites)', command.port || '', { prefix, number: true }) + `<div><label for="${prefix}-protocol">Protocol</label><select id="${prefix}-protocol" data-field="protocol"><option value="tcp" ${command.protocol !== 'udp' ? 'selected' : ''}>TCP</option><option value="udp" ${command.protocol === 'udp' ? 'selected' : ''}>UDP</option></select></div><div class="checkbox-row"><label><input data-field="waitForPort" type="checkbox" ${command.waitForPort !== false ? 'checked' : ''}> Wait until this port is listening</label></div>` + field('readyTimeoutSec', 'Readiness timeout (seconds)', command.readyTimeoutSec || 60, { prefix, number: true })}<div class="full"><details><summary>Command environment${setup ? '' : ' & shutdown'}</summary>${field('env', 'Environment overrides (JSON)', JSON.stringify(command.env || {}, null, 2), { prefix, area: true })}${setup ? '' : field('stopInput', 'Graceful console command (optional)', command.stopInput || '', { prefix })}</details></div></div>`;
    wrap.querySelector('[data-plan-remove]').textContent = setup ? 'Remove step' : 'Remove process';
    wrap.querySelector('details').insertAdjacentHTML('beforeend', setup ? field('watch','Re-run when these relative paths change (JSON array)',JSON.stringify(command.watch || []),{ prefix,full:true,area:true }) : `<div class="full"><label for="${prefix}-shutdown">Shutdown strategy</label><select id="${prefix}-shutdown" data-field="shutdown"><option value="force">Force owned process tree (legacy)</option><option value="ctrlC" ${command.shutdown === 'ctrlC' ? 'selected' : ''}>Graceful Ctrl+C — required for automation</option></select></div>` + field('health','HTTP health check (JSON; optional)',JSON.stringify(command.health || {},null,2),{ prefix,full:true,area:true }));
    wrap.querySelector('[data-plan-remove]').addEventListener('click', () => { wrap.remove(); });
    return wrap;
  }
  function mount(form, service) {
    if (!['website', 'custom', 'bot'].includes(service.type || 'website')) return;
    const main = service.processes?.[0] || { id: 'main', name: service.type === 'bot' ? 'Bot' : 'Main process', waitForPort:service.type !== 'bot', portBinding:service.portBinding };
    if (main.portBinding) form.dataset.mainPortBinding = JSON.stringify(main.portBinding);
    form.dataset.mainId = main.id;
    const heading = document.createElement('div'); heading.className = 'full primary-process-heading';
    heading.innerHTML = `<div class="plan-section-title"><h3>Primary process</h3><span class="subtle-pill">Starts first</span></div><label for="main-process-name">Process name</label><input id="main-process-name" value="${escape(main.name)}" required><p class="fine-print">The executable, working directory, arguments, and port below belong to this process.</p>`;
    form.querySelector('#service-cwd').parentElement.before(heading);
    const editor = document.createElement('div'); editor.id = 'website-plan-editor'; editor.className = 'full website-plan-editor';
    editor.innerHTML = `<div class="primary-readiness form-grid"><div class="checkbox-row"><label><input id="main-wait-port" type="checkbox" ${main.waitForPort !== false ? 'checked' : ''}> Wait for the primary port before starting the next process</label></div><div><label for="main-ready-timeout">Primary readiness timeout (seconds)</label><input id="main-ready-timeout" type="number" min="1" max="300" value="${main.readyTimeoutSec || 60}"></div><div class="full"><details><summary>Primary process environment overrides</summary><label for="main-process-env">Environment overrides (JSON)</label><textarea id="main-process-env" rows="2" spellcheck="false">${escape(JSON.stringify(main.env || {}, null, 2))}</textarea></details></div></div><section class="plan-section"><div class="plan-section-title"><h3>Additional processes</h3><button class="button small" type="button" data-add-process>+ Add process</button></div><p class="fine-print">Frontend, API, workers, or other required programs. They start in order and stop in reverse order. All processes are required.</p><div id="extra-processes"></div></section><section class="plan-section"><div class="plan-section-title"><h3>Before startup</h3><button class="button small" type="button" data-add-step>+ Add startup step</button></div><p class="fine-print">Run dependency installation, builds, or other preparation before launching processes. A failed step stops startup.</p><div id="startup-steps"></div></section><div class="notice">Review the complete startup plan. First startup can install dependencies and create build files in the project. GitHub deployments are configured separately under Automation.</div><button class="text-button" type="button" data-action="detect-plan">Detect all processes again from the project directory</button>`;
    const advHolder = form.querySelector('#service-advanced-details')?.parentElement;
    if (service.type !== 'bot' && !(service.processes || []).some(p => /^frontend(?:-dev)?$/i.test(p.id))) {
      editor.querySelector('#extra-processes').before(Object.assign(document.createElement('div'), {
        className:'frontend-plan-option',
        innerHTML:'<div><strong>Separate Vite frontend</strong><p>Keep the backend and add a frontend on localhost:5173. Both appear on the website card and contribute to its totals.</p></div><button class="button small" type="button" data-action="add-vite-frontend">Add frontend · 5173</button>'
      }));
    }
    if (advHolder) advHolder.before(editor); else form.querySelector('.form-grid').append(editor);
    for (const process of (service.processes || []).slice(1)) editor.querySelector('#extra-processes').append(card(process));
    for (const setup of service.setup || []) editor.querySelector('#startup-steps').append(card(setup, true));
    editor.querySelector('[data-add-process]').addEventListener('click', () => {
      if (editor.querySelectorAll('.process-card').length >= 15) return;
      editor.querySelector('#extra-processes').append(card({ cwd: form.querySelector('#service-storage').value || form.querySelector('#service-cwd').value }));
    });
    editor.querySelector('[data-add-step]').addEventListener('click', () => {
      if (editor.querySelectorAll('.startup-card').length >= 16) return;
      editor.querySelector('#startup-steps').append(card({ id: `step-${crypto.randomUUID().slice(0, 8)}`, cwd: form.querySelector('#service-storage').value || form.querySelector('#service-cwd').value, executable: 'npm.cmd', args: ['run', 'build'] }, true));
    });
    const update = () => {
      const active = ['website', 'custom', 'bot'].includes(form.querySelector('#service-type').value);
      editor.hidden = heading.hidden = !active;
      for (const input of [...editor.querySelectorAll('input,textarea,select,button'), ...heading.querySelectorAll('input')]) input.disabled = !active;
    };
    form.querySelector('#service-type').addEventListener('change', update); update();
  }
  function readCard(card, setup) {
    const value = field => card.querySelector(`[data-field="${field}"]`)?.value || '';
    const command = { id: card.dataset.key, name: value('name'), cwd: value('cwd'), executable: value('executable'), args: JSON.parse(value('args') || '[]'), env: JSON.parse(value('env') || '{}') };
    if (card.dataset.portBinding) command.portBinding = JSON.parse(card.dataset.portBinding);
    return setup ? { ...command, ifMissing: value('ifMissing'), expectPath: value('expectPath'), timeoutSec: Number(value('timeoutSec') || 900), watch:JSON.parse(value('watch') || '[]') } : { ...command, port: Number(value('port') || 0), protocol: value('protocol'), waitForPort: card.querySelector('[data-field="waitForPort"]').checked, readyTimeoutSec: Number(value('readyTimeoutSec') || 60), stopInput: value('stopInput'), shutdown:value('shutdown'), health:JSON.parse(value('health') || '{}') };
  }
  function collect(form, data) {
    if (!form.querySelector('#website-plan-editor') || !['website', 'custom', 'bot'].includes(data.type)) return {};
    const main = { id: form.dataset.mainId, name: form.querySelector('#main-process-name').value, cwd: data.cwd, executable: data.executable, args: JSON.parse(data.args || '[]'), port: Number(data.port || 0), protocol: data.protocol,
      env: JSON.parse(form.querySelector('#main-process-env').value || '{}'), stopInput: data.stopInput || '', shutdown:data.shutdown, health:JSON.parse(data.health || '{}'), waitForPort: form.querySelector('#main-wait-port').checked, readyTimeoutSec: Number(form.querySelector('#main-ready-timeout').value || 60) };
    if (form.dataset.mainPortBinding) main.portBinding = JSON.parse(form.dataset.mainPortBinding);
    return { processes: [main, ...[...form.querySelectorAll('.process-card')].map(c => readCard(c, false))], setup: [...form.querySelectorAll('.startup-card')].map(c => readCard(c, true)) };
  }
  return { primary, mount, collect };
})();

