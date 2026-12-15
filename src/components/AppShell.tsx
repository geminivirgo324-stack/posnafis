import React, { useState } from 'react';
import {
  BarChart3,
  ChefHat,
  ClipboardList,
  Home,
  LayoutGrid,
  Menu,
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

export function canAccessPage(role: UserRole | undefined, page: AppPage): boolean {
  if (!role) return false;
  if (role === 'OWNER' || role === 'MANAGER' || role === 'SUPERVISOR') return true;
  if (role === 'CASHIER') return ['dashboard', 'pos', 'orders', 'kitchen', 'settings'].includes(page);
  if (role === 'KITCHEN') return ['dashboard', 'kitchen', 'orders', 'settings'].includes(page);
  if (role === 'INVENTORY_STAFF') return ['dashboard', 'inventory', 'products', 'settings'].includes(page);
  return false;
}

const BOTTOM_NAV: { id: AppPage; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Home', icon: Home },
  { id: 'pos', label: 'Kasir', icon: ShoppingBag },
  { id: 'orders', label: 'Order', icon: ClipboardList },
  { id: 'inventory', label: 'Stok', icon: Package },
  { id: 'reports', label: 'Laporan', icon: BarChart3 },
];

const MORE_MODULES: { id: AppPage; label: string; desc: string; icon: React.FC<{ className?: string }> }[] = [
  {
    id: 'products',
    label: 'Katalog Produk & Resep',
    desc: 'Menu, varian, modifier, bahan baku, dan BOM',
    icon: UtensilsCrossed,
  },
  {
    id: 'kitchen',
    label: 'Layar Dapur (KDS)',
    desc: 'Antrean pesanan masuk untuk dapur & barista',
    icon: ChefHat,
  },
  {
    id: 'settings',
    label: 'Profil & Pengaturan',
    desc: 'Outlet, pajak, meja, staf, dan aplikasi PWA',
    icon: Settings,
  },
];

const ALL_SIDEBAR_NAV = [...BOTTOM_NAV, ...MORE_MODULES];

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

  return (
    <div className="min-h-screen bg-[#F5F5F5] flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-neutral-200 z-30">
        <div className="px-5 py-4 border-b border-neutral-100 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#EE4D2D] text-white flex items-center justify-center shrink-0">
            <Store className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-[#222222] truncate">RetailHub POS</h1>
            <p className="text-[11px] text-neutral-500 truncate">{activeStore?.name || 'Outlet'}</p>
          </div>
        </div>

        {stores.length > 1 && (
          <div className="px-4 py-3 border-b border-neutral-100">
            <select
              value={activeStore?.id || ''}
              onChange={(e) => void switchActiveStore(e.target.value)}
              className="w-full min-h-[36px] rounded-xl border border-neutral-200 px-2.5 text-xs font-medium bg-neutral-50"
            >
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </select>
          </div>
        )}

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {ALL_SIDEBAR_NAV.filter((item) => canAccessPage(role, item.id)).map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`w-full min-h-[42px] px-3.5 rounded-xl text-xs font-semibold flex items-center justify-between transition whitespace-nowrap ${
                  active
                    ? 'bg-orange-50 text-[#EE4D2D]'
                    : 'text-neutral-600 hover:bg-neutral-50 hover:text-[#222222]'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'pos' && cartCount > 0 && (
                  <span className="text-[11px] font-bold text-[#EE4D2D] tabular-nums">
                    {cartCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-neutral-100 space-y-2.5">
          <PWAInstallButton compact />
          <div className="text-xs">
            <p className="font-semibold text-[#222222] truncate">{userProfile?.name}</p>
            <p className="text-[11px] text-neutral-500 truncate">
              {ROLE_LABELS[userProfile?.role || 'CASHIER']}
            </p>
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
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-neutral-200 px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="md:hidden w-8 h-8 rounded-lg bg-[#EE4D2D] text-white flex items-center justify-center shrink-0">
              <Store className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#222222] truncate">
                {activeStore?.name || 'RetailHub POS'}
              </p>
              <p className="text-[11px] text-neutral-500 truncate md:hidden">
                {userProfile?.name} · {ROLE_LABELS[userProfile?.role || 'CASHIER']}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowMoreSheet(true)}
              className="md:hidden min-h-[40px] px-3 rounded-xl border border-neutral-200 text-xs font-semibold text-[#222222] inline-flex items-center gap-1.5"
            >
              <LayoutGrid className="w-4 h-4 text-[#EE4D2D]" />
              <span>Lainnya</span>
            </button>
            <button
              type="button"
              onClick={() => setActivePage('kitchen')}
              className="hidden md:inline-flex min-h-[38px] px-3 rounded-xl border border-neutral-200 text-xs font-semibold text-[#222222] hover:border-[#EE4D2D] items-center gap-1.5"
            >
              <ChefHat className="w-4 h-4 text-[#EE4D2D]" />
              <span>Layar Dapur</span>
            </button>
            <button
              type="button"
              onClick={() => setActivePage('settings')}
              className="hidden md:inline-flex min-h-[38px] px-3 rounded-xl border border-neutral-200 text-xs font-semibold text-[#222222] hover:border-[#EE4D2D] items-center gap-1.5"
            >
              <Menu className="w-4 h-4 text-neutral-600" />
              <span>Pengaturan</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-5 pb-20 md:pb-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (5 items) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-neutral-200 pb-safe">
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
                className={`flex flex-col items-center justify-center gap-0.5 transition ${
                  active ? 'text-[#EE4D2D]' : 'text-neutral-500'
                } ${!allowed ? 'opacity-35' : ''}`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {item.id === 'pos' && cartCount > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#EE4D2D] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {cartCount}
                    </span>
                  )}
                </div>
                <span className={`text-[11px] ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mobile "Lainnya" (More) Bottom Sheet */}
      {showMoreSheet && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-8 shadow-xl space-y-3">
            <div className="w-10 h-1.5 bg-neutral-300 rounded-full mx-auto" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#222222]">Menu Lainnya</h3>
              <button
                type="button"
                onClick={() => setShowMoreSheet(false)}
                className="p-2 text-neutral-400 hover:text-neutral-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2">
              {MORE_MODULES.filter((m) => canAccessPage(role, m.id)).map((mod) => {
                const Icon = mod.icon;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => {
                      setActivePage(mod.id);
                      setShowMoreSheet(false);
                    }}
                    className="w-full p-3.5 rounded-2xl border border-neutral-200 hover:border-[#EE4D2D] text-left flex items-center gap-3 transition"
                  >
                    <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#EE4D2D] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#222222]">{mod.label}</p>
                      <p className="text-xs text-neutral-500">{mod.desc}</p>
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
