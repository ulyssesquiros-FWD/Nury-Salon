import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import app from '../src/app';
import models, { sequelize } from '../src/models';
import { runAutomationCycle } from '../src/services/automation/reminder-engine.service';
import { WhatsAppBusinessProvider } from '../src/services/messaging/whatsapp.provider';
import { getCostaRicaDateString, addDaysToDateString } from '../src/utils/date';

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

function crDate(dateStr, time = '09:00:00') {
  return new Date(`${dateStr}T${time}-06:00`);
}

describe('Fase 5 — Automatizaciones, Recordatorios y Centro de Notificaciones', () => {
  let adminToken = '';
  let staffToken = '';
  let clientId = 0;
  let secondClientId = 0;
  let serviceId = 0;
  let txSeqId = 0;
  let txPostponeId = 0;

  beforeAll(async () => {
    await sequelize.authenticate();

    await sequelize.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const table of TABLES_TO_CLEAN) {
      await sequelize.query(`TRUNCATE TABLE \`${table}\``);
    }
    await sequelize.query('SET FOREIGN_KEY_CHECKS = 1');

    const reg = await request(app).post('/api/v1/auth/register-admin').send({
      fullName: 'Nury Administradora',
      email: 'nury.auto@nuryssalon.cr',
      password: 'ClaveSegura2026!',
    });
    adminToken = reg.body.token;

    const staffHash = await bcrypt.hash('StaffPass2026!', 10);
    await models.User.create({
      fullName: 'Asistente Salon',
      email: 'staff.auto@nuryssalon.cr',
      passwordHash: staffHash,
      role: 'staff',
      isActive: true,
    });
    const staffLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'staff.auto@nuryssalon.cr',
      password: 'StaffPass2026!',
    });
    staffToken = staffLogin.body.token;

    const cat = await request(app)
      .post('/api/v1/services/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Tratamientos Auto', sortOrder: 1 });

    const srv = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        categoryId: cat.body.category.id,
        name: 'Botox Capilar',
        defaultPrice: 24000,
        estimatedDurationMin: 60,
      });
    serviceId = srv.body.service.id;

    const c1 = await request(app)
      .post('/api/v1/clients')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ fullName: 'María Rodríguez', phone: '8811-2233' });
    clientId = c1.body.client.id;

    const c2 = await request(app)
      .post('/api/v1/clients')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ fullName: 'Carmen Solís', phone: '8844-5566' });
    secondClientId = c2.body.client.id;
  });

  afterAll(async () => {
    await sequelize.close();
  });

  it('protege endpoints de recordatorios y notificaciones y valida roles', async () => {
    const unauth = await Promise.all([
      request(app).get('/api/v1/reminders'),
      request(app).get('/api/v1/notifications'),
      request(app).get('/api/v1/notifications/unread-count'),
      request(app).post('/api/v1/reminders/run-now'),
    ]);
    for (const r of unauth) expect(r.status).toBe(401);

    const staffRun = await request(app)
      .post('/api/v1/reminders/run-now')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffRun.status).toBe(403);
  });

  it('genera la secuencia Día 1, Día 3, Día 7 y seguimiento configurable sin duplicados', async () => {
    // Servicio del 2026-12-01 por ₡24.000 sin pago inicial
    const txRes = await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        clientId,
        serviceDate: '2026-12-01',
        items: [{ serviceId, quantity: 1, unitPrice: 24000 }],
      });
    expect(txRes.status).toBe(201);
    txSeqId = txRes.body.transaction.id;

    // Día 0 (mismo día): no debe generar recordatorio
    const day0 = await runAutomationCycle({ now: crDate('2026-12-01'), trigger: 'test_day0' });
    expect(day0.remindersCreated).toBe(0);

    // Día 1: primer recordatorio
    const day1 = await runAutomationCycle({ now: crDate('2026-12-02'), trigger: 'test_day1' });
    expect(day1.remindersCreated).toBe(1);
    expect(day1.notificationsCreated).toBe(1);

    // Repetir el mismo Día 1: no debe crear duplicados
    const day1Repeat = await runAutomationCycle({ now: crDate('2026-12-02', '15:00:00'), trigger: 'test_dup' });
    expect(day1Repeat.remindersCreated).toBe(0);
    expect(day1Repeat.notificationsCreated).toBe(0);

    // Día 3: segundo recordatorio
    const day3 = await runAutomationCycle({ now: crDate('2026-12-04'), trigger: 'test_day3' });
    expect(day3.remindersCreated).toBe(1);

    // Día 7: tercer recordatorio
    const day7 = await runAutomationCycle({ now: crDate('2026-12-08'), trigger: 'test_day7' });
    expect(day7.remindersCreated).toBe(1);

    // Día 14 (7 + intervalo posterior 7): cuarto recordatorio
    const day14 = await runAutomationCycle({ now: crDate('2026-12-15'), trigger: 'test_day14' });
    expect(day14.remindersCreated).toBe(1);

    const reminders = await models.PaymentReminder.findAll({
      where: { transactionId: txSeqId },
      order: [['triggerDayOffset', 'ASC']],
    });
    expect(reminders.map((r) => r.triggerDayOffset)).toEqual([1, 3, 7, 14]);
    expect(reminders[0].suggestedMessage).toContain('María');

    // Cambiar intervalo posterior a 5 días en Settings -> Día 12 (7+5) en ciclo siguiente
    await request(app)
      .put('/api/v1/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reminderRepeatDays: 5 });

    // Día 17 (7 + 2*5): nuevo recordatorio configurable
    const day17 = await runAutomationCycle({ now: crDate('2026-12-18'), trigger: 'test_day17_custom' });
    expect(day17.remindersCreated).toBe(1);
  });

  it('permite confirmar deuda pendiente, registrar abono parcial, confirmar pago total y cancelar recordatorios futuros conservando historial', async () => {
    const reminders = await models.PaymentReminder.findAll({
      where: { transactionId: txSeqId },
      order: [['id', 'DESC']],
    });
    const latest = reminders[0];

    // B. Todavía no ha pagado
    const unpaidRes = await request(app)
      .post(`/api/v1/reminders/${latest.id}/confirm-unpaid`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nextFollowupDate: '2026-12-22', notes: 'Pidió cancelar el martes' });
    expect(unpaidRes.status).toBe(200);
    expect(unpaidRes.body.reminder.status).toBe('unpaid_kept');
    expect(unpaidRes.body.reminder.nextFollowupDate).toBe('2026-12-22');

    // A. Sí, ya pagó con abono parcial de ₡10.000
    const partialRes = await request(app)
      .post(`/api/v1/reminders/${reminders[1].id}/confirm-paid`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 10000, paymentMethod: 'sinpe_movil', paidAt: '2026-12-18' });
    expect(partialRes.status).toBe(200);
    expect(Number(partialRes.body.transaction.balanceDue)).toBe(14000);
    expect(partialRes.body.transaction.paymentStatus).toBe('partial');

    // Pago final de ₡14.000 -> cancela recordatorios abiertos, resuelve notificaciones y conserva historial
    const finalPay = await request(app)
      .post(`/api/v1/reminders/${reminders[2].id}/confirm-paid`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 14000, paymentMethod: 'cash', paidAt: '2026-12-18' });
    expect(finalPay.status).toBe(200);
    expect(Number(finalPay.body.transaction.balanceDue)).toBe(0);
    expect(finalPay.body.transaction.paymentStatus).toBe('paid');

    // Ningún recordatorio abierto restante
    const openCount = await models.PaymentReminder.count({
      where: {
        transactionId: txSeqId,
        status: ['pending', 'notified', 'postponed'],
      },
    });
    expect(openCount).toBe(0);

    // Historial completo conservado (5 recordatorios + 2 pagos)
    const histRes = await request(app)
      .get(`/api/v1/reminders/transaction/${txSeqId}/history`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(histRes.status).toBe(200);
    expect(histRes.body.reminders).toHaveLength(5);
    expect(histRes.body.payments).toHaveLength(2);
  });

  it('recupera recordatorios atrasados tras reinicio simulado y respeta posposición sin duplicar', async () => {
    // Fechas controladas relativas a "hoy" en America/Costa_Rica para evitar fallos por calendario
    const today = getCostaRicaDateString();
    const serviceDate = addDaysToDateString(today, -3);
    const postponedDate = addDaysToDateString(today, 7);
    const beforePostponedDate = addDaysToDateString(today, 4);

    // Servicio creado hace 3 días; el backend estuvo apagado y arranca hoy (Día 3)
    const txRes = await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        clientId: secondClientId,
        serviceDate,
        items: [{ serviceId, quantity: 1, unitPrice: 24000 }],
      });
    txPostponeId = txRes.body.transaction.id;

    const recovered = await runAutomationCycle({
      now: crDate(today),
      trigger: 'startup_recovery',
    });
    expect(recovered.remindersCreated).toBe(1);

    const rem = await models.PaymentReminder.findOne({
      where: { transactionId: txPostponeId },
    });
    expect(rem.triggerDayOffset).toBe(3);

    // Posponer para +7 días desde hoy (siempre fecha futura válida)
    const postponeRes = await request(app)
      .post(`/api/v1/reminders/${rem.id}/postpone`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ nextFollowupDate: postponedDate, notes: 'Paga la quincena' });
    expect(postponeRes.status).toBe(200);
    expect(postponeRes.body.reminder.status).toBe('postponed');

    // Antes de la fecha pospuesta (+4 días) no debe generar notificación nueva
    const beforePostponed = await runAutomationCycle({
      now: crDate(beforePostponedDate),
      trigger: 'test_before_postponed',
    });
    expect(beforePostponed.remindersCreated).toBe(0);

    // Al llegar la fecha pospuesta (+7 días) se reactiva la notificación pospuesta
    const onPostponedDate = await runAutomationCycle({
      now: crDate(postponedDate),
      trigger: 'test_on_postponed',
    });
    expect(onPostponedDate.notificationsCreated).toBeGreaterThanOrEqual(1);
  });

  it('protege contra ejecuciones simultáneas concurrentes', async () => {
    const [r1, r2] = await Promise.all([
      runAutomationCycle({ now: crDate('2026-12-21'), trigger: 'concurrent_1' }),
      runAutomationCycle({ now: crDate('2026-12-21'), trigger: 'concurrent_2' }),
    ]);

    const skippedCount = [r1, r2].filter((r) => r.skipped).length;
    expect(skippedCount).toBe(1);
  });

  it('opera el centro de notificaciones, WhatsApp seguro y consultas de Nury AI sobre recordatorios', async () => {
    // Centro de notificaciones
    const listNotif = await request(app)
      .get('/api/v1/notifications?limit=10')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listNotif.status).toBe(200);
    expect(listNotif.body.items.length).toBeGreaterThan(0);

    const firstId = listNotif.body.items[0].id;
    const seenRes = await request(app)
      .patch(`/api/v1/notifications/${firstId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'seen' });
    expect(seenRes.status).toBe(200);
    expect(seenRes.body.notification.status).toBe('seen');

    const markAll = await request(app)
      .post('/api/v1/notifications/mark-all-seen')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(markAll.status).toBe(200);

    const unread = await request(app)
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(unread.body.unreadCount).toBe(0);

    // WhatsApp deshabilitado por defecto (no envía mensajes externos sin autorización)
    const wa = new WhatsAppBusinessProvider();
    expect(wa.isConfigured()).toBe(false);
    const waRes = await wa.sendTemplateMessage({
      toPhone: '8844-5566',
      templateName: 'payment_followup',
      previewText: 'Hola, Carmen...',
    });
    expect(waRes.sent).toBe(false);
    expect(waRes.status).toBe('not_configured');

    // Nury AI responde sobre recordatorios y saldos pendientes reales
    const aiChat = await request(app)
      .post('/api/v1/ai/chat')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ message: '¿Qué recordatorios y pagos pendientes tengo hoy?' });
    expect(aiChat.status).toBe(200);
    expect(aiChat.body.answer).toContain('Carmen S.');
    expect(aiChat.body.answer).toContain('24');
  });
});
