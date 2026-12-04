const STORE='jerelogiciel.github.drafts.v1';
const HISTORY='jerelogiciel.github.history.v1';
const API='https://api.github.com/repos/jeremylevrai/jerelogiciel';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const encode=text=>{const bytes=new TextEncoder().encode(text);let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);return btoa(binary);};
const decode=text=>new TextDecoder().decode(Uint8Array.from(atob(text.replace(/\s/g,'')),c=>c.charCodeAt(0)));
const fail=(status,message)=>Object.assign(new Error(message),{status});
const reserved=new Set(['index','admin','contact','preview','404','api','assets','captures','uploads']);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function safeURL(value,mail=false){
  if(!value)return '';
  if(/^\/?captures\/[a-zA-Z0-9._-]+$/.test(value))return value.replace(/^\//,'');
  if(mail&&/^mailto:[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value))return value;
  try{const u=new URL(value);if(u.protocol==='https:'&&!u.username&&!u.password)return u.href;}catch{}
  throw fail(400,'Utilise une adresse HTTPS valide pour les liens et les images.');
}
export function validate(data){
  if(typeof data.title!=='string'||!data.title.trim()||data.title.length>160)throw fail(400,'Indique un titre de 160 caractères maximum.');
  if(typeof data.slug!=='string'||!data.slug.match(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)||data.slug.length>90||reserved.has(data.slug))throw fail(400,'Adresse invalide ou réservée.');
  const text=(key,max)=>{if(data[key]!==undefined&&(typeof data[key]!=='string'||data[key].length>max))throw fail(400,'Texte trop long ou invalide.');return (data[key]||'').trim();};
  if((data.images||[]).length>12||(data.links||[]).length>30)throw fail(400,'Trop de captures ou de liens.');
  return {slug:data.slug,title:data.title.trim(),kind:data.kind==='software'?'software':'page',summary:text('summary',800),body:text('body',50000),category:text('category',100),version:text('version',50),menuLabel:text('menuLabel',80),download:safeURL(data.download),images:(data.images||[]).map(x=>safeURL(x)),links:(data.links||[]).map(link=>({label:String(link.label||'').slice(0,160),url:safeURL(link.url,true)})),menu:!!data.menu};
}
export function navigation(items){return `<nav class="nav" aria-label="Navigation"><a href="index.html#logiciels">Logiciels</a>${items.filter(p=>p.menu).map(p=>`<a href="${esc(p.slug)}.html">${esc(p.menuLabel||(p.slug==='apropos'?'À propos':p.title))}</a>`).join('')}<a href="contact.html">Contact</a></nav>`;}
export function decorate(html,items){
  return html.replace(/<link rel="stylesheet" href="control.css">/g,'').replace(/<p class="wrap"><a href="admin.html">Centre de contrôle<\/a><\/p>/g,'').replace(/<nav class="nav"[\s\S]*?<\/nav>/,navigation(items)).replace('</head>','<link rel="stylesheet" href="control.css"></head>')
    .replace('</footer>','<p class="wrap"><a href="admin.html">Centre de contrôle</a></p></footer>');
}
export function renderPage(p,items=[]){
  const blocks=String(p.body||'').split(/\n\s*\n/).filter(Boolean).map(block=>block.startsWith('## ')?`<h2>${esc(block.slice(3))}</h2>`:block.split('\n').every(l=>l.startsWith('- '))?`<ul>${block.split('\n').map(l=>`<li>${esc(l.slice(2))}</li>`).join('')}</ul>`:`<p>${esc(block).replace(/\n/g,'<br>')}</p>`).join('');
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="${esc(p.summary)}"><title>${esc(p.title)} — JERELOGICIEL</title><link rel="stylesheet" href="cms-public.css"><link rel="stylesheet" href="control.css"></head><body><header class="wrap top"><a class="brand" href="index.html"><i>J</i><span>JERE<b>LOGICIEL</b></span></a>${navigation(items)}</header><main class="wrap readable"><p class="eyebrow">${esc(p.category||(p.kind==='software'?'LOGICIEL':'JERELOGICIEL'))}</p><h1>${esc(p.title)}</h1><p class="lead">${esc(p.summary)}</p>${p.version?`<p>Version ${esc(p.version)}</p>`:''}<div class="prose">${blocks}</div><div class="shots">${(p.images||[]).map(src=>`<img src="${esc(src)}" alt="Aperçu de ${esc(p.title)}" loading="lazy">`).join('')}</div>${p.download?`<p><a class="btn" href="${esc(p.download)}">Télécharger</a></p>`:''}<div class="actions">${(p.links||[]).map(link=>`<a class="button secondary" href="${esc(link.url)}">${esc(link.label)}</a>`).join('')}</div></main><footer class="wrap"><p>JERELOGICIEL · Jeremylevrais</p><a href="admin.html">Centre de contrôle</a></footer></body></html>`;
}
export function renderHome(html,items){
  const cards=items.filter(p=>p.kind==='software').map(p=>`<article class="card"><span class="cat">${esc(p.category||'LOGICIEL')}</span><h3><a href="${esc(p.slug)}.html">${esc(p.title)}</a></h3><p>${esc(p.summary)}</p><a class="label" href="${esc(p.slug)}.html">Découvrir</a></article>`).join('');
  return decorate(html.replace(/<div class="grid">[\s\S]*?<\/div><p class="note">/,`<div class="grid">${cards}</div><p class="note">`),items);
}

export function createCMS({transport=fetch,storage=localStorage}={}){
  let credential='',authenticated=false,remote=[];
  const read=(key,fallback)=>{try{return JSON.parse(storage.getItem(key))||fallback;}catch{return fallback;}};
  const save=(key,value)=>{try{storage.setItem(key,JSON.stringify(value));}catch{throw fail(507,'Le navigateur ne peut pas conserver le brouillon. Libère de l’espace ou autorise le stockage de ce site.');}};
  async function github(resource,options={}){
    const response=await transport(API+resource,{...options,headers:{Accept:'application/vnd.github+json','Content-Type':'application/json',...(credential?{Authorization:'Bearer '+credential}:{}),...options.headers}});
    const result=await response.json();if(!response.ok)throw fail(response.status,result.message||'La demande GitHub a échoué.');return result;
  }
  async function file(name,ref='main'){
    const result=await github('/contents/'+encodeURIComponent(name)+'?ref='+encodeURIComponent(ref));
    if(result.encoding!=='base64')throw fail(413,'Ce fichier est trop volumineux pour l’éditeur.');return decode(result.content);
  }
  async function catalogue(ref='main'){
    if(credential)return JSON.parse(await file('catalogue.json',ref)).pages;
    const response=await transport('catalogue.json',{cache:'no-store'});if(!response.ok)throw fail(503,'Le catalogue du site est indisponible.');return (await response.json()).pages;
  }
  async function pages(){
    remote=await catalogue();let records=read(STORE,[]);
    for(const entry of remote){let row=records.find(p=>p.id===entry.id);if(!row){row={id:entry.id,draft:entry.content,live:entry.content,basePublished:entry.content,revision:1,updated:new Date().toISOString()};records.push(row);}else{if(same(row.draft,row.live)){row.draft=entry.content;row.basePublished=entry.content;}row.live=entry.content;}}
    for(const row of records)if(row.live&&!remote.some(p=>p.id===row.id))row.live=null;
    if(!records.some(p=>p.draft.slug==='jlink'))records.unshift({id:'jlink-preparation',draft:{slug:'jlink',title:'JLink',kind:'software',summary:'',body:'',images:[],links:[],download:'',menu:false},live:null,basePublished:null,revision:1,updated:new Date().toISOString()});
    save(STORE,records);return records.sort((a,b)=>b.updated.localeCompare(a.updated));
  }
  function record(id){const records=read(STORE,[]),row=records.find(p=>p.id===id);if(!row)throw fail(404,'Page introuvable.');return {records,row};}
  function history(id){return read(HISTORY,{})[id]||[];}
  async function publish(id,hide=false){
    if(!credential)throw fail(401,'Pour publier, connecte une clé GitHub limitée au dépôt jerelogiciel. Tes brouillons restent conservés sur cet appareil.');
    const {row}=record(id),head=await github('/git/ref/heads/main'),commit=await github('/git/commits/'+head.object.sha),latest=await catalogue(head.object.sha),entry=latest.find(p=>p.id===id);
    if(!same(entry?.content||null,row.basePublished||null))throw fail(409,'La page a changé sur GitHub depuis le début de ce brouillon. Exporte ton texte avant de recharger la version publiée.');
    const clean=validate(row.draft);
    if(latest.some(p=>p.id!==id&&p.content.slug===clean.slug))throw fail(409,'Cette adresse est déjà publiée.');
    const next=latest.filter(p=>p.id!==id);if(!hide)next.push({id,content:clean});const items=next.map(p=>p.content);
    for(const entry of latest){const existing=await file(entry.content.slug+'.html',head.object.sha);if(/name=["']jerelogiciel-visual-editor["']/.test(existing))throw fail(409,'Une page a été modifiée dans l’éditeur visuel. Pour préserver ses changements, utilise l’éditeur visuel.');}
    const tree=[{path:'catalogue.json',mode:'100644',type:'blob',content:JSON.stringify({version:1,pages:next},null,2)+'\n'}];
    const home=await file('index.html',head.object.sha);if(/name=["']jerelogiciel-visual-editor["']/.test(home))throw fail(409,'L’accueil a été modifié dans l’éditeur visuel. Pour éviter de perdre ces changements, la publication depuis l’ancien éditeur est désactivée.');tree.push({path:'index.html',mode:'100644',type:'blob',content:renderHome(home,items)});
    for(const page of items){
      let html;
      if(page.legacy){html=await file(page.legacy,head.object.sha);html=html.replace(/<link rel="stylesheet" href="control.css">/g,'');html=decorate(html,items);}else html=renderPage(page,items);
      tree.push({path:page.slug+'.html',mode:'100644',type:'blob',content:html});
    }
    for(const name of ['contact.html','admin.html'])tree.push({path:name,mode:'100644',type:'blob',content:decorate(await file(name,head.object.sha),items)});
    // Supprimer l’ancienne adresse dans le même commit, tout en gardant l’historique Git.
    if(entry&&(hide||entry.content.slug!==clean.slug)&&!items.some(p=>p.slug===entry.content.slug))tree.push({path:entry.content.slug+'.html',mode:'100644',type:'blob',sha:null});
    const result=await github('/git/trees',{method:'POST',body:JSON.stringify({base_tree:commit.tree.sha,tree})});
    const created=await github('/git/commits',{method:'POST',body:JSON.stringify({message:(hide?'Masquer ':'Publier ')+clean.title+' depuis le centre JERELOGICIEL',tree:result.sha,parents:[head.object.sha]})});
    await github('/git/refs/heads/main',{method:'PATCH',body:JSON.stringify({sha:created.sha,force:false})});
    const {records,row:current}=record(id);if(entry){const all=read(HISTORY,{});all[id]=[{id:Date.now(),created:new Date().toISOString(),content:entry.content},...(all[id]||[])].slice(0,20);save(HISTORY,all);}
    current.live=hide?null:clean;current.basePublished=current.live;current.draft=clean;current.revision++;current.updated=new Date().toISOString();save(STORE,records);
    return {ok:true,revision:current.revision,commit:created.sha};
  }
  const result=value=>({ok:true,status:200,json:async()=>value});
  async function request(url,options={}){
    try{
      const method=options.method||'GET',body=options.body?JSON.parse(options.body):{};
      if(url==='/api/session')return result({authenticated,setup:false,localSetup:false,githubOnly:true,mailReady:false,contactEmail:'jeremy@jeremylevrai.pro'});
      if(url==='/api/login'){
        const candidate=String(body.password||'').trim();
        if(candidate){if(!candidate.startsWith('github_pat_'))throw fail(400,'Utilise une clé GitHub fine-grained limitée au dépôt, pas ton mot de passe GitHub.');credential=candidate;try{const repo=await github('');if(!repo.permissions?.push&&!repo.permissions?.admin&&!repo.permissions?.maintain)throw fail(403,'Cette clé ne permet pas de publier dans ce dépôt.');}catch(error){credential='';throw error;}}
        authenticated=true;return result({authenticated:true,githubOnly:true,canPublish:!!credential,mailReady:false});
      }
      if(url==='/api/logout'){credential='';authenticated=false;return result({ok:true});}
      if(!authenticated)throw fail(401,'Ouvre ton espace de gestion pour continuer.');
      if(url==='/api/admin/pages'&&method==='GET')return result(await pages());
      if(url==='/api/admin/pages'&&method==='POST'){
        const clean=validate(body),records=read(STORE,[]);if(records.some(p=>p.draft.slug===clean.slug||p.live?.slug===clean.slug))throw fail(409,'Cette adresse est déjà utilisée.');
        const row={id:crypto.randomUUID(),draft:clean,live:null,basePublished:null,revision:1,updated:new Date().toISOString()};records.push(row);save(STORE,records);return result({id:row.id,revision:1});
      }
      const match=url.match(/^\/api\/admin\/pages\/([\w-]+)(?:\/(publish|unpublish|history|restore))?$/);
      if(match){const [,id,action]=match,{records,row}=record(id);
        if(action==='history')return result(history(id));
        if(body.revision!==row.revision)throw fail(409,'Le brouillon a changé dans un autre onglet.');
        if(action==='publish'||action==='unpublish')return result(await publish(id,action==='unpublish'));
        if(action==='restore'){const old=history(id).find(p=>p.id===Number(body.historyId));if(!old)throw fail(404,'Version introuvable.');row.draft=old.content;}
        else{const clean=validate(body);if(records.some(p=>p.id!==id&&(p.draft.slug===clean.slug||p.live?.slug===clean.slug)))throw fail(409,'Cette adresse est déjà utilisée.');row.draft=clean;}
        row.revision++;row.updated=new Date().toISOString();save(STORE,records);return result({id,revision:row.revision});
      }
      if(url==='/api/admin/threads')return result([]);
      if(url==='/api/admin/mail')return result({configured:false,contactEmail:'jeremy@jeremylevrai.pro',queue:[]});
      throw fail(404,'Cette fonction n’est pas disponible sur GitHub Pages.');
    }catch(error){return {ok:false,status:error.status||500,json:async()=>({error:error.status===401?error.message:error.message||'La demande a échoué.'})};}
  }
  async function upload(file){
    if(!credential)throw fail(401,'Connecte une clé GitHub pour importer une capture.');
    if(!/\.(png|jpe?g|webp|gif)$/i.test(file.name))throw fail(400,'Pour un installateur, utilise GitHub Releases et colle son lien de téléchargement.');
    if(file.size>10*1024*1024)throw fail(413,'La capture doit faire moins de 10 Mio.');
    const bytes=new Uint8Array(await file.arrayBuffer());let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);
    const name=crypto.randomUUID()+file.name.slice(file.name.lastIndexOf('.')).toLowerCase(),url='captures/'+name;
    await github('/contents/'+url,{method:'PUT',body:JSON.stringify({message:'Ajouter une capture depuis JERELOGICIEL',content:btoa(binary),branch:'main'})});return {url,name:file.name,size:file.size};
  }
  function preview(id){const row=record(id).row;return renderPage(row.draft,read(STORE,[]).filter(p=>p.live).map(p=>p.live));}
  return {request,upload,preview};
}
if(typeof window!=='undefined')window.githubCMS=createCMS();
