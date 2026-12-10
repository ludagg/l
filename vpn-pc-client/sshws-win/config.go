package main

import (
	"encoding/json"
	"os"
	"path/filepath"
)

// vpnConfig construit la configuration sing-box : une interface TUN (wintun, embarquée dans
// sing-tun) qui capture TOUT le trafic du PC, envoyé vers le proxy SOCKS5 local du tunnel SSH-WS.
//
// Anti-boucle : le processus du tunnel (sshws-win.exe) est routé « direct » AVANT tout le reste,
// sinon sa propre connexion vers le CDN rentrerait dans le TUN et bouclerait sur elle-même.
func vpnConfig(socksListen string) ([]byte, error) {
	host, port, err := splitHostPort(socksListen)
	if err != nil {
		return nil, err
	}
	// nom réel du programme (avec .exe) : c'est ce que sing-box compare, quel que soit le mode de lancement.
	self := filepath.Base(os.Args[0])
	if exe, err := os.Executable(); err == nil {
		self = filepath.Base(exe)
	}
	cfg := map[string]any{
		"log": map[string]any{"level": "warn", "timestamp": true},
		"dns": map[string]any{
			"servers": []any{
				// « bootstrap » (direct) : résout les noms sans passer par le tunnel.
				map[string]any{"type": "udp", "tag": "bootstrap", "server": "1.1.1.1"},
				// « remote » : DNS du trafic de l'utilisateur, à travers le tunnel (pas de fuite DNS).
				map[string]any{"type": "https", "tag": "remote", "server": "1.1.1.1", "detour": "proxy"},
			},
			"final": "remote",
		},
		"inbounds": []any{map[string]any{
			"type": "tun", "tag": "tun-in", "interface_name": "Krypton",
			"address":    []string{"172.19.0.1/30"},
			"auto_route": true, "strict_route": false, "stack": "mixed",
		}},
		"outbounds": []any{
			map[string]any{"type": "socks", "tag": "proxy", "server": host, "server_port": port, "version": "5"},
			map[string]any{"type": "direct", "tag": "direct"},
		},
		"route": map[string]any{
			"rules": []any{
				// 1) le tunnel lui-même ne passe JAMAIS dans le TUN (évite la boucle).
				map[string]any{"process_name": []string{self}, "outbound": "direct"},
				map[string]any{"action": "sniff"},
				map[string]any{"protocol": "dns", "action": "hijack-dns"},
				// réseau local (imprimante, NAS, routeur…) : hors tunnel.
				map[string]any{"ip_is_private": true, "outbound": "direct"},
				// QUIC bloqué : force HTTP/2 sur TCP (le tunnel SSH ne transporte pas l'UDP).
				map[string]any{"network": "udp", "port": 443, "action": "reject"},
			},
			"final":                   "proxy",
			"auto_detect_interface":   true,
			"find_process":            true,
			"default_domain_resolver": "bootstrap",
		},
	}
	return json.MarshalIndent(cfg, "", "  ")
}
