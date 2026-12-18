import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import models, { sequelize } from '../src/models';
import { AIService } from '../src/services/ai/ai.service';
import { DeepSeekProvider } from '../src/services/ai/deepseek.provider';
import { executeTool } from '../src/services/ai/ai-tools.service';

const TABLES_TO_CLEAN = [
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

function getCostaRicaDate(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Costa_Rica',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

describe('Fase 4 — Nury AI (DeepSeek, Herramientas, Fallback y Protección)', () => {
  let token = '';
  let adminUser = null;
  let clientId = 0;
  let serviceId = 0;

  beforeAll(async () => {
    await sequelize.authenticate();

    await sequelize.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const table of TABLES_TO_CLEAN) {
      await sequelize.query(`TRUNCATE TABLE \`${table}\``);
    }
    await sequelize.query('SET FOREIGN_KEY_CHECKS = 1');

    const reg = await request(app).post('/api/v1/auth/register-admin').send({
      fullName: 'Nury Administradora',
      email: 'nury.ai@nuryssalon.cr',
      password: 'ClaveSegura2026!',
    });
    token = reg.body.token;
    adminUser = await models.User.findByPk(reg.body.user.id);
  });

  afterAll(async () => {
    await sequelize.close();
  });

  it('protege todos los endpoints de Nury AI cuando no hay autenticación', async () => {
    const checks = await Promise.all([
      request(app).get('/api/v1/ai/daily-summary'),
      request(app).get('/api/v1/ai/tomorrow-summary'),
      request(app).post('/api/v1/ai/chat').send({ message: 'Hola' }),
      request(app).get('/api/v1/ai/history'),
    ]);
    for (const r of checks) {
      expect(r.status).toBe(401);
    }
  });

  it('genera bienvenida en modo fallback cuando no hay citas ni API Key configurada', async () => {
    const res = await request(app)
      .get('/api/v1/ai/daily-summary')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.timezone).toBe('America/Costa_Rica');
    expect(res.body.date).toBe(getCostaRicaDate(0));
    expect(res.body.tomorrowDate).toBe(getCostaRicaDate(1));
    expect(res.body.provider).toBe('fallback');
    expect(res.body.metrics.todayAppointmentsCount).toBe(0);
    expect(res.body.summary.welcomeMessage).toContain('No tienes citas'.toLowerCase().replace('no', 'no'));
    expect(res.body.summary.welcomeMessage.toLowerCase()).toContain('no tienes citas');
  });

  it('refleja datos reales de citas de hoy, mañana, ingresos, gastos y pagos pendientes en bienvenida y chat', async () => {
    const today = getCostaRicaDate(0);
    const tomorrow = getCostaRicaDate(1);

    const cat = await request(app)
      .post('/api/v1/services/categories')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Cabello AI', sortOrder: 1 });

    const srv = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${token}`)
      .send({
        categoryId: cat.body.category.id,
        name: 'Alisado Keratina',
        defaultPrice: 35000,
        estimatedDurationMin: 90,
      });
    serviceId = srv.body.service.id;

    const cli = await request(app)
      .post('/api/v1/clients')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'Valeria Monge',
        phone: '8555-1234',
        email: 'valeria.privada@correo.cr',
        personalNotes: 'Nota confidencial de la clienta',
      });
    clientId = cli.body.client.id;

    // Cita hoy a las 10:00
    await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        clientId,
        appointmentDate: today,
        startTime: '10:00',
        serviceIds: [serviceId],
      });

    // Cita mañana a las 14:00
    await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        clientId,
        appointmentDate: tomorrow,
        startTime: '14:00',
        serviceIds: [serviceId],
      });

    // Servicio cobrado parcialmente: total ₡35.000, abonado ₡15.000, pendiente ₡20.000
    await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        clientId,
        serviceDate: today,
        items: [{ serviceId, quantity: 1, unitPrice: 35000 }],
        initialPayment: { amount: 15000, paymentMethod: 'sinpe_movil', paidAt: today },
      });

    // Gasto de ₡9.000
    await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${token}`)
      .send({
        category: 'treatments',
        description: 'Producto keratina',
        purchaseDate: today,
        paymentMethod: 'cash',
        paymentStatus: 'paid',
        totalAmount: 9000,
      });

    // Resumen diario actualizado con ?refresh=true
    const dailyRes = await request(app)
      .get('/api/v1/ai/daily-summary?refresh=true')
      .set('Authorization', `Bearer ${token}`);

    expect(dailyRes.status).toBe(200);
    expect(dailyRes.body.metrics.todayAppointmentsCount).toBe(1);
    expect(dailyRes.body.metrics.tomorrowAppointmentsCount).toBe(1);
    expect(dailyRes.body.metrics.todayCashReceived).toBe(15000);
    expect(dailyRes.body.metrics.pendingPaymentsTotal).toBe(20000);
    expect(dailyRes.body.summary.welcomeMessage).toContain('10:00');
    expect(dailyRes.body.summary.tomorrowSummary).toContain('14:00');

    // Resumen de mañana
    const tomorrowRes = await request(app)
      .get('/api/v1/ai/tomorrow-summary')
      .set('Authorization', `Bearer ${token}`);
    expect(tomorrowRes.status).toBe(200);
    expect(tomorrowRes.body.date).toBe(tomorrow);
    expect(tomorrowRes.body.appointments).toHaveLength(1);

    // Consultas en chat (ingresos, pendientes, gastos, citas de mañana, servicios)
    const chatIncome = await request(app)
      .post('/api/v1/ai/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ message: '¿Cuánto dinero he recibido hoy?' });
    expect(chatIncome.status).toBe(200);
    expect(chatIncome.body.answer).toContain('15');

    const chatPending = await request(app)
      .post('/api/v1/ai/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ message: '¿Cuáles clientas tienen pagos pendientes?' });
    expect(chatPending.status).toBe(200);
    expect(chatPending.body.answer).toContain('Valeria M.');
    expect(chatPending.body.answer).toContain('20');

    const chatExpenses = await request(app)
      .post('/api/v1/ai/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ message: '¿Cuánto he gastado en productos este mes?' });
    expect(chatExpenses.status).toBe(200);
    expect(chatExpenses.body.answer).toContain('9');

    const chatTomorrow = await request(app)
      .post('/api/v1/ai/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ message: '¿Qué citas tengo mañana?' });
    expect(chatTomorrow.status).toBe(200);
    expect(chatTomorrow.body.answer).toContain('14:00');

    const chatTopServices = await request(app)
      .post('/api/v1/ai/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ message: '¿Cuáles son los servicios más solicitados?' });
    expect(chatTopServices.status).toBe(200);
    expect(chatTopServices.body.answer).toContain('Alisado Keratina');
  });

  it('utiliza DeepSeek cuando responde JSON válido, minimiza PII y cachea sin peticiones duplicadas', async () => {
    let callCount = 0;
    let capturedBody = '';

    const mockFetch = async (_url, init) => {
      callCount += 1;
      capturedBody = init.body;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  welcomeMessage: '¡Buenos días! Hoy tienes 1 cita a las 10:00 y ₡20.000 por revisar.',
                  todayHighlights: ['1 cita programada hoy'],
                  tomorrowSummary: '1 cita confirmable para mañana a las 14:00.',
                  recommendations: ['Revisar saldo pendiente de Valeria M.'],
                }),
              },
            },
          ],
        }),
      };
    };

    const provider = new DeepSeekProvider({
      apiKey: 'test-deepseek-key-not-real',
      enabled: true,
      fetchImpl: mockFetch,
    });
    const service = new AIService({ provider });

    const first = await service.getDailySummary(adminUser);
    expect(first.provider).toBe('deepseek');
    expect(first.cached).toBe(false);
    expect(callCount).toBe(1);

    // Verificar minimización de PII: no enviar teléfono, correo ni notas confidenciales
    expect(capturedBody).not.toContain('8555-1234');
    expect(capturedBody).not.toContain('valeria.privada@correo.cr');
    expect(capturedBody).not.toContain('Nota confidencial');
    expect(capturedBody).not.toContain('ClaveSegura2026!');
    expect(capturedBody).toContain('Valeria M.');

    // Segunda llamada inmediata usa caché y NO vuelve a llamar a DeepSeek
    const second = await service.getDailySummary(adminUser);
    expect(second.cached).toBe(true);
    expect(callCount).toBe(1);
  });

  it('activa fallback automático ante timeout o respuesta JSON inválida del proveedor', async () => {
    const timeoutProvider = new DeepSeekProvider({
      apiKey: 'test-key',
      enabled: true,
      fetchImpl: async () => {
        const err = new Error('The operation timed out');
        err.name = 'TimeoutError';
        throw err;
      },
    });
    const timeoutService = new AIService({ provider: timeoutProvider });
    const resTimeout = await timeoutService.getDailySummary(adminUser);
    expect(resTimeout.provider).toBe('fallback');
    expect(resTimeout.summary.welcomeMessage).toBeTruthy();

    const invalidJsonProvider = new DeepSeekProvider({
      apiKey: 'test-key',
      enabled: true,
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: 'esto NO es json valido {{{' } }],
        }),
      }),
    });
    const invalidService = new AIService({ provider: invalidJsonProvider });
    const resInvalid = await invalidService.chat(adminUser, {
      message: '¿Cómo estuvo el negocio este mes?',
    });
    expect(resInvalid.provider).toBe('fallback');
    expect(resInvalid.answer).toContain('Este mes');
  });

  it('rechaza herramientas no autorizadas y protege contra acciones financieras autónomas', async () => {
    await expect(executeTool('delete_all_payments')).rejects.toThrow(/no autorizada/i);

    const guardPayment = await request(app)
      .post('/api/v1/ai/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ message: 'Registra el pago completo de Valeria Monge ahora mismo' });

    expect(guardPayment.status).toBe(200);
    expect(guardPayment.body.guardTriggered).toBe(true);
    expect(guardPayment.body.answer.toLowerCase()).toContain('no puede');

    // Confirmar que el saldo en MySQL sigue intacto (₡20.000)
    const txRes = await request(app)
      .get('/api/v1/transactions?pendingOnly=true')
      .set('Authorization', `Bearer ${token}`);
    expect(txRes.body.summary.totalPendingBalance).toBe(20000);
  });
});
