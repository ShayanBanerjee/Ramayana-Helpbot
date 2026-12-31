# Packages, Python, Node, firewall and swap. Safe to repeat.
sudo DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a apt-get update -q
sudo DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a apt-get install -yq nginx git build-essential curl rsync ufw certbot python3-certbot-nginx
if ! node --version 2>/dev/null | grep -q "^v$NODE_MAJOR\."; then
  curl -fsSL "https://deb.nodesource.com/setup_$NODE_MAJOR.x" | sudo -E bash -
  sudo DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a apt-get install -yq nodejs
fi
command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | sh
uv python install "$PYTHON_VERSION"

sudo ufw allow OpenSSH          # before the firewall starts, or it would lock us out
sudo ufw allow 'Nginx Full'
sudo ufw --force enable

# A safety net: loading the models can briefly need more memory than there is.
if [ "$SWAP_GB" -gt 0 ] && [ -z "$(swapon --show --noheadings)" ] && [ ! -e /swapfile ]; then
  sudo fallocate -l "${SWAP_GB}G" /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi
