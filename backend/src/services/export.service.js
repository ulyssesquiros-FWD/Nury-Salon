const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const { formatCRC, getCostaRicaDateString } = require('../utils/date');

async function buildExcelBuffer(report) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = report.businessName;
  workbook.created = new Date();

  const generatedDate = getCostaRicaDateString();
  const periodLabel = `${report.period.startDate} al ${report.period.endDate}`;

  // Hoja 1: Resumen de Resultados
  const summarySheet = workbook.addWorksheet('Resumen Financiero');
  summarySheet.columns = [
    { header: 'Concepto', key: 'label', width: 42 },
    { header: 'Monto (CRC)', key: 'value', width: 22 },
  ];

  summarySheet.insertRow(1, [report.businessName]);
  summarySheet.insertRow(2, [`Período: ${periodLabel}`]);
  summarySheet.insertRow(3, [`Fecha de generación: ${generatedDate} (America/Costa_Rica)`]);
  summarySheet.insertRow(4, []);
  summarySheet.getRow(1).font = { bold: true, size: 14 };
  summarySheet.getRow(5).font = { bold: true };

  const ind = report.indicators;
  const rows = [
    { label: 'Ventas realizadas (servicios completados)', value: ind.salesTotal },
    { label: 'Dinero efectivamente recibido (cobros)', value: ind.cashReceived },
    { label: 'Saldos pendientes del período (por cobrar)', value: ind.accountsReceivablePeriod },
    { label: 'Total global cuentas por cobrar', value: ind.accountsReceivableGlobal },
    { label: 'Gastos registrados', value: ind.expensesRegistered },
    { label: 'Gastos efectivamente pagados', value: ind.expensesPaid },
    { label: 'Obligaciones pendientes con proveedores', value: ind.supplierObligations },
    { label: 'Flujo neto de caja (Recibido - Gastos pagados)', value: ind.netCashFlow },
    { label: 'Resultado operativo estimado (Ventas - Gastos)', value: ind.estimatedOperatingResult },
  ];

  for (const r of rows) {
    const added = summarySheet.addRow(r);
    added.getCell('value').numFmt = '₡#,##0.00';
  }
  summarySheet.addRow([]);
  summarySheet.addRow({ label: report.disclaimer, value: '' });

  // Hoja 2: Ingresos y Saldos Pendientes
  const incomeSheet = workbook.addWorksheet('Ingresos y Pendientes');
  incomeSheet.columns = [
    { header: 'Fecha', key: 'serviceDate', width: 14 },
    { header: 'Clienta', key: 'clientName', width: 28 },
    { header: 'Servicios realizados', key: 'services', width: 38 },
    { header: 'Total venta', key: 'totalAmount', width: 16 },
    { header: 'Recibido', key: 'amountPaid', width: 16 },
    { header: 'Saldo pendiente', key: 'balanceDue', width: 16 },
    { header: 'Estado', key: 'paymentStatus', width: 14 },
  ];
  incomeSheet.getRow(1).font = { bold: true };

  for (const tx of report.reports.income.transactions) {
    const r = incomeSheet.addRow(tx);
    r.getCell('totalAmount').numFmt = '₡#,##0.00';
    r.getCell('amountPaid').numFmt = '₡#,##0.00';
    r.getCell('balanceDue').numFmt = '₡#,##0.00';
  }
  const incTotals = incomeSheet.addRow({
    serviceDate: 'TOTALES',
    clientName: '',
    services: '',
    totalAmount: ind.salesTotal,
    amountPaid: report.reports.income.transactions.reduce((a, b) => a + b.amountPaid, 0),
    balanceDue: ind.accountsReceivablePeriod,
    paymentStatus: '',
  });
  incTotals.font = { bold: true };
  incTotals.getCell('totalAmount').numFmt = '₡#,##0.00';
  incTotals.getCell('amountPaid').numFmt = '₡#,##0.00';
  incTotals.getCell('balanceDue').numFmt = '₡#,##0.00';

  // Hoja 3: Gastos y Compras
  const expSheet = workbook.addWorksheet('Gastos y Proveedores');
  expSheet.columns = [
    { header: 'Fecha', key: 'purchaseDate', width: 14 },
    { header: 'Descripción', key: 'description', width: 32 },
    { header: 'Categoría', key: 'categoryLabel', width: 24 },
    { header: 'Proveedor', key: 'supplierName', width: 24 },
    { header: 'Método', key: 'paymentMethodLabel', width: 18 },
    { header: 'Total', key: 'totalAmount', width: 16 },
    { header: 'Pagado', key: 'amountPaid', width: 16 },
    { header: 'Pendiente', key: 'pendingAmount', width: 16 },
  ];
  expSheet.getRow(1).font = { bold: true };

  for (const exp of report.reports.expenses.items) {
    const r = expSheet.addRow(exp);
    r.getCell('totalAmount').numFmt = '₡#,##0.00';
    r.getCell('amountPaid').numFmt = '₡#,##0.00';
    r.getCell('pendingAmount').numFmt = '₡#,##0.00';
  }
  const expTotals = expSheet.addRow({
    purchaseDate: 'TOTALES',
    description: '',
    categoryLabel: '',
    supplierName: '',
    paymentMethodLabel: '',
    totalAmount: ind.expensesRegistered,
    amountPaid: ind.expensesPaid,
    pendingAmount: ind.supplierObligations,
  });
  expTotals.font = { bold: true };
  expTotals.getCell('totalAmount').numFmt = '₡#,##0.00';
  expTotals.getCell('amountPaid').numFmt = '₡#,##0.00';
  expTotals.getCell('pendingAmount').numFmt = '₡#,##0.00';

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

function buildPdfBuffer(report) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const ind = report.indicators;
    const generatedDate = getCostaRicaDateString();

    doc.fontSize(18).fillColor('#2E2725').text(`${report.businessName} — Reporte Financiero`);
    doc
      .fontSize(10)
      .fillColor('#726561')
      .text(`Período: ${report.period.startDate} al ${report.period.endDate}`)
      .text(`Generado el: ${generatedDate} (America/Costa_Rica)`);

    doc.moveDown(1);
    doc.fontSize(12).fillColor('#2E2725').text('Resumen Ejecutivo', { underline: true });
    doc.moveDown(0.4);

    const summaryItems = [
      ['Ventas realizadas (servicios)', formatCRC(ind.salesTotal)],
      ['Dinero efectivamente recibido', formatCRC(ind.cashReceived)],
      ['Saldos pendientes de cobro (período)', formatCRC(ind.accountsReceivablePeriod)],
      ['Gastos registrados', formatCRC(ind.expensesRegistered)],
      ['Gastos efectivamente pagados', formatCRC(ind.expensesPaid)],
      ['Obligaciones pendientes con proveedores', formatCRC(ind.supplierObligations)],
      ['Flujo neto de caja (Recibido - Gastos pagados)', formatCRC(ind.netCashFlow)],
      ['Resultado operativo estimado (Ventas - Gastos)', formatCRC(ind.estimatedOperatingResult)],
    ];

    doc.fontSize(10);
    for (const [label, val] of summaryItems) {
      doc.fillColor('#2E2725').text(`${label}: `, { continued: true }).font('Helvetica-Bold').text(val).font('Helvetica');
    }

    doc.moveDown(0.5);
    doc.fontSize(8).fillColor('#726561').text(report.disclaimer);

    // Sección Ingresos
    doc.moveDown(1);
    doc.fontSize(12).fillColor('#2E2725').text('Detalle de Servicios e Ingresos', { underline: true });
    doc.moveDown(0.4);
    doc.fontSize(9);
    if (report.reports.income.transactions.length === 0) {
      doc.fillColor('#726561').text('Sin operaciones registradas en este período.');
    } else {
      for (const tx of report.reports.income.transactions.slice(0, 40)) {
        doc
          .fillColor('#2E2725')
          .text(
            `${tx.serviceDate} | ${tx.clientName} | ${tx.services || 'Servicio'} — Total: ${formatCRC(
              tx.totalAmount
            )} | Pagado: ${formatCRC(tx.amountPaid)} | Pendiente: ${formatCRC(tx.balanceDue)}`
          );
      }
    }

    // Sección Gastos
    doc.moveDown(1);
    doc.fontSize(12).fillColor('#2E2725').text('Detalle de Gastos y Compras', { underline: true });
    doc.moveDown(0.4);
    doc.fontSize(9);
    if (report.reports.expenses.items.length === 0) {
      doc.fillColor('#726561').text('Sin gastos registrados en este período.');
    } else {
      for (const exp of report.reports.expenses.items.slice(0, 40)) {
        doc
          .fillColor('#2E2725')
          .text(
            `${exp.purchaseDate} | ${exp.description} (${exp.categoryLabel}) | ${exp.supplierName} — Total: ${formatCRC(
              exp.totalAmount
            )} | Pagado: ${formatCRC(exp.amountPaid)} | Pendiente: ${formatCRC(exp.pendingAmount)}`
          );
      }
    }

    doc.end();
  });
}

module.exports = {
  buildExcelBuffer,
  buildPdfBuffer,
};
