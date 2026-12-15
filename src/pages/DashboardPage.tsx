import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChefHat,
  CreditCard,
  Package,
  ShoppingBag,
  TrendingUp,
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

    // 7-day sales chart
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

    // Best-selling products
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
      {/* Header Banner */}
      <div className="rounded-2xl bg-white border border-neutral-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-neutral-500">
            {activeStore?.name || 'Outlet'} · {activeStore?.code || '-'} · Zona Waktu WIB
          </p>
          <h2 className="mt-1 text-xl font-bold text-[#222222] tracking-tight">
            Ringkasan Operasional Hari Ini
          </h2>
        </div>
        <div className="flex items-center gap-2.5">
          {['OWNER', 'MANAGER', 'SUPERVISOR', 'CASHIER'].includes(userProfile?.role || '') && (
            <button
              type="button"
              onClick={() => setActivePage('pos')}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#EE4D2D] text-white text-sm font-semibold hover:bg-[#d94124] inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Buka Kasir</span>
            </button>
          )}
        </div>
      </div>

      {/* Shift Indicator Strip */}
      <div className="rounded-2xl bg-white border border-neutral-200 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center ${
              activeCashSession ? 'bg-emerald-50 text-[#16A34A]' : 'bg-amber-50 text-[#F59E0B]'
            }`}
          >
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#222222]">
              {activeCashSession ? 'Shift Kasir Sedang Aktif' : 'Belum Ada Shift Kasir Aktif'}
            </p>
            <p className="text-xs text-neutral-500">
              {activeCashSession
                ? `Kasir: ${activeCashSession.cashierName} · Kas Diharapkan: ${formatIDR(activeCashSession.expectedCash)}`
                : 'Buka shift kasir di menu Kasir sebelum memproses transaksi.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setActivePage('pos')}
          className="text-xs font-semibold text-[#EE4D2D] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
        >
          <span>Kelola Shift</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* KPI Metrics Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="col-span-2 lg:col-span-1 rounded-2xl bg-white border border-neutral-200 p-4">
          <p className="text-xs text-neutral-500">Pendapatan Hari Ini</p>
          <p className="mt-1.5 text-xl font-bold text-[#EE4D2D] tabular-nums">
            {formatIDR(stats.dailyRevenue)}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">Omzet bruto terbayar</p>
        </div>

        <div className="rounded-2xl bg-white border border-neutral-200 p-4">
          <p className="text-xs text-neutral-500">Total Pesanan</p>
          <p className="mt-1.5 text-xl font-bold text-[#222222] tabular-nums">
            {stats.totalOrders}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">Transaksi sukses</p>
        </div>

        <div className="rounded-2xl bg-white border border-neutral-200 p-4">
          <p className="text-xs text-neutral-500">Produk Terjual</p>
          <p className="mt-1.5 text-xl font-bold text-[#222222] tabular-nums">
            {stats.productsSold}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">Total porsi / item</p>
        </div>

        <div className="rounded-2xl bg-white border border-neutral-200 p-4">
          <p className="text-xs text-neutral-500">Rata-rata Transaksi</p>
          <p className="mt-1.5 text-xl font-bold text-[#222222] tabular-nums">
            {formatIDR(stats.avgTransaction)}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">Per struk hari ini</p>
        </div>

        <div className="col-span-2 sm:col-span-1 rounded-2xl bg-white border border-neutral-200 p-4">
          <p className="text-xs text-neutral-500">Estimasi Laba Kotor</p>
          <p className="mt-1.5 text-xl font-bold text-[#16A34A] tabular-nums">
            {formatIDR(stats.grossProfit)}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">Setelah HPP resep</p>
        </div>
      </div>

      {/* Sales Chart & Best Sellers */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-2xl bg-white border border-neutral-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#222222] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#EE4D2D]" />
                <span>Grafik Penjualan Harian (7 Hari)</span>
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">Nilai transaksi lunas dalam Rupiah</p>
            </div>
            <button
              type="button"
              onClick={() => setActivePage('reports')}
              className="text-xs font-semibold text-[#EE4D2D] hover:underline whitespace-nowrap"
            >
              Detail Laporan
            </button>
          </div>

          <div className="h-48 flex items-end justify-between gap-2 pt-4 border-t border-neutral-100">
            {stats.chartData.map((bar) => {
              const heightPct = Math.max(6, Math.round((bar.total / stats.maxChart) * 100));
              const isToday = bar.key === todayKey;
              return (
                <div key={bar.key} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-[10px] font-medium text-neutral-500 tabular-nums hidden sm:block">
                    {bar.total > 0 ? `${Math.round(bar.total / 1000)}rb` : '0'}
                  </span>
                  <div className="w-full max-w-[36px] flex-1 flex items-end">
                    <div
                      style={{ height: `${heightPct}%` }}
                      title={`${bar.label}: ${formatIDR(bar.total)}`}
                      className={`w-full rounded-t-lg transition-all ${
                        isToday ? 'bg-[#EE4D2D]' : 'bg-[#FF7337]/35 hover:bg-[#FF7337]/60'
                      }`}
                    />
                  </div>
                  <span
                    className={`text-[11px] ${
                      isToday ? 'font-bold text-[#EE4D2D]' : 'text-neutral-500'
                    }`}
                  >
                    {bar.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-neutral-200 p-5">
          <h3 className="text-sm font-bold text-[#222222] mb-3">Produk Terlaris</h3>
          {stats.bestSellers.length === 0 ? (
            <p className="text-xs text-neutral-500 py-8 text-center">
              Belum ada penjualan tercatat pada outlet ini.
            </p>
          ) : (
            <div className="divide-y divide-neutral-100">
              {stats.bestSellers.map((item, idx) => (
                <div key={item.name} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#222222] truncate">
                      {idx + 1}. {item.name}
                    </p>
                    <p className="text-xs text-neutral-500 tabular-nums">{item.qty} terjual</p>
                  </div>
                  <span className="text-xs font-semibold text-[#222222] tabular-nums shrink-0">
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
        <div className="rounded-2xl bg-white border border-neutral-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#222222] flex items-center gap-2">
              <ChefHat className="w-4 h-4 text-[#EE4D2D]" />
              <span>Pesanan Dapur Aktif ({pendingKitchen.length})</span>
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
              Semua pesanan dapur sudah selesai disajikan.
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
                      <p className="text-sm font-semibold text-[#222222] truncate">
                        {ord.orderNumber} · {ord.customerName || ord.tableNumber || 'Tamu'}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {ord.orderType} · {ord.items.length} item · {formatJakartaTime(ord.createdAt)} ({elapsed} mnt)
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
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

        <div className="rounded-2xl bg-white border border-neutral-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#222222] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#F59E0B]" />
              <span>Peringatan Stok Bahan Menipis ({lowStockItems.length})</span>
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
              <span>Semua stok bahan baku masih di atas batas minimum.</span>
            </div>
          ) : (
            <div className="divide-y divide-neutral-100">
              {lowStockItems.map((inv) => (
                <div key={inv.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#222222] truncate">
                      {inv.ingredientName}
                    </p>
                    <p className="text-xs text-neutral-500 tabular-nums">
                      Batas minimum: {inv.minStock.toLocaleString('id-ID')} {inv.baseUnit}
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
