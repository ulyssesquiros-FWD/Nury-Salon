import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  ShoppingBag,
  Truck,
  Edit3,
  CheckCircle2,
  Trash2,
  FileUp,
  Eye,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import {
  EXPENSE_CATEGORY_LABELS,
  ExpenseCategory,
  ExpenseRecord,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  SupplierItem,
} from '../types/salon';
import { Modal } from '../components/Modal';
import { PaymentStatusBadge } from '../components/StatusBadge';
import { formatCRC, formatShortDate, getCostaRicaDateInput } from '../utils/format';

interface DraftExpenseProduct {
  key: string;
  productName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
}

export function ExpensesPage() {
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<'expenses' | 'suppliers'>('expenses');
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [summary, setSummary] = useState({
    totalRegistered: 0,
    totalPaid: 0,
    totalPending: 0,
  });
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Filtros sencillos de gastos
  const [filterCategory, setFilterCategory] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterStart, setFilterStart] = useState('');
  const [filterEnd, setFilterEnd] = useState('');

  // Modal Crear / Editar Gasto
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('hair_products');
  const [supplierId, setSupplierId] = useState<string>('');
  const [purchaseDate, setPurchaseDate] = useState(getCostaRicaDateInput());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'pending'>('paid');
  const [manualTotal, setManualTotal] = useState('');
  const [products, setProducts] = useState<DraftExpenseProduct[]>([]);
  const [notes, setNotes] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [savingExpense, setSavingExpense] = useState(false);

  // Creación rápida de proveedor desde el modal de gasto
  const [quickSupplierName, setQuickSupplierName] = useState('');
  const [showQuickSupplier, setShowQuickSupplier] = useState(false);

  // Modal Confirmar Pago de Gasto
  const [payExpenseTarget, setPayExpenseTarget] = useState<ExpenseRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('sinpe_movil');
  const [paySaving, setPaySaving] = useState(false);

  // Modal Proveedor CRUD + Historial
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierItem | null>(null);
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supDesc, setSupDesc] = useState('');
  const [supNotes, setSupNotes] = useState('');
  const [savingSupplier, setSavingSupplier] = useState(false);

  const [supHistoryOpen, setSupHistoryOpen] = useState(false);
  const [supHistoryData, setSupHistoryData] = useState<{
    supplier: SupplierItem;
    summary: { purchasesCount: number; totalRegistered: number; totalPaid: number; totalPending: number };
    expenses: ExpenseRecord[];
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [expRes, supRes] = await Promise.all([
        api.get('/expenses', {
          params: {
            category: filterCategory || undefined,
            paymentStatus: filterStatus || undefined,
            startDate: filterStart || undefined,
            endDate: filterEnd || undefined,
            limit: 50,
          },
        }),
        api.get('/suppliers'),
      ]);
      setExpenses(expRes.data.items || []);
      setSummary(
        expRes.data.summary || { totalRegistered: 0, totalPaid: 0, totalPending: 0 }
      );
      setSuppliers(supRes.data.items || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudieron cargar los gastos.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [filterCategory, filterStatus, filterStart, filterEnd, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openNewExpense = useCallback(() => {
    setEditingExpense(null);
    setDescription('');
    setCategory('hair_products');
    setSupplierId('');
    setPurchaseDate(getCostaRicaDateInput());
    setPaymentMethod('cash');
    setPaymentStatus('paid');
    setManualTotal('');
    setProducts([]);
    setNotes('');
    setReceiptFile(null);
    setShowQuickSupplier(false);
    setExpenseModalOpen(true);
  }, []);

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab === 'suppliers') {
      setActiveTab('suppliers');
    } else if (!tab) {
      setActiveTab('expenses');
    }

    if (searchParams.get('new') === '1') {
      setActiveTab('expenses');
      openNewExpense();
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, openNewExpense]);

  const handleTabChange = (nextTab: 'expenses' | 'suppliers') => {
    setActiveTab(nextTab);
    if (nextTab === 'suppliers') {
      setSearchParams({ tab: 'suppliers' }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const openEditExpense = (exp: ExpenseRecord) => {
    setEditingExpense(exp);
    setDescription(exp.description);
    setCategory(exp.category);
    setSupplierId(exp.supplierId ? String(exp.supplierId) : '');
    setPurchaseDate(exp.purchaseDate);
    setPaymentMethod(exp.paymentMethod);
    setPaymentStatus(exp.paymentStatus === 'pending' ? 'pending' : 'paid');
    setManualTotal(String(exp.totalAmount));
    setProducts(
      (exp.items || []).map((it, idx) => ({
        key: `${idx}-${Date.now()}`,
        productName: it.productName,
        quantity: Number(it.quantity),
        unit: it.unit || 'unidad',
        unitPrice: Number(it.unitPrice),
      }))
    );
    setNotes(exp.notes || '');
    setReceiptFile(null);
    setShowQuickSupplier(false);
    setExpenseModalOpen(true);
  };

  const addProductRow = () => {
    setProducts((prev) => [
      ...prev,
      {
        key: `${Date.now()}-${Math.random()}`,
        productName: '',
        quantity: 1,
        unit: 'unidad',
        unitPrice: 0,
      },
    ]);
  };

  const updateProductRow = (key: string, patch: Partial<DraftExpenseProduct>) => {
    setProducts((prev) => prev.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  };

  const removeProductRow = (key: string) => {
    setProducts((prev) => prev.filter((p) => p.key !== key));
  };

  const computedTotal = useMemo(() => {
    if (products.length > 0) {
      return products.reduce((acc, p) => acc + Number(p.quantity || 0) * Number(p.unitPrice || 0), 0);
    }
    return Number(manualTotal || 0);
  }, [products, manualTotal]);

  const handleQuickCreateSupplier = async () => {
    if (!quickSupplierName.trim()) return;
    try {
      const res = await api.post('/suppliers', { name: quickSupplierName.trim() });
      const created: SupplierItem = res.data.supplier;
      setSuppliers((prev) => [...prev, created]);
      setSupplierId(String(created.id));
      setQuickSupplierName('');
      setShowQuickSupplier(false);
      showToast(`Proveedor "${created.name}" agregado.`);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo crear el proveedor.'), 'error');
    }
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (computedTotal <= 0) {
      showToast('El monto total del gasto debe ser mayor a cero.', 'error');
      return;
    }

    setSavingExpense(true);
    try {
      const payload = {
        description: description.trim(),
        category,
        supplierId: supplierId ? Number(supplierId) : null,
        purchaseDate,
        paymentMethod,
        paymentStatus,
        totalAmount: products.length === 0 ? Number(manualTotal) : computedTotal,
        notes: notes.trim() || null,
        items: products.map((p) => ({
          productName: p.productName.trim(),
          quantity: Number(p.quantity),
          unit: p.unit.trim() || 'unidad',
          unitPrice: Number(p.unitPrice),
        })),
      };

      let savedId: number;
      if (editingExpense) {
        const res = await api.put(`/expenses/${editingExpense.id}`, payload);
        savedId = res.data.expense.id;
        showToast('Gasto actualizado correctamente.');
      } else {
        const res = await api.post('/expenses', payload);
        savedId = res.data.expense.id;
        showToast('Gasto registrado correctamente.');
      }

      if (receiptFile) {
        const formData = new FormData();
        formData.append('receipt', receiptFile);
        await api.post(`/expenses/${savedId}/receipt`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      }

      setExpenseModalOpen(false);
      loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo guardar el gasto.'), 'error');
    } finally {
      setSavingExpense(false);
    }
  };

  const handlePayExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payExpenseTarget) return;
    setPaySaving(true);
    try {
      const res = await api.patch(`/expenses/${payExpenseTarget.id}/pay`, {
        amount: Number(payAmount),
        paymentMethod: payMethod,
        paidAt: getCostaRicaDateInput(),
      });
      showToast(res.data.message || 'Pago del gasto confirmado.');
      setPayExpenseTarget(null);
      loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo confirmar el pago.'), 'error');
    } finally {
      setPaySaving(false);
    }
  };

  const openReceipt = async (exp: ExpenseRecord) => {
    try {
      const res = await api.get(`/expenses/${exp.id}/receipt`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo abrir el comprobante.'), 'error');
    }
  };

  const openSupplierModal = (sup?: SupplierItem) => {
    if (sup) {
      setEditingSupplier(sup);
      setSupName(sup.name);
      setSupPhone(sup.phone || '');
      setSupEmail(sup.email || '');
      setSupDesc(sup.description || '');
      setSupNotes(sup.notes || '');
    } else {
      setEditingSupplier(null);
      setSupName('');
      setSupPhone('');
      setSupEmail('');
      setSupDesc('');
      setSupNotes('');
    }
    setSupplierModalOpen(true);
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSupplier(true);
    try {
      const payload = {
        name: supName.trim(),
        phone: supPhone.trim() || null,
        email: supEmail.trim() || null,
        description: supDesc.trim() || null,
        notes: supNotes.trim() || null,
      };
      if (editingSupplier) {
        await api.put(`/suppliers/${editingSupplier.id}`, payload);
        showToast('Proveedor actualizado.');
      } else {
        await api.post('/suppliers', payload);
        showToast('Proveedor registrado correctamente.');
      }
      setSupplierModalOpen(false);
      loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo guardar el proveedor.'), 'error');
    } finally {
      setSavingSupplier(false);
    }
  };

  const viewSupplierHistory = async (sup: SupplierItem) => {
    try {
      const res = await api.get(`/suppliers/${sup.id}`);
      setSupHistoryData(res.data);
      setSupHistoryOpen(true);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo cargar el historial del proveedor.'), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-serif-brand text-2xl font-semibold text-espresso">
            Gastos y proveedores
          </h1>
          <p className="text-sm text-taupe">
            Registra compras de productos, gastos del salón y obligaciones pendientes con
            proveedores.
          </p>
        </div>

        <div className="flex gap-2">
          {activeTab === 'expenses' ? (
            <button
              type="button"
              onClick={openNewExpense}
              className="inline-flex items-center gap-2 rounded-xl bg-dustyrose-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-dustyrose-600"
            >
              <Plus className="h-4 w-4" />
              <span>Registrar gasto</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openSupplierModal()}
              className="inline-flex items-center gap-2 rounded-xl bg-dustyrose-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-dustyrose-600"
            >
              <Plus className="h-4 w-4" />
              <span>Nuevo proveedor</span>
            </button>
          )}
        </div>
      </div>

      {/* Pestañas */}
      <div className="inline-flex rounded-2xl border border-nude bg-warmwhite p-1 shadow-soft">
        <button
          type="button"
          onClick={() => handleTabChange('expenses')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            activeTab === 'expenses'
              ? 'bg-charcoal text-white'
              : 'text-mutedgray hover:text-charcoal'
          }`}
        >
          <ShoppingBag className="h-4 w-4" />
          <span>Compras y gastos</span>
        </button>
        <button
          type="button"
          onClick={() => handleTabChange('suppliers')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            activeTab === 'suppliers'
              ? 'bg-charcoal text-white'
              : 'text-mutedgray hover:text-charcoal'
          }`}
        >
          <Truck className="h-4 w-4" />
          <span>Proveedores ({suppliers.length})</span>
        </button>
      </div>

      {activeTab === 'expenses' ? (
        <>
          {/* Totales claros */}
          <section className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-nude bg-warmwhite p-5 shadow-soft">
              <p className="text-xs font-medium text-taupe">Gastos registrados</p>
              <p className="mt-1 text-2xl font-bold text-espresso">
                {formatCRC(summary.totalRegistered)}
              </p>
            </div>
            <div className="rounded-2xl border border-nude bg-warmwhite p-5 shadow-soft">
              <p className="text-xs font-medium text-taupe">Gastos efectivamente pagados</p>
              <p className="mt-1 text-2xl font-bold text-emerald-700">
                {formatCRC(summary.totalPaid)}
              </p>
            </div>
            <div className="rounded-2xl border border-nude bg-warmwhite p-5 shadow-soft">
              <p className="text-xs font-medium text-taupe">Pendiente a proveedores</p>
              <p className="mt-1 text-2xl font-bold text-dustyrose-600">
                {formatCRC(summary.totalPending)}
              </p>
            </div>
          </section>

          {/* Filtros sencillos */}
          <section className="grid gap-3 rounded-2xl border border-nude bg-warmwhite p-4 shadow-soft sm:grid-cols-4">
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="rounded-xl border border-nude bg-ivory/60 px-3 py-2 text-xs text-espresso"
            >
              <option value="">Todas las categorías</option>
              {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="rounded-xl border border-nude bg-ivory/60 px-3 py-2 text-xs text-espresso"
            >
              <option value="">Todos los estados</option>
              <option value="paid">Pagados</option>
              <option value="pending">Pendientes</option>
              <option value="partial">Pago parcial</option>
            </select>

            <input
              type="date"
              value={filterStart}
              onChange={(e) => setFilterStart(e.target.value)}
              className="rounded-xl border border-nude bg-ivory/60 px-3 py-2 text-xs text-espresso"
              aria-label="Desde"
            />
            <input
              type="date"
              value={filterEnd}
              onChange={(e) => setFilterEnd(e.target.value)}
              className="rounded-xl border border-nude bg-ivory/60 px-3 py-2 text-xs text-espresso"
              aria-label="Hasta"
            />
          </section>

          {/* Lista de gastos */}
          {loading ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div key={i} className="h-24 animate-pulse rounded-2xl bg-beige/60" />
              ))}
            </div>
          ) : expenses.length === 0 ? (
            <div className="rounded-3xl border border-nude bg-warmwhite p-8 text-center shadow-soft">
              <p className="mb-3 text-sm text-taupe">
                No hay gastos registrados con los filtros actuales.
              </p>
              <button
                type="button"
                onClick={openNewExpense}
                className="inline-flex items-center gap-2 rounded-xl bg-dustyrose-500 px-4 py-2 text-sm font-semibold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>Registrar primer gasto</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {expenses.map((exp) => {
                const pending = Math.max(0, Number(exp.totalAmount) - Number(exp.amountPaid));
                return (
                  <div
                    key={exp.id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-nude bg-warmwhite p-5 shadow-soft lg:flex-row lg:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-champagne-100 px-2.5 py-0.5 text-[11px] font-semibold text-champagne-600">
                          {EXPENSE_CATEGORY_LABELS[exp.category]}
                        </span>
                        <PaymentStatusBadge status={exp.paymentStatus} />
                      </div>
                      <h2 className="font-sans text-base font-semibold text-espresso">
                        {exp.description}
                      </h2>
                      <p className="text-xs text-taupe">
                        {formatShortDate(exp.purchaseDate)} ·{' '}
                        {exp.supplier?.name || 'Sin proveedor'} ·{' '}
                        {PAYMENT_METHOD_LABELS[exp.paymentMethod]}
                      </p>
                      {exp.items && exp.items.length > 0 && (
                        <p className="text-xs text-taupe">
                          Productos:{' '}
                          {exp.items
                            .map((i) => `${i.quantity} ${i.unit} ${i.productName}`)
                            .join(', ')}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="text-left lg:text-right">
                        <p className="text-base font-bold text-espresso">
                          {formatCRC(exp.totalAmount)}
                        </p>
                        {pending > 0 && (
                          <p className="text-xs font-semibold text-dustyrose-600">
                            Pendiente: {formatCRC(pending)}
                          </p>
                        )}
                      </div>

                      {pending > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayExpenseTarget(exp);
                            setPayAmount(String(pending));
                            setPayMethod(exp.paymentMethod);
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-dustyrose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-dustyrose-600"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Confirmar pago</span>
                        </button>
                      )}

                      {exp.receiptUrl && (
                        <button
                          type="button"
                          onClick={() => openReceipt(exp)}
                          className="inline-flex items-center gap-1 rounded-xl border border-nude px-3 py-1.5 text-xs font-medium text-espresso hover:bg-beige"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Comprobante</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openEditExpense(exp)}
                        className="inline-flex items-center gap-1 rounded-xl border border-nude px-3 py-1.5 text-xs font-medium text-taupe hover:bg-beige"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Editar</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Pestaña Proveedores */
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {suppliers.length === 0 ? (
            <div className="col-span-full rounded-3xl border border-nude bg-warmwhite p-8 text-center shadow-soft">
              <p className="mb-3 text-sm text-taupe">Aún no hay proveedores registrados.</p>
              <button
                type="button"
                onClick={() => openSupplierModal()}
                className="inline-flex items-center gap-2 rounded-xl bg-dustyrose-500 px-4 py-2 text-sm font-semibold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>Agregar proveedor</span>
              </button>
            </div>
          ) : (
            suppliers.map((sup) => (
              <div
                key={sup.id}
                className="flex flex-col justify-between rounded-2xl border border-nude bg-warmwhite p-5 shadow-soft"
              >
                <div>
                  <h2 className="font-sans text-base font-semibold text-espresso">{sup.name}</h2>
                  {sup.phone && <p className="text-xs text-taupe">{sup.phone}</p>}
                  {sup.description && (
                    <p className="mt-1 text-xs text-taupe">{sup.description}</p>
                  )}
                  <div className="mt-3 rounded-xl bg-ivory p-3 text-xs">
                    <p>
                      <strong>Compras:</strong> {sup.stats?.purchasesCount ?? 0}
                    </p>
                    <p>
                      <strong>Total comprado:</strong>{' '}
                      {formatCRC(sup.stats?.totalPurchased ?? 0)}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex gap-2 border-t border-nude/60 pt-3">
                  <button
                    type="button"
                    onClick={() => viewSupplierHistory(sup)}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-nude bg-ivory px-3 py-1.5 text-xs font-semibold text-espresso hover:bg-beige"
                  >
                    <Eye className="h-3.5 w-3.5 text-dustyrose-500" />
                    <span>Historial</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openSupplierModal(sup)}
                    className="inline-flex items-center gap-1 rounded-xl border border-nude px-3 py-1.5 text-xs font-medium text-taupe hover:bg-beige"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Editar</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Modal Crear / Editar Gasto */}
      <Modal
        open={expenseModalOpen}
        onClose={() => setExpenseModalOpen(false)}
        title={editingExpense ? 'Editar gasto o compra' : 'Registrar gasto o compra'}
        subtitle="Puedes registrar un monto directo o detallar varios productos."
        maxWidth="2xl"
      >
        <form onSubmit={handleSaveExpense} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-espresso">
                Descripción del gasto *
              </label>
              <input
                type="text"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ej. Compra de tintes y peróxido"
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2 text-sm text-espresso"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-espresso">Categoría *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2 text-sm text-espresso"
              >
                {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-espresso">
                Fecha de compra
              </label>
              <input
                type="date"
                required
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3 py-2 text-sm text-espresso"
              />
            </div>

            <div className="sm:col-span-2">
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-espresso">Proveedor (opcional)</label>
                <button
                  type="button"
                  onClick={() => setShowQuickSupplier(!showQuickSupplier)}
                  className="text-xs font-semibold text-dustyrose-600 hover:underline"
                >
                  {showQuickSupplier ? 'Cerrar' : '+ Nuevo proveedor'}
                </button>
              </div>

              {showQuickSupplier ? (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={quickSupplierName}
                    onChange={(e) => setQuickSupplierName(e.target.value)}
                    placeholder="Nombre del proveedor"
                    className="flex-1 rounded-xl border border-nude bg-ivory/60 px-3 py-2 text-sm text-espresso"
                  />
                  <button
                    type="button"
                    onClick={handleQuickCreateSupplier}
                    className="rounded-xl bg-dustyrose-500 px-3 py-2 text-xs font-semibold text-white"
                  >
                    Agregar
                  </button>
                </div>
              ) : (
                <select
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2 text-sm text-espresso"
                >
                  <option value="">Sin proveedor específico</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Productos detallados opcionales */}
          <div className="rounded-2xl border border-nude bg-ivory/50 p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-espresso">
                Productos de la compra ({products.length})
              </span>
              <button
                type="button"
                onClick={addProductRow}
                className="inline-flex items-center gap-1 rounded-xl border border-nude bg-warmwhite px-3 py-1 text-xs font-semibold text-dustyrose-600 hover:bg-beige"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Agregar producto</span>
              </button>
            </div>

            {products.length === 0 ? (
              <div>
                <label className="mb-1 block text-xs text-taupe">
                  Monto total directo (₡) — o agrega productos arriba para calcularlo
                  automáticamente
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="any"
                  value={manualTotal}
                  onChange={(e) => setManualTotal(e.target.value)}
                  placeholder="Ej. 25000"
                  className="w-full rounded-xl border border-nude bg-warmwhite px-3.5 py-2 text-sm text-espresso"
                />
              </div>
            ) : (
              <div className="space-y-2">
                {products.map((p) => (
                  <div key={p.key} className="grid grid-cols-12 items-center gap-2">
                    <input
                      type="text"
                      required
                      placeholder="Producto"
                      value={p.productName}
                      onChange={(e) => updateProductRow(p.key, { productName: e.target.value })}
                      className="col-span-5 rounded-xl border border-nude bg-warmwhite px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      required
                      min="0.1"
                      step="any"
                      value={p.quantity}
                      onChange={(e) =>
                        updateProductRow(p.key, { quantity: Number(e.target.value) })
                      }
                      className="col-span-2 rounded-xl border border-nude bg-warmwhite px-2 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Unidad"
                      value={p.unit}
                      onChange={(e) => updateProductRow(p.key, { unit: e.target.value })}
                      className="col-span-2 rounded-xl border border-nude bg-warmwhite px-2 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      required
                      min="0"
                      step="any"
                      placeholder="Precio"
                      value={p.unitPrice}
                      onChange={(e) =>
                        updateProductRow(p.key, { unitPrice: Number(e.target.value) })
                      }
                      className="col-span-2 rounded-xl border border-nude bg-warmwhite px-2 py-1.5 text-xs text-right"
                    />
                    <button
                      type="button"
                      onClick={() => removeProductRow(p.key)}
                      className="col-span-1 flex justify-center text-taupe hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-espresso">Método de pago</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2 text-sm text-espresso"
              >
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-espresso">Estado del pago</label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as 'paid' | 'pending')}
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2 text-sm text-espresso"
              >
                <option value="paid">Pagado</option>
                <option value="pending">Pendiente de pago al proveedor</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-espresso">
                Observaciones (opcional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Factura # o detalles"
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2 text-sm text-espresso"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-espresso">
                Comprobante o foto (opcional)
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-nude bg-ivory/60 px-3.5 py-2 text-xs text-taupe hover:bg-beige">
                <FileUp className="h-4 w-4 text-dustyrose-500" />
                <span className="truncate">
                  {receiptFile ? receiptFile.name : 'Adjuntar JPG, PNG o PDF'}
                </span>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.pdf"
                  className="hidden"
                  onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-3 rounded-2xl bg-beige/70 p-4 sm:flex-row sm:items-center">
            <p className="text-sm font-bold text-espresso">
              Total calculado: {formatCRC(computedTotal)}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setExpenseModalOpen(false)}
                className="rounded-xl border border-nude bg-warmwhite px-4 py-2 text-sm font-medium text-taupe"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingExpense}
                className="rounded-xl bg-dustyrose-500 px-5 py-2 text-sm font-semibold text-white hover:bg-dustyrose-600 disabled:opacity-60"
              >
                {savingExpense ? 'Guardando...' : 'Guardar gasto'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal Confirmar Pago de Gasto Pendiente */}
      <Modal
        open={Boolean(payExpenseTarget)}
        onClose={() => setPayExpenseTarget(null)}
        title="Confirmar pago de gasto"
        subtitle={payExpenseTarget?.description}
      >
        <form onSubmit={handlePayExpense} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-espresso">Monto (₡)</label>
              <input
                type="number"
                required
                min="1"
                step="any"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-espresso">Método</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm"
              >
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPayExpenseTarget(null)}
              className="rounded-xl border border-nude px-4 py-2 text-sm text-taupe"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={paySaving}
              className="rounded-xl bg-dustyrose-500 px-5 py-2 text-sm font-semibold text-white"
            >
              {paySaving ? 'Confirmando...' : 'Confirmar pago'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Proveedor CRUD */}
      <Modal
        open={supplierModalOpen}
        onClose={() => setSupplierModalOpen(false)}
        title={editingSupplier ? 'Editar proveedor' : 'Nuevo proveedor'}
      >
        <form onSubmit={handleSaveSupplier} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-espresso">Nombre *</label>
            <input
              type="text"
              required
              value={supName}
              onChange={(e) => setSupName(e.target.value)}
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-espresso">Teléfono</label>
              <input
                type="text"
                value={supPhone}
                onChange={(e) => setSupPhone(e.target.value)}
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-espresso">
                Correo (opcional)
              </label>
              <input
                type="email"
                value={supEmail}
                onChange={(e) => setSupEmail(e.target.value)}
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-espresso">Descripción</label>
            <input
              type="text"
              value={supDesc}
              onChange={(e) => setSupDesc(e.target.value)}
              placeholder="Ej. Distribuidor de tintes y keratina"
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-espresso">Observaciones</label>
            <textarea
              rows={2}
              value={supNotes}
              onChange={(e) => setSupNotes(e.target.value)}
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSupplierModalOpen(false)}
              className="rounded-xl border border-nude px-4 py-2 text-sm text-taupe"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingSupplier}
              className="rounded-xl bg-dustyrose-500 px-5 py-2 text-sm font-semibold text-white"
            >
              {savingSupplier ? 'Guardando...' : 'Guardar proveedor'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Historial de Compras de Proveedor */}
      <Modal
        open={supHistoryOpen}
        onClose={() => setSupHistoryOpen(false)}
        title={supHistoryData?.supplier.name || 'Historial de proveedor'}
        maxWidth="xl"
      >
        {supHistoryData && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl bg-ivory p-3">
                <p className="text-xs text-taupe">Total registrado</p>
                <p className="text-base font-bold text-espresso">
                  {formatCRC(supHistoryData.summary.totalRegistered)}
                </p>
              </div>
              <div className="rounded-2xl bg-ivory p-3">
                <p className="text-xs text-taupe">Pagado</p>
                <p className="text-base font-bold text-emerald-700">
                  {formatCRC(supHistoryData.summary.totalPaid)}
                </p>
              </div>
              <div className="rounded-2xl bg-ivory p-3">
                <p className="text-xs text-taupe">Pendiente</p>
                <p className="text-base font-bold text-dustyrose-600">
                  {formatCRC(supHistoryData.summary.totalPending)}
                </p>
              </div>
            </div>

            {supHistoryData.expenses.length === 0 ? (
              <p className="text-sm text-taupe">Sin compras registradas con este proveedor.</p>
            ) : (
              <ul className="space-y-2">
                {supHistoryData.expenses.map((exp) => (
                  <li
                    key={exp.id}
                    className="flex items-center justify-between rounded-xl border border-nude/70 px-4 py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium text-espresso">{exp.description}</p>
                      <p className="text-xs text-taupe">{formatShortDate(exp.purchaseDate)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-espresso">{formatCRC(exp.totalAmount)}</p>
                      <PaymentStatusBadge status={exp.paymentStatus} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
