// Commande sshws-win : client SSH-sur-WebSocket pour PC Windows, même technique que l'app
// mobile Krypton (et Geny) : ouvre une connexion TCP brute vers un CDN (CloudFront), envoie une
// requête d'upgrade WebSocket (avec, en option, le mécanisme leurre + [split] pour passer un
// bug host d'opérateur si le PC est en partage de connexion 0 Mo), établit une session SSH par
// dessus, et expose un proxy SOCKS5 local. sing-box (ou tout autre client TUN) se branche sur ce
// SOCKS5 pour router tout le trafic du PC dans le tunnel.
//
// Usage :
//
//	sshws-win.exe config.npvt [--bughost=m.batch.com] [--listen=127.0.0.1:1080]
//
// config.npvt : le même fichier exporté par le panel / Geny (format NPVO1, JSON après l'en-tête).
package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"net"
	"os"
	"os/signal"
	"regexp"
	"strconv"
	"strings"

	sshwslib "krypton/sshwslib"
)

type npvtFile struct {
	Configs []struct {
		Name      string `json:"name"`
		Address   string `json:"address"`
		Username  string `json:"username"`
		Payload   string `json:"payload"`
		SSHConfig struct {
			SSHHost     string `json:"sshHost"`
			SSHPort     int    `json:"sshPort"`
			SSHUsername string `json:"sshUsername"`
			SSHPassword string `json:"sshPassword"`
			Payload     string `json:"payload"`
		} `json:"sshConfig"`
	} `json:"configs"`
}

var reHost = regexp.MustCompile(`(?im)\bHost:\s*([^\s\[\]]+)`)
var reReqLine = regexp.MustCompile(`(?im)^\s*(?:GET|POST|CONNECT|PUT)\s+(\S+)\s+HTTP`)

type parsed struct {
	host, username, password, payload, frontHost, path string
	port                                               int
}

// parseNpvt lit un fichier .npvt (en-tête "NPVO1" puis JSON) et en extrait les paramètres de
// connexion, en préférant les champs sshConfig (mêmes règles que Service.parseNpvt côté backend).
func parseNpvt(raw []byte) (*parsed, error) {
	s := string(raw)
	if i := strings.IndexByte(s, '{'); i > 0 {
		s = s[i:]
	}
	var f npvtFile
	if err := json.Unmarshal([]byte(s), &f); err != nil {
		return nil, fmt.Errorf("fichier .npvt illisible : %v", err)
	}
	if len(f.Configs) == 0 {
		return nil, fmt.Errorf(".npvt sans config")
	}
	c := f.Configs[0]
	host, username, password, payload := c.SSHConfig.SSHHost, c.SSHConfig.SSHUsername, c.SSHConfig.SSHPassword, c.SSHConfig.Payload
	port := c.SSHConfig.SSHPort
	if host == "" {
		host = c.Address
	}
	if username == "" {
		username = c.Username
	}
	if payload == "" {
		payload = c.Payload
	}
	if payload == "" {
		return nil, fmt.Errorf(".npvt sans payload d'upgrade")
	}
	if port == 0 {
		port = 80
	}
	reqRaw := strings.ReplaceAll(payload, "[crlf]", "\r\n")
	path := "/ssh-ws"
	if m := reReqLine.FindStringSubmatch(reqRaw); m != nil {
		path = m[1]
	}
	frontHost := host
	if m := reHost.FindStringSubmatch(reqRaw); m != nil {
		frontHost = strings.ToLower(m[1])
	}
	return &parsed{host: host, username: username, password: password, payload: payload, frontHost: frontHost, path: path, port: port}, nil
}

// withBughost préfixe le payload d'une requête leurre (Host = bug host) suivie de [split], comme
// l'app de référence, pour que le proxy transparent d'un opérateur (0 Mo) laisse passer le flux.
func withBughost(payload, frontHost string) string {
	if strings.Contains(payload, "[split]") {
		return payload
	}
	return fmt.Sprintf("GET / HTTP/1.1[crlf]Host: %s[crlf][crlf][split]", frontHost) + payload
}

// splitHostPort découpe « hôte:port » (utilisé pour pointer sing-box vers le SOCKS local).
func splitHostPort(addr string) (string, int, error) {
	h, p, err := net.SplitHostPort(addr)
	if err != nil {
		return "", 0, fmt.Errorf("adresse invalide %q : %v", addr, err)
	}
	n, err := strconv.Atoi(p)
	if err != nil || n <= 0 || n > 65535 {
		return "", 0, fmt.Errorf("port invalide dans %q", addr)
	}
	return h, n, nil
}

func main() {
	probe := flag.Bool("probe", false, "Diagnostic : teste plusieurs façons d'envoyer la requête et écrit le résultat dans diagnostic.txt (aucune connexion SSH)")
	vpn := flag.Bool("vpn", false, "VPN complet : fait passer TOUT le trafic du PC dans le tunnel (Windows, droits administrateur requis)")
	bughost := flag.String("bughost", "", "Hôte TCP à joindre à la place de la distribution (bug host d'opérateur, 0 Mo) ; laisser vide pour une connexion directe")
	listen := flag.String("listen", "127.0.0.1:1080", "Adresse d'écoute du proxy SOCKS5 local")
	flag.Parse()
	if flag.NArg() < 1 {
		fmt.Println("Usage : sshws-win.exe <config.npvt> [--bughost=m.batch.com] [--listen=127.0.0.1:1080]")
		os.Exit(2)
	}

	raw, err := os.ReadFile(flag.Arg(0))
	if err != nil {
		fmt.Println("Erreur : impossible de lire le fichier :", err)
		os.Exit(1)
	}
	cfg, err := parseNpvt(raw)
	if err != nil {
		fmt.Println("Erreur :", err)
		os.Exit(1)
	}

	if *probe {
		target := cfg.host
		if *bughost != "" {
			target = *bughost
		}
		runProbe(target, cfg.port, cfg.frontHost, cfg.path)
		return
	}

	connectAddr := cfg.host
	payload := cfg.payload
	if *bughost != "" {
		connectAddr = *bughost
		payload = withBughost(payload, cfg.frontHost)
		fmt.Printf("Connexion via le bug host %s (Host réel : %s)\n", connectAddr, cfg.frontHost)
	} else {
		fmt.Printf("Connexion directe à %s\n", connectAddr)
	}

	fmt.Printf("Compte SSH : %s   Écoute SOCKS5 : %s\n", cfg.username, *listen)
	if err := sshwslib.Start(connectAddr, cfg.port, payload, cfg.username, cfg.password, *listen, nil); err != nil {
		fmt.Println("Échec de connexion :", err)
		os.Exit(1)
	}
	fmt.Println("Tunnel établi. Proxy SOCKS5 prêt sur", *listen)

	stopVPN := func() {}
	if *vpn {
		fmt.Println("Démarrage du VPN complet (interface réseau « Krypton »)…")
		stop, err := startVPN(*listen)
		if err != nil {
			fmt.Println("Échec du VPN :", err)
			sshwslib.Stop()
			os.Exit(1)
		}
		stopVPN = stop
		fmt.Println("VPN actif : tout le trafic de ce PC passe maintenant dans le tunnel.")
	} else {
		fmt.Println("Mode proxy seul : réglez votre navigateur sur ce SOCKS5 (ou relancez avec --vpn).")
	}
	fmt.Println("Ctrl+C pour arrêter.")

	sig := make(chan os.Signal, 1)
	signal.Notify(sig, os.Interrupt)
	<-sig
	stopVPN()
	sshwslib.Stop()
	fmt.Println("\nTunnel arrêté.")
}
