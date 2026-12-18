const financeService = require('../services/finance.service');
const exportService = require('../services/export.service');

async function overview(req, res, next) {
  try {
    const report = await financeService.getFinancialReport({
      period: req.query.period || 'month',
      startDate: req.query.startDate,
      endDate: req.query.endDate,
    });
    res.json({ ok: true, ...report });
  } catch (err) {
    next(err);
  }
}

async function reports(req, res, next) {
  try {
    const report = await financeService.getFinancialReport({
      period: req.query.period || 'month',
      startDate: req.query.startDate,
      endDate: req.query.endDate,
    });
    res.json({ ok: true, ...report });
  } catch (err) {
    next(err);
  }
}

async function exportExcel(req, res, next) {
  try {
    const report = await financeService.getFinancialReport({
      period: req.query.period || 'month',
      startDate: req.query.startDate,
      endDate: req.query.endDate,
    });
    const buffer = await exportService.buildExcelBuffer(report);
    const filename = `nurys-salon-reporte-${report.period.startDate}-a-${report.period.endDate}.xlsx`;

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

async function exportPdf(req, res, next) {
  try {
    const report = await financeService.getFinancialReport({
      period: req.query.period || 'month',
      startDate: req.query.startDate,
      endDate: req.query.endDate,
    });
    const buffer = await exportService.buildPdfBuffer(report);
    const filename = `nurys-salon-reporte-${report.period.startDate}-a-${report.period.endDate}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  overview,
  reports,
  exportExcel,
  exportPdf,
};
