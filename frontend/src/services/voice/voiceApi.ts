import api from '../api';

export interface VoiceSummaryField {
  label: string;
  value: string;
}

export interface VoicePendingAction {
  actionToken: string;
  type:
    | 'register_payment'
    | 'create_appointment'
    | 'reschedule_appointment'
    | 'cancel_appointment'
    | 'create_client'
    | 'create_transaction'
    | 'create_expense';
  title: string;
  summaryFields: VoiceSummaryField[];
  editableData?: {
    amount?: number;
    paymentMethod?: string;
    appointmentDate?: string;
    startTime?: string;
  };
}

export interface VoiceAmbiguousClient {
  id: number;
  fullName: string;
  phone: string;
}

export interface VoiceInterpretResponse {
  ok: boolean;
  status: 'answered' | 'needs_info' | 'disambiguation' | 'confirmation' | 'completed';
  intent: string;
  provider: string;
  spokenText: string;
  displayText: string;
  ambiguousClients?: VoiceAmbiguousClient[];
  pendingAction?: VoicePendingAction;
  data?: Record<string, unknown>;
}

export interface VoiceCapabilities {
  webSpeechPreferred: boolean;
  backendSttConfigured: boolean;
  languages: string[];
  maxAudioBytes: number;
  maxDurationSec: number;
  retentionPolicy: string;
}

export async function fetchVoiceCapabilities(): Promise<VoiceCapabilities> {
  const res = await api.get('/voice/capabilities');
  return res.data.capabilities;
}

export async function interpretVoiceUtterance(payload: {
  transcript: string;
  sessionId: string;
  selectedClientId?: number;
}): Promise<VoiceInterpretResponse> {
  const res = await api.post('/voice/interpret', payload);
  return res.data;
}

export async function confirmVoiceAction(payload: {
  actionToken: string;
  overrides?: Record<string, unknown>;
}): Promise<VoiceInterpretResponse> {
  const res = await api.post('/voice/confirm', payload);
  return res.data;
}

export async function cancelVoiceAction(payload: {
  actionToken?: string;
  sessionId: string;
}): Promise<VoiceInterpretResponse> {
  const res = await api.post('/voice/cancel', payload);
  return res.data;
}

export async function transcribeAudioBlob(blob: Blob): Promise<{ transcript: string }> {
  const formData = new FormData();
  formData.append('audio', blob, 'consulta-nury.webm');
  const res = await api.post('/voice/transcribe', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
}
