import { useCallback, useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Info,
  TrendingUp,
  Wallet,
  Clock,
  ShoppingBag,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import api, { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { formatCRC, formatShortDate, getCostaRicaDateInput } from '../utils/format';
import { PaymentStatusBadge } from '../components/StatusBadge';
import { PaymentStatus } from '../types/salon';

type PeriodKey = 'day' | 'week' | 'month' | 'year' | 'custom';

interface FinanceReportData {
  businessName: string;
  period: { period: string; startDate: string; endDate: string };
  disclaimer: string;
  indicators: {
    salesTotal: number;
    cashReceived: number;
    accountsReceivablePeriod: number;
    accountsReceivableGlobal: number;
    expensesRegistered: number;
    expensesPaid: number;
    supplierObligations: number;
    netCashFlow: number;
    estimatedOperatingResult: number;
    servicesCount: number;
    partialTransactionsCount: number;
    pendingTransactionsCount: number;
    expensesCount: number;
  };
  charts: {
    dailySeries: Array<{
      date: string;
      cashReceived: number;
      expensesPaid: number;
      salesTotal: number;
    }>;
    expensesByCategory: Array<{ category: string; label: string; total: number }>;
    incomeByPaymentMethod: Array<{ method: string; label: string; total: number }>;
  };
  reports: {
    income: {
      transactions: Array<{
        id: number;
        serviceDate: string;
        clientName: string;
        services: string;
        totalAmount: number;
        amountPaid: number;
        balanceDue: number;
        paymentStatus: PaymentStatus;
      }>;
      byPaymentMethod: Array<{ method: string; label: string; total: number }>;
    };
    expenses: {
      items: Array<{
        id: number;
        purchaseDate: string;
        description: string;
        categoryLabel: string;
        supplierName: string;
        paymentMethodLabel: string;
        paymentStatus: 'pending' | 'partial' | 'paid';
        totalAmount: number;
        amountPaid: number;
        pendingAmount: number;
      }>;
      byCategory: Array<{ category: string; label: string; total: number }>;
      bySupplier: Array<{
        supplierName: string;
        count: number;
        total: number;
        paid: number;
        pending: number;
      }>;
    };
  };
}

const CHART_COLORS = ['#B97D84', '#C6A972', '#726561', '#D4BA87', '#9F646B', '#A88A52', '#8B7B75'];

export function FinancePage() {
  const { showToast } = useToast();
  const [period, setPeriod] = useState<PeriodKey>('month');
  const [customStart, setCustomStart] = useState(getCostaRicaDateInput());
  const [customEnd, setCustomEnd] = useState(getCostaRicaDateInput());
  const [reportTab, setReportTab] = useState<'results' | 'income' | 'expenses'>('results');
  const [data, setData] = useState<FinanceReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<'excel' | 'pdf' | null>(null);

  const loadFinance = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/finance/reports', {
        params: {
          period,
          ...(period === 'custom' ? { startDate: customStart, endDate: customEnd } : {}),
        },
      });
      setData(res.data);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo cargar el reporte financiero.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [period, customStart, customEnd, showToast]);

  useEffect(() => {
    loadFinance();
  }, [loadFinance]);

  const handleExport = async (type: 'excel' | 'pdf') => {
    setExporting(type);
    try {
      const res = await api.get(`/finance/export/${type}`, {
        params: {
          period,
          ...(period === 'custom' ? { startDate: customStart, endDate: customEnd } : {}),
        },
        responseType: 'blob',
      });
      const ext = type === 'excel' ? 'xlsx' : 'pdf';
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nurys-salon-reporte-${data?.period.startDate || 'actual'}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Reporte ${ext.toUpperCase()} descargado.`);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo exportar el reporte.'), 'error');
    } finally {
      setExporting(null);
    }
  };

  const ind = data?.indicators;

  return (
    <div className="space-y-6">
      {/* Encabezado y botones de exportación */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-serif-brand text-2xl font-semibold text-espresso">
            Finanzas y reportes
          </h1>
          <p className="text-sm text-taupe">
            {data
              ? `Período del ${formatShortDate(data.period.startDate)} al ${formatShortDate(
                  data.period.endDate
                )}`
              : 'Resumen económico real de tu salón'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => handleExport('excel')}
            className="inline-flex items-center gap-2 rounded-xl border border-nude bg-warmwhite px-4 py-2 text-xs font-semibold text-espresso shadow-sm hover:bg-beige disabled:opacity-60"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
            <span>{exporting === 'excel' ? 'Generando...' : 'Exportar Excel'}</span>
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => handleExport('pdf')}
            className="inline-flex items-center gap-2 rounded-xl bg-dustyrose-500 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-dustyrose-600 disabled:opacity-60"
          >
            <FileText className="h-4 w-4" />
            <span>{exporting === 'pdf' ? 'Generando...' : 'Exportar PDF'}</span>
          </button>
        </div>
      </div>

      {/* Selector de período */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-nude bg-warmwhite p-4 shadow-soft">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['day', 'Hoy'],
              ['week', 'Esta semana'],
              ['month', 'Este mes'],
              ['year', 'Este año'],
              ['custom', 'Personalizado'],
            ] as Array<[PeriodKey, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPeriod(key)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                period === key
                  ? 'bg-dustyrose-500 text-white'
                  : 'border border-nude bg-ivory text-taupe hover:bg-beige'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {period === 'custom' && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="rounded-xl border border-nude bg-ivory/60 px-3 py-1.5 text-xs"
            />
            <span className="text-xs text-taupe">a</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="rounded-xl border border-nude bg-ivory/60 px-3 py-1.5 text-xs"
            />
          </div>
        )}
      </section>

      {/* Indicadores principales: Flujo de Caja vs Resultado Operativo */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-nude bg-warmwhite p-5 shadow-soft">
          <div className="mb-1 flex items-center justify-between text-xs text-taupe">
            <span>Dinero recibido (cobros)</span>
            <Wallet className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="text-2xl font-bold text-emerald-700">
            {loading ? '...' : formatCRC(ind?.cashReceived)}
          </p>
          <p className="mt-1 text-[11px] text-taupe">
            Ventas realizadas: {formatCRC(ind?.salesTotal)}
          </p>
        </div>

        <div className="rounded-2xl border border-nude bg-warmwhite p-5 shadow-soft">
          <div className="mb-1 flex items-center justify-between text-xs text-taupe">
            <span>Gastos pagados</span>
            <ShoppingBag className="h-4 w-4 text-taupe" />
          </div>
          <p className="text-2xl font-bold text-espresso">
            {loading ? '...' : formatCRC(ind?.expensesPaid)}
          </p>
          <p className="mt-1 text-[11px] text-taupe">
            Registrados: {formatCRC(ind?.expensesRegistered)}
          </p>
        </div>

        <div className="rounded-2xl border border-champagne-400/50 bg-champagne-100/40 p-5 shadow-soft">
          <div className="mb-1 flex items-center justify-between text-xs font-semibold text-espresso">
            <span>Flujo neto de caja</span>
            <TrendingUp className="h-4 w-4 text-champagne-600" />
          </div>
          <p className="text-2xl font-bold text-espresso">
            {loading ? '...' : formatCRC(ind?.netCashFlow)}
          </p>
          <p className="mt-1 text-[11px] text-taupe">Dinero cobrado − gastos pagados</p>
        </div>

        <div className="rounded-2xl border border-dustyrose-400/40 bg-dustyrose-50/70 p-5 shadow-soft">
          <div className="mb-1 flex items-center justify-between text-xs font-semibold text-espresso">
            <span>Resultado operativo estimado</span>
            <Clock className="h-4 w-4 text-dustyrose-500" />
          </div>
          <p className="text-2xl font-bold text-dustyrose-600">
            {loading ? '...' : formatCRC(ind?.estimatedOperatingResult)}
          </p>
          <p className="mt-1 text-[11px] text-taupe">Ventas realizadas − gastos registrados</p>
        </div>
      </section>

      {/* Saldos pendientes y aviso claro */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-nude bg-warmwhite px-5 py-4 shadow-soft">
          <p className="text-xs font-medium text-taupe">Cuentas por cobrar (clientas)</p>
          <p className="text-lg font-bold text-dustyrose-600">
            {loading ? '...' : formatCRC(ind?.accountsReceivableGlobal)}
          </p>
          <p className="text-xs text-taupe">
            Del período seleccionado: {formatCRC(ind?.accountsReceivablePeriod)}
          </p>
        </div>

        <div className="rounded-2xl border border-nude bg-warmwhite px-5 py-4 shadow-soft">
          <p className="text-xs font-medium text-taupe">
            Obligaciones pendientes con proveedores
          </p>
          <p className="text-lg font-bold text-espresso">
            {loading ? '...' : formatCRC(ind?.supplierObligations)}
          </p>
          <p className="text-xs text-taupe">Compras registradas pendientes de cancelación</p>
        </div>
      </section>

      {data && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-nude bg-beige/60 px-4 py-3 text-xs text-taupe">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-champagne-600" />
          <p>{data.disclaimer}</p>
        </div>
      )}

      {/* Gráficos limpios y útiles */}
      {data && (
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-nude bg-warmwhite p-5 shadow-soft">
            <h2 className="mb-4 font-sans text-sm font-semibold text-espresso">
              Cobros recibidos vs. gastos pagados
            </h2>
            {data.charts.dailySeries.length === 0 ? (
              <p className="py-12 text-center text-xs text-taupe">
                Sin movimientos en este período.
              </p>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.dailySeries}>
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val: unknown) => formatCRC(Number(val))} />
                    <Bar dataKey="cashReceived" name="Cobrado" fill="#C6A972" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="expensesPaid" name="Gasto pagado" fill="#B97D84" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-nude bg-warmwhite p-5 shadow-soft">
            <h2 className="mb-4 font-sans text-sm font-semibold text-espresso">
              Gastos por categoría
            </h2>
            {data.charts.expensesByCategory.length === 0 ? (
              <p className="py-12 text-center text-xs text-taupe">
                Sin gastos registrados en este período.
              </p>
            ) : (
              <div className="grid items-center gap-4 sm:grid-cols-2">
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.charts.expensesByCategory}
                        dataKey="total"
                        nameKey="label"
                        cx="50%"
                        cy="50%"
                        outerRadius={78}
                      >
                        {data.charts.expensesByCategory.map((entry, idx) => (
                          <Cell
                            key={entry.category}
                            fill={CHART_COLORS[idx % CHART_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip formatter={(val: unknown) => formatCRC(Number(val))} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="space-y-1.5 text-xs">
                  {data.charts.expensesByCategory.map((item, idx) => (
                    <li key={item.category} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-espresso">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                        />
                        {item.label}
                      </span>
                      <span className="font-semibold text-espresso">{formatCRC(item.total)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Reportes detallados por pestaña */}
      {data && (
        <section className="rounded-3xl border border-nude bg-warmwhite p-5 shadow-soft sm:p-6">
          <div className="mb-4 flex flex-wrap gap-2 border-b border-nude/70 pb-3">
            {(
              [
                ['results', 'Resumen y métodos de pago'],
                ['income', `Reporte de ingresos (${data.reports.income.transactions.length})`],
                ['expenses', `Reporte de gastos (${data.reports.expenses.items.length})`],
              ] as const
            ).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                onClick={() => setReportTab(tab)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                  reportTab === tab
                    ? 'bg-dustyrose-500 text-white'
                    : 'bg-ivory text-taupe hover:bg-beige'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {reportTab === 'results' && (
            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <h3 className="mb-2 text-sm font-semibold text-espresso">
                  Cobros por método de pago
                </h3>
                {data.reports.income.byPaymentMethod.length === 0 ? (
                  <p className="text-xs text-taupe">Sin cobros en este período.</p>
                ) : (
                  <ul className="space-y-2">
                    {data.reports.income.byPaymentMethod.map((m) => (
                      <li
                        key={m.method}
                        className="flex justify-between rounded-xl bg-ivory px-3.5 py-2 text-sm"
                      >
                        <span>{m.label}</span>
                        <span className="font-bold text-emerald-700">{formatCRC(m.total)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-espresso">
                  Compras por proveedor
                </h3>
                {data.reports.expenses.bySupplier.length === 0 ? (
                  <p className="text-xs text-taupe">Sin compras en este período.</p>
                ) : (
                  <ul className="space-y-2">
                    {data.reports.expenses.bySupplier.map((s) => (
                      <li
                        key={s.supplierName}
                        className="flex justify-between rounded-xl bg-ivory px-3.5 py-2 text-sm"
                      >
                        <span>
                          {s.supplierName} ({s.count})
                        </span>
                        <span className="font-bold text-espresso">{formatCRC(s.total)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {reportTab === 'income' && (
            <div className="space-y-2">
              {data.reports.income.transactions.length === 0 ? (
                <p className="text-sm text-taupe">No hay servicios en este período.</p>
              ) : (
                data.reports.income.transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="flex flex-col justify-between gap-2 rounded-2xl border border-nude/70 bg-ivory/50 px-4 py-3 text-sm sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="font-semibold text-espresso">{tx.clientName}</p>
                      <p className="text-xs text-taupe">
                        {formatShortDate(tx.serviceDate)} · {tx.services}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right text-xs">
                        <p className="font-bold text-espresso">{formatCRC(tx.totalAmount)}</p>
                        <p className="text-taupe">
                          Cobrado: {formatCRC(tx.amountPaid)} · Pendiente:{' '}
                          {formatCRC(tx.balanceDue)}
                        </p>
                      </div>
                      <PaymentStatusBadge status={tx.paymentStatus} />
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {reportTab === 'expenses' && (
            <div className="space-y-2">
              {data.reports.expenses.items.length === 0 ? (
                <p className="text-sm text-taupe">No hay gastos en este período.</p>
              ) : (
                data.reports.expenses.items.map((exp) => (
                  <div
                    key={exp.id}
                    className="flex flex-col justify-between gap-2 rounded-2xl border border-nude/70 bg-ivory/50 px-4 py-3 text-sm sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="font-semibold text-espresso">{exp.description}</p>
                      <p className="text-xs text-taupe">
                        {formatShortDate(exp.purchaseDate)} · {exp.categoryLabel} ·{' '}
                        {exp.supplierName}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right text-xs">
                        <p className="font-bold text-espresso">{formatCRC(exp.totalAmount)}</p>
                        <p className="text-taupe">
                          Pagado: {formatCRC(exp.amountPaid)} · Pendiente:{' '}
                          {formatCRC(exp.pendingAmount)}
                        </p>
                      </div>
                      <PaymentStatusBadge status={exp.paymentStatus} />
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
