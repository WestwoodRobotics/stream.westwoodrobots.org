#!/usr/bin/env bash
set -euo pipefail

ENV_FILE="$(dirname "$0")/../.env"
if [[ -f "$ENV_FILE" ]]; then
  while IFS='=' read -r key value; do
    if [[ -z "${!key:-}" ]]; then
      export "$key=$value"
    fi
  done < <(grep -E '^DEPLOY_[A-Z_]+=' "$ENV_FILE")
fi

USER=${DEPLOY_SSH_USER:-}
HOST=${DEPLOY_SSH_HOST:-}
DEST=${DEPLOY_SSH_PATH:-}
SSH_KEY=${DEPLOY_SSH_KEY:-}
SSH_KEY=${SSH_KEY/#\~/$HOME}
SERVICE=${DEPLOY_SERVICE:-${DEPLOY_PM2_NAME:-"streamcache-api"}}
NODE_BIN=${DEPLOY_NODE_BIN:-}

if [[ -z "$USER" || -z "$HOST" || -z "$DEST" ]]; then
  echo "Missing deployment settings. Set DEPLOY_SSH_USER, DEPLOY_SSH_HOST and DEPLOY_SSH_PATH in backend/.env"
  exit 1
fi

SSH_OPTS="-o StrictHostKeyChecking=no"
if [[ -n "$SSH_KEY" ]]; then
  SSH_OPTS+=" -i $SSH_KEY -o IdentitiesOnly=yes"
fi

echo "Deploying to $USER@$HOST:$DEST"

ssh $SSH_OPTS $USER@$HOST "mkdir -p $DEST/dist && find $DEST/dist -mindepth 1 -maxdepth 1 ! -name .env ! -name uploads ! -name logs -exec rm -rf {} +"
COPYFILE_DISABLE=1 tar -C dist --exclude ./uploads --exclude ./logs --exclude ./.env -czf - . | ssh $SSH_OPTS $USER@$HOST "tar -xzf - -C $DEST/dist --warning=no-unknown-keyword"
COPYFILE_DISABLE=1 tar -czf - package.json | ssh $SSH_OPTS $USER@$HOST "tar -xzf - -C $DEST --warning=no-unknown-keyword"

REMOTE_ENV=""
if [[ -n "$NODE_BIN" ]]; then
  REMOTE_ENV="export PATH=$NODE_BIN:\$PATH;"
fi

echo "Installing production dependencies on remote..."
ssh $SSH_OPTS $USER@$HOST "$REMOTE_ENV cd $DEST && npm install --omit=dev"

echo "Restarting $SERVICE on remote..."
if ssh $SSH_OPTS $USER@$HOST "systemctl cat $SERVICE >/dev/null 2>&1"; then
  ssh $SSH_OPTS $USER@$HOST "sudo systemctl restart $SERVICE && sleep 3 && systemctl is-active $SERVICE"
elif ssh $SSH_OPTS $USER@$HOST "$REMOTE_ENV command -v pm2 >/dev/null 2>&1"; then
  ssh $SSH_OPTS $USER@$HOST "$REMOTE_ENV cd $DEST && (pm2 restart $SERVICE || pm2 start dist/index.js --name $SERVICE --update-env)"
else
  echo "No systemd unit or pm2 process named $SERVICE was found. Start the app manually on the server."
  exit 1
fi

echo "Deploy complete."
