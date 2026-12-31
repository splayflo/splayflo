#!/bin/sh
# A private, single-computer Muse installation. Keep the port stable on restart.
set -eu
umask 077
cd "$(dirname "$0")/.."

mode=start
kie=0
case "${1:-}" in
  --check) mode=check; shift ;;
  --kie) kie=1; shift ;;
esac
if [ "$#" -gt 1 ]; then
  echo "Usage: sh scripts/start-local.sh [--check | --kie] [port]" >&2
  exit 1
fi
port=${1-3001}
if ! command -v bun >/dev/null 2>&1; then
  echo "Install Bun 1.4.2 or newer, then repeat this command." >&2
  exit 1
fi

# Start with a small environment. Vite and the server also read files on disk.
# Never import another installation's paths, account settings or provider keys.
if [ "$mode" = start ]; then
  for dir in . apps apps/muse apps/page apps/server; do
    for file in "$dir"/.env "$dir"/.env.*; do
      if [ -f "$file" ]; then
        echo "This copy has local settings in $file. Use a fresh checkout for the quick start. Keep your existing files." >&2
        exit 1
      fi
    done
  done
fi

if [ "$kie" = 1 ]; then
  case "${KIE_API_KEY:-}" in
    *[![:space:]]*) ;;
    *)
      echo "Set KIE_API_KEY in the server environment before using --kie. Omit --kie for local samples." >&2
      exit 1
      ;;
  esac
fi

# No provider settings during installation, builds or checks.
set -- env -i "PATH=$PATH" "HOME=$HOME" "TMPDIR=${TMPDIR:-/tmp}" "PORT=$port" LLM_PROVIDER=mock bun
"$@" --no-env-file --no-install scripts/checkLocal.ts "$mode"
if [ "$mode" = check ]; then
  exit 0
fi
echo "Installing locked dependencies…"
"$@" install --frozen-lockfile --ignore-scripts --prefer-offline
echo "Building Muse and the Web Page viewer…"
"$@" --no-install run build
if [ "$kie" = 1 ]; then
  echo "Starting Muse with Kie on this computer. Live requests send content to Kie and may cost money. Press Ctrl+C to stop."
else
  echo "Starting Muse in mock mode on this computer. Press Ctrl+C to stop."
fi
echo "New installation? Once Muse starts, open the full link in apps/server/sqlite.db.setup.txt privately within 30 minutes."
echo "Already have an account? Sign in at http://127.0.0.1:$port/flow"
if [ "$kie" = 1 ]; then
  exec bun --no-env-file --no-install scripts/startKie.ts "$port"
fi
exec "$@" --no-install run start
