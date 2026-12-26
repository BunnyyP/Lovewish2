import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Heart, Lock, Mail, ArrowRight, KeyRound, CheckCircle2, Eye, EyeOff, RefreshCw, AlertCircle, ShieldCheck } from 'lucide-react';
import { PublicNavbar } from '../components/PublicNavbar';
import { api } from '../services/apiClient';
import {
  createOrLinkCustomerWithEmailPassword,
  formatFirebaseAuthError,
  reloadFirebaseUser,
  resetFirebasePassword,
  sendFirebaseVerificationEmail,
  signInFirebaseEmail,
  signInWithGooglePopup,
  signUpFirebaseEmail,
} from '../services/firebaseClient';
import { saveUserProfileToFirestore } from '../services/firestoreService';
import { usePlatform } from '../context/PlatformContext';
import { navigateTo, useAppRoute } from '../utils/router';
import { isValidEmail, isValidPhone } from '../utils/validation';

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

export function CustomerLoginPage({ defaultMode = 'login' }: { defaultMode?: 'login' | 'signup' }) {
  const { setCustomerSession, customerUser, firebaseUser } = usePlatform();
  const [authMode, setAuthMode] = useState<'login' | 'signup'>(defaultMode);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pendingSignupMeta, setPendingSignupMeta] = useState<{ fullName?: string; mobile?: string }>({});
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
    setAuthMode(defaultMode);
  }, [defaultMode]);

  useEffect(() => {
    if (customerUser) {
      navigateTo('/dashboard', true);
    }
  }, [customerUser]);

  const exchangeAndFinishLogin = async (
    fbUser: { uid: string; email: string | null; displayName: string | null },
    idToken: string,
    extra?: { fullName?: string; mobile?: string }
  ) => {
    const exchanged = await api.firebaseExchange({
      idToken,
      email: fbUser.email || '',
      displayName: fbUser.displayName || undefined,
      fullName: extra?.fullName || undefined,
      mobile: extra?.mobile || undefined,
      uid: fbUser.uid,
      roleHint: 'customer',
    });
    // Ensure individual customer profile exists under users/{uid} in Firestore
    await saveUserProfileToFirestore({
      uid: exchanged.user.uid,
      email: exchanged.user.email,
      fullName: exchanged.user.fullName || extra?.fullName || 'Customer',
      mobile: exchanged.user.mobile || extra?.mobile || '',
      role: 'customer',
      status: exchanged.user.status === 'active' ? 'active' : 'pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }).catch(() => {});
    return exchanged;
  };

  const handleResendVerificationFromLogin = async () => {
    if (verifyBusy) return;
    setVerifyBusy(true);
    setVerifyNotice(null);
    try {
      await sendFirebaseVerificationEmail();
      setVerifyNotice('Verification email sent! Open your inbox (or Spam), click the link, then tap "I Verified — Continue".');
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
        const exchanged = await exchangeAndFinishLogin(refreshed, idToken, pendingSignupMeta);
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
      setError('Please enter your email/mobile and password.');
      return;
    }
    setLoading(true);
    try {
      let activeToken: string;
      let activeUser: any;

      if (trimmedId.includes('@')) {
        // Firebase Email/Password is the primary customer authentication method.
        let firebaseHandled = false;
        try {
          const fb = await signInFirebaseEmail(trimmedId, password);
          firebaseHandled = true;
          if (!fb.user.emailVerified) {
            setVerifyNotice(
              'Please verify your email address to protect your account and enable cloud sync. Check your inbox or resend the link below.'
            );
            setError(null);
            return;
          }
          const exchanged = await exchangeAndFinishLogin(fb.user, fb.idToken);
          activeToken = exchanged.token;
          activeUser = exchanged.user;
        } catch (fbErr: any) {
          const fbCode = String(fbErr?.code || '');
          // Only allow legacy backend fallback when no Firebase Auth user exists yet
          // (preserves pre-Firebase accounts without bypassing Firebase on wrong passwords or lockouts).
          const isUnmigratedLegacyCase = !firebaseHandled && fbCode === 'auth/user-not-found';
          if (!isUnmigratedLegacyCase) {
            throw fbErr;
          }
          const res = await api.loginCustomer(trimmedId, password);
          activeToken = res.token;
          activeUser = res.user;
        }
      } else {
        // Mobile number login for existing customers
        const res = await api.loginCustomer(trimmedId, password);
        activeToken = res.token;
        activeUser = res.user;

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
            // Express session stays active; customer can link Email/Password in Dashboard Profile
          }
        }
      }

      setCustomerSession(activeToken, activeUser);
      navigateTo('/dashboard');
    } catch (err: any) {
      setError(
        toFriendlyAuthMessage(
          err,
          'Unable to sign in. Check your email/mobile and password, or reset your password.'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setVerifyNotice(null);

    const cleanName = fullName.trim();
    const cleanEmail = identifier.trim().toLowerCase();
    const cleanMobile = mobile.trim();

    if (cleanName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!isValidEmail(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (cleanMobile && !isValidPhone(cleanMobile)) {
      setError('Please enter a valid 8–15 digit mobile number or leave it blank.');
      return;
    }
    if (password.trim().length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const wasAnonymous = Boolean(firebaseUser?.isAnonymous);
      const { user, idToken } = await createOrLinkCustomerWithEmailPassword(
        cleanEmail,
        password,
        cleanName
      );
      setPendingSignupMeta({ fullName: cleanName, mobile: cleanMobile });

      if (!user.emailVerified) {
        setVerifyNotice(
          wasAnonymous
            ? `Your guest orders are now safely linked to ${cleanEmail}! We sent a verification link to your inbox — click it, then tap "I Verified — Continue".`
            : `Account created for ${cleanEmail}! We sent a verification link to your inbox — click it, then tap "I Verified — Continue".`
        );
        return;
      }

      const exchanged = await exchangeAndFinishLogin(user, idToken, {
        fullName: cleanName,
        mobile: cleanMobile,
      });
      setCustomerSession(exchanged.token, exchanged.user);
      navigateTo('/dashboard');
    } catch (err: any) {
      setError(
        toFriendlyAuthMessage(
          err,
          'Could not create your account right now. Please try again.'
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
      const res = await exchangeAndFinishLogin(user, idToken);
      setCustomerSession(res.token, res.user);
      navigateTo('/dashboard');
    } catch (err: any) {
      setError(
        toFriendlyAuthMessage(
          err,
          'Could not sign in with Google right now. You can use Email/Password instead.'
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
        text: 'Please enter your registered email address or mobile number.',
      });
      return;
    }
    setResetSubmitting(true);
    setResetFeedback(null);
    try {
      let note = 'If an account matches those details, a password reset link has been sent.';
      if (target.includes('@')) {
        try {
          await resetFirebasePassword(target);
          note = 'If an account matches that email, a password reset link has been sent. Please check your inbox and Spam folder.';
        } catch (fbErr: any) {
          const code = String(fbErr?.code || '');
          if (code === 'auth/invalid-email') {
            setResetFeedback({ type: 'error', text: 'Please enter a valid email address.' });
            return;
          }
          if (code === 'auth/operation-not-allowed') {
            note = 'Our team received your reset request and will send a secure reset link.';
          }
        }
      }
      const res = await api.requestPasswordReset(target).catch(() => null);
      if (!target.includes('@') && res?.message) {
        note = res.message;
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

  const isGuestSessionActive = Boolean(firebaseUser?.isAnonymous);

  return (
    <div className="min-h-screen bg-[#FFFDFB] text-stone-900 font-sans-clean">
      <PublicNavbar />

      <main className="max-w-md mx-auto px-4 py-10 sm:py-14">
        <div className="rounded-2xl border border-stone-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
          <div className="text-center space-y-2">
            <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto">
              <Heart className="w-5 h-5 fill-rose-700" />
            </div>
            <h1 className="font-serif-romantic text-2xl sm:text-3xl font-bold text-stone-950">
              {authMode === 'signup' ? 'Create Your Account' : 'Customer Login'}
            </h1>
            <p className="text-xs sm:text-sm text-stone-500">
              {authMode === 'signup'
                ? 'Save your orders, customize surprises, and sync across every device.'
                : 'Sign in with your email and password to manage your LoveWish keepsakes.'}
            </p>
          </div>

          <div className="grid grid-cols-2 p-1 rounded-xl bg-stone-100 border border-stone-200">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setError(null);
                setVerifyNotice(null);
              }}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                authMode === 'login'
                  ? 'bg-white text-stone-950 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('signup');
                setError(null);
                setVerifyNotice(null);
              }}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                authMode === 'signup'
                  ? 'bg-white text-stone-950 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Create Account
            </button>
          </div>

          {authMode === 'signup' && isGuestSessionActive && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>
                Guest session detected — creating an account links your existing orders and payment records directly to your new login without losing anything.
              </span>
            </div>
          )}

          {authMode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Email Address (or Mobile Number)
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="you@example.com or 9876543210"
                  autoComplete="username"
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
                      setResetIdentifier(identifier);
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
                    autoComplete="current-password"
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
                        I Verified — Continue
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
          ) : (
            <form onSubmit={handleSignup} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                  autoComplete="name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">Email Address</label>
                <input
                  type="email"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Mobile Number <span className="font-normal text-stone-400">(optional)</span>
                </label>
                <input
                  type="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="e.g. 9876543210"
                  autoComplete="tel"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    autoComplete="new-password"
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

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">Confirm Password</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  autoComplete="new-password"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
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
                        `Verify ${firebaseUser?.email} to complete setup and enable cloud sync.`}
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
                        I Verified — Continue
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
                <span>
                  {loading
                    ? isGuestSessionActive
                      ? 'Linking Account...'
                      : 'Creating Account...'
                    : isGuestSessionActive
                    ? 'Link & Save My Account'
                    : 'Create Account'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-stone-200" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="px-2.5 bg-white text-stone-400">or optional Google sign-in</span>
            </div>
          </div>

          <button
            type="button"
            disabled={googleLoading || loading}
            onClick={handleGoogleSignIn}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-stone-300 hover:bg-stone-50 disabled:opacity-50 text-stone-800 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Mail className="w-4 h-4 text-rose-700" />
            <span>{googleLoading ? 'Connecting Google...' : 'Continue with Google (Optional)'}</span>
          </button>

          <div className="pt-4 border-t border-stone-100 text-center space-y-2 text-xs text-stone-500">
            <p>
              Want to order first without creating an account?{' '}
              <button
                type="button"
                onClick={() => navigateTo('/order')}
                className="text-rose-700 font-semibold hover:underline cursor-pointer"
              >
                Start a guest order
              </button>
            </p>
            <p>
              Paid projects unlock automatically once Super Admin verifies your UPI payment.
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
              Enter your registered email address to receive a password reset link (or mobile number for admin-assisted reset).
            </p>
            <form onSubmit={handleRequestReset} className="space-y-3">
              <input
                type="text"
                required
                value={resetIdentifier}
                onChange={(e) => setResetIdentifier(e.target.value)}
                placeholder="you@example.com or mobile number"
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
                  {resetSubmitting ? 'Sending...' : 'Send Reset Link'}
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
  const [existingAccountMode, setExistingAccountMode] = useState(false);
  const [existingPassword, setExistingPassword] = useState('');
  const [resetSentNote, setResetSentNote] = useState<string | null>(null);
  const [sendingReset, setSendingReset] = useState(false);
  const [linkingGoogle, setLinkingGoogle] = useState(false);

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

  const finishSetupWithFirebaseToken = async (
    fbUser: { emailVerified: boolean; email: string | null },
    firebaseIdToken: string,
    pwForServer: string
  ) => {
    const res = await api.completeSetup(token, pwForServer, firebaseIdToken);
    setCustomerSession(res.sessionToken, res.user);
    if (res.emailVerificationRequired || !fbUser.emailVerified) {
      setSetupResultNote(
        `Your account (${fbUser.email || info?.email || ''}) is linked! Please click the verification link in your inbox (check Spam too), then tap "I Verified — Refresh Status" in your dashboard Profile tab to enable live cloud sync.`
      );
      return;
    }
    navigateTo('/dashboard');
  };

  const handleLinkExistingFirebase = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || !info?.email) return;
    setError(null);
    setResetSentNote(null);
    if (!existingPassword) {
      setError('Please enter your existing Firebase password to reuse your account.');
      return;
    }
    setSubmitting(true);
    try {
      const fb = await signInFirebaseEmail(info.email, existingPassword);
      await finishSetupWithFirebaseToken(fb.user, fb.idToken, existingPassword);
    } catch (fbErr: any) {
      setError(
        toFriendlyAuthMessage(
          fbErr,
          'Could not sign in with that existing password. Use "Send Firebase Password Reset Email" below if you forgot it.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLinkExistingGoogle = async () => {
    if (linkingGoogle || !info?.email) return;
    setError(null);
    setResetSentNote(null);
    setLinkingGoogle(true);
    try {
      const { user, idToken } = await signInWithGooglePopup();
      if ((user.email || '').toLowerCase() !== info.email.toLowerCase()) {
        setError(`Please select the Google account matching ${info.email} to link this order safely.`);
        return;
      }
      await finishSetupWithFirebaseToken(user, idToken, '');
    } catch (fbErr: any) {
      setError(toFriendlyAuthMessage(fbErr, 'Could not link Google account.'));
    } finally {
      setLinkingGoogle(false);
    }
  };

  const handleSendExistingReset = async () => {
    if (sendingReset || !info?.email) return;
    setError(null);
    setResetSentNote(null);
    setSendingReset(true);
    try {
      await resetFirebasePassword(info.email);
      setResetSentNote(
        `A Firebase password reset link has been sent to ${info.email}. Reset your password there, then return to this setup link and sign in with your new password.`
      );
    } catch (fbErr: any) {
      setError(toFriendlyAuthMessage(fbErr, 'Could not send reset email right now.'));
    } finally {
      setSendingReset(false);
    }
  };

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
      const isSynthetic =
        Boolean(info?.hasSyntheticEmail) ||
        Boolean(info?.email && info.email.endsWith('@customer.lovewish.local'));

      if (info?.email && !isSynthetic) {
        try {
          // Upgrades the current Anonymous guest UID in place when opened on the same browser;
          // otherwise creates one unique Firebase Email/Password account and sends verification email.
          const fb = await createOrLinkCustomerWithEmailPassword(info.email, password, info.fullName);
          await finishSetupWithFirebaseToken(fb.user, fb.idToken, password);
          return;
        } catch (fbErr: any) {
          const code = String(fbErr?.code || '');
          if (code === 'auth/email-already-in-use' || code === 'auth/credential-already-in-use') {
            // Never create a duplicate account or silently fall back to legacy Express-only password!
            setExistingAccountMode(true);
            setExistingPassword('');
            setError(
              `A Firebase account already exists for ${info.email}. Sign in below (or reset your password) to link this order to your existing account without losing anything.`
            );
            return;
          }
          if (code === 'auth/operation-not-allowed') {
            setError(
              'Firebase Email/Password sign-in is not yet enabled in Firebase Console. Please contact LoveWish support before completing setup.'
            );
            return;
          }
          setError(
            toFriendlyAuthMessage(
              fbErr,
              'Could not configure your Firebase Email/Password login. Please try again.'
            )
          );
          return;
        }
      }

      // Synthetic / no-email legacy account path (kept for backward compatibility)
      const res = await api.completeSetup(token, password);
      setCustomerSession(res.sessionToken, res.user);
      navigateTo('/dashboard');
    } catch (err: any) {
      setError(toFriendlyAuthMessage(err, 'Unable to complete account setup.'));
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
              ) : existingAccountMode ? (
                <form onSubmit={handleLinkExistingFirebase} className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
                    <p className="font-semibold">Existing Account Found — Reuse Your Login</p>
                    <p>
                      To avoid duplicate accounts, sign in with your existing password for{' '}
                      <span className="font-mono font-semibold">{info.email}</span> to attach order{' '}
                      <span className="font-mono font-semibold">{info.orderCode}</span>.
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Existing Firebase Password
                    </label>
                    <input
                      type="password"
                      required
                      value={existingPassword}
                      onChange={(e) => setExistingPassword(e.target.value)}
                      placeholder="Enter your existing password"
                      autoComplete="current-password"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
                    />
                  </div>
                  {error && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
                      {error}
                    </div>
                  )}
                  {resetSentNote && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-medium">
                      {resetSentNote}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={submitting || linkingGoogle}
                    className="w-full min-h-[44px] py-3 rounded-xl bg-rose-700 hover:bg-rose-600 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                  >
                    {submitting ? 'Linking Order...' : 'Sign In & Link My Order'}
                  </button>
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      disabled={linkingGoogle || submitting}
                      onClick={handleLinkExistingGoogle}
                      className="w-full min-h-[40px] py-2 rounded-xl border border-stone-300 hover:bg-stone-50 text-stone-800 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {linkingGoogle ? 'Connecting Google...' : 'Continue with Google (Same Email)'}
                    </button>
                    <button
                      type="button"
                      disabled={sendingReset}
                      onClick={handleSendExistingReset}
                      className="w-full min-h-[40px] py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {sendingReset ? 'Sending Reset Email...' : 'Send Firebase Password Reset Email'}
                    </button>
                  </div>
                </form>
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
