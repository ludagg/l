//go:build windows && !novpn

package main

import (
	"context"
	"fmt"
	"time"

	box "github.com/sagernet/sing-box"
	"github.com/sagernet/sing-box/include"
	"github.com/sagernet/sing-box/option"
	sjson "github.com/sagernet/sing/common/json"
)

// startVPN démarre sing-box dans ce processus (TUN + routage). Demande les droits administrateur.
// Retourne une fonction d'arrêt qui retire proprement les routes et ferme l'interface.
func startVPN(socksListen string) (func(), error) {
	raw, err := vpnConfig(socksListen)
	if err != nil {
		return nil, err
	}
	ctx := include.Context(context.Background())
	opts, err := sjson.UnmarshalExtendedContext[option.Options](ctx, raw)
	if err != nil {
		return nil, fmt.Errorf("configuration VPN invalide : %v", err)
	}
	ctx, cancel := context.WithCancel(ctx)
	instance, err := box.New(box.Options{Context: ctx, Options: opts})
	if err != nil {
		cancel()
		return nil, fmt.Errorf("création du VPN : %v (lancer en tant qu'administrateur ?)", err)
	}
	if err := instance.Start(); err != nil {
		cancel()
		_ = instance.Close()
		return nil, fmt.Errorf("démarrage du VPN : %v (lancer en tant qu'administrateur ?)", err)
	}
	return func() {
		done := make(chan struct{})
		go func() { _ = instance.Close(); close(done) }()
		select {
		case <-done:
		case <-time.After(10 * time.Second):
		}
		cancel()
	}, nil
}
