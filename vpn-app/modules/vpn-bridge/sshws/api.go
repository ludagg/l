// Package sshwslib : client « SSH sur WebSocket via CDN », embarquable dans Android (gomobile).
// Il ouvre un WebSocket (HTTP clair, port 80 en général) vers le CDN, établit une session SSH par-dessus,
// et expose un proxy SOCKS5 local. sing-box route tout le trafic du téléphone dans ce SOCKS (comme pour dnstt).
// C'est l'architecture « bug host » : on se connecte à un domaine non facturé (connectAddr) en mettant la
// distribution CDN dans l'en-tête Host, et le CDN route vers le serveur SSH d'origine.
package sshwslib

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/coder/websocket"
	"golang.org/x/crypto/ssh"
)

// Protector exclut un socket du VPN (VpnService.protect) pour qu'il ne reboucle pas dans le tunnel.
type Protector interface {
	Protect(fd int32) bool
}

var (
	mu       sync.Mutex
	listener net.Listener
	sshConn  ssh.Conn
	wsCloser func()
)

// Start établit la session et lance le SOCKS local.
//
//	connectAddr : hôte TCP à joindre (bug host de l'opérateur, ou la distribution si pas de bug host)
//	port        : port TCP (80 en clair, derrière CloudFront)
//	hostHeader  : valeur de l'en-tête Host (la distribution CloudFront) — c'est lui qui route côté CDN
//	path        : chemin WebSocket (ex. /ssh-ws)
//	ua          : User-Agent à envoyer (vide => défaut)
//	username/password : compte SSH (compte partagé illimité)
//	listen      : adresse du SOCKS local (ex. 127.0.0.1:7001)
func Start(connectAddr string, port int, hostHeader, path, ua, username, password, listen string, p Protector) error {
	mu.Lock()
	defer mu.Unlock()
	if listener != nil {
		return errors.New("ssh-ws déjà démarré")
	}
	if connectAddr == "" || hostHeader == "" || username == "" {
		return errors.New("paramètres SSH-WS incomplets")
	}
	if port <= 0 {
		port = 80
	}
	if path == "" {
		path = "/ssh-ws"
	}
	if ua == "" {
		ua = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36"
	}
	dialTarget := net.JoinHostPort(connectAddr, fmt.Sprintf("%d", port))

	// Dialer protégé : chaque connexion sortante est exclue du VPN.
	nd := &net.Dialer{Timeout: 20 * time.Second}
	if p != nil {
		nd.Control = func(network, address string, c syscall.RawConn) error {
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

	// WebSocket : on force la connexion TCP vers connectAddr (bug host), tout en envoyant Host = hostHeader.
	httpClient := &http.Client{Transport: &http.Transport{
		DialContext: func(ctx context.Context, network, _ string) (net.Conn, error) { return nd.DialContext(ctx, "tcp", dialTarget) },
	}}
	if !strings.HasPrefix(path, "/") {
		path = "/" + path
	}
	url := "ws://" + hostHeader + path // le Host de la requête vient de l'URL = la distribution
	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	defer cancel()
	c, _, err := websocket.Dial(ctx, url, &websocket.DialOptions{
		HTTPClient: httpClient,
		HTTPHeader: http.Header{"User-Agent": {ua}},
	})
	if err != nil {
		return fmt.Errorf("WebSocket refusé : %v", err)
	}
	c.SetReadLimit(-1)
	netConn := websocket.NetConn(context.Background(), c, websocket.MessageBinary)

	// SSH par-dessus le WebSocket.
	cfg := &ssh.ClientConfig{
		User:            username,
		Auth:            []ssh.AuthMethod{ssh.Password(password)},
		HostKeyCallback: ssh.InsecureIgnoreHostKey(), // le serveur est joint via le CDN ; la confiance repose sur le compte
		Timeout:         20 * time.Second,
	}
	conn, chans, reqs, err := ssh.NewClientConn(netConn, hostHeader, cfg)
	if err != nil {
		netConn.Close()
		return fmt.Errorf("SSH refusé : %v", err)
	}
	client := ssh.NewClient(conn, chans, reqs)

	ln, err := net.Listen("tcp", listen)
	if err != nil {
		client.Close()
		return fmt.Errorf("SOCKS local : %v", err)
	}

	listener = ln
	sshConn = conn
	wsCloser = func() { _ = c.Close(websocket.StatusNormalClosure, "") }

	go serveSocks(ln, client)
	return nil
}

// Stop ferme le SOCKS, le SSH et le WebSocket.
func Stop() {
	mu.Lock()
	defer mu.Unlock()
	if listener != nil {
		_ = listener.Close()
		listener = nil
	}
	if sshConn != nil {
		_ = sshConn.Close()
		sshConn = nil
	}
	if wsCloser != nil {
		wsCloser()
		wsCloser = nil
	}
}
