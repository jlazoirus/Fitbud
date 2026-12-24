# Redes y marketing de Evolv — punto de partida

Esta carpeta es el contexto compartido para el trabajo de redes, contenido y campañas de Evolv (evolvapp.club). La usan **Jonathan y Claudia, cada uno desde su propia cuenta de Claude**. Nada de esto vive en la memoria o los proyectos de una cuenta: si no está en el repo, el otro no lo ve.

Para el trabajo de producto y código, el punto de entrada sigue siendo `AGENTS.md`.

## Quién es quién

| Persona | Correo | GitHub |
| --- | --- | --- |
| Jonathan (dueño) | — | `jlazoirus` |
| Claudia | claudia@evolvapp.club | `clau-evolv` |

## Cuentas y dónde está cada cosa

| Qué | Dónde | Nota |
| --- | --- | --- |
| Calendario y métricas de redes | Metricool, brandId `7991494`, zona America/Lima | TikTok, Instagram, YouTube (Facebook sin publicaciones desde el 7 dic 2026) |
| Historial por publicación | Google Sheets `1gZlNdccoPLBT-TQHtPd0xHegzX0Setl9L3gazgiCrI0` | Una fila por publicación, columna `decision` |
| Estrategia de redes | `docs/redes/estrategia-redes-q4-2026.md` | **Versión viva.** Desde el 19 dic 2026 la estrategia se edita aquí, no en el Claude Doc de Jonathan (ese queda como histórico; Claudia no puede editarlo). |
| Lineamientos y backlog de piezas | `docs/redes/backlog-piezas.md` | Lo corrige la persona revisora; solo se generan piezas en estado Aprobada. Reemplaza al Claude Doc del 21 dic. |
| Inscripciones desde redes | Supabase: `community_signups`, `beta_recruitment_submissions` (columna `source`) | |
| Compras por campaña | Supabase: `billing_events.payload.campana` | |
| Anuncios | Meta (solo Lima) y TikTok, vía Adspirer | Tope total de la campaña de lanzamiento: USD 100 |
| Clips de video | Higgsfield | Reglas de generación en la rutina semanal |
| Despliegue y variables | Vercel (`META_PIXEL_ID`, `META_CAPI_TOKEN`) | Nunca escribir valores de secretos en el repo |

## Rutinas

Cada rutina tiene **un solo dueño** que la programa en su cuenta. La tarea programada solo apunta al archivo: "clona `jlazoirus/Fitbud` y sigue `docs/redes/rutinas/<rutina>.md`".

| Rutina | Archivo | Dueño | Cuándo |
| --- | --- | --- | --- |
| Revisión semanal de redes | `rutinas/revision-semanal.md` | Claudia | Lunes 7:32 am (Lima) |

Si Claudia arma una rutina nueva (por ejemplo, producción de reels), se agrega aquí con su nombre como dueña antes de programarla.

## Cómo trabajamos los dos

1. Antes de empezar: `git pull`. Lee este archivo y la rutina o el documento que toque.
2. Los cambios a reglas, rutinas o estrategia se hacen en estos archivos, no solo en el chat.
3. Al terminar una sesión: commit y push. Para cambios grandes, rama y PR.
4. Las tareas programadas no hacen merges. La única excepción de commits es la revisión semanal: puede hacer commit y push a `main` **solo de archivos dentro de `docs/redes/`**, para dejar la revisión de cada semana. Nunca toca código ni otras carpetas.
5. Cada uno conecta Metricool, Google, GitHub y Adspirer en su propia cuenta de Claude, con su usuario.

## Producción de piezas

La skill `.claude/skills/evolv-contenido/SKILL.md` describe cómo se genera, monta, revisa y programa una pieza. Sus scripts están en `scripts/social/`: `clip-gate.sh` (clip crudo), `overlay.cjs` (textos), `compose.sh` (montaje) y `frame-sheets.sh` (todos los cuadros con la interfaz marcada).

## Pendiente

- `qa-frames.js`, el chequeo DOM para piezas HTML propias que menciona la rutina semanal, todavía no está en el repo. Hay que copiarlo a `scripts/social/`.
