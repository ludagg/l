//go:build tools

// Dépendances de build : gomobile (fork SagerNet), libbox (sing-box) et le client dnstt local.
package native

import (
	_ "github.com/sagernet/gomobile/cmd/gobind"
	_ "github.com/sagernet/gomobile/cmd/gomobile"
	_ "github.com/sagernet/sing-box/experimental/libbox"
	_ "krypton/dnsttlib"
)
