import { FormEvent, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Heart, ShieldCheck, Calendar, AlertCircle, RefreshCw, LogIn } from 'lucide-react';
import { PublicNavbar } from '../components/PublicNavbar';
import { CategoryIcon } from '../components/CategoryIcon';
import { usePlatform } from '../context/PlatformContext';
import { api } from '../services/apiClient';
import {
  signInWithGooglePopup,
  signInFirebaseAnonymously,
  formatFriendlyAppError,
} from '../services/firebaseClient';
import {
  createOrderAndPaymentInFirestore,
  createGuestOrderAndPaymentInFirestore,
  sha256HexClient,
} from '../services/firestoreService';
import { getCanonicalSpec } from '../utils/catalogLock';
import { isValidEmail, isValidPhone } from '../utils/validation';
import { navigateBack, navigateTo, useAppRoute } from '../utils/router';

export function OrderCheckoutPage() {
  const {
    categories,
    packages,
    bootstrapLoading,
    bootstrapError,
    refreshBootstrap,
    firebaseUser,
    firebaseAuthReady,
    customerUser,
    setCustomerSession,
  } = usePlatform();
  const { query } = useAppRoute();
  const [retryingCatalog, setRetryingCatalog] = useState(false);
  const [signingInGoogle, setSigningInGoogle] = useState(false);
  const pendingOrderRef = useRef<{
    fingerprint: string;
    orderRes: Awaited<ReturnType<typeof api.createOrder>>;
    uid: string;
    isAnon: boolean;
    tokenHash?: string;
    email: string;
    fullName: string;
    mobile: string;
    createdAtIso: string;
  } | null>(null);

  const handleRetryCatalog = async () => {
    if (retryingCatalog) return;
    setRetryingCatalog(true);
    try {
      await refreshBootstrap();
    } finally {
      setRetryingCatalog(false);
    }
  };

  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [partnerName, setPartnerName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [packageId, setPackageId] = useState('');
  const [occasionDate, setOccasionDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [relationshipNote, setRelationshipNote] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    customerName?: string;
    customerMobile?: string;
    partnerName?: string;
    customerEmail?: string;
  }>({});

  useEffect(() => {
    const qCat = query.get('category');
    const qPkg = query.get('package');
    if (qCat && categories.some((c) => c.id === qCat || c.slug === qCat)) {
      const matched = categories.find((c) => c.id === qCat || c.slug === qCat);
      if (matched) setCategoryId(matched.id);
    } else if (!categoryId && categories.length > 0) {
      setCategoryId(categories[0].id);
    }

    if (qPkg && packages.some((p) => p.id === qPkg)) {
      setPackageId(qPkg);
    } else if (!packageId && packages.length > 0) {
      const popular = packages.find((p) => p.isPopular) || packages[0];
      setPackageId(popular.id);
    }
  }, [categories, packages, query, categoryId, packageId]);

  useEffect(() => {
    if (firebaseUser) {
      if (!customerName && firebaseUser.displayName) {
        setCustomerName(firebaseUser.displayName);
      }
      if (!customerEmail && firebaseUser.email) {
        setCustomerEmail(firebaseUser.email);
      }
    }
    if (customerUser) {
      if (!customerName && customerUser.fullName) {
        setCustomerName(customerUser.fullName);
      }
      if (!customerMobile && customerUser.mobile) {
        setCustomerMobile(customerUser.mobile);
      }
      if (!customerEmail && customerUser.email && !customerUser.email.endsWith('@customer.lovewish.local')) {
        setCustomerEmail(customerUser.email);
      }
    }
  }, [firebaseUser, customerUser, customerName, customerMobile, customerEmail]);

  const isVerifiedFirebaseCustomer = Boolean(firebaseUser && firebaseUser.emailVerified);

  const handleGoogleSignIn = async () => {
    if (signingInGoogle) return;
    setSigningInGoogle(true);
    setError(null);
    try {
      const { user, idToken } = await signInWithGooglePopup();
      if (!user.emailVerified) {
        setError('Please verify your Google email address before placing an order.');
        return;
      }
      const res = await api
        .firebaseExchange({
          idToken,
          email: user.email || '',
          displayName: user.displayName || undefined,
          uid: user.uid,
          roleHint: 'customer',
        })
        .catch(() => null);
      if (res?.token && res?.user) {
        setCustomerSession(res.token, res.user);
      }
      if (user.displayName && !customerName) setCustomerName(user.displayName);
      if (user.email) setCustomerEmail(user.email);
    } catch (err: any) {
      setError(err?.message || 'Google sign-in was cancelled or failed. Please try again.');
    } finally {
      setSigningInGoogle(false);
    }
  };

  const selectedCategory = categories.find((c) => c.id === categoryId) || categories[0];
  const selectedPackage = packages.find((p) => p.id === packageId) || packages[0];
  const selectedSpec = selectedCategory ? getCanonicalSpec(selectedCategory.slug) : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const nextErrors: typeof fieldErrors = {};
    if (customerName.trim().length < 2) {
      nextErrors.customerName = 'Please enter your full name (at least 2 characters).';
    }
    if (!isValidPhone(customerMobile)) {
      nextErrors.customerMobile = 'Please enter a valid 8–15 digit mobile number.';
    }
    if (!partnerName.trim()) {
      nextErrors.partnerName = 'Please enter your partner’s name.';
    }
    if (customerEmail.trim() && !isValidEmail(customerEmail)) {
      nextErrors.customerEmail = 'Please enter a valid email address or leave this blank.';
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setError('Please fix the highlighted fields above before continuing.');
      return;
    }
    if (!selectedCategory || !selectedPackage) {
      setError('Please choose an occasion category and package.');
      return;
    }

    setSubmitting(true);
    try {
      let activeFbUser = isVerifiedFirebaseCustomer && firebaseUser ? firebaseUser : null;
      let isAnonSession = false;
      let firebaseIdToken: string | undefined;

      if (activeFbUser) {
        firebaseIdToken = await activeFbUser.getIdToken();
      } else {
        // Phase 5: Anonymous Auth is REQUIRED for durable cloud-backed guest orders.
        // Fail closed instead of silently creating a non-durable local-only order.
        const anon = await signInFirebaseAnonymously();
        if (!anon?.user || !anon.idToken) {
          throw new Error(
            'Unable to start a secure cloud checkout session right now. Please tap "Proceed to UPI Payment" to retry, or sign in with your LoveWish account.'
          );
        }
        activeFbUser = anon.user;
        isAnonSession = Boolean(anon.user.isAnonymous);
        firebaseIdToken = anon.idToken;
      }

      const normalizedEmail = (
        (isVerifiedFirebaseCustomer && firebaseUser?.email) ||
        customerEmail.trim()
      ).toLowerCase();
      const fingerprint = JSON.stringify({
        uid: activeFbUser.uid,
        customerName: customerName.trim(),
        customerMobile: customerMobile.trim(),
        customerEmail: normalizedEmail,
        partnerName: partnerName.trim(),
        categoryId: selectedCategory.id,
        packageId: selectedPackage.id,
        occasionDate,
        relationshipNote: relationshipNote.trim(),
      });

      // Reuse already-created server order on retry after a transient Firestore failure
      // so the customer never creates duplicate orders or loses their original token.
      let pending =
        pendingOrderRef.current && pendingOrderRef.current.fingerprint === fingerprint
          ? pendingOrderRef.current
          : null;

      if (!pending) {
        const res = await api.createOrder({
          customerName: customerName.trim(),
          customerMobile: customerMobile.trim(),
          customerEmail: normalizedEmail || undefined,
          partnerName: partnerName.trim(),
          categoryId: selectedCategory.id,
          packageId: selectedPackage.id,
          occasionDate,
          relationshipNote: relationshipNote.trim() || undefined,
          firebaseIdToken,
        });

        if (res.order.customerUid !== activeFbUser.uid) {
          throw new Error(
            'Checkout session mismatch detected. Please refresh this page and try again.'
          );
        }

        const tokenHash = res.orderAccessToken
          ? await sha256HexClient(res.orderAccessToken)
          : undefined;
        if (isAnonSession && (!tokenHash || !/^[a-f0-9]{64}$/.test(tokenHash))) {
          throw new Error(
            'Could not secure your guest order access token in this browser. Please try a modern browser or sign in with Google.'
          );
        }

        pending = {
          fingerprint,
          orderRes: res,
          uid: activeFbUser.uid,
          isAnon: isAnonSession,
          tokenHash,
          email: (
            (isVerifiedFirebaseCustomer && activeFbUser.email) ||
            res.order.customerEmail ||
            normalizedEmail
          ).toLowerCase(),
          fullName: customerName.trim(),
          mobile: customerMobile.trim(),
          createdAtIso: new Date().toISOString(),
        };
        pendingOrderRef.current = pending;
      }

      const userProfile = {
        uid: pending.uid,
        email: pending.email,
        fullName: pending.fullName,
        mobile: pending.mobile,
        role: 'customer' as const,
        status: 'pending' as const,
        createdAt: pending.createdAtIso,
        updatedAt: new Date().toISOString(),
      };

      // Strictly confirm Firestore cloud persistence BEFORE showing success or redirecting.
      try {
        if (pending.isAnon) {
          await createGuestOrderAndPaymentInFirestore(
            userProfile,
            { ...pending.orderRes.order, isGuestOrder: true },
            pending.orderRes.payment,
            pending.tokenHash
          );
        } else {
          await createOrderAndPaymentInFirestore(
            userProfile,
            pending.orderRes.order,
            pending.orderRes.payment,
            { orderAccessTokenHash: pending.tokenHash }
          );
        }
      } catch (syncErr) {
        console.error('Firestore order persistence failed:', syncErr);
        throw new Error(
          'Your order could not be saved permanently to the cloud database yet. Nothing was lost — tap "Proceed to UPI Payment" to safely retry saving this same order.'
        );
      }

      const committedRes = pending.orderRes;
      pendingOrderRef.current = null;

      if (typeof window !== 'undefined') {
        try {
          sessionStorage.setItem(`lovewish_order_token_${committedRes.order.id}`, committedRes.orderAccessToken);
          sessionStorage.removeItem(`lovewish_order_cloud_warn_${committedRes.order.id}`);
        } catch {
          // Ignore storage restrictions
        }
      }

      navigateTo(
        `/pay/${encodeURIComponent(committedRes.order.id)}?token=${encodeURIComponent(committedRes.orderAccessToken)}`
      );
    } catch (err: any) {
      setError(
        formatFriendlyAppError(
          err,
          'Unable to place order right now. Please check your connection and tap retry.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFDFB] text-stone-900 font-sans-clean">
      <PublicNavbar />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <button
          type="button"
          onClick={() => navigateBack('/')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-stone-950 mb-6 cursor-pointer min-h-[38px]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <div className="mb-8">
          <h1 className="font-serif-romantic text-3xl sm:text-4xl font-bold text-stone-950">
            Create Your Personalized Surprise Order
          </h1>
          <p className="text-sm sm:text-base text-stone-600 mt-1.5">
            Select one of our four signature categories below. Next, complete payment via our verified UPI QR code to unlock your tailored customization studio.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Form Column */}
          <div className="lg:col-span-7 space-y-6 min-w-0">
            {/* Step 1: Occasion & Package */}
            <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 space-y-5">
              <h2 className="font-serif-romantic text-xl font-bold text-stone-950">
                1. Occasion & Package
              </h2>

              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600">
                  Surprise Category (Includes Exclusive Theme) *
                </label>
                {bootstrapLoading && categories.length === 0 ? (
                  <div className="h-24 rounded-xl bg-stone-100 animate-pulse" />
                ) : categories.length === 0 ? (
                  <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-900 space-y-2.5">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                      <span>
                        {bootstrapError || 'No surprise categories are available right now. Please try again.'}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={retryingCatalog}
                      onClick={handleRetryCatalog}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 disabled:opacity-50 text-white font-semibold cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${retryingCatalog ? 'animate-spin' : ''}`} />
                      <span>{retryingCatalog ? 'Retrying...' : 'Retry Loading'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {categories.map((cat) => {
                      const active = selectedCategory?.id === cat.id;
                      const catSpec = getCanonicalSpec(cat.slug);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setCategoryId(cat.id)}
                          className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all flex items-center gap-3 ${
                            active
                              ? 'border-rose-700 bg-rose-50/60 ring-1 ring-rose-700'
                              : 'border-stone-200 hover:border-stone-300 bg-white'
                          }`}
                        >
                          <span className="w-8 h-8 rounded-lg bg-rose-50 flex items-center justify-center shrink-0">
                            <CategoryIcon icon={cat.icon} className="w-4 h-4 text-rose-700" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-stone-900 truncate">
                              {cat.name}
                            </div>
                            <div className="text-[11px] font-medium text-rose-700 truncate">
                              {catSpec.themeName}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600">
                  Select Package *
                </label>
                {bootstrapLoading && packages.length === 0 ? (
                  <div className="h-28 rounded-xl bg-stone-100 animate-pulse" />
                ) : packages.length === 0 ? (
                  <div className="p-4 rounded-xl border border-stone-200 bg-stone-50 text-xs text-stone-600 flex items-center justify-between gap-3">
                    <span>No packages could be loaded right now.</span>
                    <button
                      type="button"
                      disabled={retryingCatalog}
                      onClick={handleRetryCatalog}
                      className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 font-semibold text-stone-800 cursor-pointer shrink-0"
                    >
                      {retryingCatalog ? 'Retrying...' : 'Retry'}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {packages.map((pkg) => {
                    const active = selectedPackage?.id === pkg.id;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => setPackageId(pkg.id)}
                        className={`w-full p-4 rounded-xl border text-left cursor-pointer transition-all flex items-center justify-between gap-4 min-w-0 ${
                          active
                            ? 'border-rose-700 bg-rose-50/60 ring-1 ring-rose-700'
                            : 'border-stone-200 hover:border-stone-300 bg-white'
                        }`}
                      >
                        <div className="space-y-0.5 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-sm text-stone-950">{pkg.name}</span>
                            {pkg.isPopular && (
                              <span className="text-[11px] font-semibold text-rose-700">
                                Recommended
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-stone-500">
                            {pkg.maxPhotos} photos · {pkg.maxVideos} videos · {pkg.validityDays} days active
                          </div>
                        </div>
                        <div className="font-serif-romantic text-xl font-bold text-stone-950 tabular-nums shrink-0">
                          ₹{pkg.price}
                        </div>
                      </button>
                    );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Step 2: Your & Partner Details */}
            <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 space-y-4">
              <h2 className="font-serif-romantic text-xl font-bold text-stone-950">
                2. Your & Partner Details
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Your Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    aria-invalid={Boolean(fieldErrors.customerName)}
                    value={customerName}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      if (fieldErrors.customerName) {
                        setFieldErrors((prev) => ({ ...prev, customerName: undefined }));
                      }
                    }}
                    placeholder="e.g. Aarav Sharma"
                    className={`w-full min-w-0 px-3.5 py-2.5 rounded-xl border text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none ${
                      fieldErrors.customerName ? 'border-rose-500 bg-rose-50/40' : 'border-stone-300'
                    }`}
                  />
                  {fieldErrors.customerName && (
                    <p className="text-xs text-rose-700 mt-1 font-medium">{fieldErrors.customerName}</p>
                  )}
                </div>

                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Mobile Number (WhatsApp / Login) *
                  </label>
                  <input
                    type="tel"
                    required
                    aria-invalid={Boolean(fieldErrors.customerMobile)}
                    value={customerMobile}
                    onChange={(e) => {
                      setCustomerMobile(e.target.value);
                      if (fieldErrors.customerMobile) {
                        setFieldErrors((prev) => ({ ...prev, customerMobile: undefined }));
                      }
                    }}
                    placeholder="e.g. 9876543210"
                    className={`w-full min-w-0 px-3.5 py-2.5 rounded-xl border text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none tabular-nums ${
                      fieldErrors.customerMobile ? 'border-rose-500 bg-rose-50/40' : 'border-stone-300'
                    }`}
                  />
                  {fieldErrors.customerMobile && (
                    <p className="text-xs text-rose-700 mt-1 font-medium">{fieldErrors.customerMobile}</p>
                  )}
                </div>

                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Partner's Name (Recipient) *
                  </label>
                  <input
                    type="text"
                    required
                    aria-invalid={Boolean(fieldErrors.partnerName)}
                    value={partnerName}
                    onChange={(e) => {
                      setPartnerName(e.target.value);
                      if (fieldErrors.partnerName) {
                        setFieldErrors((prev) => ({ ...prev, partnerName: undefined }));
                      }
                    }}
                    placeholder="e.g. Ananya"
                    className={`w-full min-w-0 px-3.5 py-2.5 rounded-xl border text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none ${
                      fieldErrors.partnerName ? 'border-rose-500 bg-rose-50/40' : 'border-stone-300'
                    }`}
                  />
                  {fieldErrors.partnerName && (
                    <p className="text-xs text-rose-700 mt-1 font-medium">{fieldErrors.partnerName}</p>
                  )}
                </div>

                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Email Address (Optional, helpful for recovery)
                  </label>
                  <input
                    type="email"
                    aria-invalid={Boolean(fieldErrors.customerEmail)}
                    value={customerEmail}
                    onChange={(e) => {
                      setCustomerEmail(e.target.value);
                      if (fieldErrors.customerEmail) {
                        setFieldErrors((prev) => ({ ...prev, customerEmail: undefined }));
                      }
                    }}
                    placeholder="you@example.com"
                    className={`w-full min-w-0 px-3.5 py-2.5 rounded-xl border text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none ${
                      fieldErrors.customerEmail ? 'border-rose-500 bg-rose-50/40' : 'border-stone-300'
                    }`}
                  />
                  {fieldErrors.customerEmail && (
                    <p className="text-xs text-rose-700 mt-1 font-medium">{fieldErrors.customerEmail}</p>
                  )}
                </div>

                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Occasion Date
                  </label>
                  <div className="relative min-w-0">
                    <Calendar className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="date"
                      value={occasionDate}
                      onChange={(e) => setOccasionDate(e.target.value)}
                      className="w-full min-w-0 max-w-full appearance-none pl-9 pr-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none bg-white"
                    />
                  </div>
                </div>

                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Relationship Details (Optional)
                  </label>
                  <input
                    type="text"
                    value={relationshipNote}
                    onChange={(e) => setRelationshipNote(e.target.value)}
                    placeholder="e.g. Wife, Girlfriend, Best Friend"
                    className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Order Summary */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 space-y-5 shadow-sm min-w-0">
            <div className="flex items-center gap-2.5 pb-4 border-b border-stone-100">
              <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
                <Heart className="w-4 h-4 fill-rose-700" />
              </div>
              <div className="min-w-0">
                <h3 className="font-serif-romantic text-lg font-bold text-stone-950">
                  Order Summary
                </h3>
                <p className="text-xs text-stone-500">Calculated directly from live catalog</p>
              </div>
            </div>

            {selectedCategory && selectedPackage && (
              <div className="space-y-3 text-sm">
                <div className="flex justify-between gap-2 min-w-0">
                  <span className="text-stone-500 shrink-0">Occasion</span>
                  <span className="font-semibold text-stone-900 text-right min-w-0 break-words">{selectedCategory.name}</span>
                </div>
                {selectedSpec && (
                  <div className="flex justify-between gap-2 min-w-0">
                    <span className="text-stone-500 shrink-0">Exclusive Theme</span>
                    <span className="font-semibold text-rose-700 text-right min-w-0 break-words">{selectedSpec.themeName}</span>
                  </div>
                )}
                <div className="flex justify-between gap-2 min-w-0">
                  <span className="text-stone-500 shrink-0">Package</span>
                  <span className="font-semibold text-stone-900 text-right min-w-0 break-words">{selectedPackage.name}</span>
                </div>
                <div className="flex justify-between gap-2 min-w-0">
                  <span className="text-stone-500 shrink-0">For Partner</span>
                  <span className="font-semibold text-stone-900 text-right min-w-0 break-words">
                    {partnerName.trim() || '—'}
                  </span>
                </div>

                <ul className="pt-3 border-t border-stone-100 space-y-2 text-xs text-stone-600">
                  {selectedPackage.features.map((f) => (
                    <li key={f} className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>

                <div className="pt-4 border-t border-stone-200 flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-semibold text-stone-900">Total Payable Amount</span>
                  <span className="font-serif-romantic text-3xl font-bold text-rose-700 tabular-nums">
                    ₹{selectedPackage.price}
                  </span>
                </div>
              </div>
            )}

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
                {error}
              </div>
            )}

            {firebaseAuthReady && isVerifiedFirebaseCustomer ? (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs text-emerald-900">
                <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="truncate">
                  Signed in as <strong>{firebaseUser?.email}</strong>
                </span>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 space-y-2.5">
                <div className="flex items-start gap-2 text-xs text-emerald-950">
                  <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>
                    No sign-up required! Place your order and pay via UPI — you can create an Email/Password account anytime to link and sync all your orders across devices.
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => navigateTo('/login')}
                    className="flex-1 min-w-[130px] min-h-[38px] py-2 px-3 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign In (Email)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('/register')}
                    className="flex-1 min-w-[130px] min-h-[38px] py-2 px-3 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-xs font-semibold flex items-center justify-center cursor-pointer transition-colors"
                  >
                    Create Account
                  </button>
                </div>
                {firebaseAuthReady && (
                  <button
                    type="button"
                    disabled={signingInGoogle}
                    onClick={handleGoogleSignIn}
                    className="w-full min-h-[36px] py-1.5 px-3 rounded-lg border border-stone-200 bg-white/80 hover:bg-white disabled:opacity-50 text-stone-600 text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span>{signingInGoogle ? 'Signing in...' : 'Or continue with Google (optional)'}</span>
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !selectedCategory || !selectedPackage}
              className="w-full min-h-[44px] py-3.5 rounded-xl bg-rose-700 hover:bg-rose-600 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
            >
              <span>{submitting ? 'Generating Order...' : 'Proceed to UPI Payment'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-2 text-xs text-stone-500 pt-1">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>
                Your Login ID &amp; Password are activated right after Super Admin verifies your UPI payment.
              </span>
            </div>

            <p className="text-[11px] text-stone-500 leading-relaxed">
              By placing an order, you acknowledge our{' '}
              <button
                type="button"
                onClick={() => navigateTo('/privacy')}
                className="text-rose-700 underline hover:text-rose-800 cursor-pointer"
              >
                Privacy Policy
              </button>{' '}
              and{' '}
              <button
                type="button"
                onClick={() => navigateTo('/terms')}
                className="text-rose-700 underline hover:text-rose-800 cursor-pointer"
              >
                Terms of Service
              </button>.
            </p>
          </div>
        </form>
      </main>
    </div>
  );
}
