const crypto = require('crypto');
const { Op } = require('sequelize');
const {
  Appointment,
  Client,
  Service,
  ServiceTransaction,
} = require('../../models');
const { AppError } = require('../../middleware/error.middleware');
const { aiService } = require('../ai/ai.service');
const aiTools = require('../ai/ai-tools.service');
const clientService = require('../client.service');
const appointmentService = require('../appointment.service');
const transactionService = require('../transaction.service');
const expenseService = require('../expense.service');
const {
  getCostaRicaDateString,
  getCostaRicaTomorrowDateString,
  formatCRC,
  normalizeTime,
  addMinutesToTime,
  timeToMinutes,
} = require('../../utils/date');
const { roundMoney, subtractMoney } = require('../../utils/money');
const {
  normalizeText,
  parseSpanishAmount,
  parseSpanishDate,
  parseSpanishTime,
  parsePaymentMethod,
  findMatchingClients,
  findMatchingServices,
  classifyIntent,
} = require('./voice-intent.service');

const SESSION_TTL_MS = 5 * 60 * 1000; // 5 minutos de contexto de voz
const ACTION_TTL_MS = 10 * 60 * 1000; // 10 minutos para confirmar o corregir

const PAYMENT_METHOD_LABELS = {
  cash: 'Efectivo',
  sinpe_movil: 'SINPE Móvil',
  bank_transfer: 'Transferencia bancaria',
  card: 'Tarjeta',
  other: 'Otro',
};

function friendlyDateLabel(dateStr) {
  const today = getCostaRicaDateString();
  const tomorrow = getCostaRicaTomorrowDateString();
  if (dateStr === today) return `hoy (${dateStr})`;
  if (dateStr === tomorrow) return `mañana (${dateStr})`;
  return dateStr;
}

class VoiceService {
  constructor(options = {}) {
    this.aiService = options.aiService || aiService;
    this.sessionStore = new Map();
    this.pendingActions = new Map();
    this.consumedTokens = new Set();
  }

  _purgeExpired() {
    const now = Date.now();
    for (const [key, val] of this.sessionStore.entries()) {
      if (val.expiresAt <= now) this.sessionStore.delete(key);
    }
    for (const [key, val] of this.pendingActions.entries()) {
      if (val.expiresAt <= now) this.pendingActions.delete(key);
    }
  }

  _sessionKey(userId, sessionId = 'default') {
    return `${userId}:${sessionId || 'default'}`;
  }

  _getSession(userId, sessionId) {
    this._purgeExpired();
    const entry = this.sessionStore.get(this._sessionKey(userId, sessionId));
    if (!entry || entry.expiresAt <= Date.now()) return null;
    return entry;
  }

  _setSession(userId, sessionId, data) {
    this._purgeExpired();
    this.sessionStore.set(this._sessionKey(userId, sessionId), {
      ...data,
      expiresAt: Date.now() + SESSION_TTL_MS,
    });
  }

  _clearSession(userId, sessionId) {
    this.sessionStore.delete(this._sessionKey(userId, sessionId));
  }

  _createPendingAction(userId, sessionId, actionSpec) {
    this._purgeExpired();
    const actionToken = crypto.randomUUID();
    this.pendingActions.set(actionToken, {
      userId,
      sessionId,
      ...actionSpec,
      expiresAt: Date.now() + ACTION_TTL_MS,
      inFlight: false,
    });
    return actionToken;
  }

  async _checkSlotOverlap(appointmentDate, startTime, durationMin, excludeId = null) {
    const endTime = addMinutesToTime(startTime, durationMin);
    const sameDay = await Appointment.findAll({
      where: {
        appointmentDate,
        status: { [Op.notIn]: ['cancelled', 'no_show'] },
        ...(excludeId ? { id: { [Op.ne]: excludeId } } : {}),
      },
      include: [{ model: Client, as: 'client', attributes: ['id', 'fullName'] }],
    });
    const newStart = timeToMinutes(startTime);
    const newEnd = timeToMinutes(endTime);
    for (const apt of sameDay) {
      const exStart = timeToMinutes(apt.startTime);
      const exEnd = timeToMinutes(apt.endTime);
      if (newStart < exEnd && newEnd > exStart) {
        return `${String(apt.startTime).slice(0, 5)} a ${String(apt.endTime).slice(0, 5)} con ${
          apt.client?.fullName || 'otra clienta'
        }`;
      }
    }
    return null;
  }

  async _preparePayment(user, sessionId, transcript, draft, selectedClientId) {
    const amount = parseSpanishAmount(transcript) ?? draft.amount ?? null;
    const method = /\b(sinpe|transferencia|tarjeta|efectivo)\b/.test(normalizeText(transcript))
      ? parsePaymentMethod(transcript)
      : draft.paymentMethod || 'cash';

    let client = null;
    if (selectedClientId || draft.clientId) {
      client = await Client.findByPk(selectedClientId || draft.clientId);
    } else {
      const { matches } = await findMatchingClients(transcript);
      if (matches.length > 1) {
        this._setSession(user.id, sessionId, {
          intent: 'register_payment',
          draft: { amount, paymentMethod: method },
        });
        return {
          status: 'disambiguation',
          intent: 'register_payment',
          provider: 'voice_rules',
          spokenText: 'Encontré varias clientas con ese nombre. ¿A cuál de ellas deseas registrarle el abono?',
          displayText: 'Selecciona la clienta correcta para continuar con el abono.',
          ambiguousClients: matches.map((c) => ({ id: c.id, fullName: c.fullName, phone: c.phone })),
        };
      }
      if (matches.length === 1) {
        client = matches[0];
      }
    }

    if (!client) {
      this._setSession(user.id, sessionId, {
        intent: 'register_payment',
        draft: { amount, paymentMethod: method },
      });
      return {
        status: 'needs_info',
        intent: 'register_payment',
        provider: 'voice_rules',
        spokenText: '¿De qué clienta es el pago o abono que deseas preparar?',
        displayText: 'Indica el nombre de la clienta para buscar su saldo pendiente.',
      };
    }

    const openTx = await ServiceTransaction.findOne({
      where: {
        clientId: client.id,
        balanceDue: { [Op.gt]: 0 },
        paymentStatus: { [Op.in]: ['pending', 'partial', 'overdue'] },
      },
      order: [['serviceDate', 'ASC'], ['id', 'ASC']],
    });

    if (!openTx) {
      this._clearSession(user.id, sessionId);
      const msg = `${client.fullName} no tiene saldos pendientes de pago en este momento.`;
      return {
        status: 'answered',
        intent: 'register_payment',
        provider: 'voice_rules',
        spokenText: msg,
        displayText: msg,
      };
    }

    const currentBalance = roundMoney(openTx.balanceDue);

    if (!amount) {
      this._setSession(user.id, sessionId, {
        intent: 'register_payment',
        draft: { clientId: client.id, paymentMethod: method },
      });
      const msg = `${client.fullName} tiene un saldo pendiente de ${formatCRC(currentBalance)}. ¿Cuánto abonó?`;
      return {
        status: 'needs_info',
        intent: 'register_payment',
        provider: 'voice_rules',
        spokenText: msg,
        displayText: msg,
      };
    }

    if (amount > currentBalance) {
      this._setSession(user.id, sessionId, {
        intent: 'register_payment',
        draft: { clientId: client.id, paymentMethod: method },
      });
      const msg = `El monto de ${formatCRC(amount)} supera el saldo pendiente de ${client.fullName} (${formatCRC(
        currentBalance
      )}). Indica un monto igual o menor al saldo.`;
      return {
        status: 'needs_info',
        intent: 'register_payment',
        provider: 'voice_rules',
        spokenText: msg,
        displayText: msg,
      };
    }

    const estimatedNewBalance = subtractMoney(currentBalance, amount);
    this._clearSession(user.id, sessionId);

    const actionToken = this._createPendingAction(user.id, sessionId, {
      type: 'register_payment',
      payload: {
        transactionId: openTx.id,
        clientId: client.id,
        clientName: client.fullName,
        amount,
        paymentMethod: method,
        notes: 'Abono registrado vía asistente de voz Nury AI',
      },
    });

    const isFull = estimatedNewBalance === 0;
    const spokenText = isFull
      ? `Entendí que ${client.fullName} pagó ${formatCRC(amount)}, cancelando su saldo de ${formatCRC(
          currentBalance
        )}. ¿Confirmas que registre este pago?`
      : `Entendí que ${client.fullName} abonó ${formatCRC(amount)}. Su saldo pasará de ${formatCRC(
          currentBalance
        )} a ${formatCRC(estimatedNewBalance)}. ¿Confirmas que registre este abono?`;

    return {
      status: 'confirmation',
      intent: 'register_payment',
      provider: 'voice_rules',
      spokenText,
      displayText: spokenText,
      pendingAction: {
        actionToken,
        type: 'register_payment',
        title: isFull ? 'Confirmar pago total' : 'Confirmar abono de deuda',
        summaryFields: [
          { label: 'Clienta', value: client.fullName },
          { label: 'Operación', value: `Servicio #${openTx.id} (${openTx.serviceDate})` },
          { label: 'Monto a registrar', value: formatCRC(amount) },
          { label: 'Método de pago', value: PAYMENT_METHOD_LABELS[method] || method },
          { label: 'Saldo anterior', value: formatCRC(currentBalance) },
          { label: 'Saldo posterior estimado', value: formatCRC(estimatedNewBalance) },
        ],
        editableData: {
          amount,
          paymentMethod: method,
        },
      },
    };
  }

  async _prepareAppointment(user, sessionId, transcript, draft, selectedClientId) {
    const parsedDate = parseSpanishDate(transcript) || draft.appointmentDate || null;
    const parsedTime = parseSpanishTime(transcript) || draft.startTime || null;
    const matchedServices = await findMatchingServices(transcript);
    const serviceIds =
      matchedServices.length > 0
        ? matchedServices.map((s) => s.id)
        : draft.serviceIds || [];

    let client = null;
    if (selectedClientId || draft.clientId) {
      client = await Client.findByPk(selectedClientId || draft.clientId);
    } else {
      const { matches } = await findMatchingClients(transcript);
      if (matches.length > 1) {
        this._setSession(user.id, sessionId, {
          intent: 'create_appointment',
          draft: { appointmentDate: parsedDate, startTime: parsedTime, serviceIds },
        });
        return {
          status: 'disambiguation',
          intent: 'create_appointment',
          provider: 'voice_rules',
          spokenText: 'Encontré varias clientas con ese nombre. ¿Para cuál deseas agendar la cita?',
          displayText: 'Elige la clienta correcta para preparar la cita.',
          ambiguousClients: matches.map((c) => ({ id: c.id, fullName: c.fullName, phone: c.phone })),
        };
      }
      if (matches.length === 1) {
        client = matches[0];
      }
    }

    const nextDraft = {
      clientId: client?.id || null,
      appointmentDate: parsedDate,
      startTime: parsedTime,
      serviceIds,
    };

    if (!client) {
      this._setSession(user.id, sessionId, { intent: 'create_appointment', draft: nextDraft });
      return {
        status: 'needs_info',
        intent: 'create_appointment',
        provider: 'voice_rules',
        spokenText: '¿Para qué clienta deseas agendar la cita?',
        displayText: 'Indica el nombre de la clienta para continuar.',
      };
    }

    if (!parsedDate) {
      this._setSession(user.id, sessionId, { intent: 'create_appointment', draft: nextDraft });
      return {
        status: 'needs_info',
        intent: 'create_appointment',
        provider: 'voice_rules',
        spokenText: `¿Para qué día agendamos a ${client.fullName}?`,
        displayText: `Indica la fecha de la cita para ${client.fullName}.`,
      };
    }

    if (!parsedTime) {
      this._setSession(user.id, sessionId, { intent: 'create_appointment', draft: nextDraft });
      return {
        status: 'needs_info',
        intent: 'create_appointment',
        provider: 'voice_rules',
        spokenText: `¿A qué hora deseas agendar a ${client.fullName}?`,
        displayText: `Indica la hora de la cita para ${client.fullName}.`,
      };
    }

    if (!serviceIds || serviceIds.length === 0) {
      this._setSession(user.id, sessionId, { intent: 'create_appointment', draft: nextDraft });
      return {
        status: 'needs_info',
        intent: 'create_appointment',
        provider: 'voice_rules',
        spokenText: '¿Qué servicio necesita?',
        displayText: `¿Qué servicio agendamos para ${client.fullName} el ${friendlyDateLabel(parsedDate)} a las ${parsedTime.slice(0, 5)}?`,
      };
    }

    const services = await Service.findAll({
      where: { id: { [Op.in]: serviceIds }, isActive: true },
    });
    const totalDuration = services.reduce((acc, s) => acc + Number(s.estimatedDurationMin), 0) || 60;
    const estimatedTotal = roundMoney(services.reduce((acc, s) => acc + Number(s.defaultPrice), 0));
    const serviceNames = services.map((s) => s.name).join(', ');

    const conflict = await this._checkSlotOverlap(parsedDate, parsedTime, totalDuration);
    if (conflict) {
      this._setSession(user.id, sessionId, {
        intent: 'create_appointment',
        draft: { ...nextDraft, startTime: null },
      });
      const msg = `Ese horario ya está ocupado (${conflict}). ¿A qué otra hora deseas agendar a ${client.fullName}?`;
      return {
        status: 'needs_info',
        intent: 'create_appointment',
        provider: 'voice_rules',
        spokenText: msg,
        displayText: msg,
      };
    }

    this._clearSession(user.id, sessionId);

    const actionToken = this._createPendingAction(user.id, sessionId, {
      type: 'create_appointment',
      payload: {
        clientId: client.id,
        clientName: client.fullName,
        appointmentDate: parsedDate,
        startTime: parsedTime,
        serviceIds: services.map((s) => s.id),
        notes: 'Cita preparada mediante Nury AI Voice',
      },
    });

    const dateFriendly = friendlyDateLabel(parsedDate);
    const timeShort = parsedTime.slice(0, 5);
    const spokenText = `Perfecto. ¿Confirmas la cita de ${client.fullName} para ${dateFriendly} a las ${timeShort} para ${serviceNames}?`;

    return {
      status: 'confirmation',
      intent: 'create_appointment',
      provider: 'voice_rules',
      spokenText,
      displayText: spokenText,
      pendingAction: {
        actionToken,
        type: 'create_appointment',
        title: 'Confirmar nueva cita',
        summaryFields: [
          { label: 'Clienta', value: client.fullName },
          { label: 'Fecha', value: dateFriendly },
          { label: 'Hora de inicio', value: timeShort },
          { label: 'Servicios', value: serviceNames },
          { label: 'Duración estimada', value: `${totalDuration} min` },
          { label: 'Total estimado', value: formatCRC(estimatedTotal) },
        ],
        editableData: {
          appointmentDate: parsedDate,
          startTime: timeShort,
        },
      },
    };
  }

  async _prepareAppointmentChange(user, sessionId, intent, transcript, draft, selectedClientId) {
    let client = null;
    if (selectedClientId || draft.clientId) {
      client = await Client.findByPk(selectedClientId || draft.clientId);
    } else {
      const { matches } = await findMatchingClients(transcript);
      if (matches.length > 1) {
        this._setSession(user.id, sessionId, {
          intent,
          draft: {
            appointmentDate: parseSpanishDate(transcript),
            startTime: parseSpanishTime(transcript),
          },
        });
        return {
          status: 'disambiguation',
          intent,
          provider: 'voice_rules',
          spokenText: 'Encontré varias clientas con ese nombre. ¿De cuál clienta es la cita?',
          displayText: 'Selecciona la clienta correcta.',
          ambiguousClients: matches.map((c) => ({ id: c.id, fullName: c.fullName, phone: c.phone })),
        };
      }
      if (matches.length === 1) client = matches[0];
    }

    if (!client) {
      this._setSession(user.id, sessionId, { intent, draft: {} });
      return {
        status: 'needs_info',
        intent,
        provider: 'voice_rules',
        spokenText: '¿De qué clienta es la cita que deseas modificar?',
        displayText: 'Indica el nombre de la clienta.',
      };
    }

    const today = getCostaRicaDateString();
    const targetApt = await Appointment.findOne({
      where: {
        clientId: client.id,
        appointmentDate: { [Op.gte]: today },
        status: { [Op.in]: ['scheduled', 'confirmed'] },
      },
      include: ['appointmentServices'],
      order: [['appointmentDate', 'ASC'], ['startTime', 'ASC']],
    });

    if (!targetApt) {
      this._clearSession(user.id, sessionId);
      const msg = `No encontré citas activas próximas para ${client.fullName}.`;
      return { status: 'answered', intent, provider: 'voice_rules', spokenText: msg, displayText: msg };
    }

    if (intent === 'cancel_appointment') {
      this._clearSession(user.id, sessionId);
      const actionToken = this._createPendingAction(user.id, sessionId, {
        type: 'cancel_appointment',
        payload: {
          appointmentId: targetApt.id,
          clientName: client.fullName,
        },
      });
      const msg = `¿Confirmas cancelar la cita de ${client.fullName} del ${friendlyDateLabel(
        targetApt.appointmentDate
      )} a las ${String(targetApt.startTime).slice(0, 5)}?`;
      return {
        status: 'confirmation',
        intent,
        provider: 'voice_rules',
        spokenText: msg,
        displayText: msg,
        pendingAction: {
          actionToken,
          type: 'cancel_appointment',
          title: 'Confirmar cancelación de cita',
          summaryFields: [
            { label: 'Clienta', value: client.fullName },
            { label: 'Fecha actual', value: targetApt.appointmentDate },
            { label: 'Hora actual', value: String(targetApt.startTime).slice(0, 5) },
            {
              label: 'Servicios',
              value: (targetApt.appointmentServices || []).map((s) => s.serviceNameSnapshot).join(', ') || 'Servicio',
            },
          ],
          editableData: {},
        },
      };
    }

    // reschedule_appointment
    const nextDate = parseSpanishDate(transcript) || draft.appointmentDate || targetApt.appointmentDate;
    const nextTime = parseSpanishTime(transcript) || draft.startTime || null;
    if (!nextTime) {
      this._setSession(user.id, sessionId, {
        intent,
        draft: { clientId: client.id, appointmentDate: nextDate },
      });
      const msg = `¿A qué nueva hora deseas pasar la cita de ${client.fullName} (${friendlyDateLabel(nextDate)})?`;
      return { status: 'needs_info', intent, provider: 'voice_rules', spokenText: msg, displayText: msg };
    }

    this._clearSession(user.id, sessionId);
    const actionToken = this._createPendingAction(user.id, sessionId, {
      type: 'reschedule_appointment',
      payload: {
        appointmentId: targetApt.id,
        appointmentDate: nextDate,
        startTime: nextTime,
        clientName: client.fullName,
      },
    });
    const msg = `¿Confirmas reprogramar la cita de ${client.fullName} para ${friendlyDateLabel(
      nextDate
    )} a las ${nextTime.slice(0, 5)}?`;
    return {
      status: 'confirmation',
      intent,
      provider: 'voice_rules',
      spokenText: msg,
      displayText: msg,
      pendingAction: {
        actionToken,
        type: 'reschedule_appointment',
        title: 'Confirmar reprogramación de cita',
        summaryFields: [
          { label: 'Clienta', value: client.fullName },
          { label: 'Horario anterior', value: `${targetApt.appointmentDate} ${String(targetApt.startTime).slice(0, 5)}` },
          { label: 'Nueva fecha', value: friendlyDateLabel(nextDate) },
          { label: 'Nueva hora', value: nextTime.slice(0, 5) },
        ],
        editableData: { appointmentDate: nextDate, startTime: nextTime.slice(0, 5) },
      },
    };
  }

  async _handleReadOnlyIntent(user, intent, transcript, selectedClientId) {
    if (intent === 'query_today_summary') {
      const data = await this.aiService.getDailySummary(user);
      const highlights = (data.summary?.todayHighlights || []).slice(0, 2).join(' ');
      const spokenText = `${data.summary?.welcomeMessage || ''} ${highlights}`.trim();
      return {
        status: 'answered',
        intent,
        provider: data.provider,
        spokenText,
        displayText: spokenText,
        data: data.summary,
      };
    }

    if (intent === 'query_tomorrow_summary') {
      const data = await this.aiService.getTomorrowSummary(user);
      const spokenText = data.summary?.tomorrowSummary || data.summary?.welcomeMessage || 'No hay citas registradas para mañana.';
      return {
        status: 'answered',
        intent,
        provider: data.provider,
        spokenText,
        displayText: spokenText,
        data: data.summary,
      };
    }

    if (intent === 'query_availability') {
      const dateStr = parseSpanishDate(transcript) || getCostaRicaDateString();
      const avail = await aiTools.executeTool('get_schedule_availability', { date: dateStr });
      const freeText =
        avail.freeWindows && avail.freeWindows.length > 0
          ? avail.freeWindows.map((w) => `${w.from} a ${w.to}`).join(', ')
          : 'no quedan espacios libres registrados en el horario habitual';
      const msg = `Para ${friendlyDateLabel(dateStr)} tienes ${avail.occupiedSlots.length} cita(s) y horarios disponibles de ${freeText}.`;
      return { status: 'answered', intent, provider: 'voice_rules', spokenText: msg, displayText: msg, data: avail };
    }

    if (intent === 'query_client') {
      const { matches } = await findMatchingClients(transcript, selectedClientId);
      if (matches.length === 0) {
        const msg = 'No encontré ninguna clienta con ese nombre en el registro activo.';
        return { status: 'answered', intent, provider: 'voice_rules', spokenText: msg, displayText: msg };
      }
      if (matches.length > 1) {
        return {
          status: 'disambiguation',
          intent,
          provider: 'voice_rules',
          spokenText: 'Encontré varias clientas. ¿Cuál perfil deseas consultar?',
          displayText: 'Selecciona una clienta para ver su historial.',
          ambiguousClients: matches.map((c) => ({ id: c.id, fullName: c.fullName, phone: c.phone })),
        };
      }
      const profile = await clientService.getClientProfile(matches[0].id);
      const pending = roundMoney(profile.summary?.totalPending || 0);
      const msg = `${profile.client.fullName}, teléfono ${profile.client.phone}. Suma ${profile.summary.appointmentsCount} cita(s) y ${profile.summary.servicesCount} servicio(s), total facturado ${formatCRC(
        profile.summary.totalBilled
      )} y saldo pendiente ${formatCRC(pending)}.`;
      return { status: 'answered', intent, provider: 'voice_rules', spokenText: msg, displayText: msg, data: profile.summary };
    }

    if (intent === 'query_pending_payments') {
      const res = await aiTools.executeTool('get_pending_payments');
      if (res.count === 0) {
        const msg = 'Excelente noticia: no hay cuentas pendientes de cobro en este momento.';
        return { status: 'answered', intent, provider: 'voice_rules', spokenText: msg, displayText: msg, data: res };
      }
      const top = res.items
        .slice(0, 3)
        .map((i) => `${i.client} (${formatCRC(i.balanceDue)})`)
        .join(', ');
      const msg = `Tienes ${res.count} cuenta(s) pendiente(s) por un total de ${formatCRC(
        res.totalPending
      )}. Entre ellas: ${top}.`;
      return { status: 'answered', intent, provider: 'voice_rules', spokenText: msg, displayText: msg, data: res };
    }

    if (intent === 'query_pending_expenses' || intent === 'query_expenses') {
      const res = await aiTools.executeTool('get_expense_summary', { period: 'month' });
      const msg =
        intent === 'query_pending_expenses'
          ? `Este mes registras ${formatCRC(res.supplierObligations)} pendientes con proveedores de un total de ${formatCRC(
              res.expensesRegistered
            )} en gastos.`
          : `Este mes llevas ${formatCRC(res.expensesRegistered)} en gastos registrados, de los cuales ${formatCRC(
              res.expensesPaid
            )} ya están pagados y ${formatCRC(res.supplierObligations)} pendientes.`;
      return { status: 'answered', intent, provider: 'voice_rules', spokenText: msg, displayText: msg, data: res };
    }

    if (intent === 'query_finance') {
      const period = normalizeText(transcript).includes('semana')
        ? 'week'
        : normalizeText(transcript).includes('hoy')
          ? 'day'
          : 'month';
      const [res, exp] = await Promise.all([
        aiTools.executeTool('get_income_summary', { period }),
        aiTools.executeTool('get_expense_summary', { period }),
      ]);
      const netCash = subtractMoney(res.cashReceived, exp.expensesPaid);
      const label = period === 'day' ? 'hoy' : period === 'week' ? 'esta semana' : 'este mes';
      const msg = `En ${label} has recibido ${formatCRC(res.cashReceived)} en caja, ventas realizadas por ${formatCRC(
        res.salesTotal
      )} y flujo neto de caja de ${formatCRC(netCash)}.`;
      return { status: 'answered', intent, provider: 'voice_rules', spokenText: msg, displayText: msg, data: res };
    }

    // general_chat / query_reminders -> pasa por AIService real (DeepSeek + fallback determinístico)
    const chatRes = await this.aiService.chat(user, { message: transcript, history: [] });
    return {
      status: 'answered',
      intent,
      provider: chatRes.provider,
      spokenText: chatRes.answer,
      displayText: chatRes.answer,
      data: { highlights: chatRes.highlights, suggestedAction: chatRes.suggestedAction },
    };
  }

  async _prepareClientCreation(user, sessionId, transcript) {
    // Extraer teléfono si viene en el dictado (8 dígitos típicamente en CR)
    const phoneDigits = (transcript.replace(/\D/g, '').match(/\d{8,12}/) || [null])[0];
    const cleanName = transcript
      .replace(/registrar|crear|nueva|nuevo|agrega|agregar|clienta|cliente|con telefono|telefono|celular|\d+/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleanName || cleanName.length < 3 || !phoneDigits) {
      this._setSession(user.id, sessionId, { intent: 'create_client', draft: {} });
      return {
        status: 'needs_info',
        intent: 'create_client',
        provider: 'voice_rules',
        spokenText: 'Para registrar una clienta nueva necesito su nombre completo y número de teléfono.',
        displayText: 'Ejemplo: "Registrar clienta Sofía Mora teléfono 88887777".',
      };
    }

    this._clearSession(user.id, sessionId);
    const actionToken = this._createPendingAction(user.id, sessionId, {
      type: 'create_client',
      payload: {
        fullName: cleanName,
        phone: phoneDigits,
        personalNotes: 'Creada vía asistente de voz Nury AI',
      },
    });
    const msg = `¿Confirmas registrar a la clienta ${cleanName} con el teléfono ${phoneDigits}?`;
    return {
      status: 'confirmation',
      intent: 'create_client',
      provider: 'voice_rules',
      spokenText: msg,
      displayText: msg,
      pendingAction: {
        actionToken,
        type: 'create_client',
        title: 'Confirmar nueva clienta',
        summaryFields: [
          { label: 'Nombre', value: cleanName },
          { label: 'Teléfono', value: phoneDigits },
        ],
        editableData: {},
      },
    };
  }

  async _prepareExpense(user, sessionId, transcript) {
    const amount = parseSpanishAmount(transcript);
    const method = parsePaymentMethod(transcript);
    const desc = transcript
      .replace(/registrar|anota|anotar|gasto|compra|por|de|colones|mil|efectivo|sinpe|tarjeta|transferencia|\d+/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!amount || !desc || desc.length < 3) {
      this._setSession(user.id, sessionId, { intent: 'create_expense', draft: {} });
      return {
        status: 'needs_info',
        intent: 'create_expense',
        provider: 'voice_rules',
        spokenText: 'Para preparar el gasto dime qué compraste y el monto total.',
        displayText: 'Ejemplo: "Registrar gasto de tintes por 15000 colones en efectivo".',
      };
    }

    this._clearSession(user.id, sessionId);
    const actionToken = this._createPendingAction(user.id, sessionId, {
      type: 'create_expense',
      payload: {
        category: normalizeText(desc).includes('tinte')
          ? 'dyes_color'
          : normalizeText(desc).includes('una')
            ? 'nail_products'
            : normalizeText(desc).includes('tratamiento')
              ? 'treatments'
              : 'other',
        description: desc.charAt(0).toUpperCase() + desc.slice(1),
        purchaseDate: getCostaRicaDateString(),
        paymentMethod: method,
        paymentStatus: 'paid',
        totalAmount: amount,
        notes: 'Registrado vía asistente de voz Nury AI',
      },
    });
    const msg = `Entendí un gasto de "${desc}" por ${formatCRC(amount)} (${
      PAYMENT_METHOD_LABELS[method] || method
    }). ¿Confirmas registrarlo?`;
    return {
      status: 'confirmation',
      intent: 'create_expense',
      provider: 'voice_rules',
      spokenText: msg,
      displayText: msg,
      pendingAction: {
        actionToken,
        type: 'create_expense',
        title: 'Confirmar gasto o compra',
        summaryFields: [
          { label: 'Descripción', value: desc.charAt(0).toUpperCase() + desc.slice(1) },
          { label: 'Fecha', value: getCostaRicaDateString() },
          { label: 'Monto total', value: formatCRC(amount) },
          { label: 'Método', value: PAYMENT_METHOD_LABELS[method] || method },
        ],
        editableData: { amount, paymentMethod: method },
      },
    };
  }

  async _prepareTransaction(user, sessionId, transcript, draft, selectedClientId) {
    const matchedServices = await findMatchingServices(transcript);
    const amount = parseSpanishAmount(transcript);
    const method = parsePaymentMethod(transcript);

    let client = null;
    if (selectedClientId || draft.clientId) {
      client = await Client.findByPk(selectedClientId || draft.clientId);
    } else {
      const { matches } = await findMatchingClients(transcript);
      if (matches.length > 1) {
        this._setSession(user.id, sessionId, {
          intent: 'create_transaction',
          draft: { serviceIds: matchedServices.map((s) => s.id), amount, paymentMethod: method },
        });
        return {
          status: 'disambiguation',
          intent: 'create_transaction',
          provider: 'voice_rules',
          spokenText: 'Encontré varias clientas con ese nombre. ¿A quién atendiste?',
          displayText: 'Elige la clienta correcta.',
          ambiguousClients: matches.map((c) => ({ id: c.id, fullName: c.fullName, phone: c.phone })),
        };
      }
      if (matches.length === 1) client = matches[0];
    }

    const serviceIds =
      matchedServices.length > 0 ? matchedServices.map((s) => s.id) : draft.serviceIds || [];

    if (!client || serviceIds.length === 0) {
      this._setSession(user.id, sessionId, {
        intent: 'create_transaction',
        draft: { clientId: client?.id || null, serviceIds, amount, paymentMethod: method },
      });
      const msg = !client
        ? '¿A qué clienta se le realizó el servicio?'
        : `¿Qué servicio se le realizó a ${client.fullName}?`;
      return { status: 'needs_info', intent: 'create_transaction', provider: 'voice_rules', spokenText: msg, displayText: msg };
    }

    const services = await Service.findAll({ where: { id: { [Op.in]: serviceIds }, isActive: true } });
    const total = roundMoney(services.reduce((acc, s) => acc + Number(s.defaultPrice), 0));
    const paidAmount = amount !== null ? Math.min(amount, total) : 0;
    const serviceNames = services.map((s) => s.name).join(', ');
    this._clearSession(user.id, sessionId);

    const actionToken = this._createPendingAction(user.id, sessionId, {
      type: 'create_transaction',
      payload: {
        clientId: client.id,
        clientName: client.fullName,
        serviceDate: getCostaRicaDateString(),
        discount: 0,
        items: services.map((s) => ({ serviceId: s.id, quantity: 1 })),
        initialPayment:
          paidAmount > 0 ? { amount: paidAmount, paymentMethod: method } : null,
        notes: 'Servicio preparado vía Nury AI Voice',
      },
    });

    const msg = `¿Confirmas registrar ${serviceNames} para ${client.fullName} por ${formatCRC(total)}${
      paidAmount > 0 ? ` con abono inicial de ${formatCRC(paidAmount)}` : ' (pendiente de pago)'
    }?`;

    return {
      status: 'confirmation',
      intent: 'create_transaction',
      provider: 'voice_rules',
      spokenText: msg,
      displayText: msg,
      pendingAction: {
        actionToken,
        type: 'create_transaction',
        title: 'Confirmar servicio realizado',
        summaryFields: [
          { label: 'Clienta', value: client.fullName },
          { label: 'Servicios', value: serviceNames },
          { label: 'Total', value: formatCRC(total) },
          { label: 'Abono inicial', value: paidAmount > 0 ? formatCRC(paidAmount) : '₡0 (pendiente)' },
        ],
        editableData: {},
      },
    };
  }

  async processUtterance(user, { transcript, sessionId = 'default', selectedClientId = null }) {
    const activeSession = this._getSession(user.id, sessionId);
    let intent = classifyIntent(transcript);
    let draft = {};

    // Si hay contexto activo y el usuario está respondiendo un dato faltante (ej. "Manicure" o eligiendo clienta)
    if (activeSession && (intent === 'general_chat' || selectedClientId)) {
      intent = activeSession.intent;
      draft = activeSession.draft || {};
    }

    if (intent === 'register_payment') {
      return this._preparePayment(user, sessionId, transcript, draft, selectedClientId);
    }
    if (intent === 'create_appointment') {
      return this._prepareAppointment(user, sessionId, transcript, draft, selectedClientId);
    }
    if (intent === 'reschedule_appointment' || intent === 'cancel_appointment') {
      return this._prepareAppointmentChange(user, sessionId, intent, transcript, draft, selectedClientId);
    }
    if (intent === 'create_client') {
      return this._prepareClientCreation(user, sessionId, transcript);
    }
    if (intent === 'create_expense') {
      return this._prepareExpense(user, sessionId, transcript);
    }
    if (intent === 'create_transaction') {
      return this._prepareTransaction(user, sessionId, transcript, draft, selectedClientId);
    }

    return this._handleReadOnlyIntent(user, intent, transcript, selectedClientId);
  }

  async confirmPendingAction(user, { actionToken, overrides = {} }, ipAddress = null) {
    this._purgeExpired();

    if (this.consumedTokens.has(actionToken)) {
      throw new AppError('Esta operación ya fue confirmada anteriormente.', 409);
    }

    const entry = this.pendingActions.get(actionToken);
    if (!entry || entry.userId !== user.id) {
      throw new AppError('La confirmación expiró o no existe. Solicita la operación de nuevo.', 404);
    }
    if (entry.inFlight) {
      throw new AppError('Esta confirmación ya está siendo procesada.', 409);
    }

    entry.inFlight = true;
    try {
      let result = null;
      let spokenText = 'Operación registrada correctamente.';

      if (entry.type === 'register_payment') {
        const payment = await transactionService.registerPayment(
          {
            transactionId: entry.payload.transactionId,
            amount: overrides.amount ?? entry.payload.amount,
            paymentMethod: overrides.paymentMethod ?? entry.payload.paymentMethod,
            notes: overrides.notes ?? entry.payload.notes,
          },
          user.id,
          ipAddress
        );
        result = payment;
        spokenText = `Listo, registré el pago de ${entry.payload.clientName}. El saldo restante es ${formatCRC(
          payment.transaction?.balanceDue ?? 0
        )}.`;
      } else if (entry.type === 'create_appointment') {
        const apt = await appointmentService.createAppointment(
          {
            clientId: overrides.clientId ?? entry.payload.clientId,
            appointmentDate: overrides.appointmentDate ?? entry.payload.appointmentDate,
            startTime: overrides.startTime ? normalizeTime(overrides.startTime) : entry.payload.startTime,
            serviceIds: entry.payload.serviceIds,
            notes: overrides.notes ?? entry.payload.notes,
          },
          user.id,
          ipAddress
        );
        result = apt;
        spokenText = `Cita confirmada para ${entry.payload.clientName} el ${apt.appointmentDate} a las ${String(
          apt.startTime
        ).slice(0, 5)}.`;
      } else if (entry.type === 'reschedule_appointment') {
        const apt = await appointmentService.updateAppointment(
          entry.payload.appointmentId,
          {
            appointmentDate: overrides.appointmentDate ?? entry.payload.appointmentDate,
            startTime: overrides.startTime ? normalizeTime(overrides.startTime) : entry.payload.startTime,
          },
          user.id,
          ipAddress
        );
        result = apt;
        spokenText = `Cita de ${entry.payload.clientName} reprogramada para ${apt.appointmentDate} a las ${String(
          apt.startTime
        ).slice(0, 5)}.`;
      } else if (entry.type === 'cancel_appointment') {
        const apt = await appointmentService.updateAppointmentStatus(
          entry.payload.appointmentId,
          'cancelled',
          user.id,
          ipAddress
        );
        result = apt;
        spokenText = `Cita de ${entry.payload.clientName} cancelada correctamente.`;
      } else if (entry.type === 'create_client') {
        const created = await clientService.createClient(entry.payload, user.id, ipAddress);
        result = created;
        spokenText = `Clienta ${created.fullName} registrada correctamente.`;
      } else if (entry.type === 'create_expense') {
        const created = await expenseService.createExpense(
          {
            ...entry.payload,
            totalAmount: overrides.amount ?? entry.payload.totalAmount,
            paymentMethod: overrides.paymentMethod ?? entry.payload.paymentMethod,
          },
          user.id,
          ipAddress
        );
        result = created;
        spokenText = `Gasto "${created.description}" por ${formatCRC(created.totalAmount)} registrado.`;
      } else if (entry.type === 'create_transaction') {
        const created = await transactionService.createTransaction(entry.payload, user.id, ipAddress);
        result = created;
        spokenText = `Servicio para ${entry.payload.clientName} registrado por ${formatCRC(
          created.totalAmount
        )}.`;
      }

      this.pendingActions.delete(actionToken);
      this.consumedTokens.add(actionToken);
      this._clearSession(user.id, entry.sessionId);

      return {
        status: 'completed',
        type: entry.type,
        spokenText,
        displayText: spokenText,
        result,
      };
    } finally {
      entry.inFlight = false;
    }
  }

  cancelPendingAction(user, { actionToken = null, sessionId = 'default' }) {
    if (actionToken) {
      const entry = this.pendingActions.get(actionToken);
      if (entry && entry.userId === user.id) {
        this.pendingActions.delete(actionToken);
      }
    }
    this._clearSession(user.id, sessionId);
    const msg = 'Operación cancelada. No se realizó ningún cambio.';
    return {
      status: 'cancelled',
      spokenText: msg,
      displayText: msg,
    };
  }
}

module.exports = {
  VoiceService,
};
