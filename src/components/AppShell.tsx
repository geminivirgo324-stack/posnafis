import React, { useState } from 'react';
import {
  BarChart3,
  ChefHat,
  ClipboardList,
  Home,
  LayoutGrid,
  Package,
  Settings,
  ShoppingBag,
  Store,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AppPage, ROLE_LABELS, UserRole } from '../types';
import { OfflineBanner, PWAInstallButton } from './PWAInstallButton';

export function canAccessPage(role: UserRole | undefined, _page: AppPage): boolean {
  return Boolean(role);
}

const PAGE_TITLES: Record<AppPage, string> = {
  dashboard: 'Beranda',
  pos: 'Kasir',
  products: 'Produk & Resep',
  orders: 'Riwayat Order',
  inventory: 'Stok Bahan',
  kitchen: 'Layar Dapur',
  reports: 'Laporan Usaha',
  settings: 'Pengaturan Toko',
};

const BOTTOM_NAV: { id: AppPage; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Beranda', icon: Home },
  { id: 'pos', label: 'Kasir', icon: ShoppingBag },
  { id: 'products', label: 'Produk', icon: UtensilsCrossed },
  { id: 'orders', label: 'Order', icon: ClipboardList },
  { id: 'inventory', label: 'Stok', icon: Package },
];

const SIDEBAR_OPERATIONS: { id: AppPage; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Beranda', icon: Home },
  { id: 'pos', label: 'Kasir & Checkout', icon: ShoppingBag },
  { id: 'orders', label: 'Riwayat Order', icon: ClipboardList },
  { id: 'kitchen', label: 'Layar Dapur (KDS)', icon: ChefHat },
];

const SIDEBAR_CATALOG: { id: AppPage; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'products', label: 'Produk & Resep', icon: UtensilsCrossed },
  { id: 'inventory', label: 'Stok & Supplier', icon: Package },
  { id: 'reports', label: 'Laporan Usaha', icon: BarChart3 },
  { id: 'settings', label: 'Pengaturan Toko', icon: Settings },
];

const MORE_MODULES: { id: AppPage; label: string; desc: string; icon: React.FC<{ className?: string }> }[] = [
  {
    id: 'reports',
    label: 'Laporan Usaha & Laba',
    desc: 'Omzet, metode bayar, pengeluaran, dan rekap shift',
    icon: BarChart3,
  },
  {
    id: 'kitchen',
    label: 'Layar Dapur (KDS)',
    desc: 'Pantau antrean pesanan masuk secara real-time',
    icon: ChefHat,
  },
  {
    id: 'settings',
    label: 'Profil & Pengaturan Toko',
    desc: 'Outlet, daftar meja, staf, dan aplikasi PWA',
    icon: Settings,
  },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    userProfile,
    activeStore,
    stores,
    switchActiveStore,
    activePage,
    setActivePage,
    isDemoMode,
    exitDemoMode,
    cart,
  } = useApp();

  const [showMoreSheet, setShowMoreSheet] = useState(false);

  const role = userProfile?.role;
  const cartCount = cart.reduce((s, c) => s + c.quantity, 0);

  const renderSidebarItem = (item: { id: AppPage; label: string; icon: React.FC<{ className?: string }> }) => {
    const Icon = item.icon;
    const active = activePage === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => setActivePage(item.id)}
        className={`w-full min-h-[42px] px-3.5 rounded-xl text-[13px] font-semibold flex items-center justify-between transition duration-150 whitespace-nowrap ${
          active
            ? 'bg-[#EE4D2D]/10 text-[#EE4D2D]'
            : 'text-neutral-600 hover:bg-neutral-100/80 hover:text-[#18181B]'
        }`}
      >
        <span className="flex items-center gap-2.5 truncate">
          <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#EE4D2D]' : 'text-neutral-500'}`} />
          <span className="truncate">{item.label}</span>
        </span>
        {item.id === 'pos' && cartCount > 0 && (
          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#EE4D2D] text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
            {cartCount}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-[#F7F7F8] flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-neutral-200/80 z-30">
        <div className="px-5 py-4 border-b border-neutral-100 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#EE4D2D] to-[#FF7337] text-white flex items-center justify-center shrink-0 shadow-sm shadow-[#EE4D2D]/20">
            <Store className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold text-[#18181B] tracking-tight truncate">
              RetailHub POS
            </h1>
            <p className="text-[11px] text-neutral-500 truncate">{activeStore?.name || 'Outlet'}</p>
          </div>
        </div>

        {stores.length > 1 && (
          <div className="px-4 py-3 border-b border-neutral-100">
            <select
              value={activeStore?.id || ''}
              onChange={(e) => void switchActiveStore(e.target.value)}
              className="w-full min-h-[38px] rounded-xl border border-neutral-200 px-3 text-xs font-medium bg-neutral-50 hover:border-neutral-300 transition"
            >
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </div>
        )}

        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
          <div className="space-y-1">
            <p className="px-3.5 text-[11px] font-semibold text-neutral-400">Operasional</p>
            {SIDEBAR_OPERATIONS.filter((item) => canAccessPage(role, item.id)).map(renderSidebarItem)}
          </div>
          <div className="space-y-1">
            <p className="px-3.5 text-[11px] font-semibold text-neutral-400">Kelola Toko</p>
            {SIDEBAR_CATALOG.filter((item) => canAccessPage(role, item.id)).map(renderSidebarItem)}
          </div>
        </nav>

        <div className="p-4 border-t border-neutral-100 space-y-3 bg-neutral-50/60">
          <PWAInstallButton compact />
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-orange-100 text-[#EE4D2D] text-xs font-bold flex items-center justify-center shrink-0">
              {(userProfile?.name || 'U').slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 text-xs">
              <p className="font-semibold text-[#18181B] truncate">{userProfile?.name}</p>
              <p className="text-[11px] text-neutral-500 truncate">
                {ROLE_LABELS[userProfile?.role || 'CASHIER']}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen">
        <OfflineBanner />

        {isDemoMode && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 flex items-center justify-between gap-3 text-xs">
            <span className="font-medium text-amber-900">
              Mode Demo Lokal — Perubahan hanya tersimpan sementara di browser.
            </span>
            <button
              type="button"
              onClick={exitDemoMode}
              className="font-bold text-[#EE4D2D] hover:underline whitespace-nowrap shrink-0"
            >
              Masuk Akun Asli
            </button>
          </div>
        )}

        {/* Sticky Top Header */}
        <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-neutral-200/80 px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="md:hidden w-8 h-8 rounded-xl bg-gradient-to-br from-[#EE4D2D] to-[#FF7337] text-white flex items-center justify-center shrink-0">
              <Store className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#18181B] truncate">
                {PAGE_TITLES[activePage]}
              </p>
              <p className="text-[11px] text-neutral-500 truncate">
                {activeStore?.name || 'Outlet'} · {userProfile?.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowMoreSheet(true)}
              className="md:hidden min-h-[40px] px-3 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-[#18181B] hover:border-[#EE4D2D]/50 inline-flex items-center gap-1.5 transition active:scale-[0.98]"
            >
              <LayoutGrid className="w-4 h-4 text-[#EE4D2D]" />
              <span>Menu Lain</span>
            </button>
            {activePage !== 'pos' && (
              <button
                type="button"
                onClick={() => setActivePage('pos')}
                className="hidden md:inline-flex min-h-[38px] px-4 rounded-xl bg-[#EE4D2D] text-white text-xs font-semibold hover:bg-[#d94124] items-center gap-1.5 whitespace-nowrap transition active:scale-[0.98]"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Buka Kasir</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-3.5 sm:p-6 pb-24 md:pb-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (5 items) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-neutral-200/80 pb-safe shadow-[0_-4px_16px_rgba(0,0,0,0.04)]">
        <div className="grid grid-cols-5 h-16">
          {BOTTOM_NAV.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            const allowed = canAccessPage(role, item.id);
            return (
              <button
                key={item.id}
                type="button"
                disabled={!allowed}
                onClick={() => setActivePage(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 transition duration-150 ${
                  active ? 'text-[#EE4D2D]' : 'text-neutral-500 hover:text-[#18181B]'
                } ${!allowed ? 'opacity-35' : ''}`}
              >
                {active && (
                  <span className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-[#EE4D2D]" />
                )}
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {item.id === 'pos' && cartCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#EE4D2D] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {cartCount}
                    </span>
                  )}
                </div>
                <span className={`text-[11px] leading-none ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mobile "Menu Lain" (More) Bottom Sheet */}
      {showMoreSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px]"
          onClick={() => setShowMoreSheet(false)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-8 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-neutral-300 rounded-full mx-auto" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#18181B]">Menu Lainnya</h3>
              <button
                type="button"
                onClick={() => setShowMoreSheet(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-neutral-400 hover:text-neutral-700 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2">
              {MORE_MODULES.filter((m) => canAccessPage(role, m.id)).map((mod) => {
                const Icon = mod.icon;
                const active = activePage === mod.id;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => {
                      setActivePage(mod.id);
                      setShowMoreSheet(false);
                    }}
                    className={`w-full p-3.5 rounded-2xl border text-left flex items-center gap-3.5 transition active:scale-[0.99] ${
                      active
                        ? 'border-[#EE4D2D] bg-orange-50/50'
                        : 'border-neutral-200 hover:border-[#EE4D2D]/60 bg-white'
                    }`}
                  >
                    <div className="w-11 h-11 rounded-xl bg-orange-50 text-[#EE4D2D] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#18181B]">{mod.label}</p>
                      <p className="text-xs text-neutral-500 mt-0.5">{mod.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="pt-2">
              <PWAInstallButton />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
