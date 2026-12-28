import { useState, useEffect, useCallback } from 'react';
import { confirmar } from '../utils/confirmar';
import { ivaApi, getErrorMsg } from '../api';
import ComprasImportModal from '../components/ComprasImportModal';
import toast from 'react-hot-toast';
import Skeleton from '../components/Skeleton';
import { labelMes, hoy } from './iva/ayudas';
import CrucePanel from './iva/CrucePanel';
import ComprasTab from './iva/ComprasTab';
import VentasTab from './iva/VentasTab';
import CreditosTab from './iva/CreditosTab';

export default function IvaView({ initialTab = 'compras', role }) {
  const isViewer = role === 'viewer';
  const [tab, setTab] = useState(initialTab);
  const [compras, setCompras] = useState([]);
  const [lotes, setLotes] = useState([]);
  const [ventas, setVentas] = useState([]);
  const [creditos, setCreditos] = useState([]);
  const [resumen, setResumen] = useState({ meses: [], totales: {} });
  const [loading, setLoading] = useState(true);
  const [wizard, setWizard] = useState(null); // null | { files: File[] }
  const [importSeq, setImportSeq] = useState(0); // cada import colapsa los meses de Compras

  const [vFecha, setVFecha] = useState(hoy());
  const [vTotal, setVTotal] = useState('');
  const [vConcepto, setVConcepto] = useState('');

  // Cadena de promesas (no async/await): el estado solo se toca en los callbacks,
  // así el efecto que la llama no hace setState síncrono. Devuelve la promesa.
  const cargar = useCallback(
    () =>
      Promise.all([ivaApi.getCompras(), ivaApi.getLotes(), ivaApi.getVentas(), ivaApi.getCreditos(), ivaApi.getResumen()])
        .then(([c, l, v, cf, r]) => {
          setCompras(c);
          setLotes(l);
          setVentas(v);
          setCreditos(cf);
          setResumen(r);
        })
        .catch(err => {
          toast.error(getErrorMsg(err));
        })
        .finally(() => setLoading(false)),
    []
  );

  // Recalcula cruce + lotes tras cada import/carga (tiempo real)
  const refrescarDerivados = useCallback(async () => {
    try {
      const [r, l] = await Promise.all([ivaApi.getResumen(), ivaApi.getLotes()]);
      setResumen(r);
      setLotes(l);
    } catch {
      /* silencioso */
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Abre el wizard de mapeo (opcionalmente con archivos ya soltados)
  const openWizard = (files = []) => setWizard({ files: Array.from(files || []) });

  // Tras importar desde el wizard: refresca compras + cruce + lotes. El resultado se
  // avisa por toast y se colapsan los meses: lo importado se revisa por totales, no
  // leyendo las cientos de filas que acaban de entrar.
  const onWizardDone = async res => {
    const [c] = await Promise.all([ivaApi.getCompras(), refrescarDerivados()]);
    setCompras(c);
    const n = res?.importadas || 0;
    if (n > 0) toast.success(`${n} comprobante${n === 1 ? '' : 's'} importado${n === 1 ? '' : 's'}`);
    else toast('No se importaron comprobantes nuevos');
    setImportSeq(s => s + 1);
  };

  const handleDeleteCompra = async id => {
    try {
      await ivaApi.deleteCompra(id);
      setCompras(prev => prev.filter(c => c.id !== id));
      refrescarDerivados();
    } catch (err) {
      toast.error(getErrorMsg(err));
    }
  };

  const handleDeleteLote = async lote => {
    const n = compras.filter(c => c.lote === lote).length;
    if (
      !(await confirmar({
        message: `¿Borrar las ${n} filas de este archivo?`,
        detail: 'Se quitan de IVA Compras y se recalcula la diferencia del mes. No se puede deshacer.',
        confirmLabel: 'Borrar filas',
      }))
    )
      return;
    try {
      await ivaApi.clearCompras(lote);
      setCompras(prev => prev.filter(c => c.lote !== lote));
      refrescarDerivados();
      toast.success('Archivo eliminado');
    } catch (err) {
      toast.error(getErrorMsg(err));
    }
  };

  const handleAddCompra = async payload => {
    const compra = await ivaApi.createCompra(payload);
    setCompras(prev => [compra, ...prev]);
    refrescarDerivados();
    toast.success('Comprobante cargado');
  };

  const handleAddVenta = async e => {
    e.preventDefault();
    if (!vTotal || Number(vTotal) <= 0) {
      toast.error('Ingresá un monto válido');
      return;
    }
    try {
      const venta = await ivaApi.createVenta({ fecha: vFecha, total: vTotal, concepto: vConcepto });
      setVentas(prev => [venta, ...prev]);
      setVTotal('');
      setVConcepto('');
      refrescarDerivados();
      toast.success('Venta registrada');
    } catch (err) {
      toast.error(getErrorMsg(err));
    }
  };

  const handleDeleteVenta = async id => {
    try {
      await ivaApi.deleteVenta(id);
      setVentas(prev => prev.filter(v => v.id !== id));
      refrescarDerivados();
    } catch (err) {
      toast.error(getErrorMsg(err));
    }
  };

  // Créditos fiscales
  // Restan del saldo mensual igual que las percepciones, pero se cargan a mano:
  // no salen de ningún comprobante.
  const ordenarCreditos = lista => [...lista].sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || b.id - a.id);

  const handleAddCredito = async payload => {
    const credito = await ivaApi.createCredito(payload);
    setCreditos(prev => ordenarCreditos([credito, ...prev]));
    refrescarDerivados();
    toast.success('Crédito fiscal registrado');
  };

  const handleUpdateCredito = async (id, payload) => {
    const credito = await ivaApi.updateCredito(id, payload);
    setCreditos(prev => ordenarCreditos(prev.map(c => (c.id === id ? credito : c))));
    refrescarDerivados();
    toast.success('Crédito fiscal actualizado');
  };

  const handleDeleteCredito = async id => {
    try {
      await ivaApi.deleteCredito(id);
      setCreditos(prev => prev.filter(c => c.id !== id));
      refrescarDerivados();
    } catch (err) {
      toast.error(getErrorMsg(err));
    }
  };

  // Ajuste manual del saldo del mes
  const handleSaveAjuste = async (mes, monto) => {
    await ivaApi.saveAjuste(mes, monto);
    await refrescarDerivados();
    toast.success(`Saldo de ${labelMes(mes)} ajustado`);
  };

  const handleRestaurarAjuste = async mes => {
    await ivaApi.deleteAjuste(mes);
    await refrescarDerivados();
    toast.success(`Saldo de ${labelMes(mes)} restaurado al calculado`);
  };

  const ventasPorMes = ventas.reduce((acc, v) => {
    (acc[v.mes] ||= []).push(v);
    return acc;
  }, {});
  const mesesVentas = Object.keys(ventasPorMes).sort((a, b) => b.localeCompare(a));
  const creditosPorMes = creditos.reduce((acc, c) => {
    (acc[c.mes] ||= []).push(c);
    return acc;
  }, {});
  const mesesCreditos = Object.keys(creditosPorMes).sort((a, b) => b.localeCompare(a));

  if (loading) return <Skeleton />;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <CrucePanel resumen={resumen} isViewer={isViewer} onSaveAjuste={handleSaveAjuste} onRestaurarAjuste={handleRestaurarAjuste} />

      {/* Corte explícito entre el resumen (solo lectura) y la zona de carga: sin él
          los tabs se leían como parte de la tabla de arriba. */}
      <div className="pt-4 border-t border-slate-200 dark:border-slate-700">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">Cargar movimiento</h3>
      </div>

      <div className="flex gap-1 border-b border-slate-200 dark:border-slate-700 -mt-4">
        {[
          ['compras', 'Compras'],
          ['ventas', 'Ventas'],
          ['creditos', 'Créditos fiscales'],
        ].map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
              tab === key
                ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'compras' && (
        <ComprasTab
          isViewer={isViewer}
          onOpenWizard={openWizard}
          compras={compras}
          lotes={lotes}
          importSeq={importSeq}
          onDeleteCompra={handleDeleteCompra}
          onDeleteLote={handleDeleteLote}
          onAddCompra={handleAddCompra}
        />
      )}
      {tab === 'ventas' && (
        <VentasTab
          isViewer={isViewer}
          vFecha={vFecha}
          setVFecha={setVFecha}
          vTotal={vTotal}
          setVTotal={setVTotal}
          vConcepto={vConcepto}
          setVConcepto={setVConcepto}
          onAdd={handleAddVenta}
          mesesVentas={mesesVentas}
          ventasPorMes={ventasPorMes}
          onDelete={handleDeleteVenta}
          totalVentas={resumen.totales.ventas}
        />
      )}
      {tab === 'creditos' && (
        <CreditosTab
          isViewer={isViewer}
          mesesCreditos={mesesCreditos}
          creditosPorMes={creditosPorMes}
          onAdd={handleAddCredito}
          onUpdate={handleUpdateCredito}
          onDelete={handleDeleteCredito}
          totalCreditos={resumen.totales.creditos_fiscales}
        />
      )}

      {wizard && <ComprasImportModal initialFiles={wizard.files} onClose={() => setWizard(null)} onDone={onWizardDone} />}
    </div>
  );
}
