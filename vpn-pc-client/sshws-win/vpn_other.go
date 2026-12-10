//go:build !windows || novpn

package main

import "errors"

// startVPN : le mode VPN complet (TUN) n'est fourni que pour Windows dans ce programme.
func startVPN(socksListen string) (func(), error) {
	return nil, errors.New("le mode --vpn n'est disponible que sous Windows")
}
