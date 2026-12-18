import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { sequelize } from '../src/models';
import { runAutomationCycle } from '../src/services/automation/reminder-engine.service';
import backupCrypto from '../../scripts/backup-crypto.js';

const TABLES_TO_CLEAN = [
  'job_executions',
  'ai_interactions',
  'activity_logs',
  'notifications',
  'payment_reminders',
  'expense_items',
  'expenses',
  'suppliers',
  'payments',
  'service_transaction_items',
  'service_transactions',
  'appointment_services',
  'appointments',
  'services',
  'service_categories',
  'clients',
  'business_settings',
  'users',
];

describe('Fase 6 — Preparación para Producción, Seguridad, Archivos y Monitoreo', () => {
  let token = '';
  let expenseId = 0;

  beforeAll(async () => {
    await sequelize.authenticate();

    await sequelize.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const table of TABLES_TO_CLEAN) {
      await sequelize.query(`TRUNCATE TABLE \`${table}\``);
    }
    await sequelize.query('SET FOREIGN_KEY_CHECKS = 1');

    const reg = await request(app).post('/api/v1/auth/register-admin').send({
      fullName: 'Nury Administradora',
      email: 'nury.prod@nuryssalon.cr',
      password: 'ClaveSegura2026!',
    });
    token = reg.body.token;

    const expRes = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${token}`)
      .send({
        category: 'hair_products',
        description: 'Shampoo profesional',
        purchaseDate: '2026-12-18',
        paymentMethod: 'cash',
        paymentStatus: 'paid',
        totalAmount: 18500,
      });
    expenseId = expRes.body.expense.id;
  });

  afterAll(async () => {
    await sequelize.close();
  });

  it('expone healthcheck enriquecido sin revelar secretos ni credenciales y con cabeceras Helmet', async () => {
    await runAutomationCycle({ trigger: 'healthcheck_test' });

    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.database).toBe('connected');
    expect(res.body.timezone).toBe('America/Costa_Rica');
    expect(typeof res.body.uptimeSeconds).toBe('number');
    expect(res.body.scheduler.lastExecution).toBeDefined();
    expect(res.body.scheduler.lastExecution.status).toBe('completed');
    expect(typeof res.body.ai.deepseekConfigured).toBe('boolean');

    // Cabeceras de seguridad Helmet
    expect(res.headers['x-content-type-options']).toBe('nosniff');

    // Sin exposición de secretos
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain('JWT_SECRET');
    expect(serialized).not.toContain('DB_PASSWORD');
    expect(serialized).not.toContain('NurysApp');
  });

  it('protege subida y descarga de comprobantes por autenticación y tipo de archivo', async () => {
    const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    // Sin token debe bloquearse con 401
    const unauthUpload = await request(app)
      .post(`/api/v1/expenses/${expenseId}/receipt`)
      .attach('receipt', fakePng, { filename: 'comprobante.png', contentType: 'image/png' });
    expect(unauthUpload.status).toBe(401);

    // Archivo no permitido (.js / text/javascript) debe rechazarse con 400
    const badFile = await request(app)
      .post(`/api/v1/expenses/${expenseId}/receipt`)
      .set('Authorization', `Bearer ${token}`)
      .attach('receipt', Buffer.from('console.log(1)'), {
        filename: 'script.js',
        contentType: 'application/javascript',
      });
    expect(badFile.status).toBe(400);

    // Subida válida autenticada
    const okUpload = await request(app)
      .post(`/api/v1/expenses/${expenseId}/receipt`)
      .set('Authorization', `Bearer ${token}`)
      .attach('receipt', fakePng, { filename: 'factura.png', contentType: 'image/png' });
    expect(okUpload.status).toBe(200);
    expect(okUpload.body.expense.receiptUrl).toMatch(/^receipt-.*\.png$/);

    // Descarga sin token debe bloquearse (sin URL pública permanente)
    const unauthDownload = await request(app).get(`/api/v1/expenses/${expenseId}/receipt`);
    expect(unauthDownload.status).toBe(401);

    // Descarga autenticada funciona
    const okDownload = await request(app)
      .get(`/api/v1/expenses/${expenseId}/receipt`)
      .set('Authorization', `Bearer ${token}`);
    expect(okDownload.status).toBe(200);
    expect(okDownload.headers['content-type']).toContain('image/png');
  });

  it('aplica política CORS permitiendo el origen configurado y rechazando orígenes externos', async () => {
    const allowed = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:5173');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');

    const blocked = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://sitio-no-autorizado.example');
    expect(blocked.status).toBe(500);
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('cifra y autentica respaldos con AES-256-GCM detectando manipulaciones de 1 byte', () => {
    const key = 'ClaveRespaldoPruebaGCM_2026_Segura!';
    const payload = Buffer.from('CREATE TABLE nurys_test (id INT); -- datos reales simulados', 'utf8');

    const enc1 = backupCrypto.encryptBuffer(payload, key);
    const enc2 = backupCrypto.encryptBuffer(payload, key);

    // Cabecera NSB1 y IV/salt únicos por respaldo
    expect(enc1.subarray(0, 4).toString('ascii')).toBe('NSB1');
    expect(enc1.equals(enc2)).toBe(false);

    // Descifrado íntegro idéntico byte a byte
    const decrypted = backupCrypto.decryptBuffer(enc1, key);
    expect(decrypted.equals(payload)).toBe(true);

    // Manipulación de 1 byte en el texto cifrado debe fallar por AuthTag GCM
    const tamperedCipher = Buffer.from(enc1);
    tamperedCipher[tamperedCipher.length - 1] ^= 0xff;
    expect(() => backupCrypto.decryptBuffer(tamperedCipher, key)).toThrow();

    // Manipulación de 1 byte en el authTag (bytes 32..47) debe fallar
    const tamperedTag = Buffer.from(enc1);
    tamperedTag[32] ^= 0x01;
    expect(() => backupCrypto.decryptBuffer(tamperedTag, key)).toThrow();

    // Manipulación de cabecera AAD debe fallar
    const tamperedHeader = Buffer.from(enc1);
    tamperedHeader[3] = 0x32; // NSB2
    expect(() => backupCrypto.decryptBuffer(tamperedHeader, key)).toThrow();

    // Clave incorrecta o demasiado corta debe rechazarse
    expect(() => backupCrypto.decryptBuffer(enc1, 'ClaveIncorrecta_2026_OtraClave!')).toThrow();
    expect(() => backupCrypto.encryptBuffer(payload, 'corta')).toThrow();
  });
});
