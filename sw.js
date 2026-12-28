/* TKE MAINTENANCE · service worker de la ENTRADA POR LOGIN.
   La app no está publicada: sus archivos están en el almacén privado de Supabase (bucket «app») y aquí se sirven como si estuvieran
   en esta dirección, solo después de iniciar sesión con una cuenta autorizada.
   · Abrir la dirección → pantalla de entrada (index.html de esta carpeta). Si hay sesión válida, descarga lo que falte y da un «pase»
     de un solo uso; la recarga siguiente ya abre la app.
   · Cada archivo se guarda por su huella (sha-256): al salir una versión solo se descarga lo que ha cambiado.
   · Sin cobertura se abre la última versión descargada. Además: notificaciones push, igual que antes. */
importScripts("config.js");
const BASE=new URL("./",self.location.href).href,CF="pbb-acceso-f",CS="pbb-acceso-s",CD="pbb-acceso-cdn",CI="pbb-acceso-fotos",PASE=30000;
const TIPO={html:"text/html; charset=utf-8",js:"application/javascript; charset=utf-8",json:"application/json; charset=utf-8",webmanifest:"application/manifest+json",css:"text/css; charset=utf-8",svg:"image/svg+xml",png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",webp:"image/webp",ico:"image/x-icon",pdf:"application/pdf",txt:"text/plain; charset=utf-8",md:"text/plain; charset=utf-8",mp3:"audio/mpeg",wav:"audio/wav"};
const PUB=new Set(["sw.js","config.js","icon-180.png","icon-192.png","icon-512.png","manifest.webmanifest"]);
const clave=k=>BASE+"__e/"+k;
const lee=async k=>{try{const r=await (await caches.open(CS)).match(clave(k));return r?await r.json():null}catch(e){return null}};
const pon=async(k,v)=>(await caches.open(CS)).put(clave(k),new Response(JSON.stringify(v)));
const quita=async k=>(await caches.open(CS)).delete(clave(k));
let MAN=null,TOK="";
const manifiesto=async()=>MAN||(MAN=await lee("man"));
const token=async()=>TOK||(TOK=(await lee("tok"))||"");
self.addEventListener("install",()=>self.skipWaiting());
/* al activarse borra las copias que dejó la app cuando era pública; las miniaturas de planos se quedan */
self.addEventListener("activate",e=>e.waitUntil((async()=>{if(!/\/acceso\/$/.test(BASE)){for(const k of await caches.keys())if(/^pbb-tke-v/.test(k))await caches.delete(k)}await self.clients.claim()})()));

const baja=(sha,tk)=>fetch(PBB.url+"/storage/v1/object/authenticated/app/f/"+sha,{headers:{apikey:PBB.key,Authorization:"Bearer "+tk},cache:"no-store"});
let PIDE=null;const pideToken=()=>PIDE||(PIDE=pideT().finally(()=>{PIDE=null}));const pideT=async()=>{const cs=await self.clients.matchAll({type:"window",includeUncontrolled:true});if(!cs.length)return"";const viejo=TOK;TOK="";cs.forEach(c=>c.postMessage({t:"pideToken"}));
 for(let i=0;i<30;i++){await new Promise(r=>setTimeout(r,100));if(TOK)return TOK}TOK=viejo;return""};
/* un archivo por su huella: del móvil o, si falta, del almacén privado */
async function trae(f,insiste){const c=await caches.open(CF),k=BASE+"__f/"+f[0];const m=await c.match(k);if(m)return m;
 let r=await baja(f[0],await token());if(!r.ok&&insiste){const t=await pideToken();if(t)r=await baja(f[0],t)}
 if(!r.ok)throw new Error("HTTP "+r.status);
 const cuerpo=f[1]?await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer():await r.arrayBuffer();
 const res=new Response(cuerpo,{headers:{"Content-Length":String(cuerpo.byteLength)}});await c.put(k,res.clone());return res}
/* v1458: fotos de componentes. En las fichas sigue su dirección de siempre (…/object/public/componentes/…), pero el almacén es privado:
   se piden aquí con la sesión y se guardan en el móvil (cada foto tiene un nombre único, no cambia) */
const FOTO=PBB.url+"/storage/v1/object/public/componentes/";
async function foto(url){const c=await caches.open(CI),k=url.split("?")[0],m=await c.match(k);if(m)return m;
 const pide=t=>fetch(k.replace("/object/public/","/object/authenticated/"),{headers:{apikey:PBB.key,Authorization:"Bearer "+t}});
 try{let t=await token();if(!t)t=await pideToken();if(!t)return new Response("Sin sesión",{status:401});let r=await pide(t);if(!r.ok){const n=await pideToken();if(n&&n!==t)r=await pide(n)}
  if(!r.ok)return new Response("No disponible",{status:r.status});
  const res=new Response(await r.arrayBuffer(),{headers:{"Content-Type":r.headers.get("Content-Type")||"image/jpeg"}});try{await c.put(k,res.clone())}catch(e){/* sin sitio en el móvil: se enseña igual */}return res}catch(e){return Response.error()}}
async function sirve(ruta){const M=await manifiesto();const f=M&&M.files[ruta];if(!f)return new Response("No encontrado",{status:404});
 try{const r=await trae(f,true);return new Response(r.body,{headers:{"Content-Type":TIPO[ruta.split(".").pop().toLowerCase()]||"application/octet-stream","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}})}
 catch(e){return Response.error()}}
/* última versión publicada (para el aviso de «nueva versión» de la app) */
async function version(){const M=await manifiesto();let v=M?M.v:"v0";try{const t=await token();if(t){const r=await Promise.race([fetch(PBB.url+"/rest/v1/app_publicada?select=v&order=id.desc&limit=1",{headers:{apikey:PBB.key,Authorization:"Bearer "+t},cache:"no-store"}),new Promise((_,n)=>setTimeout(n,3000))]);
  if(r.ok){const j=await r.json();if(j[0])v=j[0].v}else if(r.status==401)pideToken()}}catch(e){}
 return new Response(JSON.stringify({v}),{headers:{"Content-Type":"application/json","Cache-Control":"no-store"}})}
async function entrada(){const c=await caches.open(CS),k=clave("entrada");const red=fetch(BASE+"index.html?t="+Date.now(),{cache:"no-store"}).then(async r=>{if(r.ok&&/pbb-acceso/.test(await r.clone().text()))await c.put(k,r.clone());return r});
 const r=await Promise.race([red.catch(()=>null),new Promise(s=>setTimeout(()=>s(null),4000))]);if(r&&r.ok)return r;
 const m=await c.match(k);if(m)return m;try{return await red}catch(e){return new Response("<meta charset=utf-8><meta name=viewport content='width=device-width'><body style='font:17px system-ui;background:#0e1014;color:#fff;padding:60px 24px;text-align:center'>Sin conexión.<br><br><a style='color:#ff7a1a' href='./'>Reintentar</a>",{headers:{"Content-Type":"text/html; charset=utf-8"}})}}
async function pase(){const p=await lee("pase");if(!p)return false;await quita("pase");return Date.now()-p<PASE&&!!(await manifiesto())}

self.addEventListener("fetch",e=>{const q=e.request;if(q.method!=="GET")return;const u=new URL(q.url);
 if(q.url.startsWith(FOTO)){e.respondWith(foto(q.url));return}
 if(u.origin!==self.location.origin){if(/^(cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)$/.test(u.hostname)&&/@\d|\/\d+\.\d+/.test(u.pathname))
   e.respondWith((async()=>{const c=await caches.open(CD);const m=await c.match(q.url);if(m&&(m.type!=="opaque"||q.mode==="no-cors"))return m;const r=await fetch(q);if(r.ok||r.type==="opaque")e.waitUntil(c.put(q.url,r.clone()));return r})());return}
 const s=u.origin+u.pathname;if(!s.startsWith(BASE))return;const ruta=decodeURIComponent(s.slice(BASE.length));
 /* con la app aún pública, la carpeta de prueba /acceso/ no toca nada de fuera de ella (su alcance es solo esa carpeta) */
 /* antigua dirección de prueba …/acceso/ → la de siempre */
 if(q.mode==="navigate"&&/^acceso(\/|$)/.test(ruta)){e.respondWith(Response.redirect(BASE+u.search,302));return}
 if(q.mode==="navigate"&&(ruta===""||ruta==="index.html")){e.respondWith((async()=>await pase()?sirve("index.html"):entrada())());return}
 if(PUB.has(ruta)){if(ruta==="sw.js")return;e.respondWith((async()=>{const c=await caches.open(CS);const red=fetch(q).then(r=>{if(r.ok)c.put(clave("p/"+ruta),r.clone());return r});let r=null;try{r=await red}catch(x){}/* sin red o con un error del servidor: la última copia buena */return r&&r.ok?r:(await c.match(clave("p/"+ruta)))||r||Response.error()})());return}
 if(ruta==="version.json"){e.respondWith(version());return}
 e.respondWith(sirve(ruta||"index.html"))});

self.addEventListener("message",e=>{const d=e.data||{},p=e.ports&&e.ports[0],di=x=>p&&p.postMessage(x);
 if(d.t==="hola")di({acceso:1});
 else if(d.t==="token"){TOK=d.token||"";e.waitUntil(TOK?pon("tok",TOK):quita("tok"))}
 else if(d.t==="hay")e.waitUntil((async()=>{const M=await manifiesto();di({v:M?M.v:""})})());
 else if(d.t==="pase")e.waitUntil((async()=>{await pon("pase",Date.now());di({ok:1})})());
 else if(d.t==="purga")e.waitUntil((async()=>{MAN=null;TOK="";await caches.delete(CF);await caches.delete(CI);for(const k of["man","tok","pase"])await quita(k);di({ok:1})})());
 else if(d.t==="prepara")e.waitUntil((async()=>{try{TOK=d.token;await pon("tok",TOK);
   const L=Object.entries(d.files).filter(([r,f])=>f[2]).map(x=>x[1]),c=await caches.open(CF),hay=new Set((await c.keys()).map(r=>r.url.split("/__f/")[1]));
   const falta=[...new Map(L.filter(f=>!hay.has(f[0])).map(f=>[f[0],f])).values()];let n=0,i=0,err=null;di({n,de:falta.length});
   await Promise.all(Array.from({length:10},async()=>{while(i<falta.length&&!err){const f=falta[i++];let ok=false;for(let k=0;k<3&&!ok;k++)try{await trae(f);ok=true}catch(x){if(k==2)err=x;else await new Promise(r=>setTimeout(r,500*(k+1)))}n++;di({n,de:falta.length})}}));
   if(err)throw err;
   MAN={v:d.v,files:d.files};await pon("man",MAN);const usa=new Set(Object.values(d.files).map(f=>f[0]));
   for(const r of await c.keys())if(!usa.has(r.url.split("/__f/")[1]))await c.delete(r);
   di({ok:1})}catch(x){di({error:String(x&&x.message||x)})}})())});

self.addEventListener("push",e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){d={title:"PBB TKE",body:e.data?e.data.text():""}}
 e.waitUntil(self.registration.showNotification(d.title||"TKE MAINTENANCE",{body:d.body||"",tag:d.tag||"pbb",renotify:true,requireInteraction:true,vibrate:[600,250,600,250,600],icon:"icon-192.png",badge:"icon-192.png",data:{id:d.id||""}}))});
self.addEventListener("notificationclick",e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(l=>{for(const c of l)if("focus"in c)return c.focus();return self.clients.openWindow("./")}))});
