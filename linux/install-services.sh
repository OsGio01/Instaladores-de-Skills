#!/usr/bin/env bash
# Clona los servicios externos opcionales (free-claude-code / freellmapi).
# Uso: ./install-services.sh

set -uo pipefail

BASE="$HOME/.local/share/opencode/services"
mkdir -p "$BASE"

if ! command -v git >/dev/null 2>&1; then
  echo "Error: Git no esta instalado." >&2
  exit 1
fi

FAILED=0
clone_one() {
  local name="$1" url="$2" dir="$BASE/$1"
  if [[ -e "$dir" ]]; then
    echo "$name ya existe en $dir"
    return 0
  fi
  echo "Clonando $name..."
  if ! git clone "$url" "$dir"; then
    echo "Aviso: no se pudo clonar $name." >&2
    FAILED=1
  fi
}

clone_one "free-claude-code" "https://github.com/alishahryar1/free-claude-code.git"
clone_one "freellmapi" "https://github.com/tashfeenahmed/freellmapi.git"

echo ""
echo "Servicios en: $BASE"
echo "Siguiente: entra a cada carpeta, sigue su README y anota el puerto/URL."
exit "$FAILED"
