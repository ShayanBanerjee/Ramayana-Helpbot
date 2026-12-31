# Copy to deploy/config.sh and fill in the first three lines. config.sh is never committed.
# Secrets don't belong here: they live in backend/.env on the server, and setup asks for them there.

SERVER=grantha@203.0.113.10        # the ordinary user the site runs as, and the server's address
DOMAIN=example.com                 # www.example.com is sent here too
CERT_EMAIL=you@example.com         # where Let's Encrypt warns about a certificate; needed the first time only

# Everything below works as it is.
REPO=https://github.com/ShayanBanerjee/Ramayana-Helpbot.git
BRANCH=dev
APP_DIR=/opt/grantha
APP_PORT=8080
THREADS=32                         # must be more than CHAT_MAX_CONCURRENT in backend/.env (12)
PYTHON_VERSION=3.11
NODE_MAJOR=22
SWAP_GB=4                          # 0 = none
KEEP_BACKUPS=10                    # copies of accounts and chats kept on the server
LOCAL_BACKUPS="$HOME/grantha-backups"   # where `deploy.sh backup` puts a copy on this computer
