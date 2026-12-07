window.HavenTunnelUI = (() => {
  let snapshot=null,loading=false,error='',search='',filter='all',lastAttempt=0,detailSequence=0,lastFocus=null;
  const statusNames={healthy:'Healthy',degraded:'Degraded',down:'Down',inactive:'Inactive'};
  const descriptions={healthy:'Connected to Cloudflare.',degraded:'Connected, but some edge connections are unhealthy.',down:'No active connection to Cloudflare.',inactive:'The connector has not connected yet.'};
  const status = value => `<span class="tunnel-status ${statusNames[value]?value:'unknown'}"><span></span>${esc(statusNames[value]||'Unknown')}</span>`;
  const replicas = tunnel => tunnel.connections===null?null:tunnel.connections.every(c=>c.clientId)?new Set(tunnel.connections.map(c=>c.clientId)).size:null;
  const say=(e,fallback)=>window.HavenDashboardUI.friendly(e,fallback);
  // The backend reports when it last checked Cloudflare as checkedAt; older answers used at.
  const checkedAt=()=>snapshot?.checkedAt??snapshot?.at;
  const keepFocusIds=['tunnel-search','tunnel-status-filter'];
  const management = tunnel => tunnel.managedConnectorId?'Stuurhut':tunnel.config_src==='cloudflare'?'Cloudflare dashboard':tunnel.config_src==='local'?'Local configuration':'Not reported';
  function mount(){
    if(!$('#tunnel-overview'))$('#main')?.insertAdjacentHTML('beforeend','<section id="tunnel-overview" class="panel domain-panel" aria-label="Cloudflare tunnels"></section>');
    draw();if(state.integrations.cloudflare&&(!snapshot||!(Date.now()-checkedAt()<30000))&&!loading)load();
  }
  async function load(force=false){
    if(!state.integrations.cloudflare){snapshot=null;error='';draw();return;}
    if(loading)return;loading=true;error='';lastAttempt=Date.now();draw();
    try{snapshot=await api(`/cloudflare/tunnels${force?'?refresh=1':''}`);}catch(e){error=`Could not load your tunnels. ${say(e,'')}`.trim();}finally{loading=false;if(page==='domains')draw();}
  }
  function draw(){
    const holder=$('#tunnel-overview');if(!holder)return;
    // Redrawing replaces the search and status controls; give focus back to the one in use, also when the whole page was redrawn first.
    const active=document.activeElement,inside=active&&holder.contains(active)&&keepFocusIds.includes(active.id);
    const restore=inside?{id:active.id,start:active.selectionStart,end:active.selectionEnd}:lastFocus&&!lastFocus.el.isConnected&&(!active||active===document.body)?{id:lastFocus.el.id,start:null,end:null}:null;
    if(!state.integrations.cloudflare){holder.innerHTML=`<div class="panel-heading"><h2>Cloudflare tunnels</h2></div><div class="empty-state small"><span class="empty-icon">${icon('cloud')}</span><h3>Cloudflare is not connected</h3><p>Connect Cloudflare above to see your tunnels, their health and hostname routes.</p></div>`;return;}
    const items=snapshot?.items||[];
    holder.innerHTML=`<div class="panel-heading"><div><h2>Cloudflare tunnels</h2><p class="tunnel-caption">Connections from your servers to Cloudflare</p></div></div>${error?`<div class="tunnel-message notice warning" role="alert">${esc(error)}${snapshot?' Showing the last successful result.':''} <button class="text-button" type="button" data-tunnels-refresh ${loading?'disabled':''}>${loading?'Retrying…':'Retry'}</button></div>`:''}${(snapshot?.warnings||[]).map(w=>`<p class="tunnel-message fine-print">${esc(w)}</p>`).join('')}<div class="tunnel-totals"><div><strong>${items.length}</strong><span>Total tunnels</span></div><div><strong>${items.filter(t=>t.status==='healthy').length}</strong><span>Healthy</span></div><div><strong>${items.filter(t=>['down','degraded'].includes(t.status)).length}</strong><span>Need attention</span></div><div><strong>${items.filter(t=>t.managedConnectorId).length}</strong><span>Managed by Stuurhut</span></div></div><div class="tunnel-toolbar"><label class="search-field">${icon('search')}<input id="tunnel-search" aria-label="Search tunnels" placeholder="Search tunnels…" value="${esc(search)}"></label><select id="tunnel-status-filter" aria-label="Filter tunnel status"><option value="all">All statuses</option>${Object.entries(statusNames).map(([value,label])=>`<option value="${value}" ${filter===value?'selected':''}>${label}</option>`).join('')}</select>${snapshot?(checkedAt()?`<span class="fine-print">Updated ${new Date(checkedAt()).toLocaleTimeString('en-GB')}</span>`:''):skeletonInline()}</div><div id="tunnel-list"></div><p class="tunnel-message fine-print">Connection health comes from Cloudflare. Website availability is checked separately. Refreshes every 30 seconds.</p>`;
    if(!items.length){holder.querySelector('.tunnel-totals')?.remove();holder.querySelector('.tunnel-toolbar')?.remove();}
    renderList();
    const target=restore&&document.getElementById(restore.id);
    if(target){target.focus({preventScroll:true});if(target.id==='tunnel-search'){const end=target.value.length;target.setSelectionRange(restore.start??end,restore.end??end);}}
  }
  function renderList(){
    const holder=$('#tunnel-list');if(!holder)return;
    const items=(snapshot?.items||[]).filter(t=>(filter==='all'||t.status===filter)&&`${t.name} ${t.id} ${t.accountLabel}`.toLowerCase().includes(search.toLowerCase()));
    if(!items.length&&loading&&!snapshot){holder.innerHTML=skeleton('rows',4);return;}
    if(!items.length){holder.innerHTML=`<div class="empty-state small"><h3>${loading&&!snapshot?'Loading tunnels…':error&&!snapshot?'Could not load tunnels':snapshot?.items.length?'No matching tunnels':'No tunnels found'}</h3><p>${snapshot?.items.length?'Try another name or status.':error&&!snapshot?'Use Retry above, or Refresh at the top of the page.':'Use Add tunnel at the top of the page to connect this computer, then link a website to give it a public address. If an existing tunnel is missing, check the Cloudflare Tunnel read permission.'}</p></div>`;return;}
    holder.innerHTML=`<div class="table-scroll" tabindex="0" role="region" aria-label="Tunnel inventory"><table class="tunnel-table" aria-label="Cloudflare tunnel list"><thead><tr><th>TUNNEL</th><th>STATUS</th><th>CONNECTORS</th><th>MANAGEMENT</th><th></th></tr></thead><tbody>${items.map(t=>{const count=replicas(t);return `<tr><td><button class="tunnel-name" type="button" data-tunnel-open="${esc(t.id)}" data-tunnel-account="${esc(t.account)}"><span class="project-icon">${icon('cloud')}</span><span><strong>${esc(t.name)}</strong><small>${esc(t.accountLabel)}</small></span></button></td><td>${status(t.status)}</td><td><strong>${count===null?'Not reported':count}</strong><small>${t.connections===null?'Connection details unavailable':`${t.connections.length} edge connection${t.connections.length===1?'':'s'}`}</small></td><td><strong>${management(t)}</strong><small>${t.managedConnectorId?'Connector on this computer':t.config_src==='cloudflare'?'Remotely managed':'Managed on its server'}</small></td><td><button type="button" class="button small" data-tunnel-open="${esc(t.id)}" data-tunnel-account="${esc(t.account)}">View tunnel ${icon('chevron')}</button></td></tr>`;}).join('')}</tbody></table></div>`;
  }
  async function open(account,id){
    const sequence=++detailSequence;
    showModal(modalHead('CLOUDFLARE TUNNEL','Tunnel details')+'<div id="tunnel-detail">'+skeleton('rows',3)+'</div>',true);
    try{
      const tunnel=await api(`/cloudflare/tunnels/${account}/${id}`);if(sequence!==detailSequence||!$('#tunnel-detail')||!$('#modal').open)return;
      $('#modal-title').textContent=tunnel.name;
      const connector=state.services.find(s=>s.id===tunnel.managedConnectorId),routes=tunnel.routes.filter(r=>r.hostname),active=routes[0];
      $('#tunnel-detail').innerHTML=`<div class="tunnel-detail-heading">${status(tunnel.status)}<span class="subtle-pill">${tunnel.config_src==='cloudflare'?'Cloudflare managed':tunnel.config_src==='local'?'Locally managed':'Management not reported'}</span></div><p class="fine-print">${esc(descriptions[tunnel.status]||'Cloudflare did not report connection health.')}</p><div id="tunnel-flow"></div><dl class="server-meta"><div class="meta-cell"><dt>Tunnel ID</dt><dd><code>${esc(tunnel.id)}</code></dd></div><div class="meta-cell"><dt>Created</dt><dd>${tunnel.createdAt?esc(new Date(tunnel.createdAt).toLocaleString('en-GB')):'Not reported'}</dd></div><div class="meta-cell meta-cell-wide"><dt>Local connector</dt><dd>${connector?`${badge(connector)} <span>${esc(connector.name)} · CPU ${percent(connector.cpu)} · RAM ${bytes(connector.memory)}</span> <button class="text-button" data-action="logs" data-id="${connector.id}">View connector logs</button>`:'Not managed by Stuurhut on this computer'}</dd></div></dl><h3>Published hostname routes</h3>${tunnel.routeError?`<div class="notice">${esc(tunnel.routeError)}</div>`:routes.length?`<div class="table-scroll"><table aria-label="Tunnel hostname routes"><thead><tr><th>HOSTNAME</th><th>SERVICE</th><th>PROJECT</th></tr></thead><tbody>${routes.map(r=>`<tr><td><button type="button" class="text-button" data-tunnel-route="${r.id}">${esc(r.hostname)}</button>${r.path?`<small>${esc(r.path)}</small>`:''}</td><td><code>${esc(r.service)}</code></td><td>${esc(r.projects.map(p=>p.name).join(', ')||'Not linked in Stuurhut')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="fine-print">This tunnel has no published hostname routes.</p>'}${tunnel.routes.filter(r=>!r.hostname).map(r=>`<p class="fine-print">Catch-all → <code>${esc(r.service)}</code></p>`).join('')}<details class="tunnel-connections"><summary>Edge connections (${tunnel.connections===null?'not reported':tunnel.connections.length})</summary>${tunnel.connections?.length?`<div class="table-scroll"><table aria-label="Tunnel edge connections"><thead><tr><th>LOCATION</th><th>CONNECTOR</th><th>VERSION</th><th>STATE</th></tr></thead><tbody>${tunnel.connections.map(c=>`<tr><td>${esc(c.location||'Not reported')}</td><td><code title="${esc(c.clientId)}">${esc(c.clientId?.slice(0,8)||'Not reported')}</code></td><td>${esc(c.version||'Not reported')}</td><td>${c.reconnecting?'Reconnecting':'Connected'}</td></tr>`).join('')}</tbody></table></div>`:'<p class="fine-print">No edge connection details reported.</p>'}</details><p class="fine-print">A healthy tunnel can still point to a stopped or misconfigured website.</p>`;
      function flow(route){
        $('#tunnel-flow').innerHTML=route?`<div class="tunnel-flow"><div class="tunnel-node"><span>${icon('globe')}Public hostname</span><strong>${esc(route.hostname)}</strong></div><span class="tunnel-flow-arrow" aria-hidden="true">→</span><div class="tunnel-node tunnel-node-cloud"><span>${icon('cloud')}Cloudflare Tunnel</span><strong>${esc(tunnel.name)}</strong>${status(tunnel.status)}</div><span class="tunnel-flow-arrow" aria-hidden="true">→</span><div class="tunnel-node"><span>${icon('terminal')}Origin service</span><strong>${esc(route.service)}</strong><small>${esc(route.projects.map(p=>p.name).join(', '))}</small></div></div>`:`<div class="tunnel-flow"><div class="tunnel-node tunnel-node-cloud"><span>${icon('cloud')}Cloudflare Tunnel</span><strong>${esc(tunnel.name)}</strong>${status(tunnel.status)}</div><span class="tunnel-flow-arrow" aria-hidden="true">→</span><div class="tunnel-node"><span>${icon('terminal')}Origin service</span><strong>${tunnel.routeError?'Configuration unavailable':'No hostname routes configured'}</strong></div></div>`;
      }
      flow(active);document.querySelectorAll('[data-tunnel-route]').forEach(button=>button.onclick=()=>flow(routes.find(r=>r.id===Number(button.dataset.tunnelRoute))));
    }catch(e){if(sequence===detailSequence&&$('#tunnel-detail'))$('#tunnel-detail').innerHTML=`<div class="notice warning" role="alert">${esc(say(e,'Could not load this tunnel from Cloudflare.'))}</div>`;}
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-tunnel-open]');if(button)return open(button.dataset.tunnelAccount,button.dataset.tunnelOpen);
    if(event.target.closest('[data-tunnels-refresh]:not(:disabled)'))load(true);
  });
  document.addEventListener('input',event=>{if(event.target.id==='tunnel-search'){search=event.target.value;renderList();}});
  document.addEventListener('focusin',event=>{lastFocus=keepFocusIds.includes(event.target.id)?{el:event.target}:null;});
  document.addEventListener('pointerdown',event=>{if(!keepFocusIds.includes(event.target.closest?.('[id]')?.id))lastFocus=null;},true);
  document.addEventListener('change',event=>{if(event.target.id==='tunnel-status-filter'){filter=event.target.value;renderList();}});
  function refresh(){if(page==='domains'&&!document.hidden&&state.integrations.cloudflare&&!loading&&Date.now()-lastAttempt>=30000)load();}
  return {mount,refresh,reload:()=>load(true)};
})();

