const { formatCRC } = require('../../utils/date');

/**
 * Construye un mensaje amable de seguimiento en español natural para revisión humana
 * (sin envío automático externo).
 */
function buildPaymentFollowupMessage({
  clientName,
  businessName = "Nury's Salon",
  balanceDue,
}) {
  const firstName = String(clientName || 'estimada clienta').trim().split(/\s+/)[0];
  const amountText = balanceDue !== undefined ? ` de ${formatCRC(balanceDue)}` : '';
  return `Hola, ${firstName}. Te saludamos de ${businessName}. Queríamos confirmar si pudiste realizar el pago pendiente${amountText} de tu último servicio. ¡Muchas gracias!`;
}

function buildAppointmentConfirmationMessage({
  clientName,
  businessName = "Nury's Salon",
  date,
  startTime,
}) {
  const firstName = String(clientName || 'estimada clienta').trim().split(/\s+/)[0];
  return `Hola, ${firstName}. Te recordamos tu cita en ${businessName} para el ${date} a las ${startTime}. ¡Te esperamos!`;
}

/**
 * Interfaz desacoplada para futura integración oficial con WhatsApp Business Platform.
 * En Fase 5 permanece deshabilitada por defecto: no envía mensajes externos sin
 * configuración oficial y autorización humana explícita.
 */
class WhatsAppBusinessProvider {
  constructor(options = {}) {
    this.enabled = Boolean(options.enabled || false);
    this.phoneNumberId = options.phoneNumberId || null;
    this.accessToken = options.accessToken || null;
  }

  isConfigured() {
    return Boolean(this.enabled && this.phoneNumberId && this.accessToken);
  }

  async sendTemplateMessage({ toPhone, templateName, previewText }) {
    if (!this.isConfigured()) {
      return {
        sent: false,
        status: 'not_configured',
        reason:
          'Integración oficial de WhatsApp Business Platform pendiente de configuración y autorización.',
        toPhone,
        templateName,
        previewText,
      };
    }

    // Punto de extensión oficial futuro (Meta Cloud API)
    throw new Error('Proveedor WhatsApp Cloud API aún no activado para envío automático.');
  }

  async getDeliveryStatus(messageId) {
    return {
      messageId,
      status: 'unavailable',
      provider: 'whatsapp_business_official',
    };
  }
}

module.exports = {
  WhatsAppBusinessProvider,
  buildPaymentFollowupMessage,
  buildAppointmentConfirmationMessage,
};
