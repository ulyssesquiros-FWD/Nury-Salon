export type AppointmentStatus =
  | 'scheduled'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export type PaymentStatus = 'pending' | 'partial' | 'paid' | 'overdue';

export type PaymentMethod = 'cash' | 'sinpe_movil' | 'bank_transfer' | 'card' | 'other';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Efectivo',
  sinpe_movil: 'SINPE Móvil',
  bank_transfer: 'Transferencia bancaria',
  card: 'Tarjeta',
  other: 'Otro',
};

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  scheduled: 'Programada',
  confirmed: 'Confirmada',
  in_progress: 'En proceso',
  completed: 'Completada',
  cancelled: 'Cancelada',
  no_show: 'No asistió',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: 'Pendiente',
  partial: 'Pago parcial',
  paid: 'Pagado',
  overdue: 'Vencido',
};

export interface ClientItem {
  id: number;
  fullName: string;
  phone: string;
  email: string | null;
  birthDate: string | null;
  registeredAt: string;
  personalNotes: string | null;
  servicePreferences: string | null;
  observations: string | null;
  isActive: boolean;
}

export interface ServiceCategoryItem {
  id: number;
  name: string;
  description: string | null;
  sortOrder: number;
}

export interface ServiceItem {
  id: number;
  categoryId: number;
  name: string;
  description: string | null;
  defaultPrice: number;
  estimatedDurationMin: number;
  isActive: boolean;
  category?: { id: number; name: string };
}

export interface AppointmentItem {
  id: number;
  clientId: number;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  estimatedTotal: number;
  status: AppointmentStatus;
  notes: string | null;
  client?: { id: number; fullName: string; phone: string };
  appointmentServices?: Array<{
    id: number;
    serviceId: number;
    serviceNameSnapshot: string;
    unitPrice: number;
    durationMin: number;
  }>;
  transaction?: {
    id: number;
    totalAmount: number;
    amountPaid: number;
    balanceDue: number;
    paymentStatus: PaymentStatus;
  } | null;
}

export interface PaymentRecord {
  id: number;
  transactionId: number;
  clientId: number;
  amount: number;
  paymentMethod: PaymentMethod;
  paidAt: string;
  notes: string | null;
  client?: { id: number; fullName: string; phone: string };
}

export type ExpenseCategory =
  | 'hair_products'
  | 'dyes_color'
  | 'treatments'
  | 'nail_products'
  | 'disposables'
  | 'tools'
  | 'other';

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  hair_products: 'Productos para cabello',
  dyes_color: 'Tintes y coloración',
  treatments: 'Tratamientos',
  nail_products: 'Productos para uñas',
  disposables: 'Materiales desechables',
  tools: 'Herramientas',
  other: 'Otros gastos',
};

export interface SupplierItem {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  description: string | null;
  notes: string | null;
  isActive: boolean;
  stats?: {
    purchasesCount: number;
    totalPurchased: number;
    totalPaid: number;
    totalPending: number;
  };
}

export interface ExpenseProductItem {
  id?: number;
  productName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  lineTotal: number;
}

export interface ExpenseRecord {
  id: number;
  supplierId: number | null;
  category: ExpenseCategory;
  description: string;
  totalAmount: number;
  amountPaid: number;
  paymentStatus: 'pending' | 'partial' | 'paid';
  paidAt: string | null;
  purchaseDate: string;
  paymentMethod: PaymentMethod;
  receiptUrl: string | null;
  notes: string | null;
  supplier?: { id: number; name: string; phone: string | null } | null;
  items?: ExpenseProductItem[];
}

export interface ServiceTransactionRecord {
  id: number;
  appointmentId: number | null;
  clientId: number;
  serviceDate: string;
  subtotal: number;
  discount: number;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  paymentStatus: PaymentStatus;
  notes: string | null;
  client?: { id: number; fullName: string; phone: string };
  items?: Array<{
    id: number;
    serviceId: number | null;
    serviceNameSnapshot: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  payments?: PaymentRecord[];
}
