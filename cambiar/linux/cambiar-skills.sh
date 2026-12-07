#!/usr/bin/env bash
# ============================================================
#  MODIFICA las skills activas (escribe opencode.jsonc).
#  Uso:
#    ./cambiar-skills.sh                    (menu interactivo)
#    ./cambiar-skills.sh dev                (aplica perfil dev)
#    ./cambiar-skills.sh dev+web            (combina perfiles)
#    ./cambiar-skills.sh --profile dev+web
#    ./cambiar-skills.sh --profile dev --profile web
#    ./cambiar-skills.sh --profile dev --dry-run
#  En el menu tambien puedes escribir 1+4 o dev+web.
#  Para solo consultar usa ../../linux/ver-skills.sh
# ============================================================
set -euo pipefail

HERE="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

case "${1:-}" in
  status|list|estado|listar)
    echo "Eso es solo lectura. Usa: ../../linux/ver-skills.sh ${1}" >&2
    exit 1
    ;;
esac

if [[ $# -eq 0 ]]; then
  exec bash "$HERE/apply-profile.sh"
fi
if [[ "$1" == -* ]]; then
  exec bash "$HERE/apply-profile.sh" "$@"
fi
exec bash "$HERE/apply-profile.sh" --profile "$@"
