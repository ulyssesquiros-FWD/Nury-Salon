import { useEffect, useState } from 'react';
import { Search, UserPlus, Check, X } from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { ClientItem } from '../types/salon';
import { useToast } from '../context/ToastContext';

interface ClientAutocompleteProps {
  selectedClient: ClientItem | null;
  onSelect: (client: ClientItem | null) => void;
  allowQuickCreate?: boolean;
}

export function ClientAutocomplete({
  selectedClient,
  onSelect,
  allowQuickCreate = true,
}: ClientAutocompleteProps) {
  const { showToast } = useToast();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ClientItem[]>([]);
  const [openList, setOpenList] = useState(false);
  const [searching, setSearching] = useState(false);

  // Estado de creación rápida en línea sin perder el formulario padre
  const [quickMode, setQuickMode] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (selectedClient) return;
    let active = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.get('/clients', {
          params: { search: query.trim() || undefined, limit: 8 },
        });
        if (active) setResults(res.data.items || []);
      } catch {
        if (active) setResults([]);
      } finally {
        if (active) setSearching(false);
      }
    }, 200);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, selectedClient]);

  const handleQuickCreate = async () => {
    if (!newName.trim() || !newPhone.trim()) {
      showToast('Ingresa el nombre y el teléfono de la clienta.', 'error');
      return;
    }

    setCreating(true);
    try {
      const res = await api.post('/clients', {
        fullName: newName.trim(),
        phone: newPhone.trim(),
      });
      const created: ClientItem = res.data.client;
      onSelect(created);
      setQuickMode(false);
      setOpenList(false);
      setNewName('');
      setNewPhone('');
      showToast(`Clienta "${created.fullName}" registrada y seleccionada.`);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo registrar la clienta.'), 'error');
    } finally {
      setCreating(false);
    }
  };

  if (selectedClient) {
    return (
      <div className="flex items-center justify-between rounded-2xl border border-dustyrose-400/50 bg-dustyrose-50 px-4 py-2.5">
        <div>
          <p className="text-sm font-semibold text-espresso">{selectedClient.fullName}</p>
          <p className="text-xs text-taupe">{selectedClient.phone}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            onSelect(null);
            setQuery('');
          }}
          className="rounded-xl border border-nude bg-warmwhite px-3 py-1 text-xs font-medium text-taupe hover:bg-beige"
        >
          Cambiar
        </button>
      </div>
    );
  }

  if (quickMode) {
    return (
      <div className="space-y-3 rounded-2xl border border-champagne-400/50 bg-ivory p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-espresso">Nueva clienta rápida</span>
          <button
            type="button"
            onClick={() => setQuickMode(false)}
            className="text-xs text-taupe hover:text-espresso"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nombre completo"
            className="w-full rounded-xl border border-nude bg-warmwhite px-3 py-2 text-sm text-espresso outline-none focus:border-dustyrose-400"
          />
          <input
            type="text"
            value={newPhone}
            onChange={(e) => setNewPhone(e.target.value)}
            placeholder="Teléfono (ej. 8888-8888)"
            className="w-full rounded-xl border border-nude bg-warmwhite px-3 py-2 text-sm text-espresso outline-none focus:border-dustyrose-400"
          />
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setQuickMode(false)}
            className="rounded-xl border border-nude bg-warmwhite px-3 py-1.5 text-xs font-medium text-taupe"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={creating}
            onClick={handleQuickCreate}
            className="inline-flex items-center gap-1 rounded-xl bg-dustyrose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-dustyrose-600 disabled:opacity-60"
          >
            <Check className="h-3.5 w-3.5" />
            <span>{creating ? 'Guardando...' : 'Guardar clienta'}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-taupe" />
          <input
            type="text"
            value={query}
            onFocus={() => setOpenList(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpenList(true);
            }}
            placeholder="Buscar clienta por nombre o teléfono..."
            className="w-full rounded-xl border border-nude bg-ivory/60 py-2.5 pl-9 pr-3 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
          />
        </div>
        {allowQuickCreate && (
          <button
            type="button"
            onClick={() => {
              setNewName(query.trim());
              setQuickMode(true);
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-nude bg-beige/70 px-3 py-2 text-xs font-semibold text-espresso transition hover:bg-beige"
          >
            <UserPlus className="h-4 w-4 text-dustyrose-500" />
            <span className="hidden sm:inline">Nueva clienta</span>
          </button>
        )}
      </div>

      {openList && (
        <div className="mt-1.5 max-h-48 overflow-y-auto rounded-2xl border border-nude bg-warmwhite p-1.5 shadow-soft">
          {searching ? (
            <p className="px-3 py-2 text-xs text-taupe">Buscando clientas...</p>
          ) : results.length > 0 ? (
            results.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  onSelect(c);
                  setOpenList(false);
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition hover:bg-beige/70"
              >
                <span className="font-medium text-espresso">{c.fullName}</span>
                <span className="text-xs text-taupe">{c.phone}</span>
              </button>
            ))
          ) : (
            <div className="flex items-center justify-between px-3 py-2 text-xs text-taupe">
              <span>No se encontraron clientas con ese criterio.</span>
              {allowQuickCreate && (
                <button
                  type="button"
                  onClick={() => {
                    setNewName(query.trim());
                    setQuickMode(true);
                  }}
                  className="font-semibold text-dustyrose-600 hover:underline"
                >
                  Crear nueva
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
