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
	"io"
	"net"
	"strconv"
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

// injectWSKey ajoute Sec-WebSocket-Key/Version à une requête d'upgrade qui ne les a pas
// (CloudFront accepte avec ou sans, mais certaines configs l'exigent).
func injectWSKey(part string) string {
	if strings.Contains(strings.ToLower(part), "sec-websocket-key") {
		return part
	}
	kb := make([]byte, 16)
	_, _ = rand.Read(kb)
	extra := "Sec-WebSocket-Key: " + base64.StdEncoding.EncodeToString(kb) + "\r\nSec-WebSocket-Version: 13\r\n"
	if i := strings.LastIndex(part, "\r\n\r\n"); i >= 0 {
		return part[:i+2] + extra + part[i+2:]
	}
	return strings.TrimRight(part, "\r\n") + "\r\n" + extra + "\r\n"
}

// writeChunked écrit en petits segments TCP (2 octets) pour qu'un DPI ne puisse pas repérer
// « cloudfront.net » d'un seul tenant dans l'en-tête Host de la vraie requête.
func writeChunked(c net.Conn, b []byte) error {
	for i := 0; i < len(b); i += 2 {
		j := i + 2
		if j > len(b) {
			j = len(b)
		}
		if _, err := c.Write(b[i:j]); err != nil {
			return err
		}
		time.Sleep(time.Millisecond)
	}
	return nil
}

// writeSegments écrit le payload en segments TCP séparés à chaque marqueur [split].
// Méthode des apps « injector » : la requête LEURRE (segment 0) est écrite EN ENTIER pour que
// l'opérateur voie son Host = bug host whitelisté et autorise le flux ; les segments suivants
// (la vraie requête d'upgrade vers la distribution) sont FRAGMENTÉS pour que l'opérateur ne
// puisse pas repérer « cloudfront.net » et refermer la connexion.
func writeSegments(c net.Conn, parts []string) error {
	if tc, ok := c.(*net.TCPConn); ok {
		_ = tc.SetNoDelay(true)
	}
	for i, p := range parts {
		if i == 0 {
			if _, err := c.Write([]byte(p)); err != nil { // leurre en entier (Host visible)
				return err
			}
			continue
		}
		time.Sleep(60 * time.Millisecond) // laisser le proxy traiter le leurre avant la vraie requête
		if err := writeChunked(c, []byte(p)); err != nil { // vraie requête fragmentée
			return err
		}
	}
	return nil
}

// discardChunked consomme un corps HTTP en « chunked » (réponse éventuelle au leurre).
func discardChunked(br *bufio.Reader) error {
	for {
		line, err := br.ReadString('\n')
		if err != nil {
			return err
		}
		sz := strings.TrimSpace(line)
		if i := strings.IndexByte(sz, ';'); i >= 0 {
			sz = sz[:i]
		}
		n, err := strconv.ParseInt(sz, 16, 64)
		if err != nil {
			return err
		}
		if n == 0 {
			_, _ = br.ReadString('\n') // \r\n final
			return nil
		}
		if _, err := io.CopyN(io.Discard, br, n+2); err != nil { // +2 : \r\n
			return err
		}
	}
}

// readUntil101 lit les réponses jusqu'au « 101 Switching Protocols », en ignorant une éventuelle
// réponse intermédiaire au leurre. Retourne (statusLine, location, ok). ok=true seulement sur 101.
func readUntil101(br *bufio.Reader) (string, string, bool, error) {
	lastStatus, lastLoc := "", ""
	for attempt := 0; attempt < 4; attempt++ {
		status, err := br.ReadString('\n')
		if err != nil {
			return status, "", false, err
		}
		var cl int64 = -1
		chunked := false
		loc := ""
		for {
			line, err := br.ReadString('\n')
			if err != nil {
				return status, loc, false, err
			}
			if line == "\r\n" || line == "\n" {
				break
			}
			low := strings.ToLower(line)
			switch {
			case strings.HasPrefix(low, "location:"):
				loc = strings.TrimSpace(line[len("location:"):])
			case strings.HasPrefix(low, "content-length:"):
				cl, _ = strconv.ParseInt(strings.TrimSpace(line[len("content-length:"):]), 10, 64)
			case strings.HasPrefix(low, "transfer-encoding:") && strings.Contains(low, "chunked"):
				chunked = true
			}
		}
		if strings.Contains(status, "101") {
			return status, "", true, nil // en-têtes déjà consommés ci-dessus
		}
		// Réponse intermédiaire (CloudFront répond au leurre si l'opérateur le transmet au lieu de
		// « splice », ou redirection) : on consomme le corps et on reboucle vers le vrai 101.
		lastStatus, lastLoc = status, loc
		switch {
		case chunked:
			if err := discardChunked(br); err != nil {
				return status, loc, false, err
			}
		case cl > 0:
			if _, err := io.CopyN(io.Discard, br, cl); err != nil {
				return status, loc, false, err
			}
		case cl == 0:
			// pas de corps : reboucler
		default:
			// corps non délimité (ni Content-Length ni chunked) : on ne peut pas resynchroniser -> échec.
			return status, loc, false, nil
		}
	}
	return lastStatus, lastLoc, false, nil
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
	// Découpe aux marqueurs [split] : requête leurre (Host = bug host whitelisté) puis, dans un
	// segment TCP distinct, la vraie requête d'upgrade (Host = distribution). La clé WebSocket est
	// injectée dans le segment qui porte « Upgrade: websocket ».
	parts := strings.Split(req, "[split]")
	for i := range parts {
		if strings.Contains(strings.ToLower(parts[i]), "upgrade: websocket") {
			parts[i] = injectWSKey(parts[i])
		}
	}
	_ = conn.SetDeadline(time.Now().Add(20 * time.Second))
	if err := writeSegments(conn, parts); err != nil {
		conn.Close()
		return fmt.Errorf("envoi du payload : %v", err)
	}
	br := bufio.NewReader(conn)
	statusLine, loc, ok, err := readUntil101(br)
	if err != nil {
		conn.Close()
		// Timeout ici = le proxy opérateur retient la connexion (leurre non reconnu) ou la distribution ne répond pas.
		return fmt.Errorf("pas de réponse du CDN %s:%d : %v — vérifier le bug host (leurre) et que la distribution autorise HTTP", connectAddr, port, err)
	}
	if !ok {
		conn.Close()
		if loc != "" {
			return fmt.Errorf("upgrade refusé (%s) via %s:%d — redirection vers %s : le proxy opérateur bloque (bug host du leurre non reconnu ?)", strings.TrimSpace(statusLine), connectAddr, port, loc)
		}
		return fmt.Errorf("upgrade refusé (%s) via %s:%d", strings.TrimSpace(statusLine), connectAddr, port)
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
