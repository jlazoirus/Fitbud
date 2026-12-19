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
| Estrategia de redes | `docs/redes/estrategia-redes-q4-2026.md` (copia del 18 dic 2026) | La versión viva sigue en el Claude Doc de Jonathan: https://claude.ai/artifact/Ludo5o1aKXhuLpLbPtn7mv |
| Inscripciones desde redes | Supabase: `community_signups`, `beta_recruitment_submissions` (columna `source`) | |
| Compras por campaña | Supabase: `billing_events.payload.campana` | |
| Anuncios | Meta (solo Lima) y TikTok, vía Adspirer | Tope total de la campaña de lanzamiento: USD 100 |
| Clips de video | Higgsfield | Reglas de generación en la rutina semanal |
| Despliegue y variables | Vercel (`META_PIXEL_ID`, `META_CAPI_TOKEN`) | Nunca escribir valores de secretos en el repo |

## Rutinas

Cada rutina tiene **un solo dueño** que la programa en su cuenta. La tarea programada solo apunta al archivo: "clona `jlazoirus/Fitbud` y sigue `docs/redes/rutinas/<rutina>.md`".

| Rutina | Archivo | Dueño | Cuándo |
| --- | --- | --- | --- |
| Revisión semanal de redes | `rutinas/revision-semanal.md` | Jonathan | Lunes 7:32 am (Lima) |

Si Claudia arma una rutina nueva (por ejemplo, producción de reels), se agrega aquí con su nombre como dueña antes de programarla.

## Cómo trabajamos los dos

1. Antes de empezar: `git pull`. Lee este archivo y la rutina o el documento que toque.
2. Los cambios a reglas, rutinas o estrategia se hacen en estos archivos, no solo en el chat.
3. Al terminar una sesión: commit y push. Para cambios grandes, rama y PR.
4. Las tareas programadas **no** hacen commits ni merges; eso lo hacen Jonathan o Claudia.
5. Cada uno conecta Metricool, Google, GitHub y Adspirer en su propia cuenta de Claude, con su usuario.

## Pendiente

- `reels/clip-gate.sh` y `qa-frames.js`, los scripts de control de clips que usa la rutina semanal, todavía no están en el repo. Hay que copiarlos a `docs/redes/scripts/` para que Claudia pueda correrlos.
