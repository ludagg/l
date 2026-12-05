#!/usr/bin/env python3
"""Lit les compteurs par utilisateur de sing-box (remis à zéro à chaque lecture) et les envoie à l'API."""
import json, os, subprocess, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
env = dict(l.strip().split('=', 1) for l in open(os.path.join(ROOT, '.env')) if '=' in l and not l.startswith('#'))
API = f"https://{env['API_DOMAIN']}:8443"

out = subprocess.run(['grpcurl', '-plaintext', '-import-path', os.path.join(ROOT, 'sing-box'), '-proto', 'stats.proto',
                      '-d', '{"pattern":"user>>>","reset":true}', '127.0.0.1:8081', 'v2ray.core.app.stats.command.StatsService/QueryStats'],
                     capture_output=True, text=True, timeout=20)
if out.returncode != 0:
    raise SystemExit(out.stderr)
totals = {}   # nom -> [envoi, réception]
for s in json.loads(out.stdout or '{}').get('stat', []):
    # nom : user>>>NOM>>>traffic>>>uplink|downlink
    parts = s['name'].split('>>>')
    if len(parts) == 4 and parts[0] == 'user':
        t = totals.setdefault(parts[1], [0, 0])
        t[0 if parts[3] == 'uplink' else 1] += int(s.get('value', 0))
usage = [{'name': n, 'bytes': up + down, 'up': up, 'down': down} for n, (up, down) in totals.items() if up + down > 0]
def system():
    try:
        mem = {l.split(':')[0]: int(l.split()[1]) * 1024 for l in open('/proc/meminfo')}
        st = os.statvfs('/')
        return {'load1': os.getloadavg()[0], 'cpus': os.cpu_count() or 1,
                'memTotal': mem['MemTotal'], 'memUsed': mem['MemTotal'] - mem['MemAvailable'],
                'swapTotal': mem.get('SwapTotal', 0), 'swapUsed': mem.get('SwapTotal', 0) - mem.get('SwapFree', 0),
                'diskTotal': st.f_blocks * st.f_frsize, 'diskUsed': (st.f_blocks - st.f_bfree) * st.f_frsize,
                'uptime': int(float(open('/proc/uptime').read().split()[0]))}
    except Exception:
        return None
# Toujours envoyé, même vide : sert de battement de cœur au tableau de bord (« collecte active »)
if True:
    req = urllib.request.Request(f'{API}/internal/usage', data=json.dumps({'usage': usage, 'system': system()}).encode(),
                                 headers={'Authorization': f"Bearer {env['INTERNAL_KEY']}", 'content-type': 'application/json'})
    urllib.request.urlopen(req, timeout=15).read()
    if usage: print(f'{len(usage)} utilisateurs comptabilisés')
