# sing-box 1.14.7 compilé avec les statistiques par utilisateur (with_v2ray_api), absentes des binaires officiels.
# Ces options de build ont été vérifiées (config + tunnel VLESS Reality + SOCKS testés en local).
FROM golang:1.26-bookworm AS build
ENV GOFLAGS=-mod=mod
RUN go install -ldflags "-checklinkname=0" -tags "with_v2ray_api,with_quic,with_utls,with_gvisor,with_clash_api,badlinkname,tfogo_checklinkname0" github.com/sagernet/sing-box/cmd/sing-box@v1.14.7
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=build /go/bin/sing-box /usr/local/bin/sing-box
ENTRYPOINT ["sing-box"]
