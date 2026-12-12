#!/usr/bin/env bash
# One-time preparation of a fresh Ubuntu 24.04 server for bookcase:
# swap, Node.js, PostgreSQL, Caddy (HTTPS), a system user, the database,
# the settings file and daily database backups.
#
# Run as root: sudo bash setup.sh   (deploy.ps1 -Setup does this for you).
# Safe to run again: what already exists is kept.
set -euo pipefail

NODE_MAJOR=24
APP_USER=bookcase
APP_DIR=/opt/bookcase
DB_NAME=bookcase
ENV_DIR=/etc/bookcase
ENV_FILE=$ENV_DIR/bookcase.env
BACKUP_DIR=/var/backups/bookcase

[[ $EUID -eq 0 ]] || { echo "Run this with sudo." >&2; exit 1; }
export DEBIAN_FRONTEND=noninteractive
# Ubuntu 22.04: restart services after updates without asking (needrestart's dialog).
export NEEDRESTART_MODE=a

step() { printf '\n==> %s\n' "$*"; }
ask() { # ask VAR "Question" [default]
  local answer
  read -rp "$2${3:+ [$3]}: " answer
  printf -v "$1" '%s' "${answer:-${3:-}}"
}

# ---------- questions (only on the first run) ----------

if [[ -f $ENV_FILE ]]; then
  echo "$ENV_FILE already exists: keeping its settings."
  # shellcheck disable=SC1090
  DOMAIN=$(. "$ENV_FILE"; echo "${BOOKCASE_DOMAIN:-}")
else
  echo "A few settings (they go to $ENV_FILE, readable only by root and the app):"
  ask DOMAIN "Web address of this server, e.g. bookcase-me.italynorth.cloudapp.azure.com"
  ask CLIENT_ID "GOOGLE_CLIENT_ID (from your .env)"
  ask EMAILS "ALLOWED_EMAILS, comma-separated"
  ask BOOKS_KEY "GOOGLE_BOOKS_API_KEY (Enter to skip)"
fi
[[ $DOMAIN =~ ^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$ ]] || { echo "Not a valid web address: '$DOMAIN'" >&2; exit 1; }

# ---------- swap: 1 GB of RAM is tight for npm, Node and PostgreSQL ----------

step "Swap"
if ! swapon --show=NAME --noheadings | grep -q '^/swapfile$'; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  echo 'vm.swappiness=10' > /etc/sysctl.d/90-bookcase-swap.conf
  sysctl -q -p /etc/sysctl.d/90-bookcase-swap.conf
fi
swapon --show

# ---------- packages ----------

step "Packages: Node.js $NODE_MAJOR, PostgreSQL, Caddy"
apt-get update -q
apt-get install -y -q ca-certificates curl gnupg debian-keyring debian-archive-keyring apt-transport-https \
  postgresql unattended-upgrades

install -d -m 0755 /etc/apt/keyrings
# Node.js from NodeSource (Ubuntu's own is too old).
curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key \
  | gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_$NODE_MAJOR.x nodistro main" \
  > /etc/apt/sources.list.d/nodesource.list
# Caddy: web server that gets and renews the HTTPS certificate by itself.
curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key \
  | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt \
  > /etc/apt/sources.list.d/caddy-stable.list

apt-get update -q
apt-get install -y -q nodejs caddy
echo "node $(node --version), npm $(npm --version), $(psql --version), caddy $(caddy version | cut -d' ' -f1)"

# ---------- system user and folders ----------

step "User $APP_USER and $APP_DIR"
id -u "$APP_USER" >/dev/null 2>&1 ||
  useradd --system --home-dir "$APP_DIR" --shell /usr/sbin/nologin "$APP_USER"
install -d -o "$APP_USER" -g "$APP_USER" -m 0755 "$APP_DIR" "$APP_DIR/releases"

# ---------- database and settings ----------

if [[ ! -f $ENV_FILE ]]; then
  step "Database $DB_NAME and $ENV_FILE"
  DB_PASSWORD=$(openssl rand -hex 24)
  # A role that already exists (an earlier, interrupted run) gets the new password.
  runuser -u postgres -- psql -q -v ON_ERROR_STOP=1 <<SQL
DO \$\$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '$APP_USER') THEN
    ALTER ROLE $APP_USER LOGIN PASSWORD '$DB_PASSWORD';
  ELSE
    CREATE ROLE $APP_USER LOGIN PASSWORD '$DB_PASSWORD';
  END IF;
END
\$\$;
SQL
  runuser -u postgres -- psql -tAc "SELECT 1 FROM pg_database WHERE datname = '$DB_NAME'" | grep -q 1 ||
    runuser -u postgres -- createdb -O "$APP_USER" "$DB_NAME"

  install -d -m 0750 -o root -g "$APP_USER" "$ENV_DIR"
  umask 027
  cat > "$ENV_FILE" <<ENV
# bookcase settings (read by the service and by deploy/update.sh).
BOOKCASE_DOMAIN="$DOMAIN"
HOST="127.0.0.1"
PORT="3000"
DATABASE_HOST="localhost"
DATABASE_PORT="5432"
DATABASE_NAME="$DB_NAME"
DATABASE_USER="$APP_USER"
DATABASE_PASSWORD="$DB_PASSWORD"
GOOGLE_CLIENT_ID="$CLIENT_ID"
ALLOWED_EMAILS="$EMAILS"
GOOGLE_BOOKS_API_KEY="$BOOKS_KEY"
SESSION_SECRET="$(openssl rand -hex 32)"
ENV
  umask 022
  chown root:"$APP_USER" "$ENV_FILE"
  chmod 0640 "$ENV_FILE"
fi

# ---------- Caddy: HTTPS in front of the app ----------

step "Caddy for https://$DOMAIN"
cat > /etc/caddy/Caddyfile <<CADDY
# Written by bookcase deploy/setup.sh. HTTPS certificates come from Let's Encrypt.
$DOMAIN {
	encode zstd gzip
	reverse_proxy 127.0.0.1:3000
	header {
		Strict-Transport-Security "max-age=31536000"
		X-Content-Type-Options "nosniff"
		Referrer-Policy "strict-origin-when-cross-origin"
		-Server
	}
}
CADDY
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null
systemctl enable --now caddy
systemctl reload caddy

# ---------- daily database backups, kept 14 days ----------

step "Daily backups in $BACKUP_DIR"
install -d -m 0700 "$BACKUP_DIR"
cat > /etc/cron.daily/bookcase-backup <<'CRON'
#!/bin/sh
# Daily dump of the bookcase database (covers included); keeps 14 days.
set -e
dir=/var/backups/bookcase
runuser -u postgres -- pg_dump -Fc bookcase > "$dir/bookcase-$(date +%F).dump.tmp"
mv "$dir/bookcase-$(date +%F).dump.tmp" "$dir/bookcase-$(date +%F).dump"
find "$dir" -name 'bookcase-*.dump' -mtime +14 -delete
CRON
chmod 0755 /etc/cron.daily/bookcase-backup

step "Done"
echo "Server ready. Next: deploy the app (deploy.ps1 without -Setup), then open https://$DOMAIN"
echo "and add https://$DOMAIN to the OAuth client's Authorized JavaScript origins in Google Cloud Console."
