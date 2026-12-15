import React, { useMemo, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { BarChart3, DollarSign, Receipt, ShieldAlert } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import { formatIDR, formatJakartaDateTime } from '../lib/format';

export const ReportsPage: React.FC = () => {
  const {
    userProfile,
    activeStore,
    orders,
    payments,
    expenses,
    cashSessions,
    auditLogs,
    isDemoMode,
    refreshStoreData,
  } = useApp();

  const [expCategory, setExpCategory] = useState('Operasional');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  const canManageExpenses = ['OWNER', 'MANAGER', 'SUPERVISOR'].includes(
    userProfile?.role || ''
  );

  const summary = useMemo(() => {
    const paid = orders.filter((o) => o.paymentStatus === 'PAID');
    const revenue = paid.reduce((s, o) => s + Math.round(o.grandTotal || 0), 0);
    const cogs = paid.reduce((s, o) => s + Math.round(o.totalCostSnapshot || 0), 0);
    const grossProfit = Math.max(0, revenue - cogs);
    const totalExpenses = expenses.reduce((s, e) => s + Math.round(e.amount || 0), 0);
    const netProfit = grossProfit - totalExpenses;

    const methodMap = new Map<string, number>();
    for (const p of payments.filter((x) => x.status === 'SETTLED')) {
      for (const e of p.entries || []) {
        methodMap.set(e.method, (methodMap.get(e.method) || 0) + Math.round(e.amount || 0));
      }
    }

    return {
      orderCount: paid.length,
      revenue,
      cogs,
      grossProfit,
      totalExpenses,
      netProfit,
      methodBreakdown: Array.from(methodMap.entries()),
    };
  }, [orders, payments, expenses]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile || !activeStore || isDemoMode || !expDesc.trim()) return;
    setSavingExp(true);
    try {
      await addDoc(collection(db, 'expenses'), {
        organizationId: userProfile.organizationId,
        storeId: activeStore.id,
        category: expCategory,
        description: expDesc.trim().slice(0, 240),
        amount: Math.max(0, Math.round(Number(expAmount || 0))),
        createdByUid: userProfile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setExpDesc('');
      setExpAmount('');
      await refreshStoreData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'expenses');
    } finally {
      setSavingExp(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white border border-neutral-200 p-4">
        <h2 className="text-base font-bold text-[#222222] flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-[#EE4D2D]" />
          <span>Laporan Keuangan, Pengeluaran &amp; Audit</span>
        </h2>
        <p className="text-xs text-neutral-500 mt-0.5">
          Ringkasan omzet, HPP resep, laba bersih, rekap shift kasir, dan catatan pengeluaran outlet.
        </p>
      </div>

      {/* Profit Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl bg-white border border-neutral-200 p-4">
          <p className="text-xs text-neutral-500">Total Penjualan</p>
          <p className="mt-1 text-lg font-bold text-[#EE4D2D] tabular-nums">
            {formatIDR(summary.revenue)}
          </p>
          <p className="text-[11px] text-neutral-500">{summary.orderCount} pesanan lunas</p>
        </div>
        <div className="rounded-2xl bg-white border border-neutral-200 p-4">
          <p className="text-xs text-neutral-500">Total HPP Resep</p>
          <p className="mt-1 text-lg font-bold text-[#222222] tabular-nums">
            {formatIDR(summary.cogs)}
          </p>
          <p className="text-[11px] text-neutral-500">Snapshot biaya bahan</p>
        </div>
        <div className="rounded-2xl bg-white border border-neutral-200 p-4">
          <p className="text-xs text-neutral-500">Laba Kotor</p>
          <p className="mt-1 text-lg font-bold text-[#16A34A] tabular-nums">
            {formatIDR(summary.grossProfit)}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-neutral-200 p-4">
          <p className="text-xs text-neutral-500">Beban Pengeluaran</p>
          <p className="mt-1 text-lg font-bold text-[#DC2626] tabular-nums">
            {formatIDR(summary.totalExpenses)}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 rounded-2xl bg-white border border-neutral-200 p-4">
          <p className="text-xs text-neutral-500">Estimasi Laba Bersih</p>
          <p
            className={`mt-1 text-lg font-bold tabular-nums ${
              summary.netProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
            }`}
          >
            {formatIDR(summary.netProfit)}
          </p>
        </div>
      </div>

      {/* Payment Breakdown & Shift History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white border border-neutral-200 p-5">
          <h3 className="text-sm font-bold text-[#222222] flex items-center gap-2 mb-3">
            <Receipt className="w-4 h-4 text-[#EE4D2D]" />
            <span>Rincian Metode Pembayaran</span>
          </h3>
          {summary.methodBreakdown.length === 0 ? (
            <p className="text-xs text-neutral-500 py-6 text-center">
              Belum ada pembayaran tercatat di buku besar.
            </p>
          ) : (
            <div className="divide-y divide-neutral-100">
              {summary.methodBreakdown.map(([method, total]) => (
                <div key={method} className="py-2.5 flex justify-between text-xs">
                  <span className="font-medium text-[#222222]">{method}</span>
                  <span className="font-bold tabular-nums">{formatIDR(total)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-neutral-200 p-5">
          <h3 className="text-sm font-bold text-[#222222] flex items-center gap-2 mb-3">
            <DollarSign className="w-4 h-4 text-[#EE4D2D]" />
            <span>Riwayat Shift Kasir</span>
          </h3>
          {cashSessions.length === 0 ? (
            <p className="text-xs text-neutral-500 py-6 text-center">Belum ada sesi kasir.</p>
          ) : (
            <div className="divide-y divide-neutral-100">
              {cashSessions.map((cs) => (
                <div key={cs.id} className="py-2.5 flex justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold text-[#222222]">{cs.cashierName}</p>
                    <p className="text-neutral-500">
                      Buka: {formatJakartaDateTime(cs.openedAt)} · {cs.status}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="font-bold text-[#222222]">{formatIDR(cs.expectedCash)}</p>
                    {cs.closingCash !== undefined && (
                      <p className="text-neutral-500">Aktual: {formatIDR(cs.closingCash)}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Expenses Logger */}
      {canManageExpenses && (
        <div className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#222222]">Catat Pengeluaran Operasional</h3>
          {!isDemoMode && (
            <form
              onSubmit={(e) => void handleAddExpense(e)}
              className="grid grid-cols-1 sm:grid-cols-4 gap-2.5"
            >
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value)}
                className="min-h-[42px] rounded-xl border border-neutral-200 px-3 text-xs bg-white"
              >
                <option value="Operasional">Operasional</option>
                <option value="Listrik & Air">Listrik &amp; Air</option>
                <option value="Gas & Dapur">Gas &amp; Dapur</option>
                <option value="Lainnya">Lainnya</option>
              </select>
              <input
                type="text"
                required
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                placeholder="Keterangan pengeluaran"
                className="min-h-[42px] rounded-xl border border-neutral-200 px-3 text-xs"
              />
              <input
                type="number"
                min={0}
                required
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="Nominal (Rp)"
                className="min-h-[42px] rounded-xl border border-neutral-200 px-3 text-xs tabular-nums"
              />
              <button
                type="submit"
                disabled={savingExp}
                className="min-h-[42px] rounded-xl bg-[#EE4D2D] text-white text-xs font-semibold hover:bg-[#d94124]"
              >
                {savingExp ? 'Menyimpan...' : '+ Catat Pengeluaran'}
              </button>
            </form>
          )}

          <div className="divide-y divide-neutral-100">
            {expenses.map((ex) => (
              <div key={ex.id} className="py-2.5 flex justify-between text-xs">
                <div>
                  <p className="font-semibold text-[#222222]">
                    {ex.category} · {ex.description}
                  </p>
                  <p className="text-neutral-500">{formatJakartaDateTime(ex.createdAt)}</p>
                </div>
                <span className="font-bold text-[#DC2626] tabular-nums">
                  -{formatIDR(ex.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Audit Logs */}
      {canManageExpenses && auditLogs.length > 0 && (
        <div className="rounded-2xl bg-white border border-neutral-200 p-5">
          <h3 className="text-sm font-bold text-[#222222] flex items-center gap-2 mb-3">
            <ShieldAlert className="w-4 h-4 text-[#EE4D2D]" />
            <span>Log Audit Keamanan</span>
          </h3>
          <div className="divide-y divide-neutral-100">
            {auditLogs.slice(0, 20).map((log) => (
              <div key={log.id} className="py-2.5 flex justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-[#222222]">
                    {log.action} · {log.actorName} ({log.actorRole})
                  </p>
                  <p className="text-neutral-500">{log.details}</p>
                </div>
                <span className="text-neutral-400 shrink-0">
                  {formatJakartaDateTime(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
