// Package dnsttlib : client dnstt (tunnel via DNS) embarquable dans une application Android (gomobile).
// Dérivé de dnstt-client (domaine public, CC0) : voir https://www.bamsoftware.com/software/dnstt/
package dnsttlib

import (
	"context"
	"errors"
	"fmt"
	"net"
	"sync"
	"syscall"

	"www.bamsoftware.com/git/dnstt.git/dns"
	"www.bamsoftware.com/git/dnstt.git/noise"
)

// Protector exclut un socket du VPN (VpnService.protect) pour qu'il ne repasse pas dans le tunnel.
type Protector interface {
	Protect(fd int32) bool
}

var (
	mu      sync.Mutex
	current *net.TCPListener
	done    chan error
)

// Start lance le client : il écoute en TCP sur listen (ex. "127.0.0.1:7000") et relaie vers le serveur
// dnstt du domaine donné, en interrogeant le résolveur DNS UDP resolver ("ip:53").
// pubkeyHex : clé publique du serveur (64 caractères hexadécimaux).
func Start(domain, pubkeyHex, resolver, listen string, p Protector) error {
	mu.Lock()
	defer mu.Unlock()
	if current != nil {
		return errors.New("dnstt déjà démarré")
	}
	name, err := dns.ParseName(domain)
	if err != nil {
		return fmt.Errorf("domaine invalide : %v", err)
	}
	pubkey, err := noise.DecodeKey(pubkeyHex)
	if err != nil {
		return fmt.Errorf("clé publique invalide : %v", err)
	}
	if resolver == "" {
		return errors.New("résolveur DNS manquant")
	}
	remote, err := net.ResolveUDPAddr("udp", resolver)
	if err != nil {
		return err
	}
	laddr, err := net.ResolveTCPAddr("tcp", listen)
	if err != nil {
		return err
	}
	lc := net.ListenConfig{}
	if p != nil {
		lc.Control = func(network, address string, c syscall.RawConn) error {
			var perr error
			if err := c.Control(func(fd uintptr) {
				if !p.Protect(int32(fd)) {
					perr = errors.New("protect a échoué")
				}
			}); err != nil {
				return err
			}
			return perr
		}
	}
	pc, err := lc.ListenPacket(context.Background(), "udp", ":0")
	if err != nil {
		return err
	}
	ln, err := net.ListenTCP("tcp", laddr)
	if err != nil {
		pc.Close()
		return fmt.Errorf("écoute locale : %v", err)
	}
	current = ln
	done = make(chan error, 1)
	d := done
	go func() {
		err := run(pubkey, name, ln, remote, NewDNSPacketConn(pc, remote, name))
		mu.Lock()
		current = nil
		mu.Unlock()
		d <- err
	}()
	return nil
}

// Stop arrête le client.
func Stop() {
	mu.Lock()
	ln, d := current, done
	mu.Unlock()
	if ln != nil {
		ln.Close()
		if d != nil {
			<-d
		}
	}
}
