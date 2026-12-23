import { FormEvent, useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Lock, Mail, ArrowRight, KeyRound, ArrowLeft, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { api } from '../services/apiClient';
import { signInWithGooglePopup } from '../services/firebaseClient';
import { usePlatform } from '../context/PlatformContext';
import { isValidEmail } from '../utils/validation';
import { navigateTo } from '../utils/router';

export function AdminLoginPage() {
  const { adminUser, setAdminSession } = usePlatform();

  const [checkingBootstrap, setCheckingBootstrap] = useState(true);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [needsClaim, setNeedsClaim] = useState(false);

  const [claimEmail, setClaimEmail] = useState('');
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const checkBootstrap = useCallback(() => {
    setCheckingBootstrap(true);
    setBootstrapError(null);
    api
      .getAdminBootstrapStatus()
      .then((res) => {
        setNeedsClaim(!res.hasClaimedPasscode && !res.hasEnvPasscode);
      })
      .catch((err: any) => {
        setBootstrapError(
          err?.message || 'Unable to reach the admin authentication service. Please check your connection.'
        );
      })
      .finally(() => setCheckingBootstrap(false));
  }, []);

  useEffect(() => {
    if (adminUser) {
      navigateTo('/admin', true);
      return;
    }
    checkBootstrap();
  }, [adminUser, checkBootstrap]);

  const handlePasscodeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading || googleLoading) return;
    setError(null);
    if (!passcode.trim()) {
      setError('Please enter your Super Admin passcode.');
      return;
    }
    if (needsClaim && passcode.trim().length < 8) {
      setError('Passcode must be at least 8 non-space characters.');
      return;
    }

    if (needsClaim && !isValidEmail(claimEmail)) {
      setError('Please enter a valid owner Super Admin email address.');
      return;
    }

    setLoading(true);
    try {
      if (needsClaim) {
        const res = await api.claimAdminPasscode(claimEmail.trim(), passcode.trim());
        setAdminSession(res.token, res.user);
        navigateTo('/admin');
      } else {
        const res = await api.loginAdminPasscode(passcode);
        setAdminSession(res.token, res.user);
        navigateTo('/admin');
      }
    } catch (err: any) {
      setError(err?.message || 'Super Admin authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleAdminSignIn = async () => {
    if (loading || googleLoading) return;
    setError(null);
    setGoogleLoading(true);
    try {
      const { user, idToken } = await signInWithGooglePopup();
      const res = await api.firebaseExchange({
        idToken,
        email: user.email || '',
        displayName: user.displayName || undefined,
        uid: user.uid,
        roleHint: 'admin',
      });
      setAdminSession(res.token, res.user);
      navigateTo('/admin');
    } catch (err: any) {
      setError(
        err?.message ||
          'Google Sign-In is restricted strictly to authorized Super Admin accounts.'
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#141112] text-stone-100 font-sans-clean flex flex-col justify-center px-4 py-12">
      <div className="max-w-md w-full mx-auto space-y-6">
        <button
          type="button"
          onClick={() => navigateTo('/')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-400 hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Return to LoveWish Website</span>
        </button>

        <div className="rounded-2xl border border-stone-800 bg-[#1C181A] p-5 sm:p-8 shadow-2xl space-y-6">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-rose-900/50 border border-rose-700/60 text-rose-300 flex items-center justify-center mx-auto">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h1 className="font-serif-romantic text-2xl sm:text-3xl font-bold text-white">
              Super Admin Portal
            </h1>
            <p className="text-xs text-stone-400 leading-relaxed">
              {needsClaim
                ? 'First-run setup: verify the owner email and establish your encrypted Super Admin passcode.'
                : 'Restricted administrative console for payment verification, pricing, and platform control.'}
            </p>
          </div>

          {checkingBootstrap ? (
            <div className="h-40 rounded-xl bg-stone-800/60 animate-pulse" />
          ) : (
            <>
              {bootstrapError && (
                <div className="p-3.5 rounded-xl bg-amber-950/60 border border-amber-700/60 text-xs text-amber-200 flex items-center justify-between gap-3">
                  <span>{bootstrapError}</span>
                  <button
                    type="button"
                    onClick={checkBootstrap}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-600 text-white font-semibold shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Retry</span>
                  </button>
                </div>
              )}
              <form onSubmit={handlePasscodeSubmit} className="space-y-4">
                {needsClaim && (
                  <div>
                    <label className="block text-xs font-semibold text-stone-300 mb-1.5">
                      Authorized Owner Email
                    </label>
                    <input
                      type="email"
                      required
                      value={claimEmail}
                      onChange={(e) => setClaimEmail(e.target.value)}
                      placeholder="owner@domain.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-700 bg-stone-900 text-sm text-white focus:ring-2 focus:ring-rose-500 focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-stone-300 mb-1.5">
                    {needsClaim ? 'Create Super Admin Passcode (min 8 characters)' : 'Super Admin Passcode'}
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-stone-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPasscode ? 'text' : 'password'}
                      required
                      minLength={needsClaim ? 8 : 1}
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      placeholder={needsClaim ? 'Choose strong admin passcode' : 'Enter admin passcode'}
                      className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-stone-700 bg-stone-900 text-sm text-white focus:ring-2 focus:ring-rose-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                      onClick={() => setShowPasscode((prev) => !prev)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-stone-400 hover:text-white cursor-pointer"
                    >
                      {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-800 text-xs text-rose-200 font-medium">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || googleLoading}
                  className="w-full min-h-[44px] py-3 rounded-xl bg-rose-700 hover:bg-rose-600 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Lock className="w-4 h-4" />
                  <span>
                    {loading
                      ? 'Authenticating...'
                      : needsClaim
                      ? 'Claim Super Admin Access'
                      : 'Sign In as Super Admin'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-stone-800" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="px-2.5 bg-[#1C181A] text-stone-500">or Google Auth</span>
                </div>
              </div>

              <button
                type="button"
                disabled={googleLoading || loading}
                onClick={handleGoogleAdminSignIn}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-stone-700 hover:bg-stone-800 disabled:opacity-50 text-stone-200 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Mail className="w-4 h-4 text-rose-400" />
                <span>
                  {googleLoading ? 'Verifying Google Token...' : 'Continue with Authorized Google Account'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
