window.HavenPublishingUI = (() => {
  async function mount(holder,project) {
    holder.innerHTML='<p class="fine-print">Loading your Cloudflare domains…</p>';
    try {
      const options=await api(`/services/${project.id}/publishing`); if(!holder.isConnected)return;
      holder.innerHTML=`<p>Choose a domain you own and a name for <strong>${esc(project.name)}</strong>. Haven will configure its tunnel, DNS and saved hostname.</p><form id="publish-editor"><div class="modal-bento-section"><div class="plan-section-title"><h3>Public hostname</h3><span class="subtle-pill">Cloudflare DNS</span></div><div class="form-grid"><div><label for="publish-zone">Your Cloudflare domain</label><select id="publish-zone" required><option value="">Select a domain</option>${options.zones.map(z=>`<option value="${z.id}" ${z.status!=='active'?'disabled':''}>${esc(z.name)}${z.status!=='active'?' · Nameserver setup pending':''}</option>`).join('')}</select></div><div><label for="publish-subdomain">Subdomain</label><div class="hostname-composer"><input id="publish-subdomain" placeholder="insta" maxlength="63" pattern="[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?"><span id="publish-base">.your-domain.com</span></div></div></div><small>For example, insta + corneschipper.com becomes insta.corneschipper.com. Leave blank to use the root domain.</small><div class="hostname-preview" id="publish-address" aria-live="polite">Choose your domain above</div></div><div class="modal-bento-section"><div class="plan-section-title"><h3>Local route &amp; tunnel</h3><span class="subtle-pill">Outbound connector</span></div><div class="form-grid"><div><label for="publish-endpoint">Website process</label><select id="publish-endpoint" required>${options.endpoints.map(c=>`<option value="${c.id}" ${c.id==='frontend'?'selected':''}>${esc(c.name)} · port ${c.port}</option>`).join('')}</select></div><div><label for="publish-tunnel">Tunnel</label><select id="publish-tunnel"><option value="new">Create a tunnel automatically</option></select></div></div>${!options.endpoints.length?'<p class="notice">Configure a TCP port in the project startup plan before publishing.</p>':''}<p class="fine-print" id="publish-tunnel-help">A new connector runs through Haven on this computer and starts with Haven.</p><label class="setup-check" id="publish-download-row"><input id="publish-download" type="checkbox" checked><span>Download official cloudflared if it is not installed</span></label></div><p class="fine-print">Existing root-domain routes and DNS records are preserved. Your site must allow its new hostname in any public URL or login settings.</p><div class="modal-actions"><button type="button" class="button" data-action="close">Cancel</button><button type="submit" class="button primary" ${!options.endpoints.length?'disabled':''}>Review setup</button></div></form><div id="publish-review" aria-live="polite"></div>`;
      const form=holder.querySelector('form'), zone=form.querySelector('#publish-zone'), subdomain=form.querySelector('#publish-subdomain'), tunnel=form.querySelector('#publish-tunnel'), review=holder.querySelector('#publish-review');let generation=0;
      if(!project.self)form.querySelector('.modal-actions').insertAdjacentHTML('beforebegin','<label class="setup-check"><input id="publish-start" type="checkbox" checked><span>Start this website and start it automatically with Haven</span></label>');
      const values=()=>({zone:zone.value,subdomain:subdomain.value,endpoint:form.querySelector('#publish-endpoint').value,tunnel:tunnel.value,allowDownload:form.querySelector('#publish-download').checked,startWebsite:form.querySelector('#publish-start')?.checked});
      const showResult=(result,hostname)=>{
        review.innerHTML=`<div class="notice"><strong>${result.publicCheck?.ok?'Website reachable':'Domain configured'}: ${esc(hostname)}</strong><p>${esc(result.message)}</p><a class="button primary" href="${esc(result.url)}" target="_blank" rel="noopener">Open website ${icon('arrow')}</a><p class="fine-print">${project.self?'Sign in with an allowed account and check that another account is refused.':form.querySelector('#publish-start')?.checked?'Haven starts the website and enables its startup. Check login, images and API features in your browser.':'The website was left in its current state. Start it through Haven if it is stopped.'}</p>${result.monitoring?'<p class="fine-print">Public verification continues automatically, including when this dialog is closed.</p><button class="button small" id="publish-verify">Check public HTTPS now</button>':''}</div>`;
        const verify=review.querySelector('#publish-verify');
        if(verify)verify.onclick=async()=>{verify.disabled=true;try{showResult(await api(`/services/${project.id}/publishing/verify`,'POST',{}),hostname);}catch(error){toast(error.message,true);if(verify.isConnected)verify.disabled=false;}};
      };
      const followVerification=async()=>{
        if(!holder.isConnected)return;
        try {const result=await api(`/services/${project.id}/publishing/status`);if(!holder.isConnected||!result)return;showResult(result,result.hostname);if(result.monitoring)setTimeout(followVerification,5000);}catch{/* Background verification continues if the dialog closes or polling fails. */}
      };
      const updateAddress=()=>{const base=options.zones.find(z=>z.id===zone.value)?.name;form.querySelector('#publish-base').textContent=base?'.'+base:'.your-domain.com';form.querySelector('#publish-address').textContent=base?`https://${subdomain.value.trim()?subdomain.value.trim()+'.':''}${base}`:'Choose your domain above';};
      zone.onchange=async()=>{
        updateAddress();const request=++generation;tunnel.innerHTML='<option value="new">Create a tunnel automatically</option>';tunnel.disabled=true;
        form.querySelector('#publish-tunnel-help').textContent='Loading existing tunnels…';
        try {
          const list=await api(`/services/${project.id}/publishing/tunnels`,'POST',{zone:zone.value});if(!form.isConnected||request!==generation)return;
          tunnel.insertAdjacentHTML('beforeend',list.map(t=>`<option value="${t.id}" ${t.config_src!=='cloudflare'?'disabled':''}>${esc(t.name)} · ${esc(t.status||'unknown')}${t.config_src!=='cloudflare'?' · Locally configured':''}</option>`).join(''));
          const preferred=list.find(t=>t.config_src==='cloudflare'&&t.status==='healthy'&&options.managedTunnels?.some(local=>local.id===t.id&&local.running));
          if(project.self && list.some(t=>t.id===project.tunnel && t.config_src==='cloudflare'))tunnel.value=project.tunnel;else if(preferred)tunnel.value=preferred.id;
          form.querySelector('#publish-download-row').hidden=tunnel.value!=='new';
          form.querySelector('#publish-tunnel-help').textContent=preferred?'A Haven connector already running on this server is selected. Multiple websites can share it.':'Use an existing tunnel only if its connector runs on this server. Locally configured tunnels can stay in place while Haven creates a separate managed tunnel.';
        } catch(error){if(request===generation&&form.isConnected)form.querySelector('#publish-tunnel-help').textContent=error.message;}
        finally{if(request===generation&&form.isConnected)tunnel.disabled=false;}
      };
      if(project.self && project.domain) {
        const savedZone=options.zones.filter(z=>project.domain===z.name||project.domain.endsWith('.'+z.name)).sort((a,b)=>b.name.length-a.name.length)[0];
        if(savedZone){zone.value=savedZone.id;subdomain.value=project.domain===savedZone.name?'':project.domain.slice(0,-savedZone.name.length-1);zone.onchange();}
      }
      subdomain.oninput=updateAddress;
      tunnel.onchange=()=>{form.querySelector('#publish-download-row').hidden=tunnel.value!=='new';};
      form.addEventListener('input',()=>{review.innerHTML='';});form.addEventListener('change',()=>{review.innerHTML='';});
      form.onsubmit=async event=>{
        event.preventDefault();const button=form.querySelector('[type="submit"]');if(button.disabled||tunnel.disabled)return;button.disabled=true;
        try {
          const preview=await api(`/services/${project.id}/publishing/preview`,'POST',values());if(!form.isConnected)return;
          form.hidden=true;
          review.innerHTML=`<div class="modal-bento-section"><div class="plan-section-title"><h3>Review domain setup</h3><span class="subtle-pill">Ready to apply</span></div><div class="hostname-preview">https://${esc(preview.hostname)}</div><dl class="maintenance-facts"><div><dt>Origin service</dt><dd><code>${esc(preview.service)}</code></dd></div><div><dt>Tunnel</dt><dd>${esc(preview.tunnel)}</dd></div></dl><ul class="publish-change-list">${preview.changes.map(c=>`<li>${esc(c)}</li>`).join('')}</ul>${preview.download?'<p class="fine-print">Downloads the official Windows connector if needed and verifies its SHA-256 checksum.</p>':''}<p class="fine-print">${esc(preview.note)}</p></div><div class="modal-actions"><button type="button" class="button" id="publish-back">Back</button><button type="button" class="button primary" id="publish-apply">Apply domain setup</button></div>`;
          review.querySelector('#publish-back').onclick=()=>{form.hidden=false;review.innerHTML='';};
          review.querySelector('#publish-apply').onclick=async event=>{
            event.currentTarget.disabled=true;
            try {
              const job=await api(`/services/${project.id}/publishing/apply`,'POST',{previewId:preview.id});form.hidden=true;document.querySelectorAll('[data-domain-mode]').forEach(b=>b.disabled=true);
              review.innerHTML='<div class="notice" role="status">Preparing domain setup…</div>';
              const poll=async()=>{
                if(!holder.isConnected)return;
                try{
                  const current=await api(`/services/${project.id}/publishing/jobs/${job.id}`);if(!holder.isConnected)return;
                  if(current.state==='running'){review.textContent=current.phase+'…';setTimeout(poll,1200);return;}
                  document.querySelectorAll('[data-domain-mode]').forEach(b=>b.disabled=false);
                  if(current.state==='error'){form.hidden=false;review.innerHTML=`<div class="notice warning">${esc(current.error)}<p>Correct the issue and review setup again. A newly created tunnel is reused on retry.</p></div>`;await refresh();return;}
                  await refresh();showResult(current.result,current.hostname);if(current.result.monitoring)setTimeout(followVerification,5000);
                }catch(error){review.innerHTML=`<div class="notice warning">${esc(error.message)}<p>Setup may still be running. Reopen this dialog and check the hostname and connector before retrying.</p></div>`;document.querySelectorAll('[data-domain-mode]').forEach(b=>b.disabled=false);}
              };poll();
            }catch(error){toast(error.message,true);if(review.querySelector('#publish-apply'))review.querySelector('#publish-apply').disabled=false;}
          };
        } catch(error){toast(error.message,true);}finally{if(button.isConnected)button.disabled=false;}
      };
    } catch(error){if(holder.isConnected)holder.innerHTML=`<div class="notice">${esc(error.message)}<p>Connect your Cloudflare token under Domains & DNS. It needs Zone Read, DNS Edit and Account Cloudflare Tunnel Edit.</p><button class="button" type="button" data-action="connect-cf">Connect Cloudflare</button></div>`;}
  }
  function status(project) {
    if(!project.domain)return '';
    const publication=project.publication;
    const label=!publication||publication.hostname!==project.domain?'Address saved · public access not verified':publication.portChanged?'Local port changed · review tunnel / proxy target and verify public HTTPS':publication.publicCheck.authenticationRequired?'Protected address configured · sign-in check required':publication.publicCheck.authenticated?'Protected remote sign-in verified':publication.publicCheck.ok?'Last public HTTPS check passed':'Public HTTPS verification pending · checked automatically';
    const sync=publication?.portChanged?` <button type="button" class="text-button" data-action="sync-tunnel-port" data-id="${esc(project.self?'haven':project.id)}">Sync tunnel port</button>`:'';
    return `<p class="fine-print" title="${publication?.checkedAt?esc(new Date(publication.checkedAt).toLocaleString('en-GB')):''}">${esc(label)}${sync}</p>`;
  }
  return {mount,status};
})();

