#!/usr/bin/env bash
# Aplica un perfil de skills en OpenCode (Linux/macOS).
# Uso:
#   ./apply-profile.sh                    (menu interactivo)
#   ./apply-profile.sh --profile dev
#   ./apply-profile.sh status
#   ./apply-profile.sh list
#   ./apply-profile.sh --profile dev --dry-run

set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
HELPER="$SCRIPT_DIR/../skills-config.mjs"

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js no esta instalado. Instala Node.js 22.20 o superior." >&2
  exit 1
fi

if [[ ! -f "$HELPER" ]]; then
  echo "Error: no se encontro el motor: $HELPER" >&2
  exit 1
fi

exec node "$HELPER" "$@"
