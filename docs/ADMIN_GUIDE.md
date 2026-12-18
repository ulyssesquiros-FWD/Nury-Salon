# Guía de Administración y Operación Diaria — Nury's Salon

## 1. Primer Ingreso y Configuración
1. Al abrir la aplicación por primera vez, el sistema solicita crear la **única cuenta administradora inicial**.
2. Seguidamente aparece el asistente de personalización (nombre comercial, teléfono, dirección, horarios de atención, días laborales y días de recordatorio). Los campos opcionales pueden completarse después en **Ajustes**.

## 2. Flujo Diario Recomendado
- **Inicio (Dashboard):** Revisar saludo y resumen de Nury AI, citas de hoy, próximos recordatorios en **Seguimiento rápido** e ingresos del día.
- **Agenda:** Consultar citas en vista Día, Semana o Mes. Al finalizar una cita, presionar **Completar y cobrar** para generar el ingreso sin duplicar registros.
- **Ingresos y Pagos pendientes:** Registrar servicios sin cita o abonos parciales. Cuando llegue un recordatorio, usar **Sí, ya pagó**, **No ha pagado**, **Registrar abono**, **Posponer** o **Ver historial**.
- **Gastos y Proveedores:** Registrar compras simples o con varios productos y adjuntar fotografía/PDF del comprobante.
- **Finanzas:** Revisar la diferencia entre **Flujo neto de caja** (dinero recibido menos gastos pagados) y **Resultado operativo estimado** (ventas menos gastos registrados), y exportar reportes en Excel o PDF.
- **Nury AI:** Hacer preguntas sobre el negocio en lenguaje cotidiano.

## 3. Monitoreo Técnico Rápido
- **Estado del sistema:** Consultar `GET /api/v1/health` para comprobar conexión MySQL, zona horaria (`America/Costa_Rica`), `uptimeSeconds`, última corrida del motor de recordatorios (`scheduler.lastExecution`) y estado de DeepSeek.
- **Actualizar el sistema en producción:**
  1. Ejecutar backup previo (`backup-mysql.sh`).
  2. Aplicar nuevas migraciones si existen (`npx sequelize-cli db:migrate`).
  3. Desplegar nueva imagen de backend y frontend.
  4. Verificar `/api/v1/health`.
