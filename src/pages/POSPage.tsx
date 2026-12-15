import React, { useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  QrCode,
  Receipt,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Split,
  Trash2,
  Truck,
  User,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import {
  CartItem,
  Order,
  OrderType,
  PaymentEntry,
  PaymentMethod,
  Product,
  ProductVariant,
  SinglePaymentMethod,
} from '../types';
import { formatIDR, makeId } from '../lib/format';
import { seedJemberUmkmMenu } from '../lib/sampleData';
import { ProductArtwork } from '../components/ProductArtwork';

const PAYMENT_OPTIONS: { id: PaymentMethod; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'CASH', label: 'Tunai', icon: Banknote },
  { id: 'QRIS', label: 'QRIS', icon: QrCode },
  { id: 'DEBIT_CARD', label: 'Kartu Debit', icon: CreditCard },
  { id: 'CREDIT_CARD', label: 'Kartu Kredit', icon: CreditCard },
  { id: 'BANK_TRANSFER', label: 'Transfer Bank', icon: Wallet },
  { id: 'EWALLET', label: 'E-Wallet', icon: Smartphone },
  { id: 'SPLIT', label: 'Split Payment', icon: Split },
];

const SINGLE_PAYMENT_LABELS: Record<SinglePaymentMethod, string> = {
  CASH: 'Tunai',
  QRIS: 'QRIS',
  DEBIT_CARD: 'Kartu Debit',
  CREDIT_CARD: 'Kartu Kredit',
  BANK_TRANSFER: 'Transfer Bank',
  EWALLET: 'E-Wallet',
};

export const POSPage: React.FC = () => {
  const {
    activeStore,
    userProfile,
    categories,
    products,
    tables,
    customers,
    activeCashSession,
    cart,
    setCart,
    clearCart,
    isDemoMode,
    setDemoOrders,
    setDemoTables,
    setDemoCashSessions,
    recipes,
    setDemoInventory,
    refreshStoreData,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('ALL');
  const [customizingProduct, setCustomizingProduct] = useState<Product | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | undefined>(undefined);
  const [selectedModifiers, setSelectedModifiers] = useState<
    { groupId: string; optionId: string; name: string; priceDelta: number }[]
  >([]);
  const [itemNotes, setItemNotes] = useState('');
  const [itemQty, setItemQty] = useState(1);

  // Order metadata
  const [orderType, setOrderType] = useState<OrderType>('TAKEAWAY');
  const [markAsServed, setMarkAsServed] = useState(true);
  const [showOrderOptions, setShowOrderOptions] = useState(false);
  const [selectedTableId, setSelectedTableId] = useState<string>('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [discountInput, setDiscountInput] = useState('0');
  const [addedToast, setAddedToast] = useState<string | null>(null);
  const toastTimerRef = React.useRef<number | null>(null);

  // Checkout & Shift UI
  const [showCheckoutSheet, setShowCheckoutSheet] = useState(false);
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [openingCashInput, setOpeningCashInput] = useState('300000');
  const [closingCashInput, setClosingCashInput] = useState('');
  const [shiftLoading, setShiftLoading] = useState(false);

  // Payment State
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [cashTenderedInput, setCashTenderedInput] = useState('');
  const [splitEntries, setSplitEntries] = useState<PaymentEntry[]>([
    { method: 'CASH', amount: 0 },
    { method: 'QRIS', amount: 0 },
  ]);
  const [checkoutSubmitting, setCheckoutSubmitting] = useState(false);
  const [seedingSnacks, setSeedingSnacks] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [receiptData, setReceiptData] = useState<{
    orderNumber: string;
    subtotal: number;
    discountAmount: number;
    serviceChargeAmount: number;
    taxAmount: number;
    grandTotal: number;
    amountTendered: number;
    changeAmount: number;
    paymentMethod: PaymentMethod;
    customerName: string;
    orderType: OrderType;
    tableNumber?: string;
    items: CartItem[];
  } | null>(null);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (p.status !== 'ACTIVE') return false;
      if (selectedCategoryId !== 'ALL' && p.categoryId !== selectedCategoryId) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q)
      );
    });
  }, [products, searchQuery, selectedCategoryId]);

  const openCustomizeModal = (product: Product) => {
    setCustomizingProduct(product);
    setSelectedVariant(product.variants?.[0]);
    setSelectedModifiers([]);
    setItemNotes('');
    setItemQty(1);
  };

  const quickAddToCart = (product: Product) => {
    const defaultVariant = product.variants?.[0];
    addCartItem(product, 1, defaultVariant, [], '');
  };

  const showAddFeedback = (productName: string, qty: number) => {
    setAddedToast(`+${qty} ${productName} masuk keranjang`);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setAddedToast(null);
    }, 1500);
  };

  const addCartItem = (
    product: Product,
    quantity: number,
    variant: ProductVariant | undefined,
    modifiers: { groupId: string; optionId: string; name: string; priceDelta: number }[],
    notes: string
  ) => {
    const modKey = modifiers
      .map((m) => `${m.groupId}:${m.optionId}`)
      .sort()
      .join('|');
    const cartKey = `${product.id}__${variant?.id || 'none'}__${modKey}__${notes.trim()}`;

    setCart((prev) => {
      const idx = prev.findIndex((c) => c.cartKey === cartKey);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + quantity };
        return next;
      }
      return [
        ...prev,
        {
          cartKey,
          product,
          quantity,
          variant,
          modifiers,
          notes: notes.trim() || undefined,
        },
      ];
    });
    showAddFeedback(product.name, quantity);
  };

  const updateCartQty = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.cartKey === cartKey ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const removeCartItem = (cartKey: string) => {
    setCart((prev) => prev.filter((c) => c.cartKey !== cartKey));
  };

  const calcItemUnitPrice = (c: CartItem) => {
    const varDelta = c.variant?.priceDelta || 0;
    const modDelta = c.modifiers.reduce((s, m) => s + m.priceDelta, 0);
    return Math.max(0, c.product.price + varDelta + modDelta);
  };

  const cartItemCount = cart.reduce((s, c) => s + c.quantity, 0);
  const subtotal = cart.reduce((s, c) => s + calcItemUnitPrice(c) * c.quantity, 0);
  const discountAmount = Math.min(subtotal, Math.max(0, Math.round(Number(discountInput || 0))));
  const afterDiscount = Math.max(0, subtotal - discountAmount);
  const serviceChargeAmount = 0;
  const taxAmount = 0;
  const grandTotal = afterDiscount;

  const cartQtyByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of cart) {
      map.set(c.product.id, (map.get(c.product.id) || 0) + c.quantity);
    }
    return map;
  }, [cart]);

  const simpleCartItemByProduct = useMemo(() => {
    const map = new Map<string, CartItem>();
    for (const c of cart) {
      if (c.modifiers.length === 0 && !c.notes) {
        map.set(c.product.id, c);
      }
    }
    return map;
  }, [cart]);

  const quickCashOptions = useMemo(() => {
    const candidates = [grandTotal, 10000, 20000, 50000, 100000, 150000, 200000];
    const filtered = candidates.filter((amt) => amt === grandTotal || amt > grandTotal);
    return Array.from(new Set(filtered)).slice(0, 5);
  }, [grandTotal]);

  const cashTendered = Math.max(0, Math.round(Number(cashTenderedInput || 0)));
  const cashChange = paymentMethod === 'CASH' ? Math.max(0, cashTendered - grandTotal) : 0;
  const splitSum = splitEntries.reduce((s, e) => s + Math.max(0, Math.round(e.amount || 0)), 0);

  const toggleModifierOption = (
    groupId: string,
    multiSelect: boolean,
    option: { id: string; name: string; priceDelta: number }
  ) => {
    setSelectedModifiers((prev) => {
      const exists = prev.some((m) => m.groupId === groupId && m.optionId === option.id);
      if (exists) {
        return prev.filter((m) => !(m.groupId === groupId && m.optionId === option.id));
      }
      const base = multiSelect ? prev : prev.filter((m) => m.groupId !== groupId);
      return [
        ...base,
        { groupId, optionId: option.id, name: option.name, priceDelta: option.priceDelta },
      ];
    });
  };

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    const openingCash = Math.max(0, Math.round(Number(openingCashInput || 0)));
    if (isDemoMode) {
      setDemoCashSessions((prev) => [
        ...prev,
        {
          id: makeId('shift'),
          organizationId: 'demo_org',
          storeId: 'demo_store_jkt',
          cashierUid: userProfile?.uid || 'demo_owner',
          cashierName: userProfile?.name || 'Kasir Demo',
          openingCash,
          expectedCash: openingCash,
          status: 'OPEN',
          openedAt: new Date(),
        },
      ]);
      setShowShiftModal(false);
      return;
    }

    if (!userProfile || !activeStore) return;
    setShiftLoading(true);
    try {
      await addDoc(collection(db, 'cash_sessions'), {
        organizationId: userProfile.organizationId,
        storeId: activeStore.id,
        cashierUid: userProfile.uid,
        cashierName: userProfile.name,
        openingCash,
        expectedCash: openingCash,
        status: 'OPEN',
        openedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowShiftModal(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'cash_sessions');
    } finally {
      setShiftLoading(false);
    }
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCashSession) return;
    const closingCash = Math.max(0, Math.round(Number(closingCashInput || activeCashSession.expectedCash)));
    if (isDemoMode) {
      setDemoCashSessions((prev) =>
        prev.map((s) =>
          s.id === activeCashSession.id
            ? { ...s, status: 'CLOSED', closingCash, closedAt: new Date() }
            : s
        )
      );
      setShowShiftModal(false);
      return;
    }

    setShiftLoading(true);
    try {
      await updateDoc(doc(db, 'cash_sessions', activeCashSession.id), {
        closingCash,
        status: 'CLOSED',
        closedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowShiftModal(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `cash_sessions/${activeCashSession.id}`);
    } finally {
      setShiftLoading(false);
    }
  };

  const handleCheckout = async () => {
    setCheckoutError('');
    if (cart.length === 0) {
      setCheckoutError('Keranjang pesanan masih kosong.');
      return;
    }
    if (orderType === 'DINE_IN' && !selectedTableId) {
      setCheckoutError('Pilih meja terlebih dahulu untuk pesanan Dine-in.');
      return;
    }

    let paymentEntries: PaymentEntry[] = [];
    if (paymentMethod === 'CASH') {
      const tender = cashTenderedInput.trim() === '' ? grandTotal : cashTendered;
      if (tender < grandTotal) {
        setCheckoutError('Nominal uang tunai kurang dari total tagihan.');
        return;
      }
      paymentEntries = [{ method: 'CASH', amount: tender }];
    } else if (paymentMethod === 'SPLIT') {
      const valid = splitEntries.filter((e) => e.amount > 0);
      const sum = valid.reduce((s, e) => s + Math.round(e.amount), 0);
      if (valid.length < 2 || sum !== grandTotal) {
        setCheckoutError(
          `Total split payment (${formatIDR(sum)}) harus sama persis dengan ${formatIDR(grandTotal)}.`
        );
        return;
      }
      paymentEntries = valid.map((e) => ({ method: e.method, amount: Math.round(e.amount) }));
    } else {
      paymentEntries = [{ method: paymentMethod, amount: grandTotal }];
    }

    const selectedTable = tables.find((t) => t.id === selectedTableId);
    const resolvedCustomerName =
      customerName.trim() ||
      customers.find((c) => c.id === selectedCustomerId)?.name ||
      (orderType === 'DINE_IN' ? selectedTable?.number || 'Meja' : 'Tamu');

    if (isDemoMode) {
      const orderId = makeId('ord');
      const orderNumber = `RH-DEMO-${Math.floor(1000 + Math.random() * 9000)}`;
      const cartSnapshot = [...cart];
      const sessionId = activeCashSession?.id || makeId('shift');
      const newOrder: Order = {
        id: orderId,
        organizationId: 'demo_org',
        storeId: 'demo_store_jkt',
        orderNumber,
        orderType,
        tableId: orderType === 'DINE_IN' ? selectedTableId : undefined,
        tableNumber: orderType === 'DINE_IN' ? selectedTable?.number : undefined,
        customerName: resolvedCustomerName,
        deliveryAddress: orderType === 'DELIVERY' ? deliveryAddress : undefined,
        deliveryNotes: orderType === 'DELIVERY' ? deliveryNotes : undefined,
        items: cartSnapshot.map((c) => {
          const unitPrice = calcItemUnitPrice(c);
          return {
            productId: c.product.id,
            productName: c.product.name,
            sku: c.product.sku,
            quantity: c.quantity,
            basePrice: c.product.price,
            variantId: c.variant?.id,
            variantName: c.variant?.name,
            variantPriceDelta: c.variant?.priceDelta || 0,
            modifiers: c.modifiers,
            unitPrice,
            lineTotal: unitPrice * c.quantity,
            recipeCostSnapshot: c.product.recipeCost || 0,
            notes: c.notes,
          };
        }),
        subtotal,
        discountAmount,
        serviceChargeAmount,
        taxAmount,
        grandTotal,
        totalCostSnapshot: cartSnapshot.reduce(
          (s, c) => s + (c.product.recipeCost || 0) * c.quantity,
          0
        ),
        orderNotes,
        kitchenStatus: markAsServed ? 'SERVED' : 'PENDING',
        paymentStatus: 'PAID',
        cashSessionId: sessionId,
        cashierUid: userProfile?.uid || 'demo_owner',
        cashierName: userProfile?.name || 'Kasir Demo',
        createdAt: new Date(),
      };
      setDemoOrders((prev) => [newOrder, ...prev]);
      if (orderType === 'DINE_IN' && selectedTableId) {
        setDemoTables((prev) =>
          prev.map((t) =>
            t.id === selectedTableId ? { ...t, status: 'OCCUPIED', currentOrderId: orderId } : t
          )
        );
      }
      const cashReceived = paymentEntries
        .filter((e) => e.method === 'CASH')
        .reduce((s, e) => s + e.amount, 0);
      const tenderSum = paymentEntries.reduce((s, e) => s + e.amount, 0);
      const change = paymentMethod === 'CASH' ? Math.max(0, tenderSum - grandTotal) : 0;
      const netCash = Math.max(0, cashReceived - change);
      if (!activeCashSession) {
        setDemoCashSessions((prev) => [
          ...prev,
          {
            id: sessionId,
            organizationId: 'demo_org',
            storeId: 'demo_store_jkt',
            cashierUid: userProfile?.uid || 'demo_owner',
            cashierName: userProfile?.name || 'Kasir Demo',
            openingCash: 0,
            expectedCash: netCash,
            status: 'OPEN',
            openedAt: new Date(),
          },
        ]);
      } else if (netCash > 0) {
        setDemoCashSessions((prev) =>
          prev.map((s) =>
            s.id === activeCashSession.id ? { ...s, expectedCash: s.expectedCash + netCash } : s
          )
        );
      }
      // Deduct demo inventory via active BOM
      for (const c of cartSnapshot) {
        const r = recipes.find((rcp) => rcp.productId === c.product.id && rcp.isActive);
        if (!r) continue;
        setDemoInventory((prev) =>
          prev.map((inv) => {
            const match = r.items.find((ri) => ri.ingredientId === inv.ingredientId);
            return match
              ? { ...inv, currentStock: inv.currentStock - match.quantity * c.quantity }
              : inv;
          })
        );
      }

      setReceiptData({
        orderNumber,
        subtotal,
        discountAmount,
        serviceChargeAmount,
        taxAmount,
        grandTotal,
        amountTendered: tenderSum,
        changeAmount: change,
        paymentMethod,
        customerName: resolvedCustomerName,
        orderType,
        tableNumber: selectedTable?.number,
        items: cartSnapshot,
      });
      clearCart();
      setShowCheckoutSheet(false);
      setDiscountInput('0');
      setCashTenderedInput('');
      return;
    }

    // Server-authoritative Firebase checkout
    setCheckoutSubmitting(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Sesi autentikasi berakhir. Silakan masuk ulang.');

      const cartSnapshot = [...cart];
      const res = await fetch('/api/orders/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          storeId: activeStore?.id,
          cashSessionId: activeCashSession?.id || undefined,
          orderType,
          markAsServed,
          tableId: orderType === 'DINE_IN' ? selectedTableId : undefined,
          customerId: selectedCustomerId || undefined,
          customerName: resolvedCustomerName,
          deliveryAddress: orderType === 'DELIVERY' ? deliveryAddress : undefined,
          deliveryNotes: orderType === 'DELIVERY' ? deliveryNotes : undefined,
          orderNotes: orderNotes.trim() || undefined,
          discountAmount,
          paymentMethod,
          paymentEntries,
          items: cartSnapshot.map((c) => ({
            productId: c.product.id,
            quantity: c.quantity,
            variantId: c.variant?.id,
            modifiers: c.modifiers.map((m) => ({ groupId: m.groupId, optionId: m.optionId })),
            notes: c.notes,
          })),
        }),
      });

      const payload = (await res.json()) as {
        error?: string;
        orderNumber?: string;
        subtotal?: number;
        discountAmount?: number;
        serviceChargeAmount?: number;
        taxAmount?: number;
        grandTotal?: number;
        amountTendered?: number;
        changeAmount?: number;
      };
      if (!res.ok) {
        throw new Error(payload.error || 'Gagal memproses transaksi di server.');
      }

      setReceiptData({
        orderNumber: payload.orderNumber || '-',
        subtotal: payload.subtotal ?? subtotal,
        discountAmount: payload.discountAmount ?? discountAmount,
        serviceChargeAmount: payload.serviceChargeAmount ?? serviceChargeAmount,
        taxAmount: payload.taxAmount ?? taxAmount,
        grandTotal: payload.grandTotal ?? grandTotal,
        amountTendered: payload.amountTendered ?? grandTotal,
        changeAmount: payload.changeAmount ?? 0,
        paymentMethod,
        customerName: resolvedCustomerName,
        orderType,
        tableNumber: selectedTable?.number,
        items: cartSnapshot,
      });
      clearCart();
      setShowCheckoutSheet(false);
      setDiscountInput('0');
      setCashTenderedInput('');
      void refreshStoreData();
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Transaksi gagal.');
    } finally {
      setCheckoutSubmitting(false);
    }
  };

  const renderCartContent = (inModal = false) => {
    const showDetails = orderType !== 'TAKEAWAY' || showOrderOptions;
    return (
      <div className="flex flex-col h-full">
        {/* Order Type Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-neutral-100 rounded-xl mb-2.5">
          {(
            [
              { id: 'TAKEAWAY', label: 'Langsung', icon: ShoppingBag },
              { id: 'DINE_IN', label: 'Makan Sini', icon: Utensils },
              { id: 'DELIVERY', label: 'Antar', icon: Truck },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = orderType === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setOrderType(t.id);
                  setMarkAsServed(t.id === 'TAKEAWAY');
                }}
                className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
                  active ? 'bg-white text-[#EE4D2D] shadow-sm' : 'text-neutral-600 hover:text-[#18181B]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Compact toggle for optional buyer/discount info when TAKEAWAY */}
        {orderType === 'TAKEAWAY' && (
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowOrderOptions((v) => !v)}
              className="text-xs font-semibold text-neutral-600 hover:text-[#EE4D2D] inline-flex items-center gap-1.5 py-1"
            >
              <User className="w-3.5 h-3.5 text-[#EE4D2D]" />
              <span>
                {showOrderOptions
                  ? 'Sembunyikan Info Pembeli & Diskon'
                  : customerName || discountAmount > 0
                    ? `${customerName || 'Tamu'}${discountAmount > 0 ? ` · Diskon ${formatIDR(discountAmount)}` : ''}`
                    : '+ Tambah Nama Pembeli / Diskon'}
              </span>
            </button>
          </div>
        )}

        {/* Order Metadata by Type */}
        {showDetails && (
          <div className="space-y-2.5 mb-3 pb-3 border-b border-neutral-100">
            {orderType === 'DINE_IN' && (
              <div>
                <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                  Pilih Meja
                </label>
                {tables.length === 0 ? (
                  <p className="text-xs text-amber-700 bg-amber-50 rounded-xl px-3 py-2">
                    Belum ada meja terdaftar. Tambahkan meja di Pengaturan Toko.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {tables.map((tbl) => {
                      const selected = selectedTableId === tbl.id;
                      const occupied = tbl.status === 'OCCUPIED';
                      return (
                        <button
                          key={tbl.id}
                          type="button"
                          onClick={() => setSelectedTableId(tbl.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                            selected
                              ? 'bg-[#EE4D2D] text-white border-[#EE4D2D]'
                              : occupied
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-white text-[#18181B] border-neutral-200 hover:border-[#EE4D2D]'
                          }`}
                        >
                          {tbl.number} · {occupied ? 'Terisi' : 'Kosong'}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                  Pelanggan Terdaftar
                </label>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => {
                    const cid = e.target.value;
                    setSelectedCustomerId(cid);
                    const c = customers.find((x) => x.id === cid);
                    if (c) {
                      setCustomerName(c.name);
                      if (c.address && orderType === 'DELIVERY') setDeliveryAddress(c.address);
                    }
                  }}
                  className="w-full min-h-[38px] rounded-xl border border-neutral-200 px-2.5 text-xs bg-white focus:outline-none focus:border-[#EE4D2D]"
                >
                  <option value="">Tamu / Walk-in</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.phone ? `(${c.phone})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                  Nama Pembeli
                </label>
                <div className="relative">
                  <User className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Opsional"
                    className="w-full min-h-[38px] rounded-xl border border-neutral-200 pl-8 pr-2.5 text-xs focus:outline-none focus:border-[#EE4D2D]"
                  />
                </div>
              </div>
            </div>

            {orderType === 'DELIVERY' && (
              <div className="space-y-2">
                <input
                  type="text"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Alamat pengiriman lengkap"
                  className="w-full min-h-[38px] rounded-xl border border-neutral-200 px-3 text-xs focus:outline-none focus:border-[#EE4D2D]"
                />
                <input
                  type="text"
                  value={deliveryNotes}
                  onChange={(e) => setDeliveryNotes(e.target.value)}
                  placeholder="Catatan kurir (patokan / penerima)"
                  className="w-full min-h-[38px] rounded-xl border border-neutral-200 px-3 text-xs focus:outline-none focus:border-[#EE4D2D]"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-neutral-500 mb-0.5">Diskon (Rp)</label>
                <input
                  type="number"
                  min={0}
                  max={subtotal}
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  className="w-full min-h-[38px] rounded-xl border border-neutral-200 px-2.5 text-xs tabular-nums focus:outline-none focus:border-[#EE4D2D]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-neutral-500 mb-0.5">Catatan Order</label>
                <input
                  type="text"
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="Misal: Pisah saus"
                  className="w-full min-h-[38px] rounded-xl border border-neutral-200 px-2.5 text-xs focus:outline-none focus:border-[#EE4D2D]"
                />
              </div>
            </div>
          </div>
        )}

        {/* Cart Items */}
        <div className={`flex-1 overflow-y-auto space-y-2 ${inModal ? 'max-h-[34vh]' : ''}`}>
          {cart.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-neutral-100 text-neutral-400 flex items-center justify-center">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <p className="text-xs font-medium text-neutral-500">
                Ketuk menu makanan untuk mulai mencatat pesanan pembeli.
              </p>
            </div>
          ) : (
            cart.map((c) => {
              const unitPrice = calcItemUnitPrice(c);
              return (
                <div
                  key={c.cartKey}
                  className="rounded-xl border border-neutral-200/70 bg-neutral-50/70 p-2.5 flex items-center gap-2.5"
                >
                  <div className="w-11 h-11 rounded-lg overflow-hidden bg-white border border-neutral-200/70 shrink-0">
                    <ProductArtwork
                      src={c.product.imageUrl}
                      alt={c.product.name}
                      categoryName={c.product.categoryName}
                      className="w-full h-full"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#18181B] truncate">{c.product.name}</p>
                    {(c.variant?.name || c.modifiers.length > 0) && (
                      <p className="text-[11px] text-neutral-500 truncate">
                        {[c.variant?.name, ...c.modifiers.map((m) => m.name)]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                    {c.notes && (
                      <p className="text-[11px] text-[#EE4D2D] truncate italic">"{c.notes}"</p>
                    )}
                    <p className="text-xs font-bold text-[#EE4D2D] tabular-nums mt-0.5">
                      {formatIDR(unitPrice * c.quantity)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateCartQty(c.cartKey, -1)}
                      className="w-8 h-8 rounded-lg border border-neutral-200 bg-white flex items-center justify-center text-neutral-700 hover:bg-neutral-100 active:scale-95 transition"
                      aria-label="Kurangi jumlah"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center text-xs font-bold tabular-nums">{c.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateCartQty(c.cartKey, 1)}
                      className="w-8 h-8 rounded-lg border border-neutral-200 bg-white flex items-center justify-center text-neutral-700 hover:bg-neutral-100 active:scale-95 transition"
                      aria-label="Tambah jumlah"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeCartItem(c.cartKey)}
                      className="w-8 h-8 rounded-lg text-neutral-400 hover:text-[#DC2626] flex items-center justify-center transition"
                      aria-label="Hapus item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Totals & Instant Served Option */}
        {cart.length > 0 && (
          <div className="mt-3 pt-3 border-t border-neutral-200/80 space-y-2.5">
            <label className="flex items-center gap-2 rounded-xl bg-emerald-50/70 border border-emerald-200/80 px-3 py-2 cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={markAsServed}
                onChange={(e) => setMarkAsServed(e.target.checked)}
                className="h-4 w-4 accent-[#16A34A]"
              />
              <span className="font-medium text-emerald-950">
                Langsung Selesai (Kemasan Siap Jual)
              </span>
            </label>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-neutral-600">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatIDR(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-[#16A34A]">
                  <span>Diskon</span>
                  <span className="tabular-nums">-{formatIDR(discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-extrabold text-[#18181B] pt-1.5 border-t border-neutral-100">
                <span>Total Tagihan</span>
                <span className="text-[#EE4D2D] tabular-nums">{formatIDR(grandTotal)}</span>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col lg:flex-row gap-4 pb-24 lg:pb-4">
      {/* Subtle Non-blocking Add Toast */}
      {addedToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 pointer-events-none">
          <div className="rounded-full bg-[#18181B] text-white px-4 py-2 text-xs font-semibold shadow-lg flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
            <span>{addedToast}</span>
          </div>
        </div>
      )}

      {/* Left: Catalog & Search */}
      <div className="flex-1 min-w-0 space-y-3.5">
        {/* Top Search + Shift Control */}
        <div className="rounded-2xl bg-white border border-neutral-200/80 p-3 flex flex-wrap items-center gap-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama menu, SKU, atau barcode..."
              className="w-full min-h-[44px] rounded-xl bg-neutral-100/80 pl-10 pr-9 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#EE4D2D]/25 transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-neutral-400 hover:text-neutral-700"
                aria-label="Hapus pencarian"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setClosingCashInput(String(activeCashSession?.expectedCash || 0));
              setShowShiftModal(true);
            }}
            className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold border transition whitespace-nowrap shrink-0 ${
              activeCashSession
                ? 'border-emerald-200 bg-emerald-50 text-[#16A34A]'
                : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-[#EE4D2D]'
            }`}
          >
            {activeCashSession
              ? `Shift Aktif · ${formatIDR(activeCashSession.expectedCash)}`
              : 'Shift Otomatis (Atur Modal)'}
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setSelectedCategoryId('ALL')}
            className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition active:scale-[0.98] ${
              selectedCategoryId === 'ALL'
                ? 'bg-[#EE4D2D] text-white shadow-sm shadow-[#EE4D2D]/20'
                : 'bg-white text-neutral-700 border border-neutral-200 hover:border-[#EE4D2D]'
            }`}
          >
            Semua Menu
          </button>
          {categories
            .filter((c) => c.status === 'ACTIVE')
            .map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition active:scale-[0.98] ${
                  selectedCategoryId === cat.id
                    ? 'bg-[#EE4D2D] text-white shadow-sm shadow-[#EE4D2D]/20'
                    : 'bg-white text-neutral-700 border border-neutral-200 hover:border-[#EE4D2D]'
                }`}
              >
                {cat.name}
              </button>
            ))}
        </div>

        {!isDemoMode &&
          activeStore &&
          userProfile &&
          !products.some((p) => p.sku.startsWith('USS-')) && (
            <div className="rounded-2xl bg-orange-50/80 border border-orange-200/80 p-3.5 flex flex-wrap items-center justify-between gap-2.5">
              <div className="text-xs">
                <p className="font-bold text-[#18181B] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#EE4D2D]" />
                  <span>Paket Menu Olahan Usus &amp; Jajanan Gen Z (Harga Jember) Siap Ditambahkan</span>
                </p>
                <p className="text-neutral-600 mt-0.5">
                  Usus Pedas, Usus Krispi, Cireng, Mi Lidi, Basreng &amp; Makaroni (Rp 6rb–18rb).
                </p>
              </div>
              <button
                type="button"
                disabled={seedingSnacks}
                onClick={async () => {
                  setSeedingSnacks(true);
                  try {
                    await seedJemberUmkmMenu(db, userProfile.organizationId, activeStore.id);
                    await refreshStoreData();
                  } finally {
                    setSeedingSnacks(false);
                  }
                }}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#EE4D2D] text-white text-xs font-semibold hover:bg-[#d94124] disabled:opacity-60 whitespace-nowrap"
              >
                {seedingSnacks ? 'Menambahkan...' : '+ Tambahkan 11 Menu'}
              </button>
            </div>
          )}

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="rounded-2xl bg-white border border-neutral-200/80 p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-[#18181B]">Menu tidak ditemukan</p>
            <p className="text-xs text-neutral-500">
              Coba kata kunci lain atau pilih kategori Semua Menu.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredProducts.map((product) => {
              const hasOptions =
                (product.variants?.length || 0) > 1 ||
                (product.modifierGroups?.length || 0) > 0;
              const inCartQty = cartQtyByProduct.get(product.id) || 0;
              const simpleCartItem = !hasOptions ? simpleCartItemByProduct.get(product.id) : undefined;

              return (
                <div
                  key={product.id}
                  className={`group rounded-2xl bg-white border overflow-hidden flex flex-col transition duration-150 shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${
                    inCartQty > 0
                      ? 'border-[#EE4D2D]/70 ring-1 ring-[#EE4D2D]/15'
                      : 'border-neutral-200/80 hover:border-[#EE4D2D]/50 hover:shadow-sm'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (hasOptions) {
                        openCustomizeModal(product);
                      } else {
                        quickAddToCart(product);
                      }
                    }}
                    className="text-left flex-1 flex flex-col"
                  >
                    <div className="relative aspect-[4/3] w-full bg-neutral-100 overflow-hidden">
                      <ProductArtwork
                        src={product.imageUrl}
                        alt={product.name}
                        categoryName={product.categoryName}
                        className="w-full h-full transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                      {inCartQty > 0 && (
                        <span className="absolute top-2 right-2 min-w-[24px] h-6 px-1.5 rounded-full bg-[#EE4D2D] text-white text-xs font-bold flex items-center justify-center shadow-md tabular-nums">
                          {inCartQty}
                        </span>
                      )}
                    </div>
                    <div className="p-3 pb-2 flex-1 flex flex-col justify-between">
                      <div>
                        <p className="text-[11px] text-neutral-500 truncate">
                          {product.categoryName}
                        </p>
                        <h3 className="mt-0.5 text-sm font-bold text-[#18181B] line-clamp-2 leading-snug">
                          {product.name}
                        </h3>
                      </div>
                      <p className="mt-2 text-sm font-extrabold text-[#EE4D2D] tabular-nums">
                        {formatIDR(product.price)}
                      </p>
                    </div>
                  </button>

                  <div className="px-3 pb-3">
                    {simpleCartItem ? (
                      <div className="flex items-center justify-between gap-1 rounded-xl bg-orange-50/90 border border-orange-200/80 p-1">
                        <button
                          type="button"
                          onClick={() => updateCartQty(simpleCartItem.cartKey, -1)}
                          className="w-9 h-8 rounded-lg bg-white text-[#EE4D2D] flex items-center justify-center shadow-xs hover:bg-neutral-50 active:scale-95 transition"
                          aria-label={`Kurangi ${product.name}`}
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="text-xs font-extrabold text-[#18181B] tabular-nums">
                          {simpleCartItem.quantity} di keranjang
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(simpleCartItem.cartKey, 1)}
                          className="w-9 h-8 rounded-lg bg-[#EE4D2D] text-white flex items-center justify-center hover:bg-[#d94124] active:scale-95 transition"
                          aria-label={`Tambah ${product.name}`}
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          hasOptions ? openCustomizeModal(product) : quickAddToCart(product)
                        }
                        className="w-full min-h-[38px] rounded-xl bg-orange-50 text-[#EE4D2D] text-xs font-bold hover:bg-[#EE4D2D] hover:text-white flex items-center justify-center gap-1.5 transition active:scale-[0.98]"
                      >
                        <Plus className="w-4 h-4" />
                        <span>{hasOptions ? 'Pilih Varian' : 'Tambah'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Desktop Side Cart */}
      <aside className="hidden lg:flex w-[380px] xl:w-[400px] shrink-0 flex-col rounded-2xl bg-white border border-neutral-200/80 p-4 h-[calc(100vh-110px)] sticky top-[76px] shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-[#18181B] flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-[#EE4D2D]" />
            <span>Keranjang ({cartItemCount})</span>
          </h2>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={clearCart}
              className="text-xs font-medium text-neutral-500 hover:text-[#DC2626] transition"
            >
              Kosongkan
            </button>
          )}
        </div>
        <div className="flex-1 min-h-0 flex flex-col">{renderCartContent(false)}</div>
        <button
          type="button"
          disabled={cart.length === 0}
          onClick={() => {
            setCheckoutError('');
            setShowCheckoutSheet(true);
          }}
          className="mt-3 w-full min-h-[48px] rounded-xl bg-[#EE4D2D] text-white text-sm font-bold hover:bg-[#d94124] disabled:opacity-50 shadow-sm shadow-[#EE4D2D]/20 transition active:scale-[0.99]"
        >
          Bayar Sekarang · {formatIDR(grandTotal)}
        </button>
      </aside>

      {/* Mobile Floating Cart Bar */}
      {cartItemCount > 0 && (
        <div className="lg:hidden fixed bottom-[72px] left-3 right-3 z-30">
          <button
            type="button"
            onClick={() => {
              setCheckoutError('');
              setShowCheckoutSheet(true);
            }}
            className="w-full min-h-[54px] rounded-2xl bg-[#EE4D2D] text-white px-4 py-2.5 shadow-lg shadow-[#EE4D2D]/25 flex items-center justify-between active:scale-[0.99] transition"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <div className="text-left">
                <p className="text-xs font-bold">{cartItemCount} Item di Keranjang</p>
                <p className="text-[11px] text-white/90">Ketuk untuk bayar &amp; selesai</p>
              </div>
            </div>
            <span className="text-sm font-extrabold tabular-nums">{formatIDR(grandTotal)}</span>
          </button>
        </div>
      )}

      {/* Product Customization Modal */}
      {customizingProduct && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-5 max-h-[88vh] overflow-y-auto shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-neutral-500">
                  {customizingProduct.categoryName} · {customizingProduct.sku}
                </p>
                <h3 className="text-lg font-bold text-[#222222]">{customizingProduct.name}</h3>
                <p className="text-sm font-bold text-[#EE4D2D] tabular-nums mt-0.5">
                  {formatIDR(customizingProduct.price)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomizingProduct(null)}
                className="p-2 text-neutral-400 hover:text-neutral-700 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {customizingProduct.description && (
              <p className="mt-2 text-xs text-neutral-600">{customizingProduct.description}</p>
            )}

            {customizingProduct.variants?.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-semibold text-[#222222] mb-2">Pilih Varian</p>
                <div className="flex flex-wrap gap-2">
                  {customizingProduct.variants.map((v) => {
                    const active = selectedVariant?.id === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedVariant(v)}
                        className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium border transition ${
                          active
                            ? 'bg-[#EE4D2D] text-white border-[#EE4D2D]'
                            : 'bg-white text-[#222222] border-neutral-200'
                        }`}
                      >
                        {v.name} {v.priceDelta > 0 ? `(+${formatIDR(v.priceDelta)})` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {customizingProduct.modifierGroups?.map((grp) => (
              <div key={grp.id} className="mt-4">
                <p className="text-xs font-semibold text-[#222222] mb-2">
                  {grp.name} {grp.multiSelect ? '(Bisa pilih lebih dari 1)' : ''}
                </p>
                <div className="flex flex-wrap gap-2">
                  {grp.options.map((opt) => {
                    const active = selectedModifiers.some(
                      (m) => m.groupId === grp.id && m.optionId === opt.id
                    );
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleModifierOption(grp.id, grp.multiSelect, opt)}
                        className={`min-h-[40px] px-3 rounded-xl text-xs font-medium border transition ${
                          active
                            ? 'bg-orange-50 text-[#EE4D2D] border-[#EE4D2D]'
                            : 'bg-white text-[#222222] border-neutral-200'
                        }`}
                      >
                        {opt.name} {opt.priceDelta > 0 ? `(+${formatIDR(opt.priceDelta)})` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="mt-4">
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Catatan Khusus Item
              </label>
              <input
                type="text"
                value={itemNotes}
                onChange={(e) => setItemNotes(e.target.value)}
                placeholder="Misal: Es dipisah, tanpa bawang"
                className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm focus:outline-none focus:border-[#EE4D2D]"
              />
            </div>

            <div className="mt-5 flex items-center gap-3">
              <div className="flex items-center border border-neutral-200 rounded-xl">
                <button
                  type="button"
                  onClick={() => setItemQty((q) => Math.max(1, q - 1))}
                  className="w-11 h-11 flex items-center justify-center text-neutral-700"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-8 text-center text-sm font-bold tabular-nums">{itemQty}</span>
                <button
                  type="button"
                  onClick={() => setItemQty((q) => q + 1)}
                  className="w-11 h-11 flex items-center justify-center text-neutral-700"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  addCartItem(
                    customizingProduct,
                    itemQty,
                    selectedVariant,
                    selectedModifiers,
                    itemNotes
                  );
                  setCustomizingProduct(null);
                }}
                className="flex-1 min-h-[46px] rounded-xl bg-[#EE4D2D] text-white text-sm font-bold hover:bg-[#d94124]"
              >
                Tambah ·{' '}
                {formatIDR(
                  (customizingProduct.price +
                    (selectedVariant?.priceDelta || 0) +
                    selectedModifiers.reduce((s, m) => s + m.priceDelta, 0)) *
                    itemQty
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Checkout Bottom Sheet / Modal */}
      {showCheckoutSheet && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
          <div className="w-full max-w-xl rounded-t-3xl sm:rounded-2xl bg-white p-5 max-h-[92vh] overflow-y-auto shadow-xl">
            <div className="w-10 h-1.5 bg-neutral-300 rounded-full mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-[#222222]">Checkout &amp; Pembayaran</h3>
              <button
                type="button"
                onClick={() => setShowCheckoutSheet(false)}
                className="p-2 text-neutral-400 hover:text-neutral-700 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mobile cart & order metadata inside sheet */}
            <div className="lg:hidden mb-4">{renderCartContent(true)}</div>

            {/* Payment Method Picker */}
            <div className="space-y-3">
              <p className="text-xs font-semibold text-[#222222]">Metode Pembayaran</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PAYMENT_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = paymentMethod === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setPaymentMethod(opt.id);
                        if (opt.id === 'CASH' && !cashTenderedInput) {
                          setCashTenderedInput(String(grandTotal));
                        }
                        if (opt.id === 'SPLIT') {
                          const half = Math.floor(grandTotal / 2);
                          setSplitEntries([
                            { method: 'CASH', amount: half },
                            { method: 'QRIS', amount: grandTotal - half },
                          ]);
                        }
                      }}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 transition ${
                        active
                          ? 'bg-orange-50 border-[#EE4D2D] text-[#EE4D2D]'
                          : 'bg-white border-neutral-200 text-neutral-700'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {paymentMethod === 'CASH' && (
                <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-neutral-600">Total Tagihan</span>
                    <span className="font-bold text-[#222222] tabular-nums">{formatIDR(grandTotal)}</span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Uang Diterima (Rp — kosongkan jika Uang Pas)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={cashTenderedInput}
                      onChange={(e) => setCashTenderedInput(e.target.value)}
                      placeholder={String(grandTotal)}
                      className="w-full min-h-[44px] rounded-xl border border-neutral-200 bg-white px-3 text-sm font-bold tabular-nums focus:outline-none focus:border-[#EE4D2D]"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {quickCashOptions.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCashTenderedInput(String(preset))}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition tabular-nums ${
                          cashTendered === preset
                            ? 'bg-[#EE4D2D] text-white border-[#EE4D2D]'
                            : 'bg-white border-neutral-200 text-[#18181B] hover:border-[#EE4D2D]'
                        }`}
                      >
                        {preset === grandTotal ? 'Uang Pas' : formatIDR(preset)}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-sm pt-2 border-t border-neutral-200">
                    <span className="font-medium text-neutral-700">Kembalian</span>
                    <span className="font-bold text-[#16A34A] tabular-nums">{formatIDR(cashChange)}</span>
                  </div>
                </div>
              )}

              {paymentMethod === 'SPLIT' && (
                <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#222222]">Rincian Split Payment</span>
                    <span
                      className={`font-bold tabular-nums ${
                        splitSum === grandTotal ? 'text-[#16A34A]' : 'text-[#DC2626]'
                      }`}
                    >
                      {formatIDR(splitSum)} / {formatIDR(grandTotal)}
                    </span>
                  </div>
                  {splitEntries.map((entry, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <select
                        value={entry.method}
                        onChange={(e) => {
                          const next = [...splitEntries];
                          next[idx] = { ...next[idx], method: e.target.value as SinglePaymentMethod };
                          setSplitEntries(next);
                        }}
                        className="min-h-[40px] rounded-xl border border-neutral-200 bg-white px-2.5 text-xs"
                      >
                        {Object.entries(SINGLE_PAYMENT_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={0}
                        value={entry.amount}
                        onChange={(e) => {
                          const next = [...splitEntries];
                          next[idx] = { ...next[idx], amount: Math.round(Number(e.target.value || 0)) };
                          setSplitEntries(next);
                        }}
                        className="flex-1 min-h-[40px] rounded-xl border border-neutral-200 bg-white px-3 text-xs font-bold tabular-nums"
                      />
                      {splitEntries.length > 2 && (
                        <button
                          type="button"
                          onClick={() => setSplitEntries((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-2 text-neutral-400 hover:text-[#DC2626]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setSplitEntries((prev) => [...prev, { method: 'EWALLET', amount: 0 }])
                    }
                    className="text-xs font-semibold text-[#EE4D2D] hover:underline"
                  >
                    + Tambah Metode Pembayaran
                  </button>
                </div>
              )}

              {checkoutError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-[#DC2626]">
                  {checkoutError}
                </div>
              )}

              <button
                type="button"
                disabled={checkoutSubmitting || cart.length === 0}
                onClick={() => void handleCheckout()}
                className="w-full min-h-[48px] rounded-xl bg-[#EE4D2D] text-white text-sm font-bold hover:bg-[#d94124] disabled:opacity-50 transition"
              >
                {checkoutSubmitting
                  ? 'Memvalidasi & Memproses Pembayaran...'
                  : `Bayar Sekarang · ${formatIDR(grandTotal)}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cashier Shift Modal */}
      {showShiftModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#222222]">
                {activeCashSession ? 'Tutup Shift Kasir' : 'Buka Shift Kasir'}
              </h3>
              <button
                type="button"
                onClick={() => setShowShiftModal(false)}
                className="p-1.5 text-neutral-400 hover:text-neutral-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {!activeCashSession ? (
              <form onSubmit={(e) => void handleOpenShift(e)} className="space-y-3">
                <p className="text-xs text-neutral-600">
                  Masukkan modal awal uang tunai di laci kasir sebelum memulai transaksi.
                </p>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Modal Awal Laci (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={openingCashInput}
                    onChange={(e) => setOpeningCashInput(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-neutral-200 px-3 text-sm font-bold tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  disabled={shiftLoading}
                  className="w-full min-h-[44px] rounded-xl bg-[#EE4D2D] text-white text-sm font-semibold hover:bg-[#d94124]"
                >
                  {shiftLoading ? 'Membuka Shift...' : 'Mulai Shift Kasir'}
                </button>
              </form>
            ) : (
              <form onSubmit={(e) => void handleCloseShift(e)} className="space-y-3">
                <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3 space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-neutral-600">Modal Awal</span>
                    <span className="font-semibold tabular-nums">{formatIDR(activeCashSession.openingCash)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-600">Kas Diharapkan</span>
                    <span className="font-bold text-[#EE4D2D] tabular-nums">
                      {formatIDR(activeCashSession.expectedCash)}
                    </span>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Kas Aktual di Laci (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={closingCashInput}
                    onChange={(e) => setClosingCashInput(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-neutral-200 px-3 text-sm font-bold tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  disabled={shiftLoading}
                  className="w-full min-h-[44px] rounded-xl bg-[#DC2626] text-white text-sm font-semibold hover:bg-red-700"
                >
                  {shiftLoading ? 'Menutup Shift...' : 'Tutup Shift Sekarang'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Digital Receipt Modal */}
      {receiptData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            <div className="text-center">
              <div className="mx-auto w-12 h-12 rounded-full bg-emerald-50 text-[#16A34A] flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="mt-3 text-base font-bold text-[#222222]">Pembayaran Berhasil</h3>
              <p className="text-xs text-neutral-500 mt-0.5">{activeStore?.name}</p>
              <p className="text-xs font-mono-num font-semibold text-[#EE4D2D] mt-1">
                {receiptData.orderNumber}
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-dashed border-neutral-200 space-y-1.5 text-xs">
              <div className="flex justify-between text-neutral-600">
                <span>Tipe / Pelanggan</span>
                <span className="font-medium text-[#222222]">
                  {receiptData.orderType} · {receiptData.customerName}
                </span>
              </div>
              <div className="flex justify-between text-neutral-600">
                <span>Metode</span>
                <span className="font-medium text-[#222222]">{receiptData.paymentMethod}</span>
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-dashed border-neutral-200 space-y-1.5 text-xs max-h-36 overflow-y-auto">
              {receiptData.items.map((it) => (
                <div key={it.cartKey} className="flex justify-between gap-2">
                  <span className="text-neutral-700 truncate">
                    {it.quantity}x {it.product.name}
                  </span>
                  <span className="tabular-nums font-medium shrink-0">
                    {formatIDR(calcItemUnitPrice(it) * it.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-3 pt-3 border-t border-dashed border-neutral-200 space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-neutral-600">Total Tagihan</span>
                <span className="font-bold text-[#222222] tabular-nums">
                  {formatIDR(receiptData.grandTotal)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-600">Dibayar</span>
                <span className="tabular-nums">{formatIDR(receiptData.amountTendered)}</span>
              </div>
              {receiptData.changeAmount > 0 && (
                <div className="flex justify-between text-[#16A34A] font-bold">
                  <span>Kembalian</span>
                  <span className="tabular-nums">{formatIDR(receiptData.changeAmount)}</span>
                </div>
              )}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[44px] rounded-xl border border-neutral-200 text-xs font-semibold text-[#222222] hover:bg-neutral-50 inline-flex items-center justify-center gap-1.5"
              >
                <Receipt className="w-4 h-4" />
                <span>Cetak Struk</span>
              </button>
              <button
                type="button"
                onClick={() => setReceiptData(null)}
                className="min-h-[44px] rounded-xl bg-[#EE4D2D] text-xs font-semibold text-white hover:bg-[#d94124]"
              >
                Transaksi Baru
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
