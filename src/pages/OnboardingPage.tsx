import React, { useState } from 'react';
import { Building2, Check, Copy, LogOut, Sparkles, Store } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const OnboardingPage: React.FC = () => {
  const { firebaseUser, createInitialOrganization, logout, refreshProfileAndStores } = useApp();
  const [orgName, setOrgName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [storeCode, setStoreCode] = useState('OUTLET-01');
  const [ownerName, setOwnerName] = useState(firebaseUser?.displayName || '');
  const [seedSample, setSeedSample] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      await createInitialOrganization({
        orgName,
        storeName,
        storeCode,
        ownerName,
        seedSample,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat organisasi.');
    } finally {
      setSubmitting(false);
    }
  };

  const copyUid = async () => {
    if (!firebaseUser?.uid) return;
    await navigator.clipboard.writeText(firebaseUser.uid);
    setCopiedUid(true);
    setTimeout(() => setCopiedUid(false), 2000);
  };

  return (
    <div className="min-h-screen bg-[#F5F5F5] py-8 px-4 flex items-center justify-center">
      <div className="w-full max-w-lg space-y-4">
        <div className="rounded-2xl bg-white border border-neutral-200 p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#EE4D2D] text-white flex items-center justify-center">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-[#222222]">Siapkan Bisnis &amp; Outlet Anda</h1>
                <p className="text-xs text-neutral-500">{firebaseUser?.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="p-2.5 text-neutral-500 hover:text-[#DC2626] rounded-xl hover:bg-neutral-100"
              title="Keluar"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          {errorMsg && (
            <div className="mt-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-[#DC2626]">
              {errorMsg}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                Nama Pemilik / Penanggung Jawab
              </label>
              <input
                type="text"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Nama lengkap Anda"
                className="w-full min-h-[44px] rounded-xl border border-neutral-200 px-3.5 text-sm focus:outline-none focus:border-[#EE4D2D]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                Nama Bisnis / Grup Usaha
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Contoh: Kopi Nusantara Group"
                className="w-full min-h-[44px] rounded-xl border border-neutral-200 px-3.5 text-sm focus:outline-none focus:border-[#EE4D2D]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Nama Outlet Pertama
                </label>
                <div className="relative">
                  <Store className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder="Contoh: Cabang Kemang"
                    className="w-full min-h-[44px] rounded-xl border border-neutral-200 pl-10 pr-3.5 text-sm focus:outline-none focus:border-[#EE4D2D]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Kode Outlet
                </label>
                <input
                  type="text"
                  required
                  value={storeCode}
                  onChange={(e) => setStoreCode(e.target.value.toUpperCase())}
                  placeholder="KMG-01"
                  className="w-full min-h-[44px] rounded-xl border border-neutral-200 px-3.5 text-sm font-mono-num uppercase focus:outline-none focus:border-[#EE4D2D]"
                />
              </div>
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-orange-200 bg-orange-50/60 p-3.5 cursor-pointer">
              <input
                type="checkbox"
                checked={seedSample}
                onChange={(e) => setSeedSample(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#EE4D2D]"
              />
              <div className="text-xs leading-relaxed">
                <span className="font-semibold text-[#222222] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#EE4D2D]" />
                  Isi Menu, Bahan Baku, Resep BOM &amp; Meja Contoh
                </span>
                <span className="text-neutral-600 block mt-0.5">
                  Membuat 8 produk F&amp;B siap jual, 7 bahan baku, resep BOM, dan 5 meja restoran ke Firestore Anda.
                </span>
              </div>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] rounded-xl bg-[#EE4D2D] text-white text-sm font-semibold hover:bg-[#d94124] transition disabled:opacity-60"
            >
              {submitting ? 'Menyiapkan Outlet di Cloud...' : 'Buat Organisasi & Mulai Gunakan POS'}
            </button>
          </form>
        </div>

        <div className="rounded-2xl bg-white border border-neutral-200 p-4 text-xs text-neutral-600 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="font-semibold text-[#222222]">Bergabung sebagai Staf di Outlet Lain?</p>
            <p className="mt-0.5">
              Bagikan User ID Anda ke Owner/Manajer untuk ditambahkan, lalu klik Muat Ulang.
            </p>
            <p className="mt-1 font-mono-num text-[11px] text-neutral-500 break-all">
              UID: {firebaseUser?.uid}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void copyUid()}
              className="px-3 py-2 rounded-xl border border-neutral-200 text-xs font-medium hover:bg-neutral-50 inline-flex items-center gap-1.5"
            >
              {copiedUid ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedUid ? 'Tersalin' : 'Salin UID'}</span>
            </button>
            <button
              type="button"
              onClick={() => void refreshProfileAndStores()}
              className="px-3 py-2 rounded-xl bg-neutral-100 text-xs font-medium hover:bg-neutral-200"
            >
              Cek Akses
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
