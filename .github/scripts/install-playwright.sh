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
  sudo sed -i 's|^http://azure.archive.ubuntu.com/ubuntu|https://azure.archive.ubuntu.com/ubuntu|' "$mirrors"
  if ! grep -q '^https://archive.ubuntu.com/ubuntu\([[:space:]/]\|$\)' "$mirrors"; then
    printf '%s\n' 'https://archive.ubuntu.com/ubuntu/' | sudo tee -a "$mirrors" >/dev/null
  fi
fi

npx playwright install --with-deps "$@"
