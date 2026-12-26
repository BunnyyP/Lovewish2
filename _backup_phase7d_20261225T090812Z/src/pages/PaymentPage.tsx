import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  RefreshCw,
  Upload,
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  ArrowLeft,
  Smartphone,
} from 'lucide-react';
import { PublicNavbar } from '../components/PublicNavbar';
import { OrderRecord, PaymentRecord, PlatformSettings } from '../types';
import { api, getAdminToken, getCustomerToken } from '../services/apiClient';
import {
  formatFriendlyAppError,
  getFirebaseIdTokenAllowAnonymous,
} from '../services/firebaseClient';
import {
  extractPaymentIdFromProofRef,
  fetchOrderForPaymentFromFirestore,
  fetchPaymentProofFromFirestore,
  fetchPlatformSettingsFromFirestore,
  pickFresherTimestamped,
  savePaymentProofToFirestore,
  submitCustomerPaymentProofInFirestore,
  subscribePaymentFromFirestore,
} from '../services/firestoreService';
import { usePlatform } from '../context/PlatformContext';
import { copyTextToClipboard } from '../utils/clipboard';
import { validateFileUpload } from '../utils/validation';
import {
  formatPaymentStatusBadge,
  isPaidPaymentStatus,
  isSafeQrImageUrl,
} from '../utils/paymentStatus';
import { navigateBack, navigateTo, useAppRoute } from '../utils/router';

interface PaymentPageProps {
  orderId: string;
}

export function PaymentPage({ orderId }: PaymentPageProps) {
  const { query } = useAppRoute();
  const [accessToken] = useState(() => {
    const qToken = query.get('token');
    if (qToken) {
      if (typeof window !== 'undefined') {
        try {
          sessionStorage.setItem(`lovewish_order_token_${orderId}`, qToken);
          const cleanUrl = new URL(window.location.href);
          cleanUrl.searchParams.delete('token');
          window.history.replaceState({}, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
        } catch {
          // Ignore storage/history restrictions
        }
      }
      return qToken;
    }
    if (typeof window !== 'undefined') {
      try {
        return sessionStorage.getItem(`lovewish_order_token_${orderId}`) || '';
      } catch {
        return '';
      }
    }
    return '';
  });

  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [payment, setPayment] = useState<PaymentRecord | null>(null);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [customQrFailed, setCustomQrFailed] = useState<boolean>(false);
  const [qrGenerationError, setQrGenerationError] = useState<string | null>(null);
  const [upiPaymentLink, setUpiPaymentLink] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshFeedback, setRefreshFeedback] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const key = `lovewish_order_cloud_warn_${orderId}`;
      const val = sessionStorage.getItem(key);
      if (val) {
        sessionStorage.removeItem(key);
        return val;
      }
    } catch {
      // Ignore storage restrictions
    }
    return null;
  });
  const [error, setError] = useState<string | null>(null);

  const [utrNumber, setUtrNumber] = useState('');
  const [screenshotUrl, setScreenshotUrl] = useState('');
  const [screenshotPreviewUrl, setScreenshotPreviewUrl] = useState('');
  const [previewLoadFailed, setPreviewLoadFailed] = useState(false);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [submittingProof, setSubmittingProof] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [copiedOrder, setCopiedOrder] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const {
    firebaseAuthReady,
    firebaseUser,
    customerUser,
    sessionLoading,
    settings: contextSettings,
  } = usePlatform();
  const contextSettingsRef = useRef<PlatformSettings | null>(contextSettings);
  contextSettingsRef.current = contextSettings;
  const firebaseUserUid = firebaseUser?.uid || '';
  const hasFirebaseUser = Boolean(firebaseUser);
  const customerUserUid = customerUser?.uid || '';
  const previewObjectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewObjectUrlRef.current) {
        URL.revokeObjectURL(previewObjectUrlRef.current);
        previewObjectUrlRef.current = null;
      }
    };
  }, []);

  const loadAuthorizedProofPreview = useCallback(async (rawUrl: string) => {
    setPreviewLoadFailed(false);
    if (!rawUrl || !rawUrl.startsWith('/api/media/') || rawUrl.includes('token=')) {
      return;
    }
    const token = getCustomerToken() || getAdminToken();
    try {
      let fetchUrl = rawUrl;
      const headers: Record<string, string> = {};
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      } else if (orderId && accessToken) {
        const sep = rawUrl.includes('?') ? '&' : '?';
        fetchUrl = `${rawUrl}${sep}orderId=${encodeURIComponent(orderId)}&token=${encodeURIComponent(accessToken)}`;
      } else {
        return;
      }
      const resp = await fetch(fetchUrl, {
        credentials: 'include',
        headers,
      });
      if (!resp.ok) return;
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      if (previewObjectUrlRef.current) {
        URL.revokeObjectURL(previewObjectUrlRef.current);
      }
      previewObjectUrlRef.current = objUrl;
      setScreenshotPreviewUrl(objUrl);
    } catch {
      // Leave default URL / onError handler
    }
  }, [orderId, accessToken]);

  const loadOrderData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
      setRefreshFeedback(null);
    }
    try {
      setError(null);
      const guestFbToken = await getFirebaseIdTokenAllowAnonymous();
      const [apiRes, fsSettings] = await Promise.all([
        api.getOrderForPayment(orderId, accessToken, guestFbToken).catch((err) => err),
        fetchPlatformSettingsFromFirestore().catch(() => null),
      ]);

      let resolvedOrder: OrderRecord | null = null;
      let resolvedPayment: PaymentRecord | null = null;
      let apiSettings: PlatformSettings | null = null;

      if (apiRes && !(apiRes instanceof Error)) {
        resolvedOrder = apiRes.order || null;
        resolvedPayment = apiRes.payment || null;
        apiSettings = apiRes.settings || null;
      }

      if ((!resolvedOrder || !resolvedPayment) && hasFirebaseUser) {
        const fsOrderData = await fetchOrderForPaymentFromFirestore(orderId);
        if (fsOrderData?.order) {
          resolvedOrder = resolvedOrder || fsOrderData.order;
        }
        if (fsOrderData?.payment) {
          resolvedPayment = resolvedPayment || fsOrderData.payment;
        }
      }

      if (!resolvedOrder || !resolvedPayment) {
        if (apiRes instanceof Error) {
          throw apiRes;
        }
        throw new Error('Order or payment record could not be found. Please refresh or sign in again.');
      }

      const currentContextSettings = contextSettingsRef.current;
      const mergedStep1 = pickFresherTimestamped(apiSettings, currentContextSettings);
      const fresherSettings =
        pickFresherTimestamped(mergedStep1, fsSettings) || apiSettings || currentContextSettings;
      if (!fresherSettings) {
        throw new Error('Payment settings are temporarily unavailable. Please retry.');
      }
      const bestQrUrl =
        (isSafeQrImageUrl(fresherSettings.upiQrUrl) ? fresherSettings.upiQrUrl : '') ||
        (isSafeQrImageUrl(apiSettings?.upiQrUrl) ? apiSettings?.upiQrUrl : '') ||
        (isSafeQrImageUrl(fsSettings?.upiQrUrl) ? fsSettings?.upiQrUrl : '') ||
        (isSafeQrImageUrl(currentContextSettings?.upiQrUrl) ? currentContextSettings?.upiQrUrl : '') ||
        '';
      const effectiveSettings: PlatformSettings = {
        ...fresherSettings,
        upiQrUrl: bestQrUrl,
      };

      setOrder(resolvedOrder);
      setPayment(resolvedPayment);
      setSettings(effectiveSettings);
      setCustomQrFailed(false);
      setQrGenerationError(null);
      if (resolvedPayment.utrNumber) {
        setUtrNumber((prev) => prev || resolvedPayment!.utrNumber || '');
      }
      if (resolvedPayment.screenshotUrl) {
        const savedShot = resolvedPayment.screenshotUrl;
        setScreenshotUrl((prev) => prev || savedShot);
        const proofPaymentId = extractPaymentIdFromProofRef(savedShot);
        if (proofPaymentId) {
          fetchPaymentProofFromFirestore(proofPaymentId).then((dataUrl) => {
            if (dataUrl) {
              setScreenshotPreviewUrl(dataUrl);
              setPreviewLoadFailed(false);
            }
          });
        } else if (savedShot.startsWith('/api/media/') && !savedShot.includes('token=')) {
          loadAuthorizedProofPreview(savedShot);
        } else {
          setScreenshotPreviewUrl((prev) => prev || savedShot);
          setPreviewLoadFailed(false);
        }
      }

      // Generate scannable UPI link & QR code using freshest configured UPI ID, amount, and Order ID
      const configuredUpiId = (effectiveSettings.upiId || '').trim();
      const merchant =
        (effectiveSettings.upiMerchantName || '').trim() || effectiveSettings.brandName || 'LoveWish';
      if (!configuredUpiId) {
        setUpiPaymentLink('');
        setQrDataUrl('');
        setQrGenerationError('No UPI ID is currently configured. Please contact support to complete payment.');
      } else {
        const upiUri = `upi://pay?pa=${encodeURIComponent(configuredUpiId)}&pn=${encodeURIComponent(
          merchant
        )}&am=${resolvedOrder.amount}&cu=INR&tn=${encodeURIComponent(resolvedOrder.orderCode)}`;
        setUpiPaymentLink(upiUri);
        try {
          const qr = await QRCode.toDataURL(upiUri, {
            width: 320,
            margin: 2,
            color: { dark: '#1c1917', light: '#ffffff' },
          });
          setQrDataUrl(qr);
          setQrGenerationError(null);
        } catch {
          setQrDataUrl('');
          setQrGenerationError('Could not generate fallback UPI QR code. Please pay using the Direct UPI ID below.');
        }
      }
      if (isManualRefresh) {
        setRefreshFeedback('Payment status refreshed.');
        setTimeout(() => setRefreshFeedback(null), 3000);
      }
    } catch (err: any) {
      setError(formatFriendlyAppError(err, 'Unable to load payment details for this order.'));
    } finally {
      setLoading(false);
      if (isManualRefresh) setRefreshing(false);
    }
  }, [orderId, accessToken, hasFirebaseUser, loadAuthorizedProofPreview]);

  useEffect(() => {
    if (sessionLoading) return;
    loadOrderData(false);
  }, [loadOrderData, sessionLoading, customerUserUid, firebaseAuthReady, firebaseUserUid]);

  useEffect(() => {
    if (!firebaseAuthReady || !firebaseUserUid || !payment?.id) return;
    if (firebaseUserUid !== payment.customerUid) return;
    return subscribePaymentFromFirestore(payment.id, (fsPayment) => {
      setPayment((prev) => (prev ? { ...prev, ...fsPayment } : fsPayment));
    });
  }, [firebaseAuthReady, firebaseUserUid, payment?.id, payment?.customerUid]);

  const handleCopy = async (val: string, type: 'upi' | 'order' | 'link') => {
    const ok = await copyTextToClipboard(val);
    if (!ok) {
      setError('Clipboard access is unavailable here. Please select and copy the text manually.');
      return;
    }
    if (type === 'upi') {
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2500);
    } else if (type === 'order') {
      setCopiedOrder(true);
      setTimeout(() => setCopiedOrder(false), 2500);
    } else {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleScreenshotUpload = async (file: File) => {
    if (!payment || !order) return;
    if (isPaidPaymentStatus(payment.status) || order.status === 'approved' || order.status === 'cancelled') {
      setError('This payment is already finalized and cannot accept new screenshots.');
      return;
    }
    if (payment.status === 'submitted') {
      setError('Payment proof has already been submitted and is awaiting Super Admin verification.');
      return;
    }
    const check = validateFileUpload(file, { accept: 'image', maxBytes: 15 * 1024 * 1024 });
    if (!check.valid) {
      setError(check.error || 'Please upload a valid payment screenshot image (max 15 MB).');
      return;
    }
    setUploadingProof(true);
    setError(null);
    setPreviewLoadFailed(false);
    try {
      const readDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read selected image.'));
        reader.readAsDataURL(file);
      });

      // Phase 5: Strictly require durable owner/admin-only Firestore subcollection storage
      // (`payments/{paymentId}/proof/latest`). Never silently fall back to ephemeral /api/upload-media.
      if (!firebaseUser || order.customerUid !== firebaseUser.uid) {
        throw new Error(
          'A matching cloud checkout session is required to store your payment screenshot permanently. Please refresh with your original order browser/account or submit your 12-digit UTR number.'
        );
      }

      const proofRef = await savePaymentProofToFirestore(
        payment.id,
        firebaseUser.uid,
        readDataUrl,
        file.name
      );
      setScreenshotUrl(proofRef);
      setScreenshotPreviewUrl(readDataUrl);
    } catch (err: any) {
      setError(
        formatFriendlyAppError(
          err,
          'Could not save your screenshot permanently to the cloud database. Please retry uploading a smaller image (PNG/JPG/WebP) or submit your 12-digit UTR reference number.'
        )
      );
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSubmitProof = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingProof || uploadingProof || !order || !payment) return;
    setError(null);
    setSubmitMessage(null);

    if (isPaidPaymentStatus(payment.status) || order.status === 'approved' || order.status === 'cancelled') {
      setError('This payment is already finalized and cannot be modified or resubmitted.');
      return;
    }
    if (payment.status === 'submitted') {
      setError('Your payment proof is already submitted and awaiting Super Admin verification.');
      return;
    }

    const trimmedUtr = utrNumber.trim();
    if (!trimmedUtr && !screenshotUrl) {
      setError('Please enter your UPI UTR / Transaction Reference Number or upload a payment screenshot.');
      return;
    }
    if (trimmedUtr && !/^[a-zA-Z0-9_-]{6,40}$/.test(trimmedUtr)) {
      setError('Please enter a valid UPI UTR / Transaction Reference Number (at least 6 alphanumeric characters).');
      return;
    }
    if (screenshotUrl && screenshotUrl.startsWith('/api/media/')) {
      setError('Your attached screenshot uses temporary storage and is not permanent. Please re-upload it so it saves securely to the cloud database.');
      return;
    }

    setSubmittingProof(true);
    try {
      const nowIso = new Date().toISOString();
      const nextOrder: OrderRecord = {
        ...order,
        status: 'payment_submitted',
        paymentStatus: 'submitted',
        updatedAt: nowIso,
      };
      const nextPayment: PaymentRecord = {
        ...payment,
        utrNumber: trimmedUtr || payment.utrNumber,
        screenshotUrl: screenshotUrl || payment.screenshotUrl,
        status: 'submitted',
        updatedAt: nowIso,
      };

      // Phase 5: Strictly require durable Firestore confirmation BEFORE showing submission success.
      if (!firebaseUser || firebaseUser.uid !== order.customerUid) {
        throw new Error(
          'Your order cloud session is unavailable. Please reopen this payment link from the browser where you placed the order, or contact LoveWish support with your Order ID and UTR.'
        );
      }

      try {
        await submitCustomerPaymentProofInFirestore(nextOrder, nextPayment);
      } catch (fsErr) {
        console.error('Firestore payment proof submission failed:', fsErr);
        throw new Error(
          formatFriendlyAppError(
            fsErr,
            'Could not save your payment proof permanently to the cloud database. Please retry.'
          )
        );
      }

      // Sync to Express cache as secondary mirror (Firestore commit above is already authoritative).
      let apiRes: { success: boolean; order: OrderRecord; payment: PaymentRecord } | null = null;
      try {
        const guestFbToken = await getFirebaseIdTokenAllowAnonymous();
        apiRes = await api.submitPaymentProof(order.id, {
          accessToken: accessToken || undefined,
          utrNumber: trimmedUtr || undefined,
          screenshotUrl: screenshotUrl || undefined,
          firebaseIdToken: guestFbToken,
        });
      } catch (apiErr) {
        console.warn('Secondary server cache sync warning after Firestore proof commit:', apiErr);
      }

      setOrder(apiRes?.order || nextOrder);
      setPayment(apiRes?.payment || nextPayment);
      setSubmitMessage(
        'Payment proof saved permanently to the cloud database (Status: Pending Verification). A Super Admin will manually verify your payment before activating your account.'
      );
    } catch (err: any) {
      setError(formatFriendlyAppError(err, 'Could not submit payment proof. Please retry.'));
    } finally {
      setSubmittingProof(false);
    }
  };

  const statusMeta = (status?: PaymentRecord['status']) => {
    if (isPaidPaymentStatus(status)) {
      return {
        label: 'PAID & Activated',
        color: 'text-emerald-800 bg-emerald-50 border-emerald-200',
        icon: CheckCircle2,
      };
    }
    switch (status) {
      case 'submitted':
        return {
          label: 'Pending Verification',
          color: 'text-amber-800 bg-amber-50 border-amber-200',
          icon: Clock,
        };
      case 'rejected':
        return {
          label: 'Payment Rejected',
          color: 'text-rose-800 bg-rose-50 border-rose-200',
          icon: XCircle,
        };
      case 'refunded':
        return {
          label: 'Refunded',
          color: 'text-stone-800 bg-stone-100 border-stone-300',
          icon: RefreshCw,
        };
      default:
        return {
          label: formatPaymentStatusBadge(status),
          color: 'text-stone-800 bg-stone-100 border-stone-200',
          icon: Clock,
        };
    }
  };

  const meta = statusMeta(payment?.status);
  const StatusIcon = meta.icon;

  return (
    <div className="min-h-screen bg-[#FFFDFB] text-stone-900 font-sans-clean">
      <PublicNavbar />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <button
          type="button"
          onClick={() => (customerUser ? navigateTo('/dashboard') : navigateBack('/'))}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-stone-950 mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{customerUser ? 'Back to Dashboard' : 'Back to LoveWish'}</span>
        </button>

        {loading ? (
          <div className="h-96 rounded-2xl border border-stone-200 bg-white animate-pulse" />
        ) : error && !order ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center space-y-4">
            <h2 className="font-serif-romantic text-2xl font-bold text-stone-950">
              Unable to Open Payment Page
            </h2>
            <p className="text-sm text-rose-800">{error}</p>
            <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
              <button
                type="button"
                onClick={() => loadOrderData(false)}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-sm font-semibold cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Try Again</span>
              </button>
              {customerUser ? (
                <button
                  type="button"
                  onClick={() => navigateTo('/dashboard')}
                  className="px-5 py-2.5 min-h-[44px] rounded-xl border border-rose-200 bg-white hover:bg-rose-100/60 text-rose-900 text-sm font-semibold cursor-pointer"
                >
                  Back to Dashboard
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigateTo('/login')}
                  className="px-5 py-2.5 min-h-[44px] rounded-xl border border-rose-200 bg-white hover:bg-rose-100/60 text-rose-900 text-sm font-semibold cursor-pointer"
                >
                  Customer Login
                </button>
              )}
              <button
                type="button"
                onClick={() => navigateTo('/order')}
                className="px-5 py-2.5 min-h-[44px] rounded-xl border border-rose-200 bg-white hover:bg-rose-100/60 text-rose-900 text-sm font-semibold cursor-pointer"
              >
                Start a New Order
              </button>
            </div>
          </div>
        ) : order && payment && settings ? (
          <div className="space-y-6">
            {/* Top Status Header */}
            <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Order Reference
                </div>
                <div className="flex items-center gap-2 mt-0.5 min-w-0">
                  <h1 className="font-serif-romantic text-2xl sm:text-3xl font-bold text-stone-950 tabular-nums truncate">
                    {order.orderCode}
                  </h1>
                  <button
                    type="button"
                    onClick={() => handleCopy(order.orderCode, 'order')}
                    aria-label="Copy Order ID"
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 cursor-pointer shrink-0"
                    title="Copy Order ID"
                  >
                    {copiedOrder ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <p className="text-xs text-stone-500 mt-1">
                  {order.categoryName} • {order.packageName} • For {order.partnerName}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold ${meta.color}`}
                >
                  <StatusIcon className="w-4 h-4" />
                  <span>{meta.label}</span>
                </div>
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={() => loadOrderData(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 hover:bg-stone-50 disabled:opacity-50 text-xs font-semibold text-stone-700 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                  <span>{refreshing ? 'Refreshing...' : 'Refresh Status'}</span>
                </button>
              </div>
            </div>

            {refreshFeedback && (
              <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
                {refreshFeedback}
              </div>
            )}

            {/* PAID Banner with Studio / Login CTA (never exposes reusable setup tokens on payment pages) */}
            {isPaidPaymentStatus(payment.status) && (
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="font-serif-romantic text-xl font-bold text-emerald-950">
                    Payment PAID &amp; Package Activated
                  </h2>
                  <p className="text-sm text-emerald-800">
                    {customerUser
                      ? 'Your account is active. Open your customer dashboard to customize and share your surprise.'
                      : 'Your payment has been approved by Super Admin. Open the password setup link shared by our team or sign in to access your studio.'}
                  </p>
                </div>
                {customerUser ? (
                  <button
                    type="button"
                    onClick={() => navigateTo('/dashboard')}
                    className="px-5 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-semibold shrink-0 cursor-pointer"
                  >
                    Go to My Dashboard
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigateTo('/login')}
                    className="px-5 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-semibold shrink-0 cursor-pointer"
                  >
                    Go to Customer Login
                  </button>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left: UPI QR & Instructions */}
              <div className="lg:col-span-6 rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 space-y-5 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
                  <div className="min-w-0">
                    <h2 className="font-serif-romantic text-xl font-bold text-stone-950">
                      Scan & Pay via UPI
                    </h2>
                    <p className="text-xs text-stone-500">
                      Works with Google Pay, PhonePe, Paytm, BHIM, or any bank app
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[11px] uppercase text-stone-500 font-semibold">Amount</div>
                    <div className="font-serif-romantic text-2xl font-bold text-rose-700 tabular-nums">
                      ₹{order.amount}
                    </div>
                  </div>
                </div>

                {/* QR Box */}
                <div className="flex flex-col items-center py-2">
                  <div className="p-3 sm:p-4 rounded-2xl border border-stone-200 bg-white shadow-xs max-w-full">
                    {isSafeQrImageUrl(settings.upiQrUrl) && !customQrFailed ? (
                      <img
                        loading="eager"
                        decoding="async"
                        src={settings.upiQrUrl}
                        alt="LoveWish UPI QR Code"
                        onError={() => setCustomQrFailed(true)}
                        className="w-48 h-48 sm:w-56 sm:h-56 max-w-full object-contain"
                      />
                    ) : qrDataUrl ? (
                      <img
                        loading="eager"
                        decoding="async"
                        src={qrDataUrl}
                        alt={`UPI Payment QR Code for ₹${order.amount}`}
                        className="w-48 h-48 sm:w-56 sm:h-56 max-w-full object-contain"
                      />
                    ) : (
                      <div className="w-48 h-48 sm:w-56 sm:h-56 bg-rose-50 border border-rose-200 rounded-xl flex flex-col items-center justify-center p-4 text-center gap-2">
                        <XCircle className="w-7 h-7 text-rose-600" />
                        <p className="text-xs font-semibold text-rose-900">
                          QR Code Unavailable
                        </p>
                        <p className="text-[11px] text-rose-700 leading-snug">
                          {qrGenerationError || 'Please use the Direct UPI ID below or contact support.'}
                        </p>
                      </div>
                    )}
                  </div>
                  {customQrFailed && qrDataUrl && (
                    <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-2.5 text-center">
                      Showing auto-generated UPI QR for exactly ₹{order.amount} because the custom QR image could not be loaded.
                    </p>
                  )}
                  <p className="text-xs text-stone-500 mt-3 text-center">
                    Pay exactly <strong className="text-stone-900 tabular-nums">₹{order.amount}</strong> for Order{' '}
                    <strong className="text-stone-900 tabular-nums">{order.orderCode}</strong>
                  </p>
                </div>

                {/* Account Holder & Copyable UPI ID */}
                <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs border-b border-stone-200 pb-2">
                    <span className="text-stone-500 font-medium">Account Holder / Business</span>
                    <span className="font-semibold text-stone-900 text-right break-words">
                      {settings.upiMerchantName || settings.brandName}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] uppercase tracking-wider font-semibold text-stone-500">
                        Direct UPI ID
                      </div>
                      <div className="font-mono text-sm font-semibold text-stone-900 break-all">
                        {(settings.upiId || '').trim() || 'Not configured'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!(settings.upiId || '').trim()}
                      onClick={() => handleCopy((settings.upiId || '').trim(), 'upi')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-white border border-stone-300 hover:bg-stone-100 disabled:opacity-50 text-xs font-semibold text-stone-800 cursor-pointer shrink-0"
                    >
                      {copiedUpi ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy UPI ID</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Direct UPI Payment Link */}
                {upiPaymentLink && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <a
                      href={upiPaymentLink}
                      className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs sm:text-sm font-semibold transition-colors"
                    >
                      <Smartphone className="w-4 h-4 shrink-0" />
                      <span>Pay ₹{order.amount} via UPI App</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopy(upiPaymentLink, 'link')}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-3 rounded-xl border border-stone-300 hover:bg-stone-50 text-xs font-semibold text-stone-700 cursor-pointer"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Link Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy UPI Link</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* Dynamic Payment Instructions */}
                <div className="space-y-2 text-xs text-stone-600 leading-relaxed pt-1">
                  <div className="font-semibold text-stone-900">Payment Instructions:</div>
                  {settings.paymentInstructions ? (
                    <div className="space-y-1 whitespace-pre-line">{settings.paymentInstructions}</div>
                  ) : (
                    <ol className="list-decimal list-inside space-y-1">
                      <li>Open GPay, PhonePe, Paytm, BHIM, or any UPI app and scan the QR code or use Pay via UPI App.</li>
                      <li>Verify the payee name ({settings.upiMerchantName || settings.brandName}) and amount ₹{order.amount}.</li>
                      <li>Note your 12-digit UTR / UPI Reference Number after payment succeeds.</li>
                      <li>Upload your screenshot and submit your UTR on the right for manual admin verification.</li>
                    </ol>
                  )}
                </div>
              </div>

              {/* Right: Proof Submission Form */}
              <div className="lg:col-span-6 rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 space-y-5 min-w-0">
                <div>
                  <h2 className="font-serif-romantic text-xl font-bold text-stone-950">
                    Submit Payment Verification Proof
                  </h2>
                  <p className="text-xs text-stone-500 mt-1">
                    Submitting proof notifies our admin team for manual verification. Your studio unlocks once verified.
                  </p>
                </div>

                <form onSubmit={handleSubmitProof} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      UPI Transaction / UTR Reference Number
                    </label>
                    <input
                      type="text"
                      value={utrNumber}
                      onChange={(e) => setUtrNumber(e.target.value)}
                      placeholder="e.g. 423819204512"
                      disabled={isPaidPaymentStatus(payment.status) || payment.status === 'submitted'}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm font-mono focus:ring-2 focus:ring-rose-500 focus:outline-none disabled:bg-stone-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Payment Screenshot (Optional)
                    </label>
                    <label className={`flex flex-col items-center justify-center gap-2 p-5 rounded-xl border-2 border-dashed border-stone-300 bg-stone-50/60 transition-colors ${isPaidPaymentStatus(payment.status) || payment.status === 'submitted' ? 'opacity-60 cursor-not-allowed' : 'hover:border-rose-400 cursor-pointer'}`}>
                      <Upload className="w-5 h-5 text-rose-700" />
                      <span className="text-xs font-semibold text-stone-700">
                        {uploadingProof
                          ? 'Saving screenshot to cloud...'
                          : payment.status === 'submitted'
                          ? 'Proof submitted — awaiting verification'
                          : screenshotUrl
                          ? 'Screenshot saved — click to replace'
                          : 'Click to upload UPI payment screenshot'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingProof || isPaidPaymentStatus(payment.status) || payment.status === 'submitted'}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.currentTarget.value = '';
                          if (file) handleScreenshotUpload(file);
                        }}
                        className="hidden"
                      />
                    </label>

                    {(screenshotPreviewUrl || (screenshotUrl && !screenshotUrl.startsWith('firestore:'))) && !previewLoadFailed ? (
                      <div className="mt-3 rounded-xl overflow-hidden border border-stone-200 bg-stone-50 p-2">
                        <img
                          loading="lazy"
                          decoding="async"
                          src={screenshotPreviewUrl || screenshotUrl}
                          alt="Uploaded UPI Payment Proof"
                          onError={() => setPreviewLoadFailed(true)}
                          className="max-h-48 mx-auto rounded-lg object-contain"
                        />
                      </div>
                    ) : screenshotUrl ? (
                      <div className="mt-3 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-xs text-stone-600">
                        Screenshot attached to this order (preview unavailable in this browser session).
                      </div>
                    ) : null}
                  </div>

                  {error && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
                      {error}
                    </div>
                  )}

                  {submitMessage && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium">
                      {submitMessage}
                    </div>
                  )}

                  {payment.adminNote && (
                    <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-700">
                      <span className="font-semibold">Admin Note: </span>
                      {payment.adminNote}
                    </div>
                  )}

                  {!isPaidPaymentStatus(payment.status) && payment.status !== 'submitted' && (
                    <button
                      type="submit"
                      disabled={submittingProof || uploadingProof}
                      className="w-full min-h-[44px] py-3 rounded-xl bg-rose-700 hover:bg-rose-600 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer transition-colors"
                    >
                      {submittingProof
                        ? 'Submitting Verification Proof...'
                        : 'Submit Payment Details for Verification'}
                    </button>
                  )}

                  {payment.status === 'submitted' && !isPaidPaymentStatus(payment.status) && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-medium">
                      Payment proof is submitted and locked while Super Admin verifies your transaction. Tap Refresh Status above to check approval.
                    </div>
                  )}
                </form>

                <div className="p-4 rounded-xl bg-[#FFF8F6] border border-rose-100 flex items-start gap-2.5 text-xs text-stone-600">
                  <ShieldCheck className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                  <div>
                    <strong className="text-stone-900">Manual Verification Guarantee:</strong>{' '}
                    Uploading a screenshot marks your payment as <em>Submitted</em>. Only after Super Admin approves your payment is your customer account activated.
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}
