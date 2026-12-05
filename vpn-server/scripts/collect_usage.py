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
totals = {}
for s in json.loads(out.stdout or '{}').get('stat', []):
    # nom : user>>>NOM>>>traffic>>>uplink|downlink
    parts = s['name'].split('>>>')
    if len(parts) == 4 and parts[0] == 'user':
        totals[parts[1]] = totals.get(parts[1], 0) + int(s.get('value', 0))
usage = [{'name': n, 'bytes': b} for n, b in totals.items() if b > 0]
if usage:
    req = urllib.request.Request(f'{API}/internal/usage', data=json.dumps({'usage': usage}).encode(),
                                 headers={'Authorization': f"Bearer {env['INTERNAL_KEY']}", 'content-type': 'application/json'})
    urllib.request.urlopen(req, timeout=15).read()
    print(f'{len(usage)} utilisateurs comptabilisés')
