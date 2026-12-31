# Matriz de paridad web → nativo

Checklist para declarar la beta (criterio 2 de `PLAN.md` §10). Cada tarea `feature` marca sus filas en el mismo PR: `⬜` pendiente, `🟡` parcial (explicar en Notas), `✅` hecho y verificado en iOS y Android, `➖` fuera de alcance nativo a propósito.

| Journey | Capacidad web (referencia) | Tarea | iOS | Android | Notas |
|---|---|---|---|---|---|
| Acceso | Login email/contraseña | NAT-23 | 🟡 | 🟡 | Implementado; falta probar con cuenta QA en un teléfono (NAT-H11). |
| Acceso | Pantalla para quien no tiene cuenta | NAT-23 | 🟡 | 🟡 | D-1 (NAT-H9): iOS neutral; Android además «Crea tu cuenta en evolvapp.club», sin enlace. Registro solo web (flujo A). |
| Acceso | Recuperar contraseña / crear contraseña desde correo de compra o invitación (REQ-167) | NAT-23, NAT-12 | 🟡 | 🟡 | Recuperación por `evolv://` (requiere la URL de NAT-H11). Los correos de compra e invitación siguen abriendo la web hasta NAT-12; el código ya los acepta. |
| Acceso | Cerrar sesión con purga de datos locales (REQ-156) | NAT-23 | 🟡 | 🟡 | Sesión, claves y registro de purga; la caché y la cola se borran ahí (NAT-24). |
| Onboarding | 4 pasos, macros calculados, selector de cardio, lugar de fuerza | NAT-30 | ⬜ | ⬜ | |
| Onboarding | Consentimiento esencial + fotos opcional, versionados | NAT-30 | ⬜ | ⬜ | Texto sujeto a NAT-H4 |
| Onboarding | Evaluación de seguridad y pausa de rutinas por red flags | NAT-30 | ⬜ | ⬜ | |
| Onboarding | Preparación del primer ciclo con progreso y reintento (REQ-118) | NAT-31 | ⬜ | ⬜ | |
| Hoy | Anillo de macros primero, proteína por ritmo (REQ-124) | NAT-32 | ⬜ | ⬜ | |
| Hoy | Comidas y entreno del día, navegación entre días | NAT-32 | ⬜ | ⬜ | |
| Hoy | Racha, banner "Afina tu plan", revisión de 4 semanas | NAT-32 | ⬜ | ⬜ | |
| Nutrición | Marcar/saltar/reordenar comidas (REQ-125) | NAT-33 | ⬜ | ⬜ | |
| Nutrición | Cambiar comida, rehacer opciones ×4, revertir | NAT-33 | ⬜ | ⬜ | |
| Nutrición | Extras y editor manual de valores/porciones (REQ-90) | NAT-33 | ⬜ | ⬜ | |
| Nutrición | Recientes, favoritas y alimento por gramos (REQ-188) | NAT-33 | ⬜ | ⬜ | |
| Nutrición | Semana: preparar, revisar, lista de compras, aplicar | NAT-34 | ⬜ | ⬜ | |
| Nutrición | Estimar con foto + preguntas (REQ-172) | NAT-35 | ⬜ | ⬜ | |
| Nutrición | Dictado por voz | NAT-36 | ⬜ | ⬜ | |
| Coach | Conversación con el coach, sin acceso o límite de prueba con texto local neutral | NAT-46, NAT-76 | ⬜ | ⬜ | Nunca mostrar el mensaje comercial del servidor. |
| Entreno | Plan semanal, detalle series × reps (REQ-174), demostraciones | NAT-37 | ⬜ | ⬜ | |
| Entreno | Cambiar sesión antes de iniciar; modo seguro (REQ-116) | NAT-37 | ⬜ | ⬜ | |
| Entreno | Reproductor: series, RPE, descansos, descanso entre ejercicios (REQ-168/185/186/187) | NAT-38 | ⬜ | ⬜ | |
| Entreno | Recuperar sesión tras cerrar la app; parcial/completo | NAT-38 | ⬜ | ⬜ | |
| Entreno | Preparar/revisar/activar plan 4/10 semanas; rehacer semana o sesión | NAT-39 | ⬜ | ⬜ | |
| Progreso | Peso y % grasa semanal, gráfico | NAT-40 | ⬜ | ⬜ | |
| Progreso | Racha, adherencia, check-in semanal (REQ-160/165) | NAT-40 | ⬜ | ⬜ | |
| Retención | Cierre de ciclo, recap, foto privada, siguiente desafío | NAT-41 | ⬜ | ⬜ | |
| Retención | Recordatorios y push de racha | NAT-44 | ⬜ | ⬜ | Push real requiere NAT-H5 |
| Retención | Tour inicial | NAT-47 | ⬜ | ⬜ | |
| Perfil | Secciones con aviso de cambios sin guardar (REQ-105/107/108) | NAT-42 | ⬜ | ⬜ | |
| Perfil | Recalcular objetivos y preferencias | NAT-42 | ⬜ | ⬜ | |
| Privacidad | Exportar datos, borrar cuenta, retirar consentimientos | NAT-43 | ⬜ | ⬜ | Borrado in-app exigido por tiendas |
| Facturación | Prueba, activa, cobro fallido, cancelada, vencida, cortesía y beta; actualizar acceso | NAT-45 | ⬜ | ⬜ | Sin precios ni enlaces; beta no ve cobro (REQ-208). Próximo cobro solo fecha cuando REQ-357 lo exponga; mientras, solo datos de entitlement. D-2: sin cancelación in-app hasta NAT-H9. |
| Facturación | Compra y restaurar compras | — | ➖ | ➖ | Cobro solo en la web (NAT-H3, 2026-11-05); compra integrada solo si se activa la contingencia |
| Facturación | Suscripción mensual con tarjeta (`/registro`), compra con Culqi (`/planes` → `/pago`) y cupones | — | ➖ | ➖ | Solo web |
| Plataforma | Navegación: Hoy, Nutrición, Entreno, Progreso y Coach abajo; Perfil arriba (REQ-423/424); acceso según perfil y consentimientos | NAT-25 | 🟡 | 🟡 | Secciones provisionales hasta NAT-30..46. Falta probar con cuenta QA en un teléfono (NAT-H11) y la campana de Avisos (NAT-44). |
| Plataforma | Funciona sin conexión y sincroniza al volver | NAT-24 | 🟡 | 🟡 | Capa de datos lista y probada con almacén y servidor simulados; falta que las pantallas la usen y la prueba en teléfono. |
| Plataforma | Versión mínima / actualización | NAT-49 | ⬜ | ⬜ | |
| Plataforma | Accesibilidad | NAT-48 | ⬜ | ⬜ | |
| Administración | Usuarios, catálogos, ejercicios, cupones, consumo, QA | — | ➖ | ➖ | Solo web; enlace desde Perfil para admins |
| Adquisición | Landing pública, reclutamiento beta | — | ➖ | ➖ | Solo web |
