#!/usr/bin/env bash
# Instalador de skills para OpenCode (Linux/macOS).
# Instala de forma automatica y global en ~/.config/opencode/skills.
#
# Uso:
#   ./install.sh
#   ./install.sh --dry-run
#   ./install.sh --copy
#   ./install.sh --agent opencode --dry-run

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FETCH_SCRIPT="$SCRIPT_DIR/../tools/fetch-skills.mjs"
SKILLS_DIR="$HOME/.config/opencode/skills"
AGENTS_DIR="$HOME/.agents/skills"

export SKILLS_CLONE_TIMEOUT_MS="${SKILLS_CLONE_TIMEOUT_MS:-600000}"

REPOS=(
  "obra/superpowers"
  "anthropics/skills"
  "juliusbrussee/caveman"
  "affaan-m/ecc"
  "MemPalace/mempalace"
)

DRYRUN=0
COPY=0
AGENT="opencode"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run|-n) DRYRUN=1; shift ;;
    --copy) COPY=1; shift ;;
    --agent) AGENT="${2:-}"; shift 2 ;;
    --help|-h)
      echo "Uso: ./install.sh [--dry-run] [--copy] [--agent opencode]"
      exit 0
      ;;
    *) echo "Opcion desconocida: $1" >&2; exit 1 ;;
  esac
done

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js no esta instalado. Instala Node.js 22.20 o superior." >&2
  exit 1
fi

if ! command -v npx >/dev/null 2>&1; then
  echo "Error: no se encontro npx. Reinstala Node.js." >&2
  exit 1
fi

node -e '
const [a, b] = process.versions.node.split(".").map(Number);
if (a < 22 || (a === 22 && b < 20)) {
  console.error(`El CLI "skills" requiere Node.js 22.20 o superior. Version: ${process.versions.node}`);
  process.exit(1);
}
'

echo "Node: $(node --version)"
echo "Destino: ~/.config/opencode/skills"
echo "Agente: $AGENT"

print_repo_bar() {
  local idx="$1" total="$2"
  local pct=$(( (idx - 1) * 100 / total ))
  local filled=$(( pct * 24 / 100 ))
  local empty=$(( 24 - filled ))
  local bar
  bar="$(printf '%*s' "$filled" '' | tr ' ' '#')$(printf '%*s' "$empty" '' | tr ' ' '-')"
  printf '  [%s] %d/%d (%d%%)\n' "$bar" "$idx" "$total" "$pct"
}

FAILED=()
REPO_TOTAL=${#REPOS[@]}
REPO_INDEX=0
for repo in "${REPOS[@]}"; do
  REPO_INDEX=$((REPO_INDEX + 1))
  echo ""
  echo "=== Instalando $repo ==="
  print_repo_bar "$REPO_INDEX" "$REPO_TOTAL"
  NPX_ARGS=(--yes skills@latest add "$repo" -g -a "$AGENT" -y --skill '*')
  if [[ $COPY -eq 1 ]]; then NPX_ARGS+=(--copy); fi

  if [[ $DRYRUN -eq 1 ]]; then
    echo "[dry-run] npx ${NPX_ARGS[*]}"
    continue
  fi

  if ! npx "${NPX_ARGS[@]}"; then
    if [[ -f "$FETCH_SCRIPT" ]]; then
      echo "npx fallo para $repo; intento descarga directa de respaldo..."
      if node "$FETCH_SCRIPT" --repos "$repo" --dest "$SKILLS_DIR"; then
        echo "Respaldo completado para $repo."
        continue
      fi
    fi
    FAILED+=("$repo")
  fi
done

if [[ $DRYRUN -eq 1 ]]; then
  echo ""
  echo "[dry-run] No se instalo nada."
  exit 0
fi

echo ""
for dir in "$SKILLS_DIR" "$AGENTS_DIR"; do
  if [[ -d "$dir" ]]; then
    COUNT=$(find "$dir" -mindepth 1 -maxdepth 1 -type d | wc -l | tr -d ' ')
    echo "Skills en $dir : $COUNT"
  fi
done
if [[ ! -d "$SKILLS_DIR" && ! -d "$AGENTS_DIR" ]]; then
  echo "Aviso: no se encontro ninguna carpeta de skills."
fi

if [[ ${#FAILED[@]} -gt 0 ]]; then
  echo "Repos con error: ${FAILED[*]}" >&2
  exit 1
fi

echo "Siguiente paso: ../cambiar/linux/cambiar-skills.sh dev"
