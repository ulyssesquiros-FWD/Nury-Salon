# ADR-004: Motor Automático de Recordatorios, Recuperación y WhatsApp

- **Estado:** Aceptado y en operación (Fase 5)
- **Fecha:** 2026-12-18

## Contexto
Nury's Salon necesita dar seguimiento automático y confiable a saldos pendientes (Día 1, Día 3, Día 7 y seguimiento configurable cada N días), citas próximas y notificaciones internas en `America/Costa_Rica`, incluso si la aplicación estuvo cerrada o si el proceso Node.js se reinició.

## Decisión
1. **Programación + Recuperación al arranque:** `reminder.scheduler.js` ejecuta `runAutomationCycle` mediante `node-cron` cada hora en `America/Costa_Rica` y dispara un ciclo de recuperación al iniciar `server.js`, recuperando recordatorios atrasados por días calendario.
2. **Concurrencia e Idempotencia:**
   - Mutex en memoria + bloqueo distribuido de MySQL (`GET_LOCK` / `RELEASE_LOCK`).
   - Clave única `dedup_key` en `payment_reminders` y `notifications` que impide duplicados ante reinicios o múltiples instancias.
   - Registro auditable de cada corrida en `job_executions`.
3. **Integridad financiera:** El motor de recordatorios **nunca** altera saldos por sí mismo. Toda confirmación de pago ("Sí, ya pagó" / "Registrar abono") delega en `transactionService.registerPayment` dentro de una transacción SQL. Al quedar saldo cero, los recordatorios futuros abiertos se cancelan y las notificaciones relacionadas se resuelven preservando el historial previo.
4. **WhatsApp Business Platform:** Se provee una interfaz desacoplada (`WhatsAppBusinessProvider`) y generación de mensajes sugeridos para revisión humana (`buildPaymentFollowupMessage`), deshabilitada para envío automático por defecto hasta contar con configuración y autorización oficial.
