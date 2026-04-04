#!/usr/bin/env bash
set -euo pipefail

# Simple SSH deploy script
# Usage:
#   export DEPLOY_SSH_USER=ubuntu
#   export DEPLOY_SSH_HOST=1.2.3.4
#   export DEPLOY_SSH_PATH=/var/www/wwstreamcache
#   npm run deploy

USER=${DEPLOY_SSH_USER:-}
HOST=${DEPLOY_SSH_HOST:-}
DEST=${DEPLOY_SSH_PATH:-}
SSH_KEY=${DEPLOY_SSH_KEY:-}
PM2_NAME=${DEPLOY_PM2_NAME:-"wwstreamcache-api"}

if [[ -z "$USER" || -z "$HOST" || -z "$DEST" ]]; then
  echo "Missing deployment environment variables. Please set:"
  echo "  DEPLOY_SSH_USER, DEPLOY_SSH_HOST, DEPLOY_SSH_PATH"
  exit 1
fi

RSYNC_OPTS="-avz --delete --exclude node_modules --exclude .env"
SSH_OPTS="-o StrictHostKeyChecking=no"
if [[ -n "$SSH_KEY" ]]; then
  SSH_OPTS+=" -i $SSH_KEY"
fi

echo "Deploying to $USER@$HOST:$DEST"

# Create destination directory
ssh $SSH_OPTS $USER@$HOST "mkdir -p $DEST"

# Rsync dist and package.json, package-lock if present
rsync $RSYNC_OPTS -e "ssh $SSH_OPTS" ./dist/ $USER@$HOST:$DEST/dist/
rsync $RSYNC_OPTS -e "ssh $SSH_OPTS" package.json $USER@$HOST:$DEST/package.json

# Install production dependencies on remote
echo "Installing production dependencies on remote..."
ssh $SSH_OPTS $USER@$HOST "cd $DEST && npm install --production"

# Restart using pm2 if available, otherwise try systemctl
echo "Restarting service on remote..."
ssh $SSH_OPTS $USER@$HOST bash -lc "
  if command -v pm2 >/dev/null 2>&1; then
    if pm2 describe $PM2_NAME >/dev/null 2>&1; then
      pm2 restart $PM2_NAME || pm2 reload $PM2_NAME
    else
      pm2 start dist/index.js --name $PM2_NAME --update-env
    fi
  elif systemctl --version >/dev/null 2>&1; then
    if systemctl is-active --quiet $PM2_NAME; then
      sudo systemctl restart $PM2_NAME
    else
      echo 'Systemd service not found. Please create a systemd unit for the app or install pm2.'
    fi
  else
    echo 'No pm2 or systemctl available. Start the app manually on the server.'
  fi
"

echo "Deploy complete."
