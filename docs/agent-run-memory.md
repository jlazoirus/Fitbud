# Bitácora de corridas de agentes (en el repo)

Bitácora compartida de todos los agentes (Mac y nube). **Se usa primero esta**; la local `/Users/jonathan/.fitbros/agent-run-memory.md` solo si este archivo no existe. **No es fuente de verdad.** Si contradice a Git/HEAD, `REQUIREMENTS.md`, `CONTEXT.md` o el código, la bitácora está equivocada. Reglas en `AGENTS.md` (sección «Memoria operativa entre corridas»).

Formato: una entrada por corrida, la más reciente al final. Incluye timestamp ISO, loop, herramienta, REQ o tarea, rama/commit/PR o bloqueo, acción manual pendiente y aprendizaje. Breve: es un registro, no un informe.

---

### 2026-11-17 · desarrollador · Claude Code (nube) · REQ-357
- Rama `claude/wonderful-cray-728djr`, commit `9e8b86d`, PR borrador #127 (CI en verde, sin fusionar).
- Manual: aplicar `supabase/notifications_subscription.sql` después de `whatsapp.sql`.

### 2026-11-17T19:34Z · desarrollador · Claude Code (nube) · REQ-396
- Selector: `--acquire` devuelve `branch_mismatch` fuera de `main`; siguiente REQ elegido con la lógica del selector.
- Rama `claude/zen-curie-bca68w`, commit `9b01cdd`, PR borrador #128 (CI en verde). Base `main` `459de2d`; #127 sin fusionar.
- PWA v258 (v257 la usa #127): el segundo PR que se fusione tendrá un conflicto trivial en `service-worker.js`.
- Verificación: E2E 426/426 con `--grep-invert "REQ-328: siguiente real|registro-extra"`; 118 checks node del release gate en verde.
- Aprendizaje: la suite E2E completa tarda ~25 min en el contenedor; lánzala en segundo plano.

### 2026-11-18 · operación · Claude Code (nube) · SQL de REQ-357
- Pedido por Jonathan. Antes: el CHECK de `notification_log` ya incluía `whatsapp` (`whatsapp.sql` aplicado).
- Aplicado `supabase/notifications_subscription.sql` (de la rama de #127) por la Management API, en una transacción. Después: el CHECK incluye `subscription`; `notification_log` conserva sus 142 filas.
- Pendiente detectado: `public.subscriptions` y `public.subscription_charges` no existen. `supabase/suscripciones.sql` (REQ-355) **no está aplicado**: sin él `/api/suscripcion` responde 503 y no hay suscripciones que avisen por correo.
- Aprendizaje: desde la nube, el proxy autentica `api.supabase.com/v1/projects/wtqnvtixvfapdbzcegdw/database/query`, así que el SQL se puede leer y aplicar sin el SQL Editor.

### 2026-11-18T13:35Z · operación · Claude Code (nube) · SQL de REQ-355 y regla de la bitácora
- Pedido por Jonathan. Dependencias verificadas: `subscription_plans`, `user_entitlements`, `billing_events`, `libro_reclamaciones` y `pgcrypto`.
- Aplicado `supabase/suscripciones.sql` en una transacción. Ahora existen `subscriptions` (RLS y una política de lectura propia) y `subscription_charges` (RLS sin políticas: solo service_role), con sus 8 índices.
- Regla nueva (Jonathan): la bitácora del repo va primero y la local solo si el archivo del repo no existe. El auditor puede anexar su entrada. Actualizados `AGENTS.md`, `AUDIT_AGENT.md`, `NATIVE_AGENT.md` y `.claude/agents/qa-auditor.md`.
- Pendiente: si la bitácora local del Mac tiene entradas que el repo no tiene, copiarlas aquí en la próxima corrida local.

### 2026-11-18T14:10Z · operación · Claude Code (nube) · conflicto de #127 (REQ-357) con main
- #128 se fusionó en `main` (`d96de21`, `f4a2642`) sin `6a0666b`, que se trae a esta rama por cherry-pick. Se integró `origin/main` en `claude/wonderful-cray-728djr` con un merge (sin rebase).
- `service-worker.js`: `CACHE_NAME` pasa a **v259**. `main` ya publicó v258 y REQ-357 cambia el shell, así que no puede volver a v257.
- `work/plan-weeks-{390,1280}.png`: capturas generadas por pruebas que se commitearon por error en ambos lados; se conserva la versión de `main`.
- Aprendizaje: `git add -A` tras correr E2E arrastra capturas de `work/`; revisar `git status` antes de commitear.

### 2026-11-18T15:40Z · desarrollador · Claude Code (nube) · REQ-397
- Pedido por Jonathan («Sigue con REQ-397»). Rama `claude/vigilant-franklin-yt13ej`, base `main` `f9e559c`; PR borrador.
- Comida vacía: «Nada registrado» + «Ver opciones»; botón al pie = «Registrar algo que comí» (`openExtraRegistration`); editor: «Extra (se suma al día)» / «En lugar de una comida del plan». PWA v260.
- Sin operación manual pendiente.
- Aprendizaje: en la nube hace falta `npm ci`; `registro-extra-visible.spec.js` escribe en `/Users/jonathan/.fitbros/qa-archive/req-330` (créala con `mkdir -p` para correrlo). El release gate incluye la suite E2E completa: lánzalo en segundo plano.

### 2026-11-19T00:15Z · operación · Claude Code (Mac) · REQ-357 fusionado (copiada de la bitácora local)
- PR #127 (REQ-357) fusionado por Jonathan en `f9e559c`. Gate sobre `e30733c`: 133/135; fallaban «rama main» (worktree desacoplado) y specs de alimentos que buscaban «Agregar comida / snack», renombrado por REQ-397 a «Registrar algo que comí». Sin commit.
- Pendiente de entonces: decidir si Recientes sigue como pestaña inicial del registro (`comidas-guardadas.spec.js` la esperaba).
- Aprendizaje: `work/*.png` (6 capturas) entraron a `main` con `d96de21` (REQ-396) y la suite las regenera.

### 2026-11-19T11:10Z · desarrollador · Claude Code (nube) · REQ-398
- Pedido por Jonathan («implementa el REQ-398»). Rama `claude/loving-volta-meuwnr`, base `main` `d1976bb`; PR borrador.
- Onboarding: `onboardingStepErrors()` devuelve todos los errores del paso con su campo; `showOnboardingErrors()` los pone bajo cada control (`aria-invalid`, `aria-describedby`), enfoca el primero y resume junto al botón (`#obErrorSummary`). Sin toast de validación. PWA v261.
- Sin operación manual pendiente.
- Aprendizaje: `onboarding-essential.spec.js` escribe capturas en `/Users/jonathan/.fitbros/qa-archive/req-389` (créala con `mkdir -p` en la nube).

### 2026-11-19T15:45Z · desarrollador · Claude Code (nube) · REQ-399
- Pedido por Jonathan («implementa el REQ-399»). Rama `claude/blissful-tesla-0w13b8` (sobre REQ-398 `50f510c`); PR borrador.
- Acceso: `authFormErrors()` + `showAuthFieldErrors()` (patrón REQ-398) en entrar, registrarse, «Olvidé mi contraseña», código de invitación y nueva contraseña; formato del correo validado; contraseña sin placeholder. `#auOut` solo para respuestas del servidor. PWA v262.
- Sin operación manual pendiente.
- Aprendizaje: `next-exercise.spec.js` escribe en `/Users/jonathan/.fitbros/qa-archive/req-328` (créala con `mkdir -p` en la nube, como req-330 y req-389). El campo inválido con foco muestra el borde lima del foco, no el rojo; el mensaje rojo debajo basta, pero sería una mejora común a onboarding y acceso.

### 2026-11-20T10:10Z · desarrollador · Claude Code (nube) · REQ-400
- Pedido por Jonathan («Implementan req 400»). Rama `claude/keen-albattani-fov2ft`, base `main` `112d85c`; PR borrador.
- Entreno sin RPE/RIR/«bloques»: `plainEffortText()` traduce al pintar (datos guardados y catálogo en Supabase intactos); «Ejercicios hechos X/Y» una vez (`workoutStatusHtml(...,{count:false})`); macros del onboarding sin abreviar; «Correr · series rápidas»; tabla de peso con «Semana N · Meta: … kg» en móvil; «Pausar animación». PWA v263.
- Sin operación manual pendiente.
- Aprendizaje: `exercise-catalog.js` se replica en `supabase/exercises.sql` (validado por `validate-exercises.mjs`); para cambiar solo el texto visible conviene traducir al pintar en vez de regenerar el seed.

### 2026-11-20T15:20Z · desarrollador · Claude Code (nube) · REQ-401
- Pedido por Jonathan («401»). Rama `claude/keen-albattani-fov2ft` reiniciada desde `main` `e7bcf37` (REQ-400 fusionado en #133); PR borrador.
- Tienda: «Iniciar sesión» → `/app/` en `headerHtml()` (`tienda/layout.js`); a ≤360 px se oculta la palabra del logo para que quepa en una línea. Sin cambio de PWA (la tienda no es shell).
- Sin operación manual pendiente.
- Aprendizaje: el release gate corta la suite E2E a los 15 min (`E2E_TIMEOUT_MS`, por defecto 900000); en la nube la suite tarda ~25 min, así que hay que subirlo (`E2E_TIMEOUT_MS=1800000`) o correr el resto aparte. Las E2E reescriben `work/plan-*.png`: no los incluyas en el commit.

### 2026-11-19..21 · operación · Claude Code (Mac, sesión lateral) · REQ-255 WhatsApp (copiada de la bitácora local)
- Número y cuenta de WhatsApp Business registrados; secretos en Vercel (los pegó Jonathan), webhook verificado y suscrito, app de Meta publicada. Commits `df9aa21`, `758d45f`, `51b606d`, `cac7952`, `fe09247`, `2f5e073`, `bd0d1cc`, `cc7eabd`, `bd99bf9`, `63f5c7a`, `112d85c`, `105e8e5`.
- Error 10 de Meta en las respuestas: el usuario del sistema necesitaba la cuenta de mensajes asignada (con OK de Jonathan). Plantilla `recordatorio_diario` aprobada como Utility el 20-nov; REQ-255 activo.
- La noche del 20 no salió WhatsApp: el journey eligió `comeback`, correcto por diseño. Pendiente de entonces: confirmar el primer aviso `day`/`rescue`.

### 2026-11-23T10:30Z · desarrollador · Claude Code (nube) · REQ-402
- Pedido por Jonathan («go con 401» → confirmó REQ-402; 401 ya estaba en `main` por #134). Rama `claude/keen-albattani-fov2ft` desde `main` `392c42a`; PR borrador.
- Perfil sin modal: `cardioNudgeCardHtml()` en Perfil › Entrenamiento, mismo `UI.cardioNudgeDismissed`; «Listo» guarda sin re-renderizar (`saveCardioLightEnabled(true,{keepForm:true})`). PWA v264.
- Sin operación manual pendiente.
- Aprendizaje: el panel Entrenamiento de Perfil ya mide ~1485 px de los 1500 que permite `perfil.spec.js`; cualquier bloque nuevo ahí rompe ese límite.

### 2026-11-24T16:30Z · desarrollador · Claude Code (nube) · REQ-404
- Pedido por Jonathan («continúa con el siguiente»; REQ-403 ya estaba implementado). Rama `claude/keen-albattani-fov2ft` con `main` `4517ba3` (REQ-402, #135) fusionado; PR borrador.
- Primeros días: `prefs.nutritionIntake` al primer onboarding; sin menú, sin preparación automática ni «Sugerirme un menú»; tarjeta en Nutrición («Día N de 3», 3/5/7 días, «Prefiero recibir un menú ya»); Hoy y Nutrición sin metas ni «restantes». «Ver mi resumen» deja `review` y un paso mínimo que REQ-405 completa. Evento `nutrition_intake` agregado a `api/analytics.js`. PWA v265.
- Sin operación manual pendiente (el evento nuevo entra con el deploy de `api/analytics.js`; no hay SQL).
- Aprendizaje: el mock de `profiles` no guarda los upsert, así que una recarga tras el onboarding vuelve a pedirlo; la persistencia se prueba arrancando con `nutritionIntake` sembrado. `autoDismissNudges()` ahora acepta el aviso de los primeros días.

### 2026-11-24T16:27Z · sesión interactiva · Claude Code (nube) · REQ-415..421
- Pedido por Jonathan: copiar la UX y simplicidad de la app del alumno de la demo de CEO App (`demo.modoceofitness.com`). Rama `claude/laughing-feynman-h701v5` desde `main` `4517ba3`; PR borrador. Sin lock (no es corrida del loop).
- Análisis en `docs/competitive/2026-11-24-modo-ceo/README.md` y serie REQ-415..421. Implementados REQ-415 («Plan de hoy») y REQ-416 («Esta semana»); REQ-417..421 quedan pendientes. PWA v265.
- Sin operación manual pendiente.
- Aprendizaje: la demo solo abre la app del alumno dentro de su portada (`/?abrir=cliente`, el iframe exige `window.parent.__ceoDemo`); WebFetch ve solo la portada, hace falta Chromium. `REQUIREMENTS.md` y `CONTEXT.md` quedaron casi en su tope de palabras (15000/2500): compactar REQ implementados al agregar otros.

### 2026-11-24T16:43Z · sesión interactiva · Claude Code (nube) · REQ-422/423
- Pedido por Jonathan en la misma sesión: ventana emergente de notificaciones y Perfil en un botón arriba a la derecha para liberar el menú inferior. Misma rama y PR #137.
- Barra superior (`appTopBarHtml()`) con campana de Avisos (`openNotices()`) y la inicial que abre Perfil; menú inferior con cuatro pestañas. Specs que abrían Perfil desde el menú ahora usan `#profileBtn`.
- Sin operación manual pendiente.
- Aprendizaje: `next-exercise.spec.js`, `registro-extra-visible.spec.js` y `profile-questions.spec.js` escriben en `/Users/jonathan/.fitbros/qa-archive/`; en la nube fallan con ENOENT salvo que se cree esa carpeta. `semana-rapida.spec.js` mide tiempos: no correr dos suites a la vez.

### 2026-11-25 · sesión interactiva · Codex · REQ-405
- Selector: `implement`, lock local, base `5fd1a53`. «Así comes» resume días completos y guarda solo las sugerencias confirmadas al preparar el menú.
- Verificación: 11 E2E de primeros días, validadores de análisis, dominio y hábitos, subida de caché PWA y chequeo de diff. El gate completo conserva fallos de entorno Windows en pruebas ajenas al flujo.
- Sin operación manual de datos. El uso de los cambios aceptados en el primer menú corresponde a REQ-406.

### 2026-11-27T03:55Z · desarrollador (pedido directo) · Claude Code (Mac) · REQ-417
- Pedido por Jonathan («sigue con REQ-417»). Lock local `claude-code-req-417` (el de `codex-press-415` estaba vencido). Base `main` `6861561`; un commit directo en `main`, publicado el 2026-12-02 tras su OK.
- Fuerza en modo foco: una serie por pantalla con valores precargados y un «Registrar serie»; descanso a pantalla completa con «Sigue» y «Editar la serie anterior»; chips Técnica/Sustituir/Molestia; esfuerzo opcional. Mismo `workoutExecution`. PWA v268.
- Verificación: gate 136/136 sobre el commit, 463 E2E (3 workers, ~9 min). Antes, `perfil.spec.js` REQ-108 falló una vez bajo carga y pasó aislado 2/2.
- Sin operación manual pendiente.
- Aprendizajes: la suite regenera `work/*.png`: archivarlas y restaurarlas antes de `check-publish`. `check-publish` exige árbol limpio también de no versionados (`.claude/skills/ux-heuristics/` se apartó y se devolvió). `CONTEXT.md` está en su tope de 2500 palabras. Specs de entreno: `registerRemainingSets()` y `registerAllStrength()` en `helpers.js`.

### 2026-12-03T06:22Z · sesión interactiva · Claude Code (nube) · REQ-417 (duplicado)
- Pedido por Jonathan («sigue», luego «termina y merge»). Implementé REQ-417 en `claude/laughing-feynman-h701v5` (#139) a la vez que otra sesión lo fusionaba en `main` (`fbcf932`, más completo: descanso sobre las pestañas, chip «Molestia», funciones puras en `workout-player.js`).
- Al integrar `main` se conservó su REQ-417 en todos los archivos; #139 solo deja esta entrada. Sin cambios de la app.
- Sin operación manual pendiente.
- Aprendizaje: antes de empezar un REQ, volver a leer su estado en `origin/main` y el lock; en la nube no hay `.git/fitbros-agent-loop.lock` compartido con otras sesiones, así que dos agentes pueden tomar el mismo REQ.

### 2026-12-03T06:25Z · desarrollador (pedido directo) · Claude Code (Mac) · REQ-418
- Pedido por Jonathan («go», tras publicar REQ-417). El selector se detiene por `?? .claude/skills/ux-heuristics/` (`dirty_worktree`): lock local `claude-code-req-418` tomado a mano. Base `main` `fbcf932`, al día con `6ec3974` (#139, solo bitácora) antes del commit; un commit directo en `main`.
- Vista previa por bloques numerados con miniatura, dosis y «La última vez»; «Iniciar entreno» fijo como única acción lima; volver al plan, cambiar, editar, adaptar, registrar otra actividad y personalizar en «···» (`openWorkoutMore()`). PWA v269.
- Sin operación manual pendiente.
- Aprendizajes: las acciones secundarias del entreno ya no están en `#app`: en specs usar `workoutMore(page, "<opción>")` de `helpers.js`. La sección «Vista previa de ejercicios» solo queda para sesiones sin fuerza; las filas `.wk-ex` llevan `data-exercise`.

### 2026-12-03T06:52Z · desarrollador (pedido directo) · Claude Code (Mac) · REQ-419
- Pedido por Jonathan («avanza con tantos requerimientos como puedas»). Lock local `claude-code-req-419` (el selector sigue deteniéndose por la carpeta sin versionar). Base `main` `db4f92a`; un commit directo en `main`.
- Comida como tarjeta: plato con «gramos · kcal», «Cambiar» por línea vía el editor de ingredientes (REQ-271), P/C/G y un solo «Registrar»; otra opción, volver al plan, ordenar y saltar en «···». PWA v270.
- Sin operación manual pendiente.
- Aprendizaje: en zsh una lista de specs en variable necesita `${=FILES}` para separarse en argumentos. El botón de la comida ya no usa `.chk` (tiene estilo de círculo); en specs, `.meal-log`.

### 2026-12-03T07:09Z · desarrollador (pedido directo) · Claude Code (Mac) · REQ-419 publicado y REQ-420
- REQ-419 (`bee7d9b`) quedó publicado por el push de otra sesión que trabajaba en esta misma carpeta (`bde7f14`, decisiones de la migración nativa) mientras corría su gate; el gate terminó en verde (136/136, 472 E2E).
- REQ-420: Progreso abre con una métrica a la vez (peso / % grasa), Inicio/Actual/Cambio/Registros y registros con diferencia; sin registros, una sola invitación. PWA v271. Lock local `claude-code-req-420`. Sin operación manual pendiente.
- Aprendizaje: para sembrar pesos en specs usar `setWeightEntry()` tras abrir Progreso; escribir `S.weights` a mano se pierde con `pullWeights()`. Con otra sesión en la misma carpeta, revisar `git log` antes de publicar: puede subir commits locales ajenos.

### 2026-12-03T13:52Z · desarrollador (pedido directo) · Claude Code (Mac) · REQ-421
- Pedido por Jonathan («continúa todo lo que puedas»). REQ-420 se publicó (`2fd3cf6`) con su OK mientras otra sesión tenía cambios preparados en la carpeta. Luego un agente nativo pasó el checkout principal a `native/NAT-72-device-smoke`, así que REQ-421 se hizo en un worktree propio de `main` (puerto 8973) con el lock compartido del repo.
- Perfil con resumen arriba (nombre, ciclo, semana, cumplimiento, racha) y el estado de cada sección en una línea, sin precios. PWA v272. Sin operación manual pendiente. Con REQ-421 queda completa la serie REQ-415..423.
- Aprendizaje: con agentes nativos en el checkout principal, trabajar los REQ web en un worktree de `main` evita pisarse; `agent-next-requirement.mjs` no corre ahí (`.git` es un archivo), el lock se escribe en el `.git` del repo principal.

### 2026-12-03T14:09Z · desarrollador (pedido directo) · Claude Code (Mac) · REQ-421 publicado y REQ-406
- REQ-421 publicado (`08c5923`, gate 136/136, 479 E2E) desde el worktree de `main`. Serie REQ-415..423 completa.
- REQ-406: el primer menú tras «Tus primeros días» repite lo registrado (modo `intake` en `learnHabitualMeals()`), con los cambios aceptados encima; luego vuelve REQ-360 (`nutritionIntake.firstMenuAt`). Lógica en el módulo compartido `js/nutrition-domain.js`. PWA v273. Sin operación manual pendiente.
- Aprendizaje: en E2E de hábitos hace falta sembrar `dishes`/`dish_ingredients` (el mock los trae vacíos) y `window.aiAvailable=()=>false` para el motor local; el patrón está en `comidas-habituales.spec.js`.

### 2026-12-03T14:33Z · desarrollador (pedido directo) · Claude Code (Mac) · REQ-406 publicado y REQ-407
- REQ-406 publicado (`546ab0e`, gate 136/136; 484 E2E + `campana-origen` inestable ajeno).
- REQ-407: las comidas propias repetidas entran al menú como comida fija de su franja, con porción ajustada (líneas escaladas o ×0,5–1,5). Corregido el historial del periodo, que mandaba en 0 las líneas por gramos (unidad «100g»). PWA v274. Sin operación manual pendiente.
- Aprendizaje: en specs, tras un guardado de `prefs` esperar al estado en la página (`expect.poll` sobre `page.evaluate`), no a la petición del mock: el perfil en memoria cambia al llegar la respuesta.

### 2026-12-03T14:53Z · desarrollador (pedido directo) · Claude Code (Mac) · REQ-407 publicado y REQ-408
- REQ-407 publicado (`83ef8c7`, gate 136/136; 487 E2E + `dia-sin-subir` inestable, verde aislado 8/8). Serie REQ-404..407 completa.
- REQ-408: solo la semana 1 del plan de entreno consulta al coach; las semanas 2 a N repiten la rutina de fuerza con la dosis de su fase y `validatePlan()` rechaza cambios. PWA v275. Sin operación manual pendiente.
- Aprendizaje: el mock de `/api/claude` no arma planes de entreno; en specs interceptar la ruta y responder desde el «Contexto estructurado» del pedido. La acción viaja en `payload.quota.action`. Activar un plan usa una RPC que el mock no simula.

### 2026-12-03T15:13Z · desarrollador (pedido directo) · Claude Code (Mac) · REQ-408 publicado y REQ-409
- REQ-408 publicado (`cbd45b9`, gate 136/136, 490 E2E).
- REQ-409: carga y repeticiones sugeridas para hoy (`progressionSuggestion()` en `workout-player.js`), precargadas y visibles como «Hoy» en el reproductor y la vista previa. PWA v276. Sin operación manual pendiente.
- Aprendizaje: los historiales sembrados en specs suelen no traer `variation`; tratar vacío como «standard» para no perder la referencia.

### 2026-12-03T22:06Z · migración nativa (pedido directo) · Claude Code (nube) · NAT-73 cerrada
- Pedido por Jonathan («termina NAT-73 y dale merge»). El código ya estaba en `main` (#126, fusionado el 25-nov); faltaban las comprobaciones. Rama `claude/beautiful-meitner-xy13i8` desde `main` `12b73a0`; NAT-72 la lleva otra sesión (#140) y no se tocó.
- Expo Doctor 20/20 tras fijar 17 parches de SDK 58 con versión exacta (expo 58.1.1, misma RN 0.88.1). Manifiesto combinado de Android verificado: los 35 bloqueados no aparecen; se bloqueó `SYSTEM_ALERT_WINDOW` (plantilla de prebuild). Quedan INTERNET, ACCESS_NETWORK_STATE, ACCESS_WIFI_STATE y el permiso interno de AndroidX.
- Sin operación manual pendiente. Hallazgos anotados en ADR-001: texto de red local de `expo-dev-launcher` en inglés en iOS (NAT-80/63) y `expo-system-ui` para `userInterfaceStyle` en Android (NAT-22).
- Aprendizaje: en la nube, Maven Central responde 429 a Gradle (también tras redirecciones del Plugin Portal). Pasar `-I` con un script que anteponga el espejo `maven-central.storage-download.googleapis.com` y vuelva a declarar `gradlePluginPortal()` en `pluginManagement`. `expo install --fix` escribe rangos `~`: fijar versiones a mano.

### 2026-12-04T15:00Z · desarrollador · Claude Code (nube) · REQ-410
- Pedido por Jonathan («go» tras cerrar #138 como duplicado de REQ-406). Rama `claude/keen-albattani-fov2ft` reiniciada desde `main` `deac50a`; PR borrador.
- Ciclo nuevo: `carriedStrengthRoutine()` conserva la rutina de fuerza del plan anterior (compatibles en su orden, el resto por el mismo músculo), sin coach; `weeklyRoutine` pasa al ciclo nuevo; aviso en Entreno con «Cambiar ejercicios». PWA v277.
- Sin operación manual pendiente.
- Aprendizaje: el mock de `plan_versions` es con memoria, así que un plan del ciclo 1 se siembra en la página con `ensurePlanVersion({cycleNumber:1,...})` antes de «Empezar de nuevo». El ciclo nuevo sin periodo de registro consulta al coach para el menú (`diet_week`), no para el entreno.

### 2026-12-04T13:30Z · desarrollador · Claude Code (nube) · fix de test
- Pedido por Jonathan («fix the test»). Sin REQ; rama `claude/keen-albattani-fov2ft` desde `main` `f81e519`; PR borrador.
- `tests/e2e/carga-sugerida.spec.js` fallaba según el día: la sesión de hoy cambia con el día de la semana (lunes banca, miércoles a viernes sin fuerza, sábado sentadilla). Se fija el reloj a un lunes con `page.clock.setFixedTime`.
- Sin operación manual pendiente.
- Aprendizaje: un spec que lee «el primer ejercicio de hoy» debe fijar la fecha.

### 2026-12-03T14:30Z · nativo · Claude Code (Mac) · NAT-72
- Pedido por Jonathan tras registrar las decisiones D-1..D-11. Reclamo `2193b37` en `main` (`claude-mac-20261203`); trabajo en `native/NAT-72-device-smoke`, PR #140.
- `native-smoke.yml`: APK release x86_64 en emulador API 35 con Maestro; corrida 47120423948 verde con `bienvenida.png`. La rama de prueba (#141, sin `training-plan.js`) falla en el job de Android (la bienvenida no aparece) y en los tests de `src/core`. iOS solo a mano, aún sin correr.
- Pendiente manual: cerrar NAT-21 con evidencia de iOS (lanzar el workflow con `ios` tras fusionar) y la de Android de esta corrida.
- Aprendizaje: Maestro 2.12 guarda `takeScreenshot` dentro de `--test-output-dir`; el script del emulator-runner corre cada línea por separado, así que los `cd` no se heredan.

### 2026-12-04T18:39:55Z · documentación · Codex · índice unificado del backlog
- Corte `main` `8ce36c6`; inventario documental sin selector de trabajo ni lock. Un commit en `docs/backlog-index` para revisión.
- Verificación: tres self-tests, `native-next-task.mjs --validate` y cruce de 499 IDs. REQ-411 a REQ-414 siguen pendientes al corte.
- Seguimiento humano: NAT-H10 espera el cierre formal tras NAT-71. El orden de envío y cierre de NAT-H12 difiere entre D-8 y el backlog.

### 2026-12-04T19:30Z · nativo · Claude Code (Mac) · NAT-21 cerrada
- Pedido por Jonathan («Sí, ciérrala») tras fusionar NAT-72 (#140, `8ce36c6`). Commit directo en `main` desde un worktree limpio.
- Evidencia: Android corrida 47226668399 e iOS corrida 47398186328 (`workflow_dispatch`, `ios`), ambas con `bienvenida.png` y Maestro sin fallos.
- Sin operación manual pendiente. Desbloquea parte de NAT-23/24 (siguen otras dependencias).
- Aprendizaje: los runners macOS arm64 de GitHub pueden no asignarse (cancelado a los 15 min sin pasos); relanzar con `gh run rerun --failed`.

### 2026-12-04T20:30Z · nativo · Claude Code (Mac) · NAT-78
- Pedido por Jonathan («continua») tras cerrar NAT-21. Reclamo `4111ad3` en `main` (`claude-mac-20261204`); ampliación documental de `paths` en `e61173e` (workflow de arranque y `device-smoke.md`). Rama `native/NAT-78-env-config`.
- `app.config.ts` exige `EXPO_PUBLIC_API_BASE_URL` (origen https, loopback http solo en desarrollo, `https://evolvapp.club` en `production`); `eas.json` la fija en `production`; `src/config/env.ts` y `remote-config.ts` con pruebas. `npx expo config` verificado en los tres casos.
- Pendiente manual: crear `EXPO_PUBLIC_API_BASE_URL` en las variables de EAS de `development` y `preview` antes del primer build de esos perfiles (NAT-H11 definirá el origen de pruebas).
- Aprendizaje: el cargador de `app.config.ts` no resuelve imports de TS sin extensión; con `.ts` exige `allowImportingTsExtensions`. Las reglas viven en el propio `app.config.ts`.

### 2026-12-04T20:30Z · nativo · Claude Code (Mac) · NAT-22
- Pedido desde la sesión de coordinación de la migración. Reclamo `9a66dc5` en `main` (`claude-mac-nat22`); trabajo en `native/NAT-22-design-system`.
- `native/src/ui`: tokens derivados de `:root` de `app/index.html` (una prueba los compara con la web), Unbounded 700/800 y Manrope 400–800 (OFL) cargadas con `expo-font` en `UIProvider`, y `Screen`, `ScreenHeader`, `Text`, `Button`, `Card`, `Sheet`, `ListRow`, `Field`, `PasswordField`, `MacroRing`, `MacroMeter`, `ProgressBar`, `Toast`, `Chip`, `EmptyState`, `Icon` y `BrandMark`. Catálogo en `/dev` (solo `__DEV__` o `EXPO_PUBLIC_DEV_CATALOG=1`). 15 snapshots y pruebas de AA, 44 pt y áreas seguras.
- Decisiones: el texto de error usa `#f87171` porque `--bad` da 4,43:1 sobre `surface2`; `expo-system-ui` sí hace falta (anotado en ADR-001), va en una tarea `native-config`. Sin hápticos: `VIBRATE` sigue bloqueado.
- Pendiente manual: `UIProvider` en `app/_layout.tsx` (NAT-25); capturas del catálogo en iOS/Android cuando el flujo de Maestro pueda abrir `/dev` (este Mac no tiene Xcode ni emulador). Verificado en el build web exportado.
- Aprendizaje: en RN 0.88 `StyleSheet.absoluteFillObject` ya no existe (usar `absoluteFill` o el objeto explícito), y el relleno de `SafeAreaView` es nativo: en Jest se prueba la prop `edges`, no el estilo.

### 2026-12-04T20:30Z · nativo · Claude Code (Mac) · NAT-06
- Lanzado desde otra sesión de Claude Code. Reclamo `c561423` en `main` (`claude-mac-nat06`); el lock del desarrollador estaba vencido (REQ-410, PID muerto, worktree borrado). Rama `native/NAT-06-sync-queue`.
- `js/sync-queue.js` (`FITBUD_SYNC_QUEUE`): cola `fitbud_syncq_v1`, metadatos, `drain`, `pushDay`/`pullDay`/`pullAllDays`/`pushWeight`/`pullWeights` sobre los puertos `storage` y `remote`. La web conserva adaptadores (localStorage, supabase-js, `S`, badge y modal); SW v278. Puente nativo con fachada tipada y prueba con storage asíncrono.
- Alcance ampliado en `5986bd0`: `validate-sync-safe-merge.mjs` (REQ-280) extraía funciones de `app/index.html`; ahora prueba el módulo con las mismas aserciones.
- Verificación: `validate-sync-queue.mjs` (síncrono y asíncrono), release gate con `E2E_PORT=8941` (8923 lo ocupaba otro checkout) y `native` typecheck/lint/test. `home-optional-menu.spec.js` falla igual en `main` (espera «Torso A», hoy toca «Pierna A»: depende del día).
- Sin operación manual pendiente. Desbloquea NAT-74 (simulación de dos clientes) junto a NAT-24.
- Aprendizaje: un storage síncrono que el motor recorre con generadores mantiene síncronas las operaciones de cola en la web (E2E llaman `enqueueMutation`/`_getSyncQ` sin `await`); AsyncStorage recibe promesas del mismo código. `--claim` ya hace su propio commit; el gate corta la suite E2E a los 15 min (`E2E_TIMEOUT_MS`), así que en un Mac cargado conviene subirlo.

### 2026-12-20T17:00Z · desarrollador (pedido directo) · Claude Code (nube) · REQ-424
- Pedido directo de Jonathan con captura de Hoy: quitar «Pregúntale a tu coach» y llevar la conversación a una pestaña «Coach». Sin selector ni lock: sesión en la nube sobre la rama `claude/clever-hamilton-4db6ip` (no `main`), un commit.
- `renderCoachView()` en `app/index.html`; quinta pestaña; `renderCoach()` solo repinta Coach o el modo conversación; `scrollCoachToBottom()` no mueve otras pantallas; aviso «Tu coach respondió» si la respuesta llega fuera. Bienvenida, «Escribir otra pregunta» y la conversación de rutina de Entreno llevan a Coach. SW v280.
- Verificación: `coach-pestana.spec.js` (nuevo), `navegacion`, `home`, `coach-welcome`, `coach-rutina`; detector impeccable limpio. `home-optional-menu.spec.js` sigue fallando igual sin estos cambios (depende del día).
- Pendiente: merge a `main`. Las skills del repo (impeccable, ux-heuristics, evolv-redes) ya vienen en `.claude/skills`; no hubo nada que instalar.

### 2026-12-21T10:00Z · desarrollador (pedido directo) · Claude Code (nube) · REQ-425
- Pedido directo de Jonathan: implementar REQ-425 y REQ-426, un commit y un push cada uno, en la rama de sesión `claude/clever-hamilton-4db6ip` (sin lock: no es `main`).
- `restartNudgeCard()` con una sola acción lima «Entrenar hoy» (`restartNudgeTrainToday()`, `nextTrainingDay()`); reinicio y «Ahora no» como enlaces. SW v281.
- Verificación: `ciclo-nuevo.spec.js` (nuevos casos a 320/390/1280, «Ahora no», reinicio y pausa de seguridad), `home`, `avisos`, `plan-weeks`, `racha`, `rutina-plan-nuevo`; detector impeccable limpio.
- Aprendizaje: con la pausa de seguridad, Hoy puede priorizar otro mensaje; el aviso sigue en Avisos.

### 2026-12-21T10:40Z · desarrollador (pedido directo) · Claude Code (nube) · REQ-426
- Segundo commit del pedido (REQ-425 fue `5890a24`). «Eliminar registro» en «···» de una comida registrada, con confirmación, «Eliminar y no la haré hoy» y «Deshacer» en el aviso (`toast()` admite `action`). `revertMealState()` sale de `revertMeal()` sin cambiar su comportamiento. SW v282.
- Verificación: `comida-tarjeta.spec.js` (2 casos nuevos), `nutricion`, `hoy-semana`, `sustitucion`, `textos`; detector impeccable y `validate-css-tokens` limpios.
- Aprendizaje: `registro-extra-visible.spec.js` escribe en `/Users/jonathan/.fitbros/qa-archive/req-330` y falla fuera del Mac (ENOENT), no por la app.

### 2026-12-24T14:00Z · nativo · Claude Code (Mac) · NAT-23
- Pedido de Jonathan: continuar la migración. Reclamo `220c483` en `main` (`claude-mac-nat23`); trabajo en `native/NAT-23-auth-sesion`.
- `native/src/data/session`: `SessionController` (sin React, dependencias inyectadas), almacén SQLCipher con clave en SecureStore, enlaces de correo y registro `userData`. Rutas `/iniciar-sesion`, `/olvide-contrasena`, `/crear-contrasena` y `/sin-cuenta`.
- Decisiones: la base de sesión es una por teléfono (antes de entrar no hay `user_id`) y se destruye al salir; las de datos por usuario son de NAT-24, que debe llamar a `userData.register({ flush, purge })` al cargar el módulo. `evolv://` solo acepta códigos PKCE, nunca tokens. Un enlace no reemplaza una sesión abierta.
- Para NAT-25: subir `UIProvider` y `SessionProvider` a `app/_layout.tsx`, reemplazar «Ya iniciaste sesión» de `AuthGate` por la redirección y enlazar la bienvenida con `/iniciar-sesion`; hoy nada lleva al acceso.
- Pendiente manual (NAT-H11): autorizar `evolv://**` en Supabase Auth. Sin eso el correo de recuperación pedido desde la app abre la web con un código que ahí no sirve. Falta la prueba con cuenta QA real.
- Aprendizaje: `auth.getClaims()` no funciona en la app (`crypto.subtle` solo resume SHA-256); usar `getUser()`. Al desmontar y montar la pila de `(auth)`, expo-router elige otra ruta si falta `unstable_settings.initialRouteName`.

### 2026-12-24T14:00Z · desarrollador (pedido directo) · Claude Code (Mac) · REQ-411
- Pedido directo de Jonathan: implementar la serie REQ-411..414, un commit por REQ, en `main` con lock. Antes: PR #150 fusionado y `main` local alineado (el commit local paralelo de REQ-410 quedó en `respaldo/req-410-local`).
- «Ya sabemos cómo comes» en Nutrición; `nutritionIntake.source:"history"` no activa el periodo. SW v283.
- Aprendizaje: `render` crea días vacíos en `S.days`; para probar que el menú no cambió hay que comparar solo comidas con `ovr` o `done`.

### 2026-12-24T15:00Z · desarrollador (pedido directo) · Claude Code (Mac) · REQ-412
- El menú repite lo que se cumple y pausa por franja lo que se salta o reemplaza. SW v284, `COACH_PROMPT_VERSION=17`.
- Aprendizaje: reemplazar una comida del menú aplicado borraba qué se había sugerido; ahora queda en `ovr.suggested`. Cualquier ruta nueva que escriba `userSet:true` debe pasar por `keepSuggestedMeal()`.

### 2026-12-24T16:00Z · desarrollador (pedido directo) · Claude Code (Mac) · REQ-413
- Mejoras de comida en el check-in semanal; `prefs.mealImprovements` y `prefs.mealSlotIds`. SW v285.
- Aprendizaje: las franjas salían solo de `mealCount`, así que no se podía quitar la cena; usar `mealSlotTemplate(prefs)`. Los días futuros quedan anclados a su `planVersionId`: un cambio de franjas exige soltarlo.

### 2026-12-24T17:00Z · desarrollador (pedido directo) · Claude Code (Mac) · REQ-414
- Ajustes de rutina según lo cumplido, en el check-in y en el aviso del plan nuevo; `prefs.trainingImprovements`. SW v286. Cierra la serie REQ-410..414.
- Aprendizaje: en los E2E, `profiles` no guarda estado por sí solo; añadir la ruta de `coach-rutina.spec.js`. Con 5 días elegidos en Perfil puede haber 4 sesiones previstas.

### 2026-12-28T04:30Z · desarrollador (pedido directo) · Claude Code (nube) · REQ-427
- Jonathan: REQ-426 (eliminar solo el registro) no tenía sentido; eliminar debe vaciar la comida para registrar otra. REQ-427 lo reemplaza en un commit, en la rama de sesión.
- «Eliminar comida» guarda un `ovr` vacío con `userSet`+`cleared`: `mealValue()` lo trata como hueco sin contenido («Nada registrado») sin tocar `js/day-model.js`, y `userSet` evita que la regeneración semanal lo rellene. «Eliminar y registrar lo que comí» abre `openFoodRegistration()` sobre ese hueco (reemplaza el `ovr`). SW v287.
- Verificación: `comida-tarjeta.spec.js` (2 casos nuevos), recorrido eliminar → registrar avena en el hueco, `nutricion`, `hoy-semana`, `sustitucion`, `textos`, `home`, `nutricion-continuidad`, `comidas-habituales`; detector impeccable limpio.

### 2026-12-29T12:00Z · desarrollador (pedido directo) · Claude Code (nube) · REQ-428
- Jonathan revisó capturas del menú «···» (hasta 9 botones) y eligió qué queda: Otra opción, Editar, No me gusta este plato y Eliminar comida. Salen Volver al plan, Copiar a otro día, Saltar y Subir/Bajar. Commit en la rama de sesión; sin PR hasta que lo apruebe.
- Eliminar pasa a un toque con «Deshacer» en el aviso (sin ventana). «Deshacer cambio» de una sustitución también pasa al aviso (`toast()` con `action`). SW v288.
- Verificación: suite E2E completa (520 ok; fallan `next-exercise:13`, `perfil:14` igual en `main`, y `registro-extra-visible` por la ruta del Mac) y checks no-E2E del gate OK; detector impeccable limpio.
- Aprendizaje: mostrar capturas del estado actual antes de rediseñar evitó implementar una propuesta que no era la que se quería.

### 2026-12-29T16:00Z · desarrollador (pedido directo) · Claude Code (nube) · REQ-429
- Pedido directo de Jonathan en tres partes (REQ-429 tus comidas primero, REQ-430 platos simples, REQ-431 chat de gustos), un commit por REQ en la rama de sesión `claude/stoic-gauss-16h6ai`; sin PR.
- Una comida registrada una vez ya se sugiere en su tipo de comida; los extras guardan `slot_id`. SW v289, `COACH_PROMPT_VERSION=18`.
- Aprendizaje: en los E2E, `habitualBySlotForPrefs` ahora depende de la fecha y de lo ya usado; para simular historial, reemplazar `knownMealsFromLog`. Los checks no-E2E del gate corren en 40 s con `xargs -P4`.
- Verificación: suite E2E completa. Fallan, igual que en `main`, `next-exercise:13` y `registro-extra-visible` (ruta del Mac) y `perfil:14`. `progreso-metrica` falló con la máquina cargada y pasa sola (4/4). Checks no-E2E del gate y detector impeccable OK.

### 2026-12-29T18:00Z · desarrollador (pedido directo) · Claude Code (nube) · REQ-430
- Segunda parte del pedido (REQ-429 fue la primera). Platos cotidianos primero. SW v290, `COACH_PROMPT_VERSION=19`. Checks no-E2E del gate y specs de nutrición OK; la suite completa se corre al cerrar REQ-431.
- Aprendizaje: `attemptContractComplement()` elige platos con su propia lista; un filtro nuevo del catálogo debe aplicarse también ahí.

### 2026-12-29T19:30Z · desarrollador (pedido directo) · Claude Code (nube) · REQ-431
- Tercera y última parte del pedido. Charla inicial guiada por reglas, sin llamadas pagadas. SW v291, `COACH_PROMPT_VERSION=20`. Rama `claude/stoic-gauss-16h6ai`, sin PR.
- Verificación: suite E2E completa 543 OK / 14 con falla. `next-exercise:13` y `registro-extra-visible` escriben en una ruta del Mac: con la ruta corregida pasan 12/12. `perfil:14` falla igual en `main`. `progreso-metrica:77` agotó el tiempo en la suite completa y pasa sola. 124 checks no-E2E del gate OK.
- Aprendizaje: `completePrefs()` marca `foodChat` como visto; una spec que pruebe el primer registro real debe quitarlo.

### 2026-12-31T15:00Z · desarrollador (pedido directo) · Claude Code (nube) · REQ-432
- Las 12 specs con ruta del Mac usan `qaArchive()`; Perfil mide sin el aviso temporal. 12 specs afectadas: 73 OK / 2 con falla, ambas de `progreso-metrica` por un error real de la app (REQ-433).
- Aprendizaje: una spec nueva que guarde capturas o medidas usa `qaArchive("req-NN")`, nunca una ruta absoluta.

### 2026-12-31T16:00Z · desarrollador (pedido directo) · Claude Code (nube) · REQ-433
- `pullWeights()` ya no pisa un peso anotado durante la descarga. SW v292. Suite E2E completa: 558 de 558, sin reintentos. Rama `claude/stoic-gauss-16h6ai`, sin PR.
- Aprendizaje: una prueba «inestable» puede señalar una carrera real; el módulo compartido debe proteger también lo que se sube sin pasar por la cola.

### 2026-12-31T18:00Z · desarrollador (pedido directo) · Claude Code (nube) · REQ-434
- Las pruebas no escriben imágenes en ningún equipo; las guarda el flujo «Capturas web» en Actions (90 días). Suite completa 558 de 558 sin archivos nuevos; con `QA_ARCHIVE`, 222 de 222 y 141 archivos. El flujo aún no ha corrido en GitHub: arranca con el primer pull request. Rama `claude/stoic-gauss-16h6ai`, sin PR.
- Aprendizaje: evidencia nueva solo con `capture("req-NN/…")`; deja sin efecto los apuntes anteriores sobre crear `/Users/jonathan/.fitbros/qa-archive`.
