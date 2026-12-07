#!/usr/bin/env bash
# ============================================================
#  SOLO LECTURA: no modifica opencode.jsonc ni las skills.
#  Uso:
#    ./ver-skills.sh            (perfil activo)
#    ./ver-skills.sh estado
#    ./ver-skills.sh listar
# ============================================================
set -euo pipefail

HERE="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

case "${1:-estado}" in
  estado|status)
    exec bash "$HERE/../cambiar/linux/apply-profile.sh" status
    ;;
  listar|lista|list)
    exec bash "$HERE/../cambiar/linux/apply-profile.sh" list
    ;;
  -h|--help|ayuda)
    echo "Uso: ./ver-skills.sh [estado|listar]"
    echo "  estado   Muestra el perfil activo (por defecto)."
    echo "  listar   Lista skills y su efecto actual."
    ;;
  *)
    echo "Uso: ./ver-skills.sh [estado|listar]" >&2
    exit 1
    ;;
esac
