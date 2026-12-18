# INVENTORY.md — Inventario del Sistema (Fases 1 a 6 + Voz, Identidad, PWA y GitHub)

## 1. Infraestructura, Respaldos, PWA y CI/CD
- `docker-compose.yml`: Servicio `mysql:8.0` (`nurys_salon_mysql`), puerto `3307:3306`, volumen `nurys_salon_mysql_data`, healthcheck.
- `docker-compose.staging.yml` y `.env.staging.example`: Entorno aislado de staging (MySQL `3308`, Backend `4100`, Frontend Nginx `8080`, volúmenes dedicados).
- `backend/railway.json` y `frontend/railway.json`: Manifiestos de despliegue Railway con healthchecks `/api/v1/health` y `/`.
- `.github/workflows/ci.yml`: Pipeline CI (guardia de secretos/archivos prohibidos, migraciones y 42 pruebas backend sobre MySQL 8, build frontend y auditoría npm).
- `scripts/backup-crypto.js`, `scripts/backup-mysql.{ps1,sh}`, `scripts/restore-mysql.{ps1,sh}`, `scripts/r2-sync.sh`: Respaldo y restauración con cifrado autenticado **AES-256-GCM**, validación SHA-256 y sincronización R2/S3 (retención 14 días).
- `frontend/public/manifest.json`, `frontend/public/sw.js`, `frontend/public/favicon.png`, `frontend/public/icons/icon-{192,512}.png` y `frontend/src/assets/brand/*`: Identidad oficial **Black, Ivory & Red Beauty** y soporte PWA.

## 2. Entidades de Base de Datos (18 tablas)
1. `users` — Cuentas de acceso (`admin`, `staff`).
2. `business_settings` — Configuración general del salón, moneda `CRC`, zona horaria `America/Costa_Rica`, días de recordatorio, intervalo posterior, horario y preferencias de notificaciones.
3. `clients` — Directorio de clientas (`is_active` + `deleted_at`, unicidad por teléfono).
4. `service_categories` — Categorías de servicios (6 base sembradas).
5. `services` — Catálogo de servicios y precios predeterminados (`DECIMAL(12,2)`).
6. `appointments` — Citas programadas y estados operativos.
7. `appointment_services` — Servicios incluidos en cada cita con precio y duración históricos.
8. `service_transactions` — Operaciones de ingresos por servicios (`appointment_id` `UNIQUE`).
9. `service_transaction_items` — Líneas de servicios cobrados con precio histórico.
10. `payments` — Transacciones individuales de abono o pago total.
11. `suppliers` — Proveedores de productos del salón (`description`, `is_active`).
12. `expenses` — Compras y gastos del salón (`paid_at`, `receipt_url`, `deleted_at`).
13. `expense_items` — Detalle de productos por gasto (`unit`, `quantity`, `unit_price`, `line_total`).
14. `payment_reminders` — Seguimiento y recordatorios de cuentas pendientes (`dedup_key` único, `balance_snapshot`, `executed_at`).
15. `notifications` — Centro de notificaciones internas con `dedup_key` único.
16. `activity_logs` — Bitácora de auditoría de operaciones críticas.
17. `ai_interactions` — Registro de resúmenes y consultas con Nury AI.
18. `job_executions` — Bitácora de ejecuciones, bloqueos y recuperación del motor automático.

## 3. Endpoints Activos (Fases 1 a 5)

### Salud, Autenticación y Configuración (Fase 1)
- `GET /api/v1/health`
- `GET /api/v1/auth/setup-status`, `POST /api/v1/auth/register-admin`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout`
- `GET /api/v1/settings`, `PUT /api/v1/settings`
- `GET /api/v1/dashboard/summary`

### Operaciones (Fase 2)
- `GET/POST/PUT /api/v1/clients`, `GET /api/v1/clients/:id`, `PATCH /api/v1/clients/:id/status`
- `GET/POST/PUT /api/v1/services/categories`, `GET/POST/PUT /api/v1/services`, `PATCH /api/v1/services/:id/status`
- `GET/POST/PUT /api/v1/appointments`, `GET /api/v1/appointments/:id`, `PATCH /api/v1/appointments/:id/status`
- `GET/POST/DELETE /api/v1/transactions`, `GET /api/v1/transactions/:id`
- `GET/POST /api/v1/payments`

### Finanzas, Gastos y Proveedores (Fase 3)
- `GET/POST/PUT /api/v1/suppliers`, `GET /api/v1/suppliers/:id`, `PATCH /api/v1/suppliers/:id/status`
- `GET/POST/PUT/DELETE /api/v1/expenses`, `GET /api/v1/expenses/:id`, `PATCH /api/v1/expenses/:id/pay`, `POST/GET /api/v1/expenses/:id/receipt`
- `GET /api/v1/finance/overview`, `GET /api/v1/finance/reports`, `GET /api/v1/finance/export/excel`, `GET /api/v1/finance/export/pdf`

### Inteligencia Artificial y Voz Bidireccional — Nury AI (Fase 4 + Voz)
- `GET /api/v1/ai/daily-summary` (admite `?refresh=true`, caché por firma de contexto)
- `GET /api/v1/ai/tomorrow-summary`
- `POST /api/v1/ai/chat`
- `GET /api/v1/ai/history`
- `GET /api/v1/voice/capabilities`, `POST /api/v1/voice/transcribe` (en memoria, máx. 5 MB), `POST /api/v1/voice/interpret`, `POST /api/v1/voice/confirm`, `POST /api/v1/voice/cancel`

### Automatizaciones y Notificaciones (Fase 5)
- `GET /api/v1/reminders/pending-followup`, `GET /api/v1/reminders`, `GET /api/v1/reminders/transaction/:transactionId/history`
- `POST /api/v1/reminders/:id/confirm-paid`, `POST /api/v1/reminders/:id/confirm-unpaid`, `POST /api/v1/reminders/:id/postpone`, `POST /api/v1/reminders/run-now` (`admin`)
- `GET /api/v1/notifications`, `GET /api/v1/notifications/unread-count`, `PATCH /api/v1/notifications/:id/status`, `POST /api/v1/notifications/mark-all-seen`

## 4. Módulos Frontend Activos
- `SetupAdminPage`, `OnboardingPage`, `LoginPage`, `SettingsPage` (incluye configuración de recordatorios y preferencias de avisos).
- `DashboardPage` (bienvenida asíncrona de Nury AI, seguimiento rápido y datos reales), `ClientsPage`, `ServicesPage`, `AgendaPage`, `TransactionsPage`.
- `PendingPaymentsPage` (5 acciones: *Sí, ya pagó*, *No ha pagado*, *Registrar abono*, *Posponer*, *Ver historial* y mensaje sugerido).
- `NotificationsPage` (Centro de notificaciones paginado con filtros y badge en navegación).
- `ExpensesPage`, `FinancePage` y `NuryAiPage` (incluye `VoiceAssistant` embebido y modal global desde navegación móvil/escritorio, `useVoiceAssistant`, `speechRecognition.provider` y `tts.provider`).
