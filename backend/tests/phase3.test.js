import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import ExcelJS from 'exceljs';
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

describe('Fase 3 — Gestión Financiera (Gastos, Proveedores, Reportes y Exportación)', () => {
  let token = '';
  let supplierId = 0;
  let multiItemExpenseId = 0;
  let pendingExpenseId = 0;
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
      email: 'nury.fin@nuryssalon.cr',
      password: 'ClaveSegura2026!',
    });
    token = reg.body.token;

    const cat = await request(app)
      .post('/api/v1/services/categories')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Coloración', sortOrder: 1 });

    const srv = await request(app)
      .post('/api/v1/services')
      .set('Authorization', `Bearer ${token}`)
      .send({
        categoryId: cat.body.category.id,
        name: 'Balayage Completo',
        defaultPrice: 45000,
        estimatedDurationMin: 120,
      });
    serviceId = srv.body.service.id;

    const cli = await request(app)
      .post('/api/v1/clients')
      .set('Authorization', `Bearer ${token}`)
      .send({ fullName: 'Sofía Vargas', phone: '8666-7788' });
    clientId = cli.body.client.id;
  });

  afterAll(async () => {
    await sequelize.close();
  });

  it('protege los endpoints financieros cuando no hay token', async () => {
    const checks = await Promise.all([
      request(app).get('/api/v1/suppliers'),
      request(app).get('/api/v1/expenses'),
      request(app).get('/api/v1/finance/overview'),
      request(app).get('/api/v1/finance/reports'),
      request(app).get('/api/v1/finance/export/excel'),
      request(app).get('/api/v1/finance/export/pdf'),
    ]);
    for (const r of checks) {
      expect(r.status).toBe(401);
    }
  });

  it('permite crear y editar proveedores y consultar su historial', async () => {
    const createSup = await request(app)
      .post('/api/v1/suppliers')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Distribuidora Belleza CR',
        phone: '2222-3333',
        description: 'Tintes y tratamientos profesionales',
      });
    expect(createSup.status).toBe(201);
    supplierId = createSup.body.supplier.id;

    const updateSup = await request(app)
      .put(`/api/v1/suppliers/${supplierId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ phone: '2222-4444' });
    expect(updateSup.status).toBe(200);
    expect(updateSup.body.supplier.phone).toBe('2222-4444');
  });

  it('registra compras con múltiples productos, calcula subtotales/totales, edita y previene duplicados', async () => {
    const today = getCostaRicaToday();

    // Compra con 2 productos: 3 * 5000 = 15000 y 2 * 2500 = 5000 -> Total 20000
    const expRes = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${token}`)
      .send({
        supplierId,
        category: 'dyes_color',
        description: 'Compra mensual de tintes y peróxido',
        purchaseDate: today,
        paymentMethod: 'sinpe_movil',
        paymentStatus: 'paid',
        items: [
          { productName: 'Tinte Rubio 8.1', quantity: 3, unit: 'tubos', unitPrice: 5000 },
          { productName: 'Peróxido 20 vol', quantity: 2, unit: 'litros', unitPrice: 2500 },
        ],
      });

    expect(expRes.status).toBe(201);
    multiItemExpenseId = expRes.body.expense.id;
    expect(Number(expRes.body.expense.totalAmount)).toBe(20000);
    expect(Number(expRes.body.expense.amountPaid)).toBe(20000);
    expect(expRes.body.expense.paymentStatus).toBe('paid');
    expect(expRes.body.expense.items).toHaveLength(2);
    expect(Number(expRes.body.expense.items[0].lineTotal)).toBe(15000);

    // Duplicado exacto en fecha + descripción + monto + proveedor debe rechazarse (409)
    const dupRes = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${token}`)
      .send({
        supplierId,
        category: 'dyes_color',
        description: 'Compra mensual de tintes y peróxido',
        purchaseDate: today,
        paymentMethod: 'sinpe_movil',
        paymentStatus: 'paid',
        items: [
          { productName: 'Tinte Rubio 8.1', quantity: 3, unit: 'tubos', unitPrice: 5000 },
          { productName: 'Peróxido 20 vol', quantity: 2, unit: 'litros', unitPrice: 2500 },
        ],
      });
    expect(dupRes.status).toBe(409);

    // Editar gasto ajustando cantidad a 4 tubos -> nuevo total 25000
    const editRes = await request(app)
      .put(`/api/v1/expenses/${multiItemExpenseId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        items: [
          { productName: 'Tinte Rubio 8.1', quantity: 4, unit: 'tubos', unitPrice: 5000 },
          { productName: 'Peróxido 20 vol', quantity: 2, unit: 'litros', unitPrice: 2500 },
        ],
      });
    expect(editRes.status).toBe(200);
    expect(Number(editRes.body.expense.totalAmount)).toBe(25000);
  });

  it('registra gastos pendientes, confirma pagos y filtra por fecha y estado', async () => {
    const today = getCostaRicaToday();

    // Gasto pendiente de ₡12.000
    const pendingRes = await request(app)
      .post('/api/v1/expenses')
      .set('Authorization', `Bearer ${token}`)
      .send({
        supplierId,
        category: 'treatments',
        description: 'Ampollas de keratina a crédito',
        purchaseDate: today,
        paymentMethod: 'bank_transfer',
        paymentStatus: 'pending',
        totalAmount: 12000,
      });
    expect(pendingRes.status).toBe(201);
    pendingExpenseId = pendingRes.body.expense.id;
    expect(Number(pendingRes.body.expense.amountPaid)).toBe(0);
    expect(pendingRes.body.expense.paymentStatus).toBe('pending');

    // Filtrar pendientes
    const listPending = await request(app)
      .get(`/api/v1/expenses?startDate=${today}&endDate=${today}&paymentStatus=pending`)
      .set('Authorization', `Bearer ${token}`);
    expect(listPending.status).toBe(200);
    expect(listPending.body.items).toHaveLength(1);

    // Confirmar abono parcial de ₡7.000 (quedan ₡5.000 pendientes con proveedor)
    const payPartial = await request(app)
      .patch(`/api/v1/expenses/${pendingExpenseId}/pay`)
      .set('Authorization', `Bearer ${token}`)
      .send({ amount: 7000, paymentMethod: 'cash' });
    expect(payPartial.status).toBe(200);
    expect(Number(payPartial.body.expense.amountPaid)).toBe(7000);
    expect(payPartial.body.expense.paymentStatus).toBe('partial');

    // Consultar historial del proveedor
    const supHistory = await request(app)
      .get(`/api/v1/suppliers/${supplierId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(supHistory.status).toBe(200);
    expect(supHistory.body.summary.purchasesCount).toBe(2);
    expect(supHistory.body.summary.totalRegistered).toBe(37000);
    expect(supHistory.body.summary.totalPaid).toBe(32000);
    expect(supHistory.body.summary.totalPending).toBe(5000);
  });

  it('calcula exactamente dinero recibido, ventas, gastos pagados, flujo de caja y resultado operativo', async () => {
    const today = getCostaRicaToday();

    // Venta de ₡45.000 con abono de ₡30.000 (saldo pendiente clienta: ₡15.000)
    const txRes = await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        clientId,
        serviceDate: today,
        items: [{ serviceId, quantity: 1, unitPrice: 45000 }],
        initialPayment: {
          amount: 30000,
          paymentMethod: 'sinpe_movil',
          paidAt: today,
        },
      });
    expect(txRes.status).toBe(201);

    const overview = await request(app)
      .get(`/api/v1/finance/overview?period=day`)
      .set('Authorization', `Bearer ${token}`);
    expect(overview.status).toBe(200);

    const ind = overview.body.indicators;
    // Ventas: 45.000 | Dinero recibido: 30.000 | Por cobrar: 15.000
    expect(ind.salesTotal).toBe(45000);
    expect(ind.cashReceived).toBe(30000);
    expect(ind.accountsReceivablePeriod).toBe(15000);
    // Gastos registrados: 25.000 + 12.000 = 37.000 | Pagados: 25.000 + 7.000 = 32.000 | Obligaciones: 5.000
    expect(ind.expensesRegistered).toBe(37000);
    expect(ind.expensesPaid).toBe(32000);
    expect(ind.supplierObligations).toBe(5000);
    // Flujo neto de caja = 30.000 - 32.000 = -2.000
    expect(ind.netCashFlow).toBe(-2000);
    // Resultado operativo estimado = 45.000 - 37.000 = 8.000
    expect(ind.estimatedOperatingResult).toBe(8000);
  });

  it('exporta reportes reales en formato Excel (.xlsx) y PDF', async () => {
    const excelRes = await request(app)
      .get('/api/v1/finance/export/excel?period=month')
      .set('Authorization', `Bearer ${token}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });

    expect(excelRes.status).toBe(200);
    expect(excelRes.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(excelRes.body);
    expect(wb.worksheets.length).toBe(3);
    expect(wb.getWorksheet('Resumen Financiero')).toBeDefined();

    const pdfRes = await request(app)
      .get('/api/v1/finance/export/pdf?period=month')
      .set('Authorization', `Bearer ${token}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });

    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.subarray(0, 4).toString()).toBe('%PDF');
  });
});
