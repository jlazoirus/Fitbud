# AGENTS.md — Cómo opera un agente autónomo en Fitbros

Este archivo es el punto de entrada para **cualquier** agente autónomo (Codex, Claude Code u otro) que trabaje sobre este repositorio. Es neutral respecto a la herramienta: define los comandos y las reglas; no depende de funciones propias de un asistente en particular.

Regla base del repositorio:

> **Un requerimiento = una implementación aislada = un commit propio = un push propio.**

La fuente de requerimientos es `REQUIREMENTS.md`. El contexto funcional vive en `CONTEXT.md` (pero la verdad es el código en `HEAD`). Ambos son documentos compactos para lectura obligatoria; el detalle largo vive en `docs/requirements-history.md` y `docs/architecture-reference.md`, que se leen solo bajo demanda.

## Dos loops, dos roles, un solo lock

El repositorio tiene **dos** agentes autónomos. Comparten el lock `.git/fitbros-agent-loop.lock`, así que **solo uno corre a la vez**:

| Loop | Rol | Config | Runbook | Selector / entrypoint |
|------|-----|--------|---------|-----------------------|
| **Desarrollador** | Vacía la cola: implementa REQ (uno por corrida) | `agent-loop.json` | `AUTONOMOUS_AGENT.md` | `node scripts/agent-next-requirement.mjs` |
| **Auditor / QA** | Llena la cola: audita journeys, documenta bugs como REQ nuevos | `agent-audit-loop.json` | `AUDIT_AGENT.md` | `node scripts/agent-next-audit.mjs` |

El auditor **NO modifica código de la app**: su único archivo escribible es `REQUIREMENTS.md` (más su entrada en la bitácora `docs/agent-run-memory.md`). Las reglas de comportamiento del auditor están en `.claude/agents/qa-auditor.md` — es un archivo de texto plano que cualquier agente debe **leer como spec**; el bloque YAML de cabecera (`name`, `tools`, `model`) es metadato para Claude Code y puede ignorarse cuando lo lee otra herramienta como Codex.

## Tercer track: migración a apps nativas (varios agentes en paralelo)

La migración de la web/PWA a apps nativas iOS/Android (Expo / React Native en `native/`) es un track aparte con su propio backlog:

| Qué | Dónde |
|-----|-------|
| Plan maestro, decisión técnica, paridad | `docs/native-migration/PLAN.md`, `ADR-001-stack.md`, `PARITY.md` |
| Tareas `NAT-xx` (spec) | `docs/native-migration/BACKLOG.md` |
| Estado, dependencias, alcance y dueño | `native-migration.json` |
| Runbook | `NATIVE_AGENT.md` |
| Selector / validador | `node scripts/native-next-task.mjs --next \| --claim NAT-xx --agent <id> \| --done NAT-xx \| --validate` |

Diferencias con los dos loops anteriores: **no usa** el lock `.git/fitbros-agent-loop.lock` y admite varios agentes a la vez; cada uno reclama una tarea con un commit en `origin/main` (gana el primer push) y escribe solo dentro de los `paths` de su tarea. El loop desarrollador no toma tareas NAT y el auditor no las modifica. Las tareas `NAT-Hx` son decisiones humanas: ningún agente las cierra.

**Cliente principal (NAT-H10, 2026-12-03): la app nativa.** Cada REQ nuevo declara `Cliente: web | compartido | nativo` en su estado; el loop desarrollador toma `web` y `compartido` y el selector salta `nativo`, que implementa este track (reglas en `AUTONOMOUS_AGENT.md`, `.claude/agents/qa-auditor.md` y `NATIVE_AGENT.md`). La beta es de paridad completa (decisiones en `docs/native-migration/decisions.md`).

**Estado actual: reanudado el 2026-11-10 por Jonathan**, quien pidió iniciar la migración con Expo / React Native. La autorización y NAT-H1 están registradas en `docs/native-migration/decisions.md`. Las demás decisiones humanas se resuelven en sus hitos. Si el plan vuelve a tener `paused`, el selector devuelve `plan_paused`.

## Análisis competitivo y propuestas de producto

El [plan vigente de mejoras frente a MyFitnessPal](docs/competitive/2026-10-22-myfitnesspal/README.md) incorpora fuentes oficiales y contraste con `main`. El paquete **REQ-268..276** ya está implementado en `main` (`10f9f2e`, PR #46). El [alcance y dependencias](docs/competitive/2026-10-22-myfitnesspal/BACKLOG.md) conserva sus especificaciones; consultar `REQUIREMENTS.md` para elegir trabajo pendiente y no repetir esas implementaciones. Los nuevos fixes siguen usando el lock del desarrollador y no dependen de entrevistas/reclutamiento. Este paquete no reactiva la migración nativa. Las propuestas MFP-00..17 y el snapshot inicial quedan como histórico.

## Memoria operativa entre corridas (continuidad, no fuente de verdad)

Cada corrida autónoma arranca en frío: no hereda el historial conversacional de la anterior. Para preservar continuidad operativa entre corridas existe una **bitácora compartida en el repo**:

`docs/agent-run-memory.md`

Reglas para **cualquier** agente (Codex o Claude, en el Mac o en la nube):

- **Primero el repo.** La bitácora es `docs/agent-run-memory.md`. Solo si ese archivo no existe en tu checkout se usa la local `/Users/jonathan/.fitbros/agent-run-memory.md`, con ruta **absoluta** (nunca `CODEX_HOME` ni rutas relativas). Codex además mantiene memoria per-automation en `/Users/jonathan/.codex/automations/<id>/memory.md`. No afirmes "no hay memoria previa" sin haber leído ambas rutas.
- **Leer al inicio** (en el preflight) la bitácora del repo en `origin/main` actualizado.
- **Anexar al cierre** una entrada breve al final (timestamp ISO, loop, herramienta, acción del selector, lock, REQ, commit/push o bloqueo, acción manual pendiente, aprendizaje), **dentro del mismo commit de la corrida**: no cuenta como un segundo commit ni rompe "un REQ = un commit".
- **Corridas detenidas sin commit:** no se crea un commit solo por la bitácora. La entrada va en el reporte final y, si existe, en la bitácora local. La siguiente corrida que haga commit la incorpora al repo.
- **Auditor:** además de `REQUIREMENTS.md`, puede anexar su entrada a `docs/agent-run-memory.md` en su commit documental. No puede editar entradas anteriores ni ningún otro archivo.
- Si existe la bitácora local con entradas que el repo no tiene, se copian al repo en el siguiente commit y la local deja de usarse.
- **No es fuente de verdad.** Si contradice a Git/HEAD, `REQUIREMENTS.md`, `CONTEXT.md`, `docs/requirements-history.md`, `docs/architecture-reference.md` o el código real, la bitácora está equivocada. No decide estado de REQ, orden de la cola ni si el trabajo está hecho.

## Cómo ejecutar el loop DESARROLLADOR

```bash
# 1. Adquirir lock y seleccionar el siguiente REQ
node scripts/agent-next-requirement.mjs --acquire
#    -> action:"implement" da el REQ; action:"stop" => detenerse; action:"complete" => no hay trabajo
```

2. Seguir `AUTONOMOUS_AGENT.md` al pie de la letra (product manager → desarrollo → QA → un commit → push). Leer los archivos historicos solo si el REQ activo o el codigo lo exige.
3. Verificar con `node scripts/release-gate.mjs` (debe quedar en verde).
4. Publicar solo si procede:

```bash
node scripts/agent-next-requirement.mjs --check-publish   # debe devolver action:"ready_to_push"
git push origin main
node scripts/agent-next-requirement.mjs --release          # liberar el lock SIEMPRE al terminar
```

## Cómo ejecutar el loop AUDITOR / QA

```bash
# 1. Adquirir lock (compartido) y obtener el journey a auditar + el siguiente REQ libre
node scripts/agent-next-audit.mjs --acquire
#    -> action:"audit" con { journey, nextRequirementId }; action:"stop" => detenerse
#    -> reason:"another_agent_active" => el desarrollador está corriendo; NO auditar
```

2. Leer `AUDIT_AGENT.md` y `.claude/agents/qa-auditor.md`, y auditar el `journey` asignado.
3. **Verificación funcional obligatoria**: servir la app en local (`python3 -m http.server 8923` o preview de Claude Code) y recorrer el journey en un navegador real como usuario, verificando funcionalidad e interfaz. Flujos de IA con fixtures por defecto; presupuesto mínimo de llamadas pagadas (máx. 3/corrida) solo si el journey exige el flujo real.
4. Encontrar un bug/gap **con evidencia** (reproducción + causa raíz con `archivo:línea` + evidencia funcional si es visible en UI). Sin evidencia, no hay REQ.
5. No duplicar: si el problema ya está en `REQUIREMENTS.md`, añadir evidencia al REQ existente en vez de crear otro. Si hay duda historica, consultar `docs/requirements-history.md` por seccion.
6. Escribir el REQ nuevo (estado `**Estado: pendiente.**`) **al final** de `REQUIREMENTS.md`, usando `nextRequirementId` y el formato estándar (Origen / Problema / Causa raíz / Objetivo / Alcance / Fuera de alcance / Riesgos / Criterios de aceptación / Verificación sugerida).
7. Verificar que **solo** cambió `REQUIREMENTS.md` (y la entrada anexada a `docs/agent-run-memory.md`) y que `node scripts/release-gate.mjs` queda en verde tras commitear.
8. Un solo commit documental con el formato `audit(<journey>): REQ-NN — <título>` y publicar:

```bash
node scripts/agent-next-audit.mjs --check-publish          # action:"ready_to_push"
git push origin main
node scripts/agent-next-audit.mjs --release                # liberar el lock SIEMPRE
```

El selector del auditor rota el journey automáticamente (estado en `.git/fitbros-audit-state.json`) para dar cobertura pareja: adquisición → onboarding → home → nutrición → entrenamiento → progreso → retención → sync → auth-roles → facturación → administración → pwa.

## Invariantes que ningún agente debe romper

- **REQ-31:** la UI de usuario normal no menciona IA, modelos, prompts, tokens ni cuotas internas.
- **Privacidad por defecto:** fotos, salud, progreso y conversaciones son privados por usuario; nada de eso va a analytics.
- **Historial inmutable:** ajustar el futuro no reescribe lo ya ejecutado.
- **Sin build step ni framework ni dependencias runtime nuevas** salvo que el REQ lo exija y exista patrón aprobado.
- **No ejecutar migraciones de producción** automáticamente; las migraciones SQL son idempotentes y con RLS.
- **Cobro siempre en la web:** el pago ocurre en `evolvapp.club` (tienda web con Culqi: `/planes` → `/pago`, REQ-331..334; Stripe Checkout quedó sin activar), también cuando exista app nativa; la app nativa no ofrece compras dentro de la app ni enlaza a comprar, y lee el entitlement del servidor (plan y contingencia ante las tiendas: `docs/native-migration/COBRO-WEB.md`). Un usuario beta no ve precios mientras dure su acceso (REQ-208).
- **Un commit y un push por corrida.** Si el worktree deja de estar limpio por otra sesión, detenerse sin sobrescribir.

## Contenido de redes: skill evolv-contenido

`.claude/skills/evolv-contenido/SKILL.md` es el agente que produce, revisa cuadro por cuadro y programa las piezas de Instagram, TikTok y YouTube. La revisión semanal es una rutina aparte, con dueña: `docs/redes/rutinas/revision-semanal.md`. Usa los scripts de `scripts/social/` (`clip-gate.sh`, `overlay.cjs`, `compose.sh`, `frame-sheets.sh`). La hoja de métricas es [Google Sheets](https://docs.google.com/spreadsheets/d/1gZlNdccoPLBT-TQHtPd0xHegzX0Setl9L3gazgiCrI0/edit). Antes de generar, lee `docs/redes/backlog-piezas.md` (lineamientos y backlog): solo se generan piezas en estado Aprobada. No toca código de la app.

## Diseño de interfaz: skill impeccable

`.claude/skills/impeccable/` es la skill de diseño (pbakaus/impeccable, copia sin editar). En Claude Code, `.claude/settings.json` corre su detector tras cada Edit/Write de UI y una pasada completa al cerrar el turno; los hallazgos reales se corrigen, no se silencian. Cualquier agente puede correrlo a mano: `.claude/skills/impeccable/scripts/impeccable detect app/index.html` (la portada pública es `index.html`, REQ-352). Config compartida en `.impeccable/config.json` (telemetría apagada).

## Evidencia visual de las pruebas

Las pruebas E2E no guardan nada en el equipo (REQ-434). Una spec que necesite evidencia usa `capture(page, "req-NN/pantalla.png")` o `captureData()` de `tests/e2e/helpers.js`; el flujo «Capturas web» de GitHub Actions las guarda. Para verlas en local: `QA_ARCHIVE=<carpeta> npx playwright test <spec>`.

## Autocomprobación de los selectores

```bash
node scripts/agent-next-requirement.mjs --self-test
node scripts/agent-next-audit.mjs --self-test
node scripts/native-next-task.mjs --self-test
```
