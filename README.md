# Instalador de Skills para OpenCode (Windows + Linux)

Carpetas separadas por sistema operativo. Fuentes: obra/superpowers, anthropics/skills,
juliusbrussee/caveman, affaan-m/ecc y MemPalace/mempalace.

Las skills se instalan **globalmente** en `~/.config/opencode/skills` y se activan o
desactivan con el bloque `permissions` de `~/.config/opencode/opencode.jsonc`
(formato de OpenCode V2). No se borran archivos al desactivar.

El instalador intenta primero `npx skills add` y, si la red falla al clonar, usa
automaticamente `tools/fetch-skills.mjs` (API de GitHub + raw) como respaldo. OpenCode
tambien detecta `~/.agents/skills`, que es donde el CLI instala a veces.

Referencia corta: [REFERENCIA-RAPIDA.md](REFERENCIA-RAPIDA.md).

## Requisitos

- Node.js **22.20 o superior** (lo exige el CLI `npx skills`).
- OpenCode instalado.

## Windows (recomendado: doble clic o .cmd)

```powershell
cd "D:\Instaladores de Skills\windows"
.\instalar-todo.cmd        # instala skills + aplica perfil dev (todo automatico)
```

Pasos por separado:

```powershell
cd "D:\Instaladores de Skills\windows"
.\instalar-skills.cmd                    # instala las 5 fuentes (sin preguntas)
.\instalar-skills.cmd -DryRun            # solo muestra que haria
```

Los `.cmd` invocan PowerShell con `-ExecutionPolicy Bypass`, asi que funcionan aunque
la politica de ejecucion este en `Restricted`.

### Separacion: consultar vs modificar

Los scripts que **modifican** la activacion viven en `cambiar/`:

```powershell
cd "D:\Instaladores de Skills"
.\windows\ver-skills.cmd                 # SOLO LECTURA: perfil activo
.\windows\ver-skills.cmd listar          # SOLO LECTURA: skills y efecto
.\cambiar\windows\cambiar-skills.cmd -Profile dev      # MODIFICA: aplica perfil
.\cambiar\windows\cambiar-skills.cmd -Profile dev+web  # MODIFICA: combina perfiles
.\cambiar\windows\cambiar-skills.cmd                   # MODIFICA: menu interactivo
```

`activar-skills.cmd` (ahora en `cambiar\windows`) se mantiene por compatibilidad (hace
ambas cosas segun el argumento).

Si prefieres PowerShell directo:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\windows\install.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\cambiar\windows\apply-profile.ps1 -Profile dev
```

## Linux / macOS

```bash
cd "/ruta/Instaladores de Skills/linux"
chmod +x *.sh ../cambiar/linux/*.sh
./install.sh                 # instala las 5 fuentes (sin preguntas)
./ver-skills.sh              # SOLO LECTURA: perfil activo
./ver-skills.sh listar       # SOLO LECTURA: skills y efecto
../cambiar/linux/cambiar-skills.sh dev      # MODIFICA: aplica un perfil
../cambiar/linux/cambiar-skills.sh dev+web  # MODIFICA: combina perfiles
../cambiar/linux/cambiar-skills.sh          # MODIFICA: menu interactivo
```

`apply-profile.sh` (ahora en `cambiar/linux`) se mantiene por compatibilidad (aplica o
consulta segun el argumento).

## Perfiles

Se definen en `skills.profile.json` y se aplican con `apply-profile`:

`dev`, `security`, `python`, `web`, `caveman`, `testing`, `gaming`, `optimize`,
`refactor`, `review`, `minimal`, `tokens`, `memory`, `docs`, `database`, `frontend`,
`debug`, `quick`, `full`, `off`.

- Perfiles con `include` funcionan como **lista blanca**: se deniega todo y se permite
  solo lo incluido.
- Perfiles solo con `exclude` funcionan como **lista negra**: se permite todo y se
  bloquea lo excluido.
- `full` permite todo; `off` bloquea todo.

### Combinar perfiles

Se combinan con `+` (o coma en PowerShell) y se pueden encadenar varios:

```powershell
.\cambiar\windows\cambiar-skills.cmd -Profile dev+web
.\cambiar\windows\cambiar-skills.cmd -Profile dev+web+python
.\cambiar\windows\cambiar-skills.cmd -Profile dev,web       # equivalente a dev+web
```

```bash
../cambiar/linux/cambiar-skills.sh dev+web
../cambiar/linux/cambiar-skills.sh --profile dev --profile web
```

En el menu interactivo tambien puedes escribir `1+4` o `dev+web`.

Reglas de la combinacion:

- Se unen los `include` y los `exclude` de todos los perfiles.
- Si una skill esta incluida por un perfil y excluida por otro, **gana `exclude`** y se
  muestra un aviso de conflicto.
- `full` + otro perfil permite todo menos los bloqueos de ese perfil.
- `off` + cualquier perfil bloquea todo.
- `status` reconoce combinaciones y muestra `dev+web`; si no coincide, `(personalizado)`.

## Que toca exactamente `apply-profile`

- Solo reemplaza las reglas `action: "skill"` del array `permissions`.
- Conserva comentarios, `providers`, `model`, `skills` y permisos de `shell`, `read`,
  `edit`, `subagent`, etc.
- Valida el JSONC antes de guardar y crea `opencode.jsonc.bak`.
- Si el archivo tenia el formato antiguo `permission` (V1), lo migra a `permissions` (V2).

## Estructura

```text
skills.profile.json          Perfiles de activacion
REFERENCIA-RAPIDA.md         Guia corta: consultar vs modificar
cambiar/                     TODO lo que modifica la activacion de skills
  skills-config.mjs          Motor compartido de activar/desactivar
  windows/                   cambiar-skills, activar-skills y apply-profile (.cmd/.ps1)
  linux/                     cambiar-skills y apply-profile (.sh)
tools/fetch-skills.mjs       Respaldo de instalacion (API GitHub + raw)
windows/                     Instaladores y ver-skills (solo lectura) (.cmd)
linux/                       Instaladores y ver-skills (solo lectura) (.sh)
activar(freellm/             Ejemplo de providers + permisos
```

## Problemas comunes

- **"No se puede cargar el archivo porque la ejecucion de scripts esta deshabilitada"**:
  usa los `.cmd` o agrega `-ExecutionPolicy Bypass`.
- **`apply-profile.ps1` no existe**: ahora si existe, en `cambiar\windows`. El nombre
  viejo `apply-profile-ejecuta-fcc-opencode.ps1` sigue funcionando como alias.
- **Config invalida**: `apply-profile` nunca escribe un archivo invalido; si detecta un
  error, aborta y deja el original. Restaura `opencode.jsonc.bak` si hace falta.
- **Las skills no aparecen**: ejecuta `.\windows\ver-skills.cmd listar` para ver si estan
  detectadas y luego `/reload` en OpenCode.
- **La instalacion se queda clonando o da timeout**: vuelve a ejecutar el instalador; es
  idempotente. Si persiste, el respaldo directo se puede lanzar solo:
  `node ..\tools\fetch-skills.mjs` (o `node tools/fetch-skills.mjs` desde la raiz).
