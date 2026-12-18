import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import app from '../src/app';
import models, { sequelize } from '../src/models';

const EXPECTED_TABLES = [
  'users',
  'business_settings',
  'clients',
  'service_categories',
  'services',
  'appointments',
  'appointment_services',
  'service_transactions',
  'service_transaction_items',
  'payments',
  'suppliers',
  'expenses',
  'expense_items',
  'payment_reminders',
  'notifications',
  'activity_logs',
  'ai_interactions',
];

describe('Fase 1 — Fundamentos Nury\'s Salon', () => {
  let adminToken = '';

  beforeAll(async () => {
    await sequelize.authenticate();

    // Limpiar tablas en orden respetando claves foráneas para pruebas repetibles
    await sequelize.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const table of EXPECTED_TABLES) {
      await sequelize.query(`TRUNCATE TABLE \`${table}\``);
    }
    await sequelize.query('SET FOREIGN_KEY_CHECKS = 1');
  });

  afterAll(async () => {
    await sequelize.close();
  });

  it('verifica la conexión a MySQL 8 y las 17 tablas creadas por migraciones', async () => {
    const [rows] = await sequelize.query('SHOW TABLES');
    const tableNames = rows.map((r) => Object.values(r)[0]);

    for (const expected of EXPECTED_TABLES) {
      expect(tableNames).toContain(expected);
    }
  });

  it('verifica relaciones entre modelos Sequelize y columnas DECIMAL(12,2)', () => {
    const {
      ServiceCategory,
      Service,
      Client,
      Appointment,
      AppointmentService,
      ServiceTransaction,
      ServiceTransactionItem,
      Payment,
      Supplier,
      Expense,
      ExpenseItem,
      PaymentReminder,
      User,
      ActivityLog,
      Notification,
      AiInteraction,
    } = models;

    expect(ServiceCategory.associations.services).toBeDefined();
    expect(Service.associations.category).toBeDefined();
    expect(Client.associations.appointments).toBeDefined();
    expect(Appointment.associations.client).toBeDefined();
    expect(Appointment.associations.appointmentServices).toBeDefined();
    expect(Appointment.associations.transaction).toBeDefined();
    expect(AppointmentService.associations.service).toBeDefined();
    expect(ServiceTransaction.associations.items).toBeDefined();
    expect(ServiceTransaction.associations.payments).toBeDefined();
    expect(ServiceTransactionItem.associations.transaction).toBeDefined();
    expect(Payment.associations.transaction).toBeDefined();
    expect(Supplier.associations.expenses).toBeDefined();
    expect(Expense.associations.items).toBeDefined();
    expect(ExpenseItem.associations.expense).toBeDefined();
    expect(PaymentReminder.associations.transaction).toBeDefined();
    expect(User.associations.activityLogs).toBeDefined();
    expect(ActivityLog.associations.user).toBeDefined();
    expect(Notification.associations.user).toBeDefined();
    expect(AiInteraction.associations.user).toBeDefined();

    // Verificar tipos monetarios DECIMAL(12,2)
    expect(Service.rawAttributes.defaultPrice.type.toString()).toBe('DECIMAL(12,2)');
    expect(ServiceTransaction.rawAttributes.totalAmount.type.toString()).toBe('DECIMAL(12,2)');
    expect(Payment.rawAttributes.amount.type.toString()).toBe('DECIMAL(12,2)');
    expect(Expense.rawAttributes.totalAmount.type.toString()).toBe('DECIMAL(12,2)');
  });

  it('GET /api/v1/health confirma conexión a MySQL y zona horaria', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.database).toBe('connected');
    expect(res.body.timezone).toBe('America/Costa_Rica');
  });

  it('bloquea rutas protegidas cuando no hay token o el token es inválido', async () => {
    const meRes = await request(app).get('/api/v1/auth/me');
    expect(meRes.status).toBe(401);

    const settingsRes = await request(app)
      .get('/api/v1/settings')
      .set('Authorization', 'Bearer token-invalido');
    expect(settingsRes.status).toBe(401);

    const dashRes = await request(app).get('/api/v1/dashboard/summary');
    expect(dashRes.status).toBe(401);
  });

  it('permite crear la primera cuenta administradora y bloquea un segundo registro inicial', async () => {
    const initialStatus = await request(app).get('/api/v1/auth/setup-status');
    expect(initialStatus.status).toBe(200);
    expect(initialStatus.body.hasAdmin).toBe(false);

    const registerRes = await request(app)
      .post('/api/v1/auth/register-admin')
      .send({
        fullName: 'Nury Administradora',
        email: 'nury@nuryssalon.cr',
        password: 'ClaveSegura2026!',
      });

    expect(registerRes.status).toBe(201);
    expect(registerRes.body.ok).toBe(true);
    expect(registerRes.body.token).toBeTruthy();
    expect(registerRes.body.user.email).toBe('nury@nuryssalon.cr');
    expect(registerRes.body.user.passwordHash).toBeUndefined();

    // Segundo intento debe bloquearse con 403
    const secondRegister = await request(app)
      .post('/api/v1/auth/register-admin')
      .send({
        fullName: 'Intruso',
        email: 'otro@nuryssalon.cr',
        password: 'ClaveSegura2026!',
      });

    expect(secondRegister.status).toBe(403);

    const updatedStatus = await request(app).get('/api/v1/auth/setup-status');
    expect(updatedStatus.body.hasAdmin).toBe(true);
  });

  it('valida credenciales en login y permite acceder a rutas protegidas', async () => {
    const badLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'nury@nuryssalon.cr',
        password: 'PasswordIncorrecta',
      });
    expect(badLogin.status).toBe(401);

    const goodLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'nury@nuryssalon.cr',
        password: 'ClaveSegura2026!',
      });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.token).toBeTruthy();
    adminToken = goodLogin.body.token;

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('nury@nuryssalon.cr');
  });

  it('permite leer y actualizar configuración inicial del negocio y consultar dashboard', async () => {
    const updateRes = await request(app)
      .put('/api/v1/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        businessName: "Nury's Salon Studio",
        phone: '8888-9999',
        address: 'San José, Costa Rica',
        reminderDays: [1, 3, 7],
        onboardingCompleted: true,
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.settings.businessName).toBe("Nury's Salon Studio");
    expect(updateRes.body.settings.currency).toBe('CRC');
    expect(updateRes.body.settings.timezone).toBe('America/Costa_Rica');
    expect(updateRes.body.settings.onboardingCompleted).toBe(true);

    const dashRes = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(dashRes.status).toBe(200);
    expect(dashRes.body.ok).toBe(true);
    expect(dashRes.body.timezone).toBe('America/Costa_Rica');
    expect(dashRes.body.businessName).toBe("Nury's Salon Studio");
    expect(dashRes.body.metrics.todayAppointmentsCount).toBe(0);
    expect(dashRes.body.metrics.todayIncomeCollected).toBe(0);
  });

  it('impide que un usuario con rol staff modifique la configuración del negocio', async () => {
    const passwordHash = await bcrypt.hash('StaffPass2026!', 10);
    await models.User.create({
      fullName: 'Asistente Salon',
      email: 'staff@nuryssalon.cr',
      passwordHash,
      role: 'staff',
      isActive: true,
    });

    const staffLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'staff@nuryssalon.cr',
        password: 'StaffPass2026!',
      });
    expect(staffLogin.status).toBe(200);

    const forbiddenRes = await request(app)
      .put('/api/v1/settings')
      .set('Authorization', `Bearer ${staffLogin.body.token}`)
      .send({ businessName: 'Cambio no autorizado' });

    expect(forbiddenRes.status).toBe(403);
  });
});
