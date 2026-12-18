import {
  APPOINTMENT_STATUS_LABELS,
  AppointmentStatus,
  PAYMENT_STATUS_LABELS,
  PaymentStatus,
} from '../types/salon';

const APPOINTMENT_STYLES: Record<AppointmentStatus, string> = {
  scheduled: 'bg-beige text-espresso border-nude',
  confirmed: 'bg-champagne-100 text-champagne-600 border-champagne-400/40',
  in_progress: 'bg-dustyrose-100 text-dustyrose-600 border-dustyrose-400/40',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-stone-100 text-stone-500 border-stone-200',
  no_show: 'bg-amber-50 text-amber-800 border-amber-200',
};

const PAYMENT_STYLES: Record<PaymentStatus, string> = {
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  partial: 'bg-champagne-100 text-champagne-600 border-champagne-400/40',
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  overdue: 'bg-red-50 text-red-700 border-red-200',
};

export function AppointmentStatusBadge({ status }: { status: AppointmentStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${APPOINTMENT_STYLES[status]}`}
    >
      {APPOINTMENT_STATUS_LABELS[status]}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${PAYMENT_STYLES[status]}`}
    >
      {PAYMENT_STATUS_LABELS[status]}
    </span>
  );
}
