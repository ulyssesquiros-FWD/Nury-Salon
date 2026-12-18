const crypto = require('crypto');
const { BusinessSetting } = require('../../models');
const { executeTool, minimizeName } = require('./ai-tools.service');
const { getCostaRicaDateString, getCostaRicaTomorrowDateString, getCostaRicaGreeting } = require('../../utils/date');

const PROHIBITED_ACTION_PATTERNS = [
  {
    regex: /(registra|marca|pon|cobra|aplica|confirma|anota).{0,25}(pago|abono|pagado|cobro)/i,
    action: 'registrar o modificar pagos',
    guidance: 'Puedes hacerlo de forma segura desde la sección "Pagos pendientes" o "Ingresos".',
  },
  {
    regex: /(elimina|borra|quita).{0,25}(clienta|cliente|cita|ingreso|pago|gasto|servicio)/i,
    action: 'eliminar registros',
    guidance: 'La eliminación o desactivación requiere confirmación humana en el módulo correspondiente.',
  },
  {
    regex: /(cancela|reprograma|mueve|cambia).{0,25}(cita|agenda|horario)/i,
    action: 'cancelar o modificar citas',
    guidance: 'Abre el módulo "Agenda" para reprogramar o cancelar la cita directamente.',
  },
  {
    regex: /(cambia|modifica|actualiza|edita).{0,25}(precio|tarifa|monto|gasto|ingreso)/i,
    action: 'modificar precios o montos financieros',
    guidance: 'Edita los importes directamente desde "Servicios", "Ingresos" o "Gastos".',
  },
  {
    regex: /(env[ií]a|manda|escribe).{0,25}(whatsapp|mensaje|correo|sms)/i,
    action: 'enviar mensajes externos a clientas',
    guidance: 'Nury AI puede sugerir textos, pero el envío externo requiere tu confirmación explícita.',
  },
];

function detectProhibitedActionIntent(text) {
  const clean = String(text || '').trim();
  for (const rule of PROHIBITED_ACTION_PATTERNS) {
    if (rule.regex.test(clean)) {
      return rule;
    }
  }
  return null;
}

function buildContextSignature(payload) {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0, 16);
}

async function buildDailyContext(user) {
  const today = getCostaRicaDateString();
  const tomorrow = getCostaRicaTomorrowDateString();
  const greeting = getCostaRicaGreeting();

  const [
    settings,
    todaySchedule,
    tomorrowSchedule,
    dayIncome,
    monthIncome,
    pendingPayments,
    monthExpenses,
    pendingSuppliers,
    availability,
  ] = await Promise.all([
    BusinessSetting.findOne({ attributes: ['businessName', 'currency', 'timezone'] }),
    executeTool('get_today_schedule'),
    executeTool('get_tomorrow_schedule'),
    executeTool('get_income_summary', { period: 'day' }),
    executeTool('get_income_summary', { period: 'month' }),
    executeTool('get_pending_payments'),
    executeTool('get_expense_summary', { period: 'month' }),
    executeTool('get_pending_suppliers'),
    executeTool('get_schedule_availability', { days: 4 }),
  ]);

  const context = {
    today,
    tomorrow,
    greeting,
    timezone: 'America/Costa_Rica',
    currency: settings?.currency || 'CRC',
    businessName: settings?.businessName || "Nury's Salon",
    adminName: minimizeName(user?.fullName || 'Nury'),
    todaySchedule,
    tomorrowSchedule,
    dayIncome,
    monthIncome,
    pendingPayments,
    monthExpenses,
    pendingSuppliers,
    availability,
  };

  return {
    context,
    signature: buildContextSignature(context),
  };
}

async function buildTomorrowContext(user) {
  const tomorrow = getCostaRicaTomorrowDateString();
  const [settings, tomorrowSchedule, availability, pendingPayments] = await Promise.all([
    BusinessSetting.findOne({ attributes: ['businessName', 'currency'] }),
    executeTool('get_tomorrow_schedule'),
    executeTool('get_schedule_availability', { days: 3 }),
    executeTool('get_pending_payments'),
  ]);

  const context = {
    tomorrow,
    timezone: 'America/Costa_Rica',
    currency: settings?.currency || 'CRC',
    businessName: settings?.businessName || "Nury's Salon",
    adminName: minimizeName(user?.fullName || 'Nury'),
    tomorrowSchedule,
    availability,
    pendingPaymentsCount: pendingPayments.count,
    pendingPaymentsTotal: pendingPayments.totalPending,
  };

  return {
    context,
    signature: buildContextSignature(context),
  };
}

/**
 * Selecciona herramientas de solo lectura relevantes según la pregunta de la administradora.
 */
async function gatherChatContext(user, message) {
  const q = String(message || '').toLowerCase();
  const { context: base } = await buildDailyContext(user);

  const extra = {};
  if (/semana|semanal/.test(q)) {
    extra.weekIncome = await executeTool('get_income_summary', { period: 'week' });
    extra.weekAppointments = await executeTool('get_appointments_by_period', { period: 'week' });
  }
  if (/servicio|solicitad|popular|m[aá]s vend/.test(q)) {
    extra.topServices = await executeTool('get_top_services', { period: 'month' });
  }
  if (/frecuent|visita|clienta/.test(q)) {
    extra.frequentClients = await executeTool('get_frequent_clients');
  }
  if (/pago|abono|historial|m[eé]todo/.test(q)) {
    extra.paymentHistory = await executeTool('get_payment_history', { period: 'month' });
  }
  if (/disponib|libre|hueco|espacio|d[ií]a/.test(q)) {
    extra.availability7Days = await executeTool('get_schedule_availability', { days: 7 });
  }

  return {
    ...base,
    ...extra,
  };
}

module.exports = {
  detectProhibitedActionIntent,
  buildDailyContext,
  buildTomorrowContext,
  gatherChatContext,
};
