import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import {
  sequelize,
  Client,
  ServiceCategory,
  Service,
  ServiceTransaction,
  Appointment,
} from '../src/models';
import { voiceService } from '../src/controllers/voice.controller';
import { getCostaRicaDateString, getCostaRicaTomorrowDateString } from '../src/utils/date';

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

describe('Fase 7 — Nury AI Voice Bidireccional, Confirmación Humana y Desambiguación', () => {
  let token = '';
  let maria1Id = 0;
  let maria2Id = 0;
  let sofiaId = 0;
  let txMaria1Id = 0;
  let manicureId = 0;

  beforeAll(async () => {
    await sequelize.authenticate();

    await sequelize.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const table of TABLES_TO_CLEAN) {
      await sequelize.query(`TRUNCATE TABLE \`${table}\``);
    }
    await sequelize.query('SET FOREIGN_KEY_CHECKS = 1');

    const reg = await request(app).post('/api/v1/auth/register-admin').send({
      fullName: 'Nury Administradora',
      email: 'nury.voice@nuryssalon.cr',
      password: 'ClaveSegura2026!',
    });
    token = reg.body.token;

    const cat = await ServiceCategory.create({ name: 'Uñas', isActive: true, sortOrder: 1 });
    const manicure = await Service.create({
      categoryId: cat.id,
      name: 'Manicure',
      defaultPrice: 10000,
      estimatedDurationMin: 45,
      isActive: true,
    });
    manicureId = manicure.id;

    const m1 = await Client.create({
      fullName: 'María Rodríguez',
      phone: '88881111',
      registeredAt: getCostaRicaDateString(),
      isActive: true,
    });
    const m2 = await Client.create({
      fullName: 'María Gómez',
      phone: '88882222',
      registeredAt: getCostaRicaDateString(),
      isActive: true,
    });
    const sofia = await Client.create({
      fullName: 'Sofía Mora',
      phone: '88883333',
      registeredAt: getCostaRicaDateString(),
      isActive: true,
    });

    maria1Id = m1.id;
    maria2Id = m2.id;
    sofiaId = sofia.id;

    // Deuda abierta de María Rodríguez: ₡15,000
    const txRes = await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        clientId: maria1Id,
        serviceDate: getCostaRicaDateString(),
        items: [{ serviceId: manicureId, quantity: 1, unitPrice: 15000 }],
      });
    txMaria1Id = txRes.body.transaction.id;
  });

  afterAll(async () => {
    await sequelize.close();
  });

  it('protege todos los endpoints de voz sin autenticación JWT', async () => {
    const resCaps = await request(app).get('/api/v1/voice/capabilities');
    expect(resCaps.status).toBe(401);

    const resInt = await request(app)
      .post('/api/v1/voice/interpret')
      .send({ transcript: 'Hola Nury' });
    expect(resInt.status).toBe(401);

    const resConfirm = await request(app)
      .post('/api/v1/voice/confirm')
      .send({ actionToken: 'token-invalido-12345' });
    expect(resConfirm.status).toBe(401);
  });

  it('responde consultas en español de solo lectura y funciona incluso si DeepSeek falla (fallback)', async () => {
    const pendingRes = await request(app)
      .post('/api/v1/voice/interpret')
      .set('Authorization', `Bearer ${token}`)
      .send({ transcript: '¿Cuáles clientas tienen pagos pendientes?' });

    expect(pendingRes.status).toBe(200);
    expect(pendingRes.body.status).toBe('answered');
    expect(pendingRes.body.spokenText).toContain('María R.');
    expect(pendingRes.body.spokenText).toContain('15');

    // Simular caída de DeepSeek en AIService para consulta general
    const originalProvider = voiceService.aiService.provider;
    voiceService.aiService.provider = {
      isConfigured: () => true,
      completeJson: async () => {
        throw new Error('Timeout simulado de DeepSeek');
      },
    };

    try {
      const chatRes = await request(app)
        .post('/api/v1/voice/interpret')
        .set('Authorization', `Bearer ${token}`)
        .send({ transcript: '¿Cómo estuvo el negocio este mes?' });

      expect(chatRes.status).toBe(200);
      expect(chatRes.body.status).toBe('answered');
      expect(chatRes.body.provider).toBe('fallback');
      expect(chatRes.body.spokenText.length).toBeGreaterThan(15);
    } finally {
      voiceService.aiService.provider = originalProvider;
    }
  });

  it('detecta ambigüedad entre clientas, prepara abono sin aplicarlo, confirma y bloquea duplicados', async () => {
    // 1) "María pagó cinco mil colones" -> hay dos Marías, debe pedir desambiguación
    const ambRes = await request(app)
      .post('/api/v1/voice/interpret')
      .set('Authorization', `Bearer ${token}`)
      .send({
        transcript: 'María pagó cinco mil colones',
        sessionId: 'sess-pago-1',
      });

    expect(ambRes.status).toBe(200);
    expect(ambRes.body.status).toBe('disambiguation');
    expect(ambRes.body.ambiguousClients.map((c) => c.id)).toEqual(
      expect.arrayContaining([maria1Id, maria2Id])
    );

    // 2) Seleccionar María Rodríguez -> prepara confirmación con saldos sin modificar BD aún
    const prepRes = await request(app)
      .post('/api/v1/voice/interpret')
      .set('Authorization', `Bearer ${token}`)
      .send({
        transcript: 'María pagó cinco mil colones',
        sessionId: 'sess-pago-1',
        selectedClientId: maria1Id,
      });

    expect(prepRes.status).toBe(200);
    expect(prepRes.body.status).toBe('confirmation');
    expect(prepRes.body.pendingAction.type).toBe('register_payment');
    expect(prepRes.body.spokenText).toContain('5');

    const fieldsText = JSON.stringify(prepRes.body.pendingAction.summaryFields);
    expect(fieldsText).toContain('15');
    expect(fieldsText).toContain('10');

    // Antes de confirmar, el saldo sigue en ₡15,000
    const beforeTx = await ServiceTransaction.findByPk(txMaria1Id);
    expect(Number(beforeTx.balanceDue)).toBe(15000);

    // 3) Confirmar explícitamente
    const actionToken = prepRes.body.pendingAction.actionToken;
    const confirmRes = await request(app)
      .post('/api/v1/voice/confirm')
      .set('Authorization', `Bearer ${token}`)
      .send({ actionToken });

    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.status).toBe('completed');

    const afterTx = await ServiceTransaction.findByPk(txMaria1Id);
    expect(Number(afterTx.balanceDue)).toBe(10000);
    expect(afterTx.paymentStatus).toBe('partial');

    // 4) Prevenir doble ejecución con el mismo actionToken
    const dupRes = await request(app)
      .post('/api/v1/voice/confirm')
      .set('Authorization', `Bearer ${token}`)
      .send({ actionToken });
    expect(dupRes.status).toBe(409);
  });

  it('soporta conversación multi-turno para agendar cita y cancelación segura sin cambios', async () => {
    const turn1 = await request(app)
      .post('/api/v1/voice/interpret')
      .set('Authorization', `Bearer ${token}`)
      .send({
        transcript: 'Agenda a Sofía Mora para mañana a las diez',
        sessionId: 'sess-cita-1',
      });

    expect(turn1.status).toBe(200);
    expect(turn1.body.status).toBe('needs_info');
    expect(turn1.body.spokenText).toContain('¿Qué servicio necesita?');

    const turn2 = await request(app)
      .post('/api/v1/voice/interpret')
      .set('Authorization', `Bearer ${token}`)
      .send({
        transcript: 'Manicure',
        sessionId: 'sess-cita-1',
      });

    expect(turn2.status).toBe(200);
    expect(turn2.body.status).toBe('confirmation');
    expect(turn2.body.pendingAction.type).toBe('create_appointment');
    const actionToken = turn2.body.pendingAction.actionToken;

    // Confirmar cita -> debe crearse en MySQL para mañana 10:00
    const confirmApt = await request(app)
      .post('/api/v1/voice/confirm')
      .set('Authorization', `Bearer ${token}`)
      .send({ actionToken });

    expect(confirmApt.status).toBe(200);
    expect(confirmApt.body.status).toBe('completed');

    const createdApt = await Appointment.findOne({ where: { clientId: sofiaId } });
    expect(createdApt).not.toBeNull();
    expect(createdApt.appointmentDate).toBe(getCostaRicaTomorrowDateString());
    expect(String(createdApt.startTime).slice(0, 5)).toBe('10:00');

    // Probar flujo de cancelación de cita preparada sin llegar a cancelar
    const prepCancel = await request(app)
      .post('/api/v1/voice/interpret')
      .set('Authorization', `Bearer ${token}`)
      .send({
        transcript: 'Cancelar cita de Sofía Mora',
        sessionId: 'sess-cancel-1',
      });

    expect(prepCancel.status).toBe(200);
    expect(prepCancel.body.status).toBe('confirmation');
    expect(prepCancel.body.pendingAction.type).toBe('cancel_appointment');

    const cancelAction = await request(app)
      .post('/api/v1/voice/cancel')
      .set('Authorization', `Bearer ${token}`)
      .send({
        actionToken: prepCancel.body.pendingAction.actionToken,
        sessionId: 'sess-cancel-1',
      });
    expect(cancelAction.status).toBe(200);
    expect(cancelAction.body.status).toBe('cancelled');

    const stillScheduled = await Appointment.findByPk(createdApt.id);
    expect(stillScheduled.status).toBe('scheduled');
  });

  it('valida formato y estado de fallback en /voice/transcribe sin guardar grabaciones en disco', async () => {
    const caps = await request(app)
      .get('/api/v1/voice/capabilities')
      .set('Authorization', `Bearer ${token}`);
    expect(caps.status).toBe(200);
    expect(caps.body.capabilities.retentionPolicy).toBe('ephemeral_memory_only');
    expect(caps.body.capabilities.languages).toContain('es-CR');

    const badMime = await request(app)
      .post('/api/v1/voice/transcribe')
      .set('Authorization', `Bearer ${token}`)
      .attach('audio', Buffer.from('not-audio'), {
        filename: 'test.txt',
        contentType: 'text/plain',
      });
    expect(badMime.status).toBe(400);

    const noStt = await request(app)
      .post('/api/v1/voice/transcribe')
      .set('Authorization', `Bearer ${token}`)
      .attach('audio', Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), {
        filename: 'nota.webm',
        contentType: 'audio/webm',
      });
    expect(noStt.status).toBe(501);
  });
});
