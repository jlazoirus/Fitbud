# Índice unificado del backlog

Corte de `main` en `8ce36c6` del 4 de diciembre de 2026.

| Sección | Hecho | Pendiente | Bloqueado | En curso | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| A. Funcionalidad | 419 | 4 | 0 | 0 | 423 |
| B. Migración nativa | 15 | 60 | 1 | 0 | 76 |

«Hecho» agrupa `implementado` y `hecho`. Una tarea nativa con dependencias abiertas conserva su estado declarado. «—» indica que las fuentes revisadas no declaran un prerrequisito. El estado vigente se consulta en los archivos fuente.

## A. Funcionalidad

`web (por defecto)` identifica los REQ sin campo `Cliente`. Las dependencias explícitas incluyen las citadas en el historial y en los diseños de las series. [Loop desarrollador](../AUTONOMOUS_AGENT.md) · [REQUIREMENTS.md](../REQUIREMENTS.md) · [Historial](requirements-history.md).

Pendientes al corte: REQ-411 → REQ-412 → REQ-413 en nutrición y REQ-414 en entrenamiento. [Diseño y criterios](plan-from-history.md).

| ID | Título | Estado | Cliente | Dependencias |
| --- | --- | --- | --- | --- |
| REQ-01 | Normalizar recetas y cumplimiento de macros | implementado como base de catalogo y validacion | web (por defecto) | — |
| REQ-02 | Usar recetas como fuente visible de cada comida | implementado | web (por defecto) | — |
| REQ-03 | Dia inicial, historial de peso y grasa corporal | implementado | web (por defecto) | — |
| REQ-04 | Bloques colapsables para movil | implementado | web (por defecto) | — |
| REQ-05 | Login simple y modo publico solo lectura para DB e IA | implementado; derogado en parte — el login es OBLIGATORIO (sin modo anónimo). El funnel de visitante se rehace en REQ-25/REQ-33 | web (por defecto) | — |
| REQ-06 | Persistencia separada por usuario | implementado | web (por defecto) | — |
| REQ-07 | Vista admin para usuarios | implementado y endurecido | web (por defecto) | — |
| REQ-08 | Generador de dias de dieta con Claude | implementado como generacion de dia/semana; su evolucion comercial esta en REQ-18 | web (por defecto) | REQ-01, REQ-02, REQ-05, REQ-06 |
| REQ-09 | Onboarding de objetivos, macros y preferencias | implementado como flujo base; se amplia en REQ-12 | web (por defecto) | — |
| REQ-10 | Cierre de ciclo, recap y siguiente desafío | implementado | web (por defecto) | — |
| REQ-11 | Duración configurable del plan | implementado | web (por defecto) | — |
| REQ-12 | Perfil flexible de alimentacion y entrenamiento | implementado | web (por defecto) | — |
| REQ-13 | Modelo de planes versionados | implementado | web (por defecto) | REQ-12 |
| REQ-14 | Seguridad, consentimiento y privacidad | implementado | web (por defecto) | — |
| REQ-15 | Biblioteca de ejercicios y demostraciones animadas | implementado | web (por defecto) | REQ-14 |
| REQ-16 | Reproductor de entrenamiento para principiantes | implementado | web (por defecto) | REQ-13, REQ-15 |
| REQ-17 | Generador IA de planes de entrenamiento | implementado | web (por defecto) | REQ-12, REQ-13, REQ-14, REQ-15, REQ-16 |
| REQ-18 | Generador IA de planes nutricionales flexibles | implementado | web (por defecto) | REQ-08, REQ-12, REQ-13, REQ-14 |
| REQ-19 | Reemplazos y modo contingencia | implementado | web (por defecto) | REQ-13, REQ-15, REQ-17, REQ-18 |
| REQ-20 | Check-in semanal y ajuste adaptativo | implementado | web (por defecto) | REQ-13, REQ-16, REQ-17, REQ-18, REQ-19 |
| REQ-21 | Centro conversacional del coach | implementado | web (por defecto) | REQ-13, REQ-14, REQ-17, REQ-18, REQ-19, REQ-20 |
| REQ-22 | Home como agenda diaria del coach | implementado | web (por defecto) | REQ-13 |
| REQ-23 | Rachas, consistencia e hitos | implementado | web (por defecto) | — |
| REQ-24 | Recordatorios de inactividad por correo | implementado | web (por defecto) | REQ-14, REQ-23 |
| REQ-25 | Oferta, entitlement y paywall | implementado | web (por defecto) | REQ-14 |
| REQ-26 | Checkout y ciclo de facturacion | implementado | web (por defecto) | REQ-25 |
| REQ-27 | Analitica de producto, IA y costos | implementado | web (por defecto) | REQ-13 |
| REQ-28 | Sincronizacion offline y resolucion de conflictos | implementado | web (por defecto) | REQ-13 |
| REQ-29 | Modularizacion incremental y contratos de dominio | implementado | web (por defecto) | — |
| REQ-30 | Pruebas end-to-end, accesibilidad y release gates | implementado | web (por defecto) | — |
| REQ-31 | Tecnologia invisible (lenguaje de producto) | implementado | web (por defecto) | — |
| REQ-32 | Cuotas diarias y reutilizacion de opciones | implementado | web (por defecto) | REQ-05, REQ-06 |
| REQ-33 | Landing publica y funnel de adquisicion | implementado | web (por defecto) | — |
| REQ-34 | Primer plan al terminar el onboarding (primer valor inmediato) | implementado | web (por defecto) | REQ-13, REQ-17, REQ-18, REQ-32 |
| REQ-35 | Onboarding minimo viable con divulgacion progresiva | implementado | web (por defecto) | REQ-12 |
| REQ-36 | Unificar acciones de comida (cambiar/adaptar) | implementado | web (por defecto) | REQ-19 |
| REQ-37 | Accesibilidad de modales y confirmacion de acciones destructivas | implementado | web (por defecto) | — |
| REQ-38 | Notificaciones push y recordatorios de racha | implementado | web (por defecto) | REQ-14, REQ-23 |
| REQ-39 | Editor administrativo de dietas y asignaciones | implementado (2026-06-18) | web (por defecto) | REQ-01, REQ-02, REQ-07 |
| REQ-40 | Home Hoy: agenda determinista del dia (sin IA) | implementado | web (por defecto) | — |
| REQ-41 | Coach ejecutor con guardrales de confianza | implementado | web (por defecto) | REQ-25, REQ-26, REQ-40 |
| REQ-42 | Home agentico: conversacion como entry point | implementado | web (por defecto) | REQ-40, REQ-41 |
| REQ-43 | Gráfico de peso personalizado por usuario | implementado | web (por defecto) | — |
| REQ-44 | Adherencia nutricional y contexto de peso en Progreso | implementado | web (por defecto) | — |
| REQ-45 | Selector de disciplina en dos pasos: cardio opcional, aviso cardiovascular y cardio ligero genérico | implementado | web (por defecto) | — |
| REQ-46 | Simplificar configuracion de nutricion (ocultar ventana y repeticion en flujo estandar) | implementado | web (por defecto) | — |
| REQ-47 | Indicadores de carga (spinners) en generacion de plan, coach y nutricion diaria | implementado | web (por defecto) | — |
| REQ-48 | Panel de historial de pagos para el usuario | implementado | web (por defecto) | REQ-25, REQ-26 |
| REQ-49 | Checklist de revision legal antes del lanzamiento comercial | implementado | web (por defecto) | — |
| REQ-50 | Cupones de acceso gratuito (duración configurable) sin Stripe | implementado | web (por defecto) | — |
| REQ-51 | Activacion: primer dia siempre ejecutable y CTA de Home directo | implementado | web (por defecto) | — |
| REQ-52 | Accesibilidad tactil: touch targets de 44px y labels en Progreso | implementado | web (por defecto) | — |
| REQ-53 | Guided tour contextual ligero (prototipo) | implementado (prototipo, sin dependencias externas) | web (por defecto) | — |
| REQ-54 | Perfil en secciones con navegacion local y guardado por seccion | implementado | web (por defecto) | — |
| REQ-55 | Onboarding esencial y opciones avanzadas colapsadas por defecto | implementado | web (por defecto) | — |
| REQ-56 | Progreso: tabla de peso a tarjetas full-width en movil | implementado | web (por defecto) | — |
| REQ-57 | Empty states que ensenan en Nutricion, Entreno y Progreso | implementado | web (por defecto) | REQ-51 |
| REQ-58 | Landing: breakpoint desktop propio y product proof en el primer viewport | implementado | web (por defecto) | — |
| REQ-59 | Fix de contrato: validar autenticacion antes de la config de Stripe en checkout | implementado | web (por defecto) | — |
| REQ-60 | Corregir Site URL / Redirect URLs de Supabase (recuperar contrasena apunta a localhost) | implementado (configuración externa) | web (por defecto) | — |
| REQ-61 | Fix: "Preparar mi día" rechaza respuestas válidas cuando el perfil tiene restricciones de dieta | implementado | web (por defecto) | — |
| REQ-62 | Fix infra: consolidar billing-history y coupon dentro de entitlement para cumplir límite de Vercel Hobby | implementado | web (por defecto) | — |
| REQ-63 | Aprendizaje silencioso de patrones de alimentación del usuario | implementado | web (por defecto) | — |
| REQ-64 | Fix: "Preparar mi semana" genera días con déficit calórico porque la IA no escalaba porciones a la meta | implementado | web (por defecto) | — |
| REQ-65 | Fix: los patrones vegano/vegetariano no excluían productos de origen animal | implementado | web (por defecto) | — |
| REQ-66 | Soporte real de dietas omnívoras: catálogo con carne/pescado + matcher por palabra | implementado | web (por defecto) | — |
| REQ-67 | Splits progresivos de entrenamiento (Full Body → Upper/Lower → Push/Pull/Legs) | implementado. Accion manual externa: aplicar bloque adicional de `supabase/exercises.sql` en Supabase si produccion no lo tiene | web (por defecto) | — |
| REQ-68 | Fix: "Preparar mi plan de entrenamiento" rechazaba el plan con "La semana 2 está fuera de orden." | implementado | web (por defecto) | — |
| REQ-69 | Fix: editar macros en el perfil no actualizaba el objetivo del día en Nutrición | implementado | web (por defecto) | — |
| REQ-70 | Validación de negocio y beta controlada | implementado | web (por defecto) | — |
| REQ-71 | Sincronizar documentación operativa con el estado real del código | implementado | web (por defecto) | — |
| REQ-72 | Modularización incremental de index.html sin cambio funcional | implementado | web (por defecto) | — |
| REQ-73 | Resolución explícita de conflictos de sincronización offline | implementado | web (por defecto) | — |
| REQ-74 | Aviso de privacidad y términos accesibles antes del registro | implementado | web (por defecto) | — |
| REQ-75 | Fix: prompt de generateOneDay no alcanzaba metas altas de proteína | implementado | web (por defecto) | — |
| REQ-76 | Catálogo: shakes de proteína como opción de alta proteína por porción | implementado | web (por defecto) | — |
| REQ-77 | Fix: las metas calculadas en onboarding incumplen "kcal = suma de macros" para usuarios de alto peso en déficit | implementado | web (por defecto) | — |
| REQ-78 | Dominio nutricional puro y contratos estrictos | implementado | web (por defecto) | REQ-77 |
| REQ-79 | Catálogo nutricional semántico, claves estables y cobertura de 2-6 comidas | implementado | web (por defecto) | REQ-78 |
| REQ-80 | Solver determinista de porciones para preparar un día nutricional | implementado | web (por defecto) | REQ-77, REQ-78 |
| REQ-81 | Planner semanal nutricional determinista y lista de compras derivada | implementado | web (por defecto) | REQ-80 |
| REQ-82 | Plan nutricional activo versionado en `plan_versions` | implementado | web (por defecto) | REQ-79 y (REQ-80 o REQ-81) |
| REQ-83 | Reemplazos equivalentes con rebalanceo de comidas futuras | implementado | web (por defecto) | REQ-80, REQ-82 |
| REQ-84 | Coach nutricional como generador auxiliar validado, no autoridad de macros | implementado | web (por defecto) | REQ-78, REQ-80 |
| REQ-85 | Fix: fallbacks y IA generaban platos ficticios ("Desayuno práctica", "Alimento compatible") | implementado | web (por defecto) | — |
| REQ-86 | Fix: caché de coach reutilizaba resultados generados con prompts obsoletos | implementado | web (por defecto) | — |
| REQ-87 | Fix: "Preparar mi semana" sobrescribía días pasados y con datos registrados | implementado | web (por defecto) | — |
| REQ-88 | Fix: contextKey de generación diaria no incluía la fecha, causando reuso cruzado entre días | implementado | web (por defecto) | — |
| REQ-89 | Feature: sugerir snack del catálogo para cerrar déficit de kcal/proteína en día generado | implementado | web (por defecto) | — |
| REQ-90 | Feature: editar gramos/porciones de ingredientes en comidas generadas antes de aplicar | implementado | web (por defecto) | — |
| REQ-91 | Fix: snack sugerido (REQ-89) aparecía como ya consumido al aplicar el día | implementado | web (por defecto) | — |
| REQ-92 | Fix: sesión de entrenamiento generada mostraba solo Calentamiento + Vuelta a la calma sin bloques de ejercicios | implementado | web (por defecto) | — |
| REQ-93 | Fix: exerciseCatalog devolvía catálogo vacío cuando tabla exercises de Supabase está vacía | implementado | web (por defecto) | — |
| REQ-94 | Fix: demostración de ejercicio aparecía como imagen estática con "Reducir Movimiento" activo | implementado | web (por defecto) | — |
| REQ-95 | Nav bar del footer no ancla al fondo en iOS | implementado | web (por defecto) | — |
| REQ-96 | Crear suite E2E Playwright de journeys críticos e integrarla al release-gate | implementado | web (por defecto) | — |
| REQ-97 | UX: reordenar Home — la agenda primero, hero compacto, un banner a la vez | implementado | web (por defecto) | — |
| REQ-98 | Fix UX: banner de check-in con fechas rotas, duplicado y sin tono de arranque | implementado | web (por defecto) | — |
| REQ-99 | UX: Perfil por secciones reales con guardado por sección y labels accesibles | implementado | web (por defecto) | — |
| REQ-100 | UX: Nutrición sin duplicación — un CTA contextual y hero compacto | implementado | web (por defecto) | — |
| REQ-101 | UX: Entreno sin CTAs duplicados — tarjeta instructiva solo como empty state | implementado | web (por defecto) | — |
| REQ-102 | UX: Progreso con estado cero guiado y tabla de peso en tarjetas mobile | implementado | web (por defecto) | — |
| REQ-103 | UX: onboarding sin jerga — macros como resumen y lugar de entrenamiento único por defecto | implementado | web (por defecto) | — |
| REQ-104 | Copy y paywall coherentes: sin "cancela cuando quieras", paywall degradado sin checkout activo | implementado | web (por defecto) | — |
| REQ-105 | UX: Perfil en acordeón real (una sección a la vez) | implementado | web (por defecto) | — |
| REQ-106 | Accesibilidad: aria-label en todos los inputs de Perfil | implementado | web (por defecto) | — |
| REQ-107 | UX: reagrupar Suscripción, Recordatorios y Avisos del dispositivo bajo Cuenta | implementado | web (por defecto) | — |
| REQ-108 | UX: guardado por sección en Perfil con aviso de cambios sin guardar | implementado | web (por defecto) | REQ-105 |
| REQ-109 | Fix Home: el badge "N pendientes" cuenta la fila de Descanso | implementado | web (por defecto) | — |
| REQ-110 | Fix UX: catch de aiGenerateWeek sin salida — sumar opción práctica y reintento | implementado | web (por defecto) | — |
| REQ-111 | Fix API: /api/checkout valida configuración de Stripe antes que la sesión (503 en vez de 401/403) | implementado | web (por defecto) | — |
| REQ-112 | Accesibilidad: toasts anunciados a lectores de pantalla y contraste de texto muted | implementado | web (por defecto) | — |
| REQ-113 | UX Auth: mostrar/ocultar contraseña en todos los campos de password | implementado | web (por defecto) | — |
| REQ-114 | UX Onboarding: copy sin jerga en objetivo, grasa, ciclo y patrón de comida | implementado | web (por defecto) | — |
| REQ-115 | UX Onboarding: entrenamiento en dos decisiones claras sin duplicar lugar y fuerza | implementado | web (por defecto) | — |
| REQ-116 | Entrenamiento seguro: modo suave recomendado por edad o restricciones | implementado | web (por defecto) | — |
| REQ-117 | Trial premium: primera semana con plan personalizado y cuotas limitadas | implementado | web (por defecto) | — |
| REQ-118 | Activación: generar automáticamente la primera semana al terminar onboarding | implementado | web (por defecto) | — |
| REQ-119 | Onboarding nutricional: capturar gustos y disgustos antes del primer plan | implementado | web (por defecto) | — |
| REQ-120 | Nutrición: "No me gusta este plato" bloquea futuras sugerencias hasta editar Perfil | implementado | web (por defecto) | — |
| REQ-121 | Nutrición: cambios de preferencias regeneran solo futuro y se respetan de inmediato | implementado | web (por defecto) | — |
| REQ-122 | Fix Nutrición: dietas deben llegar a objetivos o completar con sugerencias aplicables | implementado | web (por defecto) | — |
| REQ-123 | Fix Nutrición: todos los botones "Otra opción" soportan reintentos repetidos con feedback | implementado | web (por defecto) | — |
| REQ-124 | Resumen de macros antes de la agenda y comidas | implementado | web (por defecto) | — |
| REQ-125 | Nutrición: reordenar comidas y saltar comidas sin cambiar horarios históricos | implementado | web (por defecto) | — |
| REQ-126 | Admin: resetear futuro y regenerar nutrición/entrenamiento para cualquier usuario | implementado | web (por defecto) | — |
| REQ-127 | Personalizar remitente y asunto de los correos de autenticacion de Supabase (branding Fitbud) | implementado (configuración externa, con la marca Evolv) | web (por defecto) | — |
| REQ-128 | Contrato estricto único de dieta (`DIET_CONTRACT`) + canario de factibilidad | implementado | web (por defecto) | — |
| REQ-129 | `finalizeNutritionDay()` etapa 1: puerta pura dormida y normalización de propuestas | implementado | web (por defecto) | REQ-128 |
| REQ-130 | Coherencia de preferencias duras y patrón omnívoro activo | implementado | web (por defecto) | — |
| REQ-131 | Momento del día, etapa 1: presupuestos por slot y filtro heurístico sin migración | implementado | web (por defecto) | — |
| REQ-132 | Momento del día, etapa 2: metadata de contundencia y cobertura de slots vacíos | implementado | web (por defecto) | — |
| REQ-133 | API del coach: structured outputs, límites y modelo por acción con gate de telemetría para Sonnet 5 | implementado | web (por defecto) | — |
| REQ-134 | Pipeline de crecimiento del catálogo validado por el motor | implementado | web (por defecto) | — |
| REQ-135 | Catálogo lote 1: slots vacíos, desayunos y snacks | implementado | web (por defecto) | REQ-132, REQ-134 |
| REQ-136 | Catálogo lote 2A: metadata de cocina y scoring de preferencias | implementado | web (por defecto) | REQ-134, REQ-135 |
| REQ-137 | `finalizeNutritionDay()` etapa 2: cierre global y complemento dentro de contrato | implementado | web (por defecto) | REQ-129 |
| REQ-138 | Conectar `finalizeNutritionDay()` en cliente sin activar contrato global | implementado | web (por defecto) | REQ-129, REQ-137 |
| REQ-139 | Activar `DIET_CONTRACT` en runtime con aviso suave no bloqueante | implementado | web (por defecto) | REQ-128, REQ-138 |
| REQ-140 | Catálogo lote 2B: profundidad por cocina, presupuesto y fuera de casa | implementado | web (por defecto) | REQ-136 |
| REQ-141 | Catálogo lote 2C: meta 180/200 y validadores de gustos | implementado | web (por defecto) | — |
| REQ-142 | Conectar reemplazos ("Cambiar comida") a `finalizeNutritionDay()` | implementado | web (por defecto) | REQ-83, REQ-138 |
| REQ-143 | Catálogo lote 3: crecimiento drástico dirigido por el canario del contrato | implementado (decisión de Jonathan, 2026-10-26: avisar en vez de crecer el catálogo) | web (por defecto) | — |
| REQ-144 | Medir impacto incremental de catálogo contra el canario antes de aceptar platos nuevos | implementado | web (por defecto) | — |
| REQ-145 | Fix E2E: el fixture de entreno deja "hoy" sin sesión de fuerza los domingos y pone el release-gate en rojo | implementado | web (por defecto) | — |
| REQ-146 | Unificar el cálculo de racha: Progreso muestra "0 / racha rota" mientras hoy no se registra | implementado | web (por defecto) | — |
| REQ-147 | Decidir si vale la pena tocar la selección de `planDeterministicNutritionDay()`/`globalClosePass()` para superar el techo de catálogo del canario `DIET_CONTRACT` | implementado | web (por defecto) | — |
| REQ-148 | Fix billing: un reembolso parcial de Stripe revoca todo el entitlement pagado | implementado | web (por defecto) | — |
| REQ-149 | Fix admin: "Regenerar plan · Solo nutrición" archiva también el entrenamiento futuro | implementado | web (por defecto) | — |
| REQ-150 | PWA sirve HTML nuevo con JS del cache viejo tras un deploy (versión mezclada) | implementado | web (por defecto) | — |
| REQ-151 | Landing muestra la sección "Planes" vacía cuando el catálogo carga después del primer render | implementado | web (por defecto) | — |
| REQ-152 | Fix onboarding: "Mantenerlo por ahora" en el aviso de revisión de 4 semanas lanza ReferenceError y no cierra ni guarda | implementado | web (por defecto) | — |
| REQ-153 | Fix Home: las sugerencias del coach ignoran comidas saltadas (y la pausa por seguridad) y contradicen la agenda | implementado | web (por defecto) | — |
| REQ-154 | Fix Nutrición: "Cambiar comida" guarda la porción escalada pero la tarjeta muestra (y suma) los macros de la receta base | implementado | web (por defecto) | — |
| REQ-155 | Fix reproductor de entreno: "duración real" cuenta el tiempo con la app cerrada | implementado | web (por defecto) | — |
| REQ-156 | Fix aislamiento: el cierre de sesión por evento (token expirado / logout remoto / otra pestaña) no purga la cola offline del usuario anterior | implementado | web (por defecto) | — |
| REQ-157 | Fix billing: renovar antes de vencer no acumula los días ya pagados | implementado | web (por defecto) | — |
| REQ-158 | Panel admin: "Cambiar contraseña" no protege a otros administradores (toma de cuenta entre admins) | implementado | web (por defecto) | — |
| REQ-159 | El service worker cachea respuestas de error (404/500) y envenena el cache | implementado | web (por defecto) | — |
| REQ-160 | Fix check-in semanal: el ajuste de calorías ignora las metas "volumen" y "mantenimiento" | implementado | web (por defecto) | — |
| REQ-161 | Fix Home: marcar comidas "Sin asignar" (0 kcal) como hechas infla el contador y la racha | implementado | web (por defecto) | — |
| REQ-162 | Fix Nutrición: la tarjeta y la suma del día muestran la receta base del catálogo, no los macros materializados del plan | implementado | web (por defecto) | — |
| REQ-163 | Fix Entreno: una sesión abandonada en curso cuenta como entreno "hecho" e infla la racha | implementado | web (por defecto) | — |
| REQ-164 | Fix Progreso: la variación de peso on-target se pinta como advertencia en metas de volumen/mantenimiento | implementado | web (por defecto) | — |
| REQ-165 | Fix check-in semanal: las escalas sin responder se leen como el peor valor y disparan ajustes falsos | implementado | web (por defecto) | — |
| REQ-166 | La pasada global de cierre optimiza el contrato, no `scoreMacros()` | implementado | web (por defecto) | — |
| REQ-167 | Fix activación de cuenta: "Auth session missing!" crudo al crear la contraseña desde una invitación | implementado | web (por defecto) | — |
| REQ-168 | Reproductor de entreno usable en móvil: dosis sin desborde, RPE explicado, series añadibles y "serie hecha" explícita | implementado | web (por defecto) | — |
| REQ-169 | Fix nutrición: lo descartado en el borrador del día vuelve al regenerar | implementado | web (por defecto) | — |
| REQ-170 | Fix nutrición: platos de almuerzo propuestos para el desayuno | implementado | web (por defecto) | — |
| REQ-171 | Fix nutrición: las calorías del día no convergen con comidas propuestas por el coach | implementado | web (por defecto) | — |
| REQ-172 | Estimar macros de una comida con una foto, con preguntas de aclaración | implementado | web (por defecto) | — |
| REQ-173 | Fix PWA: los deploys no llegan a la app instalada si no cambia `CACHE_NAME` | implementado | web (por defecto) | — |
| REQ-174 | Entreno: antes de empezar se ve qué se va a hacer (series × repeticiones) | implementado | web (por defecto) | — |
| REQ-175 | Capa de espera que bloquea la app mientras el coach responde | implementado | web (por defecto) | — |
| REQ-176 | Alta de usuarios sin depender del correo | implementado | web (por defecto) | — |
| REQ-177 | Planes de un coach conservan sus textos: calentamiento por día, duración y descanso | implementado | web (por defecto) | — |
| REQ-178 | Fix facturación: el historial de pagos muestra el cargo original en lugar del monto reembolsado en reembolsos parciales | implementado | web (por defecto) | — |
| REQ-179 | Supabase no se pausa por inactividad: keep-alive en el cron diario | implementado | web (por defecto) | — |
| REQ-180 | Rebranding Fitbros → Evolv (dirección "Escala") | implementado | web (por defecto) | — |
| REQ-181 | Admin: el modal "Consumo" no precarga la cortesía vigente y la sobrescribe al guardar | implementado | web (por defecto) | — |
| REQ-182 | Fix PWA: el gate de bump de caché no cubre `assets/icon-180.png` (apple-touch-icon cache-first fuera de `APP_SHELL`) | implementado | web (por defecto) | — |
| REQ-183 | Dominio propio: Evolv en evolvapp.club | implementado | web (por defecto) | — |
| REQ-184 | Seguridad: el sitio público no publica los archivos internos del repositorio | implementado | web (por defecto) | — |
| REQ-185 | Fix Entreno: una serie sin marcar deja la sesión "parcial" sin forma de corregirla | implementado | web (por defecto) | — |
| REQ-186 | Fix Entreno: el cronómetro de descanso se queda congelado | implementado | web (por defecto) | — |
| REQ-187 | Entreno: descanso cronometrado entre ejercicios (2:00 por defecto, configurable) | implementado | web (por defecto) | REQ-186 |
| REQ-188 | Nutrición: reutilizar comidas recientes y favoritas, y registrar alimentos sueltos por gramos | implementado | web (por defecto) | — |
| REQ-189 | Marca: ícono de la app con chevrons ascendentes (PWA, favicon y Open Graph) | implementado | web (por defecto) | — |
| REQ-190 | Registro: pantalla "Revisa tu correo" en lugar del formulario con un aviso | implementado | web (por defecto) | — |
| REQ-191 | Fix Perfil: el aviso de actividad ligera reaparece en cada visita | implementado | web (por defecto) | — |
| REQ-192 | Accesibilidad: campos con nombre, landmarks, FAQ, contraste de `--muted2` y movimiento reducido | implementado | web (por defecto) | — |
| REQ-193 | Táctil: todos los controles miden 44 px en pantallas táctiles | implementado | web (por defecto) | — |
| REQ-194 | Textos: sin vocabulario interno, fechas consistentes y beta con ortografía completa | implementado | web (por defecto) | — |
| REQ-195 | Progreso y Nutrición: menos campos vacíos para el usuario nuevo | implementado | web (por defecto) | — |
| REQ-196 | Marca: restos de color de Fitbros y tokens CSS sin definir | implementado | web (por defecto) | — |
| REQ-197 | Rendimiento: la portada no espera a la config ni a Supabase, y supabase-js va fijado con SRI | implementado | web (por defecto) | — |
| REQ-198 | Portada: rediseño "Escalera de días" dentro de la marca Escala | implementado | web (por defecto) | — |
| REQ-199 | Beta: la página de reclutamiento pasa a la marca Escala | implementado | web (por defecto) | — |
| REQ-200 | Fix beta: la postulación falla con "Ganar músculo" o "Comer más sano y crear hábitos" | implementado | web (por defecto) | — |
| REQ-201 | Beta: la postulación pasa a "Programa de fundadores" y el SW deja de tapar la página | implementado | web (por defecto) | — |
| REQ-202 | Portada: los CTA llevan a postular a la beta de fundadores | implementado | web (por defecto) | — |
| REQ-203 | Beta: enlace de invitación que activa el acceso solo y script para invitar | implementado | web (por defecto) | — |
| REQ-204 | Beta: la cabecera de la postulación deja de decir "Beta cerrada" | implementado | web (por defecto) | — |
| REQ-205 | Beta cerrada: crear cuenta solo con código de invitación | implementado | web (por defecto) | — |
| REQ-206 | Entreno: registrar a mano lo entrenado (también en días de descanso) con estimación de calorías | implementado | web (por defecto) | — |
| REQ-207 | Fix: "Estimar con foto" no deja elegir una foto de la galería | implementado | web (por defecto) | — |
| REQ-208 | Beta: quien entra a la beta no ve precios ni cobro durante sus 90 días | implementado | web (por defecto) | — |
| REQ-209 | Fix: la app no ocupa todo el ancho y siempre hay una barra de scroll | implementado | web (por defecto) | — |
| REQ-210 | Progreso: la semana 1 usa el peso y la grasa del onboarding | implementado | web (por defecto) | — |
| REQ-211 | Onboarding: el objetivo y el "ritmo del plan" se entienden a la primera | implementado | web (por defecto) | — |
| REQ-212 | Entreno: calentamiento y vuelta a la calma con movimientos concretos y cronómetro opcional | implementado | web (por defecto) | — |
| REQ-213 | Actualizaciones de la app sin botón "Actualizar app" que estorbe | implementado | web (por defecto) | — |
| REQ-214 | Plan: empezar de nuevo (4 o 10 semanas) en cualquier momento | implementado | web (por defecto) | — |
| REQ-215 | Nutrición: lista de compra semanal con "ya lo tengo" y "por comprar" | implementado | web (por defecto) | — |
| REQ-216 | Modo conversacional (beta oculta): usar la app desde el chat | implementado | web (por defecto) | — |
| REQ-217 | Beta: la postulación cierra con una confirmación amable y sin callejones sin salida | implementado | web (por defecto) | — |
| REQ-218 | Admin: pantalla "Postulantes beta" para revisar, aceptar con 90 días y avisar por WhatsApp | implementado | web (por defecto) | — |
| REQ-219 | Portada: los CTA del hero, la navegación y el subtítulo no respetan `SIGNUP_MODE=open` | implementado | web (por defecto) | — |
| REQ-220 | Fix táctil: "¿Qué es RPE?" medía 42 px y dejaba el release gate en rojo | implementado | web (por defecto) | — |
| REQ-221 | Mitigación de REQ-209: nada desborda la columna y la barra de escritorio es discreta | implementado | web (por defecto) | — |
| REQ-222 | Fix admin: la cortesía de consumo rechazaba 3000 sin decir por qué | implementado | web (por defecto) | — |
| REQ-223 | Textos: la beta no se limita a países | implementado | web (por defecto) | — |
| REQ-224 | Fix Entreno: un borrador de plan archivado le gana al plan activo en los días nuevos | implementado | web (por defecto) | — |
| REQ-225 | Beta: la aprobación es web y por correo, sin WhatsApp en el flujo | implementado | web (por defecto) | — |
| REQ-226 | Beta: aviso por correo al admin con cada postulación nueva | implementado | web (por defecto) | — |
| REQ-227 | Fix onboarding: editar un macro en "Ajustar valores" y continuar guarda una meta donde kcal ≠ suma de macros | implementado | web (por defecto) | — |
| REQ-228 | Fix: "Estimar con foto" falla con un mensaje genérico y sin forma de reintentar | implementado | web (por defecto) | — |
| REQ-229 | Fix: "Estimar con foto" estima el plato planeado en vez del que se ve | implementado | web (por defecto) | — |
| REQ-230 | Estimar macros: se ve qué valores se aplicaron | implementado | web (por defecto) | — |
| REQ-231 | Nutrición: la lista de compra va con las herramientas, no como una acción del día | implementado | web (por defecto) | — |
| REQ-232 | Entreno: cada ejercicio muestra con qué carga lo hiciste la última vez | implementado | web (por defecto) | — |
| REQ-233 | Nutrición: tocar la tarjeta de una comida abre su menú de opciones | implementado | web (por defecto) | — |
| REQ-234 | El check-in semanal re-puntúa días ya ejecutados y contradice su copy "para la próxima semana" | implementado | web (por defecto) | — |
| REQ-235 | Entreno: la sesión empieza con una cuenta atrás de 3 segundos | implementado | web (por defecto) | — |
| REQ-236 | Entreno: calentamiento y vuelta a la calma son opcionales y se preguntan | implementado | web (por defecto) | — |
| REQ-237 | Entreno: la tarjeta del tempo dice qué es y lo explica | implementado | web (por defecto) | — |
| REQ-238 | Fix: "Estimar macros" falla sin decir por qué y se ve una caja rota "Foto de la comida" | implementado | web (por defecto) | — |
| REQ-239 | Entreno: con la sesión en curso, el plan y los avisos van en un desplegable | implementado | web (por defecto) | — |
| REQ-240 | Entreno: la demostración y los pasos se abren desde junto al nombre del ejercicio | implementado | web (por defecto) | — |
| REQ-241 | Entreno: "Usar progresión" cambia de verdad el ejercicio (o dice que solo toca subir la carga) | implementado | web (por defecto) | — |
| REQ-242 | Fix: lo registrado ayer desaparece al abrir la app hoy si su subida había fallado | implementado | web (por defecto) | — |
| REQ-243 | Fix: registrar una reciente con porción ×2 deja sus macros duplicados en Recientes | implementado | web (por defecto) | — |
| REQ-244 | Entreno: la duración cuenta de inicio a fin, también con la app en segundo plano | implementado | web (por defecto) | — |
| REQ-245 | Entreno: volver al ejercicio anterior para revisarlo, sin perder Siguiente ni Omitir | implementado | web (por defecto) | — |
| REQ-246 | Fix: "Estimar macros" (texto) falla en producción cuando el coach trae más de 3 preguntas | implementado | web (por defecto) | — |
| REQ-247 | Entreno: "Sustituir" solo propone ejercicios del mismo músculo principal | implementado | web (por defecto) | — |
| REQ-248 | Beta: los postulantes aceptados usan el coach sin tope durante sus 90 días | implementado | web (por defecto) | — |
| REQ-249 | Fix: en "Lo que sigue hoy" los botones quedan pegados al borde de su tarjeta | implementado | web (por defecto) | — |
| REQ-250 | Fix Entreno: omitir el calentamiento ya elegido dejaba la sesión "parcial" | implementado | web (por defecto) | — |
| REQ-251 | Beta: el perfil llega con lo que ya respondió en la postulación | implementado | web (por defecto) | — |
| REQ-252 | Fix Entreno: con "Otra actividad" los días de tu deporte salían como "Descanso total" | implementado | web (por defecto) | — |
| REQ-253 | Entreno: "Actividad física principal" se entiende y cambiar el gimnasio por otro deporte un día es evidente | implementado | web (por defecto) | — |
| REQ-254 | Nutrición: el plan respeta cuánto cocinas (quien no cocina no recibe tacos con frijoles) | implementado — requiere acción humana | web (por defecto) | — |
| REQ-255 | Recordatorios por WhatsApp | implementado y activo en producción (2026-11-20) | web (por defecto) | — |
| REQ-256 | Fix Nutrición: "Volver a preparar este día" pisa comidas personalizadas sin marcar como hechas | implementado | web (por defecto) | — |
| REQ-257 | Fix: el plan de entrenamiento del coach nunca se usa porque la semana llega cortada | implementado | web (por defecto) | — |
| REQ-258 | Home: con el día cerrado, Hoy resume el día y muestra lo que toca mañana | implementado | web (por defecto) | — |
| REQ-259 | Entreno: caminata, running, bici y natación con foto real en vez del dibujo | implementado | web (por defecto) | — |
| REQ-260 | Entreno: hacer antes un ejercicio posterior y volver al pendiente | implementado | web (por defecto) | — |
| REQ-261 | Entreno: sustituir un ejercicio por uno buscado en el catálogo | implementado | web (por defecto) | — |
| REQ-262 | Entreno: añadir un ejercicio a la sesión desde un buscador | implementado | web (por defecto) | — |
| REQ-263 | Fix Progreso: la "Adherencia a comidas" del ciclo activo se diluye con los días futuros | implementado | web (por defecto) | — |
| REQ-264 | Entreno: revisar todos los niveles y corregir demos de variantes distintas | implementado | web (por defecto) | — |
| REQ-265 | Fix recordatorios: el cron marca "entrenamiento pendiente" en días de descanso | implementado | web (por defecto) | — |
| REQ-266 | Fix: los recordatorios por correo y push nunca se enviaban | implementado | web (por defecto) | — |
| REQ-267 | Fix: los avisos push no tenían clave privada VAPID | implementado — requiere acción humana | web (por defecto) | — |
| REQ-268 | Estimación: no aplicar plantillas genéricas como macros de una comida | implementado | web (por defecto) | — |
| REQ-269 | Registro: validar valores nutricionales y distinguir desconocidos de ceros | implementado | web (por defecto) | — |
| REQ-270 | Registro: conservar procedencia y snapshot nutricional | implementado | web (por defecto) | REQ-268, REQ-269 |
| REQ-271 | Registro: editar ingredientes y gramos decimales sin perder el cálculo | implementado | web (por defecto) | REQ-270 |
| REQ-272 | Nutrición: registrar una sustitución o un adicional de forma explícita | implementado | web (por defecto) | REQ-270 |
| REQ-273 | Nutrición: copiar comida o selección del día a otra fecha | implementado | web (por defecto) | REQ-270, REQ-272 |
| REQ-274 | Nutrición: biblioteca privada de alimentos desde etiqueta | implementado | web (por defecto) | REQ-269, REQ-270, REQ-271 |
| REQ-275 | Nutrición: recetas propias con rendimiento y registro por porción | implementado | web (por defecto) | REQ-271, REQ-274 |
| REQ-276 | Nutrición: productos propios por código y escaneo progresivo | implementado | web (por defecto) | REQ-274 |
| REQ-277 | Publicar análisis MyFitnessPal para continuidad entre agentes | implementado | web (por defecto) | — |
| REQ-278 | Estimación: validar también las respuestas completadas y su entrada real | implementado | web (por defecto) | — |
| REQ-279 | Perfil: Comidas excede el presupuesto de altura en móvil | implementado | web (por defecto) | — |
| REQ-280 | Conflictos de sync: el botón "Combinar seguro" nunca aparece y se pierden cambios no conflictivos | implementado | web (por defecto) | — |
| REQ-281 | Recordatorios: el job dice si el push está listo y tolera espacios en las claves | implementado | web (por defecto) | — |
| REQ-282 | Recordatorios: avisar a quien todavía no empezó el día | implementado | web (por defecto) | — |
| REQ-283 | Racha: animación al registrar algo que la hace avanzar | implementado | web (por defecto) | — |
| REQ-284 | Hoy: tarjeta de regreso y rescate de ayer | implementado | web (por defecto) | — |
| REQ-285 | Recordatorios según cuánto tiempo lleva fuera (día, rescate, última llamada, regreso) | implementado | web (por defecto) | — |
| REQ-286 | Modo conversación: el hilo del día no se aísla entre cuentas en el mismo dispositivo | implementado | web (por defecto) | — |
| REQ-287 | Entreno: el plan en una línea y las señales para detenerse junto al inicio | implementado | web (por defecto) | — |
| REQ-288 | Push: par VAPID nuevo (la privada de REQ-267 no estaba en ningún lado) | implementado | web (por defecto) | — |
| REQ-289 | Onboarding: instalar la app y activar avisos; Hoy lo recuerda cada día | implementado | web (por defecto) | — |
| REQ-290 | Precios de lanzamiento: USD 7.99/mes y USD 39.90 por 6 meses | implementado | web (por defecto) | — |
| REQ-291 | Entreno: un día en otro lugar sin tocar el perfil | implementado | web (por defecto) | — |
| REQ-292 | Nutrición: la tarjeta "Prepara tus comidas de hoy" se puede colapsar | implementado | web (por defecto) | — |
| REQ-293 | Entreno en casa: nada que pida material no declarado y siempre hay con qué sustituir | implementado | web (por defecto) | — |
| REQ-294 | Entreno: la zancada muestra su foto real en vez del dibujo | implementado | web (por defecto) | — |
| REQ-295 | Recordatorios: volver a entrenar | implementado | web (por defecto) | — |
| REQ-296 | Recordatorios: seguimiento por correo para quien nunca eligió sus avisos | implementado | web (por defecto) | — |
| REQ-297 | Recordatorios: invitar a activar el push a la semana | implementado | web (por defecto) | — |
| REQ-298 | Recordatorios: elegir la hora del aviso y resumen de la mañana | implementado | web (por defecto) | — |
| REQ-299 | Hoy: distinguir comidas registradas de la planificación opcional de mañana | implementado | web (por defecto) | — |
| REQ-300 | Compartir la racha y compararla con amigos | implementado | web (por defecto) | — |
| REQ-301 | Estimar macros: productos de marca sin inventar | implementado | web (por defecto) | — |
| REQ-302 | Ampliar ejercicios | implementado | web (por defecto) | — |
| REQ-303 | Más ejercicios de gimnasio | implementado | web (por defecto) | — |
| REQ-304 | Celebrar cada día de racha | implementado | web (por defecto) | — |
| REQ-305 | Registro con invitación reconoce el correo ya registrado | implementado | web (por defecto) | — |
| REQ-306 | Canje de cupones: columnas calificadas en redeem_redemption_code | implementado | web (por defecto) | — |
| REQ-307 | Soporte por WhatsApp en app, onboarding y web pública | implementado | web (por defecto) | — |
| REQ-308 | Consola de administración separada en /admin | implementado | web (por defecto) | — |
| REQ-309 | Bump de caché del service worker (fitbud-pwa-v176) | implementado | web (por defecto) | — |
| REQ-310 | Fotos reales en todo el catálogo de ejercicios (adiós al monigote) | implementado | web (por defecto) | — |
| REQ-311 | Lesión declarada: aviso con opción voluntaria, no bloqueo duro | implementado | web (por defecto) | — |
| REQ-312 | Curl predicador en banco Scott con barra EZ | implementado | web (por defecto) | — |
| REQ-313 | Extensión de tríceps en polea alta con cuerda | implementado | web (por defecto) | — |
| REQ-314 | Acompañamiento del coach durante los primeros usos | implementado | web (por defecto) | — |
| REQ-315 | Reparar los controles que bloquean la entrega | implementado | web (por defecto) | — |
| REQ-316 | Hoy: registrar y entrenar sin preparar un menú | implementado | web (por defecto) | — |
| REQ-317 | Beneficio por actividad: invitar hasta a tres amigos | implementado | web (por defecto) | — |
| REQ-318 | Rachas con amigos: explicar cómo se suma a un amigo | implementado | web (por defecto) | — |
| REQ-319 | Dietas: el día incluye fruta | implementado | web (por defecto) | — |
| REQ-320 | Entreno: nunca un dibujo; sin foto exacta, solo los pasos y la sesión prefiere otro con foto | implementado | web (por defecto) | — |
| REQ-321 | Entreno en casa: el día de tirón no se queda en un solo ejercicio | implementado | web (por defecto) | — |
| REQ-322 | Entreno: el step-up con la animación del CDC (dominio público) | implementado | web (por defecto) | — |
| REQ-323 | Estimar macros: tope de salida para Sonnet 5 | implementado | web (por defecto) | — |
| REQ-324 | Fechas y avisos de semana | implementado | web (por defecto) | — |
| REQ-325 | Recordatorios: solo CRON_SECRET autoriza el envío | implementado | web (por defecto) | — |
| REQ-326 | Texto de baja del correo de invitaciones | implementado | web (por defecto) | — |
| REQ-327 | Entreno: imágenes propias para los cuatro ejercicios que quedaban solo con pasos | implementado | web (por defecto) | — |
| REQ-328 | Entreno: ver el siguiente ejercicio sin salir del actual | implementado | web (por defecto) | — |
| REQ-329 | Nutrición: registrar alimentos por gramos sin sentir que armas una comida | implementado | web (por defecto) | — |
| REQ-330 | Nutrición: acceso evidente para registrar algo fuera del plan | implementado | web (por defecto) | — |
| REQ-331 | Tienda: datos del comercio y páginas legales propias | implementado | web (por defecto) | — |
| REQ-332 | Tienda: Libro de Reclamaciones virtual integrado | implementado | web (por defecto) | — |
| REQ-333 | Tienda: planes en soles con imagen y botón Comprar, sin cerrar la beta | implementado | web (por defecto) | — |
| REQ-334 | Tienda: pago con tarjeta por Culqi (pago único, 3DS, acceso por correo) | implementado — requiere acción humana | web (por defecto) | — |
| REQ-335 | Primera semana: "Otra actividad" o deporte en días de gimnasio ya no bloquean el entreno | implementado | web (por defecto) | — |
| REQ-336 | Primera semana: el coach trabaja en paralelo y el progreso se ve en la capa de espera | implementado | web (por defecto) | — |
| REQ-337 | Entreno: las series vienen precargadas con lo de la última vez | implementado | web (por defecto) | — |
| REQ-338 | Entreno: rutina propia editable de una vez y sugerida la próxima vez | implementado | web (por defecto) | — |
| REQ-339 | Avisos: medir la tarjeta y los fallos al activar | implementado | web (por defecto) | — |
| REQ-340 | Avisos: correo con un toque en iPhone sin instalar | implementado | web (por defecto) | — |
| REQ-341 | Avisos: pedirlos al sumar un día de racha | implementado | web (por defecto) | — |
| REQ-342 | Tienda: imagen de cada plan que muestra el servicio | implementado | web (por defecto) | — |
| REQ-343 | Tienda: términos y devoluciones con todo lo que pide Culqi | implementado | web (por defecto) | — |
| REQ-344 | Tienda: Libro de Reclamaciones con todo lo que pide Culqi | implementado | web (por defecto) | — |
| REQ-345 | Progreso: la racha en una sola tarjeta | implementado | web (por defecto) | — |
| REQ-346 | Entreno: repetir un entreno pasado y guardarlo para elegirlo otro día | implementado | web (por defecto) | — |
| REQ-347 | Nutrición: "Registrar comida" alineado | implementado | web (por defecto) | — |
| REQ-348 | Racha: compartir envía tu invitación | implementado | web (por defecto) | — |
| REQ-349 | Nutrición: restricciones vigentes, rechazo con reemplazo y continuidad semanal | implementado | web (por defecto) | — |
| REQ-350 | Facturación: el aviso de plan de la web vende los planes en soles con Culqi | implementado | web (por defecto) | — |
| REQ-351 | Facturación: correos de vencimiento con enlace a los planes | implementado — requiere acción humana | web (por defecto) | — |
| REQ-352 | Web pública en / y app en /app | implementado | web (por defecto) | — |
| REQ-353 | Portada sin beta; la beta solo en /beta | implementado | web (por defecto) | — |
| REQ-354 | Legales de la suscripción con semana gratis | implementado | web (por defecto) | — |
| REQ-355 | Motor de suscripción mensual con Culqi | implementado | web (por defecto) | — |
| REQ-356 | /registro con tarjeta y semana gratis | implementado | web (por defecto) | — |
| REQ-357 | Gestionar la suscripción y sus correos | implementado | web (por defecto) | — |
| REQ-358 | Entreno: reemplazar una rutina actualiza el nombre, los visuales y Hoy | implementado | web (por defecto) | — |
| REQ-359 | Coach: conocer, revisar y guardar la rutina semanal | implementado | web (por defecto) | — |
| REQ-360 | Nutrición: la semana nueva repite lo que comes los días que cumples tu meta | implementado | web (por defecto) | — |
| REQ-361 | Avisos: "Ahora no" no calla la racha | implementado | web (por defecto) | — |
| REQ-362 | Nutrición: registrar alimentos por unidades | implementado | web (por defecto) | — |
| REQ-363 | Nutrición: configurar unidades enteras por alimento | implementado | web (por defecto) | — |
| REQ-364 | Hoy: acción principal y agenda plegable | implementado | web (por defecto) | — |
| REQ-365 | Navegación inferior flotante | implementado | web (por defecto) | — |
| REQ-366 | Hoy: sugerencia de técnica | implementado | web (por defecto) | — |
| REQ-367 | Hoy: avisos plegables | implementado | web (por defecto) | — |
| REQ-368 | Hoy: elegir entrenamiento en descanso | implementado | web (por defecto) | — |
| REQ-369 | Perfil: Entreno vuelve al alto de REQ-279 | implementado | web (por defecto) | — |
| REQ-370 | Web pública: conservar el origen de campaña hasta la compra | implementado | web (por defecto) | — |
| REQ-371 | Web pública: inscripción corta al club en /unete | implementado | web (por defecto) | — |
| REQ-372 | Avisos: la prueba del horario no depende de la fecha | implementado | web (por defecto) | — |
| REQ-373 | Consola de administración para escritorio | implementado | web (por defecto) | — |
| REQ-374 | Beta: separar las opciones de «Dónde se rompe» | implementado | web (por defecto) | — |
| REQ-375 | Acceso: mostrar el progreso al entrar | implementado | web (por defecto) | — |
| REQ-376 | Web pública: píxel de Meta para medir la campaña de diciembre | implementado — requiere acción humana | web (por defecto) | — |
| REQ-377 | Nutrición: variedad semanal y una sola entrada de preparación | implementado | web (por defecto) | — |
| REQ-378 | Coach: espera conversacional y sugerencias que respetan la petición | implementado | web (por defecto) | — |
| REQ-379 | Recuperar la racha después de uno o dos días fallados | implementado | web (por defecto) | — |
| REQ-380 | Compartir una imagen de la racha en redes sociales | implementado | web (por defecto) | — |
| REQ-381 | Tienda: cobro en dólares para Chile y Colombia | implementado | web (por defecto) | — |
| REQ-382 | Administración: acciones de usuarios con estado visible, reset por correo y cortesía con coach | implementado | web (por defecto) | — |
| REQ-383 | Recordatorios: resolver el timeout recurrente del cron | implementado | web (por defecto) | — |
| REQ-384 | Administración: el correo de recuperación abre la app | implementado | web (por defecto) | — |
| REQ-385 | Onboarding: entrenar sin fuerza es una opción más | implementado | web (por defecto) | — |
| REQ-386 | Onboarding: elegir qué entrenas cada día | implementado | web (por defecto) | — |
| REQ-387 | Entreno: indoor cycling como actividad | implementado | web (por defecto) | — |
| REQ-388 | Onboarding: volver atrás en cada paso sin buscar el botón | implementado | web (por defecto) | — |
| REQ-389 | Onboarding corto: primera semana en 3 pantallas | implementado | web (por defecto) | — |
| REQ-390 | Completar el perfil de a pocos desde Hoy | implementado | web (por defecto) | — |
| REQ-391 | Cortesías anteriores: coach completo sin volver a otorgar acceso | implementado | web (por defecto) | — |
| REQ-392 | Hoy: un solo mensaje bajo la acción principal | implementado | web (por defecto) | — |
| REQ-393 | Hoy: la bienvenida de regreso es el saludo | implementado | web (por defecto) | — |
| REQ-394 | Hoy: «Tu día» muestra comida y entreno | implementado | web (por defecto) | — |
| REQ-395 | Hoy: check-in claro y placeholder legible | implementado | web (por defecto) | — |
| REQ-396 | Entreno: «Iniciar entreno» como acción principal, sin «sesión» | implementado | web (por defecto) | — |
| REQ-397 | Nutrición: comida vacía sin «Sin asignar» ni «Otra opción» | implementado | web (por defecto) | — |
| REQ-398 | Onboarding: errores junto al campo y todos a la vez | implementado | web (por defecto) | — |
| REQ-399 | Acceso: error del login junto al campo | implementado | web (por defecto) | — |
| REQ-400 | Lenguaje: entreno y macros sin jerga | implementado | web (por defecto) | — |
| REQ-401 | Tienda: entrar a la app desde el encabezado | implementado | web (por defecto) | — |
| REQ-402 | Perfil: el aviso de actividad ligera no interrumpe | implementado | web (por defecto) | — |
| REQ-403 | Perfil: un guardado de fondo no revierte lo que el usuario acaba de guardar | implementado | web (por defecto) | — |
| REQ-404 | Nutrición: los primeros días se registra, sin menú sugerido | implementado | web (por defecto) | — |
| REQ-405 | Nutrición: resumen de cómo comes y cambios sugeridos | implementado | web (por defecto) | REQ-404 |
| REQ-406 | Nutrición: el primer menú repite lo que registraste | implementado | web (por defecto) | REQ-405 |
| REQ-407 | Nutrición: tus comidas propias entran al menú | implementado | web (por defecto) | REQ-406 |
| REQ-408 | Entreno: la misma rutina de fuerza todas las semanas del plan | implementado | web (por defecto) | — |
| REQ-409 | Entreno: carga y repeticiones sugeridas para hoy | implementado | web (por defecto) | REQ-408 |
| REQ-410 | Entreno: el plan nuevo conserva tu rutina | implementado | web (por defecto) | REQ-408, REQ-409 |
| REQ-411 | Nutrición: cuentas con historial ven «Así comes» sin periodo | pendiente | web (por defecto) | REQ-407 |
| REQ-412 | Nutrición: el menú aprende de lo que cumples | pendiente | web (por defecto) | REQ-411 |
| REQ-413 | Nutrición: sugerencias de mejora en el check-in semanal | pendiente | web (por defecto) | REQ-412 |
| REQ-414 | Entreno: la rutina se ajusta a lo que cumples | pendiente | web (por defecto) | REQ-410 |
| REQ-415 | Hoy: «Plan de hoy» como lista con avance del día | implementado | web (por defecto) | — |
| REQ-416 | Hoy: «Esta semana» con cumplimiento por día | implementado | web (por defecto) | REQ-415 |
| REQ-417 | Entreno: el reproductor muestra una serie a la vez | implementado | web (por defecto) | — |
| REQ-418 | Entreno: vista previa por bloques con la última vez | implementado | web (por defecto) | REQ-409 (para mostrar «Hoy») |
| REQ-419 | Nutrición: cada comida es una tarjeta con su plato y un solo «Registrar» | implementado | web (por defecto) | — |
| REQ-420 | Progreso: una métrica a la vez con su evolución | implementado | web (por defecto) | — |
| REQ-421 | Perfil: resumen arriba y cada sección con su estado | implementado | web (por defecto) | — |
| REQ-422 | Avisos en una ventana emergente | implementado | web (por defecto) | — |
| REQ-423 | Perfil arriba a la derecha y menú de cuatro pestañas | implementado | web (por defecto) | — |

## B. Migración nativa

Al corte, hay 64 tareas de agente, 12 decisiones humanas y ningún REQ etiquetado `Cliente: nativo`. Los `paths` y el estado están en el JSON y la especificación de cada tarea está en el backlog. [Runbook nativo](../NATIVE_AGENT.md) · [JSON](../native-migration.json) · [Backlog nativo](native-migration/BACKLOG.md).

| ID | Título | Estado | Tipo | Deps |
| --- | --- | --- | --- | --- |
| NAT-01 | Inventario del dominio que vive en index.html y plan de extracción | hecho | agente | — |
| NAT-02 | Validador de portabilidad de módulos puros (Node/Hermes, sin DOM) | hecho | agente | — |
| NAT-03 | Extraer modelo de día a js/day-model.js | hecho | agente | NAT-01, NAT-02 |
| NAT-04 | Extraer calendario de ciclo y metas a js/plan-calendar.js | pendiente | agente | NAT-01, NAT-02 |
| NAT-05 | Extraer racha, adherencia y recap a js/progress-metrics.js | pendiente | agente | NAT-01, NAT-02 |
| NAT-06 | Extraer cola offline y sync de day_log/weight_log a js/sync-queue.js con storage inyectado | pendiente | agente | NAT-01, NAT-02 |
| NAT-07 | Extraer cliente de /api/* a js/api-client.js con baseUrl y token inyectados | hecho | agente | NAT-01, NAT-02 |
| NAT-08 | Extraer modelo de perfil y onboarding a js/profile-model.js | pendiente | agente | NAT-01, NAT-02 |
| NAT-09 | Extraer orquestación de preparación de planes a js/plan-orchestrator.js | pendiente | agente | NAT-03, NAT-04, NAT-07, NAT-08 |
| NAT-10 | API lista para clientes nativos: cabeceras de cliente/versión, config nativa y analytics | pendiente | agente | — |
| NAT-11 | Push nativo: tokens de dispositivo, suscripción y envío vía Expo Push | pendiente | agente | — |
| NAT-12 | Deep links y Universal/App Links para correos de auth | pendiente | agente | NAT-H2 |
| NAT-13 | Contingencia: entitlements de compras de tienda (solo si NAT-H12 activa la compra integrada) | pendiente | agente | NAT-H12 |
| NAT-14 | Compatibilidad del servidor y los datos con versiones anteriores de la app | pendiente | agente | NAT-06, NAT-07, NAT-10, NAT-08 |
| NAT-15 | Estabilizar los fixtures temporales del gate de recordatorios | hecho | agente | — |
| NAT-20 | Scaffold de la app Expo en native/ con TS, expo-router, lint, tests y perfiles EAS | hecho | agente | NAT-H1 |
| NAT-21 | Puente tipado hacia los módulos de dominio de la raíz | bloqueado | agente | NAT-20, NAT-02, NAT-72 |
| NAT-22 | Design system Evolv nativo: tokens, tipografías y componentes base | pendiente | agente | NAT-20, NAT-70, NAT-73 |
| NAT-23 | Auth y sesión: login, recuperación, compra/invitación y cierre de sesión | pendiente | agente | NAT-20, NAT-21, NAT-70, NAT-73, NAT-78 |
| NAT-24 | Capa de datos offline: repositorios, cola de sync y aislamiento por usuario | pendiente | agente | NAT-21, NAT-23, NAT-06, NAT-07, NAT-70, NAT-73 |
| NAT-25 | Shell de navegación, tabs y gating auth → consentimiento → onboarding → app | pendiente | agente | NAT-22, NAT-23, NAT-70 |
| NAT-26 | Telemetría y reporte de errores sin datos sensibles | pendiente | agente | NAT-25, NAT-10 |
| NAT-27 | CI nativo en GitHub Actions (typecheck, lint, tests, validadores compartidos) | hecho | agente | NAT-20 |
| NAT-28 | Validador REQ-31 y de cobro fuera de la app para textos de la app nativa | hecho | agente | NAT-20 |
| NAT-29 | Vincular el proyecto Expo/EAS real de Evolv | hecho | agente | NAT-20 |
| NAT-30 | Onboarding, consentimientos y evaluación de seguridad | pendiente | agente | NAT-25, NAT-24, NAT-08, NAT-71 |
| NAT-31 | Preparación del primer ciclo (nutrición + entreno) con progreso y reintento | pendiente | agente | NAT-30, NAT-09 |
| NAT-32 | Hoy: anillo de macros, comidas, entreno del día, racha y avisos | pendiente | agente | NAT-25, NAT-24, NAT-03, NAT-04, NAT-05, NAT-71 |
| NAT-33 | Nutrición del día: marcar, cambiar comida, rehacer opciones, extras, recientes/favoritas, alimento por gramos | pendiente | agente | NAT-32 |
| NAT-34 | Nutrición semanal: preparar semana, revisión, lista de compras y aplicar | pendiente | agente | NAT-33, NAT-09 |
| NAT-35 | Estimar comida con foto y preguntas de aclaración | pendiente | agente | NAT-33 |
| NAT-36 | Dictado por voz para registrar comidas | pendiente | agente | NAT-33 |
| NAT-37 | Entreno: plan semanal, detalle de sesión (series × reps) y demostraciones | pendiente | agente | NAT-25, NAT-24, NAT-04, NAT-71 |
| NAT-38 | Reproductor de entreno nativo: descansos, recuperación, segundo plano, keep-awake | pendiente | agente | NAT-37 |
| NAT-39 | Preparar, revisar y activar plan de entrenamiento; cambiar semana o sesión | pendiente | agente | NAT-37, NAT-09 |
| NAT-40 | Progreso: peso, grasa, gráfico, racha, adherencia y check-in semanal | pendiente | agente | NAT-25, NAT-24, NAT-05, NAT-71 |
| NAT-41 | Cierre de ciclo con foto de progreso privada y siguiente desafío | pendiente | agente | NAT-40, NAT-30 |
| NAT-42 | Perfil: secciones, guardado con aviso de cambios, recalcular objetivos, cerrar sesión | pendiente | agente | NAT-30 |
| NAT-43 | Privacidad y cuenta: exportar datos, borrar cuenta, retirar consentimientos | pendiente | agente | NAT-42, NAT-10, NAT-H11 |
| NAT-44 | Notificaciones: permiso, registro de token, preferencias y apertura por deep link | pendiente | agente | NAT-11, NAT-42 |
| NAT-45 | Mi plan sin compra dentro de la app: estado del acceso y actualizar | pendiente | agente | NAT-24, NAT-25, NAT-70 |
| NAT-46 | Coach conversacional | pendiente | agente | NAT-32, NAT-07, NAT-70, NAT-76 |
| NAT-47 | Tour inicial y estados vacíos | pendiente | agente | NAT-32, NAT-33, NAT-37, NAT-40, NAT-42 |
| NAT-48 | Accesibilidad: tamaños dinámicos, lectores de pantalla, movimiento reducido | pendiente | agente | NAT-47 |
| NAT-49 | Aviso de versión mínima y actualización | pendiente | agente | NAT-25, NAT-10 |
| NAT-50 | Apple Health / Health Connect: peso y entrenos | pendiente | agente | NAT-63, NAT-H4 |
| NAT-51 | Widgets de racha y macros | pendiente | agente | NAT-63 |
| NAT-52 | Entreno en curso visible fuera de la app (Live Activity / notificación persistente) | pendiente | agente | NAT-63, NAT-38 |
| NAT-60 | Completar y estabilizar los flujos E2E sobre el arnés de NAT-79 | pendiente | agente | NAT-30, NAT-32, NAT-33, NAT-38, NAT-79 |
| NAT-61 | Convivencia web ↔ nativo con la misma cuenta | pendiente | agente | NAT-24, NAT-33, NAT-38, NAT-40, NAT-75 |
| NAT-62 | Borrador de fichas de tienda y formularios de privacidad/salud | pendiente | agente | NAT-70 |
| NAT-63 | Preparar release beta: perfiles EAS, versionado, canal OTA y checklist | pendiente | agente | NAT-H2, NAT-H5, NAT-H6, NAT-60, NAT-61, NAT-43, NAT-H12 |
| NAT-64 | Publicación OTA escalonada con controles previos | pendiente | agente | NAT-14, NAT-26, NAT-27, NAT-28, NAT-49, NAT-63 |
| NAT-70 | Aplicar la revisión 2026-11-16 al plan: grafo, alcances y documentos de cobro | hecho | agente | — |
| NAT-71 | Rebasar la matriz de paridad contra la web actual | pendiente | agente | NAT-70 |
| NAT-72 | Verificación en dispositivo sin cuentas de tienda: perfiles EAS y prueba de arranque en CI | hecho | agente | NAT-20, NAT-27 |
| NAT-73 | Instalar de una vez los módulos nativos del allowlist y elegir el almacenamiento | hecho | agente | NAT-20 |
| NAT-74 | Simulación de dos clientes sobre el motor de sync | pendiente | agente | NAT-06 |
| NAT-75 | Sync sin pérdida entre clientes: escritura condicional por revisión y relectura al volver | pendiente | agente | NAT-74 |
| NAT-76 | Acceso sin venta de punta a punta: servidor, cliente compartido, validador y páginas legales | pendiente | agente | — |
| NAT-77 | Clasificar los módulos de js/ y hacer que el dominio nuevo nazca compartido | pendiente | agente | NAT-02 |
| NAT-78 | Configuración por entorno en la app: URL de la API por perfil y configuración remota | pendiente | agente | NAT-20, NAT-29 |
| NAT-79 | Arnés E2E temprano: API simulada y flujo de inicio de sesión con Maestro | pendiente | agente | NAT-72, NAT-23, NAT-25, NAT-78 |
| NAT-80 | Build mínimo para validar con las tiendas: contenido, configuración y lista de envío | pendiente | agente | NAT-23, NAT-25, NAT-45, NAT-49, NAT-62, NAT-78, NAT-H9 |
| NAT-H1 | Aprobar ADR-001: Expo / React Native en native/ | hecho | decisión humana | — |
| NAT-H2 | Cuentas Apple Developer y Google Play; bundle id y Team ID | pendiente | decisión humana | NAT-H1 |
| NAT-H3 | Modelo de cobro dentro de las apps (compra integrada vs. sin compra in-app) | hecho | decisión humana | — |
| NAT-H4 | Revisión legal de privacidad para tiendas y excepción acotada a REQ-31 | pendiente | decisión humana | — |
| NAT-H5 | Credenciales Expo/EAS, Firebase (FCM) y llave APNs | pendiente | decisión humana | NAT-H1, NAT-H2 |
| NAT-H6 | Aplicar en producción las migraciones SQL de la migración nativa | pendiente | decisión humana | NAT-11 |
| NAT-H7 | Aprobar fichas de tienda, capturas, clasificación y formularios de privacidad | pendiente | decisión humana | NAT-62, NAT-H4 |
| NAT-H8 | Go/no-go: envío a beta y a público | pendiente | decisión humana | NAT-63, NAT-H7, NAT-64 |
| NAT-H9 | Decisiones de producto para la app sin venta | hecho | decisión humana | — |
| NAT-H10 | Cliente principal y alcance de la beta | pendiente | decisión humana | NAT-71 |
| NAT-H11 | Entorno de pruebas y URLs de redirección de Auth para la app | pendiente | decisión humana | — |
| NAT-H12 | Validación temprana con las tiendas | pendiente | decisión humana | NAT-80, NAT-H2, NAT-H5 |

### Decisiones humanas abiertas

- **NAT-H2, NAT-H4 y NAT-H5.** Cuentas y firma de tiendas, revisión legal de privacidad y credenciales de push. Expo/EAS ya está vinculado. [Decisiones](native-migration/decisions.md).
- **NAT-H6, NAT-H7 y NAT-H8.** Aplicar migraciones en producción, aprobar las fichas de tienda y resolver el paso a beta y a público. [Decisiones](native-migration/decisions.md).
- **NAT-H10, NAT-H11 y NAT-H12.** Registrar el cierre de cliente principal y paridad tras NAT-71, habilitar el entorno de pruebas y registrar el resultado real con las tiendas. [Decisiones](native-migration/decisions.md).

### Inconsistencias para revisar con Jonathan

- **NAT-H10.** AGENTS.md y la bitácora de decisiones registran la decisión del 3 de diciembre. El JSON conserva `pendiente` porque el cierre formal depende de NAT-71. El plan todavía presenta la decisión como futura. [AGENTS.md](../AGENTS.md) · [Decisiones](native-migration/decisions.md) · [Plan](native-migration/PLAN.md).
- **NAT-H12.** La decisión D-8 indica que el primer envío externo se hará con la beta completa. El backlog aún indica enviar el build mínimo de NAT-80 y el grafo exige NAT-H12 antes de NAT-63, que prepara la beta. Falta conciliar cuándo se hace el envío y cuándo se registra su resultado. [Decisiones](native-migration/decisions.md) · [Backlog nativo](native-migration/BACKLOG.md) · [Grafo](../native-migration.json).
- **NAT-21.** Su nota de bloqueo todavía indica que Expo/EAS no está vinculado. NAT-29 figura `hecho` y NAT-72 aporta una prueba verde de Android. El procedimiento de NAT-21 aún exige evidencia de iOS y revisión de ambas plataformas para el cierre. [Grafo](../native-migration.json) · [Prueba en dispositivo](native-migration/device-smoke.md).
- **NAT-01 y NAT-15.** Sus títulos difieren entre JSON y Markdown. NAT-01 usa `index.html` en el JSON y `app/index.html` en el backlog. NAT-15 tiene dos redacciones para el mismo alcance. La tabla usa el título del JSON. [Grafo](../native-migration.json) · [Backlog nativo](native-migration/BACKLOG.md).
- **REQ-60, REQ-127 y REQ-254.** La secuencia activa los enumera como trabajo manual pendiente, pero sus fichas declaran `implementado`. REQ-254 conserva una acción humana para aplicar SQL. [Ledger](../REQUIREMENTS.md) · [Historial](requirements-history.md#req-254).

### Otras fuentes revisadas

- **MyFitnessPal.** REQ-268 a REQ-276 figuran implementados en el ledger. El commit `10f9f2e` (PR #46) está en `main`. [Backlog competitivo](competitive/2026-10-22-myfitnesspal/BACKLOG.md).
- La búsqueda de rutas versionadas por `backlog|requirement|todo|roadmap` encontró estos backlogs, el ledger, su historial, evidencia de QA y el selector. El análisis de Modo CEO documenta la serie REQ-415 a REQ-423, ya implementada. [Análisis de Modo CEO](competitive/2026-11-24-modo-ceo/README.md).
