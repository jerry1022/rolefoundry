#!/usr/bin/env bash
set -euo pipefail

# Use the runner's existing Ubuntu signing keys, with bounded network attempts.
sudo tee /etc/apt/apt.conf.d/99-rolefoundry-ci-timeouts >/dev/null <<'APT'
Acquire::http::Timeout "12";
Acquire::https::Timeout "12";
Acquire::Retries "1";
APT

mirrors=/etc/apt/apt-mirrors.txt
if [ -f "$mirrors" ]; then
  # A reachable regional mirror can serve package downloads too slowly to finish.
  # Prefer the public archive and preserve the regional mirror as a fallback.
  updated_mirrors=$(mktemp)
  trap 'rm -f "$updated_mirrors"' EXIT
  awk '
    BEGIN {
      print "https://archive.ubuntu.com/ubuntu/\tpriority:1"
      print "https://azure.archive.ubuntu.com/ubuntu/\tpriority:2"
    }
    $1 ~ /^https?:\/\/(azure\.archive|archive)\.ubuntu\.com\/ubuntu\/?$/ { next }
    $1 ~ /^https?:\/\// {
      sub(/[[:blank:]]+priority:[[:digit:]]+/, "")
      print $0 "\tpriority:3"
      next
    }
    { print }
  ' "$mirrors" > "$updated_mirrors"
  sudo tee "$mirrors" < "$updated_mirrors" >/dev/null
fi

npx playwright install --with-deps "$@"
