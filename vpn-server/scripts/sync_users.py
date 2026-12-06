#!/usr/bin/env python3
"""Génère la config sing-box depuis l'API (utilisateurs actifs) et recharge sing-box si elle change."""
import json, os, subprocess, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
env = dict(l.strip().split('=', 1) for l in open(os.path.join(ROOT, '.env')) if '=' in l and not l.startswith('#'))
STATE = os.path.join(ROOT, 'data', 'reality.json')          # clés Reality générées par le bootstrap
# Installation native : INTERNAL_URL=http://127.0.0.1:8080 ; sans Reality (serveur sans IPv4 / mode CDN seul) : CDN_ONLY=1
API = env.get('INTERNAL_URL') or f"https://{env['API_DOMAIN']}:8443"
CDN_ONLY = env.get('CDN_ONLY') == '1'
OUT = os.path.join(ROOT, 'sing-box', 'config.json')

req = urllib.request.Request(f'{API}/internal/singbox-users', headers={'Authorization': f"Bearer {env['INTERNAL_KEY']}"})
users = json.load(urllib.request.urlopen(req, timeout=15))['users']
reality = {} if CDN_ONLY else json.load(open(STATE))

vless = [{'name': u['name'], 'uuid': u['uuid'], 'flow': 'xtls-rprx-vision'} for u in users]
ws = [{'name': u['name'], 'uuid': u['uuid']} for u in users]   # mode CDN : pas de flow Vision en WebSocket
socks = [{'username': u['name'], 'password': u['password']} for u in users] + [{'username': 'bootstrap', 'password': env['BOOTSTRAP_PASSWORD']}]
names = [u['name'] for u in users]

tpl = open(os.path.join(ROOT, 'sing-box', 'config.template.json')).read()
for k, v in {'REALITY_SNI': env.get('REALITY_SNI', ''), 'REALITY_PRIVATE_KEY': reality.get('private_key', ''), 'REALITY_SHORT_ID': reality.get('short_id', ''), 'API_DOMAIN': env['API_DOMAIN']}.items():
    tpl = tpl.replace(f'@@{k}@@', v)
cfg = json.loads(tpl.replace('"@@VLESS_USERS@@"', json.dumps(vless)).replace('"@@WS_USERS@@"', json.dumps(ws)).replace('"@@SOCKS_USERS@@"', json.dumps(socks)).replace('"@@STATS_USERS@@"', json.dumps(names)))
if CDN_ONLY:                                   # pas de Reality ; pas de socks de secours
    cfg['inbounds'] = [i for i in cfg['inbounds'] if i['tag'] == 'vless-ws-in']
if env.get('WS_LISTEN'):                       # Caddy est sur la même machine : le WebSocket n'a pas à être exposé
    for i in cfg['inbounds']:
        if i['tag'] == 'vless-ws-in': i['listen'] = env['WS_LISTEN']
if env.get('NO_STATS') == '1':                 # binaire sing-box sans l'API de comptage (version officielle)
    cfg.pop('experimental', None)
else:
    cfg['experimental']['v2ray_api']['stats']['inbounds'] = [i['tag'] for i in cfg['inbounds']]
new = json.dumps(cfg, indent=2)

old = open(OUT).read() if os.path.exists(OUT) else ''
if new != old:
    tmp = OUT + '.tmp'; open(tmp, 'w').write(new); os.replace(tmp, OUT)
    # sing-box recharge sa configuration sur SIGHUP (VÉRIFIER sur votre version)
    subprocess.run(env.get('RELOAD_CMD') or 'docker kill -s HUP vpn-server-sing-box-1', shell=True, check=False)
    print(f'config mise à jour : {len(users)} utilisateurs')
