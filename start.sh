#!/usr/bin/env bash
# Ask for a Claude API key, stop the preview server if it is running, and start
# the guide with the chat on. The key is held in memory only, never saved.
set -euo pipefail
cd "$(dirname "$0")"
export PORT="${PORT:-8787}"
url="http://localhost:$PORT/saturna_guide/"

node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' || { echo "Needs Node 22 or newer."; exit 1; }
[ -d node_modules ] || npm ci

printf 'Paste your Claude API key (it stays hidden), then press Return: '
IFS= read -rs ANTHROPIC_API_KEY || true
echo
ANTHROPIC_API_KEY="$(printf %s "$ANTHROPIC_API_KEY" | tr -d '[:space:]')"
[ -n "$ANTHROPIC_API_KEY" ] || { echo "No key entered. Nothing was changed."; exit 1; }
export ANTHROPIC_API_KEY

# Listing models is free, so a mistyped key is caught before the preview stops.
echo "Checking the key..."
node --input-type=module -e '
  import Anthropic from "@anthropic-ai/sdk";
  try { await new Anthropic({ maxRetries: 1, timeout: 15000 }).models.list({ limit: 1 }); }
  catch (e) { console.error(e.status === 401 ? "Claude rejected that key." : `Could not check the key: ${e.message}`); process.exit(1); }
' || { echo "Nothing was changed."; exit 1; }

listening() { lsof -tiTCP:"$PORT" -sTCP:LISTEN 2>/dev/null || true; }
pids="$(listening)"
if [ -n "$pids" ]; then
  # Only stop this app, never something else that happens to use the port.
  case "$(curl -s -m 3 "${url}api/status" || true)" in
    '{"chat":'*) echo "Stopping the server already on port $PORT."; kill $pids ;;
    *) echo "Port $PORT is in use by another program. Try: PORT=8790 bash $0"; exit 1 ;;
  esac
  for _ in 1 2 3 4 5 6 7 8 9 10; do [ -z "$(listening)" ] && break; sleep 0.3; done
  [ -z "$(listening)" ] || { echo "The old server did not stop."; exit 1; }
fi

echo "Open $url  (press Ctrl+C here to stop)"
exec node --env-file-if-exists=.env server.js
