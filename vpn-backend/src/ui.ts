/** Console d'administration minimale (page statique ; la clé reste dans la mémoire de l'onglet). */
export const ADMIN_HTML = `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Krypton · Administration</title>
<style>body{font:14px system-ui;margin:0;background:#0b0a1f;color:#f1f0ff}main{max-width:900px;margin:auto;padding:20px}
input,select,button,textarea{font:inherit;padding:8px;border-radius:8px;border:1px solid #3a376b;background:#151433;color:inherit}
button{background:#6d4aff;border:0;cursor:pointer}section{background:#151433;border:1px solid #2a2750;border-radius:14px;padding:16px;margin:14px 0}
pre{white-space:pre-wrap;word-break:break-all;background:#0b0a1f;padding:10px;border-radius:8px;max-height:260px;overflow:auto}h2{margin:0 0 10px;font-size:16px}
.row{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0}</style>
<main><h1>Krypton · Administration</h1>
<section><h2>Clé admin</h2><div class="row"><input id="key" type="password" placeholder="ADMIN_KEY" size="40"><button onclick="stats()">Connexion</button></div></section>
<section><h2>Statistiques</h2><pre id="stats">—</pre></section>
<section><h2>Créer des jetons</h2><div class="row"><input id="n" type="number" value="10" min="1" max="500" style="width:80px"><input id="gb" type="number" value="50" style="width:80px"> Go
<input id="days" type="number" value="30" style="width:80px"> jours <input id="dev" type="number" value="1" min="1" max="10" style="width:60px" title="appareils"> appareil(s) <input id="note" placeholder="note (revendeur…)"><button onclick="mint()">Générer</button></div><pre id="codes"></pre></section>
<section><h2>Jetons</h2><div class="row"><select id="st"><option value="">tous</option><option>unused</option><option>used</option><option>revoked</option></select><button onclick="list('tokens?status='+st.value)">Lister</button>
<button onclick="list('devices')">Appareils</button><button onclick="list('servers')">Serveurs</button><button onclick="list('plans')">Forfaits</button></div><pre id="list"></pre></section>
<section><h2>Vente WhatsApp : créditer un appareil</h2><div class="row"><input id="cid" placeholder="ID appareil (collé depuis WhatsApp)" size="40"><input id="cplan" placeholder="id du forfait (ex. p50)" size="18"><button onclick="act('devices/credit',{id:cid.value,planId:cplan.value})">Créditer</button></div>
<div class="row"><small>Ou générez un jeton (section ci-dessus) et envoyez-le au client par WhatsApp.</small></div></section>
<section><h2>Révoquer / bloquer</h2><div class="row"><input id="rv" placeholder="code ou deviceId" size="30"><button onclick="act('tokens/revoke',{code:rv.value})">Révoquer jeton</button>
<button onclick="act('devices/block',{id:rv.value,blocked:true})">Bloquer appareil</button><button onclick="act('devices/block',{id:rv.value,blocked:false})">Débloquer</button></div><pre id="res"></pre></section>
<script>
const $=id=>document.getElementById(id);
async function api(p,o={}){const r=await fetch('/admin/'+p,{...o,headers:{authorization:'Bearer '+$('key').value,'content-type':'application/json'}});return r.json()}
async function stats(){$('stats').textContent=JSON.stringify(await api('stats'),null,2)}
async function mint(){const r=await api('tokens',{method:'POST',body:JSON.stringify({count:+$('n').value,gb:+$('gb').value,days:+$('days').value,devices:+$('dev').value,note:$('note').value})});$('codes').textContent=r.codes?r.codes.join('\\n'):JSON.stringify(r)}
async function list(p){$('list').textContent=JSON.stringify(await api(p),null,2)}
async function act(p,b){$('res').textContent=JSON.stringify(await api(p,{method:'POST',body:JSON.stringify(b)}))}
</script></html>`;
