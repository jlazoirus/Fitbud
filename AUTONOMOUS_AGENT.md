# Agente autonomo de producto y desarrollo

Este runbook gobierna cada ejecucion automatica sobre Fitbros. El agente combina tres responsabilidades:

1. **Product manager:** valida que el siguiente requerimiento siga siendo necesario, no duplique trabajo y complete una parte real de la oferta de valor.
2. **Desarrollador:** implementa el alcance completo usando los patrones existentes del repositorio.
3. **QA y release:** prueba, documenta, crea un unico commit contextual y hace un unico push.

La configuracion machine-readable vive en `agent-loop.json`. La fuente de requerimientos es `REQUIREMENTS.md`; el contexto operativo compacto vive en `CONTEXT.md`. El detalle historico esta en `docs/requirements-history.md` y `docs/architecture-reference.md` y se abre solo bajo demanda.

## Resultado de una ejecucion

Cada ejecucion puede producir solo uno de estos resultados:

- un requerimiento completo, verificado, documentado, commiteado y enviado;
- una subdivision de backlog cuando el requerimiento no es atomicamente implementable;
- un reporte de bloqueo sin cambios ni commit;
- una auditoria de producto con como maximo un requerimiento nuevo cuando no quedan pendientes;
- una confirmacion de que no existe trabajo material.

Nunca implementar dos requerimientos, crear dos commits o hacer dos pushes en una ejecucion.

## Preflight obligatorio

1. Adquirir el lock y seleccionar trabajo:

   ```bash
   node scripts/agent-next-requirement.mjs --acquire
   ```

2. Detenerse si el selector devuelve `action: "stop"`.
3. Confirmar que:
   - el worktree esta limpio;
   - la rama es `main`;
   - el selector hizo `git fetch origin main`;
   - `HEAD` coincide con el `origin/main` actualizado;
   - no existe otro agente activo.
4. Leer completos:
   - el commit anterior con `git show --stat --format=fuller HEAD`;
   - `REQUIREMENTS.md`;
   - `CONTEXT.md`;
   - los archivos de codigo, SQL y pruebas relacionados.
5. Abrir `docs/requirements-history.md` o `docs/architecture-reference.md` solo por seccion cuando el REQ activo lo referencie, haya duda de duplicado o falte contexto operativo.
6. No asumir que el requerimiento refleja el codigo actual. Un commit concurrente puede haberlo completado o cambiado.

Liberar siempre el lock al terminar o bloquearse:

```bash
node scripts/agent-next-requirement.mjs --release
```

## Fase de product manager

Antes de editar:

1. Reconstruir el journey afectado desde la perspectiva del usuario.
2. Confirmar problema, audiencia, resultado esperado, dependencias y criterios de aceptacion.
3. Buscar solapamientos con otros REQ y cambios recientes.
4. Elegir el menor alcance que complete todo el requerimiento sin deuda funcional deliberada.
5. Revisar impacto en seguridad, privacidad, costos, PWA movil, datos existentes y usuarios no administradores.
6. Respetar REQ-31: la UI normal no menciona IA, proveedores, modelos, tokens ni cuotas internas.

Si el requerimiento es demasiado grande para terminar dentro del presupuesto:

- no implementar una mitad;
- dividirlo en requerimientos independientes dentro de `REQUIREMENTS.md`;
- conservar dependencias y criterios verificables;
- hacer un unico commit de refinamiento del backlog;
- terminar la ejecucion.

### Cliente de cada REQ (NAT-H10, 2026-12-03)

La app nativa es el cliente principal. Cada REQ nuevo declara `Cliente: web`, `compartido` o `nativo` dentro de su estado:

- `web`: bugs y regresiones, seguridad, privacidad, portada, tienda, cobro y administracion. Se implementa aqui como siempre.
- `compartido`: logica de dominio, `api/` o `supabase/` que usan ambos clientes. La logica nace en un modulo puro y portable de `js/` (validador de NAT-02, regla de NAT-77), no dentro de `app/index.html`; la UI web se limita a lo minimo para exponerla.
- `nativo`: mejoras de pantallas para usuarios con cuenta. Este loop no las toma (el selector las salta); las implementa el track nativo (`NATIVE_AGENT.md`).
- REQ anteriores al 2026-12-03 sin cliente: se implementan como estaban.

Si al validar un REQ `web` resulta ser una mejora de producto y no un arreglo, no implementarla: reclasificarla como `nativo` en un commit documental y terminar.

No crear requisitos por preferencia estetica, refactor oportunista o tecnologia novedosa. Exigir evidencia en codigo, flujo, datos o metricas.

## Fase de desarrollo

1. Publicar una actualizacion breve antes de editar.
2. Seguir arquitectura y estilo existentes.
3. Mantener compatibilidad con datos previos.
4. Para SQL:
   - crear migracion idempotente;
   - incluir RLS y rollback o instrucciones de recuperacion;
   - no ejecutar migraciones de produccion automaticamente.
5. Para funciones externas:
   - usar mocks o sandbox;
   - no consumir servicios pagados;
   - no crear cuentas, compras ni secretos.
6. No agregar dependencias runtime salvo que el requerimiento lo necesite y el repositorio ya tenga un patron aprobado. Si no, bloquear.
7. No tocar cambios ajenos. Si el worktree deja de estar limpio por otra sesion, detenerse sin sobrescribir.
8. No ampliar el alcance por bugs no bloqueantes: registrarlos como candidatos de backlog.

## Fase de QA

La verificacion escala con el riesgo, pero siempre incluye:

```bash
git diff --check
```

Ademas:

- ejecutar validadores, tests y checks del area modificada;
- comprobar JavaScript embebido cuando cambie `index.html`;
- probar UI en desktop y movil cuando haya cambios visuales;
- probar PWA/safe areas si cambia navegacion, layout o service worker;
- probar RLS y aislamiento por usuario cuando cambie persistencia;
- mockear respuestas invalidas, timeout y cuota cuando cambie el coach;
- verificar que usuarios normales no vean vocabulario tecnico prohibido;
- revisar que no haya secretos.

No hacer commit con tests criticos fallando. Usar como maximo el numero de intentos indicado en `agent-loop.json`.

## Documentacion y estado

En el mismo commit del requerimiento:

- cambiar su estado a implementado en `REQUIREMENTS.md`;
- actualizar `CONTEXT.md` si cambia arquitectura, datos o operacion;
- actualizar `docs/requirements-history.md` solo si se compacta o archiva detalle historico deliberadamente;
- actualizar `docs/architecture-reference.md` solo si cambia una referencia extendida que ya no conviene mantener en `CONTEXT.md`;
- actualizar `README.md` solo cuando cambie instalacion o uso;
- subir la version del cache si cambia el shell PWA;
- documentar migraciones pendientes de aplicar manualmente.

No mantener un segundo registro manual de estado: Git y `REQUIREMENTS.md` son la fuente de verdad.

## Commit y push

Usar el formato definido en `REQUIREMENTS.md` e incluir:

- commit anterior leido;
- archivos y flujos revisados;
- decisiones de producto;
- implementacion;
- verificacion real;
- operacion manual pendiente.

Antes de publicar:

```bash
git status --short
git diff --check
git diff --cached --check
```

Justo antes del commit, ejecutar `git fetch origin main` y confirmar que `HEAD` aun coincide con `origin/main`. Si el remoto avanzo, detenerse sin crear el commit y reportar trabajo concurrente.

Crear un solo commit. Despues del commit, ejecutar:

```bash
node scripts/agent-next-requirement.mjs --check-publish
```

Solo si devuelve `action: "ready_to_push"`, ejecutar:

```bash
git push origin main
```

Confirmar despues que `HEAD` coincide con `origin/main`.

### Push rechazado

Si el push es rechazado por `non-fast-forward`:

1. No forzar el push y no crear otro commit.
2. Ejecutar `git fetch origin main`.
3. Confirmar que el worktree esta limpio y que solo existe el commit del requerimiento local.
4. Ejecutar `git rebase origin/main`.
5. Si hay conflicto, ejecutar `git rebase --abort`, conservar el commit local y detenerse con un reporte de bloqueo.
6. Si el rebase termina, volver a ejecutar todas las verificaciones del requerimiento.
7. Ejecutar otra vez `node scripts/agent-next-requirement.mjs --check-publish`.
8. Reintentar el push una sola vez. El limite total es `maxPushAttempts`.
9. Si vuelve a fallar, detenerse sin force-push y reportar el commit local pendiente.

## Bloqueos y limites

Detenerse sin commit ni push cuando ocurra una condicion de `stopConditions` o cuando:

- falten decisiones de producto que cambien cobro, legalidad o seguridad;
- se necesiten credenciales o acceso externo no disponible;
- la unica validacion posible implique una accion irreversible;
- el requerimiento no pueda completarse dentro de 90 minutos;
- ya se consumio una entrega en la ejecucion;
- se detecte trabajo concurrente.

El reporte debe indicar requerimiento, evidencia, trabajo intentado y decision necesaria. No marcarlo implementado.

El selector libera automaticamente el lock cuando el preflight devuelve `stop`. El agente sigue siendo responsable de liberarlo en cualquier salida posterior.

## Loop de mejora

Cuando todos los elementos de `queue` esten implementados:

1. Ejecutar primero cualquier REQ pendiente descubierto en `REQUIREMENTS.md` aunque todavia no figure en la cola inicial, salvo que el propio REQ declare accion humana, accion manual externa, que no es implementable por el agente autonomo, o `Cliente: nativo`.
2. Si no quedan pendientes, auditar un solo journey: adquisicion, onboarding, Home, nutricion, entrenamiento, progreso, retencion, facturacion, administracion o PWA.
3. Revisar codigo, pruebas, errores y requerimientos antes de proponer algo.
4. Si existe una brecha material no duplicada, agregar como maximo un REQ atomico con objetivo, dependencias, alcance, aceptacion y verificacion.
5. Hacer un commit documental y terminar. La siguiente ejecucion implementara el nuevo REQ.
6. Si no hay una brecha demostrable, terminar sin crear trabajo artificial.

## Presupuesto

- Una ejecucion por dia.
- Un requerimiento, commit y push por ejecucion.
- Cero llamadas pagadas externas.
- Maximo dos intentos de implementacion.
- Maximo 90 minutos.
- Preferir pruebas locales, mocks y documentacion primaria.
- No repetir analisis ya registrado en el commit anterior, `CONTEXT.md` o los archivos historicos bajo `docs/`.
