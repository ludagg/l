// Package sshwslib : client « SSH sur WebSocket via CDN », embarquable dans Android (gomobile).
//
// Reproduit la méthode des apps de tunnel SSH (type NapsternetV) : on ouvre une connexion TCP en clair
// vers le CDN, on envoie le payload HTTP d'upgrade BRUT (fourni par le .npvt), on lit la réponse 101,
// puis on parle SSH directement sur la même connexion (PAS de trames WebSocket RFC6455 — c'est un
// « faux WebSocket » qui sert seulement à passer les CDN et à être non facturé par l'opérateur).
// Une session SSH est établie par-dessus, et un proxy SOCKS5 local est exposé pour sing-box.
package sshwslib

import (
	"bufio"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"fmt"
	"net"
	"strings"
	"sync"
	"syscall"
	"time"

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
	rawConn  net.Conn
)

// bufConn : net.Conn dont les lectures passent d'abord par un bufio.Reader
// (les octets lus au-delà des en-têtes 101 pendant la poignée de main ne sont pas perdus).
type bufConn struct {
	net.Conn
	r *bufio.Reader
}

func (b *bufConn) Read(p []byte) (int, error) { return b.r.Read(p) }

// writeFragmented envoie la requête d'upgrade en fragmentant le début en petits segments TCP
// (TCP_NODELAY => un segment par Write), pour casser la détection du Host en clair par le DPI opérateur.
func writeFragmented(c net.Conn, b []byte) error {
	if tc, ok := c.(*net.TCPConn); ok {
		_ = tc.SetNoDelay(true)
	}
	head := 160 // couvre la ligne de requête + l'en-tête Host
	if head > len(b) {
		head = len(b)
	}
	for i := 0; i < head; i += 2 {
		j := i + 2
		if j > head {
			j = head
		}
		if _, err := c.Write(b[i:j]); err != nil {
			return err
		}
		time.Sleep(time.Millisecond)
	}
	if head < len(b) {
		if _, err := c.Write(b[head:]); err != nil {
			return err
		}
	}
	return nil
}

// Start établit la session et lance le SOCKS local.
//
//	connectAddr : hôte TCP à joindre (bug host non facturé, ou la distribution si pas de bug host)
//	port        : port TCP (80 en clair derrière le CDN)
//	payload     : requête d'upgrade brute ; [crlf] -> \r\n, [ua] -> userAgent. Doit contenir l'en-tête Host (la distribution).
//	username/password : compte SSH (compte partagé)
//	listen      : adresse du SOCKS local (ex. 127.0.0.1:7001)
func Start(connectAddr string, port int, payload, username, password, listen string, p Protector) error {
	mu.Lock()
	defer mu.Unlock()
	if listener != nil {
		return errors.New("ssh-ws déjà démarré")
	}
	if connectAddr == "" || username == "" {
		return errors.New("paramètres SSH-WS incomplets")
	}
	if port <= 0 {
		port = 80
	}

	// Connexion TCP protégée (exclue du VPN).
	nd := &net.Dialer{Timeout: 15 * time.Second}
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
	conn, err := nd.Dial("tcp", net.JoinHostPort(connectAddr, fmt.Sprintf("%d", port)))
	if err != nil {
		return fmt.Errorf("connexion au CDN impossible : %v", err)
	}

	// Poignée de main : envoyer le payload brut, lire la réponse jusqu'à 101.
	ua := "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36"
	req := strings.ReplaceAll(payload, "[crlf]", "\r\n")
	req = strings.ReplaceAll(req, "[cr]", "\r")
	req = strings.ReplaceAll(req, "[lf]", "\n")
	req = strings.ReplaceAll(req, "[ua]", ua)
	if req == "" {
		conn.Close()
		return errors.New("payload WebSocket manquant")
	}
	// CloudFront n'effectue l'upgrade (101) que si la requête porte une clé WebSocket valide ; sinon il redirige (302).
	// Les .npvt ne contiennent pas ces en-têtes : les apps les ajoutent à l'exécution. On fait pareil.
	if !strings.Contains(strings.ToLower(req), "sec-websocket-key") {
		kb := make([]byte, 16)
		_, _ = rand.Read(kb)
		extra := "Sec-WebSocket-Key: " + base64.StdEncoding.EncodeToString(kb) + "\r\nSec-WebSocket-Version: 13\r\n"
		if i := strings.LastIndex(req, "\r\n\r\n"); i >= 0 {
			req = req[:i+2] + extra + req[i+2:]
		} else {
			req = strings.TrimRight(req, "\r\n") + "\r\n" + extra + "\r\n"
		}
	}
	_ = conn.SetDeadline(time.Now().Add(20 * time.Second))
	// Fragmentation TCP : on écrit le début de la requête (ligne GET + en-tête Host) en petits
	// segments. Le DPI de l'opérateur ne peut plus repérer « cloudfront.net » d'un seul tenant
	// dans le Host en clair (donc plus de redirection vers la page de recharge à 0 Mo), tandis
	// que CloudFront réassemble le flux TCP sans problème. C'est la technique des apps « injector ».
	if err := writeFragmented(conn, []byte(req)); err != nil {
		conn.Close()
		return fmt.Errorf("envoi du payload : %v", err)
	}
	br := bufio.NewReader(conn)
	statusLine, err := br.ReadString('\n')
	if err != nil {
		conn.Close()
		// Nommer l'hôte joint : un timeout ici = la distribution (en-tête Host) ne répond pas (config inactive / mauvaise distribution).
		return fmt.Errorf("pas de réponse du CDN %s:%d : %v — vérifier que la distribution (en-tête Host du payload) est active et autorise HTTP", connectAddr, port, err)
	}
	if !strings.Contains(statusLine, "101") {
		// Lire les en-têtes pour récupérer Location (diagnostic : redirection HTTP->HTTPS = distribution mal réglée).
		loc := ""
		for {
			line, e := br.ReadString('\n')
			if e != nil || line == "\r\n" || line == "\n" {
				break
			}
			if strings.HasPrefix(strings.ToLower(line), "location:") {
				loc = strings.TrimSpace(line[len("location:"):])
			}
		}
		conn.Close()
		if loc != "" {
			return fmt.Errorf("upgrade refusé (%s) via %s:%d — redirection vers %s : la distribution CloudFront doit autoriser HTTP (port 80), pas rediriger vers HTTPS", strings.TrimSpace(statusLine), connectAddr, port, loc)
		}
		return fmt.Errorf("upgrade refusé (%s) via %s:%d", strings.TrimSpace(statusLine), connectAddr, port)
	}
	// Consommer le reste des en-têtes jusqu'à la ligne vide.
	for {
		line, err := br.ReadString('\n')
		if err != nil {
			conn.Close()
			return fmt.Errorf("en-têtes incomplets : %v", err)
		}
		if line == "\r\n" || line == "\n" {
			break
		}
	}

	// SSH par-dessus la connexion brute (les octets déjà bufférisés sont préservés par bufConn).
	transport := &bufConn{Conn: conn, r: br}
	cfg := &ssh.ClientConfig{
		User:            username,
		Auth:            []ssh.AuthMethod{ssh.Password(password), ssh.KeyboardInteractive(func(_, _ string, qs []string, _ []bool) ([]string, error) {
			a := make([]string, len(qs))
			for i := range qs {
				a[i] = password
			}
			return a, nil
		})},
		HostKeyCallback: ssh.InsecureIgnoreHostKey(), // joint via le CDN ; la confiance repose sur le compte
	}
	sc, chans, reqs, err := ssh.NewClientConn(transport, connectAddr, cfg)
	if err != nil {
		conn.Close()
		return fmt.Errorf("SSH refusé : %v", err)
	}
	_ = conn.SetDeadline(time.Time{}) // plus de délai une fois la session établie
	client := ssh.NewClient(sc, chans, reqs)

	ln, err := net.Listen("tcp", listen)
	if err != nil {
		client.Close()
		return fmt.Errorf("SOCKS local : %v", err)
	}
	listener = ln
	sshConn = sc
	rawConn = conn
	go serveSocks(ln, client)
	return nil
}

// Stop ferme le SOCKS, le SSH et la connexion.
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
	if rawConn != nil {
		_ = rawConn.Close()
		rawConn = nil
	}
}
