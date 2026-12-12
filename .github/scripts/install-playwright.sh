#!/usr/bin/env bash
set -euo pipefail

# Playwright's system dependencies are in Ubuntu. During the install, use the
# Noble runner's signed Ubuntu sources without refreshing unrelated vendor feeds.
# Playwright invokes sudo itself, so an exported APT_CONFIG may not reach apt.
sources=/etc/apt/sources.list.d/ubuntu.sources
if [ ! -s "$sources" ]; then
  # Some hosted runner revisions still use a single Ubuntu mirror list.
  sources=/etc/apt/sources.list
  if ! grep -Eq '^deb .*noble(-updates|-security)? ' "$sources"; then
    echo "Missing Ubuntu sources on the identity runner" >&2
    exit 1
  fi
fi

original_mirrors=
updated_mirrors=
apt_config=$(sudo mktemp /etc/apt/apt.conf.d/99rolefoundryXXXXXXXX)
cleanup() {
  sudo rm -f "$apt_config"
  if [ -s "$original_mirrors" ]; then
    sudo tee "$mirrors" < "$original_mirrors" >/dev/null
    rm -f "$original_mirrors"
  fi
  if [ -n "$updated_mirrors" ]; then rm -f "$updated_mirrors"; fi
}
trap cleanup EXIT
sudo tee "$apt_config" >/dev/null <<APT
Dir::Etc::sourcelist "$sources";
Dir::Etc::sourceparts "-";
APT::Get::List-Cleanup "false";
Acquire::http::Timeout "12";
Acquire::https::Timeout "12";
Acquire::Retries "1";
APT

mirrors=/etc/apt/apt-mirrors.txt
if [ -f "$mirrors" ]; then
  # A reachable regional mirror can serve package downloads too slowly to finish.
  # Prefer the public archive and preserve the regional mirror as a fallback.
  updated_mirrors=$(mktemp)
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
  original_mirrors=$(mktemp)
  cat "$mirrors" > "$original_mirrors"
  sudo tee "$mirrors" < "$updated_mirrors" >/dev/null
fi

npx playwright install --with-deps "$@"
