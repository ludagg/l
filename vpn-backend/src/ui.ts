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

<div class="card"><h3>Serveurs et collecte</h3><div style="margin:8px 0"><span class="chip" id="syn">–</span></div><div id="srv"></div></div>
</div>
</main>

<div class="sheet" id="shTok"><div><h2>Nouveau jeton</h2><p class="sub">À envoyer au client par WhatsApp.</p>
<div class="grid2"><label>Quantité<input id="n" type="number" value="1" min="1" max="500"></label><label>Données (Go)<input id="gb" type="number" value="10" min="0.1" step="0.1"></label>
<label>Durée (jours)<input id="days" type="number" value="30" min="1"></label><label>Appareils<input id="dev" type="number" value="1" min="1" max="10"></label></div>
<input id="note" placeholder="Note (client, revendeur…)"><div class="msg" id="tmsg"></div><pre id="codes" hidden></pre>
<div class="actions"><button class="btn main" id="mint">Générer</button><button class="btn" id="cpCodes" hidden>Copier</button><button class="btn" data-close>Fermer</button></div></div></div>

<div class="sheet" id="shCred"><div><h2>Créditer un appareil</h2><p class="sub">Après un paiement reçu par WhatsApp.</p>
<input id="cid" placeholder="ID appareil (collé depuis WhatsApp)"><select id="cplan"></select><div class="msg" id="cmsg"></div>
<div class="actions"><button class="btn main" id="credit">Créditer</button><button class="btn" data-close>Fermer</button></div></div></div>

<div class="sheet" id="shMore"><div><h2>Listes et actions</h2>
<div class="actions"><button class="btn" data-list="devices">Appareils</button><button class="btn" data-list="tokens">Jetons</button><button class="btn" data-list="servers">Serveurs</button><button class="btn" data-list="plans">Forfaits</button></div>
<pre id="list">Choisissez une liste.</pre>
<h2 style="margin-top:14px">Révoquer / bloquer</h2><input id="rv" placeholder="Code du jeton ou ID appareil">
<div class="actions"><button class="btn" id="rvTok">Révoquer le jeton</button><button class="btn" id="blk">Bloquer</button><button class="btn" id="unb">Débloquer</button></div><div class="msg" id="rmsg"></div>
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
$('bTok').onclick=()=>open('shTok');$('bCred').onclick=()=>open('shCred');$('bMore').onclick=()=>open('shMore');

$('mint').onclick=async()=>{const m=$('tmsg');m.className='msg';m.textContent='';
  try{const r=await api('tokens',{method:'POST',body:JSON.stringify({count:+$('n').value,gb:+$('gb').value,days:+$('days').value,devices:+$('dev').value,note:$('note').value})});
    $('codes').hidden=false;$('codes').textContent=r.codes.join('\n');$('cpCodes').hidden=false;m.className='msg ok';m.textContent=r.codes.length+' jeton(s) créé(s)';refresh()}
  catch(e){m.className='msg err';m.textContent=e.message}};
$('cpCodes').onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText($('codes').textContent);$('tmsg').className='msg ok';$('tmsg').textContent='Copié'};

async function loadPlans(){if(plansLoaded)return;try{const r=await api('plans');const s=$('cplan');s.textContent='';r.plans.forEach(p=>{const o=el('option','',p.name+' · '+bytes(p.bytes)+' · '+p.days+' j · '+money(p.price));o.value=p.id;s.appendChild(o)});plansLoaded=true}catch(e){}}
$('credit').onclick=async()=>{const m=$('cmsg');m.className='msg';m.textContent='';
  try{await api('devices/credit',{method:'POST',body:JSON.stringify({id:$('cid').value.trim(),planId:$('cplan').value})});m.className='msg ok';m.textContent='Appareil crédité';$('cid').value='';refresh()}
  catch(e){m.className='msg err';m.textContent=e.message}};

document.querySelectorAll('[data-list]').forEach(b=>b.onclick=async()=>{const p=b.dataset.list;try{$('list').textContent=JSON.stringify(await api(p),null,2)}catch(e){$('list').textContent=e.message}});
async function act(p,body,okMsg){const m=$('rmsg');m.className='msg';try{await api(p,{method:'POST',body:JSON.stringify(body)});m.className='msg ok';m.textContent=okMsg;refresh()}catch(e){m.className='msg err';m.textContent=e.message}}
$('rvTok').onclick=()=>act('tokens/revoke',{code:$('rv').value.trim()},'Jeton révoqué');
$('blk').onclick=()=>act('devices/block',{id:$('rv').value.trim(),blocked:true},'Appareil bloqué');
$('unb').onclick=()=>act('devices/block',{id:$('rv').value.trim(),blocked:false},'Appareil débloqué');
if(KEY){api('stats').then(start).catch(()=>logout(''))}
</script></html>`;
