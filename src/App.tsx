import React from 'react';
import { Lock } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell, canAccessPage } from './components/AppShell';
import { LoginPage } from './pages/LoginPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { DashboardPage } from './pages/DashboardPage';
import { POSPage } from './pages/POSPage';
import { OrdersPage } from './pages/OrdersPage';
import { KitchenPage } from './pages/KitchenPage';
import { ProductsPage } from './pages/ProductsPage';
import { InventoryPage } from './pages/InventoryPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

const MainRouter: React.FC = () => {
  const { authReady, firebaseUser, userProfile, isDemoMode, activePage, setActivePage } = useApp();

  if (!authReady && !isDemoMode) {
    return (
      <div className="min-h-screen bg-[#F5F5F5] flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-4 border-[#EE4D2D] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-neutral-600">Memuat RetailHub POS...</p>
        </div>
      </div>
    );
  }

  // Protected route gate: require verified Firebase Auth OR explicit Demo Sandbox
  if (!isDemoMode && (!firebaseUser || !firebaseUser.emailVerified)) {
    return <LoginPage />;
  }

  // First-time onboarding when authenticated user has no organization profile yet
  if (!isDemoMode && firebaseUser?.emailVerified && !userProfile) {
    return <OnboardingPage />;
  }

  const allowed = canAccessPage(userProfile?.role, activePage);

  return (
    <AppShell>
      {!allowed ? (
        <div className="rounded-2xl bg-white border border-neutral-200 p-8 text-center max-w-md mx-auto my-8">
          <div className="mx-auto w-12 h-12 rounded-full bg-red-50 text-[#DC2626] flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="mt-4 text-base font-bold text-[#222222]">Akses Modul Dibatasi</h2>
          <p className="mt-1.5 text-xs text-neutral-600">
            Peran akun Anda saat ini tidak memiliki izin untuk membuka halaman ini.
          </p>
          <button
            type="button"
            onClick={() => setActivePage('dashboard')}
            className="mt-4 min-h-[42px] px-5 rounded-xl bg-[#EE4D2D] text-white text-xs font-semibold"
          >
            Kembali ke Beranda
          </button>
        </div>
      ) : (
        <>
          {activePage === 'dashboard' && <DashboardPage />}
          {activePage === 'pos' && <POSPage />}
          {activePage === 'orders' && <OrdersPage />}
          {activePage === 'kitchen' && <KitchenPage />}
          {activePage === 'products' && <ProductsPage />}
          {activePage === 'inventory' && <InventoryPage />}
          {activePage === 'reports' && <ReportsPage />}
          {activePage === 'settings' && <SettingsPage />}
        </>
      )}
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <MainRouter />
      </AppProvider>
    </ErrorBoundary>
  );
}
