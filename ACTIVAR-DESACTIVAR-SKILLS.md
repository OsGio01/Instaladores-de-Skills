# Activar y desactivar skills en OpenCode (sin borrarlas)

OpenCode no tiene un interruptor global por skill. Para "desactivar" sin borrar se usan
las reglas de permisos de OpenCode **V2** en `~/.config/opencode/opencode.jsonc`.
Una regla `deny` oculta la skill del modelo y rechaza cargarla, pero el archivo sigue en
disco y se reactiva en segundos.

## Perfiles automatizados (recomendado)

Windows:

```powershell
cd "D:\Instaladores de Skills"
.\cambiar\windows\activar-skills.cmd                     # menu
.\cambiar\windows\activar-skills.cmd -Profile dev
.\cambiar\windows\activar-skills.cmd -Status
.\cambiar\windows\activar-skills.cmd -List
```

Linux/macOS:

```bash
cd "/ruta/Instaladores de Skills/linux"
../cambiar/linux/apply-profile.sh --profile dev
../cambiar/linux/apply-profile.sh status
../cambiar/linux/apply-profile.sh list
```

Perfiles disponibles: `dev`, `security`, `python`, `web`, `caveman`, `testing`,
`gaming`, `optimize`, `refactor`, `review`, `minimal`, `tokens`, `memory`, `docs`,
`database`, `frontend`, `debug`, `quick`, `full`, `off`.

Se pueden combinar con `+` (o coma en PowerShell):

```powershell
.\cambiar\windows\cambiar-skills.cmd -Profile dev+web
.\cambiar\windows\cambiar-skills.cmd -Profile dev,web
```

```bash
../cambiar/linux/cambiar-skills.sh dev+web
../cambiar/linux/cambiar-skills.sh --profile dev --profile web
```

En el menu interactivo escribe `1+4` o `dev+web`. Se unen los `include` y los
`exclude`; si una skill queda incluida y excluida a la vez, gana `exclude`.

`apply-profile` solo reemplaza las reglas `action: "skill"`, conserva el resto del
config, valida el JSONC y crea `opencode.jsonc.bak`.

## Formato V2 correcto

El campo es `permissions` (plural) y es un **array de reglas ordenadas**. Gana la ultima
regla que coincida:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "permissions": [
    { "action": "skill", "resource": "*", "effect": "deny" },
    { "action": "skill", "resource": "caveman", "effect": "allow" }
  ]
}
```

- `deny` oculta la skill y rechaza su carga.
- `allow` la anuncia y permite cargarla sin preguntar.
- `ask` la anuncia y pregunta antes de cargarla.

Patrones: `*` coincide con cualquier texto, `?` con un caracter. En Windows no distingue
mayusculas/minusculas.

## Desactivar una skill manualmente

Agrega una regla `deny` **despues** de la regla general:

```jsonc
"permissions": [
  { "action": "skill", "resource": "*", "effect": "allow" },
  { "action": "skill", "resource": "caveman", "effect": "deny" }
]
```

## Desactivar varias por prefijo

```jsonc
{ "action": "skill", "resource": "caveman-*", "effect": "deny" }
```

## Reactivar

Elimina la regla `deny` o ejecuta un perfil que incluya la skill:

```powershell
.\cambiar\windows\activar-skills.cmd -Profile full
```

## Ocultar sin desactivar (no anunciar)

En el frontmatter del `SKILL.md`:

```yaml
metadata:
  opencode/autoinvoke: false
```

La skill sigue registrada y se puede cargar por ID, pero no se anuncia al modelo.

## Desactivar todas

```powershell
.\cambiar\windows\activar-skills.cmd -Profile off
```

## Notas

- No uses el formato V1 `"permission": { "skill": { ... } }`; OpenCode V2 usa
  `"permissions": [ ... ]`.
- No edites `opencode.jsonc` con `Set-Content -Encoding UTF8` en PowerShell 5.1: agrega
  BOM. El motor compartido escribe UTF-8 sin BOM.
- Si dos fuentes definen el mismo ID de skill, gana la de mayor precedencia. Evita
  duplicados.
- `caveman` choca con `writing-plans`/`deep-research` (respuestas cortas vs detalle).
  Usa perfiles para no tenerlos activos a la vez.
