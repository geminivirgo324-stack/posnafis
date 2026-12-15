import React, { useState } from 'react';
import {
  doc,
  increment,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { AlertTriangle, ArrowDownUp, ClipboardList, Package, Plus, Truck, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import { InventoryItem } from '../types';
import { formatIDR, formatJakartaDateTime, makeId } from '../lib/format';

type InvTab = 'stock' | 'movements' | 'suppliers' | 'po';

export const InventoryPage: React.FC = () => {
  const {
    userProfile,
    activeStore,
    inventory,
    ingredients,
    stockMovements,
    suppliers,
    purchaseOrders,
    isDemoMode,
    setDemoInventory,
    refreshStoreData,
  } = useApp();

  const [tab, setTab] = useState<InvTab>('stock');
  const [adjustItem, setAdjustItem] = useState<InventoryItem | null>(null);
  const [adjustType, setAdjustType] = useState<'IN' | 'OPNAME' | 'WASTE'>('IN');
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustNotes, setAdjustNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Supplier form
  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supPhone, setSupPhone] = useState('');

  // PO modal
  const [showPoModal, setShowPoModal] = useState(false);
  const [poSupplierId, setPoSupplierId] = useState('');
  const [poIngredientId, setPoIngredientId] = useState('');
  const [poQty, setPoQty] = useState('5');

  const canManageStock = ['OWNER', 'MANAGER', 'SUPERVISOR', 'INVENTORY_STAFF'].includes(
    userProfile?.role || ''
  );

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustItem || !userProfile || !activeStore) return;
    const rawVal = Math.max(0, Number(adjustQty || 0));
    const delta =
      adjustType === 'IN'
        ? rawVal
        : adjustType === 'WASTE'
          ? -rawVal
          : rawVal - adjustItem.currentStock;

    if (isDemoMode) {
      setDemoInventory((prev) =>
        prev.map((inv) =>
          inv.id === adjustItem.id
            ? { ...inv, currentStock: Math.max(0, inv.currentStock + delta) }
            : inv
        )
      );
      setAdjustItem(null);
      return;
    }

    setSaving(true);
    try {
      const movId = makeId('sm');
      const batch = writeBatch(db);
      batch.update(doc(db, 'inventory', adjustItem.id), {
        currentStock:
          adjustType === 'OPNAME' ? rawVal : increment(delta),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'stock_movements', movId), {
        organizationId: userProfile.organizationId,
        storeId: activeStore.id,
        ingredientId: adjustItem.ingredientId,
        ingredientName: adjustItem.ingredientName,
        type: adjustType,
        quantityDelta: delta,
        unit: adjustItem.baseUnit,
        notes: adjustNotes.trim() || `Penyesuaian ${adjustType}`,
        createdByUid: userProfile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setAdjustItem(null);
      await refreshStoreData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'inventory_adjust');
    } finally {
      setSaving(false);
    }
  };

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim() || !userProfile || !activeStore || isDemoMode) return;
    setSaving(true);
    try {
      const supId = makeId('sup');
      const batch = writeBatch(db);
      batch.set(doc(db, 'suppliers', supId), {
        organizationId: userProfile.organizationId,
        storeId: activeStore.id,
        name: supName.trim().slice(0, 120),
        contactPerson: supContact.trim().slice(0, 100),
        phone: supPhone.trim().slice(0, 30),
        status: 'ACTIVE',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setSupName('');
      setSupContact('');
      setSupPhone('');
      await refreshStoreData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'suppliers');
    } finally {
      setSaving(false);
    }
  };

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile || !activeStore || isDemoMode) return;
    const sup = suppliers.find((s) => s.id === poSupplierId);
    const ing = ingredients.find((i) => i.id === poIngredientId);
    if (!sup || !ing) return;
    const qty = Math.max(1, Math.round(Number(poQty || 1)));
    const subtotal = qty * ing.currentCost;

    setSaving(true);
    try {
      const poId = makeId('po');
      const batch = writeBatch(db);
      batch.set(doc(db, 'purchase_orders', poId), {
        organizationId: userProfile.organizationId,
        storeId: activeStore.id,
        poNumber: `PO-${Date.now().toString().slice(-6)}`,
        supplierId: sup.id,
        supplierName: sup.name,
        items: [
          {
            ingredientId: ing.id,
            ingredientName: ing.name,
            quantity: qty,
            purchaseUnit: ing.purchaseUnit,
            unitCost: ing.currentCost,
            subtotal,
          },
        ],
        totalAmount: subtotal,
        status: 'ORDERED',
        createdByUid: userProfile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setShowPoModal(false);
      await refreshStoreData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'purchase_orders');
    } finally {
      setSaving(false);
    }
  };

  const handleReceivePO = async (poId: string) => {
    const po = purchaseOrders.find((p) => p.id === poId);
    if (!po || !userProfile || !activeStore || isDemoMode) return;
    setSaving(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'purchase_orders', po.id), {
        status: 'RECEIVED',
        updatedAt: serverTimestamp(),
      });
      for (const item of po.items) {
        const ing = ingredients.find((i) => i.id === item.ingredientId);
        const inv = inventory.find((v) => v.ingredientId === item.ingredientId);
        const addedBaseQty = item.quantity * (ing?.conversionFactor || 1);
        if (inv) {
          batch.update(doc(db, 'inventory', inv.id), {
            currentStock: increment(addedBaseQty),
            updatedAt: serverTimestamp(),
          });
        }
        batch.set(doc(db, 'stock_movements', makeId('sm')), {
          organizationId: userProfile.organizationId,
          storeId: activeStore.id,
          ingredientId: item.ingredientId,
          ingredientName: item.ingredientName,
          type: 'IN',
          quantityDelta: addedBaseQty,
          unit: ing?.baseUnit || 'g',
          referenceId: po.id,
          notes: `Penerimaan ${po.poNumber}`,
          createdByUid: userProfile.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      await refreshStoreData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'receive_po');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white border border-neutral-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#222222]">Manajemen Stok &amp; Pembelian</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Pantau stok real-time, stok opname, riwayat mutasi, supplier, dan Purchase Order.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-xl overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'stock', label: 'Stok Gudang', icon: Package },
              { id: 'movements', label: 'Mutasi Stok', icon: ArrowDownUp },
              { id: 'suppliers', label: 'Supplier', icon: Truck },
              { id: 'po', label: 'Purchase Order', icon: ClipboardList },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition ${
                  tab === t.id ? 'bg-white text-[#EE4D2D] shadow-sm' : 'text-neutral-600'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: STOCK */}
      {tab === 'stock' && (
        <div className="rounded-2xl bg-white border border-neutral-200 divide-y divide-neutral-100">
          {inventory.length === 0 ? (
            <p className="p-10 text-center text-sm text-neutral-500">
              Belum ada data stok bahan baku pada outlet ini.
            </p>
          ) : (
            inventory.map((inv) => {
              const isLow = inv.currentStock <= inv.minStock;
              return (
                <div
                  key={inv.id}
                  className="p-4 flex items-center justify-between gap-3 hover:bg-neutral-50/60"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#222222] truncate flex items-center gap-1.5">
                      {isLow && <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0" />}
                      <span>{inv.ingredientName}</span>
                    </p>
                    <p className="text-xs text-neutral-500 tabular-nums mt-0.5">
                      Min. Stok: {inv.minStock.toLocaleString('id-ID')} {inv.baseUnit}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p
                        className={`text-sm font-bold tabular-nums ${
                          isLow ? 'text-[#DC2626]' : 'text-[#16A34A]'
                        }`}
                      >
                        {Math.round(inv.currentStock).toLocaleString('id-ID')} {inv.baseUnit}
                      </p>
                      <p className="text-[11px] text-neutral-500">
                        {isLow ? 'Stok Menipis' : 'Aman'}
                      </p>
                    </div>
                    {canManageStock && (
                      <button
                        type="button"
                        onClick={() => {
                          setAdjustItem(inv);
                          setAdjustType('IN');
                          setAdjustQty('');
                          setAdjustNotes('');
                        }}
                        className="min-h-[38px] px-3 rounded-xl border border-neutral-200 text-xs font-semibold text-[#EE4D2D] hover:border-[#EE4D2D]"
                      >
                        Sesuaikan
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: MOVEMENTS */}
      {tab === 'movements' && (
        <div className="rounded-2xl bg-white border border-neutral-200 divide-y divide-neutral-100">
          {stockMovements.length === 0 ? (
            <p className="p-10 text-center text-sm text-neutral-500">
              Belum ada riwayat mutasi stok.
            </p>
          ) : (
            stockMovements.map((m) => (
              <div key={m.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-[#222222]">{m.ingredientName}</p>
                  <p className="text-neutral-500 mt-0.5">
                    {m.type} · {m.notes || '-'} · {formatJakartaDateTime(m.createdAt)}
                  </p>
                </div>
                <span
                  className={`font-bold tabular-nums ${
                    m.quantityDelta >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                  }`}
                >
                  {m.quantityDelta >= 0 ? '+' : ''}
                  {Math.round(m.quantityDelta).toLocaleString('id-ID')} {m.unit}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: SUPPLIERS */}
      {tab === 'suppliers' && (
        <div className="space-y-4">
          {canManageStock && !isDemoMode && (
            <form
              onSubmit={(e) => void handleAddSupplier(e)}
              className="rounded-2xl bg-white border border-neutral-200 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5"
            >
              <input
                type="text"
                required
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                placeholder="Nama Supplier"
                className="min-h-[42px] rounded-xl border border-neutral-200 px-3 text-xs"
              />
              <input
                type="text"
                value={supContact}
                onChange={(e) => setSupContact(e.target.value)}
                placeholder="Nama Kontak PIC"
                className="min-h-[42px] rounded-xl border border-neutral-200 px-3 text-xs"
              />
              <input
                type="text"
                value={supPhone}
                onChange={(e) => setSupPhone(e.target.value)}
                placeholder="No. Telepon / WA"
                className="min-h-[42px] rounded-xl border border-neutral-200 px-3 text-xs"
              />
              <button
                type="submit"
                disabled={saving}
                className="min-h-[42px] rounded-xl bg-[#EE4D2D] text-white text-xs font-semibold hover:bg-[#d94124]"
              >
                + Tambah Supplier
              </button>
            </form>
          )}
          <div className="rounded-2xl bg-white border border-neutral-200 divide-y divide-neutral-100">
            {suppliers.map((s) => (
              <div key={s.id} className="p-4 flex items-center justify-between text-xs">
                <div>
                  <p className="text-sm font-semibold text-[#222222]">{s.name}</p>
                  <p className="text-neutral-500 mt-0.5">
                    PIC: {s.contactPerson || '-'} · Telp: {s.phone || '-'}
                  </p>
                </div>
                <span className="font-semibold text-[#16A34A]">{s.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: PURCHASE ORDERS */}
      {tab === 'po' && (
        <div className="space-y-3">
          {canManageStock && !isDemoMode && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setPoSupplierId(suppliers[0]?.id || '');
                  setPoIngredientId(ingredients[0]?.id || '');
                  setShowPoModal(true);
                }}
                disabled={suppliers.length === 0 || ingredients.length === 0}
                className="min-h-[42px] px-4 rounded-xl bg-[#EE4D2D] text-white text-xs font-semibold hover:bg-[#d94124] inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>Buat Purchase Order</span>
              </button>
            </div>
          )}

          <div className="rounded-2xl bg-white border border-neutral-200 divide-y divide-neutral-100">
            {purchaseOrders.length === 0 ? (
              <p className="p-10 text-center text-sm text-neutral-500">
                Belum ada Purchase Order pembelian bahan.
              </p>
            ) : (
              purchaseOrders.map((po) => (
                <div key={po.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="text-sm font-bold text-[#222222] font-mono-num">
                      {po.poNumber} · <span className="font-sans">{po.supplierName}</span>
                    </p>
                    <p className="text-neutral-500 mt-0.5">
                      {po.items.map((it) => `${it.quantity} ${it.purchaseUnit} ${it.ingredientName}`).join(', ')}
                    </p>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <p className="font-bold text-[#222222] tabular-nums">{formatIDR(po.totalAmount)}</p>
                    {po.status === 'ORDERED' && canManageStock ? (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleReceivePO(po.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#16A34A] text-white text-[11px] font-semibold hover:bg-emerald-700"
                      >
                        Terima Barang
                      </button>
                    ) : (
                      <p className="font-semibold text-[#16A34A]">{po.status}</p>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Adjust Stock Modal */}
      {adjustItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={(e) => void handleAdjustStock(e)}
            className="w-full max-w-sm rounded-2xl bg-white p-5 space-y-3 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#222222]">{adjustItem.ingredientName}</h3>
              <button
                type="button"
                onClick={() => setAdjustItem(null)}
                className="p-1.5 text-neutral-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-neutral-500">
              Stok Saat Ini: <strong>{Math.round(adjustItem.currentStock)} {adjustItem.baseUnit}</strong>
            </p>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Jenis Mutasi</label>
              <select
                value={adjustType}
                onChange={(e) => setAdjustType(e.target.value as 'IN' | 'OPNAME' | 'WASTE')}
                className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm bg-white"
              >
                <option value="IN">Stok Masuk (+)</option>
                <option value="OPNAME">Stok Opname (Set Nilai Aktual)</option>
                <option value="WASTE">Waste / Rusak (-)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                Jumlah ({adjustItem.baseUnit})
              </label>
              <input
                type="number"
                min={0}
                step="0.1"
                required
                value={adjustQty}
                onChange={(e) => setAdjustQty(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm font-bold tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Catatan</label>
              <input
                type="text"
                value={adjustNotes}
                onChange={(e) => setAdjustNotes(e.target.value)}
                placeholder="Alasan penyesuaian"
                className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[44px] rounded-xl bg-[#EE4D2D] text-white text-sm font-bold hover:bg-[#d94124]"
            >
              {saving ? 'Menyimpan...' : 'Simpan Mutasi Stok'}
            </button>
          </form>
        </div>
      )}

      {/* PO Modal */}
      {showPoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={(e) => void handleCreatePO(e)}
            className="w-full max-w-sm rounded-2xl bg-white p-5 space-y-3 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#222222]">Buat Purchase Order</h3>
              <button
                type="button"
                onClick={() => setShowPoModal(false)}
                className="p-1.5 text-neutral-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Supplier</label>
              <select
                value={poSupplierId}
                onChange={(e) => setPoSupplierId(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm bg-white"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Bahan Baku</label>
              <select
                value={poIngredientId}
                onChange={(e) => setPoIngredientId(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm bg-white"
              >
                {ingredients.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} ({formatIDR(i.currentCost)} / {i.purchaseUnit})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                Jumlah Satuan Beli
              </label>
              <input
                type="number"
                min={1}
                required
                value={poQty}
                onChange={(e) => setPoQty(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm font-bold tabular-nums"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[44px] rounded-xl bg-[#EE4D2D] text-white text-sm font-bold hover:bg-[#d94124]"
            >
              {saving ? 'Menyimpan...' : 'Terbitkan PO'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
