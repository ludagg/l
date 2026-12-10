package main

import (
	"bufio"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"net"
	"os"
	"strconv"
	"strings"
	"time"
)

// Mode diagnostic (--probe) : essaie plusieurs façons d'envoyer le leurre + la vraie requête vers
// le bug host et note, pour chacune, ce que le réseau répond (statut, fermeture, délai). Aucune
// authentification SSH n'est tentée : on s'arrête à la bannière du serveur. Le résultat est écrit
// à l'écran ET dans diagnostic.txt, à renvoyer tel quel (pas besoin de photo).

type probeStep struct {
	kind string // send | wait | resp | idle | banner
	data []byte
	ms   int
}

type probeResult struct {
	name   string
	ok     bool
	detail string
}

func wsKey() string {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	return base64.StdEncoding.EncodeToString(b)
}

func errText(err error) string {
	var ne net.Error
	switch {
	case errors.Is(err, io.EOF):
		return "connexion FERMÉE par l'autre côté (EOF)"
	case errors.As(err, &ne) && ne.Timeout():
		return "aucune réponse (délai dépassé)"
	default:
		return err.Error()
	}
}

func firstLine(b []byte) string {
	s := string(b)
	if i := strings.IndexAny(s, "\r\n"); i >= 0 {
		s = s[:i]
	}
	if len(s) > 60 {
		s = s[:60] + "…"
	}
	return s
}

// readResp lit une réponse HTTP complète (en-têtes + corps) ; pas de corps pour un 101.
func readResp(br *bufio.Reader) (string, map[string]string, error) {
	status, err := br.ReadString('\n')
	status = strings.TrimSpace(status)
	if err != nil {
		return status, nil, err
	}
	hdr := map[string]string{}
	var cl int64 = -1
	chunked := false
	for {
		l, e := br.ReadString('\n')
		if e != nil {
			return status, hdr, e
		}
		if l == "\r\n" || l == "\n" {
			break
		}
		if i := strings.IndexByte(l, ':'); i > 0 {
			k := strings.ToLower(strings.TrimSpace(l[:i]))
			v := strings.TrimSpace(l[i+1:])
			hdr[k] = v
			if k == "content-length" {
				cl, _ = strconv.ParseInt(v, 10, 64)
			}
			if k == "transfer-encoding" && strings.Contains(strings.ToLower(v), "chunked") {
				chunked = true
			}
		}
	}
	if strings.Contains(status, " 101") {
		return status, hdr, nil
	}
	if chunked {
		for {
			l, e := br.ReadString('\n')
			if e != nil {
				return status, hdr, e
			}
			sz := strings.TrimSpace(l)
			if i := strings.IndexByte(sz, ';'); i >= 0 {
				sz = sz[:i]
			}
			n, e := strconv.ParseInt(sz, 16, 64)
			if e != nil {
				return status, hdr, e
			}
			if n == 0 {
				_, _ = br.ReadString('\n')
				break
			}
			if _, e := io.CopyN(io.Discard, br, n+2); e != nil {
				return status, hdr, e
			}
		}
	} else if cl > 0 {
		if _, e := io.CopyN(io.Discard, br, cl); e != nil {
			return status, hdr, e
		}
	}
	return status, hdr, nil
}

func runVariant(out func(string), addr string, port int, steps []probeStep) (bool, string) {
	t0 := time.Now()
	ms := func() int64 { return time.Since(t0).Milliseconds() }
	c, err := net.DialTimeout("tcp", net.JoinHostPort(addr, strconv.Itoa(port)), 10*time.Second)
	if err != nil {
		out("   ✗ connexion TCP impossible : " + errText(err))
		return false, "TCP impossible"
	}
	defer c.Close()
	if tc, ok := c.(*net.TCPConn); ok {
		_ = tc.SetNoDelay(true)
	}
	br := bufio.NewReader(c)
	got101 := false
	last := ""
	for _, s := range steps {
		switch s.kind {
		case "send":
			_ = c.SetWriteDeadline(time.Now().Add(8 * time.Second))
			if _, err := c.Write(s.data); err != nil {
				out(fmt.Sprintf("   → %4d ms : envoi impossible : %s", ms(), errText(err)))
				return false, "envoi impossible"
			}
			out(fmt.Sprintf("   → %4d ms : envoi de %d octets (%s)", ms(), len(s.data), firstLine(s.data)))
		case "wait":
			time.Sleep(time.Duration(s.ms) * time.Millisecond)
		case "resp":
			_ = c.SetReadDeadline(time.Now().Add(8 * time.Second))
			st, h, err := readResp(br)
			if err != nil {
				out(fmt.Sprintf("   ← %4d ms : %s", ms(), errText(err)))
				return false, errText(err)
			}
			extra := ""
			for _, k := range []string{"location", "server", "via"} {
				if v := h[k]; v != "" {
					extra += " | " + k + ": " + v
				}
			}
			out(fmt.Sprintf("   ← %4d ms : %s%s", ms(), st, extra))
			last = st
			if strings.Contains(st, " 101") {
				got101 = true
			}
		case "idle":
			_ = c.SetReadDeadline(time.Now().Add(time.Duration(s.ms) * time.Millisecond))
			_, err := br.Peek(1)
			var ne net.Error
			if errors.As(err, &ne) && ne.Timeout() {
				out(fmt.Sprintf("   · %4d ms : la connexion reste OUVERTE après la réponse", ms()))
			} else if err != nil {
				out(fmt.Sprintf("   · %4d ms : la connexion a été FERMÉE après la réponse (%s)", ms(), errText(err)))
				return false, "fermée après le leurre"
			}
			return true, "reste ouverte"
		case "banner":
			_ = c.SetReadDeadline(time.Now().Add(6 * time.Second))
			buf := make([]byte, 32)
			n, err := br.Read(buf)
			if n > 0 && strings.HasPrefix(string(buf[:n]), "SSH-") {
				out(fmt.Sprintf("   ✓ %4d ms : bannière SSH reçue (%s)", ms(), firstLine(buf[:n])))
				return got101, "bannière SSH reçue"
			}
			out(fmt.Sprintf("   ← %4d ms : pas de bannière SSH (%s)", ms(), errText(err)))
			return false, "pas de bannière"
		}
	}
	return got101, last
}

// runProbe exécute toutes les variantes et affiche un résumé.
func runProbe(connectAddr string, port int, frontHost, path string) {
	f, ferr := os.Create("diagnostic.txt")
	var w io.Writer = os.Stdout
	if ferr == nil {
		defer f.Close()
		w = io.MultiWriter(os.Stdout, f)
	}
	out := func(s string) { fmt.Fprintln(w, s) }

	bug := connectAddr
	decoy := []byte("GET / HTTP/1.1\r\nHost: " + bug + "\r\n\r\n")
	decoyRich := []byte("GET / HTTP/1.1\r\nHost: " + bug + "\r\nUser-Agent: Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36\r\nAccept: */*\r\nConnection: keep-alive\r\n\r\n")
	realKey := func() []byte {
		return []byte("GET " + path + " HTTP/1.1\r\nHost: " + frontHost + "\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: " + wsKey() + "\r\nSec-WebSocket-Version: 13\r\n\r\n")
	}
	realNoKey := []byte("GET " + path + " HTTP/1.1\r\nHost: " + frontHost + "\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n")

	type variant struct {
		name  string
		addr  string
		steps []probeStep
	}
	send := func(b []byte) probeStep { return probeStep{kind: "send", data: b} }
	wait := func(ms int) probeStep { return probeStep{kind: "wait", ms: ms} }
	resp := probeStep{kind: "resp"}
	banner := probeStep{kind: "banner"}
	vs := []variant{
		{"1. Leurre, ATTENDRE sa réponse, puis vraie requête", bug,
			[]probeStep{send(decoy), resp, send(realKey()), resp, banner}},
		{"2. Leurre puis vraie requête aussitôt (2 envois)", bug,
			[]probeStep{send(decoy), send(realKey()), resp, resp, banner}},
		{"3. Leurre + vraie requête dans UN SEUL envoi", bug,
			[]probeStep{send(append(append([]byte{}, decoy...), realKey()...)), resp, resp, banner}},
		{"4. Leurre, pause 300 ms, vraie requête SANS clé WebSocket", bug,
			[]probeStep{send(decoy), wait(300), send(realNoKey), resp, resp, banner}},
		{"5. Leurre enrichi (User-Agent, Accept), attendre sa réponse, puis vraie requête", bug,
			[]probeStep{send(decoyRich), resp, send(realKey()), resp, banner}},
		{"6. Vraie requête seule vers le bug host (sans leurre)", bug,
			[]probeStep{send(realKey()), resp, banner}},
		{"7. Leurre seul : la connexion reste-t-elle ouverte ?", bug,
			[]probeStep{send(decoy), resp, {kind: "idle", ms: 3000}}},
		{"8. Connexion DIRECTE à la distribution (sans bug host)", frontHost,
			[]probeStep{send(realKey()), resp, banner}},
	}

	out("=== DIAGNOSTIC Krypton PC ===")
	out("Heure : " + time.Now().Format("2006-01-02 15:04:05"))
	out(fmt.Sprintf("Bug host : %s:%d   Distribution : %s   Chemin : %s", bug, port, frontHost, path))
	out("")
	var res []probeResult
	for _, v := range vs {
		out(v.name + "   [vers " + v.addr + "]")
		ok, detail := runVariant(out, v.addr, port, v.steps)
		res = append(res, probeResult{v.name, ok, detail})
		out("")
		time.Sleep(1500 * time.Millisecond)
	}
	out("=== RÉSUMÉ ===")
	for _, r := range res {
		mark := "✗"
		if r.ok {
			mark = "✓"
		}
		out(fmt.Sprintf(" %s %s  →  %s", mark, r.name, r.detail))
	}
	if ferr == nil {
		out("")
		out("Ce résultat est aussi enregistré dans le fichier diagnostic.txt (à renvoyer).")
	}
}
