import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Heart, Lock, Mail, ArrowRight, KeyRound, CheckCircle2, Eye, EyeOff, RefreshCw, AlertCircle } from 'lucide-react';
import { PublicNavbar } from '../components/PublicNavbar';
import { api } from '../services/apiClient';
import {
  formatFirebaseAuthError,
  reloadFirebaseUser,
  resetFirebasePassword,
  sendFirebaseVerificationEmail,
  signInFirebaseEmail,
  signInWithGooglePopup,
  signUpFirebaseEmail,
} from '../services/firebaseClient';
import { usePlatform } from '../context/PlatformContext';
import { navigateTo, useAppRoute } from '../utils/router';

function toFriendlyAuthMessage(err: unknown, fallback: string): string {
  const errObj = err as { code?: unknown; message?: unknown } | null;
  if (errObj && typeof errObj.code === 'string' && errObj.code.startsWith('auth/')) {
    return formatFirebaseAuthError(err).message;
  }
  if (errObj && typeof errObj.message === 'string' && errObj.message.trim()) {
    return errObj.message;
  }
  return fallback;
}

export function CustomerLoginPage() {
  const { setCustomerSession, customerUser, firebaseUser } = usePlatform();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [verifyBusy, setVerifyBusy] = useState(false);

  const [showResetModal, setShowResetModal] = useState(false);
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetFeedback, setResetFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [resetSubmitting, setResetSubmitting] = useState(false);

  useEffect(() => {
    if (customerUser) {
      navigateTo('/dashboard', true);
    }
  }, [customerUser]);

  const handleResendVerificationFromLogin = async () => {
    if (verifyBusy) return;
    setVerifyBusy(true);
    setVerifyNotice(null);
    try {
      await sendFirebaseVerificationEmail();
      setVerifyNotice('Verification email sent! Open your inbox, click the link, then tap "I Verified — Check Again".');
    } catch (err: any) {
      setVerifyNotice(toFriendlyAuthMessage(err, 'Could not send verification email right now.'));
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleCheckVerifiedFromLogin = async () => {
    if (verifyBusy) return;
    setVerifyBusy(true);
    setVerifyNotice(null);
    try {
      const refreshed = await reloadFirebaseUser();
      if (refreshed?.emailVerified) {
        const idToken = await refreshed.getIdToken(true);
        const exchanged = await api.firebaseExchange({
          idToken,
          email: refreshed.email || '',
          displayName: refreshed.displayName || undefined,
          uid: refreshed.uid,
          roleHint: 'customer',
        });
        setCustomerSession(exchanged.token, exchanged.user);
        navigateTo('/dashboard');
        return;
      }
      setVerifyNotice('Email is not verified yet. Please click the verification link in your inbox (check Spam too) and try again.');
    } catch (err: any) {
      setVerifyNotice(toFriendlyAuthMessage(err, 'Could not verify your account status yet.'));
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setVerifyNotice(null);
    const trimmedId = identifier.trim();
    if (!trimmedId || !password) {
      setError('Please enter your mobile/email and password.');
      return;
    }
    setLoading(true);
    try {
      let activeToken: string;
      let activeUser: any;
      try {
        const res = await api.loginCustomer(trimmedId, password);
        activeToken = res.token;
        activeUser = res.user;

        // Silently sync Firebase Email/Password session for non-synthetic emails (works for both email and mobile login)
        const targetEmail = (activeUser?.email || '').trim().toLowerCase();
        const isSynthetic =
          Boolean(activeUser?.hasSyntheticEmail) ||
          targetEmail.endsWith('@customer.lovewish.local');
        if (targetEmail && !isSynthetic) {
          try {
            const fb = await signInFirebaseEmail(targetEmail, password);
            if (fb.user.emailVerified) {
              const linked = await api.firebaseLink(fb.idToken).catch(() => null);
              if (linked?.user) {
                activeToken = linked.token;
                activeUser = linked.user;
              }
            }
          } catch {
            // Express session remains active; customer can still access studio or link Google/verify email
          }
        }
      } catch (serverErr: any) {
        // Cold-restart recovery fallback: if server forgot ephemeral store.json, authenticate via Firebase Email/Password directly
        if (trimmedId.includes('@')) {
          try {
            const fb = await signInFirebaseEmail(trimmedId, password);
            if (!fb.user.emailVerified) {
              setVerifyNotice(
                'Your Firebase account exists, but your email is not verified yet. Please verify your email below to unlock cloud sync.'
              );
              setError(null);
              return;
            }
            const exchanged = await api.firebaseExchange({
              idToken: fb.idToken,
              email: fb.user.email || trimmedId,
              displayName: fb.user.displayName || undefined,
              uid: fb.user.uid,
              roleHint: 'customer',
            });
            activeToken = exchanged.token;
            activeUser = exchanged.user;
          } catch (fbErr: any) {
            const fbCode = String(fbErr?.code || '');
            if (fbCode === 'auth/operation-not-allowed') {
              throw serverErr;
            }
            if (fbCode && fbCode !== 'auth/invalid-credential' && fbCode !== 'auth/user-not-found' && fbCode !== 'auth/wrong-password') {
              throw new Error(toFriendlyAuthMessage(fbErr, serverErr?.message || 'Unable to sign in.'));
            }
            throw serverErr;
          }
        } else {
          throw serverErr;
        }
      }

      setCustomerSession(activeToken, activeUser);
      navigateTo('/dashboard');
    } catch (err: any) {
      setError(
        toFriendlyAuthMessage(
          err,
          'Unable to sign in. Check your credentials or payment verification status.'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (googleLoading) return;
    setError(null);
    setVerifyNotice(null);
    setGoogleLoading(true);
    try {
      const { user, idToken } = await signInWithGooglePopup();
      if (!user.emailVerified) {
        setVerifyNotice('Your Google email must be verified before continuing. Please verify it and try again.');
        return;
      }
      const res = await api.firebaseExchange({
        idToken,
        email: user.email || '',
        displayName: user.displayName || undefined,
        uid: user.uid,
        roleHint: 'customer',
      });
      setCustomerSession(res.token, res.user);
      navigateTo('/dashboard');
    } catch (err: any) {
      setError(
        toFriendlyAuthMessage(
          err,
          'Google sign-in requires an active, payment-verified LoveWish customer account matching your email.'
        )
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleRequestReset = async (e: FormEvent) => {
    e.preventDefault();
    if (resetSubmitting) return;
    const target = resetIdentifier.trim();
    if (!target) {
      setResetFeedback({
        type: 'error',
        text: 'Please enter your registered mobile number or email.',
      });
      return;
    }
    setResetSubmitting(true);
    setResetFeedback(null);
    try {
      const res = await api.requestPasswordReset(target);
      let note = res.message || 'Password reset request sent.';
      if (target.includes('@')) {
        try {
          await resetFirebasePassword(target);
          note = 'If an account matches that email, a Firebase password reset link has been sent (check inbox & Spam). Our team also received your reset request.';
        } catch (fbErr: any) {
          const code = String(fbErr?.code || '');
          if (code === 'auth/operation-not-allowed') {
            note = `${note} (Note: Email/Password reset links are currently handled by LoveWish Admin support.)`;
          }
        }
      }
      setResetFeedback({
        type: 'success',
        text: note,
      });
    } catch (err: any) {
      setResetFeedback({
        type: 'error',
        text: toFriendlyAuthMessage(err, 'Unable to process password reset request.'),
      });
    } finally {
      setResetSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFDFB] text-stone-900 font-sans-clean">
      <PublicNavbar />

      <main className="max-w-md mx-auto px-4 py-12 sm:py-16">
        <div className="rounded-2xl border border-stone-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
          <div className="text-center space-y-2">
            <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto">
              <Heart className="w-5 h-5 fill-rose-700" />
            </div>
            <h1 className="font-serif-romantic text-2xl sm:text-3xl font-bold text-stone-950">
              Customer Login
            </h1>
            <p className="text-xs sm:text-sm text-stone-500">
              Sign in to customize your surprise keepsake and manage your sharing links.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                Mobile Number or Email
              </label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="e.g. 9876543210 or you@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-stone-700">Password</label>
                <button
                  type="button"
                  onClick={() => {
                    setShowResetModal(true);
                    setResetFeedback(null);
                  }}
                  className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3.5 py-2.5 pr-11 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
                {error}
              </div>
            )}

            {(verifyNotice || (firebaseUser && !firebaseUser.emailVerified && !firebaseUser.isAnonymous)) && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2.5">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    {verifyNotice ||
                      `Your email (${firebaseUser?.email}) needs verification to enable direct cloud sync.`}
                  </span>
                </div>
                {firebaseUser && !firebaseUser.emailVerified && !firebaseUser.isAnonymous && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={verifyBusy}
                      onClick={handleResendVerificationFromLogin}
                      className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {verifyBusy ? 'Working...' : 'Resend Verification Email'}
                    </button>
                    <button
                      type="button"
                      disabled={verifyBusy}
                      onClick={handleCheckVerifiedFromLogin}
                      className="px-3 py-1.5 rounded-lg bg-amber-800 hover:bg-amber-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      I Verified — Check Again
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="w-full min-h-[44px] py-3 rounded-xl bg-rose-700 hover:bg-rose-600 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <span>{loading ? 'Signing In...' : 'Sign In to Dashboard'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-stone-200" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="px-2.5 bg-white text-stone-400">or continue with</span>
            </div>
          </div>

          <button
            type="button"
            disabled={googleLoading || loading}
            onClick={handleGoogleSignIn}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-stone-300 hover:bg-stone-50 disabled:opacity-50 text-stone-800 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Mail className="w-4 h-4 text-rose-700" />
            <span>{googleLoading ? 'Connecting Google...' : 'Sign in with Google'}</span>
          </button>

          <div className="pt-4 border-t border-stone-100 text-center space-y-2 text-xs text-stone-500">
            <p>
              New to LoveWish?{' '}
              <button
                type="button"
                onClick={() => navigateTo('/order')}
                className="text-rose-700 font-semibold hover:underline cursor-pointer"
              >
                Create an order first
              </button>
            </p>
            <p>
              Just paid via UPI? Wait for verification — we&apos;ll send your Login ID &amp; Password on WhatsApp.
            </p>
          </div>
        </div>
      </main>

      {/* Forgot Password Modal */}
      {showResetModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowResetModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-sm w-full max-h-[90dvh] overflow-y-auto bg-white rounded-2xl border border-stone-200 p-5 sm:p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-rose-700" />
              <h2 className="font-serif-romantic text-xl font-bold text-stone-950">
                Reset Password
              </h2>
            </div>
            <p className="text-xs text-stone-600 leading-relaxed">
              Enter your registered mobile number or email. Our Super Admin team will issue a secure one-time password reset link for your account.
            </p>
            <form onSubmit={handleRequestReset} className="space-y-3">
              <input
                type="text"
                required
                value={resetIdentifier}
                onChange={(e) => setResetIdentifier(e.target.value)}
                placeholder="Mobile number or email"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
              />
              {resetFeedback && (
                <div
                  className={`p-3 rounded-xl border text-xs font-medium ${
                    resetFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {resetFeedback.text}
                </div>
              )}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowResetModal(false)}
                  className="flex-1 min-h-[42px] py-2.5 rounded-xl border border-stone-300 text-xs font-semibold text-stone-700 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={resetSubmitting}
                  className="flex-1 min-h-[42px] py-2.5 rounded-xl bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {resetSubmitting ? 'Sending...' : 'Request Reset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function SetupPasswordPage() {
  const { query } = useAppRoute();
  const { setCustomerSession } = usePlatform();
  const token = query.get('token') || '';

  const [loading, setLoading] = useState(true);
  const [info, setInfo] = useState<{
    email: string;
    mobile: string;
    fullName: string;
    orderCode: string;
    purpose?: 'setup' | 'reset';
    hasSyntheticEmail?: boolean;
  } | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [setupResultNote, setSetupResultNote] = useState<string | null>(null);

  const loadSetupInfo = useCallback(() => {
    if (!token) {
      setError('Missing account setup token. Please open the exact link sent after payment verification.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    api
      .getSetupInfo(token)
      .then((res) => setInfo(res))
      .catch((err) => setError(err?.message || 'This setup link is invalid or has already been used.'))
      .finally(() => setLoading(false));
  }, [token]);

  useEffect(() => {
    loadSetupInfo();
  }, [loadSetupInfo]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSetupResultNote(null);
    if (password.trim().length < 6) {
      setError('Password must be at least 6 non-space characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      let firebaseIdToken: string | undefined;
      let fbNotice: string | null = null;
      const isSynthetic =
        Boolean(info?.hasSyntheticEmail) ||
        Boolean(info?.email && info.email.endsWith('@customer.lovewish.local'));
      if (info?.email && !isSynthetic) {
        try {
          const fb = await signUpFirebaseEmail(info.email, password, info.fullName);
          firebaseIdToken = fb.idToken;
        } catch (fbErr: any) {
          if (fbErr?.code === 'auth/email-already-in-use') {
            try {
              const fb = await signInFirebaseEmail(info.email, password);
              firebaseIdToken = fb.idToken;
            } catch {
              fbNotice =
                'Your LoveWish password was updated. To sync Firebase Cloud directly, you can also sign in with Google or use Forgot Password.';
            }
          } else if (fbErr?.code === 'auth/operation-not-allowed') {
            fbNotice =
              'Your LoveWish password is active. Note: direct Firebase Email/Password sign-up is not yet enabled — connect Google Cloud Sync in your dashboard for live cloud backup.';
          } else {
            fbNotice = toFriendlyAuthMessage(
              fbErr,
              'Your LoveWish password was saved, though cloud identity linking can be completed in your dashboard.'
            );
          }
        }
      }
      const res = await api.completeSetup(token, password, firebaseIdToken);
      setCustomerSession(res.sessionToken, res.user);
      if (res.emailVerificationRequired) {
        setSetupResultNote(
          'Password saved! Please check your inbox to verify your email address, then click "I Verified — Refresh Status" in your dashboard Profile tab.'
        );
        return;
      }
      if (fbNotice && !res.firebaseLinked) {
        setSetupResultNote(fbNotice);
        return;
      }
      navigateTo('/dashboard');
    } catch (err: any) {
      setError(toFriendlyAuthMessage(err, 'Unable to set password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFDFB] text-stone-900 font-sans-clean">
      <PublicNavbar />

      <main className="max-w-md mx-auto px-4 py-12 sm:py-16">
        <div className="rounded-2xl border border-stone-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
          {loading ? (
            <div className="h-56 rounded-xl bg-stone-100 animate-pulse" />
          ) : error && !info ? (
            <div className="text-center space-y-4">
              <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto">
                <Lock className="w-5 h-5" />
              </div>
              <h1 className="font-serif-romantic text-2xl font-bold text-stone-950">
                Setup Link Unavailable
              </h1>
              <p className="text-sm text-stone-600">{error}</p>
              <div className="flex flex-col gap-2.5">
                {token && (
                  <button
                    type="button"
                    onClick={loadSetupInfo}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-sm font-semibold cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Try Again</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigateTo('/login')}
                  className={`w-full min-h-[44px] py-2.5 rounded-xl text-sm font-semibold cursor-pointer ${
                    token
                      ? 'border border-stone-200 text-stone-700 hover:bg-stone-50'
                      : 'bg-rose-700 hover:bg-rose-600 text-white'
                  }`}
                >
                  Go to Customer Login
                </button>
              </div>
            </div>
          ) : info ? (
            <>
              <div className="text-center space-y-2">
                <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <h1 className="font-serif-romantic text-2xl sm:text-3xl font-bold text-stone-950">
                  {info.purpose === 'reset' ? 'Reset Your Password' : 'Activate Your LoveWish Account'}
                </h1>
                <p className="text-xs sm:text-sm text-stone-600">
                  {info.purpose === 'reset' ? (
                    <>
                      Welcome back, <strong>{info.fullName}</strong>! Set a new private password for your LoveWish account.
                    </>
                  ) : (
                    <>
                      Welcome, <strong>{info.fullName}</strong>! Create a private password to unlock your dashboard for order{' '}
                      <span className="font-mono font-semibold">{info.orderCode}</span>.
                    </>
                  )}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 text-xs space-y-1 text-stone-700">
                <div>
                  <span className="text-stone-500">Login Mobile: </span>
                  <span className="font-mono font-semibold break-all">{info.mobile || '—'}</span>
                </div>
                <div>
                  <span className="text-stone-500">Login Email: </span>
                  <span className="font-mono font-semibold break-all">{info.email}</span>
                </div>
                {(info.hasSyntheticEmail || info.email.endsWith('@customer.lovewish.local')) && (
                  <p className="text-[11px] text-amber-800 pt-1">
                    No real email was provided on this order. After logging in, connect a verified Google account in your dashboard for durable cross-device cloud sync.
                  </p>
                )}
              </div>

              {setupResultNote ? (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 font-medium leading-relaxed">
                    {setupResultNote}
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('/dashboard')}
                    className="w-full min-h-[44px] py-3 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-sm font-semibold cursor-pointer transition-colors"
                  >
                    Continue to My Dashboard
                  </button>
                </div>
              ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Create Password (minimum 6 characters)
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Choose a strong password"
                      className="w-full px-3.5 py-2.5 pr-11 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-stone-400 hover:text-stone-700 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full px-3.5 py-2.5 pr-11 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-stone-400 hover:text-stone-700 cursor-pointer"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[44px] py-3 rounded-xl bg-rose-700 hover:bg-rose-600 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer transition-colors"
                >
                  {submitting
                    ? info.purpose === 'reset'
                      ? 'Saving New Password...'
                      : 'Activating Account...'
                    : info.purpose === 'reset'
                    ? 'Save New Password & Sign In'
                    : 'Save Password & Enter Studio'}
                </button>
              </form>
              )}
            </>
          ) : null}
        </div>
      </main>
    </div>
  );
}
