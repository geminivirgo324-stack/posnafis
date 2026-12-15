import React, { useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  Building2,
  Check,
  Copy,
  LogOut,
  Plus,
  Shield,
  Sparkles,
  Store as StoreIcon,
  UserPlus,
  Utensils,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import { ROLE_LABELS, UserRole } from '../types';
import { makeId } from '../lib/format';
import { seedStoreWithSampleMenu } from '../lib/sampleData';
import { PWAInstallButton } from '../components/PWAInstallButton';

export const SettingsPage: React.FC = () => {
  const {
    userProfile,
    organization,
    stores,
    activeStore,
    tables,
    staffUsers,
    isDemoMode,
    setDemoRole,
    switchActiveStore,
    refreshProfileAndStores,
    refreshStoreData,
    logout,
  } = useApp();

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [copiedUid, setCopiedUid] = useState(false);

  // Store settings edit
  const [storeName, setStoreName] = useState(activeStore?.name || '');
  const [taxRate, setTaxRate] = useState(String(activeStore?.taxRatePercent ?? 0));
  const [serviceRate, setServiceRate] = useState(
    String(activeStore?.serviceChargePercent ?? 0)
  );

  // New Outlet Form (OWNER only)
  const [newOutletName, setNewOutletName] = useState('');
  const [newOutletCode, setNewOutletCode] = useState('');

  // New Table Form
  const [tableNumber, setTableNumber] = useState('');
  const [tableArea, setTableArea] = useState('Indoor');
  const [tableCapacity, setTableCapacity] = useState('4');

  // Add Staff Form (OWNER / MANAGER)
  const [staffUid, setStaffUid] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffRole, setStaffRole] = useState<UserRole>('CASHIER');

  const isOwner = userProfile?.role === 'OWNER';
  const canManageStore = Boolean(userProfile?.role);
  const canManageStaff = ['OWNER', 'MANAGER'].includes(userProfile?.role || '');

  const handleSaveStoreSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStore || isDemoMode) return;
    setSaving(true);
    setStatusMsg('');
    try {
      await updateDoc(doc(db, 'stores', activeStore.id), {
        name: storeName.trim().slice(0, 120),
        taxRatePercent: Math.min(50, Math.max(0, Number(taxRate || 0))),
        serviceChargePercent: Math.min(30, Math.max(0, Number(serviceRate || 0))),
        updatedAt: serverTimestamp(),
      });
      await refreshProfileAndStores();
      setStatusMsg('Pengaturan outlet berhasil diperbarui.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `stores/${activeStore.id}`);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateOutlet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !organization || isDemoMode || !newOutletName.trim()) return;
    setSaving(true);
    setStatusMsg('');
    try {
      const storeId = makeId('str');
      const code =
        newOutletCode
          .toUpperCase()
          .replace(/[^A-Z0-9-]/g, '')
          .slice(0, 20) || `OUT-${Date.now().toString().slice(-3)}`;
      await setDoc(doc(db, 'stores', storeId), {
        organizationId: organization.id,
        name: newOutletName.trim().slice(0, 120),
        code,
        address: '',
        phone: '',
        taxRatePercent: 0,
        serviceChargePercent: 0,
        status: 'ACTIVE',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewOutletName('');
      setNewOutletCode('');
      await refreshProfileAndStores();
      setStatusMsg('Outlet baru berhasil ditambahkan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'stores');
    } finally {
      setSaving(false);
    }
  };

  const handleAddTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile || !activeStore || isDemoMode || !tableNumber.trim()) return;
    setSaving(true);
    try {
      const tblId = makeId('tbl');
      await setDoc(doc(db, 'tables', tblId), {
        organizationId: userProfile.organizationId,
        storeId: activeStore.id,
        number: tableNumber.trim().slice(0, 24),
        area: tableArea.trim().slice(0, 60),
        capacity: Math.max(1, Math.min(50, Math.round(Number(tableCapacity || 4)))),
        status: 'AVAILABLE',
        currentOrderId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTableNumber('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'tables');
    } finally {
      setSaving(false);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile || !activeStore || isDemoMode) return;
    setSaving(true);
    setStatusMsg('');
    try {
      const cleanUid = staffUid.trim();
      await setDoc(doc(db, 'users', cleanUid), {
        uid: cleanUid,
        organizationId: userProfile.organizationId,
        activeStoreId: activeStore.id,
        assignedStoreIds: [activeStore.id],
        name: staffName.trim().slice(0, 100),
        email: staffEmail.trim().slice(0, 150),
        role: staffRole,
        status: 'ACTIVE',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setStaffUid('');
      setStaffName('');
      setStaffEmail('');
      await refreshStoreData();
      setStatusMsg('Staf baru berhasil ditambahkan ke outlet.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'users');
    } finally {
      setSaving(false);
    }
  };

  const handleSeedCurrentStore = async () => {
    if (!userProfile || !activeStore || isDemoMode) return;
    setSaving(true);
    setStatusMsg('');
    try {
      await seedStoreWithSampleMenu(db, userProfile.organizationId, activeStore.id);
      await refreshStoreData();
      setStatusMsg('Contoh menu, bahan baku, resep BOM, dan meja berhasil ditambahkan.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'seed');
    } finally {
      setSaving(false);
    }
  };

  const copyUid = async () => {
    if (!userProfile?.uid) return;
    await navigator.clipboard.writeText(userProfile.uid);
    setCopiedUid(true);
    setTimeout(() => setCopiedUid(false), 2000);
  };

  return (
    <div className="space-y-4">
      {statusMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-[#16A34A] font-medium">
          {statusMsg}
        </div>
      )}

      {/* User Profile Card */}
      <div className="rounded-2xl bg-white border border-neutral-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-neutral-500">
            {organization?.name || 'Organisasi'} · {ROLE_LABELS[userProfile?.role || 'CASHIER']}
          </p>
          <h2 className="text-lg font-bold text-[#222222] mt-0.5">{userProfile?.name}</h2>
          <p className="text-xs text-neutral-500">{userProfile?.email}</p>
          <div className="mt-2 flex items-center gap-2">
            <span className="text-[11px] font-mono-num text-neutral-400">
              UID: {userProfile?.uid}
            </span>
            <button
              type="button"
              onClick={() => void copyUid()}
              className="text-[11px] font-semibold text-[#EE4D2D] inline-flex items-center gap-1"
            >
              {copiedUid ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copiedUid ? 'Tersalin' : 'Salin'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={() => void logout()}
            className="min-h-[40px] px-4 rounded-xl border border-red-200 bg-red-50 text-[#DC2626] text-xs font-semibold hover:bg-red-100 inline-flex items-center gap-1.5"
          >
            <LogOut className="w-4 h-4" />
            <span>{isDemoMode ? 'Keluar Mode Demo' : 'Keluar Akun'}</span>
          </button>
        </div>
      </div>

      {/* Demo Role Switcher */}
      {isDemoMode && (
        <div className="rounded-2xl bg-orange-50 border border-orange-200 p-4 space-y-2">
          <p className="text-xs font-bold text-[#EE4D2D] flex items-center gap-1.5">
            <Shield className="w-4 h-4" />
            <span>Simulasi Peran Pengguna (Mode Demo Lokal)</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setDemoRole(r)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  userProfile?.role === r
                    ? 'bg-[#EE4D2D] text-white border-[#EE4D2D]'
                    : 'bg-white text-neutral-700 border-orange-200'
                }`}
              >
                {ROLE_LABELS[r]}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Active Store Switcher */}
      <div className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#222222] flex items-center gap-2">
          <StoreIcon className="w-4 h-4 text-[#EE4D2D]" />
          <span>Pilih Outlet Aktif</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {stores.map((s) => {
            const active = s.id === activeStore?.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => void switchActiveStore(s.id)}
                className={`p-3.5 rounded-xl border text-left transition ${
                  active
                    ? 'border-[#EE4D2D] bg-orange-50/60'
                    : 'border-neutral-200 hover:border-[#EE4D2D]/40'
                }`}
              >
                <p className="text-sm font-bold text-[#222222]">
                  {s.name} ({s.code})
                </p>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Pajak {s.taxRatePercent}% · Service {s.serviceChargePercent}%
                </p>
              </button>
            );
          })}
        </div>

        {canManageStore && !isDemoMode && (
          <div className="pt-3 border-t border-neutral-100">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSeedCurrentStore()}
              className="min-h-[40px] px-4 rounded-xl bg-orange-50 text-[#EE4D2D] text-xs font-semibold hover:bg-orange-100 inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" />
              <span>Isi Menu, Bahan Baku &amp; Resep Contoh ke Outlet Ini</span>
            </button>
          </div>
        )}
      </div>

      {/* Store Settings & Create New Outlet */}
      {canManageStore && !isDemoMode && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <form
            onSubmit={(e) => void handleSaveStoreSettings(e)}
            className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-[#222222]">Pengaturan Pajak &amp; Outlet Aktif</h3>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Nama Outlet</label>
              <input
                type="text"
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">Pajak PB1 (%)</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Service Charge (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={serviceRate}
                  onChange={(e) => setServiceRate(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm tabular-nums"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] px-4 rounded-xl bg-[#EE4D2D] text-white text-xs font-semibold hover:bg-[#d94124]"
            >
              Simpan Pengaturan Outlet
            </button>
          </form>

          {isOwner && (
            <form
              onSubmit={(e) => void handleCreateOutlet(e)}
              className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-3"
            >
              <h3 className="text-sm font-bold text-[#222222] flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#EE4D2D]" />
                <span>Tambah Cabang Outlet Baru</span>
              </h3>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Nama Cabang Baru
                </label>
                <input
                  type="text"
                  required
                  value={newOutletName}
                  onChange={(e) => setNewOutletName(e.target.value)}
                  placeholder="Contoh: Cabang Senopati"
                  className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Kode Cabang
                </label>
                <input
                  type="text"
                  required
                  value={newOutletCode}
                  onChange={(e) => setNewOutletCode(e.target.value.toUpperCase())}
                  placeholder="SNP-02"
                  className="w-full min-h-[42px] rounded-xl border border-neutral-200 px-3 text-sm font-mono-num uppercase"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[42px] px-4 rounded-xl bg-neutral-900 text-white text-xs font-semibold hover:bg-neutral-800 inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Buat Cabang Outlet</span>
              </button>
            </form>
          )}
        </div>
      )}

      {/* Table Management */}
      <div className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#222222] flex items-center gap-2">
          <Utensils className="w-4 h-4 text-[#EE4D2D]" />
          <span>Pengaturan Meja Dine-In ({tables.length})</span>
        </h3>
        {canManageStore && !isDemoMode && (
          <form onSubmit={(e) => void handleAddTable(e)} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              required
              value={tableNumber}
              onChange={(e) => setTableNumber(e.target.value)}
              placeholder="Nomor Meja (e.g. Meja 06)"
              className="min-h-[40px] rounded-xl border border-neutral-200 px-3 text-xs"
            />
            <input
              type="text"
              value={tableArea}
              onChange={(e) => setTableArea(e.target.value)}
              placeholder="Area (Indoor / Outdoor)"
              className="min-h-[40px] rounded-xl border border-neutral-200 px-3 text-xs"
            />
            <input
              type="number"
              min={1}
              max={50}
              value={tableCapacity}
              onChange={(e) => setTableCapacity(e.target.value)}
              placeholder="Kapasitas"
              className="min-h-[40px] rounded-xl border border-neutral-200 px-3 text-xs tabular-nums"
            />
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] rounded-xl bg-[#EE4D2D] text-white text-xs font-semibold hover:bg-[#d94124]"
            >
              + Tambah Meja
            </button>
          </form>
        )}
        <div className="flex flex-wrap gap-2">
          {tables.map((t) => (
            <div
              key={t.id}
              className="px-3 py-2 rounded-xl border border-neutral-200 text-xs flex items-center gap-2"
            >
              <span className="font-semibold text-[#222222]">{t.number}</span>
              <span className="text-neutral-500">
                {t.area} · {t.capacity} kursi · {t.status}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Staff Role Management */}
      {canManageStaff && !isDemoMode && (
        <div className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-[#222222] flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#EE4D2D]" />
              <span>Manajemen Staf &amp; Hak Akses ({staffUsers.length})</span>
            </h3>
            <p className="text-xs text-neutral-500 mt-1">
              Mode UMKM aktif: semua staf dapat menjadi kasir dan mengakses fitur operasional (hanya Owner yang dapat membuat cabang baru &amp; mengatur peran Owner).
            </p>
          </div>
          <form onSubmit={(e) => void handleAddStaff(e)} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input
              type="text"
              required
              value={staffUid}
              onChange={(e) => setStaffUid(e.target.value)}
              placeholder="UID Staf"
              className="min-h-[40px] rounded-xl border border-neutral-200 px-3 text-xs font-mono-num"
            />
            <input
              type="text"
              required
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="Nama Staf"
              className="min-h-[40px] rounded-xl border border-neutral-200 px-3 text-xs"
            />
            <input
              type="email"
              required
              value={staffEmail}
              onChange={(e) => setStaffEmail(e.target.value)}
              placeholder="Email Staf"
              className="min-h-[40px] rounded-xl border border-neutral-200 px-3 text-xs"
            />
            <select
              value={staffRole}
              onChange={(e) => setStaffRole(e.target.value as UserRole)}
              className="min-h-[40px] rounded-xl border border-neutral-200 px-2.5 text-xs bg-white"
            >
              {(Object.keys(ROLE_LABELS) as UserRole[])
                .filter((r) => isOwner || r !== 'OWNER')
                .map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
            </select>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] rounded-xl bg-[#EE4D2D] text-white text-xs font-semibold hover:bg-[#d94124]"
            >
              + Tambah Staf
            </button>
          </form>

          <div className="divide-y divide-neutral-100">
            {staffUsers.map((st) => (
              <div key={st.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <p className="font-semibold text-[#222222]">{st.name}</p>
                  <p className="text-neutral-500">
                    {st.email} · {ROLE_LABELS[st.role]}
                  </p>
                </div>
                <span className="font-semibold text-[#16A34A]">{st.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
