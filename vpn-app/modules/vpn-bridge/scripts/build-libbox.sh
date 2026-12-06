#!/usr/bin/env bash
# Compile libbox (sing-box) + le client dnstt en UN SEUL .aar pour Android (deux runtimes Go dans une app entrent en conflit).
# Prérequis : Go >= 1.21 (il télécharge seul le Go 1.26 requis par sing-box), Android SDK + NDK (ANDROID_HOME), JDK 17+.
# Sortie : android/libs/libbox.aar (non versionné). Environ 10 min la première fois.
set -euo pipefail
cd "$(dirname "$0")/../native"
: "${ANDROID_HOME:?définir ANDROID_HOME (SDK Android)}"
export ANDROID_NDK_HOME="${ANDROID_NDK_HOME:-$(ls -d "$ANDROID_HOME"/ndk/* | sort -V | tail -1)}"
export GOFLAGS=-mod=mod
ABIS="${ABIS:-android/arm64,android/arm}"      # ajouter android/amd64 pour un émulateur
TAGS="with_gvisor,with_quic,with_utls,with_clash_api,badlinkname,tfogo_checklinkname0,with_low_memory"
BIN="$(mktemp -d)"; export GOBIN="$BIN"; export PATH="$BIN:$PATH"
go install github.com/sagernet/gomobile/cmd/gomobile github.com/sagernet/gomobile/cmd/gobind
gomobile init
mkdir -p ../android/libs
gomobile bind -v -o ../android/libs/libbox.aar -target "$ABIS" -androidapi 24 \
  -javapkg=io.nekohasekai -libname=box -trimpath -buildvcs=false \
  -ldflags "-s -w -checklinkname=0" -tags "$TAGS" \
  github.com/sagernet/sing-box/experimental/libbox krypton/dnsttlib krypton/sshwslib
ls -la ../android/libs/libbox.aar
