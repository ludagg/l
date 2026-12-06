package sshwslib

import (
	"encoding/binary"
	"fmt"
	"io"
	"net"

	"golang.org/x/crypto/ssh"
)

// serveSocks : SOCKS5 minimal (CONNECT seulement, sans authentification), qui ouvre les connexions
// à travers la session SSH. sing-box s'y connecte comme à n'importe quel proxy SOCKS.
func serveSocks(ln net.Listener, client *ssh.Client) {
	for {
		conn, err := ln.Accept()
		if err != nil {
			return // listener fermé => arrêt
		}
		go handleSocks(conn, client)
	}
}

func handleSocks(c net.Conn, client *ssh.Client) {
	defer c.Close()

	// Négociation des méthodes : VER NMETHODS METHODS...
	head := make([]byte, 2)
	if _, err := io.ReadFull(c, head); err != nil || head[0] != 0x05 {
		return
	}
	methods := make([]byte, int(head[1]))
	if _, err := io.ReadFull(c, methods); err != nil {
		return
	}
	// Réponse : pas d'authentification (0x00).
	if _, err := c.Write([]byte{0x05, 0x00}); err != nil {
		return
	}

	// Requête : VER CMD RSV ATYP ADDR PORT
	req := make([]byte, 4)
	if _, err := io.ReadFull(c, req); err != nil || req[0] != 0x05 {
		return
	}
	if req[1] != 0x01 { // 0x01 = CONNECT uniquement
		c.Write([]byte{0x05, 0x07, 0x00, 0x01, 0, 0, 0, 0, 0, 0}) // command not supported
		return
	}
	var host string
	switch req[3] {
	case 0x01: // IPv4
		b := make([]byte, 4)
		if _, err := io.ReadFull(c, b); err != nil {
			return
		}
		host = net.IP(b).String()
	case 0x03: // nom de domaine
		l := make([]byte, 1)
		if _, err := io.ReadFull(c, l); err != nil {
			return
		}
		b := make([]byte, int(l[0]))
		if _, err := io.ReadFull(c, b); err != nil {
			return
		}
		host = string(b)
	case 0x04: // IPv6
		b := make([]byte, 16)
		if _, err := io.ReadFull(c, b); err != nil {
			return
		}
		host = net.IP(b).String()
	default:
		c.Write([]byte{0x05, 0x08, 0x00, 0x01, 0, 0, 0, 0, 0, 0}) // address type not supported
		return
	}
	pb := make([]byte, 2)
	if _, err := io.ReadFull(c, pb); err != nil {
		return
	}
	target := net.JoinHostPort(host, fmt.Sprintf("%d", binary.BigEndian.Uint16(pb)))

	// Ouverture à travers le SSH.
	remote, err := client.Dial("tcp", target)
	if err != nil {
		c.Write([]byte{0x05, 0x05, 0x00, 0x01, 0, 0, 0, 0, 0, 0}) // connection refused
		return
	}
	defer remote.Close()
	// Succès (adresse liée fictive 0.0.0.0:0).
	if _, err := c.Write([]byte{0x05, 0x00, 0x00, 0x01, 0, 0, 0, 0, 0, 0}); err != nil {
		return
	}

	// Relais bidirectionnel.
	done := make(chan struct{}, 2)
	go func() { io.Copy(remote, c); done <- struct{}{} }()
	go func() { io.Copy(c, remote); done <- struct{}{} }()
	<-done
}
