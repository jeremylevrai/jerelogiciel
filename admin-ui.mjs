'use strict';
const $ = id => document.getElementById(id);
const e = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date = value => new Date(value).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'});
let state={},pages=[],threads=[],editing=null,currentThread=null,dirty=false,activeTab='pages',lastMessages='';
let busy=false,uploading=false,refreshing=false;
function notice(text,error=false){$('notice').textContent=text;$('notice').classList.toggle('error',error);$('notice').hidden=!text;}
async function api(url,options={}){
  const headers={'Content-Type':'application/json',...options.headers};
  if(state.csrf)headers['X-CSRF-Token']=state.csrf;
  const response=await window.githubCMS.request(url,{...options,headers});
  const result=await response.json();
  if(!response.ok){if(response.status===401){state.authenticated=false;renderAuth();}throw new Error(result.error||'La demande a échoué.');}
  return result;
}
async function run(action){if(busy)return;busy=true;const controls=[...document.querySelectorAll('button')];controls.forEach(b=>b.disabled=true);try{await action();}catch(err){notice(err.message,true);}finally{busy=false;controls.forEach(b=>{if(b.isConnected)b.disabled=false;});syncControls();}}
function syncControls(){
  $('publish-page').disabled=uploading;
  $('unpublish-page').hidden=!editing?.live;
  $('reply-button').disabled=!!currentThread?.closed||(currentThread?.channel==='contact'&&!state.mailReady);
  $('retry-mail').disabled=!state.mailReady;
  $('auth-button').disabled=state.setup&&!state.localSetup;
}
function renderAuth(){
  $('auth').hidden=!!state.authenticated;$('workspace').hidden=!state.authenticated;
  $('auth-title').textContent='Connexion à GitHub';
  $('auth-button').textContent=state.setup?'Créer mon accès privé':'Se connecter';
  $('password').autocomplete='off';
  $('auth-help').textContent='Pour publier, utilise une clé limitée au dépôt jerelogiciel. Tu peux aussi préparer des pages sans clé et les publier plus tard.';
  syncControls();
}
$('auth-form').addEventListener('submit',event=>{event.preventDefault();run(async()=>{state={...state,...await api(state.setup?'/api/setup':'/api/login',{method:'POST',body:JSON.stringify({password:$('password').value})})};$('password').value='';state.setup=false;notice('Connexion réussie.');renderAuth();await loadAll();});});
$('logout').addEventListener('click',()=>run(async()=>{if(dirty&&!confirm('Fermer la session sans enregistrer les modifications ?'))return;await api('/api/logout',{method:'POST',body:'{}'});state.authenticated=false;state.csrf='';pages=[];threads=[];editing=null;currentThread=null;dirty=false;$('page-form').reset();$('editor').hidden=true;$('reply-body').value='';$('conversation').hidden=true;$('page-list').replaceChildren();$('thread-list').replaceChildren();$('chat-messages').replaceChildren();renderAuth();notice('Tu es déconnecté.');}));
document.querySelectorAll('[data-tab]').forEach(button=>button.addEventListener('click',()=>run(async()=>{activeTab=button.dataset.tab;document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-current',b===button?'page':'false'));for(const name of ['pages','messages','settings'])$('tab-'+name).hidden=name!==activeTab;if(activeTab==='messages')await loadThreads();if(activeTab==='settings')await loadSettings();})));
async function loadAll(){await Promise.all([loadPages(),loadThreads()]);}
async function loadPages(){pages=await api('/api/admin/pages');renderPages();}
function renderPages(){
  const query=$('page-search').value.toLocaleLowerCase('fr'),filter=$('page-filter').value;
  const filtered=pages.filter(p=>(p.draft.title+' '+p.draft.slug).toLocaleLowerCase('fr').includes(query)&&(filter==='all'||filter==='draft'&&!p.live||filter===p.draft.kind));
  $('page-list').innerHTML=filtered.length?filtered.map(p=>`<article class="page-item"><span class="status-label ${p.live?'live':''}">${p.live?(JSON.stringify(p.live)===JSON.stringify(p.draft)?'Publié':'Modifications en brouillon'):'Brouillon privé'}</span><h3>${e(p.draft.title)}</h3><p>${p.draft.kind==='software'?'Logiciel':'Page'} · /${e(p.draft.slug)}.html</p><p>${e(p.draft.summary||'Présentation à compléter.')}</p><button type="button" data-edit="${p.id}" class="secondary">Modifier</button></article>`).join(''):'<p class="empty">Aucune page ne correspond à ta recherche.</p>';
  $('page-list').querySelectorAll('[data-edit]').forEach(button=>button.addEventListener('click',()=>run(()=>editPage(button.dataset.edit))));
}
$('page-search').addEventListener('input',renderPages);$('page-filter').addEventListener('change',renderPages);
function abandon(){return !dirty||confirm('Quitter l’éditeur sans enregistrer les modifications ?');}
async function editPage(id){
  if(!abandon())return;
  editing=id?pages.find(p=>p.id===id):null;const p=editing?.draft||{title:'',slug:'',kind:'page',summary:'',body:'',category:'',version:'',download:'',images:[],menu:false};
  const form=$('page-form');form.reset();for(const name of ['title','slug','kind','summary','body','category','version','download'])form.elements[name].value=p[name]||'';
  form.elements.images.value=(p.images||[]).join('\n');form.elements.menu.checked=!!p.menu;
  form.elements.links.value=(p.links||[]).map(link=>link.label+' | '+link.url).join('\n');
  form.elements.menuLabel.value=p.menuLabel||(p.slug==='apropos'?'À propos':'');
  $('editor-title').textContent=id?`Modifier ${p.title}`:'Nouvelle page';
  $('publication-state').textContent=editing?.live?'La version publiée reste visible jusqu’à ta prochaine publication. Tes brouillons restent sur cet appareil.':'Ce brouillon est conservé dans ce navigateur tant que tu ne le publies pas.';
  $('editor').hidden=false;dirty=false;syncControls();await loadHistory();$('editor').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});form.elements.title.focus({preventScroll:true});
}
$('new-page').addEventListener('click',()=>run(()=>editPage(null)));
$('close-editor').addEventListener('click',()=>{if(abandon()){$('editor').hidden=true;editing=null;dirty=false;}});
$('page-form').addEventListener('input',()=>{dirty=true;});
$('page-form').elements.title.addEventListener('input',()=>{if(!editing){$('page-form').elements.slug.value=$('page-form').elements.title.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');}});
function draft(){const form=$('page-form'),data={};for(const name of ['title','slug','kind','summary','body','category','version','download','menuLabel'])data[name]=form.elements[name].value;data.images=form.elements.images.value.split('\n').map(s=>s.trim()).filter(Boolean);data.links=form.elements.links.value.split('\n').filter(line=>line.trim()).map(line=>{const separator=line.indexOf('|');if(separator<1)throw new Error('Chaque lien doit contenir un libellé et une adresse séparés par |.');return {label:line.slice(0,separator).trim(),url:line.slice(separator+1).trim()};});data.menu=form.elements.menu.checked;if(editing)data.revision=editing.revision;return data;}
async function save(){
  if(uploading)throw new Error('Attends la fin de l’import du fichier.');
  if(!$('page-form').reportValidity())return false;
  const data=draft(),wasNew=!editing;
  const result=await api(wasNew?'/api/admin/pages':'/api/admin/pages/'+editing.id,{method:wasNew?'POST':'PUT',body:JSON.stringify(data)});
  await loadPages();editing=pages.find(p=>p.id===result.id);dirty=false;$('editor-title').textContent=`Modifier ${data.title}`;syncControls();return true;
}
$('page-form').addEventListener('submit',event=>{event.preventDefault();run(async()=>{if(await save())notice('Brouillon enregistré.');});});
$('preview-page').addEventListener('click',()=>{
  // Ouvrir la fenêtre pendant le clic pour respecter les bloqueurs de fenêtres.
  const win=window.open('about:blank','_blank');if(win)win.opener=null;
  run(async()=>{try{if((dirty||!editing)&&!await save()){win?.close();return;}if(win)win.location.href='preview.html#'+editing.id;else notice('L’aperçu a été bloqué par le navigateur. Autorise l’ouverture d’un nouvel onglet.');}catch(err){win?.close();throw err;}});
});
$('publish-page').addEventListener('click',()=>run(async()=>{if(!await save())return;const result=await api('/api/admin/pages/'+editing.id+'/publish',{method:'POST',body:JSON.stringify({revision:editing.revision})});editing.revision=result.revision;await loadPages();editing=pages.find(p=>p.id===editing.id);await loadHistory();syncControls();$('publication-state').textContent='La publication est enregistrée sur GitHub. La mise à jour du site peut prendre quelques minutes.';notice('Publication envoyée à GitHub. Le site sera actualisé après son déploiement.');}));
$('unpublish-page').addEventListener('click',()=>run(async()=>{if(!editing?.live||!confirm('Masquer cette page pour les visiteurs ? Elle restera disponible dans tes brouillons.'))return;await api('/api/admin/pages/'+editing.id+'/unpublish',{method:'POST',body:JSON.stringify({revision:editing.revision})});await loadPages();editing=pages.find(p=>p.id===editing.id);syncControls();$('publication-state').textContent='Page masquée du site. Le brouillon reste disponible.';notice('Page masquée.');}));
async function loadHistory(){
  if(!editing){$('history-list').innerHTML='<p class="muted">Les anciennes publications apparaîtront ici.</p>';return;}
  const history=await api('/api/admin/pages/'+editing.id+'/history');
  $('history-list').innerHTML=history.length?history.map(h=>`<div class="history-row"><span>${e(h.content.title)} · ${date(h.created)}</span><button type="button" class="secondary" data-restore="${h.id}">Restaurer en brouillon</button></div>`).join(''):'<p class="muted">Aucune publication précédente.</p>';
  $('history-list').querySelectorAll('[data-restore]').forEach(button=>button.addEventListener('click',()=>run(async()=>{if(!abandon())return;await api('/api/admin/pages/'+editing.id+'/restore',{method:'POST',body:JSON.stringify({revision:editing.revision,historyId:Number(button.dataset.restore)})});dirty=false;const id=editing.id;await loadPages();await editPage(id);notice('Version restaurée en brouillon. Tu peux la vérifier avant de publier.');})));
}
async function upload(file,image){
  if(!file||uploading)return;uploading=true;$('upload-state').textContent='Import du fichier en cours…';syncControls();
  try{
    const result=await window.githubCMS.upload(file);
    const form=$('page-form');if(image)form.elements.images.value=[form.elements.images.value,result.url].filter(Boolean).join('\n');else form.elements.download.value=result.url;
    dirty=true;$('upload-state').textContent=`${file.name} importé. Enregistre le brouillon pour le conserver dans la page.`;
  }catch(err){notice(err.message,true);$('upload-state').textContent='Import interrompu.';}finally{uploading=false;syncControls();}
}
$('upload-image').addEventListener('change',event=>upload(event.target.files[0],true));$('upload-download').addEventListener('change',event=>upload(event.target.files[0],false));
async function loadThreads(){threads=await api('/api/admin/threads');$('unread-count').textContent=threads.filter(t=>t.unread&&!t.closed).length||'';renderThreads();}
function renderThreads(){
  const filter=$('message-filter').value;
  const items=threads.filter(t=>filter==='all'||filter==='unread'&&t.unread&&!t.closed||filter==='closed'&&t.closed||filter===t.channel);
  $('thread-list').innerHTML=items.length?items.map(t=>`<button type="button" class="thread ${t.unread?'unread':''}" aria-current="${currentThread?.id===t.id}" data-thread="${t.id}"><strong>${e(t.subject)}</strong><span>${e(t.name)} · ${t.channel==='chat'?'Chat du site':'Contact par e-mail'}${t.closed?' · Terminé':''}</span><span>${date(t.updated)}${t.unread?' · Non lu':''}</span></button>`).join(''):'<p class="empty">Aucun message pour le moment.</p>';
  $('thread-list').querySelectorAll('[data-thread]').forEach(button=>button.addEventListener('click',()=>run(async()=>{if(currentThread?.id!==button.dataset.thread&&$('reply-body').value&&!confirm('Changer de conversation sans envoyer cette réponse ?'))return;const changed=currentThread?.id!==button.dataset.thread;await openThread(button.dataset.thread);if(changed)$('reply-body').value='';})));
}
function bubble(message){return `<article class="bubble ${message.author==='admin'?'admin':''}"><small>${message.author==='admin'?'Toi':'Visiteur'} · ${date(message.created)}</small><p>${e(message.body)}</p>${message.mail_status!=='none'?`<small class="delivery">${message.mail_status==='sent'?'E-mail accepté par le service d’envoi':'E-mail en attente d’envoi'}</small>`:''}</article>`;}
async function openThread(id){
  const t=await api('/api/admin/threads/'+id),changed=currentThread?.id!==id;currentThread=t;$('conversation').hidden=false;$('thread-title').textContent=t.subject;$('thread-person').textContent=t.name+(t.email?' · '+t.email:'');
  const signature=JSON.stringify(t.messages);if(changed||signature!==lastMessages){lastMessages=signature;const box=$('chat-messages'),bottom=changed||box.scrollHeight-box.scrollTop-box.clientHeight<60;box.innerHTML=t.messages.map(bubble).join('');if(bottom)box.scrollTop=box.scrollHeight;}
  $('close-thread').textContent=t.closed?'Rouvrir':'Terminer';$('reply-mailto').hidden=t.channel!=='contact';$('reply-mailto').href='mailto:'+encodeURIComponent(t.email)+'?subject='+encodeURIComponent('Re: '+t.subject);
  $('reply-body').disabled=!!t.closed;$('reply-help').textContent=t.closed?'Conversation terminée. Rouvre-la pour répondre.':t.channel==='contact'?(state.mailReady?'La réponse sera envoyée par e-mail et conservée ici.':'L’envoi depuis le centre doit être configuré. Le bouton « Répondre par e-mail » ouvre ta messagerie habituelle.'):'La réponse apparaîtra dans la conversation du visiteur.';
  syncControls();await loadThreads();
}
$('message-filter').addEventListener('change',renderThreads);$('refresh-messages').addEventListener('click',()=>run(async()=>{await loadThreads();if(currentThread)await openThread(currentThread.id);}));
$('reply-form').addEventListener('submit',event=>{event.preventDefault();run(async()=>{if(!currentThread)return;const result=await api('/api/admin/threads/'+currentThread.id+'/messages',{method:'POST',body:JSON.stringify({body:$('reply-body').value})});$('reply-body').value='';notice(result.mailStatus==='pending'?'Réponse enregistrée, envoi par e-mail en attente.':'Réponse envoyée sur le chat.');await openThread(currentThread.id);});});
$('close-thread').addEventListener('click',()=>run(async()=>{if(!currentThread)return;await api('/api/admin/threads/'+currentThread.id+'/close',{method:'POST',body:JSON.stringify({closed:!currentThread.closed})});await openThread(currentThread.id);}));
async function loadSettings(){const mail=await api('/api/admin/mail'),pending=mail.queue.filter(x=>x.state==='pending');$('mail-settings').innerHTML=`<h3>Contact par e-mail</h3><p>${mail.configured?'Service d’envoi configuré.':'Service d’envoi à configurer sur le serveur.'}</p><p>Adresse de contact : ${e(mail.contactEmail||'à renseigner')}</p><p>${pending.length} e-mail(s) en attente.</p>${pending.some(x=>x.attempts>=5)?'<p class="notice error">Certains envois ont échoué plusieurs fois. Vérifie la configuration avant de réessayer.</p>':''}`;syncControls();}
$('retry-mail').addEventListener('click',()=>run(async()=>{await api('/api/admin/mail/retry',{method:'POST',body:'{}'});notice('Nouvelle tentative d’envoi lancée.');await loadSettings();}));
window.addEventListener('beforeunload',event=>{if(dirty||uploading){event.preventDefault();event.returnValue='';}});
setInterval(async()=>{if(state.githubOnly||!state.authenticated||document.hidden||busy||refreshing)return;refreshing=true;try{if(activeTab==='messages'&&currentThread)await openThread(currentThread.id);else await loadThreads();}catch(err){notice(err.message,true);}finally{refreshing=false;}},5000);
(async()=>{try{state=await api('/api/session');renderAuth();if(state.authenticated)await loadAll();}catch(err){notice(err.message,true);}})();

$('draft-mode').addEventListener('click',()=>run(async()=>{state={...state,...await (await window.githubCMS.request('/api/login',{method:'POST',body:'{}'})).json()};renderAuth();await loadAll();notice('Édition locale ouverte. Les brouillons restent dans ce navigateur. Une clé GitHub sera nécessaire pour publier.');}));
