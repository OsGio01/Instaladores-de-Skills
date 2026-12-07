# Referencia rapida

Guia corta para instalar y activar/desactivar skills en OpenCode (Windows y Linux).
Para el detalle completo ver `README.md` y `GUIA-PASO-A-PASO.txt`.

## Requisitos

- Node.js **22.20 o superior**.
- OpenCode instalado.

## Instalar skills

Windows:
```powershell
cd "D:\Instaladores de Skills\windows"
.\instalar-todo.cmd                 # instala + aplica perfil dev
.\instalar-skills.cmd               # solo instala
.\instalar-skills.cmd -DryRun       # ver que haria, sin instalar
```

Linux / macOS:
```bash
cd "/ruta/Instaladores de Skills/linux"
chmod +x *.sh
./install.sh                        # instala (luego aplica perfil aparte)
```

Si `npx skills` falla por red, el instalador usa como respaldo
`tools/fetch-skills.mjs` (descarga directa desde GitHub). Tambien se puede lanzar solo:

```powershell
node tools/fetch-skills.mjs            # Windows (desde la raiz del proyecto)
node tools/fetch-skills.mjs --no-progress
```

## Consultar vs modificar

`ver-skills` (solo lectura) se queda en `windows/` y `linux/`. Todo lo que **modifica**
vive en `cambiar/`.

| Accion | Windows | Linux | Modifica? |
|---|---|---|---|
| Ver perfil activo | `windows\ver-skills.cmd` | `./ver-skills.sh` | No |
| Listar skills y efecto | `windows\ver-skills.cmd listar` | `./ver-skills.sh listar` | No |
| Cambiar de perfil | `cambiar\windows\cambiar-skills.cmd -Profile dev` | `../cambiar/linux/cambiar-skills.sh dev` | **Si** |
| Combinar perfiles | `cambiar\windows\cambiar-skills.cmd -Profile dev+web` | `../cambiar/linux/cambiar-skills.sh dev+web` | **Si** |
| Menu interactivo | `cambiar\windows\cambiar-skills.cmd` | `../cambiar/linux/cambiar-skills.sh` | **Si** |
| Instalar skills | `windows\instalar-skills.cmd` | `./install.sh` | **Si** |

Los lanzadores antiguos siguen funcionando desde `cambiar/`:
`activar-skills.cmd` / `apply-profile.sh` (aplican o consultan segun el argumento).

## Perfiles

Se definen en `skills.profile.json`. Disponibles:

`dev`, `security`, `python`, `web`, `caveman`, `testing`, `gaming`, `optimize`,
`refactor`, `review`, `minimal`, `tokens`, `memory`, `docs`, `database`, `frontend`,
`debug`, `quick`, `full`, `off`.

- Perfiles con `include`: lista blanca (deniega todo y permite solo lo incluido).
- Perfiles solo con `exclude`: lista negra (permite todo y bloquea lo excluido).
- `full` permite todo; `off` bloquea todo.

### Combinar perfiles

Usa `+` (o coma en PowerShell). En el menu escribe `1+4` o `dev+web`.

```powershell
.\cambiar\windows\cambiar-skills.cmd -Profile dev+web
.\cambiar\windows\cambiar-skills.cmd -Profile dev,web
```
```bash
../cambiar/linux/cambiar-skills.sh dev+web
../cambiar/linux/cambiar-skills.sh --profile dev --profile web
```

- Se unen los `include` y los `exclude` de todos.
- Si una skill esta incluida y excluida a la vez, **gana `exclude`** y se avisa.
- `full` + otro = todo menos sus bloqueos. `off` + otro = todo apagado.
- `status` muestra la combinacion (`dev+web`) o `(personalizado)`.

## Donde viven las skills

- `~/.config/opencode/skills` (destino principal del instalador).
- `~/.agents/skills` (donde a veces instala el CLI; OpenCode tambien lo detecta).

Desactivar un perfil **no borra** archivos: solo cambia reglas en `opencode.jsonc`.

## Que hace `cambiar-skills`

- Reemplaza solo las reglas `action: "skill"` de `permissions` en
  `~/.config/opencode/opencode.jsonc`.
- Conserva comentarios, `providers`, `model`, `skills` y permisos que no son de skills.
- Valida antes de guardar y crea `opencode.jsonc.bak`.
- Si el archivo usa el formato antiguo `permission` (V1), lo migra a `permissions` (V2).

## Problemas comunes

- **"ejecucion de scripts deshabilitada"**: usa los `.cmd` (ya incluyen
  `-ExecutionPolicy Bypass`) o agrega ese flag a PowerShell.
- **Config invalida**: el motor aborta sin escribir; restaura `opencode.jsonc.bak` si hace falta.
- **Una skill no aparece**: `windows\ver-skills.cmd listar` muestra `[no instalada]`; luego `/reload`
  en OpenCode.
- **Instalacion lenta o con timeout**: vuelve a ejecutar; es idempotente. Usa el respaldo
  `tools/fetch-skills.mjs` si el clonado sigue fallando.
