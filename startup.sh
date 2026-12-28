#!/bin/sh
# Restart contract: probe the preview server, start only if down, return quickly.
set -eu
if curl -sf -o /dev/null --max-time 2 http://127.0.0.1:8080/; then
  exit 0
fi
cd /workspace
npm run dev >/tmp/shiftlife-dev.log 2>&1 &
exit 0
