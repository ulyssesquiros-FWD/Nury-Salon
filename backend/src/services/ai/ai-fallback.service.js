const { formatCRC } = require('../../utils/date');

function buildDailySummaryFallback(context) {
  const {
    greeting,
    businessName,
    todaySchedule,
    tomorrowSchedule,
    dayIncome,
    monthIncome,
    pendingPayments,
    monthExpenses,
    pendingSuppliers,
  } = context;

  const lines = [`${greeting} Bienvenida a ${businessName}.`];

  if (todaySchedule.count > 0) {
    const first = todaySchedule.appointments[0];
    lines.push(
      `Hoy tienes ${todaySchedule.count} ${
        todaySchedule.count === 1 ? 'cita programada' : 'citas programadas'
      }; la primera es a las ${first.startTime} con ${first.client}.`
    );
  } else {
    lines.push('Hoy no tienes citas programadas en tu agenda todavía.');
  }

  if (dayIncome.cashReceived > 0) {
    lines.push(`En el día llevas ${formatCRC(dayIncome.cashReceived)} recibidos.`);
  }

  if (pendingPayments.totalPending > 0) {
    lines.push(
      `Tienes ${formatCRC(pendingPayments.totalPending)} pendientes de cobro (${
        pendingPayments.count
      } ${pendingPayments.count === 1 ? 'cuenta' : 'cuentas'}).`
    );
  }

  const tomorrowSummary =
    tomorrowSchedule.count > 0
      ? `Mañana tienes ${tomorrowSchedule.count} ${
          tomorrowSchedule.count === 1 ? 'cita agendada' : 'citas agendadas'
        } desde las ${tomorrowSchedule.appointments[0].startTime} (${tomorrowSchedule.appointments
          .slice(0, 3)
          .map((a) => `${a.startTime} ${a.client}`)
          .join(', ')}).`
      : 'Mañana tienes la agenda libre hasta el momento, ideal para acomodar nuevas clientas.';

  const todayHighlights = [
    `Citas de hoy: ${todaySchedule.count}`,
    `Cobrado hoy: ${formatCRC(dayIncome.cashReceived)}`,
    `Cobrado este mes: ${formatCRC(monthIncome.cashReceived)} · Gastos: ${formatCRC(
      monthExpenses.expensesRegistered
    )}`,
  ];

  const recommendations = [];
  if (pendingPayments.count > 0) {
    recommendations.push(
      `Revisar los ${pendingPayments.count} pagos pendientes (${formatCRC(
        pendingPayments.totalPending
      )}) antes de cerrar el día.`
    );
  }
  if (todaySchedule.count > 0) {
    recommendations.push(
      'Confirmar las próximas citas del día y preparar los materiales con anticipación.'
    );
  } else {
    recommendations.push('Aprovechar el día para dar seguimiento a clientas frecuentes o agenda de mañana.');
  }
  if (pendingSuppliers.totalPending > 0) {
    recommendations.push(
      `Tienes ${formatCRC(pendingSuppliers.totalPending)} pendientes con proveedores por revisar.`
    );
  }

  return {
    welcomeMessage: lines.join(' '),
    todayHighlights,
    tomorrowSummary,
    recommendations,
  };
}

function buildTomorrowSummaryFallback(context) {
  const { tomorrowSchedule, availability, pendingPaymentsTotal } = context;

  if (tomorrowSchedule.count === 0) {
    return {
      welcomeMessage:
        'Para mañana aún no hay citas registradas en la agenda. Tienes disponibilidad completa para agendar nuevas clientas.',
      todayHighlights: ['Citas para mañana: 0', 'Disponibilidad: Día libre'],
      tomorrowSummary: 'Agenda abierta para nuevos espacios.',
      recommendations: [
        pendingPaymentsTotal > 0
          ? `Puedes aprovechar para recordar los ${formatCRC(pendingPaymentsTotal)} en saldos pendientes.`
          : 'Buen momento para confirmar citas de la semana.',
      ],
    };
  }

  const listText = tomorrowSchedule.appointments
    .slice(0, 4)
    .map((a) => `${a.startTime} ${a.client} (${a.services.join(', ') || 'Servicio'})`)
    .join(' · ');

  return {
    welcomeMessage: `Para mañana tienes ${tomorrowSchedule.count} ${
      tomorrowSchedule.count === 1 ? 'cita programada' : 'citas programadas'
    }, iniciando a las ${tomorrowSchedule.appointments[0].startTime}.`,
    todayHighlights: [
      `Citas de mañana: ${tomorrowSchedule.count}`,
      `Horarios: ${listText}`,
      `Disponibilidad general: ${availability.days?.[1]?.availabilityLevel || 'consultar agenda'}`,
    ],
    tomorrowSummary: listText,
    recommendations: [
      'Preparar los productos e insumos necesarios para los servicios programados.',
      'Enviar o revisar confirmaciones de asistencia con un día de anticipación.',
    ],
  };
}

function buildChatFallback(message, context) {
  const q = String(message || '').toLowerCase();

  if (/mañana/.test(q)) {
    const tom = context.tomorrowSchedule;
    if (tom.count === 0) {
      return {
        answer: 'Para mañana todavía no tienes citas programadas en la agenda.',
        highlights: ['Disponibilidad completa mañana'],
        suggestedAction: 'Puedes agendar citas desde el botón "Agendar cita".',
      };
    }
    const detail = tom.appointments
      .map((a) => `${a.startTime} con ${a.client} (${a.services.join(', ') || 'Servicio'})`)
      .join('; ');
    return {
      answer: `Para mañana tienes ${tom.count} ${
        tom.count === 1 ? 'cita' : 'citas'
      }: ${detail}.`,
      highlights: [`Total citas mañana: ${tom.count}`],
      suggestedAction: 'Revisa la sección Agenda para confirmar o ajustar horarios.',
    };
  }

  if (/recordatorio|seguimiento|pendiente|debe|cobrar|saldo|deuda/.test(q) && !/proveedor/.test(q)) {
    const p = context.pendingPayments;
    if (p.count === 0 && (p.pendingRemindersCount || 0) === 0) {
      return {
        answer: '¡Buenas noticias! No hay clientas con pagos pendientes ni recordatorios por revisar.',
        highlights: ['Saldos pendientes: ₡0', 'Recordatorios pendientes: 0'],
        suggestedAction: null,
      };
    }
    const list = p.items
      .slice(0, 6)
      .map((i) => `${i.client} (${formatCRC(i.balanceDue)})`)
      .join(', ');
    const reminderNote =
      p.pendingRemindersCount > 0
        ? ` Tienes ${p.pendingRemindersCount} ${
            p.pendingRemindersCount === 1
              ? 'recordatorio activo que requiere seguimiento'
              : 'recordatorios activos que requieren seguimiento'
          }.`
        : '';
    return {
      answer: `Actualmente tienes ${p.count} ${
        p.count === 1 ? 'cuenta pendiente' : 'cuentas pendientes'
      } por un total de ${formatCRC(p.totalPending)}: ${list}.${reminderNote}`,
      highlights: [
        `Total por cobrar: ${formatCRC(p.totalPending)}`,
        `Recordatorios activos: ${p.pendingRemindersCount || 0}`,
      ],
      suggestedAction: 'Puedes confirmar pagos, registrar abonos o posponer desde "Pagos pendientes".',
    };
  }

  if (/gasto|compra|producto|proveedor/.test(q)) {
    const exp = context.monthExpenses;
    const sup = context.pendingSuppliers;
    const topCats = (exp.byCategory || [])
      .slice(0, 3)
      .map((c) => `${c.label}: ${formatCRC(c.total)}`)
      .join(', ');
    return {
      answer: `Este mes llevas ${formatCRC(
        exp.expensesRegistered
      )} en gastos registrados (${formatCRC(exp.expensesPaid)} pagados y ${formatCRC(
        sup.totalPending
      )} pendientes con proveedores).${topCats ? ` Principales categorías: ${topCats}.` : ''}`,
      highlights: [
        `Gastos del mes: ${formatCRC(exp.expensesRegistered)}`,
        `Pendiente a proveedores: ${formatCRC(sup.totalPending)}`,
      ],
      suggestedAction: 'Consulta el detalle o registra compras en "Gastos".',
    };
  }

  if (/servicio|solicitad|popular/.test(q) && context.topServices) {
    const top = context.topServices.services || [];
    if (top.length === 0) {
      return {
        answer: 'Aún no hay servicios registrados este mes para calcular los más solicitados.',
        highlights: [],
        suggestedAction: null,
      };
    }
    const list = top
      .slice(0, 4)
      .map((s) => `${s.name} (${s.count} veces, ${formatCRC(s.revenue)})`)
      .join('; ');
    return {
      answer: `Los servicios que más ingresos han generado este mes son: ${list}.`,
      highlights: top.slice(0, 3).map((s) => `${s.name}: ${formatCRC(s.revenue)}`),
      suggestedAction: null,
    };
  }

  if (/frecuent|visita/.test(q) && context.frequentClients) {
    const list = context.frequentClients.clients || [];
    if (list.length === 0) {
      return {
        answer: 'Aún no hay suficientes servicios registrados para identificar clientas frecuentes.',
        highlights: [],
        suggestedAction: null,
      };
    }
    return {
      answer: `Las clientas con mayor frecuencia de visita registradas son: ${list
        .slice(0, 5)
        .map((c) => `${c.client} (${c.visits} visitas)`)
        .join(', ')}.`,
      highlights: [],
      suggestedAction: null,
    };
  }

  if (/disponib|libre|hueco|espacio/.test(q)) {
    const days = (context.availability7Days || context.availability)?.days || [];
    const freeDays = days.filter((d) => d.appointmentsCount <= 2);
    return {
      answer:
        freeDays.length > 0
          ? `Los próximos días con mayor disponibilidad son: ${freeDays
              .slice(0, 4)
              .map((d) => `${d.date} (${d.appointmentsCount} citas)`)
              .join(', ')}.`
          : 'Tus próximos días tienen bastante movimiento en agenda; revisa los bloques horarios en Agenda.',
      highlights: days.slice(0, 3).map((d) => `${d.date}: ${d.availabilityLevel}`),
      suggestedAction: 'Puedes ver los horarios exactos en la vista semanal de "Agenda".',
    };
  }

  if (/semana/.test(q) && context.weekIncome) {
    return {
      answer: `Esta semana llevas ${formatCRC(
        context.weekIncome.cashReceived
      )} en dinero recibido y ${formatCRC(
        context.weekIncome.salesTotal
      )} en servicios realizados (${context.weekIncome.servicesCount} operaciones).`,
      highlights: [
        `Cobrado esta semana: ${formatCRC(context.weekIncome.cashReceived)}`,
        `Pendiente de la semana: ${formatCRC(context.weekIncome.accountsReceivablePeriod)}`,
      ],
      suggestedAction: null,
    };
  }

  if (/hoy/.test(q) && /gan|ingres|recib|dinero|cobr/.test(q)) {
    return {
      answer: `Hoy has recibido ${formatCRC(
        context.dayIncome.cashReceived
      )} en cobros reales y llevas ${formatCRC(
        context.dayIncome.salesTotal
      )} en servicios registrados (${context.dayIncome.servicesCount} operaciones).`,
      highlights: [`Dinero recibido hoy: ${formatCRC(context.dayIncome.cashReceived)}`],
      suggestedAction: null,
    };
  }

  // Respuesta general de estado del negocio (mes + hoy)
  return {
    answer: `Este mes llevas ${formatCRC(
      context.monthIncome.cashReceived
    )} recibidos en efectivo/pagos, ${formatCRC(
      context.monthIncome.salesTotal
    )} en servicios realizados y ${formatCRC(
      context.monthExpenses.expensesRegistered
    )} en gastos registrados. Además hay ${formatCRC(
      context.pendingPayments.totalPending
    )} pendientes de cobro y ${context.todaySchedule.count} citas para hoy.`,
    highlights: [
      `Cobrado del mes: ${formatCRC(context.monthIncome.cashReceived)}`,
      `Gastos del mes: ${formatCRC(context.monthExpenses.expensesRegistered)}`,
      `Por cobrar: ${formatCRC(context.pendingPayments.totalPending)}`,
    ],
    suggestedAction: 'Si deseas ver el detalle completo, revisa la sección "Finanzas".',
  };
}

module.exports = {
  buildDailySummaryFallback,
  buildTomorrowSummaryFallback,
  buildChatFallback,
};
