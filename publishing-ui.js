window.HavenPublishingUI = (() => {
  const say=(e,fallback)=>window.HavenDashboardUI.friendly(e,fallback);
  async function mount(holder,project) {
    holder.innerHTML=skeleton('lines',3);
    try {
      const options=await api(`/services/${project.id}/publishing`); if(!holder.isConnected)return;
      holder.innerHTML=`<p>Choose a domain you own and a subdomain for <strong>${esc(project.name)}</strong>. Stuurhut sets up the tunnel and DNS record.</p><form id="publish-editor"><div class="modal-bento-section"><div class="plan-section-title"><h3>Public address</h3><span class="subtle-pill">Cloudflare DNS</span></div><div class="form-grid"><div><label for="publish-zone">Your Cloudflare domain</label><select id="publish-zone" required><option value="">Select a domain</option>${options.zones.map(z=>`<option value="${esc(z.id)}" ${z.status!=='active'?'disabled':''}>${esc(z.name)}${z.status!=='active'?' · Nameserver setup pending':''}</option>`).join('')}</select></div><div><label for="publish-subdomain">Subdomain</label><div class="hostname-composer"><input id="publish-subdomain" placeholder="insta" maxlength="63" pattern="[A-Za-z0-9]([A-Za-z0-9\\-]*[A-Za-z0-9])?" title="Letters, numbers and hyphens. Cannot start or end with a hyphen."><span id="publish-base">.your-domain.com</span></div></div></div><small>Leave blank to use the root domain.</small><div class="hostname-preview" id="publish-address" aria-live="polite">Choose your domain above</div></div><div class="modal-bento-section"><div class="plan-section-title"><h3>Local route &amp; tunnel</h3><span class="subtle-pill">Outbound connector</span></div><div class="form-grid"><div><label for="publish-endpoint">Website process</label><select id="publish-endpoint" required>${options.endpoints.map(c=>`<option value="${esc(c.id)}" ${c.id==='frontend'?'selected':''}>${esc(c.name)} · port ${esc(c.port)}</option>`).join('')}</select></div><div><label for="publish-tunnel">Tunnel</label><select id="publish-tunnel"><option value="new">Create a new tunnel</option></select></div></div>${!options.endpoints.length?'<p class="notice">Configure a TCP port in the project startup plan before publishing.</p>':''}<p class="fine-print" id="publish-tunnel-help">A new connector runs through Stuurhut on this computer and starts with Stuurhut.</p><label class="setup-check" id="publish-download-row"><input id="publish-download" type="checkbox" checked><span>Download official cloudflared if it is not installed</span></label></div><p class="fine-print">Existing root-domain routes and DNS records are kept. If your site has public URL or login settings, add the new hostname there.</p><div class="modal-actions"><button type="button" class="button" data-action="close">Cancel</button><button type="submit" class="button primary" ${!options.endpoints.length?'disabled':''}>Review setup</button></div></form><div id="publish-review" aria-live="polite"></div>`;
      const form=holder.querySelector('form'), zone=form.querySelector('#publish-zone'), subdomain=form.querySelector('#publish-subdomain'), tunnel=form.querySelector('#publish-tunnel'), review=holder.querySelector('#publish-review');let generation=0;
      if(!project.self)form.querySelector('.modal-actions').insertAdjacentHTML('beforebegin','<label class="setup-check"><input id="publish-start" type="checkbox" checked><span>Start this website now and whenever Stuurhut starts</span></label>');
      const values=()=>({zone:zone.value,subdomain:subdomain.value,endpoint:form.querySelector('#publish-endpoint').value,tunnel:tunnel.value,allowDownload:form.querySelector('#publish-download').checked,startWebsite:form.querySelector('#publish-start')?.checked});
      const showResult=(result,hostname)=>{
        review.innerHTML=`<div class="notice"><strong>${result.publicCheck?.ok?'Website reachable':'Domain configured'}: ${esc(hostname)}</strong><p>${esc(result.message)}</p><a class="button primary" href="${esc(result.url)}" target="_blank" rel="noopener">Open website ${icon('arrow')}</a><p class="fine-print">${project.self?'Sign in with an allowed account and check that another account is refused.':form.querySelector('#publish-start')?.checked?'The website is started and set to start with Stuurhut. Check that login, images and API calls work at the new address.':'The website was left as it was. Start it if it is stopped.'}</p>${result.monitoring?'<p class="fine-print">Stuurhut keeps checking the public address, even after you close this dialog.</p><button class="button small" id="publish-verify">Check public HTTPS now</button>':''}</div>`;
        const verify=review.querySelector('#publish-verify');
        if(verify)verify.onclick=async()=>{verify.disabled=true;try{showResult(await api(`/services/${project.id}/publishing/verify`,'POST',{}),hostname);}catch(error){toast(say(error,'Could not check the website.'),true);if(verify.isConnected)verify.disabled=false;}};
      };
      const followVerification=async()=>{
        if(!holder.isConnected)return;
        try {const result=await api(`/services/${project.id}/publishing/status`);if(!holder.isConnected||!result)return;showResult(result,result.hostname);if(result.monitoring)setTimeout(followVerification,5000);}catch{/* Background verification continues if the dialog closes or polling fails. */}
      };
      const updateAddress=()=>{const base=options.zones.find(z=>z.id===zone.value)?.name;form.querySelector('#publish-base').textContent=base?'.'+base:'.your-domain.com';form.querySelector('#publish-address').textContent=base?`https://${subdomain.value.trim()?subdomain.value.trim()+'.':''}${base}`:'Choose your domain above';};
      zone.onchange=async()=>{
        updateAddress();const request=++generation;tunnel.innerHTML='<option value="new">Create a new tunnel</option>';tunnel.disabled=true;tunnel.classList.add('is-loading');
        form.querySelector('#publish-tunnel-help').innerHTML=skeletonInline('is-wide');
        try {
          const list=await api(`/services/${project.id}/publishing/tunnels`,'POST',{zone:zone.value});if(!form.isConnected||request!==generation)return;
          tunnel.insertAdjacentHTML('beforeend',list.map(t=>`<option value="${esc(t.id)}" ${t.config_src!=='cloudflare'?'disabled':''}>${esc(t.name)} · ${esc(t.status||'unknown')}${t.config_src!=='cloudflare'?' · Locally configured':''}</option>`).join(''));
          const preferred=list.find(t=>t.config_src==='cloudflare'&&t.status==='healthy'&&options.managedTunnels?.some(local=>local.id===t.id&&local.running));
          if(project.self && list.some(t=>t.id===project.tunnel && t.config_src==='cloudflare'))tunnel.value=project.tunnel;else if(preferred)tunnel.value=preferred.id;
          form.querySelector('#publish-download-row').hidden=tunnel.value!=='new';
          form.querySelector('#publish-tunnel-help').textContent=preferred?'A Stuurhut connector already running on this computer is selected. Websites can share it.':'Use an existing tunnel only if its connector runs on this computer. Locally configured tunnels can stay in place while Stuurhut creates a separate managed tunnel.';
        } catch(error){if(request===generation&&form.isConnected)form.querySelector('#publish-tunnel-help').textContent=say(error,'Could not load the tunnels for this domain. Choose the domain again to retry.');}
        finally{if(request===generation&&form.isConnected){tunnel.disabled=false;tunnel.classList.remove('is-loading');}}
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
                  if(current.state==='error'){form.hidden=false;review.innerHTML=`<div class="notice warning" role="alert">${esc(say(current.error,'Domain setup did not finish.'))}<p>Fix the issue and review the setup again. A newly created tunnel is reused on retry.</p></div>`;await refresh();return;}
                  await refresh();showResult(current.result,current.hostname);if(current.result.monitoring)setTimeout(followVerification,5000);
                }catch(error){review.innerHTML=`<div class="notice warning" role="alert">${esc(say(error,'Lost contact with the setup job.'))}<p>Setup may still be running. Reopen this dialog and check the hostname and connector before retrying.</p></div>`;document.querySelectorAll('[data-domain-mode]').forEach(b=>b.disabled=false);}
              };poll();
            }catch(error){toast(say(error,'Could not start the domain setup.'),true);if(review.querySelector('#publish-apply'))review.querySelector('#publish-apply').disabled=false;}
          };
        } catch(error){toast(say(error,'Could not review this setup.'),true);}finally{if(button.isConnected)button.disabled=false;}
      };
    } catch(error){if(holder.isConnected)holder.innerHTML=`<div class="notice" role="alert">${esc(say(error,'Could not load your Cloudflare domains.'))}<p>Connect your Cloudflare token under Domains & DNS. It needs Zone Read, DNS Edit and Account Cloudflare Tunnel Edit.</p><button class="button" type="button" data-cf-dialog>${state.integrations?.cloudflare?'Manage Cloudflare':'Connect Cloudflare'}</button></div>`;}
  }
  function status(project) {
    if(!project.domain)return '';
    const publication=project.publication;
    const label=!publication||publication.hostname!==project.domain?'Public access not verified yet':publication.portChanged?'Local port changed · review tunnel / proxy target and verify public HTTPS':publication.publicCheck.authenticationRequired?'Protected address configured · sign-in check required':publication.publicCheck.authenticated?'Protected remote sign-in verified':publication.publicCheck.ok?'Last public HTTPS check passed':'Public HTTPS verification pending · checked automatically';
    const sync=publication?.portChanged?` <button type="button" class="text-button" data-action="sync-tunnel-port" data-id="${esc(project.self?'haven':project.id)}">Sync tunnel port</button>`:'';
    const tone=publication&&publication.hostname===project.domain&&!publication.portChanged&&(publication.publicCheck.ok||publication.publicCheck.authenticated)?'success':'warning';
    return `<p class="publish-status" title="${publication?.checkedAt?esc(new Date(publication.checkedAt).toLocaleString('en-GB')):''}"><span class="ui-pill tone-${tone}">${esc(label)}</span>${sync}</p>`;
  }
  return {mount,status};
})();

