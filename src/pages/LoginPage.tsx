import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { Eye, EyeOff, Lock, Mail, RefreshCw, ShieldCheck, Store, User } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { useApp } from '../context/AppContext';
import { PWAInstallButton } from '../components/PWAInstallButton';

export const LoginPage: React.FC = () => {
  const { firebaseUser, enterDemoMode, refreshProfileAndStores } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      await refreshProfileAndStores();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        if (!cred.user.emailVerified) {
          setInfoMsg('Email Anda belum diverifikasi. Silakan cek kotak masuk email Anda.');
        } else {
          await refreshProfileAndStores();
        }
      } else {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim() });
        }
        await sendEmailVerification(cred.user);
        setInfoMsg('Akun berhasil dibuat! Tautan verifikasi telah dikirim ke email Anda.');
      }
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : '';
      if (raw.includes('auth/operation-not-allowed')) {
        setErrorMsg(
          'Login Email & Password belum diaktifkan di Firebase Console. Aktifkan di Firebase Console > Authentication > Sign-in method > Email/Password, atau gunakan tombol Masuk dengan Google di bawah.'
        );
      } else if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
        setErrorMsg('Email atau kata sandi tidak sesuai.');
      } else if (raw.includes('auth/email-already-in-use')) {
        setErrorMsg('Email sudah terdaftar. Silakan masuk.');
      } else if (raw.includes('auth/weak-password')) {
        setErrorMsg('Kata sandi minimal 6 karakter.');
      } else {
        setErrorMsg(raw || 'Gagal memproses autentikasi.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerification = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    setErrorMsg('');
    try {
      await reload(auth.currentUser);
      if (auth.currentUser.emailVerified) {
        await refreshProfileAndStores();
      } else {
        setInfoMsg('Email masih belum terverifikasi. Klik tautan di email Anda lalu coba lagi.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memeriksa status verifikasi.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    try {
      await sendEmailVerification(auth.currentUser);
      setInfoMsg('Email verifikasi baru telah dikirim.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim ulang email.');
    } finally {
      setLoading(false);
    }
  };

  // Show email verification gate if logged in via email/password but unverified
  if (firebaseUser && !firebaseUser.emailVerified) {
    return (
      <div className="min-h-screen bg-[#F5F5F5] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 p-6 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-orange-50 text-[#EE4D2D] flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-[#222222]">Verifikasi Email Diperlukan</h1>
          <p className="mt-2 text-sm text-neutral-600">
            Kami membutuhkan email terverifikasi untuk akun <strong>{firebaseUser.email}</strong> demi
            keamanan transaksi kasir dan data outlet.
          </p>
          {infoMsg && (
            <div className="mt-4 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-800">
              {infoMsg}
            </div>
          )}
          {errorMsg && (
            <div className="mt-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-[#DC2626]">
              {errorMsg}
            </div>
          )}
          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              onClick={() => void handleCheckVerification()}
              disabled={loading}
              className="w-full min-h-[44px] rounded-xl bg-[#EE4D2D] text-white text-sm font-semibold hover:bg-[#d94124] flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Saya Sudah Verifikasi</span>
            </button>
            <button
              type="button"
              onClick={() => void handleResendVerification()}
              disabled={loading}
              className="w-full min-h-[44px] rounded-xl border border-neutral-200 bg-white text-[#222222] text-sm font-medium hover:bg-neutral-50"
            >
              Kirim Ulang Email Verifikasi
            </button>
            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="w-full min-h-[40px] text-xs font-medium text-neutral-500 hover:text-[#222222]"
            >
              Keluar dan Gunakan Akun Lain
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-orange-50/60 via-[#F7F7F8] to-[#F7F7F8] flex flex-col justify-center py-8 px-4">
      <div className="mx-auto w-full max-w-md">
        <div className="text-center mb-6">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-[#EE4D2D] to-[#FF7337] text-white flex items-center justify-center shadow-md shadow-[#EE4D2D]/25">
            <Store className="w-7 h-7" />
          </div>
          <h1 className="mt-3.5 text-2xl font-extrabold tracking-tight text-[#18181B]">
            RetailHub POS
          </h1>
          <p className="mt-1 text-sm text-neutral-500">
            Kasir Praktis, Resep &amp; Stok untuk UMKM Kuliner
          </p>
        </div>

        <div className="rounded-3xl bg-white border border-neutral-200/80 p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-neutral-100 mb-5">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
              }}
              className={`min-h-[40px] rounded-lg text-sm font-semibold transition ${
                mode === 'login' ? 'bg-white text-[#EE4D2D] shadow-sm' : 'text-neutral-600'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg('');
              }}
              className={`min-h-[40px] rounded-lg text-sm font-semibold transition ${
                mode === 'register' ? 'bg-white text-[#EE4D2D] shadow-sm' : 'text-neutral-600'
              }`}
            >
              Daftar Akun
            </button>
          </div>

          {errorMsg && (
            <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-[#DC2626] leading-relaxed">
              {errorMsg}
            </div>
          )}
          {infoMsg && (
            <div className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-[#16A34A] leading-relaxed">
              {infoMsg}
            </div>
          )}

          <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3.5">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Nama Lengkap
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Nadia Kusuma"
                    className="w-full min-h-[44px] rounded-xl border border-neutral-200 pl-10 pr-3.5 text-sm focus:outline-none focus:border-[#EE4D2D]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="kasir@kedaianda.id"
                  className="w-full min-h-[44px] rounded-xl border border-neutral-200 pl-10 pr-3.5 text-sm focus:outline-none focus:border-[#EE4D2D]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">Kata Sandi</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full min-h-[44px] rounded-xl border border-neutral-200 pl-10 pr-11 text-sm focus:outline-none focus:border-[#EE4D2D]"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-neutral-400 hover:text-neutral-700"
                  aria-label="Tampilkan sandi"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[46px] rounded-xl bg-[#EE4D2D] text-white text-sm font-semibold hover:bg-[#d94124] active:scale-[0.99] transition disabled:opacity-60"
            >
              {loading
                ? 'Memproses...'
                : mode === 'login'
                  ? 'Masuk dengan Email'
                  : 'Daftar Akun Baru'}
            </button>
          </form>

          <div className="relative my-5">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-neutral-200" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-white px-3 text-neutral-500">atau</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleGoogleSignIn()}
            disabled={loading}
            className="w-full min-h-[46px] rounded-xl border border-neutral-200 bg-white text-[#222222] text-sm font-semibold hover:bg-neutral-50 flex items-center justify-center gap-2.5 transition disabled:opacity-60"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>Masuk dengan Google</span>
          </button>

          <div className="mt-5 pt-4 border-t border-neutral-100 space-y-2.5">
            <button
              type="button"
              onClick={enterDemoMode}
              className="w-full min-h-[44px] rounded-xl bg-orange-50 text-[#EE4D2D] text-xs font-semibold hover:bg-orange-100 transition"
            >
              Buka Pratinjau UI (Mode Demo Lokal)
            </button>
            <PWAInstallButton />
          </div>
        </div>
      </div>
    </div>
  );
};
