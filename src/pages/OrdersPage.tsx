import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Ban, CheckCircle2, Receipt, Search, X } from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import { KitchenStatus, Order } from '../types';
import { formatIDR, formatJakartaDateTime } from '../lib/format';

const KITCHEN_LABELS: Record<KitchenStatus, string> = {
  PENDING: 'Menunggu',
  PREPARING: 'Dimasak',
  READY: 'Siap Saji',
  SERVED: 'Selesai',
  CANCELLED: 'Dibatalkan',
};

export const OrdersPage: React.FC = () => {
  const { orders, userProfile, isDemoMode, setDemoOrders, setDemoTables, refreshStoreData } = useApp();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | KitchenStatus>('ALL');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [voiding, setVoiding] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const canVoid = Boolean(userProfile?.role);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'ALL' && o.kitchenStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        (o.customerName || '').toLowerCase().includes(q) ||
        (o.tableNumber || '').toLowerCase().includes(q)
      );
    });
  }, [orders, search, statusFilter]);

  const handleReleaseTable = async (order: Order) => {
    if (!order.tableId) return;
    if (isDemoMode) {
      setDemoTables((prev) =>
        prev.map((t) =>
          t.id === order.tableId ? { ...t, status: 'AVAILABLE', currentOrderId: '' } : t
        )
      );
      return;
    }
    try {
      await updateDoc(doc(db, 'tables', order.tableId), {
        status: 'AVAILABLE',
        currentOrderId: '',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tables/${order.tableId}`);
    }
  };

  const handleVoidOrder = async (order: Order) => {
    setErrorMsg('');
    if (isDemoMode) {
      setDemoOrders((prev) =>
        prev.map((o) =>
          o.id === order.id ? { ...o, paymentStatus: 'VOID', kitchenStatus: 'CANCELLED' } : o
        )
      );
      if (order.tableId) {
        setDemoTables((prev) =>
          prev.map((t) =>
            t.id === order.tableId ? { ...t, status: 'AVAILABLE', currentOrderId: '' } : t
          )
        );
      }
      setSelectedOrder(null);
      return;
    }

    setVoiding(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Sesi berakhir.');
      const res = await fetch('/api/orders/void', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ orderId: order.id, reason: 'Dibatalkan dari Manajemen Order' }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Gagal membatalkan pesanan.');
      setSelectedOrder(null);
      void refreshStoreData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal void pesanan.');
    } finally {
      setVoiding(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white border border-neutral-200/80 p-4 space-y-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#18181B]">Daftar Pesanan</h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Ketuk transaksi untuk melihat rincian struk atau membatalkan order.
            </p>
          </div>
          <div className="relative sm:w-72">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor order, meja, tamu..."
              className="w-full min-h-[42px] rounded-xl bg-neutral-100/80 pl-9 pr-3 text-xs focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#EE4D2D]/25 transition"
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(['ALL', 'PENDING', 'PREPARING', 'READY', 'SERVED', 'CANCELLED'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                statusFilter === st
                  ? 'bg-[#EE4D2D] text-white shadow-sm shadow-[#EE4D2D]/20'
                  : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
              }`}
            >
              {st === 'ALL' ? 'Semua' : KITCHEN_LABELS[st]}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-neutral-200/80 p-10 text-center space-y-1.5">
          <p className="text-sm font-semibold text-[#18181B]">Belum ada pesanan</p>
          <p className="text-xs text-neutral-500">
            Transaksi yang dicatat melalui kasir akan muncul di daftar ini.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((ord) => (
            <button
              key={ord.id}
              type="button"
              onClick={() => {
                setErrorMsg('');
                setSelectedOrder(ord);
              }}
              className="w-full text-left rounded-2xl bg-white border border-neutral-200/80 p-4 hover:border-[#EE4D2D]/50 hover:shadow-sm active:scale-[0.995] transition flex items-center justify-between gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#18181B] font-mono-num">
                  {ord.orderNumber}{' '}
                  <span className="font-sans font-normal text-neutral-500">
                    · {ord.orderType} · {ord.customerName || ord.tableNumber || 'Tamu'}
                  </span>
                </p>
                <p className="text-xs text-neutral-500 mt-1">
                  {ord.items.length} item · Kasir: {ord.cashierName} · {formatJakartaDateTime(ord.createdAt)}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm font-extrabold text-[#EE4D2D] tabular-nums">
                  {formatIDR(ord.grandTotal)}
                </p>
                <p
                  className={`text-xs font-semibold mt-0.5 ${
                    ord.paymentStatus === 'VOID'
                      ? 'text-[#DC2626]'
                      : ord.kitchenStatus === 'SERVED'
                        ? 'text-[#16A34A]'
                        : 'text-[#F59E0B]'
                  }`}
                >
                  {ord.paymentStatus === 'VOID' ? 'VOID' : KITCHEN_LABELS[ord.kitchenStatus]}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-5 max-h-[88vh] overflow-y-auto shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-[#222222] font-mono-num">
                  {selectedOrder.orderNumber}
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {selectedOrder.orderType} · {selectedOrder.customerName} ·{' '}
                  {formatJakartaDateTime(selectedOrder.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-2 text-neutral-400 hover:text-neutral-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedOrder.deliveryAddress && (
              <div className="mt-3 rounded-xl bg-neutral-50 p-3 text-xs text-neutral-700">
                <p className="font-semibold">Alamat Pengiriman:</p>
                <p>{selectedOrder.deliveryAddress}</p>
                {selectedOrder.deliveryNotes && (
                  <p className="text-neutral-500 mt-0.5">Catatan: {selectedOrder.deliveryNotes}</p>
                )}
              </div>
            )}

            <div className="mt-4 divide-y divide-neutral-100 border-y border-neutral-100">
              {selectedOrder.items.map((it, idx) => (
                <div key={idx} className="py-2.5 flex justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold text-[#222222]">
                      {it.quantity}x {it.productName}
                    </p>
                    <p className="text-neutral-500">
                      {[it.variantName, ...(it.modifiers || []).map((m) => m.name)]
                        .filter(Boolean)
                        .join(' · ') || 'Standar'}
                    </p>
                    {it.notes && <p className="text-[#EE4D2D] italic">Catatan: {it.notes}</p>}
                  </div>
                  <span className="font-bold tabular-nums shrink-0">{formatIDR(it.lineTotal)}</span>
                </div>
              ))}
            </div>

            <div className="mt-3 space-y-1 text-xs">
              <div className="flex justify-between text-neutral-600">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatIDR(selectedOrder.subtotal)}</span>
              </div>
              {selectedOrder.discountAmount > 0 && (
                <div className="flex justify-between text-[#16A34A]">
                  <span>Diskon</span>
                  <span className="tabular-nums">-{formatIDR(selectedOrder.discountAmount)}</span>
                </div>
              )}
              {selectedOrder.serviceChargeAmount > 0 && (
                <div className="flex justify-between text-neutral-600">
                  <span>Service Charge</span>
                  <span className="tabular-nums">{formatIDR(selectedOrder.serviceChargeAmount)}</span>
                </div>
              )}
              {selectedOrder.taxAmount > 0 && (
                <div className="flex justify-between text-neutral-600">
                  <span>Pajak</span>
                  <span className="tabular-nums">{formatIDR(selectedOrder.taxAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-[#222222] pt-2 border-t border-neutral-100">
                <span>Total</span>
                <span className="text-[#EE4D2D] tabular-nums">
                  {formatIDR(selectedOrder.grandTotal)}
                </span>
              </div>
            </div>

            {errorMsg && (
              <div className="mt-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-[#DC2626]">
                {errorMsg}
              </div>
            )}

            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 min-h-[44px] rounded-xl border border-neutral-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-neutral-50"
              >
                <Receipt className="w-4 h-4" />
                <span>Cetak Struk</span>
              </button>
              {selectedOrder.orderType === 'DINE_IN' && selectedOrder.tableId && (
                <button
                  type="button"
                  onClick={() => void handleReleaseTable(selectedOrder)}
                  className="flex-1 min-h-[44px] rounded-xl bg-emerald-50 text-[#16A34A] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-emerald-100"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Kosongkan Meja</span>
                </button>
              )}
              {canVoid && selectedOrder.paymentStatus === 'PAID' && (
                <button
                  type="button"
                  disabled={voiding}
                  onClick={() => void handleVoidOrder(selectedOrder)}
                  className="w-full min-h-[44px] rounded-xl bg-red-50 text-[#DC2626] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-red-100"
                >
                  <Ban className="w-4 h-4" />
                  <span>{voiding ? 'Membatalkan...' : 'Void / Batalkan Pesanan'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
