import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { sequelize } from '../src/models';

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

function getCostaRicaToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Costa_Rica',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

describe('Fase 2 — Operaciones (Clientas, Servicios, Agenda, Ingresos y Pagos)', () => {
  let token = '';
  let categoryId = 0;
  let hairServiceId = 0;
  let nailsServiceId = 0;
  let clientId = 0;
  let secondClientId = 0;
  let appointmentId = 0;
  let txFromAppointmentId = 0;
  let txWalkInId = 0;

  beforeAll(async () => {
    await sequelize.authenticate();

    await sequelize.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const table of TABLES_TO_CLEAN) {
      await sequelize.query(`TRUNCATE TABLE \`${table}\``);
    }
    await sequelize.query('SET FOREIGN_KEY_CHECKS = 1');

    const reg = await request(app).post('/api/v1/auth/register-admin').send({
      fullName: 'Nury Administradora',
      email: 'nury.ops@nuryssalon.cr',
      password: 'ClaveSegura2026!',
    });
    token = reg.body.token;

    const catRes = await request(app)
      .post('/api/v1/services/categories')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Cabello', description: 'Cortes y estilizado', sortOrder: 1 });
    categoryId = catRes.body.category.id;
  });

  afterAll(async () => {
    await sequelize.close();
  });

  it('protege las rutas de operaciones cuando no hay autenticación', async () => {
    const endpoints = [
      request(app).get('/api/v1/clients'),
      request(app).get('/api/v1/services'),
      request(app).get('/api/v1/appointments'),
      request(app).get('/api/v1/transactions'),
      request(app).get('/api/v1/payments'),
    ];
    const results = await Promise.all(endpoints);
    for (const res of results) {
      expect(res.status).toBe(401);
    }
  });

  it('permite registrar y editar clientas, buscar por nombre/teléfono y evita duplicados', async () => {
    const createRes = await request(app)
      .post('/api/v1/clients')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'María Rodríguez',
        phone: '8888-1122',
        email: 'maria@correo.cr',
        personalNotes: 'Prefiere café sin azúcar',
      });

    expect(createRes.status).toBe(201);
    clientId = createRes.body.client.id;
    expect(createRes.body.client.isActive).toBe(true);

    // Duplicado por teléfono con distinto formato
    const dupPhone = await request(app)
      .post('/api/v1/clients')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'Otra Persona',
        phone: '88881122',
      });
    expect(dupPhone.status).toBe(409);

    // Permite dos clientas con el mismo nombre si tienen teléfonos diferentes
    const sameNameDiffPhone = await request(app)
      .post('/api/v1/clients')
      .set('Authorization', `Bearer ${token}`)
      .send({
        fullName: 'María Rodríguez',
        phone: '8777-0000',
      });
    expect(sameNameDiffPhone.status).toBe(201);

    // Editar clienta
    const editRes = await request(app)
      .put(`/api/v1/clients/${clientId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ phone: '8888-1133', servicePreferences: 'Tinte sin amoníaco' });
    expect(editRes.status).toBe(200);
    expect(editRes.body.client.phone).toBe('8888-1133');

    // Segunda clienta y búsqueda
    const secondRes = await request(app)
      .post('/api/v1/clients')
      .set('Authorization', `Bearer ${token}`)
      .send({ fullName: 'Laura Jiménez', phone: '8999-4455' });
    expect(secondRes.status).toBe(201);
    secondClientId = secondRes.body.client.id;

    const searchRes = await request(app)
      .get('/api/v1/clients?search=1133')
      .set('Authorization', `Bearer ${token}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.items).toHaveLength(1);
    expect(searchRes.body.items[0].fullName).toBe('María Rodríguez');
  });

  it('crea y edita servicios y conserva precios históricos en operaciones previas', async () => {
    const s1 = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${token}`)
      .send({
        categoryId,
        name: 'Corte y Blower',
        defaultPrice: 15000,
        estimatedDurationMin: 60,
      });
    expect(s1.status).toBe(201);
    hairServiceId = s1.body.service.id;

    const s2 = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${token}`)
      .send({
        categoryId,
        name: 'Hidratación Profunda',
        defaultPrice: 10000,
        estimatedDurationMin: 30,
      });
    expect(s2.status).toBe(201);
    nailsServiceId = s2.body.service.id;
  });

  it('crea citas multiservicio, previene conflictos horarios y permite reprogramar/cancelar', async () => {
    const today = getCostaRicaToday();

    // Cita de 09:00 a 10:30 (60 + 30 min = 90 min, total ₡25.000)
    const aptRes = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        clientId,
        appointmentDate: today,
        startTime: '09:00',
        serviceIds: [hairServiceId, nailsServiceId],
        notes: 'Llegar 10 minutos antes',
      });

    expect(aptRes.status).toBe(201);
    appointmentId = aptRes.body.appointment.id;
    expect(aptRes.body.appointment.endTime).toBe('10:30:00');
    expect(Number(aptRes.body.appointment.estimatedTotal)).toBe(25000);

    // Choque de horario a las 09:45 debe rechazarse con 409
    const conflictRes = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        clientId: secondClientId,
        appointmentDate: today,
        startTime: '09:45',
        serviceIds: [hairServiceId],
      });
    expect(conflictRes.status).toBe(409);

    // Crear otra cita sin choque a las 11:00, reprogramar a las 13:00 y luego cancelarla
    const secondApt = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        clientId: secondClientId,
        appointmentDate: today,
        startTime: '11:00',
        serviceIds: [nailsServiceId],
      });
    expect(secondApt.status).toBe(201);

    const resched = await request(app)
      .put(`/api/v1/appointments/${secondApt.body.appointment.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ startTime: '13:00' });
    expect(resched.status).toBe(200);
    expect(resched.body.appointment.startTime).toBe('13:00:00');
    expect(resched.body.appointment.endTime).toBe('13:30:00');

    const cancelRes = await request(app)
      .patch(`/api/v1/appointments/${secondApt.body.appointment.id}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'cancelled' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.appointment.status).toBe('cancelled');

    // Al estar cancelada, otra clienta puede agendar a las 13:00
    const reuseSlot = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        clientId: secondClientId,
        appointmentDate: today,
        startTime: '13:00',
        serviceIds: [nailsServiceId],
      });
    expect(reuseSlot.status).toBe(201);
  });

  it('finaliza cita generando ingreso, previene duplicados y conserva precio histórico al cambiar catálogo', async () => {
    const today = getCostaRicaToday();

    // Confirmar cita
    const confirmRes = await request(app)
      .patch(`/api/v1/appointments/${appointmentId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'confirmed' });
    expect(confirmRes.status).toBe(200);

    // Completar cita registrando ingreso con abono parcial de ₡10.000 vía SINPE Móvil
    const txRes = await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        appointmentId,
        clientId,
        serviceDate: today,
        discount: 0,
        items: [
          { serviceId: hairServiceId, quantity: 1, unitPrice: 15000 },
          { serviceId: nailsServiceId, quantity: 1, unitPrice: 10000 },
        ],
        initialPayment: {
          amount: 10000,
          paymentMethod: 'sinpe_movil',
          notes: 'Abono inicial',
        },
      });

    expect(txRes.status).toBe(201);
    txFromAppointmentId = txRes.body.transaction.id;
    expect(Number(txRes.body.transaction.totalAmount)).toBe(25000);
    expect(Number(txRes.body.transaction.amountPaid)).toBe(10000);
    expect(Number(txRes.body.transaction.balanceDue)).toBe(15000);
    expect(txRes.body.transaction.paymentStatus).toBe('partial');

    // La cita debe quedar marcada como completed
    const aptCheck = await request(app)
      .get(`/api/v1/appointments/${appointmentId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(aptCheck.body.appointment.status).toBe('completed');

    // Intentar registrar otro ingreso de la misma cita debe fallar con 409
    const dupTx = await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        appointmentId,
        clientId,
        items: [{ serviceId: hairServiceId, quantity: 1, unitPrice: 15000 }],
      });
    expect(dupTx.status).toBe(409);

    // Subir el precio en el catálogo no debe alterar el ingreso ya guardado
    const priceUpdate = await request(app)
      .put(`/api/v1/services/${hairServiceId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ defaultPrice: 22000 });
    expect(priceUpdate.status).toBe(200);

    const oldTx = await request(app)
      .get(`/api/v1/transactions/${txFromAppointmentId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(Number(oldTx.body.transaction.totalAmount)).toBe(25000);
    expect(Number(oldTx.body.transaction.items[0].unitPrice)).toBe(15000);
  });

  it('permite múltiples abonos, valida sobrepagos y marca pagado solo cuando el saldo es cero', async () => {
    // Sobrepago mayor al saldo (₡15.000) debe rechazarse
    const overpay = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        transactionId: txFromAppointmentId,
        amount: 20000,
        paymentMethod: 'cash',
      });
    expect(overpay.status).toBe(400);

    // Segundo abono parcial de ₡5.000 (saldo queda en ₡10.000)
    const pay2 = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        transactionId: txFromAppointmentId,
        amount: 5000,
        paymentMethod: 'cash',
      });
    expect(pay2.status).toBe(201);
    expect(Number(pay2.body.transaction.amountPaid)).toBe(15000);
    expect(Number(pay2.body.transaction.balanceDue)).toBe(10000);
    expect(pay2.body.transaction.paymentStatus).toBe('partial');

    // Tercer pago final de ₡10.000 -> saldo 0 y estado paid
    const pay3 = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${token}`)
      .send({
        transactionId: txFromAppointmentId,
        amount: 10000,
        paymentMethod: 'card',
      });
    expect(pay3.status).toBe(201);
    expect(Number(pay3.body.transaction.amountPaid)).toBe(25000);
    expect(Number(pay3.body.transaction.balanceDue)).toBe(0);
    expect(pay3.body.transaction.paymentStatus).toBe('paid');
    expect(pay3.body.transaction.payments).toHaveLength(3);
  });

  it('permite registrar servicios sin cita con descuento y pago pendiente, y conservar historial al desactivar clienta', async () => {
    const today = getCostaRicaToday();

    // Servicio sin cita: ₡22.000 - ₡2.000 descuento = ₡20.000, sin pago inicial -> saldo ₡20.000
    const walkIn = await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        clientId,
        serviceDate: today,
        discount: 2000,
        items: [{ serviceId: hairServiceId, quantity: 1 }],
      });
    expect(walkIn.status).toBe(201);
    txWalkInId = walkIn.body.transaction.id;
    expect(Number(walkIn.body.transaction.totalAmount)).toBe(20000);
    expect(Number(walkIn.body.transaction.balanceDue)).toBe(20000);
    expect(walkIn.body.transaction.paymentStatus).toBe('pending');

    // Desactivar clienta no borra su historial
    const deactivate = await request(app)
      .patch(`/api/v1/clients/${clientId}/status`)
      .set('Authorization', `Bearer ${token}`)
      .send({ isActive: false });
    expect(deactivate.status).toBe(200);
    expect(deactivate.body.client.isActive).toBe(false);

    const profile = await request(app)
      .get(`/api/v1/clients/${clientId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(profile.status).toBe(200);
    expect(profile.body.summary.totalBilled).toBe(45000);
    expect(profile.body.summary.totalPaid).toBe(25000);
    expect(profile.body.summary.totalPending).toBe(20000);
    expect(profile.body.appointments).toHaveLength(1);
    expect(profile.body.transactions).toHaveLength(2);
    expect(profile.body.payments).toHaveLength(3);

    // Dashboard refleja datos reales: ₡25.000 cobrados hoy, ₡20.000 pendientes, 2 servicios realizados hoy
    const dash = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Authorization', `Bearer ${token}`);
    expect(dash.status).toBe(200);
    expect(dash.body.metrics.todayIncomeCollected).toBe(25000);
    expect(dash.body.metrics.pendingReceivablesTotal).toBe(20000);
    expect(dash.body.metrics.todayServicesCount).toBe(2);
    expect(dash.body.metrics.todayServicesSalesTotal).toBe(45000);
    expect(dash.body.pendingPayments[0].id).toBe(txWalkInId);
  });
});
