import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  ChefHat,
  CreditCard,
  Package,
  PlusCircle,
  ShoppingBag,
  TrendingUp,
  UtensilsCrossed,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatIDR, formatJakartaDayKey, formatJakartaTime, toDate } from '../lib/format';

export const DashboardPage: React.FC = () => {
  const {
    activeStore,
    orders,
    inventory,
    activeCashSession,
    setActivePage,
    userProfile,
  } = useApp();

  const todayKey = formatJakartaDayKey(new Date());

  const stats = useMemo(() => {
    const paidOrders = orders.filter((o) => o.paymentStatus === 'PAID');
    const todayOrders = paidOrders.filter((o) => formatJakartaDayKey(o.createdAt) === todayKey);

    const dailyRevenue = todayOrders.reduce((sum, o) => sum + Math.round(o.grandTotal || 0), 0);
    const totalOrders = todayOrders.length;
    const productsSold = todayOrders.reduce(
      (sum, o) => sum + (o.items || []).reduce((s, it) => s + (it.quantity || 0), 0),
      0
    );
    const avgTransaction = totalOrders > 0 ? Math.round(dailyRevenue / totalOrders) : 0;
    const totalCost = todayOrders.reduce(
      (sum, o) => sum + Math.round(o.totalCostSnapshot || 0),
      0
    );
    const grossProfit = Math.max(0, dailyRevenue - totalCost);

    const dayBuckets = new Map<string, { label: string; total: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = formatJakartaDayKey(d);
      const label = new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        weekday: 'short',
      }).format(d);
      dayBuckets.set(key, { label, total: 0 });
    }
    for (const o of paidOrders) {
      const k = formatJakartaDayKey(o.createdAt);
      const bucket = dayBuckets.get(k);
      if (bucket) {
        bucket.total += Math.round(o.grandTotal || 0);
      }
    }
    const chartData = Array.from(dayBuckets.entries()).map(([key, v]) => ({
      key,
      label: v.label,
      total: v.total,
    }));
    const maxChart = Math.max(100000, ...chartData.map((c) => c.total));

    const productSales = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const o of paidOrders) {
      for (const it of o.items || []) {
        const prev = productSales.get(it.productId) || {
          name: it.productName,
          qty: 0,
          revenue: 0,
        };
        prev.qty += it.quantity;
        prev.revenue += it.lineTotal;
        productSales.set(it.productId, prev);
      }
    }
    const bestSellers = Array.from(productSales.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);

    return {
      dailyRevenue,
      totalOrders,
      productsSold,
      avgTransaction,
      grossProfit,
      chartData,
      maxChart,
      bestSellers,
    };
  }, [orders, todayKey]);

  const pendingKitchen = useMemo(
    () =>
      orders
        .filter(
          (o) =>
            o.paymentStatus === 'PAID' &&
            (o.kitchenStatus === 'PENDING' || o.kitchenStatus === 'PREPARING')
        )
        .slice(0, 5),
    [orders]
  );

  const lowStockItems = useMemo(
    () => inventory.filter((i) => i.currentStock <= i.minStock).slice(0, 6),
    [inventory]
  );

  return (
    <div className="space-y-5">
      {/* Hero Summary Card */}
      <section className="rounded-2xl bg-white border border-neutral-200/80 p-5 sm:p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-neutral-500">
              {activeStore?.name || 'Outlet'} · {activeStore?.code || '-'} · Zona WIB
            </p>
            <h2 className="mt-1 text-xl sm:text-2xl font-extrabold text-[#18181B] tracking-tight">
              Halo, {userProfile?.name || 'Tim Kasir'}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-neutral-500">
              {activeCashSession
                ? `Shift kasir aktif (${activeCashSession.cashierName}) · Kas tercatat ${formatIDR(activeCashSession.expectedCash)}`
                : 'Siap melayani pembeli. Mulai transaksi di menu Kasir kapan saja.'}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {Boolean(userProfile?.role) && (
              <button
                type="button"
                onClick={() => setActivePage('pos')}
                className="w-full sm:w-auto min-h-[46px] px-5 py-2.5 rounded-xl bg-[#EE4D2D] text-white text-sm font-bold hover:bg-[#d94124] shadow-sm shadow-[#EE4D2D]/20 inline-flex items-center justify-center gap-2 whitespace-nowrap transition active:scale-[0.98]"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Buka Kasir Sekarang</span>
              </button>
            )}
          </div>
        </div>

        {/* 1-Tap Quick Actions */}
        <div className="mt-5 pt-4 border-t border-neutral-100 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => setActivePage('pos')}
            className="min-h-[48px] px-3.5 py-2.5 rounded-xl bg-orange-50/70 hover:bg-orange-100/70 border border-orange-200/70 text-left flex items-center gap-2.5 transition active:scale-[0.98]"
          >
            <ShoppingBag className="w-4 h-4 text-[#EE4D2D] shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#18181B] truncate">Catat Transaksi</p>
              <p className="text-[11px] text-neutral-500 truncate">Buka layar kasir</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActivePage('products')}
            className="min-h-[48px] px-3.5 py-2.5 rounded-xl bg-neutral-50 hover:bg-neutral-100 border border-neutral-200/80 text-left flex items-center gap-2.5 transition active:scale-[0.98]"
          >
            <UtensilsCrossed className="w-4 h-4 text-[#EE4D2D] shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#18181B] truncate">Produk &amp; Foto</p>
              <p className="text-[11px] text-neutral-500 truncate">Tambah atau edit menu</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActivePage('inventory')}
            className="min-h-[48px] px-3.5 py-2.5 rounded-xl bg-neutral-50 hover:bg-neutral-100 border border-neutral-200/80 text-left flex items-center gap-2.5 transition active:scale-[0.98]"
          >
            <PlusCircle className="w-4 h-4 text-[#EE4D2D] shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#18181B] truncate">Kelola Stok</p>
              <p className="text-[11px] text-neutral-500 truncate">Update bahan baku</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActivePage('reports')}
            className="min-h-[48px] px-3.5 py-2.5 rounded-xl bg-neutral-50 hover:bg-neutral-100 border border-neutral-200/80 text-left flex items-center gap-2.5 transition active:scale-[0.98]"
          >
            <BarChart3 className="w-4 h-4 text-[#EE4D2D] shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#18181B] truncate">Laporan Laba</p>
              <p className="text-[11px] text-neutral-500 truncate">Omzet &amp; pengeluaran</p>
            </div>
          </button>
        </div>
      </section>

      {/* KPI Metrics Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="col-span-2 lg:col-span-1 rounded-2xl bg-gradient-to-br from-[#EE4D2D] to-[#FF6A3D] text-white p-4 shadow-sm shadow-[#EE4D2D]/15">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-white/85">Omzet Hari Ini</p>
            <CreditCard className="w-4 h-4 text-white/80" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums tracking-tight">
            {formatIDR(stats.dailyRevenue)}
          </p>
          <p className="mt-1 text-[11px] text-white/80">Total penjualan lunas</p>
        </div>

        <div className="rounded-2xl bg-white border border-neutral-200/80 p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-xs font-medium text-neutral-500">Total Pesanan</p>
          <p className="mt-2 text-xl font-extrabold text-[#18181B] tabular-nums">
            {stats.totalOrders}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">Struk hari ini</p>
        </div>

        <div className="rounded-2xl bg-white border border-neutral-200/80 p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-xs font-medium text-neutral-500">Produk Terjual</p>
          <p className="mt-2 text-xl font-extrabold text-[#18181B] tabular-nums">
            {stats.productsSold}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">Total item / porsi</p>
        </div>

        <div className="rounded-2xl bg-white border border-neutral-200/80 p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-xs font-medium text-neutral-500">Rata-rata Struk</p>
          <p className="mt-2 text-xl font-extrabold text-[#18181B] tabular-nums">
            {formatIDR(stats.avgTransaction)}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">Nilai per pembeli</p>
        </div>

        <div className="col-span-2 sm:col-span-1 rounded-2xl bg-white border border-neutral-200/80 p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <p className="text-xs font-medium text-neutral-500">Estimasi Laba Kotor</p>
          <p className="mt-2 text-xl font-extrabold text-[#16A34A] tabular-nums">
            {formatIDR(stats.grossProfit)}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">Setelah HPP resep</p>
        </div>
      </section>

      {/* Sales Chart & Best Sellers */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-2xl bg-white border border-neutral-200/80 p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#18181B] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#EE4D2D]" />
                <span>Grafik Penjualan 7 Hari Terakhir</span>
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">Nilai transaksi lunas dalam Rupiah</p>
            </div>
            <button
              type="button"
              onClick={() => setActivePage('reports')}
              className="text-xs font-semibold text-[#EE4D2D] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Detail</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-52 flex items-end justify-between gap-2.5 pt-4 border-t border-neutral-100">
            {stats.chartData.map((bar) => {
              const heightPct = Math.max(8, Math.round((bar.total / stats.maxChart) * 100));
              const isToday = bar.key === todayKey;
              return (
                <div key={bar.key} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-[10px] font-semibold text-neutral-500 tabular-nums hidden sm:block">
                    {bar.total > 0 ? `${Math.round(bar.total / 1000)}rb` : '0'}
                  </span>
                  <div className="w-full max-w-[40px] flex-1 flex items-end rounded-t-xl bg-neutral-100/70 overflow-hidden">
                    <div
                      style={{ height: `${heightPct}%` }}
                      title={`${bar.label}: ${formatIDR(bar.total)}`}
                      className={`w-full rounded-t-xl transition-all duration-200 ${
                        isToday
                          ? 'bg-gradient-to-t from-[#EE4D2D] to-[#FF7337]'
                          : 'bg-[#FF7337]/40 hover:bg-[#FF7337]/70'
                      }`}
                    />
                  </div>
                  <span
                    className={`text-[11px] ${
                      isToday ? 'font-bold text-[#EE4D2D]' : 'font-medium text-neutral-500'
                    }`}
                  >
                    {bar.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-neutral-200/80 p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#18181B]">Produk Terlaris</h3>
            <button
              type="button"
              onClick={() => setActivePage('products')}
              className="text-xs font-semibold text-[#EE4D2D] hover:underline"
            >
              Lihat Menu
            </button>
          </div>
          {stats.bestSellers.length === 0 ? (
            <div className="py-8 text-center space-y-2.5">
              <p className="text-xs text-neutral-500">
                Belum ada penjualan tercatat pada outlet ini.
              </p>
              <button
                type="button"
                onClick={() => setActivePage('pos')}
                className="min-h-[38px] px-4 rounded-xl bg-orange-50 text-[#EE4D2D] text-xs font-semibold hover:bg-orange-100 transition"
              >
                Mulai Transaksi Pertama
              </button>
            </div>
          ) : (
            <div className="divide-y divide-neutral-100">
              {stats.bestSellers.map((item, idx) => (
                <div key={item.name} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${
                        idx === 0
                          ? 'bg-[#EE4D2D] text-white'
                          : 'bg-neutral-100 text-neutral-600'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#18181B] truncate">{item.name}</p>
                      <p className="text-xs text-neutral-500 tabular-nums">{item.qty} terjual</p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-[#18181B] tabular-nums shrink-0">
                    {formatIDR(item.revenue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Pending Kitchen & Low Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white border border-neutral-200/80 p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#18181B] flex items-center gap-2">
              <ChefHat className="w-4 h-4 text-[#EE4D2D]" />
              <span>Antrean Dapur ({pendingKitchen.length})</span>
            </h3>
            <button
              type="button"
              onClick={() => setActivePage('kitchen')}
              className="text-xs font-semibold text-[#EE4D2D] hover:underline"
            >
              Layar Dapur
            </button>
          </div>
          {pendingKitchen.length === 0 ? (
            <p className="text-xs text-neutral-500 py-6 text-center">
              Semua pesanan sudah selesai disiapkan.
            </p>
          ) : (
            <div className="divide-y divide-neutral-100">
              {pendingKitchen.map((ord) => {
                const elapsed = Math.max(
                  1,
                  Math.round((Date.now() - (toDate(ord.createdAt)?.getTime() || Date.now())) / 60000)
                );
                return (
                  <div key={ord.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#18181B] truncate">
                        {ord.orderNumber} · {ord.customerName || ord.tableNumber || 'Tamu'}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {ord.orderType} · {ord.items.length} item · {formatJakartaTime(ord.createdAt)} ({elapsed} mnt)
                      </p>
                    </div>
                    <span
                      className={`text-xs font-bold shrink-0 ${
                        ord.kitchenStatus === 'PENDING' ? 'text-[#F59E0B]' : 'text-[#EE4D2D]'
                      }`}
                    >
                      {ord.kitchenStatus === 'PENDING' ? 'Menunggu' : 'Diproses'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-neutral-200/80 p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#18181B] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#F59E0B]" />
              <span>Stok Bahan Menipis ({lowStockItems.length})</span>
            </h3>
            <button
              type="button"
              onClick={() => setActivePage('inventory')}
              className="text-xs font-semibold text-[#EE4D2D] hover:underline"
            >
              Kelola Stok
            </button>
          </div>
          {lowStockItems.length === 0 ? (
            <div className="py-6 text-center text-xs text-neutral-500 flex flex-col items-center gap-1.5">
              <Package className="w-5 h-5 text-[#16A34A]" />
              <span>Semua stok bahan baku masih aman.</span>
            </div>
          ) : (
            <div className="divide-y divide-neutral-100">
              {lowStockItems.map((inv) => (
                <div key={inv.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#18181B] truncate">
                      {inv.ingredientName}
                    </p>
                    <p className="text-xs text-neutral-500 tabular-nums">
                      Minimum: {inv.minStock.toLocaleString('id-ID')} {inv.baseUnit}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#DC2626] tabular-nums shrink-0">
                    Sisa {Math.round(inv.currentStock).toLocaleString('id-ID')} {inv.baseUnit}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
