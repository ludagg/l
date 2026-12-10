module krypton/sshws-win

go 1.25.0

require krypton/sshwslib v0.0.0

require (
	golang.org/x/crypto v0.55.0 // indirect
	golang.org/x/sys v0.47.0 // indirect
)

replace krypton/sshwslib => ../../vpn-app/modules/vpn-bridge/sshws
