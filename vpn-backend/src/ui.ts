/**
 * Console d'administration (page unique, sans dépendance). Pensée pour le téléphone : cartes, rafraîchissement
 * automatique, actions rapides. La clé admin reste dans l'onglet (sessionStorage). Les données du serveur sont
 * toujours insérées avec textContent (jamais innerHTML) pour éviter toute injection.
 * Attention : String.raw ; ne pas écrire de backtick ni de « dollar-accolade » dans le contenu.
 */
export const ADMIN_HTML = String.raw`<!doctype html><html lang="fr"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#070816">
<title>Krypton · Administration</title>
<style>
:root{--bg:#070816;--card:#0e1024;--line:#23264a;--txt:#f1f0ff;--dim:#8d8fb8;--cy:#2bd0e0;--ok:#22c58b;--vi:#9a89ff;--warn:#f5b84a;--err:#ff6b81}
[hidden]{display:none!important}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(900px 500px at 80% -10%,#1d1550 0,transparent 60%),var(--bg);color:var(--txt);font:15px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;min-height:100vh}
main{max-width:720px;margin:auto;padding:0 16px 40px}
header{display:flex;align-items:center;gap:12px;padding:14px 0;border-bottom:1px solid var(--line);position:sticky;top:0;background:rgba(7,8,22,.92);backdrop-filter:blur(8px);z-index:5}
.logo{width:40px;height:40px;border-radius:12px;background:#12162f;border:1px solid var(--line);display:grid;place-items:center;color:var(--cy)}
.brand{flex:1;min-width:0}.brand b{display:block;font-size:17px}.brand small{color:var(--cy);font-family:ui-monospace,monospace}
.pill{display:flex;align-items:center;gap:6px;padding:8px 12px;border-radius:999px;background:rgba(34,197,139,.12);border:1px solid rgba(34,197,139,.4);color:var(--ok);font-weight:700}
.dot{width:9px;height:9px;border-radius:50%;background:currentColor;display:inline-block}
.ib{width:44px;height:44px;border-radius:14px;border:1px solid var(--line);background:#0e1124;color:var(--cy);cursor:pointer;font-size:20px}
h1{font-size:30px;margin:22px 0 4px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.live{font:600 12px ui-monospace,monospace;letter-spacing:1px;padding:5px 10px;border-radius:999px;color:var(--ok);background:rgba(34,197,139,.12);border:1px solid rgba(34,197,139,.4)}
.live.off{color:var(--err);background:rgba(255,107,129,.1);border-color:rgba(255,107,129,.4)}
.sub{color:var(--dim);margin:0 0 16px}
.actions{display:flex;gap:10px;margin-bottom:16px;flex-wrap:wrap}
button.btn{min-height:48px;padding:0 18px;border-radius:14px;border:1px solid var(--line);background:#12162f;color:var(--txt);font:600 15px system-ui;cursor:pointer}
button.btn.main{background:linear-gradient(90deg,#6d4aff,#2bd0e0);border:0;box-shadow:0 6px 20px rgba(43,208,224,.25);flex:1;min-width:150px}
.card{background:var(--card);border:1px solid var(--line);border-radius:22px;padding:18px 20px;margin-bottom:14px}
.card h3{margin:0;color:var(--dim);font-size:15px;font-weight:500}
.big{font-size:44px;font-weight:700;line-height:1.1;margin:6px 0}.big small{font-size:16px;color:var(--dim);font-weight:400;font-family:ui-monospace,monospace}
.foot{display:flex;justify-content:space-between;align-items:center;gap:8px;border-top:1px solid var(--line);margin-top:12px;padding-top:12px;color:var(--dim)}
.chip{white-space:nowrap;display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;font:600 14px ui-monospace,monospace;color:var(--ok);background:rgba(34,197,139,.12)}
.chip.warn{color:var(--warn);background:rgba(245,184,74,.12)}.chip.err{color:var(--err);background:rgba(255,107,129,.12)}
a.lnk,button.lnk{color:var(--cy);background:none;border:0;font:600 15px system-ui;cursor:pointer;padding:8px 0}
.cy{color:var(--cy)}.vi{color:var(--vi)}.gr{color:var(--ok)}
.bars{display:flex;align-items:flex-end;gap:6px;height:56px;margin-top:10px}.bars i{flex:1;background:linear-gradient(var(--vi),#4b3bd6);border-radius:6px 6px 2px 2px;min-height:3px}
.bars.l{font-size:11px;color:var(--dim);height:auto;margin-top:2px}.bars.l span{flex:1;text-align:center}
.row{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px 0;border-top:1px solid var(--line)}.row:first-of-type{border-top:0}
.row small{color:var(--dim);display:block;word-break:break-all}
input,select,textarea{width:100%;min-height:48px;padding:0 14px;border-radius:14px;border:1.5px solid var(--line);background:#0b0d20;color:var(--txt);font:inherit;margin:6px 0}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.sheet{position:fixed;inset:0;background:rgba(3,4,12,.75);display:none;align-items:flex-end;justify-content:center;z-index:20}.sheet.on{display:flex}
.sheet>div{background:#0e1124;border:1px solid var(--line);border-radius:24px 24px 0 0;padding:20px;width:100%;max-width:720px;max-height:88vh;overflow:auto}
.sheet h2{margin:0 0 6px}pre{white-space:pre-wrap;word-break:break-all;background:#080a1a;border:1px solid var(--line);padding:12px;border-radius:12px;max-height:50vh;overflow:auto;font-size:13px}
.msg{min-height:20px;margin:6px 0;color:var(--dim)}.msg.err{color:var(--err)}.msg.ok{color:var(--ok)}
#login{margin-top:60px}
.tabs{display:flex;gap:8px;overflow-x:auto;padding:4px 0 10px}.tabs button,.fl button{white-space:nowrap;min-height:40px;padding:0 14px;border-radius:999px;border:1px solid var(--line);background:#12162f;color:var(--dim);font:600 14px system-ui;cursor:pointer}
.tabs button.on,.fl button.on{color:var(--txt);border-color:var(--cy);background:rgba(43,208,224,.12)}.fl{display:flex;gap:6px;overflow-x:auto;padding:4px 0 8px}
.mini{min-height:36px;padding:0 12px;border-radius:10px;border:1px solid var(--line);background:#12162f;color:var(--txt);font:600 13px system-ui;cursor:pointer}.mini.err{color:var(--err)}
.acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.meter{height:6px;border-radius:4px;background:#1a1d3b;overflow:hidden;margin-top:6px}.meter i{display:block;height:100%;background:linear-gradient(90deg,var(--vi),var(--cy))}.meter i.hi{background:var(--warn)}.meter i.max{background:var(--err)}
.dev{padding:12px 0;border-top:1px solid var(--line)}.dev:first-child{border-top:0}.ent{padding:8px 0;border-top:1px solid var(--line);font-size:14px}.ent small{display:block;color:var(--dim)}
</style>
<main>
<div id="login" class="card"><h2 style="margin-top:0">Krypton · Administration</h2><p class="sub">Entrez la clé d'administration (ADMIN_KEY).</p>
<input id="key" type="password" placeholder="ADMIN_KEY" autocomplete="off"><div class="msg err" id="lmsg"></div><button class="btn main" style="width:100%" id="go">Connexion</button></div>

<div id="app" hidden>
<header><div class="logo"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/></svg></div>
<div class="brand"><b>KRYPTON</b><small>admin · console</small></div><div class="pill" id="onl"><span class="dot"></span><span id="onlN">0</span></div><button class="ib" id="rf" aria-label="Actualiser">&#8635;</button></header>

<h1>Tableau de bord <span class="live" id="live">LIVE</span></h1><p class="sub" id="upd">Supervision temps réel : appareils, trafic, ventes et serveurs.</p>
<div class="actions"><button class="btn main" id="bTok">+ Nouveau jeton</button><button class="btn" id="bCred">Créditer</button><button class="btn" id="bMore">Listes</button></div>

<div class="card"><h3>Appareils actifs</h3><div class="big"><span id="dAct">–</span> <small id="dTot">/ – total</small></div>
<div class="foot"><span class="chip" id="dOn">– en ligne</span><span id="dLim" class="chip warn" hidden></span></div></div>

<div class="card"><h3>Trafic total consommé</h3><div class="big vi" id="tTot">–</div>
<div class="foot" style="border:0;margin:0;padding:0"><span class="cy" id="tUp">&uarr; –</span><span class="gr" id="tDown">&darr; –</span></div>
<div class="bars" id="bars"></div><div class="bars l" id="barsL"></div></div>

<div class="card"><h3>Ventes</h3><div class="grid2" style="margin-top:8px"><div><div class="big" style="font-size:24px;white-space:nowrap" id="sDay">–</div><small class="sub">aujourd'hui · <span id="sDayN">0</span> vente(s)</small></div>
<div><div class="big" style="font-size:24px;white-space:nowrap" id="sMon">–</div><small class="sub">30 jours · <span id="sMonN">0</span> vente(s)</small></div></div>
<div class="foot"><span>Jetons non utilisés</span><b id="tokU">–</b></div></div>

<div class="card"><h3>À relancer (expirent sous 3 jours)</h3><div id="exp" style="margin-top:8px"></div></div>

<div class="card"><h3>État du VPS</h3><div id="vps" style="margin-top:8px"></div></div>

<div class="card"><h3>Serveurs et collecte</h3><div style="margin:8px 0"><span class="chip" id="syn">–</span></div><div id="srv"></div></div>
</div>
</main>

<div class="sheet" id="shTok"><div><h2>Nouveau jeton</h2><p class="sub">À envoyer au client par WhatsApp.</p>
<div class="grid2"><label>Quantité<input id="n" type="number" value="1" min="1" max="500"></label><label>Données (Go, 0 = illimité)<input id="gb" type="number" value="0" min="0" step="0.1"></label>
<label>Durée (jours)<input id="days" type="number" value="30" min="1"></label><label>Appareils<input id="dev" type="number" value="1" min="1" max="10"></label></div>
<input id="note" placeholder="Note (client, revendeur…)"><div class="msg" id="tmsg"></div><pre id="codes" hidden></pre>
<div class="actions"><button class="btn main" id="mint">Générer</button><button class="btn" id="cpCodes" hidden>Copier</button><button class="btn" data-close>Fermer</button></div></div></div>

<div class="sheet" id="shCred"><div><h2>Créditer un appareil</h2><p class="sub">Après un paiement reçu par WhatsApp.</p>
<input id="cid" placeholder="ID appareil (collé depuis WhatsApp)"><select id="cplan"></select><div class="msg" id="cmsg"></div>
<div class="actions"><button class="btn main" id="credit">Créditer</button><button class="btn" data-close>Fermer</button></div></div></div>

<div class="sheet" id="shMore"><div><h2>Gestion</h2>
<div class="tabs" id="tabs"><button data-tab="devices" class="on">Appareils</button><button data-tab="plans">Forfaits</button><button data-tab="network">Réseau</button><button data-tab="resellers">Revendeurs</button><button data-tab="audit">Journal</button><button data-tab="data">Données</button></div>

<div id="tab-devices"><input id="dq" placeholder="Rechercher un ID appareil" autocomplete="off"><div class="fl" id="dfl"></div><div id="dlist"></div><div class="msg" id="dmsg"></div></div>

<div id="tab-plans" hidden><div id="plist"></div>
<h3 style="color:var(--dim);font-weight:500;margin:14px 0 4px">Ajouter / modifier un forfait</h3>
<div class="grid2"><label>Identifiant<input id="pid" placeholder="p10"></label><label>Nom<input id="pname" placeholder="10 Go"></label>
<label>Données (Go, 0 = illimité)<input id="pgb" type="number" min="0" step="0.1" value="0"></label><label>Durée (jours)<input id="pdays" type="number" min="1" value="30"></label>
<label>Prix (FCFA)<input id="pprice" type="number" min="0" value="1000"></label><label>Appareils<input id="pdev" type="number" min="1" max="10" value="1"></label></div>
<label style="display:flex;gap:8px;align-items:center"><input id="pact" type="checkbox" checked style="width:auto;min-height:0">Proposé à la vente</label>
<div class="msg" id="pmsg"></div><div class="actions"><button class="btn main" id="psave">Enregistrer</button></div></div>

<div id="tab-network" hidden><p class="sub">Mode Discret (SSH-WS via CloudFront) et bug hosts par opérateur. Appliqué aux apps à leur prochaine synchronisation, sans nouvelle version.</p>
<h3 style="color:var(--dim);font-weight:500;margin:4px 0 4px">Config Discret — coller le .npvt</h3>
<div class="sub" id="ncur">Aucune config Discret pour l'instant.</div>
<textarea id="nnpvt" rows="4" placeholder="Collez ici tout le contenu du fichier .npvt (hôte, port, chemin, payload et compte sont remplis automatiquement)" style="width:100%;font-family:monospace;font-size:12px"></textarea>
<div class="msg" id="nimsg"></div><div class="actions"><button class="btn main" id="nimport">Importer le .npvt</button></div>
<details style="margin:6px 0"><summary class="sub" style="cursor:pointer">Modifier à la main</summary>
<label>Hôte de connexion par défaut (distribution)<input id="nhost" placeholder="d1xxxx.cloudfront.net" autocapitalize="none"></label>
<div class="grid2"><label>Port<input id="nport" type="number" min="1" max="65535" placeholder="80"></label><label>Chemin WebSocket<input id="npath" placeholder="/ssh-ws" autocapitalize="none"></label></div>
<div class="grid2"><label>Compte (utilisateur)<input id="nuser" placeholder="utilisateur" autocapitalize="none"></label><label>Mot de passe<input id="npass" type="password" placeholder="(inchangé si vide)" autocapitalize="none"></label></label></div>
<label>Payload WebSocket<textarea id="npayload" rows="3" placeholder="GET /ssh-ws HTTP/1.1[crlf]Host: ...[crlf]Upgrade: websocket[crlf][crlf]" style="width:100%;font-family:monospace;font-size:12px"></textarea></label>
<div class="msg" id="ndmsg"></div><div class="actions"><button class="btn" id="ndsave">Enregistrer la config Discret</button></div></details>
<h3 style="color:var(--dim);font-weight:500;margin:14px 0 4px">Bug hosts (0 Mo)</h3>
<label>Distribution CloudFront (en-tête Host WebSocket)</label><input id="nfront" placeholder="d1x68zdhn1vim1.cloudfront.net">
<div class="sub">À 0 Mo, l'app se connecte au bug host de l'opérateur (non facturé) et met cette distribution dans l'en-tête Host. Vide : connexion à l'hôte Discret ci-dessus.</div>
<div id="nops"></div>
<div class="actions"><button class="btn" id="nadd">+ Ajouter un opérateur</button></div>
<label style="display:flex;gap:8px;align-items:center"><input id="nfirst" type="checkbox" style="width:auto;min-height:0">Discret en premier (choix par défaut et ordre de repli)</label>
<div class="msg" id="nmsg"></div><div class="actions"><button class="btn main" id="nsave">Enregistrer la configuration</button></div></div>

<div id="tab-resellers" hidden><div id="rlist"></div>
<h3 style="color:var(--dim);font-weight:500;margin:14px 0 4px">Nouveau revendeur</h3><input id="rname" placeholder="Nom de la boutique">
<div class="msg" id="rsmsg"></div><pre id="rkey" hidden></pre><div class="actions"><button class="btn main" id="rcreate">Créer</button></div></div>

<div id="tab-audit" hidden><div id="alist"></div></div>

<div id="tab-data" hidden>
<h3 style="color:var(--dim);font-weight:500;margin:6px 0">Jeton</h3><input id="rv" placeholder="Code du jeton à révoquer"><div class="actions"><button class="btn" id="rvTok">Révoquer le jeton</button></div><div class="msg" id="rmsg"></div>
<h3 style="color:var(--dim);font-weight:500;margin:14px 0 4px">Sauvegarde</h3><p class="sub">Le fichier contient les secrets d'appareils : gardez-le comme un mot de passe.</p>
<div class="actions"><button class="btn main" id="bkExp">Télécharger la sauvegarde</button></div>
<h3 style="color:var(--err);font-weight:500;margin:14px 0 4px">Restaurer</h3><p class="sub">Remplace TOUTES les données actuelles. Tapez RESTAURER pour confirmer.</p>
<input type="file" id="bkFile" accept="application/json,.json"><input id="bkOk" placeholder="RESTAURER" autocomplete="off"><div class="msg" id="bkmsg"></div>
<div class="actions"><button class="btn" id="bkImp">Restaurer depuis le fichier</button></div></div>

<div class="actions"><button class="btn main" data-close>Fermer</button></div></div></div>

<script>
const $=id=>document.getElementById(id);
let KEY=sessionStorage.getItem('k')||'';
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
async function api(p,o){o=o||{};const r=await fetch('/admin/'+p,{method:o.method||'GET',body:o.body,headers:{authorization:'Bearer '+KEY,'content-type':'application/json'}});
  const j=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(j.error||j.message||('Erreur '+r.status));e.status=r.status;throw e}return j}
const nf=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2});
function bytes(n){const u=['o','Ko','Mo','Go','To'];let i=0;n=Number(n)||0;while(n>=1024&&i<4){n/=1024;i++}return nf.format(i>=3?Math.round(n*100)/100:Math.round(n*10)/10)+' '+u[i]}
const money=n=>nf.format(n)+' FCFA';
function ago(iso){const s=(new Date(iso)-Date.now())/1000;const h=Math.round(s/3600);return h<1?'moins d\'1 h':h<24?('dans '+h+' h'):('dans '+Math.round(h/24)+' j')}

let timer=null,plansLoaded=false;
async function refresh(){
  try{
    const d=await api('dashboard');
    $('live').textContent='LIVE';$('live').classList.remove('off');
    $('dAct').textContent=d.devices.active;$('dTot').textContent='/ '+d.devices.total+' total';$('dOn').textContent=d.devices.online+' en ligne';$('onlN').textContent=d.devices.online;
    const lim=$('dLim');lim.hidden=!d.devices.atLimit;lim.textContent=d.devices.atLimit+' complet(s)';
    $('tTot').textContent=bytes(d.traffic.up+d.traffic.down);$('tUp').textContent='↑ '+bytes(d.traffic.up);$('tDown').textContent='↓ '+bytes(d.traffic.down);
    const max=Math.max(1,...d.traffic.days.map(x=>x.up+x.down));const bars=$('bars'),bl=$('barsL');bars.textContent='';bl.textContent='';
    d.traffic.days.forEach(x=>{const b=el('i');b.style.height=Math.max(3,Math.round((x.up+x.down)/max*56))+'px';b.title=x.day+' : '+bytes(x.up+x.down);bars.appendChild(b);bl.appendChild(el('span','',x.day.slice(8)))});
    $('sDay').textContent=money(d.sales.today.amount);$('sDayN').textContent=d.sales.today.count;$('sMon').textContent=money(d.sales.month.amount);$('sMonN').textContent=d.sales.month.count;$('tokU').textContent=d.tokens.unused;
    const ex=$('exp');ex.textContent='';
    if(!d.expiring.length)ex.appendChild(el('div','sub','Aucun forfait n\'expire dans les 3 jours.'));
    d.expiring.forEach(e=>{const r=el('div','row');const l=el('div');l.appendChild(el('b','',ago(e.expiresAt)));l.appendChild(el('small','',e.id+(e.devices>1?' · '+e.devices+' appareils':'')));r.appendChild(l);
      const b=el('button','lnk','Créditer');b.onclick=()=>{$('cid').value=e.id;open('shCred')};r.appendChild(b);ex.appendChild(r)});
    const vp=$('vps');vp.textContent='';
    if(!d.system)vp.appendChild(el('div','sub','Aucune mesure reçue (mise à jour du script de collecte requise).'));
    else{const y=d.system;const meter=(label,used,total,txt)=>{const pc=total?Math.min(100,Math.round(used/total*100)):0;const w=el('div');w.style.margin='8px 0';const r=el('div','row');r.style.border='0';r.style.padding='0';r.appendChild(el('span','',label));r.appendChild(el('b','',txt+' · '+pc+' %'));w.appendChild(r);const m=el('div','meter');const i=el('i',pc>=90?'max':pc>=75?'hi':'');i.style.width=pc+'%';m.appendChild(i);w.appendChild(m);vp.appendChild(w)};
      meter('Processeur (charge)',y.load1,y.cpus,nf.format(Math.round(y.load1*100)/100)+' / '+y.cpus+' cœur(s)');meter('Mémoire',y.memUsed,y.memTotal,bytes(y.memUsed)+' / '+bytes(y.memTotal));
      if(y.swapTotal)meter('Swap',y.swapUsed,y.swapTotal,bytes(y.swapUsed)+' / '+bytes(y.swapTotal));meter('Disque',y.diskUsed,y.diskTotal,bytes(y.diskUsed)+' / '+bytes(y.diskTotal));
      const d2=Math.floor(y.uptime/86400),h2=Math.floor(y.uptime%86400/3600);vp.appendChild(el('div','sub','En marche depuis '+(d2?d2+' j ':'')+h2+' h · mesure il y a '+y.ageSeconds+' s'))}
    const s=$('syn');s.textContent=d.sync.ageSeconds===null?'Collecte : jamais reçue':d.sync.healthy?('Collecte active · il y a '+d.sync.ageSeconds+' s'):('Collecte en panne · '+Math.round(d.sync.ageSeconds/60)+' min');s.className='chip'+(d.sync.healthy?'':' err');
    const sv=$('srv');sv.textContent='';
    if(!d.servers.length)sv.appendChild(el('div','sub','Aucun serveur déclaré.'));
    d.servers.forEach(x=>{const r=el('div','row');const l=el('div');l.appendChild(el('b','',x.name));l.appendChild(el('small','',x.protocol));r.appendChild(l);r.appendChild(el('span','chip'+(x.active?'':' warn'),x.active?'actif':'désactivé'));sv.appendChild(r)});
    $('upd').textContent='Mis à jour à '+new Date().toLocaleTimeString('fr-FR')+' · actualisation automatique toutes les 15 s';
  }catch(e){
    if(e.status===401){logout('Clé refusée.');return}
    $('live').textContent='HORS LIGNE';$('live').classList.add('off');$('upd').textContent='Impossible de joindre le serveur : '+e.message;
  }
}
function start(){$('login').hidden=true;$('app').hidden=false;refresh();clearInterval(timer);timer=setInterval(()=>{if(!document.hidden)refresh()},15000)}
function logout(m){KEY='';sessionStorage.removeItem('k');clearInterval(timer);$('app').hidden=true;$('login').hidden=false;$('lmsg').textContent=m||''}
$('go').onclick=async()=>{KEY=$('key').value.trim();try{await api('stats');sessionStorage.setItem('k',KEY);$('lmsg').textContent='';start()}catch(e){$('lmsg').textContent=e.status===401?'Clé refusée.':e.message}};
$('key').onkeydown=e=>{if(e.key==='Enter')$('go').click()};
$('rf').onclick=refresh;
function open(id){$(id).classList.add('on');if(id==='shCred')loadPlans()}
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('.sheet').classList.remove('on'));
document.querySelectorAll('.sheet').forEach(s=>s.onclick=e=>{if(e.target===s)s.classList.remove('on')});
$('bTok').onclick=()=>open('shTok');$('bCred').onclick=()=>open('shCred');

$('mint').onclick=async()=>{const m=$('tmsg');m.className='msg';m.textContent='';
  try{const r=await api('tokens',{method:'POST',body:JSON.stringify({count:+$('n').value,gb:+$('gb').value,days:+$('days').value,devices:+$('dev').value,note:$('note').value})});
    $('codes').hidden=false;$('codes').textContent=r.codes.join('\n');$('cpCodes').hidden=false;m.className='msg ok';m.textContent=r.codes.length+' jeton(s) créé(s)';refresh()}
  catch(e){m.className='msg err';m.textContent=e.message}};
$('cpCodes').onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText($('codes').textContent);$('tmsg').className='msg ok';$('tmsg').textContent='Copié'};

async function loadPlans(){if(plansLoaded)return;try{const r=await api('plans');const s=$('cplan');s.textContent='';r.plans.filter(p=>p.active!==0).forEach(p=>{const o=el('option','',p.name+' · '+bytes(p.bytes)+' · '+p.days+' j · '+money(p.price));o.value=p.id;s.appendChild(o)});plansLoaded=true}catch(e){}}
function reloadPlans(){plansLoaded=false;loadPlans()}
$('credit').onclick=async()=>{const m=$('cmsg');m.className='msg';m.textContent='';
  try{await api('devices/credit',{method:'POST',body:JSON.stringify({id:$('cid').value.trim(),planId:$('cplan').value})});m.className='msg ok';m.textContent='Appareil crédité';$('cid').value='';refresh()}
  catch(e){m.className='msg err';m.textContent=e.message}};

async function act(p,body,okMsg){const m=$('rmsg');m.className='msg';try{await api(p,{method:'POST',body:JSON.stringify(body)});m.className='msg ok';m.textContent=okMsg;refresh()}catch(e){m.className='msg err';m.textContent=e.message}}
$('rvTok').onclick=()=>act('tokens/revoke',{code:$('rv').value.trim()},'Jeton révoqué');

/* --- onglets --- */
const loaders={network:loadNetwork,devices:loadDevices,plans:loadPlansTab,resellers:loadResellers,audit:loadAudit,data:function(){}};
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>showTab(b.dataset.tab));
function showTab(t){document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('on',b.dataset.tab===t));
  ['devices','plans','network','resellers','audit','data'].forEach(x=>$('tab-'+x).hidden=x!==t);loaders[t]()}
$('bMore').onclick=()=>{open('shMore');showTab('devices')};
function flash(id,ok,t){const m=$(id);m.className='msg '+(ok?'ok':'err');m.textContent=t}
const when=iso=>iso?new Date(iso).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'–';

/* appareils */
const ST={online:'en ligne',active:'actif',expired:'expiré',exhausted:'épuisé',blocked:'bloqué',trial:'essai',none:'aucun forfait'};
const FILTERS=['all','online','active','expired','exhausted','blocked','trial','none'];let dfilter='all',dtimer=null;
$('dq').oninput=()=>{clearTimeout(dtimer);dtimer=setTimeout(loadDevices,300)};
async function loadDevices(){
  try{const r=await api('devices?filter='+dfilter+'&q='+encodeURIComponent($('dq').value.trim())+'&limit=100');
    const fl=$('dfl');fl.textContent='';FILTERS.forEach(f=>{const b=el('button',f===dfilter?'on':'',(f==='all'?'Tous':ST[f])+' '+(r.counts[f]||0));b.onclick=()=>{dfilter=f;loadDevices()};fl.appendChild(b)});
    const L=$('dlist');L.textContent='';if(!r.devices.length)L.appendChild(el('div','sub','Aucun appareil.'));
    r.devices.forEach(d=>{const w=el('div','dev');const top=el('div','row');top.style.border='0';top.style.padding='0';
      const l=el('div');l.appendChild(el('b','',d.id));l.appendChild(el('small','',(d.member?'rattaché à '+d.owner_id+' · ':'')+'expire '+when(d.expires_at)+(d.max_devices>1?' · '+d.max_devices+' appareils max':'')));top.appendChild(l);
      top.appendChild(el('span','chip'+(d.status==='blocked'||d.status==='expired'||d.status==='exhausted'?' err':d.status==='none'||d.status==='trial'?' warn':''),ST[d.status]));w.appendChild(top);
      if(d.total_bytes){const pc=Math.min(100,Math.round(d.used_bytes/d.total_bytes*100));const m=el('div','meter');const i=el('i',pc>=100?'max':pc>=80?'hi':'');i.style.width=pc+'%';m.appendChild(i);w.appendChild(m);w.appendChild(el('small','',bytes(d.used_bytes)+' / '+bytes(d.total_bytes)+' · ↑ '+bytes(d.up_bytes)+' ↓ '+bytes(d.down_bytes)+(d.last_seen?' · vu '+when(d.last_seen):'')))}
      const a=el('div','acts');
      [['+7 j',()=>dact('devices/extend',{id:d.id,days:7},'Prolongé de 7 jours')],['+30 j',()=>dact('devices/extend',{id:d.id,days:30},'Prolongé de 30 jours')],
       ['Quota à 0',()=>confirm('Remettre la consommation à zéro ?')&&dact('devices/reset-quota',{id:d.id},'Consommation remise à zéro')],
       ['Créditer',()=>{$('cid').value=d.id;open('shCred')}],
       [d.status==='blocked'?'Débloquer':'Bloquer',()=>dact('devices/block',{id:d.id,blocked:d.status!=='blocked'},d.status==='blocked'?'Débloqué':'Bloqué'),d.status!=='blocked']
      ].forEach(x=>{const b=el('button','mini'+(x[2]?' err':''),x[0]);b.onclick=x[1];a.appendChild(b)});
      w.appendChild(a);L.appendChild(w)});
  }catch(e){flash('dmsg',false,e.message)}}
async function dact(p,body,ok){try{await api(p,{method:'POST',body:JSON.stringify(body)});flash('dmsg',true,ok);loadDevices();refresh()}catch(e){flash('dmsg',false,e.message)}}

/* forfaits */
async function loadPlansTab(){
  try{const r=await api('plans');const L=$('plist');L.textContent='';
    r.plans.forEach(p=>{const row=el('div','row');const l=el('div');l.appendChild(el('b','',p.name));l.appendChild(el('small','',p.id+' · '+(p.bytes>0&&p.bytes<1e15?bytes(p.bytes):'Illimité')+' · '+p.days+' j · '+money(p.price)+' · '+p.max_devices+' appareil(s)'));row.appendChild(l);
      row.appendChild(el('span','chip'+(p.active?'':' warn'),p.active?'en vente':'masqué'));
      const b=el('button','mini','Modifier');b.onclick=()=>{$('pid').value=p.id;$('pname').value=p.name;$('pgb').value=Math.round(p.bytes/1073741824*100)/100;$('pdays').value=p.days;$('pprice').value=p.price;$('pdev').value=p.max_devices;$('pact').checked=!!p.active};row.appendChild(b);L.appendChild(row)});
    if(!r.plans.length)L.appendChild(el('div','sub','Aucun forfait.'))}catch(e){flash('pmsg',false,e.message)}}
$('psave').onclick=async()=>{try{await api('plans',{method:'POST',body:JSON.stringify({id:$('pid').value.trim(),name:$('pname').value.trim(),gb:+$('pgb').value,days:+$('pdays').value,price:+$('pprice').value,devices:+$('pdev').value,active:$('pact').checked})});flash('pmsg',true,'Forfait enregistré');loadPlansTab();reloadPlans()}catch(e){flash('pmsg',false,e.message)}};

/* réseau */
let nops=[];
function drawOps(){const L=$('nops');L.textContent='';
  if(!nops.length)L.appendChild(el('div','sub','Aucun profil : tous les opérateurs utilisent le SNI par défaut.'));
  nops.forEach((o,i)=>{const r=el('div','grid2');const a=el('input');a.placeholder='Orange CM';a.value=o.name;a.oninput=()=>{o.name=a.value};
    const b=el('input');b.placeholder='bug host (ex. m.batch.com)';b.value=o.sni;b.autocapitalize='none';b.oninput=()=>{o.sni=b.value};
    const w=el('div');w.style.display='flex';w.style.gap='6px';w.style.alignItems='center';b.style.flex='1';w.appendChild(b);const x=el('button','mini err','×');x.onclick=()=>{nops.splice(i,1);drawOps()};w.appendChild(x);r.appendChild(a);r.appendChild(w);L.appendChild(r)})}
async function loadNetwork(){
  try{const r=await api('network');nops=r.operators.map(o=>({name:o.name,sni:o.sni}));$('nfront').value=r.frontHost||'';$('nfirst').checked=!!r.cdnFirst;
    const d=r.discret;
    if(d){$('ncur').textContent='Actif : '+d.host+':'+d.port+' · chemin '+d.path+' · compte '+(d.username||'?')+' · mot de passe '+(d.hasPassword?'défini':'MANQUANT');$('ncur').style.color=d.hasPassword?'':'var(--err)';
      $('nhost').value=d.host||'';$('nport').value=d.port||'';$('npath').value=d.path||'/ssh-ws';$('nuser').value=d.username||'';$('npayload').value=d.payload||'';$('npass').value='';}
    else{$('ncur').textContent='Aucune config Discret pour l\'instant. Collez un .npvt ci-dessous.';}
    drawOps()}catch(e){flash('nmsg',false,e.message)}}
async function loadNetworkQuiet(){try{await loadNetwork()}catch(e){}}
$('nadd').onclick=()=>{nops.push({name:'',sni:''});drawOps()};
$('nsave').onclick=async()=>{try{const body={cdnFirst:$('nfirst').checked,frontHost:$('nfront').value.trim(),operators:nops};
    await api('network',{method:'POST',body:JSON.stringify(body)});flash('nmsg',true,'Bug hosts enregistrés');loadNetwork()}catch(e){flash('nmsg',false,e.message)}};
$('nimport').onclick=async()=>{try{const npvt=$('nnpvt').value;if(!npvt.trim()){flash('nimsg',false,'Collez d\'abord le contenu du .npvt');return}
    await api('discret/npvt',{method:'POST',body:JSON.stringify({npvt})});$('nnpvt').value='';flash('nimsg',true,'Config Discret importée');loadNetwork()}catch(e){flash('nimsg',false,e.message)}};
$('ndsave').onclick=async()=>{try{const body={host:$('nhost').value,port:$('nport').value,path:$('npath').value,username:$('nuser').value,password:$('npass').value,payload:$('npayload').value,frontHost:$('nfront').value.trim()};
    await api('discret',{method:'POST',body:JSON.stringify(body)});flash('ndmsg',true,'Config Discret enregistrée');loadNetwork()}catch(e){flash('ndmsg',false,e.message)}};

/* revendeurs */
async function loadResellers(){
  try{const r=await api('resellers');const L=$('rlist');L.textContent='';
    r.resellers.forEach(x=>{const row=el('div','row');const l=el('div');l.appendChild(el('b','',x.name));l.appendChild(el('small','',x.minted+' jeton(s) émis · '+x.redeemed+' utilisé(s)'));row.appendChild(l);
      const b=el('button','mini'+(x.active?' err':''),x.active?'Désactiver':'Réactiver');b.onclick=async()=>{try{await api('resellers/active',{method:'POST',body:JSON.stringify({id:x.id,active:!x.active})});loadResellers()}catch(e){flash('rsmsg',false,e.message)}};row.appendChild(b);L.appendChild(row)});
    if(!r.resellers.length)L.appendChild(el('div','sub','Aucun revendeur.'))}catch(e){flash('rsmsg',false,e.message)}}
$('rcreate').onclick=async()=>{try{const r=await api('resellers',{method:'POST',body:JSON.stringify({name:$('rname').value.trim()})});$('rname').value='';$('rkey').hidden=false;$('rkey').textContent='Clé API (affichée une seule fois) :\n'+r.apiKey;flash('rsmsg',true,'Revendeur créé');loadResellers()}catch(e){flash('rsmsg',false,e.message)}};

/* journal */
async function loadAudit(){
  try{const r=await api('audit?limit=100');const L=$('alist');L.textContent='';
    r.entries.forEach(e=>{const w=el('div','ent');w.appendChild(el('b','',e.action+(e.target?' · '+e.target:'')));w.appendChild(el('small','',new Date(e.at).toLocaleString('fr-FR')+' · '+e.actor+(e.detail?' · '+e.detail:'')));L.appendChild(w)});
    if(!r.entries.length)L.appendChild(el('div','sub','Journal vide.'))}catch(e){$('alist').textContent=e.message}}

/* sauvegarde */
$('bkExp').onclick=async()=>{try{const r=await fetch('/admin/backup',{headers:{authorization:'Bearer '+KEY}});if(!r.ok)throw new Error('Erreur '+r.status);const b=await r.blob();const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='krypton-sauvegarde-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);flash('bkmsg',true,'Sauvegarde téléchargée')}catch(e){flash('bkmsg',false,e.message)}};
$('bkImp').onclick=async()=>{const f=$('bkFile').files[0];if(!f)return flash('bkmsg',false,'Choisissez un fichier');if($('bkOk').value.trim()!=='RESTAURER')return flash('bkmsg',false,'Tapez RESTAURER pour confirmer');
  try{const data=JSON.parse(await f.text());const r=await api('restore',{method:'POST',body:JSON.stringify({confirm:'RESTAURER',data:data})});flash('bkmsg',true,'Restauré : '+Object.keys(r.counts).map(k=>k+' '+r.counts[k]).join(', '));$('bkOk').value='';refresh()}catch(e){flash('bkmsg',false,e.message)}};
if(KEY){api('stats').then(start).catch(()=>logout(''))}
</script></html>`;
