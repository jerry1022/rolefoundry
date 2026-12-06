#!/usr/bin/env bash
set -euo pipefail

# Configure only the ephemeral CI runner. Both mirrors use the runner's existing
# Ubuntu archive signing key and sources.
sudo tee /etc/apt/apt.conf.d/99-rolefoundry-ci-timeouts >/dev/null <<'APT'
Acquire::http::Timeout "12";
Acquire::https::Timeout "12";
Acquire::Retries "1";
APT

mirrors=/etc/apt/apt-mirrors.txt
if [ -f "$mirrors" ]; then
  sudo sed -E -i 's|^https?://azure\.archive\.ubuntu\.com/ubuntu/?[[:space:]]*$|https://azure.archive.ubuntu.com/ubuntu/\tpriority:1|' "$mirrors"
  if ! grep -q '^https://archive.ubuntu.com/ubuntu\([[:space:]/]\|$\)' "$mirrors"; then
    printf 'https://archive.ubuntu.com/ubuntu/\tpriority:2\n' | sudo tee -a "$mirrors" >/dev/null
  fi
fi

npx playwright install --with-deps "$@"
