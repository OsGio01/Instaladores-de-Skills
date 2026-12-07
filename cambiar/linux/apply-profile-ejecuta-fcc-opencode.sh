#!/usr/bin/env bash
# Compatibilidad: nombre antiguo del script de perfiles.
# Delega todo en apply-profile.sh.

set -euo pipefail
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
exec "$SCRIPT_DIR/apply-profile.sh" "$@"
