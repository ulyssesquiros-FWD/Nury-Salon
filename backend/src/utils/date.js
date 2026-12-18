const COSTA_RICA_TZ = 'America/Costa_Rica';

/**
 * Devuelve la fecha local (YYYY-MM-DD) en zona horaria America/Costa_Rica.
 */
function getCostaRicaDateString(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: COSTA_RICA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

/**
 * Devuelve la fecha de mañana (YYYY-MM-DD) en America/Costa_Rica.
 */
function getCostaRicaTomorrowDateString(date = new Date()) {
  const tomorrow = new Date(date.getTime() + 24 * 60 * 60 * 1000);
  return getCostaRicaDateString(tomorrow);
}

/**
 * Devuelve saludo en español natural según la hora en Costa Rica.
 */
function getCostaRicaGreeting(date = new Date()) {
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone: COSTA_RICA_TZ,
    hour: 'numeric',
    hour12: false,
  }).format(date);
  const hour = Number(hourStr);

  if (hour < 12) return '¡Buenos días!';
  if (hour < 18) return '¡Buenas tardes!';
  return '¡Buenas noches!';
}

function formatCRC(amount) {
  const numeric = Number(amount || 0);
  return `₡${new Intl.NumberFormat('es-CR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(numeric)}`;
}

/**
 * Normaliza HH:MM o HH:MM:SS a HH:MM:SS.
 */
function normalizeTime(timeStr) {
  if (!timeStr) return '00:00:00';
  const parts = String(timeStr).trim().split(':');
  const hh = String(Number(parts[0] || 0)).padStart(2, '0');
  const mm = String(Number(parts[1] || 0)).padStart(2, '0');
  const ss = String(Number(parts[2] || 0)).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

/**
 * Suma minutos a una hora HH:MM(:SS) y devuelve HH:MM:SS (máximo 23:59:00).
 */
function addMinutesToTime(timeStr, minutesToAdd) {
  const [h, m] = normalizeTime(timeStr).split(':').map(Number);
  const totalMinutes = h * 60 + m + Number(minutesToAdd || 0);
  const clamped = Math.min(Math.max(totalMinutes, 0), 23 * 60 + 59);
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}:00`;
}

function timeToMinutes(timeStr) {
  const [h, m] = normalizeTime(timeStr).split(':').map(Number);
  return h * 60 + m;
}

function addDaysToDateString(dateStr, delta) {
  const d = new Date(`${dateStr}T12:00:00-06:00`);
  d.setDate(d.getDate() + delta);
  return getCostaRicaDateString(d);
}

/**
 * Diferencia en días calendario entre dos fechas YYYY-MM-DD (Costa Rica).
 */
function diffCalendarDays(startDateStr, endDateStr) {
  const start = new Date(`${startDateStr}T12:00:00-06:00`);
  const end = new Date(`${endDateStr}T12:00:00-06:00`);
  return Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
}

function getPeriodRange(period = 'month', customStart = null, customEnd = null) {
  const today = getCostaRicaDateString();
  if (period === 'custom' && customStart && customEnd) {
    return {
      period: 'custom',
      startDate: customStart <= customEnd ? customStart : customEnd,
      endDate: customStart <= customEnd ? customEnd : customStart,
    };
  }
  if (period === 'day') {
    return { period: 'day', startDate: today, endDate: today };
  }
  if (period === 'week') {
    const d = new Date(`${today}T12:00:00-06:00`);
    const day = d.getDay();
    const diffToMon = day === 0 ? -6 : 1 - day;
    const startDate = addDaysToDateString(today, diffToMon);
    const endDate = addDaysToDateString(startDate, 6);
    return { period: 'week', startDate, endDate };
  }
  if (period === 'year') {
    const year = today.slice(0, 4);
    return { period: 'year', startDate: `${year}-01-01`, endDate: `${year}-12-31` };
  }
  // default: month
  const [y, m] = today.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return {
    period: 'month',
    startDate: `${y}-${String(m).padStart(2, '0')}-01`,
    endDate: `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
  };
}

module.exports = {
  COSTA_RICA_TZ,
  getCostaRicaDateString,
  getCostaRicaTomorrowDateString,
  getCostaRicaGreeting,
  formatCRC,
  normalizeTime,
  addMinutesToTime,
  timeToMinutes,
  addDaysToDateString,
  diffCalendarDays,
  getPeriodRange,
};
