import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Sparkles,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  Wand2,
  User,
  ShoppingBag,
  CreditCard,
  LogOut,
  Heart,
  Eye,
  Lock,
  Share2,
  Power,
  EyeOff,
} from 'lucide-react';
import { api, getCustomerToken, isAuthApiError } from '../services/apiClient';
import {
  createOrLinkCustomerWithEmailPassword,
  formatFirebaseAuthError,
  hasGoogleProvider,
  hasPasswordProvider,
  reloadFirebaseUser,
  sendFirebaseVerificationEmail,
  signInWithGooglePopup,
  reauthenticateAndUpdateFirebasePassword,
} from '../services/firebaseClient';
import {
  fetchCustomerOrdersFromFirestore,
  fetchCustomerPaymentsFromFirestore,
  fetchCustomerProjectsFromFirestore,
  pickFresherProject,
  pickFresherTimestamped,
  saveUserProfileToFirestore,
  subscribeCustomerOrdersFromFirestore,
  subscribeCustomerPaymentsFromFirestore,
  subscribeCustomerProjectsFromFirestore,
  syncProjectToFirestore,
} from '../services/firestoreService';
import { usePlatform } from '../context/PlatformContext';
import { OrderRecord, PaymentRecord, SurpriseProject } from '../types';
import { generateProjectShareUrl } from '../utils/storage';
import { getCanonicalSpec, isCanonicalOccasionSlug } from '../utils/catalogLock';
import {
  formatOrderStatusBadge,
  formatPaymentStatusBadge,
  isPaidPaymentStatus,
} from '../utils/paymentStatus';
import { copyTextToClipboard } from '../utils/clipboard';
import { isValidPhone } from '../utils/validation';
import { navigateTo } from '../utils/router';

type DashTab = 'projects' | 'orders' | 'payments' | 'profile';

interface FeedbackState {
  type: 'success' | 'error';
  text: string;
}

export function CustomerDashboard() {
  const {
    customerUser,
    sessionLoading,
    firebaseUser,
    firebaseAuthReady,
    setCustomerSession,
    logoutCustomer,
  } = usePlatform();
  const [activeTab, setActiveTab] = useState<DashTab>('projects');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [projectNotice, setProjectNotice] = useState<FeedbackState | null>(null);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [projects, setProjects] = useState<SurpriseProject[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyProjectId, setBusyProjectId] = useState<string | null>(null);
  const [confirmRegenId, setConfirmRegenId] = useState<string | null>(null);

  // Profile & password forms
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<FeedbackState | null>(null);
  const [linkingCloud, setLinkingCloud] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);

  const [checkingVerification, setCheckingVerification] = useState(false);
  const [linkEmail, setLinkEmail] = useState('');
  const [linkPassword, setLinkPassword] = useState('');
  const [linkingEmailCloud, setLinkingEmailCloud] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<FeedbackState | null>(null);

  const fetchDashboard = useCallback(async (isManualRefresh = false) => {
    if (sessionLoading) return;
    if (isManualRefresh) setRefreshing(true);
    try {
      setError(null);
      const res = await api.getCustomerDashboard();
      setCustomerSession(getCustomerToken(), res.user);

      // Merge fresher cloud records when Firebase Auth identity matches this customer
      const activeFbUid =
        firebaseUser?.uid && firebaseUser.uid === res.user.uid ? firebaseUser.uid : null;
      const [fsOrders, fsPayments, fsProjects] = activeFbUid
        ? await Promise.all([
            fetchCustomerOrdersFromFirestore(activeFbUid).catch(() => [] as OrderRecord[]),
            fetchCustomerPaymentsFromFirestore(activeFbUid).catch(() => [] as PaymentRecord[]),
            fetchCustomerProjectsFromFirestore(activeFbUid).catch(() => [] as SurpriseProject[]),
          ])
        : [[] as OrderRecord[], [] as PaymentRecord[], [] as SurpriseProject[]];

      const mergedOrders = new Map<string, OrderRecord>();
      (res.orders || []).forEach((o) => mergedOrders.set(o.id, o));
      fsOrders.forEach((fo) => {
        const chosen = pickFresherTimestamped(mergedOrders.get(fo.id), fo);
        if (chosen) mergedOrders.set(fo.id, chosen);
      });

      const mergedPayments = new Map<string, PaymentRecord>();
      (res.payments || []).forEach((p) => mergedPayments.set(p.id, p));
      fsPayments.forEach((fp) => {
        const chosen = pickFresherTimestamped(mergedPayments.get(fp.id), fp);
        if (chosen) mergedPayments.set(fp.id, chosen);
      });

      const mergedProjects = new Map<string, SurpriseProject>();
      (res.projects || []).forEach((p) => mergedProjects.set(p.id, p));
      fsProjects.forEach((fp) => {
        const chosen = pickFresherProject(mergedProjects.get(fp.id), fp);
        if (chosen) mergedProjects.set(fp.id, chosen);
      });

      setOrders(
        Array.from(mergedOrders.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        )
      );
      setPayments(
        Array.from(mergedPayments.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        )
      );
      setProjects(
        Array.from(mergedProjects.values()).sort(
          (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        )
      );
      setFullName(res.user.fullName || '');
      setMobile(res.user.mobile || '');
      setLoadFailed(false);
      if (isManualRefresh) {
        setProjectNotice({ type: 'success', text: 'Projects and order status refreshed.' });
        setTimeout(() => setProjectNotice(null), 3000);
      }
    } catch (err: any) {
      if (isAuthApiError(err)) {
        await logoutCustomer();
        navigateTo('/login', true);
        return;
      }
      if (!isManualRefresh) {
        setLoadFailed(true);
      }
      setError(
        err?.message || 'Unable to load your dashboard right now. Please try again.'
      );
    } finally {
      setLoading(false);
      if (isManualRefresh) setRefreshing(false);
    }
  }, [sessionLoading, setCustomerSession, logoutCustomer, firebaseUser?.uid]);

  useEffect(() => {
    fetchDashboard(false);
  }, [fetchDashboard]);

  // Live Firestore cross-device sync for orders, payments, and surprise projects
  useEffect(() => {
    if (!firebaseAuthReady || !firebaseUser?.uid || !customerUser?.uid) return;
    if (firebaseUser.uid !== customerUser.uid) return;

    const unsubOrders = subscribeCustomerOrdersFromFirestore(firebaseUser.uid, (fsOrders) => {
      if (fsOrders.length > 0) {
        setOrders((prev) => {
          const merged = new Map<string, OrderRecord>();
          prev.forEach((o) => merged.set(o.id, o));
          fsOrders.forEach((o) => {
            const chosen = pickFresherTimestamped(merged.get(o.id), o);
            if (chosen) merged.set(o.id, chosen);
          });
          return Array.from(merged.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        });
      }
    });

    const unsubPayments = subscribeCustomerPaymentsFromFirestore(firebaseUser.uid, (fsPayments) => {
      if (fsPayments.length > 0) {
        setPayments((prev) => {
          const merged = new Map<string, PaymentRecord>();
          prev.forEach((p) => merged.set(p.id, p));
          fsPayments.forEach((p) => {
            const chosen = pickFresherTimestamped(merged.get(p.id), p);
            if (chosen) merged.set(p.id, chosen);
          });
          return Array.from(merged.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        });
      }
    });

    const unsubProjects = firebaseUser.emailVerified
      ? subscribeCustomerProjectsFromFirestore(firebaseUser.uid, (fsProjects) => {
          if (fsProjects.length > 0) {
            setProjects((prev) => {
              const merged = new Map<string, SurpriseProject>();
              prev.forEach((p) => merged.set(p.id, p));
              fsProjects.forEach((p) => {
                const chosen = pickFresherProject(merged.get(p.id), p);
                if (chosen) merged.set(p.id, chosen);
              });
              return Array.from(merged.values()).sort(
                (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
              );
            });
          }
        })
      : () => {};

    return () => {
      unsubOrders();
      unsubPayments();
      unsubProjects();
    };
  }, [firebaseAuthReady, firebaseUser?.uid, firebaseUser?.emailVerified, customerUser?.uid]);

  const handleCopyShareLink = async (project: SurpriseProject) => {
    const url = generateProjectShareUrl(project.shareId);
    const ok = await copyTextToClipboard(url);
    if (!ok) {
      setProjectNotice({
        type: 'error',
        text: 'Clipboard copy is blocked here. Please select and copy the link manually.',
      });
      return;
    }
    setCopiedId(project.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  const handleWhatsAppShare = (project: SurpriseProject) => {
    const url = generateProjectShareUrl(project.shareId);
    const text = `I crafted a special personalized surprise for you on LoveWish ✨ Open it here: ${url}`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const handleTogglePublic = async (project: SurpriseProject) => {
    if (busyProjectId) return;
    setBusyProjectId(project.id);
    setProjectNotice(null);
    try {
      setError(null);
      const res = await api.saveCustomerProject(project.id, {
        config: project.config,
        isPublic: !project.isPublic,
      });
      setProjects((prev) => prev.map((p) => (p.id === project.id ? res.project : p)));
      let cloudSyncError: string | null = null;
      if (firebaseUser && firebaseUser.uid === customerUser?.uid && firebaseUser.emailVerified) {
        try {
          const syncRes = await syncProjectToFirestore(res.project);
          if (!syncRes.synced) {
            cloudSyncError = 'Link updated locally, but cloud sync did not finish. Please refresh and retry.';
          }
        } catch (syncErr: any) {
          cloudSyncError = `Link updated in studio, but cloud sync failed (${syncErr?.message || 'retry shortly'}).`;
        }
      }
      if (cloudSyncError) {
        setProjectNotice({ type: 'error', text: cloudSyncError });
      } else {
        setProjectNotice({
          type: 'success',
          text: res.project.isPublic
            ? 'Sharing link activated and live for your recipient.'
            : 'Sharing link paused. Visitors will see a paused message until you reactivate it.',
        });
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to update sharing link visibility.');
    } finally {
      setBusyProjectId(null);
    }
  };

  const handleRegenerateShare = async (project: SurpriseProject) => {
    if (busyProjectId) return;
    setBusyProjectId(project.id);
    setConfirmRegenId(null);
    setProjectNotice(null);
    try {
      setError(null);
      const prevShareId = project.shareId;
      const res = await api.regenerateProjectShareId(project.id);
      setProjects((prev) => prev.map((p) => (p.id === project.id ? res.project : p)));
      let cloudSyncError: string | null = null;
      if (firebaseUser && firebaseUser.uid === customerUser?.uid && firebaseUser.emailVerified) {
        try {
          const syncRes = await syncProjectToFirestore(res.project, { previousShareId: prevShareId });
          if (!syncRes.synced) {
            cloudSyncError = 'New share link generated, but cloud sync did not finish. Please refresh and retry.';
          }
        } catch (syncErr: any) {
          cloudSyncError = `New share link generated in studio, but cloud sync failed (${syncErr?.message || 'retry shortly'}).`;
        }
      }
      if (cloudSyncError) {
        setProjectNotice({ type: 'error', text: cloudSyncError });
      } else {
        setProjectNotice({
          type: 'success',
          text: 'New recipient share link generated. The previous link has been retired.',
        });
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to regenerate sharing link.');
    } finally {
      setBusyProjectId(null);
    }
  };

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    if (profileSaving) return;
    setProfileFeedback(null);

    if (fullName.trim().length < 2) {
      setProfileFeedback({ type: 'error', text: 'Full name must be at least 2 characters.' });
      return;
    }
    if (mobile.trim() && !isValidPhone(mobile)) {
      setProfileFeedback({ type: 'error', text: 'Please enter a valid 8–15 digit mobile number.' });
      return;
    }

    setProfileSaving(true);
    try {
      const res = await api.updateCustomerProfile({
        fullName: fullName.trim(),
        mobile: mobile.trim(),
      });
      setCustomerSession(getCustomerToken(), res.user);
      saveUserProfileToFirestore({
        ...res.user,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
      setProfileFeedback({ type: 'success', text: 'Profile updated successfully.' });
    } catch (err: any) {
      setProfileFeedback({ type: 'error', text: err?.message || 'Could not update profile.' });
    } finally {
      setProfileSaving(false);
    }
  };

  const isSyntheticAccount = Boolean(
    customerUser?.hasSyntheticEmail ||
      customerUser?.email?.endsWith('@customer.lovewish.local')
  );
  const isRealEmailFirebase = Boolean(
    firebaseUser && !firebaseUser.isAnonymous && !isSyntheticAccount
  );
  const isFirebasePasswordUser = Boolean(
    isRealEmailFirebase && firebaseUser && hasPasswordProvider(firebaseUser)
  );
  const isFirebaseGoogleOnlyUser = Boolean(
    isRealEmailFirebase && firebaseUser && !hasPasswordProvider(firebaseUser)
  );

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    if (pwSaving) return;
    setPwFeedback(null);

    if (isFirebaseGoogleOnlyUser) {
      setPwFeedback({
        type: 'error',
        text: 'Your account uses Google Sign-In. Manage your password directly in your Google Account settings.',
      });
      return;
    }

    if (!currentPassword) {
      setPwFeedback({
        type: 'error',
        text: 'Please enter your current password to verify your identity.',
      });
      return;
    }

    if (newPassword.trim().length < 6) {
      setPwFeedback({
        type: 'error',
        text: 'New password must be at least 6 non-space characters.',
      });
      return;
    }

    setPwSaving(true);
    try {
      if (isFirebasePasswordUser) {
        try {
          await reauthenticateAndUpdateFirebasePassword(currentPassword, newPassword);
          setPwFeedback({
            type: 'success',
            text: 'Firebase password updated successfully. No separate legacy password was stored.',
          });
          setCurrentPassword('');
          setNewPassword('');
          return;
        } catch (fbErr: any) {
          const code = String(fbErr?.code || '');
          if (
            code === 'auth/wrong-password' ||
            code === 'auth/invalid-credential' ||
            code === 'auth/invalid-login-credentials'
          ) {
            setPwFeedback({
              type: 'error',
              text: 'Your current password is incorrect. Please check and try again.',
            });
            return;
          }
          if (code === 'auth/requires-recent-login') {
            setPwFeedback({
              type: 'error',
              text: 'For your security, please sign out and sign back in before changing your password.',
            });
            return;
          }
          const friendly = formatFirebaseAuthError(fbErr);
          setPwFeedback({ type: 'error', text: friendly.message });
          return;
        }
      }

      // Legacy / synthetic login accounts only (never reached for real-email Firebase users)
      const res = await api.changePassword(currentPassword, newPassword);
      setPwFeedback({ type: 'success', text: res.message || 'Password updated successfully.' });
      setCurrentPassword('');
      setNewPassword('');
    } catch (err: any) {
      setPwFeedback({ type: 'error', text: err?.message || 'Failed to change password.' });
    } finally {
      setPwSaving(false);
    }
  };

  const handleLinkEmailPasswordCloud = async (e: FormEvent) => {
    e.preventDefault();
    if (linkingEmailCloud) return;
    const cleanEmail = (
      linkEmail ||
      (customerUser?.email && !customerUser.email.endsWith('@customer.lovewish.local')
        ? customerUser.email
        : '')
    )
      .trim()
      .toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setProfileFeedback({ type: 'error', text: 'Please enter a valid email address.' });
      return;
    }
    if (linkPassword.trim().length < 6) {
      setProfileFeedback({ type: 'error', text: 'Password must be at least 6 characters long.' });
      return;
    }
    setLinkingEmailCloud(true);
    setProfileFeedback(null);
    try {
      const { user, idToken } = await createOrLinkCustomerWithEmailPassword(
        cleanEmail,
        linkPassword,
        customerUser?.fullName || undefined
      );
      if (user.emailVerified) {
        const linked = await api.firebaseLink(idToken);
        setCustomerSession(linked.token, linked.user);
        await fetchDashboard(false);
        setProfileFeedback({
          type: 'success',
          text: 'Email/Password Cloud Sync linked! Your projects and orders now sync live across devices.',
        });
      } else {
        setProfileFeedback({
          type: 'success',
          text: `Verification email sent to ${cleanEmail}. Click the link in your inbox, then tap "I Verified — Refresh Status" below to finish linking.`,
        });
      }
      setLinkPassword('');
    } catch (err: any) {
      setProfileFeedback({
        type: 'error',
        text: formatFirebaseAuthError(err).message || err?.message || 'Could not link Email/Password account.',
      });
    } finally {
      setLinkingEmailCloud(false);
    }
  };

  const handleLinkGoogleAccount = async () => {
    if (linkingCloud) return;
    setLinkingCloud(true);
    setProfileFeedback(null);
    setProjectNotice(null);
    try {
      const { idToken } = await signInWithGooglePopup();
      const linked = await api.firebaseLink(idToken);
      setCustomerSession(linked.token, linked.user);
      await fetchDashboard(false);
      setProfileFeedback({
        type: 'success',
        text: 'Google Cloud Sync connected! Your projects & orders now sync in real time.',
      });
      setProjectNotice({
        type: 'success',
        text: 'Google Cloud Sync connected!',
      });
    } catch (err: any) {
      const msg = err?.message || 'Unable to connect Google Cloud Sync.';
      setProfileFeedback({ type: 'error', text: msg });
      setProjectNotice({ type: 'error', text: msg });
    } finally {
      setLinkingCloud(false);
    }
  };

  const handleResendVerification = async () => {
    if (resendingVerification) return;
    setResendingVerification(true);
    setProfileFeedback(null);
    try {
      await sendFirebaseVerificationEmail();
      await reloadFirebaseUser();
      setProfileFeedback({
        type: 'success',
        text: 'Verification email sent. Open your inbox, click the link, then tap "I Verified — Refresh Status".',
      });
    } catch (err: any) {
      setProfileFeedback({
        type: 'error',
        text: err?.message || 'Could not send verification email.',
      });
    } finally {
      setResendingVerification(false);
    }
  };

  const handleCheckVerificationStatus = async () => {
    if (checkingVerification) return;
    setCheckingVerification(true);
    setProfileFeedback(null);
    try {
      const refreshed = await reloadFirebaseUser();
      if (refreshed?.emailVerified) {
        const idToken = await refreshed.getIdToken(true);
        const linked = await api.firebaseLink(idToken);
        setCustomerSession(linked.token, linked.user);
        await fetchDashboard(false);
        setProfileFeedback({
          type: 'success',
          text: 'Email verified! Direct Firebase Cloud Sync is now active for your account.',
        });
      } else {
        setProfileFeedback({
          type: 'error',
          text: 'Your email is not marked verified yet. Please click the verification link in your inbox (or Spam folder) and try again.',
        });
      }
    } catch (err: any) {
      setProfileFeedback({
        type: 'error',
        text: err?.message || 'Could not check verification status right now.',
      });
    } finally {
      setCheckingVerification(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F4F0] text-stone-900 font-sans-clean flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-stone-200 px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigateTo('/')}
            className="flex items-center gap-2 cursor-pointer shrink-0"
          >
            <div className="w-8 h-8 rounded-xl bg-rose-700 text-white flex items-center justify-center shrink-0">
              <Heart className="w-4 h-4 fill-white" />
            </div>
            <span className="font-serif-romantic text-base sm:text-lg font-bold text-stone-950 whitespace-nowrap">LoveWish</span>
          </button>
          <span className="text-stone-300 hidden sm:inline">/</span>
          <span className="text-sm font-semibold text-stone-700 hidden sm:inline truncate">
            Customer Studio
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => navigateTo('/order')}
            className="px-3 sm:px-3.5 py-2 min-h-[40px] rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
          >
            <span className="sm:hidden">+ Order</span>
            <span className="hidden sm:inline">New Surprise Order</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              await logoutCustomer();
              navigateTo('/');
            }}
            aria-label="Logout"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-stone-200 hover:bg-stone-50 text-xs font-semibold text-stone-700 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </header>

      <div className="flex-1 max-w-6xl w-full mx-auto px-3.5 sm:px-6 py-5 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Sidebar Nav */}
        <aside className="lg:col-span-3 space-y-3 sm:space-y-4 min-w-0">
          <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 space-y-1">
            <div className="text-xs font-semibold uppercase tracking-wider text-stone-400">
              Account
            </div>
            <div className="font-serif-romantic text-lg font-bold text-stone-950 truncate">
              {customerUser?.fullName || 'Customer'}
            </div>
            <div className="text-xs text-stone-500 truncate">{customerUser?.email}</div>
          </div>

          <nav className="rounded-2xl border border-stone-200 bg-white p-2 flex lg:flex-col overflow-x-auto no-scrollbar gap-1.5 lg:gap-1">
            {[
              { id: 'projects' as DashTab, label: 'My Surprise Projects', icon: Sparkles, count: projects.length },
              { id: 'orders' as DashTab, label: 'My Orders', icon: ShoppingBag, count: orders.length },
              { id: 'payments' as DashTab, label: 'Payment History', icon: CreditCard, count: payments.length },
              { id: 'profile' as DashTab, label: 'Profile & Password', icon: User },
            ].map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`shrink-0 lg:w-full flex items-center justify-between gap-2 px-3.5 py-2.5 min-h-[40px] rounded-xl text-xs sm:text-sm font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-rose-700 text-white'
                      : 'text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        active ? 'text-rose-100' : 'text-stone-400'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Panel */}
        <section className="lg:col-span-9 space-y-6 min-w-0">
          {error && !loadFailed && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800 flex flex-wrap items-center justify-between gap-3">
              <span>{error}</span>
              <button
                type="button"
                disabled={refreshing}
                onClick={() => fetchDashboard(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span>Retry</span>
              </button>
            </div>
          )}

          {loading ? (
            <div className="h-64 rounded-2xl border border-stone-200 bg-white animate-pulse" />
          ) : loadFailed ? (
            <div className="rounded-2xl border border-rose-200 bg-white p-8 sm:p-10 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="font-serif-romantic text-2xl font-bold text-stone-950">
                  Could not load your dashboard
                </h2>
                <p className="text-sm text-stone-600 max-w-md mx-auto">
                  {error || 'Please check your connection and try again.'}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    fetchDashboard(false);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-sm font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Try Again</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('/login')}
                  className="px-5 py-2.5 min-h-[44px] rounded-xl border border-stone-200 text-stone-700 hover:bg-stone-50 text-sm font-semibold cursor-pointer"
                >
                  Go to Login
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* TAB: PROJECTS */}
              {activeTab === 'projects' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h1 className="font-serif-romantic text-2xl font-bold text-stone-950">
                        My Surprise Projects
                      </h1>
                      <p className="text-xs sm:text-sm text-stone-500">
                        Customize photos, music, love letters, and manage each private recipient link.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={refreshing}
                      onClick={() => fetchDashboard(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 disabled:opacity-50 text-xs font-semibold text-stone-700 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                      <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
                    </button>
                  </div>

                  {projectNotice && (
                    <div
                      className={`p-3.5 rounded-xl border text-xs font-medium ${
                        projectNotice.type === 'success'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-rose-50 border-rose-200 text-rose-800'
                      }`}
                    >
                      {projectNotice.text}
                    </div>
                  )}

                  {(!firebaseUser || firebaseUser.uid !== customerUser?.uid || firebaseUser.isAnonymous) && (
                    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Tip: Link your Email/Password login in Profile so your customizations &amp; permanent share links sync live across all your devices.
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('profile')}
                        className="px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white font-semibold cursor-pointer"
                      >
                        Set Up Cloud Sync
                      </button>
                    </div>
                  )}

                  {projects.length === 0 ? (
                    <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center space-y-4">
                      <h3 className="font-serif-romantic text-xl font-bold text-stone-900">
                        No Active Surprise Projects Yet
                      </h3>
                      <p className="text-sm text-stone-600 max-w-md mx-auto">
                        Surprise projects unlock automatically as soon as your UPI payment is verified by Super Admin.
                      </p>
                      <button
                        type="button"
                        onClick={() => navigateTo('/order')}
                        className="px-5 py-2.5 rounded-xl bg-rose-700 text-white text-sm font-semibold cursor-pointer"
                      >
                        Create a Surprise Order
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {projects.map((project) => {
                        const shareUrl = generateProjectShareUrl(project.shareId);
                        const isLive = project.isActive && project.isPublic;
                        return (
                          <div
                            key={project.id}
                            className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 space-y-5"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                              <div className="space-y-1 min-w-0">
                                <div className="flex items-center gap-2.5 flex-wrap">
                                  <h2 className="font-serif-romantic text-xl font-bold text-stone-950">
                                    {project.title}
                                  </h2>
                                  <span
                                    className={`text-xs font-semibold ${
                                      isLive ? 'text-emerald-700' : 'text-amber-700'
                                    }`}
                                  >
                                    • {isLive ? 'Share Link Active' : project.isActive ? 'Paused by You' : 'Suspended by Admin'}
                                  </span>
                                </div>
                                <p className="text-xs text-stone-500">
                                  Partner: <strong className="text-stone-700">{project.config.recipientName}</strong> ·{' '}
                                  <strong className="text-stone-700">
                                    {isCanonicalOccasionSlug(project.categorySlug)
                                      ? `${getCanonicalSpec(project.categorySlug).name} · ${getCanonicalSpec(project.categorySlug).themeName}`
                                      : project.categorySlug}
                                  </strong>{' '}
                                  · Views: <strong className="text-stone-700 tabular-nums">{project.viewCount || 0}</strong>
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => navigateTo(`/customize/${encodeURIComponent(project.id)}`)}
                                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer transition-colors"
                                >
                                  <Wand2 className="w-3.5 h-3.5" />
                                  <span>Customize Surprise</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => navigateTo(`/s/${encodeURIComponent(project.shareId)}`)}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[40px] rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-800 text-xs font-semibold cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Preview</span>
                                </button>
                              </div>
                            </div>

                            {/* Unique Sharing URL Box */}
                            <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 flex flex-col sm:flex-row sm:items-center gap-3">
                              <div className="flex-1 min-w-0">
                                <div className="text-[11px] uppercase tracking-wider font-semibold text-stone-500">
                                  Unique Recipient Share Link (No login needed)
                                </div>
                                <div className="font-mono text-xs text-stone-800 truncate mt-0.5 select-all">
                                  {shareUrl}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleCopyShareLink(project)}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-white border border-stone-300 hover:bg-stone-100 text-xs font-semibold text-stone-800 cursor-pointer"
                                >
                                  {copiedId === project.id ? (
                                    <>
                                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                                      <span>Copied</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5" />
                                      <span>Copy Link</span>
                                    </>
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleWhatsAppShare(project)}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                                >
                                  <Share2 className="w-3.5 h-3.5" />
                                  <span>WhatsApp</span>
                                </button>
                              </div>
                            </div>

                            {/* Link Management Controls */}
                            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                                <button
                                  type="button"
                                  onClick={() => handleTogglePublic(project)}
                                  disabled={!project.isActive || busyProjectId === project.id}
                                  className="inline-flex items-center gap-1.5 py-1 text-stone-600 hover:text-stone-950 font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  <Power className="w-3.5 h-3.5" />
                                  <span>
                                    {busyProjectId === project.id
                                      ? 'Updating...'
                                      : project.isPublic
                                      ? 'Pause / Deactivate Link'
                                      : 'Activate Sharing Link'}
                                  </span>
                                </button>

                                {confirmRegenId === project.id ? (
                                  <span className="inline-flex items-center gap-2 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-lg">
                                    <span className="text-rose-800 font-semibold">Retire old URL?</span>
                                    <button
                                      type="button"
                                      disabled={busyProjectId === project.id}
                                      onClick={() => handleRegenerateShare(project)}
                                      className="px-2 py-0.5 rounded bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmRegenId(null)}
                                      className="px-2 py-0.5 rounded border border-stone-300 bg-white text-stone-700 font-semibold cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busyProjectId === project.id}
                                    onClick={() => setConfirmRegenId(project.id)}
                                    className="inline-flex items-center gap-1.5 py-1 text-stone-600 hover:text-rose-700 font-semibold cursor-pointer disabled:opacity-50"
                                  >
                                    <RefreshCw className="w-3.5 h-3.5" />
                                    <span>Regenerate Link ID</span>
                                  </button>
                                )}
                              </div>

                              <span className="text-stone-400 tabular-nums">
                                Updated {new Date(project.updatedAt).toLocaleDateString()}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB: ORDERS */}
              {activeTab === 'orders' && (
                <div className="space-y-4">
                  <h1 className="font-serif-romantic text-2xl font-bold text-stone-950">My Orders</h1>
                  {orders.length === 0 ? (
                    <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
                      You have no orders recorded yet.
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-stone-200 bg-white overflow-x-auto">
                      <table className="w-full min-w-[580px] text-left text-sm">
                        <thead className="border-b border-stone-200 text-xs uppercase text-stone-500">
                          <tr>
                            <th className="py-3.5 px-4">Order ID</th>
                            <th className="py-3.5 px-4">Occasion & Partner</th>
                            <th className="py-3.5 px-4">Amount</th>
                            <th className="py-3.5 px-4">Order Status</th>
                            <th className="py-3.5 px-4">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                          {orders.map((ord) => (
                            <tr key={ord.id}>
                              <td className="py-3.5 px-4 font-mono text-xs font-semibold tabular-nums">
                                {ord.orderCode}
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="font-semibold text-stone-900">{ord.categoryName}</div>
                                <div className="text-xs text-stone-500">
                                  {ord.packageName} • Partner: {ord.partnerName}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 font-semibold tabular-nums">₹{ord.amount}</td>
                              <td className="py-3.5 px-4 text-xs font-semibold">
                                <span
                                  className={
                                    isPaidPaymentStatus(ord.paymentStatus) || ord.status === 'approved'
                                      ? 'text-emerald-700'
                                      : ord.status === 'rejected' || ord.status === 'cancelled'
                                      ? 'text-rose-700'
                                      : 'text-amber-700'
                                  }
                                >
                                  {formatOrderStatusBadge(ord.status, ord.paymentStatus)}
                                </span>
                              </td>
                              <td className="py-3.5 px-4">
                                {ord.projectId ? (
                                  <button
                                    type="button"
                                    onClick={() => navigateTo(`/customize/${encodeURIComponent(ord.projectId!)}`)}
                                    className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
                                  >
                                    Open Studio
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => navigateTo(`/pay/${encodeURIComponent(ord.id)}`)}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-stone-700 hover:underline cursor-pointer"
                                  >
                                    <span>Payment Page</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* TAB: PAYMENTS */}
              {activeTab === 'payments' && (
                <div className="space-y-4">
                  <h1 className="font-serif-romantic text-2xl font-bold text-stone-950">
                    Payment History
                  </h1>
                  {payments.length === 0 ? (
                    <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
                      No payment records found.
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-stone-200 bg-white overflow-x-auto">
                      <table className="w-full min-w-[560px] text-left text-sm">
                        <thead className="border-b border-stone-200 text-xs uppercase text-stone-500">
                          <tr>
                            <th className="py-3.5 px-4">Order</th>
                            <th className="py-3.5 px-4">Method & UTR</th>
                            <th className="py-3.5 px-4">Amount</th>
                            <th className="py-3.5 px-4">Verification Status</th>
                            <th className="py-3.5 px-4">Date</th>
                            <th className="py-3.5 px-4">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                          {payments.map((pay) => (
                            <tr key={pay.id}>
                              <td className="py-3.5 px-4 font-mono text-xs font-semibold tabular-nums">
                                {pay.orderCode}
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="text-xs font-semibold uppercase">{pay.method}</div>
                                <div className="text-xs font-mono text-stone-500">
                                  {pay.utrNumber ? `UTR: ${pay.utrNumber}` : 'No UTR entered'}
                                </div>
                              </td>
                              <td className="py-3.5 px-4 font-semibold tabular-nums">₹{pay.amount}</td>
                              <td className="py-3.5 px-4 text-xs font-semibold">
                                <span
                                  className={
                                    isPaidPaymentStatus(pay.status)
                                      ? 'text-emerald-700'
                                      : pay.status === 'rejected' || pay.status === 'refunded'
                                      ? 'text-rose-700'
                                      : 'text-amber-700'
                                  }
                                >
                                  {formatPaymentStatusBadge(pay.status)}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-xs text-stone-500 tabular-nums">
                                {new Date(pay.createdAt).toLocaleDateString()}
                              </td>
                              <td className="py-3.5 px-4">
                                <button
                                  type="button"
                                  onClick={() => navigateTo(`/pay/${encodeURIComponent(pay.orderId)}`)}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-stone-700 hover:text-rose-700 hover:underline cursor-pointer"
                                >
                                  <span>{isPaidPaymentStatus(pay.status) ? 'Receipt' : 'Payment Page'}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* TAB: PROFILE & PASSWORD */}
              {activeTab === 'profile' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <form
                    onSubmit={handleProfileSave}
                    className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 space-y-4"
                  >
                    <h2 className="font-serif-romantic text-xl font-bold text-stone-950">
                      My Profile
                    </h2>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Mobile Number
                      </label>
                      <input
                        type="tel"
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm tabular-nums focus:ring-2 focus:ring-rose-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Account Email
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={customerUser?.email || ''}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-stone-50 text-sm text-stone-500"
                      />
                    </div>
                    {profileFeedback && (
                      <div
                        className={`p-3 rounded-xl border text-xs font-medium ${
                          profileFeedback.type === 'success'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-rose-50 border-rose-200 text-rose-800'
                        }`}
                      >
                        {profileFeedback.text}
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={profileSaving}
                      className="w-full min-h-[44px] py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                    >
                      {profileSaving ? 'Saving...' : 'Update Profile'}
                    </button>
                  </form>

                  {isFirebaseGoogleOnlyUser ? (
                    <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 space-y-3">
                      <div className="flex items-center gap-2">
                        <Lock className="w-4 h-4 text-rose-700" />
                        <h2 className="font-serif-romantic text-xl font-bold text-stone-950">
                          Password &amp; Sign-In
                        </h2>
                      </div>
                      <p className="text-sm text-stone-600 leading-relaxed">
                        You signed in with <strong>Google</strong> ({firebaseUser?.email}). Your
                        sign-in security is managed directly by your Google Account — LoveWish does
                        not store a password for this account.
                      </p>
                      <div className="p-3 rounded-xl border border-stone-200 bg-stone-50 text-xs text-stone-600">
                        To change your Google password or enable 2-Step Verification, visit your
                        Google Account security settings.
                      </div>
                    </div>
                  ) : (
                    <form
                      onSubmit={handlePasswordChange}
                      className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 space-y-4"
                    >
                      <div className="flex items-center gap-2">
                        <Lock className="w-4 h-4 text-rose-700" />
                        <h2 className="font-serif-romantic text-xl font-bold text-stone-950">
                          Change Password
                        </h2>
                      </div>
                      <p className="text-xs text-stone-600">
                        {isFirebasePasswordUser
                          ? 'Updates your Email/Password login directly in Firebase Authentication after verifying your current password.'
                          : 'Updates your legacy login password after verifying your current password.'}
                      </p>
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          Current Password
                        </label>
                        <div className="relative">
                          <input
                            type={showCurrentPassword ? 'text' : 'password'}
                            required
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            placeholder="Enter your current password"
                            className="w-full px-3.5 py-2.5 pr-11 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            aria-label={showCurrentPassword ? 'Hide password' : 'Show password'}
                            onClick={() => setShowCurrentPassword((prev) => !prev)}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-stone-400 hover:text-stone-700 cursor-pointer"
                          >
                            {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          New Password (min 6 characters)
                        </label>
                        <div className="relative">
                          <input
                            type={showNewPassword ? 'text' : 'password'}
                            required
                            minLength={6}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            className="w-full px-3.5 py-2.5 pr-11 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                            onClick={() => setShowNewPassword((prev) => !prev)}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-stone-400 hover:text-stone-700 cursor-pointer"
                          >
                            {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                      {pwFeedback && (
                        <div
                          className={`p-3 rounded-xl border text-xs font-medium ${
                            pwFeedback.type === 'success'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : 'bg-rose-50 border-rose-200 text-rose-800'
                          }`}
                        >
                          {pwFeedback.text}
                        </div>
                      )}
                      <button
                        type="submit"
                        disabled={pwSaving}
                        className="w-full min-h-[44px] py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                      >
                        {pwSaving ? 'Updating Password...' : 'Change Password'}
                      </button>
                    </form>
                  )}

                  <div className="md:col-span-2 rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <h3 className="font-serif-romantic text-lg font-bold text-stone-950">
                          Cloud Sync &amp; Email Verification
                        </h3>
                        <p className="text-xs text-stone-600">
                          {customerUser?.hasSyntheticEmail || customerUser?.email?.endsWith('@customer.lovewish.local')
                            ? 'Your account uses a placeholder login email (no real email was provided on order). Link an Email/Password login below (or optional Google account) to enable permanent cross-device cloud sync.'
                            : firebaseUser && firebaseUser.uid === customerUser?.uid && !firebaseUser.isAnonymous
                            ? firebaseUser.emailVerified
                              ? `Connected to Firebase Cloud (${firebaseUser.email}) via ${
                                  hasPasswordProvider(firebaseUser)
                                    ? 'Email/Password'
                                    : hasGoogleProvider(firebaseUser)
                                    ? 'Google'
                                    : 'Firebase Auth'
                                }. Projects, orders & share links sync live.`
                              : `Connected as ${firebaseUser.email}. Verify your email to enable direct cloud writes.`
                            : 'Link an Email/Password login below so your surprises, orders, and share links sync live across devices.'}
                        </p>
                        {customerUser?.uid && (
                          <p className="text-[11px] text-stone-400 font-mono">
                            Account ID: {customerUser.uid.slice(0, 12)}...
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {firebaseUser && !firebaseUser.isAnonymous && !firebaseUser.emailVerified && (
                          <>
                            <button
                              type="button"
                              disabled={resendingVerification || checkingVerification}
                              onClick={handleResendVerification}
                              className="px-4 py-2 rounded-xl border border-amber-300 bg-amber-50 disabled:opacity-50 text-amber-900 text-xs font-semibold cursor-pointer"
                            >
                              {resendingVerification ? 'Sending...' : 'Send Verification Email'}
                            </button>
                            <button
                              type="button"
                              disabled={checkingVerification || resendingVerification}
                              onClick={handleCheckVerificationStatus}
                              className="px-4 py-2 rounded-xl bg-amber-800 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                            >
                              {checkingVerification ? 'Checking...' : 'I Verified — Refresh Status'}
                            </button>
                          </>
                        )}
                        {(!firebaseUser || firebaseUser.uid !== customerUser?.uid || firebaseUser.isAnonymous) && (
                          <button
                            type="button"
                            disabled={linkingCloud}
                            onClick={handleLinkGoogleAccount}
                            className="px-4 py-2 rounded-xl border border-stone-200 hover:bg-stone-50 disabled:opacity-50 text-stone-600 text-xs font-medium cursor-pointer"
                          >
                            {linkingCloud ? 'Linking...' : 'Or Link Google (Optional)'}
                          </button>
                        )}
                      </div>
                    </div>

                    {(!firebaseUser || firebaseUser.uid !== customerUser?.uid || firebaseUser.isAnonymous) && (
                      <form
                        onSubmit={handleLinkEmailPasswordCloud}
                        className="pt-4 border-t border-stone-100 grid sm:grid-cols-3 gap-3 items-end"
                      >
                        <div>
                          <label className="block text-xs font-semibold text-stone-700 mb-1">
                            Email Address
                          </label>
                          <input
                            type="email"
                            required
                            value={
                              linkEmail ||
                              (customerUser?.email &&
                              !customerUser.email.endsWith('@customer.lovewish.local')
                                ? customerUser.email
                                : '')
                            }
                            onChange={(e) => setLinkEmail(e.target.value)}
                            placeholder="you@example.com"
                            className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs focus:ring-2 focus:ring-rose-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-stone-700 mb-1">
                            Create Cloud Password
                          </label>
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={linkPassword}
                            onChange={(e) => setLinkPassword(e.target.value)}
                            placeholder="Min 6 characters"
                            className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs focus:ring-2 focus:ring-rose-500 focus:outline-none"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={linkingEmailCloud}
                          className="min-h-[38px] px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-600 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                        >
                          {linkingEmailCloud ? 'Linking...' : 'Link Email/Password Sync'}
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
