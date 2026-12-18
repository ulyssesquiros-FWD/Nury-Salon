# Nury's Salon — Smart Beauty Management

Plataforma web de administración inteligente para salón de belleza, diseñada para ser extremadamente simple en el día a día y profesional en su arquitectura interna.

## Arquitectura General

- **Frontend:** React + Vite + TypeScript + React Router + Axios + Tailwind CSS (`frontend/`).
- **Backend:** Node.js + Express + Sequelize ORM + Zod + bcrypt + JWT (`backend/`).
- **Base de datos:** MySQL 8.0 en Docker Compose con volumen persistente y puerto externo `3307` (`docker-compose.yml`).
- **IA:** `AIService` desacoplado (DeepSeek + fallback determinístico en backend; Fase 4).

## Requisitos Previos

- Node.js 20+ (probado en Node.js v24)
- npm 10+
- Docker Desktop (para MySQL 8)

## Estado Actual (Fases 1 a 6 + Identidad Oficial, Voz, Mobile-First y GitHub)

- **Fase 1 — Fundamentos:** Docker Compose + MySQL 8 (`3307`), migraciones explícitas, modelos Sequelize, autenticación `bcrypt` + JWT, configuración inicial del salón y layout responsive.
- **Fase 2 — Operaciones:** **Clientas**, **Catálogo de servicios**, **Agenda y citas**, **Ingresos** y **Pagos**.
- **Fase 3 — Gestión Financiera:** **Gastos y compras multiproducto**, **Proveedores**, **Dashboard Financiero** y **Exportación Excel (.xlsx) y PDF**.
- **Fase 4 — Nury AI:** Asistente de gestión con **DeepSeek API** (validada en vivo con `deepseek-flash`) y **fallback determinístico**, bienvenida asíncrona diaria/mañana y chat con 11 herramientas de solo lectura.
- **Fase 5 — Automatizaciones y Seguimiento:** Motor `node-cron` con recuperación tras reinicios y bloqueo MySQL (`GET_LOCK`), secuencia de recordatorios (Días 1, 3, 7 e intervalo configurable), **Centro de Notificaciones** sin duplicados, 5 acciones rápidas de seguimiento en **Pagos pendientes** y preparación desacoplada para **WhatsApp Business Platform**.
- **Fase 6 — Preparación para Producción:** Dockerfiles multi-stage, Nginx SPA, entorno `docker-compose.staging.yml`, manifiestos Railway (`backend/railway.json`, `frontend/railway.json`), soporte TLS MySQL, `graceful shutdown`, healthcheck enriquecido, respaldos cifrados **AES-256-GCM** (`scripts/backup-crypto.js`, `scripts/r2-sync.sh`, `scripts/backup-mysql.*`, `scripts/restore-mysql.*`), auditoría de dependencias y guías operativas.
- **Evolución Oficial — Identidad, Voz, Mobile-First, PWA y GitHub:**
  - **Identidad oficial Black, Ivory & Red Beauty:** Logotipo original e iconos en `frontend/src/assets/brand/`, `favicon.png` y PWA (`manifest.json`, `sw.js`, iconos 192/512 sin caché de API ni finanzas).
  - **Mobile-First (`390x844`, `768x1024`, `1280x800`):** Navegación inferior con botón central de voz **Nury Voz** accesible desde toda la plataforma.
  - **Nury AI Voz Bidireccional:** Reconocimiento `WebSpeechRecognitionProvider` (`es-CR` / `es-ES`) + endpoint opcional `/api/v1/voice/transcribe` en memoria + entrada de texto alternativa, respuestas habladas TTS (`BrowserTextToSpeechProvider`), contexto multi-turno, desambiguación de clientas y confirmación humana obligatoria mediante `actionToken` único.
  - **GitHub & CI:** Repositorio oficial `https://github.com/ulyssesquiros-FWD/Nury-Salon.git` con ramas `main`, `develop`, `feature/*` y workflow `.github/workflows/ci.yml`.

## Documentación Técnica, Producción y Gobernanza
- [AGENTS.md](AGENTS.md)
- [Inventario del Sistema](docs/INVENTORY.md)
- [Comparativa de Proveedores (Hosting)](docs/HOSTING_COMPARISON.md)
- [Arquitectura Railway, Staging y Costos](docs/RAILWAY_ARCHITECTURE.md)
- [Auditoría de Dependencias](docs/DEPENDENCY_AUDIT.md)
- [Informe de Cierre Preproducción](docs/PREPRODUCTION_CLOSURE_REPORT.md)
- [Guía de Despliegue a Producción](docs/DEPLOY_GUIDE.md)
- [Estrategia de Respaldos y Recuperación](docs/BACKUP_RECOVERY.md)
- [Guía de Administración Diaria](docs/ADMIN_GUIDE.md)
- [Solución de Problemas](docs/TROUBLESHOOTING.md)
- [Política de Seguridad](docs/SECURITY.md)
- [ADR-005: Producción y Despliegue](docs/ADR-005-produccion-y-despliegue.md)
- [ADR-006: Voz Bidireccional, Identidad, Mobile-First y GitHub](docs/ADR-006-voz-y-mobile-first.md)
- [Registro de Riesgos](docs/RISK_REGISTER.md)
- [ADRs (001 a 006)](docs/ADR-006-voz-y-mobile-first.md)

### Motor Automático de Recordatorios (`America/Costa_Rica`)
- Se ejecuta automáticamente al iniciar el servidor (recuperación de recordatorios atrasados) y cada hora mediante `node-cron` en zona horaria `America/Costa_Rica`.
- Evita duplicados mediante restricciones `UNIQUE(dedup_key)` en `payment_reminders` y `notifications`, además de bloqueo distribuido en MySQL y bitácora en `job_executions`.
- Los días iniciales (`1, 3, 7`), el intervalo posterior (`7` días), el horario y los tipos de aviso se configuran desde **Ajustes**.

### Configuración de Nury AI (DeepSeek)
En `backend/.env` configura:
```env
DEEPSEEK_API_KEY=tu_api_key_de_deepseek
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-flash
AI_ENABLED=true
AI_TIMEOUT_MS=15000
AI_MAX_TOKENS=700
```
Si `DEEPSEEK_API_KEY` queda vacío o la API externa falla, Nury AI responde automáticamente usando el motor determinístico local con datos reales de MySQL.

## Guía de Ejecución Local

### 1. Configurar variables de entorno
Copia los archivos de ejemplo si aún no existen:
- Raíz: `.env.example` → `.env`
- Backend: `backend/.env.example` → `backend/.env`
- Frontend: `frontend/.env.example` → `frontend/.env`

### 2. Levantar MySQL 8 con Docker Compose
```powershell
docker compose up -d
```
Espera a que el estado sea `healthy`:
```powershell
docker compose ps
```
MySQL quedará disponible en `127.0.0.1:3307` con la base de datos `nurys_salon` (y `nurys_salon_test` para pruebas) y el usuario `nurys_app`.

### 3. Instalar dependencias, migrar y cargar catálogo base
```powershell
cd backend
npm install
npx sequelize-cli db:migrate
npx sequelize-cli db:seed:all
```

### 4. Iniciar el Backend
```powershell
cd backend
npm run dev
```
El API quedará escuchando en `http://localhost:4000/api/v1`.

### 5. Iniciar el Frontend
En otra terminal:
```powershell
cd frontend
npm install
npm run dev
```
Abre `http://localhost:5173`. Si es la primera vez que entras, el sistema te guiará para crear la primera cuenta administradora y completar la configuración inicial del salón.

## Ejecutar Pruebas y Build

### Pruebas del Backend (sobre `nurys_salon_test` en MySQL 8 real)
```powershell
cd backend
npm run db:migrate:test
npm test
```

### Build de Producción del Frontend
```powershell
cd frontend
npm run build
```

## Documentación Técnica y Gobernanza
- [AGENTS.md](AGENTS.md)
- [Inventario del Sistema](docs/INVENTORY.md)
- [ADR-001: Arquitectura y Proveedores de IA](docs/ADR-001-arquitectura-y-ia.md)
- [ADR-002: IA vs. Decisiones Humanas](docs/ADR-002-ia-vs-decisiones-humanas.md)
- [ADR-003: Arquitectura y Almacenamiento de Datos](docs/ADR-003-arquitectura-y-datos.md)
- [ADR-005: Producción y Despliegue](docs/ADR-005-produccion-y-despliegue.md)
- [ADR-006: Voz Bidireccional, Identidad, Mobile-First y GitHub](docs/ADR-006-voz-y-mobile-first.md)
- [Registro de Riesgos](docs/RISK_REGISTER.md)
- [Política de Seguridad](docs/SECURITY.md)
