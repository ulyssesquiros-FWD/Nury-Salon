import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Edit3, Power, Clock } from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { ServiceCategoryItem, ServiceItem } from '../types/salon';
import { Modal } from '../components/Modal';
import { formatCRC } from '../utils/format';

export function ServicesPage() {
  const { showToast } = useToast();
  const [categories, setCategories] = useState<ServiceCategoryItem[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [includeInactive, setIncludeInactive] = useState(false);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceItem | null>(null);
  const [categoryId, setCategoryId] = useState<number>(0);
  const [name, setName] = useState('');
  const [defaultPrice, setDefaultPrice] = useState('');
  const [estimatedDurationMin, setEstimatedDurationMin] = useState('60');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [catRes, srvRes] = await Promise.all([
        api.get('/services/categories'),
        api.get('/services', {
          params: {
            categoryId: selectedCategory || undefined,
            includeInactive: includeInactive ? 'true' : 'false',
          },
        }),
      ]);
      const cats: ServiceCategoryItem[] = catRes.data.items || [];
      setCategories(cats);
      setServices(srvRes.data.items || []);
      if (!categoryId && cats.length > 0) {
        setCategoryId(cats[0].id);
      }
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo cargar el catálogo de servicios.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, includeInactive, categoryId, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setCategoryId(categories[0]?.id || 0);
    setName('');
    setDefaultPrice('');
    setEstimatedDurationMin('60');
    setDescription('');
    setFormOpen(true);
  };

  const openEdit = (s: ServiceItem) => {
    setEditing(s);
    setCategoryId(s.categoryId);
    setName(s.name);
    setDefaultPrice(String(s.defaultPrice));
    setEstimatedDurationMin(String(s.estimatedDurationMin));
    setDescription(s.description || '');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        categoryId: Number(categoryId),
        name: name.trim(),
        defaultPrice: Number(defaultPrice),
        estimatedDurationMin: Number(estimatedDurationMin),
        description: description.trim() || null,
      };
      if (editing) {
        await api.put(`/services/${editing.id}`, payload);
        showToast('Servicio actualizado correctamente.');
      } else {
        await api.post('/services', payload);
        showToast('Servicio agregado al catálogo.');
      }
      setFormOpen(false);
      loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo guardar el servicio.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (s: ServiceItem) => {
    try {
      await api.patch(`/services/${s.id}/status`, { isActive: !s.isActive });
      showToast(s.isActive ? 'Servicio desactivado.' : 'Servicio activado.');
      loadData();
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo cambiar el estado del servicio.'), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-serif-brand text-2xl font-semibold text-espresso">
            Catálogo de servicios
          </h1>
          <p className="text-sm text-taupe">
            Define precios y tiempos estimados. Los cobros pasados conservan su precio histórico.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-dustyrose-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-dustyrose-600"
        >
          <Plus className="h-4 w-4" />
          <span>Nuevo servicio</span>
        </button>
      </div>

      {/* Filtros por categoría */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-nude bg-warmwhite p-4 shadow-soft">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory('')}
            className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
              selectedCategory === ''
                ? 'bg-dustyrose-500 text-white'
                : 'border border-nude bg-ivory text-taupe hover:bg-beige'
            }`}
          >
            Todos
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(String(cat.id))}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                selectedCategory === String(cat.id)
                  ? 'bg-dustyrose-500 text-white'
                  : 'border border-nude bg-ivory text-taupe hover:bg-beige'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-taupe">
          <input
            type="checkbox"
            checked={includeInactive}
            onChange={(e) => setIncludeInactive(e.target.checked)}
            className="h-4 w-4 rounded border-nude text-dustyrose-500"
          />
          <span>Ver inactivos</span>
        </label>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl bg-beige/60" />
          ))}
        </div>
      ) : services.length === 0 ? (
        <div className="rounded-3xl border border-nude bg-warmwhite p-8 text-center shadow-soft">
          <p className="mb-3 text-sm text-taupe">No hay servicios en esta categoría todavía.</p>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-dustyrose-500 px-4 py-2 text-sm font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            <span>Agregar servicio</span>
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((srv) => (
            <div
              key={srv.id}
              className={`flex flex-col justify-between rounded-2xl border bg-warmwhite p-5 shadow-soft ${
                srv.isActive ? 'border-nude' : 'border-stone-200 opacity-75'
              }`}
            >
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="rounded-full bg-champagne-100 px-2.5 py-0.5 text-[11px] font-semibold text-champagne-600">
                    {srv.category?.name || 'General'}
                  </span>
                  {!srv.isActive && (
                    <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] text-stone-600">
                      Inactivo
                    </span>
                  )}
                </div>
                <h2 className="font-sans text-base font-semibold text-espresso">{srv.name}</h2>
                {srv.description && (
                  <p className="mt-1 line-clamp-2 text-xs text-taupe">{srv.description}</p>
                )}
              </div>

              <div className="mt-4 space-y-3 border-t border-nude/60 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-lg font-bold text-espresso">
                    {formatCRC(srv.defaultPrice)}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-taupe">
                    <Clock className="h-3.5 w-3.5" />
                    <span>{srv.estimatedDurationMin} min</span>
                  </span>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(srv)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-nude bg-ivory px-3 py-1.5 text-xs font-semibold text-espresso hover:bg-beige"
                  >
                    <Edit3 className="h-3.5 w-3.5 text-dustyrose-500" />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleStatus(srv)}
                    className="inline-flex items-center gap-1 rounded-xl border border-nude px-3 py-1.5 text-xs font-medium text-taupe hover:bg-beige"
                  >
                    <Power className="h-3.5 w-3.5" />
                    <span>{srv.isActive ? 'Desactivar' : 'Activar'}</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Editar servicio' : 'Nuevo servicio'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">Categoría</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(Number(e.target.value))}
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Nombre del servicio
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Corte y blower"
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-espresso">
                Precio predeterminado (₡)
              </label>
              <input
                type="number"
                required
                min="0"
                step="100"
                value={defaultPrice}
                onChange={(e) => setDefaultPrice(e.target.value)}
                placeholder="15000"
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-espresso">
                Duración estimada (min)
              </label>
              <input
                type="number"
                required
                min="5"
                max="720"
                step="5"
                value={estimatedDurationMin}
                onChange={(e) => setEstimatedDurationMin(e.target.value)}
                className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-espresso">
              Descripción breve (opcional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Incluye lavado y secado"
              className="w-full rounded-xl border border-nude bg-ivory/60 px-3.5 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-nude px-4 py-2 text-sm font-medium text-taupe hover:bg-beige"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-dustyrose-500 px-5 py-2 text-sm font-semibold text-white hover:bg-dustyrose-600 disabled:opacity-60"
            >
              {saving ? 'Guardando...' : 'Guardar servicio'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
