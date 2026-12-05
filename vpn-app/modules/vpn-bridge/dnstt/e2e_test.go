package dnsttlib

import (
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"strings"
	"testing"
	"time"
)

// Test de bout en bout en local : dnstt-server (UDP) -> petit serveur HTTP, via Start().
// Nécessite DNSTT_SERVER (chemin du binaire) et DNSTT_PUBKEY / DNSTT_PRIVKEY_FILE ; sinon ignoré.
func TestTunnelLocal(t *testing.T) {
	bin, priv, pub := os.Getenv("DNSTT_SERVER"), os.Getenv("DNSTT_PRIVKEY_FILE"), os.Getenv("DNSTT_PUBKEY")
	if bin == "" || priv == "" || pub == "" {
		t.Skip("DNSTT_SERVER non défini")
	}
	up, _ := net.Listen("tcp", "127.0.0.1:0")
	go http.Serve(up, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { io.WriteString(w, "via-dns-tunnel") }))
	srv := exec.Command(bin, "-udp", "127.0.0.1:5300", "-privkey-file", priv, "t.example.com", up.Addr().String())
	if err := srv.Start(); err != nil {
		t.Fatal(err)
	}
	defer srv.Process.Kill()
	time.Sleep(500 * time.Millisecond)

	if err := Start("t.example.com", strings.TrimSpace(pub), "127.0.0.1:5300", "127.0.0.1:7000", nil); err != nil {
		t.Fatal(err)
	}
	defer Stop()
	var body []byte
	var err error
	for i := 0; i < 20; i++ {
		var resp *http.Response
		c := http.Client{Timeout: 5 * time.Second}
		resp, err = c.Get("http://127.0.0.1:7000/")
		if err == nil {
			body, _ = io.ReadAll(resp.Body)
			resp.Body.Close()
			break
		}
		time.Sleep(500 * time.Millisecond)
	}
	if err != nil || string(body) != "via-dns-tunnel" {
		t.Fatalf("réponse inattendue %q err=%v", body, err)
	}
}
