# Guía de Solución de Problemas — Nury's Salon

| Síntoma | Causa probable | Cómo verificar y resolver |
| --- | --- | --- |
| El Dashboard muestra datos pero Nury AI dice *"Resumen local"* | `DEEPSEEK_API_KEY` no está configurada, excedió `AI_TIMEOUT_MS` o la API devolvió error. | Revisa `GET /api/v1/health` (`ai.deepseekConfigured`) y los logs del backend buscando `[Nury AI]`. El salón sigue operando con el fallback determinístico. |
| Error `401` o cierre inesperado de sesión | El token JWT expiró (`12h` por defecto) o cambió `JWT_SECRET`. | Inicia sesión nuevamente en `/login`. Asegúrate de no rotar `JWT_SECRET` sin avisar en producción. |
| Error CORS en navegador | `CORS_ORIGIN` en backend no coincide con el dominio exacto HTTPS del frontend. | Verifica `CORS_ORIGIN` en variables del backend (incluir esquema `https://` y sin `/` al final). |
| No se generan recordatorios nuevos | `SCHEDULER_ENABLED=false`, la deuda tiene saldo `0`, o ya existe recordatorio para ese día (`dedup_key`). | Consulta `GET /api/v1/health` (`scheduler.lastExecution`) o ejecuta manualmente como admin `POST /api/v1/reminders/run-now`. |
| Al abrir un comprobante devuelve `404` | Se reinició un contenedor sin volumen persistente en `UPLOADS_DIR`. | Verifica que `UPLOADS_DIR` (`/app/uploads`) esté montado en un volumen persistente en producción/staging. |
| Error al conectar con MySQL (`TLS` / `caching_sha2_password`) | Desajuste en `DB_SSL` entre desarrollo local sin TLS y MySQL administrado con TLS. | En local usa `DB_SSL=false`; en MySQL administrado en nube usa `DB_SSL=true`. |
