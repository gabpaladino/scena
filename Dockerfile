FROM ubuntu:24.04

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
 && rm -rf /var/lib/apt/lists/*

RUN mkdir -p /data && chown 568:568 /data && chmod 700 /data

COPY target/release/scena /usr/local/bin/scena

USER 568:568

ENV SCENA_LISTEN=0.0.0.0:8787
ENV SCENA_DATA_DIR=/data

EXPOSE 8787

ENTRYPOINT ["scena", "serve"]
