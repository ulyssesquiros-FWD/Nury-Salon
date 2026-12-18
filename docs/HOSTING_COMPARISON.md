# Comparativa de Proveedores de Producción — Nury's Salon

Evaluación de infraestructura para ejecutar:
1. **Frontend React + Vite** (estático / SPA).
2. **Backend Node.js + Express** (incluyendo `node-cron` persistente).
3. **MySQL 8 administrado** con almacenamiento persistente y backups automáticos.
4. **Almacenamiento persistente para comprobantes** (o bucket S3/R2 privado).

> **Nota:** Esta comparativa presenta precios de referencia mensuales (USD) para dimensionamiento de un salón individual y no implica ninguna contratación realizada.

---

## 1. Comparativa de Opciones

| Criterio | Opción A: **Railway (Hobby / Pro)** | Opción B: **Render + MySQL Administrado (Aiven / DO)** | Opción C: **VPS Administrado (Hetzner / DigitalOcean) + Docker Compose** |
| --- | --- | --- | --- |
| **Costo mensual estimado** | **~\$10 – \$18 USD/mes** (plan Hobby \$5 + uso de RAM/CPU para Node + MySQL + volumen) | **~\$22 – \$32 USD/mes** (Render Starter \$7 + MySQL administrado \$15–\$19 + Static Site \$0) | **~\$6 – \$12 USD/mes** (VPS 2 vCPU / 2–4 GB RAM + backups automáticos del VPS ~\$1.20) |
| **MySQL 8 administrado** | Sí (servicio nativo en el mismo proyecto y red privada interna) | No nativo (requiere servicio externo como Aiven, DigitalOcean o PlanetScale) | Contenedor MySQL 8 propio o DB administrada separada |
| **Backups automáticos** | Snapshots de volumen en Railway (recomendado complementar con `backup-mysql.sh` diario) | Incluidos en el proveedor de MySQL administrado (7–14 días según plan) | Snapshots semanales/diarios del VPS + cron diario con `backup-mysql.sh` |
| **Volumen persistente (comprobantes)** | Sí (Volume montado en `/app/uploads`) | En Render Starter requiere Disk adicional (~\$0.25/GB) y deshabilita zero-downtime | Disco local persistente nativo del VPS o bucket privado S3/R2 |
| **TLS / HTTPS y Dominio propio** | Automático (Let's Encrypt) al conectar dominio | Automático (Let's Encrypt) en Render | Automático con Caddy / Nginx + Certbot (o Cloudflare) |
| **Logs y Monitoreo** | Integrados en el panel web por servicio | Integrados en el panel web | Docker logs / journald (requiere revisión por SSH o agente) |
| **`node-cron` 24/7** | Sí (proceso Node continuo, sin suspensión en Hobby/Pro) | Sí en Starter (\$7); **no funciona** en plan gratuito (se suspende por inactividad) | Sí (24/7 continuo) |
| **Facilidad de mantenimiento** | **Muy alta** (despliegue directo desde GitHub, mínima administración) | Alta (dos paneles distintos: Render + proveedor MySQL) | Media (requiere administrar actualizaciones de sistema operativo Linux) |

---

## 2. Recomendación Fundamentada

### Opción recomendada para lanzamiento inicial: **Railway**
1. **Todo en un solo panel:** Frontend estático (o Nginx), Backend Node.js con `node-cron` siempre activo, MySQL 8 en red privada interna y volumen persistente para `/app/uploads` conviven en un mismo proyecto.
2. **Costo contenido (~10 a 18 USD/mes):** significativamente menor que combinar Render Starter + una base MySQL administrada externa.
3. **Cero mantenimiento de servidor Linux:** TLS automático, reinicio automático en caídas, healthchecks con `/api/v1/health` y despliegue controlado por rama.
4. **Complemento recomendado de backups:** programar el script `scripts/backup-mysql.sh` enviando respaldos cifrados diarios a un bucket privado (p. ej. Cloudflare R2 o S3) para mantener retención de 14 días independiente del proveedor.

### Alternativa si se busca máximo ahorro con control técnico: **VPS (DigitalOcean / Hetzner) + Docker Compose**
- Costo de ~\$6 a \$12 USD/mes, pero requiere mantenimiento básico de Ubuntu, firewall (`ufw`), Certbot/Caddy y cron de respaldo.
