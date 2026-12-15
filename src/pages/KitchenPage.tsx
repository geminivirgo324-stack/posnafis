import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Check, ChefHat, Clock, Flame } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import { KitchenStatus, Order } from '../types';
import { formatJakartaTime, toDate } from '../lib/format';

export const KitchenPage: React.FC = () => {
  const { orders, isDemoMode, setDemoOrders } = useApp();
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'ACTIVE' | 'READY' | 'SERVED'>('ACTIVE');

  const tickets = useMemo(() => {
    return orders.filter((o) => {
      if (o.paymentStatus !== 'PAID') return false;
      if (filter === 'ACTIVE') return o.kitchenStatus === 'PENDING' || o.kitchenStatus === 'PREPARING';
      if (filter === 'READY') return o.kitchenStatus === 'READY';
      return o.kitchenStatus === 'SERVED';
    });
  }, [orders, filter]);

  const advanceStatus = async (order: Order, nextStatus: KitchenStatus) => {
    if (isDemoMode) {
      setDemoOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, kitchenStatus: nextStatus } : o))
      );
      return;
    }
    setUpdatingId(order.id);
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        kitchenStatus: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white border border-neutral-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#222222] flex items-center gap-2">
            <ChefHat className="w-5 h-5 text-[#EE4D2D]" />
            <span>Layar Dapur (Kitchen Display)</span>
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Pantau antrean pesanan masuk secara real-time untuk tim dapur dan barista.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-xl">
          {(
            [
              { id: 'ACTIVE', label: 'Antrean Masak' },
              { id: 'READY', label: 'Siap Saji' },
              { id: 'SERVED', label: 'Selesai' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                filter === t.id ? 'bg-white text-[#EE4D2D] shadow-sm' : 'text-neutral-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tickets.length === 0 ? (
        <div className="rounded-2xl bg-white border border-neutral-200 p-10 text-center text-sm text-neutral-500">
          Tidak ada tiket pesanan pada kategori ini.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {tickets.map((ord) => {
            const elapsed = Math.max(
              1,
              Math.round((Date.now() - (toDate(ord.createdAt)?.getTime() || Date.now())) / 60000)
            );
            const isPending = ord.kitchenStatus === 'PENDING';
            const isPreparing = ord.kitchenStatus === 'PREPARING';
            return (
              <div
                key={ord.id}
                className="rounded-2xl bg-white border border-neutral-200 p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-neutral-100">
                    <div>
                      <p className="text-sm font-bold text-[#222222] font-mono-num">
                        {ord.orderNumber}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {ord.orderType} · {ord.tableNumber || ord.customerName || 'Tamu'}
                      </p>
                    </div>
                    <div className="text-right">
                      <span
                        className={`text-xs font-bold ${
                          isPending
                            ? 'text-[#F59E0B]'
                            : isPreparing
                              ? 'text-[#EE4D2D]'
                              : 'text-[#16A34A]'
                        }`}
                      >
                        {isPending
                          ? 'Menunggu'
                          : isPreparing
                            ? 'Sedang Dimasak'
                            : ord.kitchenStatus === 'READY'
                              ? 'Siap Disajikan'
                              : 'Selesai'}
                      </span>
                      <p className="text-[11px] text-neutral-500 flex items-center justify-end gap-1 mt-0.5 tabular-nums">
                        <Clock className="w-3 h-3" />
                        <span>
                          {formatJakartaTime(ord.createdAt)} ({elapsed} mnt)
                        </span>
                      </p>
                    </div>
                  </div>

                  {ord.orderNotes && (
                    <div className="mt-2.5 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                      Catatan Order: {ord.orderNotes}
                    </div>
                  )}

                  <ul className="mt-3 space-y-2">
                    {ord.items.map((it, idx) => (
                      <li key={idx} className="text-xs border-b border-neutral-50 pb-2 last:border-0">
                        <div className="flex items-baseline gap-2">
                          <span className="font-bold text-[#EE4D2D] tabular-nums">
                            {it.quantity}x
                          </span>
                          <span className="font-semibold text-[#222222]">{it.productName}</span>
                        </div>
                        <p className="text-neutral-500 pl-6">
                          {[it.variantName, ...(it.modifiers || []).map((m) => m.name)]
                            .filter(Boolean)
                            .join(' · ') || 'Standar'}
                        </p>
                        {it.notes && (
                          <p className="text-[#EE4D2D] italic pl-6">Catatan: {it.notes}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-2 border-t border-neutral-100">
                  {isPending && (
                    <button
                      type="button"
                      disabled={updatingId === ord.id}
                      onClick={() => void advanceStatus(ord, 'PREPARING')}
                      className="w-full min-h-[44px] rounded-xl bg-[#EE4D2D] text-white text-xs font-bold hover:bg-[#d94124] inline-flex items-center justify-center gap-1.5"
                    >
                      <Flame className="w-4 h-4" />
                      <span>Mulai Masak / Racik</span>
                    </button>
                  )}
                  {isPreparing && (
                    <button
                      type="button"
                      disabled={updatingId === ord.id}
                      onClick={() => void advanceStatus(ord, 'READY')}
                      className="w-full min-h-[44px] rounded-xl bg-[#16A34A] text-white text-xs font-bold hover:bg-emerald-700 inline-flex items-center justify-center gap-1.5"
                    >
                      <Check className="w-4 h-4" />
                      <span>Tandai Siap Disajikan</span>
                    </button>
                  )}
                  {ord.kitchenStatus === 'READY' && (
                    <button
                      type="button"
                      disabled={updatingId === ord.id}
                      onClick={() => void advanceStatus(ord, 'SERVED')}
                      className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-white text-xs font-bold hover:bg-neutral-800 inline-flex items-center justify-center gap-1.5"
                    >
                      <Check className="w-4 h-4" />
                      <span>Selesai Disajikan</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
