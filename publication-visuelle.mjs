const endpoint='https://api.github.com/repos/jeremylevrai/jerelogiciel/contents/';
const decode64=value=>new TextDecoder().decode(Uint8Array.from(atob(value.replace(/\s/g,'')),char=>char.charCodeAt(0)));
const encode64=value=>{let s='';for(const byte of new TextEncoder().encode(value))s+=String.fromCharCode(byte);return btoa(s)};
export function createPublisher({transport=fetch}={}){
  let credential='';
  async function github(name,options={}){const response=await transport(endpoint+encodeURIComponent(name),{...options,headers:{Accept:'application/vnd.github+json',...(credential?{Authorization:'Bearer '+credential}:{}),...options.headers}});const result=await response.json();if(!response.ok)throw Object.assign(Error(result.message||'La demande GitHub a échoué.'),{status:response.status});return result}
  return {
    async connect(token){credential=token;try{await github('catalogue.json')}catch(error){credential='';throw error}},
    disconnect(){credential=''},
    get connected(){return !!credential},
    async prepare(name,base){if(!credential)throw Error('Connecte une clé GitHub avant de publier.');if(!name||base===null)throw Error('Ce brouillon ancien ne possède pas de version de référence. Copie son contenu puis rouvre la page avant de publier.');let current;try{current=await github(name)}catch(error){if(error.status!==404||base!=='__NEW_PAGE__')throw error}if(base==='__NEW_PAGE__'&&current)throw Error('Cette adresse existe déjà sur GitHub.');if(current&&decode64(current.content)!==base)throw Error('La page sur GitHub a changé depuis l’ouverture. Conserve ton brouillon et vérifie la page avant de publier.');return current?.sha||null},
    async publish(name,content,sha){return github(name,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:'Modifier '+name+' avec l’éditeur visuel',content:encode64(content),...(sha?{sha}:{}),branch:'main'})})}
  };
}
