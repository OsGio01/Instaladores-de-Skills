#!/usr/bin/env bash
# Instalador de extras: MemPalace (Linux/macOS).
# Uso: ./install-extras.sh [--dry-run] [--copy]

set -euo pipefail

DRYRUN=0
COPY=0
AGENT="opencode"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run|-n) DRYRUN=1; shift ;;
    --copy) COPY=1; shift ;;
    --agent) AGENT="${2:-}"; shift 2 ;;
    --help|-h) echo "Uso: ./install-extras.sh [--dry-run] [--copy]"; exit 0 ;;
    *) echo "Opcion desconocida: $1" >&2; exit 1 ;;
  esac
done

if ! command -v npx >/dev/null 2>&1; then
  echo "Error: no se encontro npx. Instala Node.js 22.20 o superior." >&2
  exit 1
fi

NPX_ARGS=(--yes skills@latest add MemPalace/mempalace -g -a "$AGENT" -y --skill '*')
if [[ $COPY -eq 1 ]]; then NPX_ARGS+=(--copy); fi

echo "=== Instalando MemPalace (skills) ==="
if [[ $DRYRUN -eq 1 ]]; then
  echo "[dry-run] npx ${NPX_ARGS[*]}"
  exit 0
fi

npx "${NPX_ARGS[@]}"

echo ""
echo "MemPalace instalado (skills: mempalace, mempalace-recall, mempalace-task)."
echo "Servidor MCP: revisa el README de MemPalace y registralo con 'opencode mcp add'."
