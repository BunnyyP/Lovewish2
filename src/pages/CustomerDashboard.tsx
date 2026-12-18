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
} from 'lucide-react';
import { api, getCustomerToken } from '../services/apiClient';
import {
  reloadFirebaseUser,
  sendFirebaseVerificationEmail,
  signInWithGooglePopup,
  updateFirebasePassword,
} from '../services/firebaseClient';
import {
  saveUserProfileToFirestore,
  subscribeCustomerOrdersFromFirestore,
  syncProjectToFirestore,
} from '../services/firestoreService';
import { usePlatform } from '../context/PlatformContext';
import { OrderRecord, PaymentRecord, SurpriseProject } from '../types';
import { generateProjectShareUrl } from '../utils/storage';
import { getCanonicalSpec, isCanonicalOccasionSlug } from '../utils/catalogLock';
import { navigateTo } from '../utils/router';

type DashTab = 'projects' | 'orders' | 'payments' | 'profile';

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
  const [error, setError] = useState<string | null>(null);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [projects, setProjects] = useState<SurpriseProject[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Profile & password forms
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [linkingCloud, setLinkingCloud] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMessage, setPwMessage] = useState<string | null>(null);

  const fetchDashboard = useCallback(async () => {
    if (sessionLoading) return;
    try {
      setError(null);
      const res = await api.getCustomerDashboard();
      setCustomerSession(getCustomerToken(), res.user);
      setOrders(res.orders || []);
      setPayments(res.payments || []);
      setProjects(res.projects || []);
      setFullName(res.user.fullName || '');
      setMobile(res.user.mobile || '');
    } catch (err: any) {
      const msg = String(err?.message || '').toLowerCase();
      if (
        msg.includes('authentication required') ||
        msg.includes('unauthorized') ||
        msg.includes('account not found') ||
        msg.includes('401')
      ) {
        await logoutCustomer();
        navigateTo('/login', true);
        return;
      }
      setError(err?.message || 'Session expired. Please log in again.');
    } finally {
      setLoading(false);
    }
  }, [sessionLoading, setCustomerSession, logoutCustomer]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  // Live Firestore order status updates when authenticated with Firebase Auth
  useEffect(() => {
    if (!firebaseAuthReady || !firebaseUser?.uid || !customerUser?.uid) return;
    if (firebaseUser.uid !== customerUser.uid) return;
    const unsub = subscribeCustomerOrdersFromFirestore(firebaseUser.uid, (fsOrders) => {
      if (fsOrders.length > 0) {
        setOrders((prev) => {
          const merged = new Map<string, OrderRecord>();
          prev.forEach((o) => merged.set(o.id, o));
          fsOrders.forEach((o) => merged.set(o.id, { ...merged.get(o.id), ...o }));
          return Array.from(merged.values());
        });
      }
    });
    return unsub;
  }, [firebaseAuthReady, firebaseUser?.uid, customerUser?.uid]);

  const handleCopyShareLink = (project: SurpriseProject) => {
    const url = generateProjectShareUrl(project.shareId);
    navigator.clipboard.writeText(url);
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
    try {
      setError(null);
      const res = await api.saveCustomerProject(project.id, {
        config: project.config,
        isPublic: !project.isPublic,
      });
      setProjects((prev) => prev.map((p) => (p.id === project.id ? res.project : p)));
      if (firebaseUser && firebaseUser.uid === customerUser?.uid && firebaseUser.emailVerified) {
        await syncProjectToFirestore(res.project).catch((syncErr: any) => {
          console.warn('Firestore visibility sync warning:', syncErr?.message || syncErr);
        });
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to update sharing link visibility.');
    }
  };

  const handleRegenerateShare = async (project: SurpriseProject) => {
    if (
      !window.confirm(
        'Generate a new sharing link? Your old sharing URL will immediately stop working.'
      )
    ) {
      return;
    }
    try {
      setError(null);
      const prevShareId = project.shareId;
      const res = await api.regenerateProjectShareId(project.id);
      setProjects((prev) => prev.map((p) => (p.id === project.id ? res.project : p)));
      if (firebaseUser && firebaseUser.uid === customerUser?.uid && firebaseUser.emailVerified) {
        await syncProjectToFirestore(res.project, { previousShareId: prevShareId }).catch(
          (syncErr: any) => {
            console.warn('Firestore share regeneration sync warning:', syncErr?.message || syncErr);
          }
        );
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to regenerate sharing link.');
    }
  };

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileMessage(null);
    try {
      const res = await api.updateCustomerProfile({ fullName, mobile });
      setCustomerSession(getCustomerToken(), res.user);
      saveUserProfileToFirestore({
        ...res.user,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
      setProfileMessage('Profile updated successfully.');
    } catch (err: any) {
      setProfileMessage(err?.message || 'Could not update profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setPwSaving(true);
    setPwMessage(null);
    try {
      const res = await api.changePassword(currentPassword, newPassword);
      if (firebaseUser) {
        await updateFirebasePassword(newPassword).catch(() => {});
      }
      setPwMessage(res.message);
      setCurrentPassword('');
      setNewPassword('');
    } catch (err: any) {
      setPwMessage(err?.message || 'Failed to change password.');
    } finally {
      setPwSaving(false);
    }
  };

  const handleLinkGoogleAccount = async () => {
    setLinkingCloud(true);
    setProfileMessage(null);
    try {
      const { idToken } = await signInWithGooglePopup();
      const linked = await api.firebaseLink(idToken);
      setCustomerSession(linked.token, linked.user);
      await fetchDashboard();
      setProfileMessage('Google Cloud Sync connected! Your projects & orders now sync in real time.');
    } catch (err: any) {
      setProfileMessage(err?.message || 'Unable to connect Google Cloud Sync.');
    } finally {
      setLinkingCloud(false);
    }
  };

  const handleResendVerification = async () => {
    try {
      await sendFirebaseVerificationEmail();
      await reloadFirebaseUser();
      setProfileMessage('Verification email sent. Check your inbox and click the verification link.');
    } catch (err: any) {
      setProfileMessage(err?.message || 'Could not send verification email.');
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
          {error && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
              {error}
            </div>
          )}

          {loading ? (
            <div className="h-64 rounded-2xl border border-stone-200 bg-white animate-pulse" />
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
                      onClick={fetchDashboard}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-700 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Refresh</span>
                    </button>
                  </div>

                  {(!firebaseUser || firebaseUser.uid !== customerUser?.uid) && (
                    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Tip: Connect Google Cloud Sync so your customizations &amp; share link updates stay synced everywhere.
                      </span>
                      <button
                        type="button"
                        disabled={linkingCloud}
                        onClick={handleLinkGoogleAccount}
                        className="px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white font-semibold cursor-pointer"
                      >
                        {linkingCloud ? 'Connecting...' : 'Connect Google Cloud Sync'}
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
                                  disabled={!project.isActive}
                                  className="inline-flex items-center gap-1.5 py-1 text-stone-600 hover:text-stone-950 font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  <Power className="w-3.5 h-3.5" />
                                  <span>{project.isPublic ? 'Pause / Deactivate Link' : 'Activate Sharing Link'}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleRegenerateShare(project)}
                                  className="inline-flex items-center gap-1.5 py-1 text-stone-600 hover:text-rose-700 font-semibold cursor-pointer"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  <span>Regenerate Link ID</span>
                                </button>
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
                              <td className="py-3.5 px-4 text-xs font-semibold capitalize">
                                {ord.status.replace(/_/g, ' ')}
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
                              <td className="py-3.5 px-4 text-xs font-semibold capitalize">
                                {pay.status}
                              </td>
                              <td className="py-3.5 px-4 text-xs text-stone-500 tabular-nums">
                                {new Date(pay.createdAt).toLocaleDateString()}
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
                    {profileMessage && (
                      <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-800">
                        {profileMessage}
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={profileSaving}
                      className="w-full min-h-[44px] py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-sm font-semibold cursor-pointer"
                    >
                      {profileSaving ? 'Saving...' : 'Update Profile'}
                    </button>
                  </form>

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
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Current Password
                      </label>
                      <input
                        type="password"
                        required
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Leave blank if Google-only account"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        New Password (min 6 characters)
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
                      />
                    </div>
                    {pwMessage && (
                      <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-800">
                        {pwMessage}
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={pwSaving}
                      className="w-full py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-sm font-semibold cursor-pointer"
                    >
                      {pwSaving ? 'Updating Password...' : 'Change Password'}
                    </button>
                  </form>

                  <div className="md:col-span-2 rounded-2xl border border-stone-200 bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <h3 className="font-serif-romantic text-lg font-bold text-stone-950">
                        Cloud Sync &amp; Email Verification
                      </h3>
                      <p className="text-xs text-stone-600">
                        {firebaseUser && firebaseUser.uid === customerUser?.uid
                          ? firebaseUser.emailVerified
                            ? `Connected to Firebase Cloud (${firebaseUser.email}). Projects & order status sync live.`
                            : `Connected as ${firebaseUser.email}. Verify your email to enable direct cloud writes.`
                          : 'Link your Google account so your surprises and order status sync directly in Firebase Cloud.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {firebaseUser && firebaseUser.uid === customerUser?.uid && !firebaseUser.emailVerified && (
                        <button
                          type="button"
                          onClick={handleResendVerification}
                          className="px-4 py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold cursor-pointer"
                        >
                          Send Verification Email
                        </button>
                      )}
                      {(!firebaseUser || firebaseUser.uid !== customerUser?.uid) && (
                        <button
                          type="button"
                          disabled={linkingCloud}
                          onClick={handleLinkGoogleAccount}
                          className="px-4 py-2 rounded-xl border border-stone-300 hover:bg-stone-50 text-stone-800 text-xs font-semibold cursor-pointer"
                        >
                          {linkingCloud ? 'Linking...' : 'Connect Google Cloud Sync'}
                        </button>
                      )}
                    </div>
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
