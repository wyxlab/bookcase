#!/usr/bin/env bash
# Installs one version of bookcase from a source archive, as deploy.ps1 sends it:
#   sudo bash update.sh /tmp/bookcase-v0.3.0.tar.gz v0.3.0
# Builds it in a new folder under /opt/bookcase/releases, updates the database,
# switches /opt/bookcase/current to it and restarts the service. If the new
# version does not answer, the previous one is put back.
set -euo pipefail

ARCHIVE=${1:?usage: update.sh ARCHIVE VERSION}
VERSION=${2:?usage: update.sh ARCHIVE VERSION}
APP_USER=bookcase
APP_DIR=/opt/bookcase
ENV_FILE=/etc/bookcase/bookcase.env
KEEP_RELEASES=3

[[ $EUID -eq 0 ]] || { echo "Run this with sudo." >&2; exit 1; }
[[ -f $ENV_FILE ]] || { echo "$ENV_FILE is missing: run setup.sh first (deploy.ps1 -Setup)." >&2; exit 1; }

step() { printf '\n==> %s\n' "$*"; }

# Since 0.12 the editors' daily sessions are signed with SESSION_SECRET: add one
# to an older settings file, once, so updates don't sign the editors out.
if ! grep -q '^SESSION_SECRET=' "$ENV_FILE"; then
  echo "SESSION_SECRET=\"$(openssl rand -hex 32)\"" >> "$ENV_FILE"
  echo "Added SESSION_SECRET to $ENV_FILE."
fi
RELEASE=$APP_DIR/releases/$VERSION-$(date +%Y%m%d-%H%M%S)

# Runs a command in the new release as the app user, with the app's settings.
as_app() {
  runuser -u "$APP_USER" -- env HOME="$APP_DIR" bash -c \
    "set -euo pipefail; cd '$RELEASE'; set -a; . '$ENV_FILE'; set +a; $1"
}

step "Unpacking $VERSION into $RELEASE"
install -d -o "$APP_USER" -g "$APP_USER" "$RELEASE"
tar -xzf "$ARCHIVE" -C "$RELEASE"
chown -R "$APP_USER:$APP_USER" "$RELEASE"

step "Installing and building"
as_app "npm ci --no-audit --no-fund --loglevel=error"
as_app "npm run build --silent"

step "Updating the database"
as_app "node dist/db/migrate.js"
as_app "npm prune --omit=dev --no-audit --no-fund --loglevel=error"

step "Switching to $VERSION"
PREVIOUS=$(readlink -f "$APP_DIR/current" 2>/dev/null || true)
install -m 0644 "$RELEASE/deploy/bookcase.service" /etc/systemd/system/bookcase.service
systemctl daemon-reload
ln -sfn "$RELEASE" "$APP_DIR/current"
systemctl enable bookcase >/dev/null 2>&1
systemctl restart bookcase

healthy() {
  for _ in $(seq 1 20); do
    curl -fsS http://127.0.0.1:3000/api/health >/dev/null 2>&1 && return 0
    sleep 1
  done
  return 1
}

if healthy; then
  echo "bookcase $VERSION is running: $(curl -fsS http://127.0.0.1:3000/api/config | grep -o '"version":"[^"]*"')"
else
  echo "The new version does not answer. Last log lines:" >&2
  journalctl -u bookcase -n 30 --no-pager >&2 || true
  if [[ -n $PREVIOUS && -d $PREVIOUS ]]; then
    echo "Putting back $(basename "$PREVIOUS")." >&2
    ln -sfn "$PREVIOUS" "$APP_DIR/current"
    install -m 0644 "$PREVIOUS/deploy/bookcase.service" /etc/systemd/system/bookcase.service 2>/dev/null || true
    systemctl daemon-reload
    systemctl restart bookcase
  fi
  exit 1
fi

step "Cleaning up"
# Keep the newest few releases (for rollback); never the one in use.
CURRENT=$(readlink -f "$APP_DIR/current")
ls -1dt "$APP_DIR"/releases/*/ | sed 's:/$::' | tail -n +$((KEEP_RELEASES + 1)) | while read -r old; do
  [[ $old == "$CURRENT" ]] || rm -rf "$old"
done
rm -f "$ARCHIVE"
echo "Done."
