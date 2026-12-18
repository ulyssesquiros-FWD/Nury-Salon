# RISK_REGISTER.md — Registro de Riesgos

| ID | Riesgo | Impacto | Probabilidad | Mitigación Implementada / Planificada |
| --- | --- | --- | --- | --- |
| R-01 | Conflicto de puertos con MySQL local futuro (`3306`) | Medio | Media | Docker Compose expone el puerto externo `3307` mapeado al `3306` interno. |
| R-02 | Pérdida de datos al reiniciar contenedor MySQL | Alto | Baja | Volumen persistente nombrado `nurys_salon_mysql_data` en `docker-compose.yml`. |
| R-03 | Errores de redondeo en montos `CRC` | Alto | Media | Uso estricto de `DECIMAL(12,2)` en todas las tablas financieras y cálculos consistentes. |
| R-04 | Doble registro de ingresos al editar/completar cita | Alto | Media | Restricción `UNIQUE` en `service_transactions.appointment_id` + validación transaccional en backend. |
| R-05 | Exposición de secretos o API Keys en GitHub/Frontend | Crítico | Baja | `.gitignore` excluye `.env`; variables de IA y DB viven solo en backend. |
| R-06 | Indisponibilidad, timeout o respuesta inválida de DeepSeek API | Medio | Media | `AIService` aplica timeout configurable (`AI_TIMEOUT_MS`), 1 reintento en errores transitorios, validación Zod (`AIResponseValidator`) y fallback determinístico (`AIFallbackService`); el Dashboard nunca se bloquea. |
| R-07 | Desfase de fechas de citas y recordatorios | Medio | Media | Estándar `America/Costa_Rica` (`-06:00`) configurado en MySQL, Node.js y Sequelize. |
| R-08 | Complejidad excesiva en la UI para uso diario | Alto | Media | Diseño guiado por simplicidad: dashboard limpio, formularios cortos y acciones claras en español. |
| R-09 | Exposición de datos personales (PII) o consumo excesivo de tokens IA | Medio | Baja | Minimización de nombres (`Nombre I.`) sin teléfonos/correos hacia DeepSeek, límite `AI_MAX_TOKENS` y caché por firma de contexto evitando peticiones duplicadas. |
| R-10 | Recordatorios o notificaciones duplicadas ante reinicios o concurrencia | Alto | Baja | Clave única `dedup_key` en BD, mutex en proceso, `GET_LOCK` en MySQL, tabla `job_executions` y recuperación de atrasados al arranque. |
| R-11 | Envío automático no autorizado por WhatsApp | Alto | Baja | `WhatsAppBusinessProvider` deshabilitado por defecto; solo genera texto sugerido para revisión humana hasta configuración oficial explícita. |
| R-12 | Pérdida de comprobantes en sistema de archivos efímero | Alto | Media | `UPLOADS_DIR` configurable hacia volumen persistente en Docker/nube y respaldo automático incluido en `scripts/backup-mysql.*`. |
| R-13 | Múltiples réplicas ejecutando cron duplicado | Alto | Media | `SCHEDULER_ENABLED=false` configurable para réplicas web adicionales + `GET_LOCK` sobre conexión dedicada en MySQL. |
| R-14 | Alertas `npm audit` en dependencias transitivas (`tar`/`exceljs`/`zod@3`) | Bajo | Media | Analizadas en `DEPENDENCY_AUDIT.md`: `tar` solo ocurre en install-time de `bcrypt`; `exceljs` solo escribe reportes; `zod` acotado por `2mb` y `.max()`. |
| R-15 | Conexión real a DeepSeek validada en desarrollo (`deepseek-flash`), pendiente de replica en Railway Staging/Prod | Bajo | Baja | `npm run verify:deepseek -- --strict` ya validado en vivo (2,456 ms); replicar clave en Variables de Railway y mantener `AIFallbackService`. |
| R-16 | Navegadores móviles sin soporte nativo `Web Speech API` (`SpeechRecognition`) | Medio | Media | Detección automática de compatibilidad, proveedor opcional `/api/v1/voice/transcribe` desacoplado e entrada manual de texto siempre visible en `VoiceAssistant`. |
| R-17 | Ejecución financiera errónea por error de transcripción de voz o homonimia de clientas | Alto | Media | Desambiguación obligatoria ante múltiples clientas (`disambiguation`), tarjeta visual con monto y saldos anterior/posterior y `actionToken` de un solo uso en `/voice/confirm`. |
| R-18 | Privacidad del micrófono y caché PWA con datos sensibles | Medio | Baja | Micrófono jamás se activa al abrir la app (`continuous = false`), audios nunca se guardan en disco (`memoryStorage`), y `sw.js` excluye todas las rutas `/api/*`. |
