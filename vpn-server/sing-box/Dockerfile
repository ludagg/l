# sing-box compilé avec les statistiques par utilisateur (v2ray_api), absentes des binaires officiels (VÉRIFIER)
FROM golang:1.23-bookworm AS build
RUN go install -tags "with_v2ray_api,with_quic,with_utls,with_gvisor" github.com/sagernet/sing-box/cmd/sing-box@latest
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=build /go/bin/sing-box /usr/local/bin/sing-box
ENTRYPOINT ["sing-box"]
