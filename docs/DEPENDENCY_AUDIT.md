# Auditoría de Dependencias y Seguridad — Nury's Salon

- **Fecha:** 2026-12-18
- **Alcance:** `backend/` (producción y desarrollo) y `frontend/`
- **Política aplicada:** No ejecutar `npm audit fix --force` ni degradar versiones para maquillar reportes. Solo se aplicó `npm audit fix` sin `--force` (actualización menor de desarrollo `sequelize-cli@6.6.2 -> 6.6.5`), verificando posteriormente las **36 pruebas** existentes (`npm test` verde).
- **Reportes JSON conservados:**
  - [npm-audit-backend-prod.json](audits/npm-audit-backend-prod.json) (`npm audit --omit=dev --json`)
  - [npm-audit-backend-all.json](audits/npm-audit-backend-all.json) (`npm audit --json`)

---

## Resumen Ejecutivo
- **Frontend (`npm audit --omit=dev`):** **0 vulnerabilidades** en 198 paquetes.
- **Backend (`npm audit --omit=dev`):** **12 alertas** (1 crítica, 4 altas, 7 moderadas) sobre 353 paquetes de producción. El comando `npm outdated` confirmó que todas las dependencias afectadas ya están en la última versión compatible dentro de su rama SemVer mayor actual; ninguna tiene solución segura mediante parche menor sin cambio mayor o reemplazo.

Los 12 avisos provienen únicamente de **4 rutas de dependencia**:
1. `bcrypt@5.1.1` → `@mapbox/node-pre-gyp@1.0.11` → `tar@6.2.1` / `rimraf@3.0.2` / `glob@7.2.3` *(solo install/build-time, nunca en runtime HTTP)*.
2. `exceljs@4.4.0` → `archiver@5.3.2` / `zip-stream@4.1.1` / `archiver-utils@2.1.0` / `unzipper@0.10.14` / `uuid@8.3.2` / `glob@7.2.3` *(usamos `ExcelJS` exclusivamente para **escribir/exportar** reportes desde MySQL, nunca para leer `.xlsx`/`.zip` de usuarios)*.
3. `zod@3.25.76` *(dependencia directa; mitigada con `express.json({ limit: '2mb' })` y límites `.max(...)` explícitos en todos los arreglos y cadenas de validación)*.
4. `sequelize@6.37.8` → `uuid@8.3.2` *(dependencia transitiva; solo UUID v4 aleatorio interno)*.

*(Nota sobre desarrollo: `npm audit --json` incluye avisos adicionales en `vitest`/`tinypool`/`@vitest/mocker`, `js-beautify`/`editorconfig`/`minimatch` vía `sequelize-cli`, ninguno de los cuales se instala ni ejecuta en el contenedor de producción con `npm ci --omit=dev`.)*

---

## Inventario Exacto de las 12 Alertas de Producción (`backend`)

| # | Paquete (versión) | Directa / Transitiva y Cadena | Severidad | Avisos oficiales (GHSA / CWE en JSON) | Ruta vulnerable vs. Uso real en Nury's Salon | Corrección disponible y Riesgo | Mitigación aplicada |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `tar` (`6.2.1`) | Transitiva: `bcrypt@5.1.1` → `@mapbox/node-pre-gyp@1.0.11` → `tar@6.2.1` | **Crítica** | 25 GHSAs, principal **GHSA-23hp-3jrh-7fpw** (CWE-770 DoS), **GHSA-34x7-hfp2-rc4v** (CWE-22/59 path traversal), **GHSA-mpg7-vg3p-wc3m** (CWE-22/93 PAX newline) y 22 avisos adicionales de extracción | Extracción de archivos `.tar` no confiables. En Nury's Salon **no se extrae ningún `.tar` en tiempo de ejecución**; solo se usa al compilar/instalar `bcrypt` en Docker build. | `tar >= 8.0.2` (requiere saltar a `bcrypt@6.0.0` mayor o `bcryptjs`). Riesgo medio de cambio mayor en módulo nativo C++. | **Impacto nulo en runtime:** binario compilado durante `docker build` desde registro npm oficial; sin superficie HTTP. |
| 2 | `@mapbox/node-pre-gyp` (`1.0.11`) | Transitiva: `bcrypt@5.1.1` → `@mapbox/node-pre-gyp@1.0.11` | **Alta** | Hereda de `tar` y `rimraf` | Script instalador de binarios nativos de `bcrypt`. | Eliminar vía `bcrypt@6.0.0`. Riesgo medio (cambio mayor). | **Impacto nulo en runtime:** nunca se importa ni invoca desde Express. |
| 3 | `rimraf` (`3.0.2`) | Transitiva: `bcrypt@5.1.1` → `@mapbox/node-pre-gyp@1.0.11` → `rimraf@3.0.2` | **Moderada** | Hereda de `glob` (**GHSA-c6wh-w8c3-cv3g**) | Borrado recursivo en instalación de paquete nativo. | `bcrypt@6.0.0`. Riesgo medio. | **Impacto nulo en runtime.** |
| 4 | `zod` (`3.25.76`) | **Directa** (`backend/package.json`) | **Alta** | **GHSA-mrhx-c7xc-m3w5** (CWE-770: consumo excesivo de memoria al validar colecciones restringidas muy grandes) | Todos los validadores de entrada en `backend/src/validators/*.js`. | `zod >= 4.6.6` (`zod@4.6.7`, salto SemVer mayor con cambios de API). Riesgo alto de regresión en validaciones. | **Mitigado:** `express.json({ limit: '2mb' })` en `src/app.js` y límites `.max(...)` explícitos en todos los arreglos (`serviceIds` máx 30, `items` gasto máx 100, `items` venta máx 50, `history` AI máx 8, `workingDays` máx 7, `reminderDays` máx 10). |
| 5 | `exceljs` (`4.4.0`) | **Directa** (`backend/package.json`) | **Alta** | Hereda de `archiver`, `unzipper`, `uuid` | `finance.export.service.js` (`buildExcelBuffer`) únicamente **crea y exporta** reportes `.xlsx` en memoria. | `npm audit` sugiere downgrade destructivo a `exceljs@1.7.0` (inaceptable y rechazado). | **Mitigado:** prohibido `npm audit fix --force`; jamás se leen ni parsean archivos `.xlsx` externos. |
| 6 | `unzipper` (`0.10.14`) | Transitiva: `exceljs@4.4.0` → `unzipper@0.10.14` | **Alta** | **GHSA-2756-j7rr-9464** (CWE-22 Zip Slip al extraer archivos `.zip`) | Lectura/extracción de archivos `.xlsx`/`.zip`. | Sin parche compatible en `exceljs@4.x` (downgrade a `1.7.0` rechazado). | **Impacto nulo:** ninguna ruta de Express ni servicio llama a lectura de Excel o extracción ZIP con `unzipper`. |
| 7 | `archiver` (`5.3.2`) | Transitiva: `exceljs@4.4.0` → `archiver@5.3.2` | **Moderada** | Hereda de `archiver-utils` y `zip-stream` | Empaquetado ZIP interno de hojas XML generadas por `ExcelJS`. | Sin parche compatible en `exceljs@4.x`. | **Mitigado:** entrada generada 100% internamente desde MySQL/datos propios, sin rutas ni patrones de usuario. |
| 8 | `archiver-utils` (`2.1.0` / `3.0.4`) | Transitiva: `exceljs` → `archiver` / `zip-stream` → `archiver-utils` | **Moderada** | Hereda de `glob` | Utilidad interna de empaquetado ZIP al escribir `.xlsx`. | Sin parche compatible en `exceljs@4.x`. | **Mitigado:** no recibe `cwd`/`root` con llaves controlado por usuarios. |
| 9 | `zip-stream` (`4.1.1`) | Transitiva: `exceljs` → `archiver` → `zip-stream` | **Moderada** | Hereda de `archiver-utils` (`glob`) | Stream ZIP al generar el buffer de exportación Excel. | Sin parche compatible en `exceljs@4.x`. | **Mitigado:** exportación autenticada únicamente para usuarias del salón. |
| 10 | `glob` (`7.2.3`) | Transitiva: `archiver-utils` y `rimraf` | **Moderada** | **GHSA-c6wh-w8c3-cv3g** (CWE-20/693: bypass de `ignore` si la ruta contiene llaves `{}`) | Expansión de patrones glob en utilidades internas. | Sin parche compatible en `exceljs@4.x` ni `bcrypt@5.x`. | **Impacto nulo:** ningún controlador ni servicio pasa entradas de usuario a `glob`. |
| 11 | `uuid` (`8.3.2`) | Transitiva: `sequelize@6.37.8` y `exceljs@4.4.0` | **Moderada** | **GHSA-w5hq-g745-h8pq** (CWE-787/1285: falta verificación de límites en `v3`/`v5`/`v6` al pasar parámetro `buf`) | Generación interna de identificadores en `Sequelize` y `ExcelJS`. | `uuid >= 11.1.1` (requiere cambio mayor de consumidores). | **Impacto nulo:** ni `Nury's Salon`, ni `Sequelize` ni `ExcelJS` pasan buffers externos a `uuid.v3/v5/v6` (solo `v4` aleatorio). |
| 12 | `sequelize` (`6.37.8`) | **Directa** (`backend/package.json`) | **Moderada** | Hereda de `uuid@8.3.2` | ORM principal sobre MySQL 8. | `npm audit` sugiere downgrade destructivo a `sequelize@3.30.0` (inaceptable y rechazado). | **Mantener `6.37.8`:** última versión estable v6; sin impacto por `GHSA-w5hq-g745-h8pq`. |

*Nota sobre CVEs:* Los reportes JSON oficiales de `npm audit` (`auditReportVersion: 2`) listan exclusivamente los identificadores **GHSA** y **CWE** de GitHub Advisory Database; varios avisos recientes (como `zod` `GHSA-mrhx-c7xc-m3w5` y múltiples de `tar`) se publicaron directamente con GHSA sin CVE asignado en el JSON de npm.

---

## Plan de Mantenimiento Post-Lanzamiento
1. En una rama dedicada tras estabilizar producción, planificar actualización mayor controlada a `zod@4.x` y `bcrypt@6.x` (o reemplazo de `exceljs` si no hay parche de sus transitivas) ejecutando la suite completa de regresión.
2. Mantener prohibido `npm audit fix --force` en CI/CD.
