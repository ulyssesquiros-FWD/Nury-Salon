# ADR-003: Arquitectura y Almacenamiento de Datos

- **Estado:** Aceptado
- **Fecha:** 2026-12-17

## Contexto
La aplicación maneja cobros reales, pagos parciales, deudas de clientas y gastos en moneda costarricense (`CRC`) en zona horaria `America/Costa_Rica`.

## Decisión
1. **Motor y despliegue:** MySQL 8.0 en Docker Compose con volumen persistente (`nurys_salon_mysql_data`), puerto externo `3307` y usuario dedicado `nurys_app`.
2. **Migraciones explícitas:** Todo cambio de esquema pasa por migraciones de Sequelize (`backend/src/database/migrations/`). Queda prohibido `sequelize.sync({ alter: true })` o `{ force: true }`.
3. **Tipos monetarios:** Todos los importes financieros usan `DECIMAL(12,2)`. Prohibido `FLOAT` o `DOUBLE`.
4. **Integridad anti-duplicados:** `service_transactions.appointment_id` es `UNIQUE` (permitiendo múltiples `NULL` en ventas sin cita) para impedir ingresos duplicados por una misma cita.
5. **Precios históricos:** Los precios vigentes al momento de la operación se copian en `appointment_services.unit_price` y `service_transaction_items.unit_price` para que cambios futuros en el catálogo no alteren el historial.
6. **Eliminación lógica y auditoría:** Las tablas financieras y operativas críticas conservan `deleted_at` (`paranoid: true`) y registran cambios en `activity_logs`.
7. **Zona horaria:** Todas las operaciones y trabajos programados operan en `America/Costa_Rica` (`-06:00`).
