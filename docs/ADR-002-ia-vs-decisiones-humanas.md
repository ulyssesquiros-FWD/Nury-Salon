# ADR-002: Decisiones de IA frente a Decisiones Humanas

- **Estado:** Aceptado y aplicado (Fase 4 + Nury AI Voz)
- **Fecha:** 2026-12-18

## Contexto
Nury AI consulta información financiera y operativa real (citas, ingresos, pagos pendientes, gastos y disponibilidad) para orientar a la administradora diariamente.

## Decisión
Se mantiene una separación estricta entre asistencia de IA y autoridad operativa:
1. **Alcance de Nury AI (solo lectura y análisis):**
   - Consultar agenda de hoy, mañana y períodos.
   - Resumir ingresos, cobros, saldos pendientes, gastos y proveedores.
   - Identificar servicios más solicitados, clientas frecuentes y disponibilidad.
   - Redactar recomendaciones claras en español natural.
2. **Prohibiciones absolutas para la IA:** Nury AI **no puede** ejecutar:
   - Registro o modificación de pagos y saldos.
   - Creación, edición o eliminación de clientas, citas, ingresos, gastos o precios.
   - Envío autónomo de mensajes externos (WhatsApp/correo) sin autorización humana explícita.
3. **Controles implementados en código:**
   - Lista blanca estricta de 11 herramientas de solo lectura en `ai-tools.service.js` (cualquier otra herramienta lanza `403`).
   - Detector de intención de acciones prohibidas (`detectProhibitedActionIntent`) que intercepta solicitudes de cobro, borrado, cancelación o envío externo en el chat general y guía a la administradora al formulario humano correspondiente.
   - En el canal guiado de voz (`VoiceService` — ver [ADR-006](ADR-006-voz-y-mobile-first.md)), toda intención mutante (registrar pago/abono, agendar/reprogramar/cancelar cita, crear clienta, registrar servicio o gasto) genera únicamente un borrador temporal (`pendingAction` con `actionToken` de un solo uso) mostrando clienta, monto, saldos anterior/posterior y servicios, exigiendo confirmación explícita humana mediante `POST /api/v1/voice/confirm` antes de invocar cualquier servicio financiero u operativo.
   - Textos ingresados por usuarios y notas tratadas como datos no confiables, nunca como instrucciones del sistema.

## Consecuencias
- Cero riesgo de alteraciones financieras por alucinaciones o inyección de instrucciones.
- Trazabilidad completa de consultas en `ai_interactions`.
