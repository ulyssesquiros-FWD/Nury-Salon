const { Client, Service } = require('../../models');
const {
  getCostaRicaDateString,
  getCostaRicaTomorrowDateString,
  addDaysToDateString,
  normalizeTime,
} = require('../../utils/date');
const { roundMoney } = require('../../utils/money');

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const SPANISH_NUMBERS = {
  cero: 0,
  un: 1,
  uno: 1,
  una: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  dieciseis: 16,
  diecisiete: 17,
  dieciocho: 18,
  diecinueve: 19,
  veinte: 20,
  veintiuno: 21,
  veintiun: 21,
  veintidos: 22,
  veintitres: 23,
  veinticuatro: 24,
  veinticinco: 25,
  treinta: 30,
  cuarenta: 40,
  cincuenta: 50,
  sesenta: 60,
  setenta: 70,
  ochenta: 80,
  noventa: 90,
  cien: 100,
  ciento: 100,
  doscientos: 200,
  doscientas: 200,
  trescientos: 300,
  cuatrocientos: 400,
  quinientos: 500,
  quinientas: 500,
  seiscientos: 600,
  setecientos: 700,
  ochocientos: 800,
  novecientos: 900,
};

const STOP_WORDS = new Set([
  'hola',
  'nury',
  'por',
  'favor',
  'para',
  'con',
  'que',
  'las',
  'los',
  'una',
  'uno',
  'del',
  'hoy',
  'manana',
  'pasado',
  'cita',
  'citas',
  'agenda',
  'agendar',
  'reservar',
  'reprogramar',
  'cancelar',
  'pago',
  'pagos',
  'pago',
  'abono',
  'abonar',
  'abono',
  'clienta',
  'cliente',
  'servicio',
  'servicios',
  'colones',
  'mil',
  'efectivo',
  'sinpe',
  'movil',
  'tarjeta',
  'transferencia',
  'gasto',
  'gastos',
  'compra',
  'registrar',
  'busca',
  'buscar',
  'historial',
  'necesita',
  'quiere',
  'esta',
  'este',
  'tarde',
  'noche',
  'mañana',
  'media',
  'cuarto',
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]);

function parseSpanishAmount(transcript) {
  const norm = normalizeText(transcript);
  if (!norm) return null;

  // 1) Montos con dígito (evitando confundir horas como 10:30 o fechas 2026-12-18)
  const cleanedForDigits = norm
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}\b/g, ' ')
    .replace(/(?:a las|a la)\s+\d{1,2}(?:\s*(?:am|pm|de la manana|de la tarde|de la noche))?/g, ' ');

  const digitMatch = cleanedForDigits.match(/(?:₡|crc)?\s*(\d{1,3}(?:[.,\s]\d{3})+|\d{2,8}(?:[.,]\d{1,2})?)\s*(mil|colones)?/);
  if (digitMatch) {
    const rawNum = digitMatch[1].replace(/[\s,]/g, (m) => (m === ',' && /\d,\d{2}$/.test(digitMatch[1]) ? '.' : ''));
    // Quitar separador de miles cuando tiene puntos estilo 15.000
    const normalizedNum = /^\d{1,3}(\.\d{3})+$/.test(digitMatch[1].trim())
      ? digitMatch[1].replace(/\./g, '')
      : rawNum;
    let val = Number(normalizedNum);
    if (digitMatch[2] === 'mil' && val < 1000) {
      val *= 1000;
    }
    if (Number.isFinite(val) && val > 0) {
      return roundMoney(val);
    }
  }

  // 2) Montos en palabras españolas ("cinco mil", "quince mil quinientos")
  const tokens = norm.replace(/[^\w\s]/g, ' ').split(/\s+/).filter(Boolean);
  let total = 0;
  let current = 0;
  let sawAmountWord = false;

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    // Evitar interpretar horas ("a las diez") o fechas ("el veinte") como dinero
    if (i >= 2 && tokens[i - 2] === 'a' && (tokens[i - 1] === 'las' || tokens[i - 1] === 'la')) {
      continue;
    }
    if (tok === 'y') continue;

    if (tok === 'mil') {
      sawAmountWord = true;
      total += (current || 1) * 1000;
      current = 0;
    } else if (SPANISH_NUMBERS[tok] !== undefined) {
      const nextTok = tokens[i + 1];
      const val = SPANISH_NUMBERS[tok];
      if (val >= 100 || nextTok === 'mil' || total > 0) {
        sawAmountWord = true;
        current += val;
      }
    } else if (sawAmountWord && current > 0) {
      break;
    }
  }

  const finalVal = total + current;
  return sawAmountWord && finalVal > 0 ? roundMoney(finalVal) : null;
}

function parseSpanishDate(transcript) {
  const norm = normalizeText(transcript);
  const today = getCostaRicaDateString();

  const isoMatch = norm.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];

  if (norm.includes('pasado manana')) {
    return addDaysToDateString(today, 2);
  }
  if (/\bmanana\b/.test(norm)) {
    return getCostaRicaTomorrowDateString();
  }
  if (/\bhoy\b/.test(norm)) {
    return today;
  }

  const weekdays = {
    domingo: 0,
    lunes: 1,
    martes: 2,
    miercoles: 3,
    jueves: 4,
    viernes: 5,
    sabado: 6,
  };
  for (const [dayName, targetDow] of Object.entries(weekdays)) {
    if (new RegExp(`\\b${dayName}\\b`).test(norm)) {
      const nowCr = new Date(`${today}T12:00:00-06:00`);
      const currentDow = nowCr.getDay();
      let diff = (targetDow - currentDow + 7) % 7;
      if (diff === 0) diff = 7;
      return addDaysToDateString(today, diff);
    }
  }

  return null;
}

function parseSpanishTime(transcript) {
  const norm = normalizeText(transcript);

  const hhmmMatch = norm.match(/\b(\d{1,2}):(\d{2})\s*(am|pm|de la tarde|de la noche|de la manana)?\b/);
  if (hhmmMatch) {
    let h = Number(hhmmMatch[1]);
    const m = Number(hhmmMatch[2]);
    const suffix = hhmmMatch[3] || '';
    if ((suffix === 'pm' || suffix.includes('tarde') || suffix.includes('noche')) && h < 12) {
      h += 12;
    } else if (suffix === 'am' && h === 12) {
      h = 0;
    }
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return normalizeTime(`${h}:${m}`);
    }
  }

  const spokenDigitMatch = norm.match(
    /(?:a las|a la)\s+(\d{1,2})(?:\s*(?:y\s*(media|cuarto)|con\s*(\d{2})))?\s*(am|pm|de la tarde|de la noche|de la manana)?/
  );
  if (spokenDigitMatch) {
    let h = Number(spokenDigitMatch[1]);
    const m =
      spokenDigitMatch[2] === 'media'
        ? 30
        : spokenDigitMatch[2] === 'cuarto'
          ? 15
          : Number(spokenDigitMatch[3] || 0);
    const suffix = spokenDigitMatch[4] || '';
    if ((suffix === 'pm' || suffix.includes('tarde') || suffix.includes('noche')) && h < 12) {
      h += 12;
    }
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return normalizeTime(`${h}:${m}`);
    }
  }

  const wordHourMatch = norm.match(
    /(?:a las|a la)\s+(una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)(?:\s+y\s+(media|cuarto))?\s*(am|pm|de la tarde|de la noche|de la manana)?/
  );
  if (wordHourMatch) {
    let h = SPANISH_NUMBERS[wordHourMatch[1]];
    const m = wordHourMatch[2] === 'media' ? 30 : wordHourMatch[2] === 'cuarto' ? 15 : 0;
    const suffix = wordHourMatch[3] || '';
    if ((suffix === 'pm' || suffix.includes('tarde') || suffix.includes('noche')) && h < 12) {
      h += 12;
    } else if (!suffix && h >= 1 && h <= 6) {
      // En un salón, horas de 1 a 6 sin sufijo suelen corresponder a la tarde (13:00–18:00)
      h += 12;
    }
    if (h >= 0 && h <= 23) {
      return normalizeTime(`${h}:${m}`);
    }
  }

  return null;
}

function parsePaymentMethod(transcript) {
  const norm = normalizeText(transcript);
  if (norm.includes('sinpe')) return 'sinpe_movil';
  if (norm.includes('transferencia') || norm.includes('banco')) return 'bank_transfer';
  if (norm.includes('tarjeta') || norm.includes('datafono')) return 'card';
  if (norm.includes('efectivo') || norm.includes('cash')) return 'cash';
  return 'cash';
}

async function findMatchingClients(transcript, selectedClientId = null) {
  if (selectedClientId) {
    const exact = await Client.findByPk(Number(selectedClientId));
    return {
      matches: exact && exact.isActive ? [exact] : [],
      queryName: exact?.fullName || null,
    };
  }

  const norm = normalizeText(transcript);
  const clients = await Client.findAll({
    where: { isActive: true },
    attributes: ['id', 'fullName', 'phone', 'email', 'notes'],
    order: [['fullName', 'ASC']],
  });

  if (clients.length === 0) {
    return { matches: [], queryName: null };
  }

  // 1) Coincidencia por nombre completo exacto incluido en el texto
  const fullMatches = clients.filter((c) => norm.includes(normalizeText(c.fullName)));
  if (fullMatches.length > 0) {
    return { matches: fullMatches, queryName: fullMatches[0].fullName };
  }

  // 2) Coincidencia por tokens útiles del dictado (ej. "María" -> encuentra todas las Marías)
  const words = norm
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !SPANISH_NUMBERS[w]);

  const tokenMatches = [];
  for (const c of clients) {
    const nameTokens = normalizeText(c.fullName).split(/\s+/);
    const matched = words.some((w) => nameTokens.some((nt) => nt === w || (w.length >= 4 && nt.startsWith(w))));
    if (matched) {
      tokenMatches.push(c);
    }
  }

  return { matches: tokenMatches, queryName: words[0] || null };
}

async function findMatchingServices(transcript) {
  const norm = normalizeText(transcript);
  const services = await Service.findAll({
    where: { isActive: true },
    attributes: ['id', 'name', 'defaultPrice', 'estimatedDurationMin'],
    order: [['name', 'ASC']],
  });

  const matched = services.filter((svc) => {
    const svcNorm = normalizeText(svc.name);
    if (norm.includes(svcNorm)) return true;
    const svcTokens = svcNorm.split(/\s+/).filter((t) => t.length >= 4);
    return svcTokens.some((t) => norm.includes(t));
  });

  return matched;
}

function classifyIntent(transcript) {
  const norm = normalizeText(transcript);

  // Operaciones que siempre requieren confirmación explícita
  if (
    /\b(abono|abono|abonar|pago|pago|pagar|cancelo|cancela una deuda|saldo)\b/.test(norm) &&
    !/\b(pendientes|por cobrar|cuanto me deben|quien debe|revisar pagos|deudas)\b/.test(norm)
  ) {
    return 'register_payment';
  }

  if (/\b(reprogramar|reprograma|cambiar la cita|mover cita|mover la cita)\b/.test(norm)) {
    return 'reschedule_appointment';
  }

  if (/\b(cancelar cita|cancela la cita|anular cita)\b/.test(norm)) {
    return 'cancel_appointment';
  }

  if (/\b(agendar|agenda|agendame|reservar|reserva|nueva cita|cita para)\b/.test(norm)) {
    return 'create_appointment';
  }

  if (/\b(nueva clienta|registrar clienta|crear clienta|agrega a una clienta)\b/.test(norm)) {
    return 'create_client';
  }

  if (/\b(registrar gasto|anota un gasto|compre|compra de|gasto de)\b/.test(norm) && !/\b(cuanto|resumen|pendientes|mes|lista)\b/.test(norm)) {
    return 'create_expense';
  }

  if (/\b(registrar servicio|cobrar servicio|vino sin cita|servicio realizado)\b/.test(norm)) {
    return 'create_transaction';
  }

  // Consultas de solo lectura
  if (/\b(resumen de hoy|como esta hoy|agenda de hoy|citas de hoy|que tengo hoy)\b/.test(norm)) {
    return 'query_today_summary';
  }

  if (/\b(manana|citas de manana|agenda de manana)\b/.test(norm)) {
    return 'query_tomorrow_summary';
  }

  if (/\b(disponibilidad|espacio|espacios libres|horarios libres|hueco)\b/.test(norm)) {
    return 'query_availability';
  }

  if (/\b(historial)\b/.test(norm) || /\b(buscar clienta|busca a|telefono de|datos de)\b/.test(norm)) {
    return 'query_client';
  }

  if (/\b(recordatorio|recordatorios|recomendacion|recomendaciones)\b/.test(norm)) {
    return 'query_reminders';
  }

  if (/\b(pendiente|pendientes|por cobrar|deben|deudas|gastos pendientes)\b/.test(norm)) {
    if (norm.includes('gasto')) return 'query_pending_expenses';
    return 'query_pending_payments';
  }

  if (/\b(gasto|gastos)\b/.test(norm)) {
    return 'query_expenses';
  }

  if (/\b(dinero recibido|ingresos|cuanto ganamos|cuanto hemos ganado|resultados|finanzas|flujo)\b/.test(norm)) {
    return 'query_finance';
  }

  return 'general_chat';
}

module.exports = {
  normalizeText,
  parseSpanishAmount,
  parseSpanishDate,
  parseSpanishTime,
  parsePaymentMethod,
  findMatchingClients,
  findMatchingServices,
  classifyIntent,
};
