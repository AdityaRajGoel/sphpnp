# Blood Browser (MIT): a small browser that reads pages Chromium was needed for, in a fraction of the memory.
# Young software, so scripts/lib/blood-browser.mts runs it with no rights, no files and no write access, and the
# jobs that use it fall back to Chromium. The release and its checksum are pinned: change both together.
FROM debian:stable-slim
ARG VERSION=0.1.10
ARG SHA256=b06624c18861822eefd03ce30066fefd0c7b4a1d39fc8c9d50e24a9b16cf2835
RUN apt-get update -qq \
  && apt-get install -y -qq --no-install-recommends ca-certificates curl fontconfig fonts-dejavu-core > /dev/null \
  && curl -fsS "https://registry.npmjs.org/@context-dot-dev/blood-browser-linux-x64/-/blood-browser-linux-x64-${VERSION}.tgz" | tar xz -C /tmp \
  && echo "${SHA256}  /tmp/package/bin/blood-browser" | sha256sum -c \
  && install -m 755 /tmp/package/bin/blood-browser /usr/local/bin/blood-browser \
  && apt-get purge -y -qq curl > /dev/null && apt-get autoremove -y -qq > /dev/null \
  && rm -rf /tmp/package /var/lib/apt/lists/*
USER 65534
