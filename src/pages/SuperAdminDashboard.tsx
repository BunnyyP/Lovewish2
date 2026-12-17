import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  ShoppingBag,
  CreditCard,
  Layers,
  Package as PackageIcon,
  Settings,
  ShieldAlert,
  LogOut,
  Check,
  X,
  Copy,
  RefreshCw,
  Search,
  ExternalLink,
  Trash2,
  Plus,
  Upload,
  KeyRound,
  Eye,
  Heart,
} from 'lucide-react';
import { api } from '../services/apiClient';
import { signInWithGooglePopup } from '../services/firebaseClient';
import {
  ADMIN_OWNER_EMAIL,
  deleteCategoryFromFirestore,
  deletePackageFromFirestore,
  fetchCategoriesFromFirestore,
  isFirebaseVerifiedAdmin,
  savePaymentToFirestore,
  savePlatformSettingsToFirestore,
  saveUserProfileToFirestore,
  subscribeAdminPaymentsFromFirestore,
  syncFullStoreToFirestore,
  syncOrderToFirestore,
  syncProjectToFirestore,
  upsertCategoryToFirestore,
  upsertPackageToFirestore,
} from '../services/firestoreService';
import { uploadMediaToServer } from '../services/mediaCloudService';
import { usePlatform } from '../context/PlatformContext';
import { OCCASION_PRESETS } from '../utils/occasionTemplates';
import { CategoryIcon } from '../components/CategoryIcon';
import { generateProjectShareUrl } from '../utils/storage';
import { navigateTo } from '../utils/router';
import { EXCLUSIVE_THEMES_CATALOG } from '../utils/themeStyles';
import {
  getCanonicalSpec,
  getLockedThemeForCategory,
  isCanonicalOccasionSlug,
} from '../utils/catalogLock';
import {
  ActivityLog,
  CategoryItem,
  OrderRecord,
  PackagePlan,
  PaymentRecord,
  PlatformSettings,
  SurpriseProject,
  UserProfile,
} from '../types';

type AdminTab =
  | 'overview'
  | 'customers'
  | 'orders'
  | 'payments'
  | 'categories'
  | 'packages'
  | 'settings'
  | 'platform';

export function SuperAdminDashboard() {
  const {
    logoutAdmin,
    refreshBootstrap,
    sessionLoading,
    firebaseAuthReady,
    firebaseUser,
    setAdminSession,
  } = usePlatform();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [syncingCloud, setSyncingCloud] = useState(false);

  const [kpis, setKpis] = useState({
    totalCustomers: 0,
    totalOrders: 0,
    totalRevenue: 0,
    pendingPayments: 0,
    approvedPayments: 0,
    rejectedPayments: 0,
    activeSurpriseLinks: 0,
  });

  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [packages, setPackages] = useState<PackagePlan[]>([]);
  const [projects, setProjects] = useState<SurpriseProject[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);

  // Filters & interactive state
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomerOrdersUid, setSelectedCustomerOrdersUid] = useState<string | null>(null);
  const [issuedLinkModal, setIssuedLinkModal] = useState<{
    title: string;
    link: string;
    mobile?: string;
    name?: string;
  } | null>(null);

  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<string>('all');
  const [previewProofUrl, setPreviewProofUrl] = useState<string | null>(null);
  const [paymentNotes, setPaymentNotes] = useState<Record<string, string>>({});
  const [paymentUtrs, setPaymentUtrs] = useState<Record<string, string>>({});

  // Category editor state
  const [catForm, setCatForm] = useState<Partial<CategoryItem> | null>(null);
  // Package editor state
  const [pkgForm, setPkgForm] = useState<Partial<PackagePlan> | null>(null);
  // Settings draft
  const [settingsDraft, setSettingsDraft] = useState<PlatformSettings | null>(null);
  const [uploadingQr, setUploadingQr] = useState(false);

  const showNotice = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const fetchOverview = useCallback(async () => {
    if (sessionLoading) return;
    try {
      setError(null);
      const res = await api.getAdminOverview();
      setKpis(res.kpis);
      setCustomers(res.customers || []);
      setOrders(res.orders || []);
      setPayments(res.payments || []);
      setCategories(res.categories || []);
      setPackages(res.packages || []);
      setProjects(res.projects || []);
      setSettings(res.settings);
      setSettingsDraft(res.settings);
      setActivityLogs(res.activityLogs || []);

      // Auto-seed Firestore catalog once if verified Google Admin signed in and Firestore categories are empty
      if (isFirebaseVerifiedAdmin() && (res.categories || []).length > 0) {
        fetchCategoriesFromFirestore()
          .then((fsCats) => {
            if (fsCats.length === 0) {
              syncFullStoreToFirestore({
                categories: res.categories || [],
                packages: res.packages || [],
                settings: res.settings || null,
                customers: res.customers || [],
                orders: res.orders || [],
                payments: res.payments || [],
                projects: res.projects || [],
              }).catch(() => {});
            }
          })
          .catch(() => {});
      }
    } catch (err: any) {
      const msg = String(err?.message || '').toLowerCase();
      if (
        msg.includes('unauthorized') ||
        msg.includes('forbidden') ||
        msg.includes('super admin access required') ||
        msg.includes('403')
      ) {
        await logoutAdmin();
        navigateTo('/admin/login', true);
        return;
      }
      setError(err?.message || 'Admin session invalid.');
    } finally {
      setLoading(false);
    }
  }, [sessionLoading, logoutAdmin]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  // Live Firestore payment listener for Google-verified Super Admin
  useEffect(() => {
    if (!firebaseAuthReady || !isFirebaseVerifiedAdmin()) return;
    return subscribeAdminPaymentsFromFirestore((fsPayments) => {
      if (fsPayments.length > 0) {
        setPayments((prev) => {
          const merged = new Map<string, PaymentRecord>();
          prev.forEach((p) => merged.set(p.id, p));
          fsPayments.forEach((p) => merged.set(p.id, { ...merged.get(p.id), ...p }));
          return Array.from(merged.values());
        });
      }
    });
  }, [firebaseAuthReady, firebaseUser?.uid]);

  const handleConnectGoogleAdmin = async () => {
    setSyncingCloud(true);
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
      const syncResult = await syncFullStoreToFirestore({
        categories,
        packages,
        settings,
        customers,
        orders,
        payments,
        projects,
      });
      showNotice(syncResult.message);
    } catch (err: any) {
      setError(err?.message || 'Unable to verify Google Admin for Cloud Firestore sync.');
    } finally {
      setSyncingCloud(false);
    }
  };

  const handleSyncAllToFirestore = async () => {
    setSyncingCloud(true);
    try {
      const res = await syncFullStoreToFirestore({
        categories,
        packages,
        settings,
        customers,
        orders,
        payments,
        projects,
      });
      if (res.success) {
        showNotice(res.message);
      } else {
        setError(res.message);
      }
    } catch (err: any) {
      setError(err?.message || 'Cloud Firestore sync failed.');
    } finally {
      setSyncingCloud(false);
    }
  };

  // Payment review handler
  const handlePaymentReview = async (
    payment: PaymentRecord,
    action: 'verify' | 'reject' | 'refund'
  ) => {
    try {
      const res = await api.verifyPaymentAdmin(payment.id, {
        action,
        adminNote: paymentNotes[payment.id] || undefined,
        utrNumber: paymentUtrs[payment.id] || payment.utrNumber || undefined,
      });
      if (isFirebaseVerifiedAdmin()) {
        savePaymentToFirestore(res.payment).catch(() => {});
        syncOrderToFirestore(res.order).catch(() => {});
        if (res.project) {
          syncProjectToFirestore(res.project).catch(() => {});
        }
        const matchedCustomer = customers.find((c) => c.uid === res.order.customerUid);
        if (matchedCustomer && action === 'verify') {
          saveUserProfileToFirestore({ ...matchedCustomer, status: 'active' }).catch(() => {});
        }
      }
      await fetchOverview();
      await refreshBootstrap();

      if (action === 'verify' && res.setupLink) {
        const fullLink = `${window.location.origin}${res.setupLink}`;
        setIssuedLinkModal({
          title: 'Payment Verified & Account Activated',
          link: fullLink,
          mobile: payment.customerMobile,
          name: payment.customerName,
        });
      } else {
        showNotice(`Payment marked as ${res.payment.status}.`);
      }
    } catch (err: any) {
      setError(err?.message || 'Payment review action failed.');
    }
  };

  // Customer management handlers
  const handleCustomerStatus = async (uid: string, status: UserProfile['status']) => {
    try {
      const res = await api.updateCustomerStatusAdmin(uid, { status });
      if (isFirebaseVerifiedAdmin()) {
        saveUserProfileToFirestore(res.customer).catch(() => {});
        projects
          .filter((p) => p.ownerUid === uid)
          .forEach((p) => {
            syncProjectToFirestore({ ...p, isActive: status === 'active' }).catch(() => {});
          });
      }
      await fetchOverview();
      showNotice(`Customer account updated to ${status}.`);
    } catch (err: any) {
      setError(err?.message || 'Unable to update customer status.');
    }
  };

  const handleResetCustomerPassword = async (customer: UserProfile) => {
    try {
      const res = await api.resetCustomerPasswordAdmin(customer.uid);
      const fullLink = `${window.location.origin}${res.setupLink}`;
      setIssuedLinkModal({
        title: 'One-Time Password Reset Link Issued',
        link: fullLink,
        mobile: customer.mobile,
        name: customer.fullName,
      });
      await fetchOverview();
    } catch (err: any) {
      setError(err?.message || 'Unable to issue password reset link.');
    }
  };

  // Category CRUD
  const handleSaveCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!catForm || !catForm.name || !catForm.slug) return;
    try {
      const res = await api.upsertCategoryAdmin({
        ...catForm,
        name: catForm.name,
        slug: catForm.slug,
      });
      if (isFirebaseVerifiedAdmin()) {
        upsertCategoryToFirestore(res.category).catch(() => {});
      }
      setCatForm(null);
      await fetchOverview();
      await refreshBootstrap();
      showNotice('Category saved.');
    } catch (err: any) {
      setError(err?.message || 'Failed to save category.');
    }
  };

  const handleToggleCategory = async (cat: CategoryItem) => {
    try {
      const res = await api.upsertCategoryAdmin({ ...cat, isActive: !cat.isActive });
      if (isFirebaseVerifiedAdmin()) {
        upsertCategoryToFirestore(res.category).catch(() => {});
      }
      await fetchOverview();
      await refreshBootstrap();
    } catch (err: any) {
      setError(err?.message || 'Unable to toggle category.');
    }
  };

  const handleDeleteCategory = async (id: string) => {
    if (!window.confirm('Delete this category?')) return;
    try {
      await api.deleteCategoryAdmin(id);
      if (isFirebaseVerifiedAdmin()) {
        deleteCategoryFromFirestore(id).catch(() => {});
      }
      await fetchOverview();
      await refreshBootstrap();
      showNotice('Category deleted.');
    } catch (err: any) {
      setError(err?.message || 'Failed to delete category.');
    }
  };

  // Package CRUD
  const handleSavePackage = async (e: FormEvent) => {
    e.preventDefault();
    if (!pkgForm || !pkgForm.name || pkgForm.price === undefined) return;
    try {
      const res = await api.upsertPackageAdmin({
        ...pkgForm,
        name: pkgForm.name,
        price: Number(pkgForm.price),
      });
      if (isFirebaseVerifiedAdmin()) {
        upsertPackageToFirestore(res.package).catch(() => {});
      }
      setPkgForm(null);
      await fetchOverview();
      await refreshBootstrap();
      showNotice('Package plan saved.');
    } catch (err: any) {
      setError(err?.message || 'Failed to save package.');
    }
  };

  const handleDeletePackage = async (id: string) => {
    if (!window.confirm('Delete this pricing package?')) return;
    try {
      await api.deletePackageAdmin(id);
      if (isFirebaseVerifiedAdmin()) {
        deletePackageFromFirestore(id).catch(() => {});
      }
      await fetchOverview();
      await refreshBootstrap();
      showNotice('Package deleted.');
    } catch (err: any) {
      setError(err?.message || 'Failed to delete package.');
    }
  };

  // Platform Settings save + QR upload
  const handleQrImageUpload = async (file: File) => {
    setUploadingQr(true);
    try {
      const res = await uploadMediaToServer(file, file.name, file.type);
      if (res.url && !res.url.startsWith('blob:') && settingsDraft) {
        setSettingsDraft({ ...settingsDraft, upiQrUrl: res.url });
        showNotice('QR image uploaded. Click Save Settings to apply.');
      }
    } catch {
      setError('Failed to upload QR code image.');
    } finally {
      setUploadingQr(false);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!settingsDraft) return;
    try {
      const res = await api.updatePlatformSettingsAdmin(settingsDraft);
      if (isFirebaseVerifiedAdmin()) {
        savePlatformSettingsToFirestore(res.settings).catch(() => {});
      }
      await fetchOverview();
      await refreshBootstrap();
      showNotice('Website & UPI payment settings updated globally.');
    } catch (err: any) {
      setError(err?.message || 'Failed to save settings.');
    }
  };

  const filteredCustomers = customers.filter((c) => {
    const q = customerSearch.toLowerCase().trim();
    if (!q) return true;
    return (
      c.fullName.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      (c.mobile || '').toLowerCase().includes(q)
    );
  });

  const filteredOrders = orders.filter((o) => {
    if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
    const q = orderSearch.toLowerCase().trim();
    if (!q) return true;
    return (
      o.orderCode.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      o.partnerName.toLowerCase().includes(q) ||
      o.customerMobile.toLowerCase().includes(q)
    );
  });

  const filteredPayments = payments.filter((p) =>
    paymentStatusFilter === 'all' ? true : p.status === paymentStatusFilter
  );

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard; badge?: number }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'payments', label: 'Payments', icon: CreditCard, badge: kpis.pendingPayments },
    { id: 'orders', label: 'Orders', icon: ShoppingBag, badge: orders.length },
    { id: 'customers', label: 'Customers', icon: Users, badge: customers.length },
    { id: 'categories', label: 'Categories', icon: Layers },
    { id: 'packages', label: 'Packages & Templates', icon: PackageIcon },
    { id: 'settings', label: 'Website & UPI Settings', icon: Settings },
    { id: 'platform', label: 'Platform Control & Logs', icon: ShieldAlert },
  ];

  return (
    <div className="min-h-screen bg-[#F5F2EE] text-stone-900 font-sans-clean flex flex-col">
      {/* Admin Header */}
      <header className="sticky top-0 z-30 bg-[#181416] text-white border-b border-stone-800 px-4 sm:px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-rose-700 flex items-center justify-center">
            <Heart className="w-4 h-4 fill-white text-white" />
          </div>
          <div>
            <span className="font-serif-romantic text-lg font-bold">LoveWish Super Admin</span>
            <span className="hidden sm:inline text-xs text-stone-400 ml-2.5">
              Operations & Verification Console
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={fetchOverview}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('/')}
            className="px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-xs font-semibold cursor-pointer"
          >
            Public Site
          </button>
          <button
            type="button"
            onClick={async () => {
              await logoutAdmin();
              navigateTo('/admin/login');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-xs font-semibold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </header>

      {toast && (
        <div className="bg-emerald-700 text-white px-4 py-2.5 text-xs font-semibold text-center">
          {toast}
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border-b border-rose-200 text-rose-800 px-4 py-2.5 text-xs font-semibold flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Navigation */}
        <aside className="lg:col-span-3 rounded-2xl border border-stone-200 bg-white p-2 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium cursor-pointer transition-colors ${
                  active ? 'bg-stone-900 text-white' : 'text-stone-700 hover:bg-stone-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`text-xs font-semibold tabular-nums ${
                      active ? 'text-rose-300' : 'text-rose-700'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Main Workspace */}
        <main className="lg:col-span-9 space-y-6">
          {loading ? (
            <div className="h-72 rounded-2xl border border-stone-200 bg-white animate-pulse" />
          ) : (
            <>
              {/* A. OVERVIEW */}
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h1 className="font-serif-romantic text-2xl sm:text-3xl font-bold text-stone-950">
                        Platform Overview
                      </h1>
                      <p className="text-xs sm:text-sm text-stone-500">
                        Real-time metrics across orders, UPI verification, and active surprise links.
                      </p>
                    </div>
                  </div>

                  {/* Cloud Firestore Sync Status Bar */}
                  <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="text-xs font-bold uppercase tracking-wider text-stone-500">
                        Firebase Cloud Firestore Sync
                      </div>
                      <p className="text-xs sm:text-sm text-stone-700">
                        {isFirebaseVerifiedAdmin()
                          ? `Verified Google Admin connected (${firebaseUser?.email}). Catalog, orders, payments & public shares sync live.`
                          : `Sign in with Google (${ADMIN_OWNER_EMAIL}) to sync catalog, orders & public shares directly to Cloud Firestore.`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {!isFirebaseVerifiedAdmin() ? (
                        <button
                          type="button"
                          disabled={syncingCloud}
                          onClick={handleConnectGoogleAdmin}
                          className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold cursor-pointer"
                        >
                          {syncingCloud ? 'Connecting...' : 'Connect Google for Cloud Sync'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={syncingCloud}
                          onClick={handleSyncAllToFirestore}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-stone-300 hover:bg-stone-50 text-stone-800 text-xs font-semibold cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${syncingCloud ? 'animate-spin' : ''}`} />
                          <span>{syncingCloud ? 'Syncing...' : 'Sync Store to Firestore'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {[
                      { label: 'Total Revenue', value: `₹${kpis.totalRevenue}` },
                      { label: 'Pending Payments', value: kpis.pendingPayments },
                      { label: 'Approved Payments', value: kpis.approvedPayments },
                      { label: 'Rejected Payments', value: kpis.rejectedPayments },
                      { label: 'Total Customers', value: kpis.totalCustomers },
                      { label: 'Total Orders', value: kpis.totalOrders },
                      { label: 'Active Surprise Links', value: kpis.activeSurpriseLinks },
                      { label: 'Live Categories', value: categories.filter((c) => c.isActive).length },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-2xl border border-stone-200 bg-white p-5 space-y-1"
                      >
                        <div className="text-xs text-stone-500 font-medium">{stat.label}</div>
                        <div className="font-serif-romantic text-2xl sm:text-3xl font-bold text-stone-950 tabular-nums">
                          {stat.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Quick Pending Payments Queue */}
                  <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="font-serif-romantic text-lg font-bold text-stone-950">
                        Payments Awaiting Verification
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('payments')}
                        className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
                      >
                        Manage All Payments
                      </button>
                    </div>

                    {payments.filter((p) => p.status === 'pending' || p.status === 'submitted').length === 0 ? (
                      <p className="text-sm text-stone-500">All payments have been reviewed.</p>
                    ) : (
                      <div className="space-y-3">
                        {payments
                          .filter((p) => p.status === 'pending' || p.status === 'submitted')
                          .slice(0, 5)
                          .map((pay) => (
                            <div
                              key={pay.id}
                              className="p-4 rounded-xl border border-stone-200 bg-stone-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="space-y-0.5 text-sm">
                                <div className="font-semibold text-stone-900">
                                  {pay.orderCode} • {pay.customerName || 'Customer'} ({pay.customerMobile})
                                </div>
                                <div className="text-xs text-stone-500">
                                  Amount: <strong className="tabular-nums">₹{pay.amount}</strong> • Status:{' '}
                                  <strong className="capitalize">{pay.status}</strong> • UTR:{' '}
                                  <span className="font-mono">{pay.utrNumber || 'Not submitted'}</span>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handlePaymentReview(pay, 'verify')}
                                  className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Approve Payment
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('payments')}
                                  className="px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-700 cursor-pointer"
                                >
                                  Inspect
                                </button>
                              </div>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* D. PAYMENTS MANAGEMENT */}
              {activeTab === 'payments' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h1 className="font-serif-romantic text-2xl font-bold text-stone-950">
                        Manual UPI Payment Verification
                      </h1>
                      <p className="text-xs text-stone-500">
                        Verify UTR numbers or proof screenshots before activating customer accounts and generating setup links.
                      </p>
                    </div>
                    <select
                      value={paymentStatusFilter}
                      onChange={(e) => setPaymentStatusFilter(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs font-semibold"
                    >
                      <option value="all">All Statuses</option>
                      <option value="submitted">Submitted</option>
                      <option value="pending">Pending</option>
                      <option value="verified">Verified</option>
                      <option value="rejected">Rejected</option>
                      <option value="refunded">Refunded</option>
                    </select>
                  </div>

                  {filteredPayments.length === 0 ? (
                    <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
                      No payment records match the selected filter.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {filteredPayments.map((pay) => (
                        <div
                          key={pay.id}
                          className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2.5 flex-wrap">
                                <span className="font-mono text-sm font-bold text-stone-950 tabular-nums">
                                  {pay.orderCode}
                                </span>
                                <span className="text-xs font-semibold uppercase text-rose-700">
                                  {pay.status === 'submitted' ? 'pending verification' : pay.status}
                                </span>
                              </div>
                              <div className="text-xs text-stone-600 mt-0.5">
                                {pay.customerName} • Mobile: {pay.customerMobile || '—'} • Amount:{' '}
                                <strong className="tabular-nums">₹{pay.amount}</strong>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {pay.screenshotUrl && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewProofUrl(pay.screenshotUrl!)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>View Screenshot</span>
                                </button>
                              )}
                              {pay.setupToken && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setIssuedLinkModal({
                                      title: 'Customer Account Setup Link',
                                      link: `${window.location.origin}/setup-password?token=${encodeURIComponent(
                                        pay.setupToken!
                                      )}`,
                                      mobile: pay.customerMobile,
                                      name: pay.customerName,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-xs font-semibold text-emerald-800 cursor-pointer"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                  <span>Setup Link</span>
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                                Transaction / UTR Reference
                              </label>
                              <input
                                type="text"
                                value={paymentUtrs[pay.id] ?? pay.utrNumber ?? ''}
                                onChange={(e) =>
                                  setPaymentUtrs({ ...paymentUtrs, [pay.id]: e.target.value })
                                }
                                placeholder="Record or verify UTR number"
                                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                                Verification Note (visible on payment page)
                              </label>
                              <input
                                type="text"
                                value={paymentNotes[pay.id] ?? pay.adminNote ?? ''}
                                onChange={(e) =>
                                  setPaymentNotes({ ...paymentNotes, [pay.id]: e.target.value })
                                }
                                placeholder="e.g. Verified in HDFC bank statement"
                                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => handlePaymentReview(pay, 'verify')}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>
                                {pay.status === 'verified'
                                  ? 'Re-Generate Setup Link'
                                  : 'Approve Payment & Activate Account'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePaymentReview(pay, 'reject')}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePaymentReview(pay, 'refund')}
                              className="px-3.5 py-2 rounded-xl border border-stone-300 text-stone-700 hover:bg-stone-50 text-xs font-semibold cursor-pointer"
                            >
                              Mark Refunded
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* C. ORDERS MANAGEMENT */}
              {activeTab === 'orders' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h1 className="font-serif-romantic text-2xl font-bold text-stone-950">
                      Order Management
                    </h1>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={orderSearch}
                          onChange={(e) => setOrderSearch(e.target.value)}
                          placeholder="Search code, customer, partner..."
                          className="pl-8 pr-3 py-2 rounded-xl border border-stone-300 bg-white text-xs"
                        />
                      </div>
                      <select
                        value={orderStatusFilter}
                        onChange={(e) => setOrderStatusFilter(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs font-semibold"
                      >
                        <option value="all">All Statuses</option>
                        <option value="pending_payment">Pending Payment</option>
                        <option value="payment_submitted">Payment Submitted</option>
                        <option value="approved">Approved</option>
                        <option value="rejected">Rejected</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-stone-200 bg-white overflow-x-auto">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="border-b border-stone-200 text-[11px] uppercase text-stone-500">
                        <tr>
                          <th className="py-3 px-4">Order</th>
                          <th className="py-3 px-4">Customer</th>
                          <th className="py-3 px-4">Occasion & Plan</th>
                          <th className="py-3 px-4">Amount</th>
                          <th className="py-3 px-4">Status Control</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {filteredOrders.map((ord) => (
                          <tr key={ord.id}>
                            <td className="py-3 px-4">
                              <div className="font-mono font-bold text-stone-900 tabular-nums">
                                {ord.orderCode}
                              </div>
                              <div className="text-[11px] text-stone-400 tabular-nums">
                                {new Date(ord.createdAt).toLocaleDateString()}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-stone-900">{ord.customerName}</div>
                              <div className="text-[11px] text-stone-500">
                                {ord.customerMobile} {ord.customerEmail ? `• ${ord.customerEmail}` : ''}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-medium text-stone-900">{ord.categoryName}</div>
                              <div className="text-[11px] text-stone-500">
                                {ord.packageName} • Partner: {ord.partnerName}
                              </div>
                            </td>
                            <td className="py-3 px-4 font-bold tabular-nums">₹{ord.amount}</td>
                            <td className="py-3 px-4">
                              <select
                                value={ord.status}
                                onChange={async (e) => {
                                  const res = await api.updateOrderStatusAdmin(ord.id, {
                                    status: e.target.value as OrderRecord['status'],
                                  });
                                  if (isFirebaseVerifiedAdmin()) {
                                    syncOrderToFirestore(res.order).catch(() => {});
                                  }
                                  await fetchOverview();
                                  showNotice(`Order ${ord.orderCode} updated.`);
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold"
                              >
                                <option value="pending_payment">pending_payment</option>
                                <option value="payment_submitted">payment_submitted</option>
                                <option value="approved">approved</option>
                                <option value="rejected">rejected</option>
                                <option value="cancelled">cancelled</option>
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* B. CUSTOMERS MANAGEMENT */}
              {activeTab === 'customers' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h1 className="font-serif-romantic text-2xl font-bold text-stone-950">
                      Customer Management
                    </h1>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={customerSearch}
                        onChange={(e) => setCustomerSearch(e.target.value)}
                        placeholder="Search customer name, phone, email..."
                        className="pl-8 pr-3 py-2 rounded-xl border border-stone-300 bg-white text-xs w-64"
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    {filteredCustomers.length === 0 ? (
                      <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
                        No customers registered yet.
                      </div>
                    ) : (
                      filteredCustomers.map((cust) => {
                        const custOrders = orders.filter((o) => o.customerUid === cust.uid);
                        const isExpanded = selectedCustomerOrdersUid === cust.uid;
                        return (
                          <div
                            key={cust.uid}
                            className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div>
                                <div className="flex items-center gap-2.5">
                                  <span className="font-serif-romantic text-lg font-bold text-stone-950">
                                    {cust.fullName}
                                  </span>
                                  <span
                                    className={`text-xs font-semibold capitalize ${
                                      cust.status === 'active'
                                        ? 'text-emerald-700'
                                        : cust.status === 'pending'
                                        ? 'text-amber-700'
                                        : 'text-rose-700'
                                    }`}
                                  >
                                    • {cust.status}
                                  </span>
                                </div>
                                <div className="text-xs text-stone-500">
                                  Mobile: {cust.mobile || '—'} • Email: {cust.email} • Orders:{' '}
                                  <strong className="tabular-nums">{custOrders.length}</strong>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCustomerStatus(
                                      cust.uid,
                                      cust.status === 'active' ? 'suspended' : 'active'
                                    )
                                  }
                                  className="px-3 py-1.5 rounded-lg border border-stone-300 hover:bg-stone-50 font-semibold cursor-pointer"
                                >
                                  {cust.status === 'active' ? 'Suspend' : 'Activate'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCustomerStatus(cust.uid, 'deactivated')}
                                  className="px-3 py-1.5 rounded-lg border border-stone-300 hover:bg-stone-50 font-semibold cursor-pointer"
                                >
                                  Deactivate
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleResetCustomerPassword(cust)}
                                  className="px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white font-semibold cursor-pointer"
                                >
                                  Reset Password
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedCustomerOrdersUid(isExpanded ? null : cust.uid)
                                  }
                                  className="px-3 py-1.5 rounded-lg text-rose-700 hover:bg-rose-50 font-semibold cursor-pointer"
                                >
                                  {isExpanded ? 'Hide Orders' : 'View Orders'}
                                </button>
                              </div>
                            </div>

                            {isExpanded && (
                              <div className="pt-3 border-t border-stone-100 space-y-2 text-xs">
                                {custOrders.map((o) => (
                                  <div
                                    key={o.id}
                                    className="flex items-center justify-between p-2.5 rounded-lg bg-stone-50"
                                  >
                                    <span>
                                      <strong className="font-mono">{o.orderCode}</strong> — {o.categoryName} ({o.packageName}) for {o.partnerName}
                                    </span>
                                    <span className="font-semibold tabular-nums">
                                      ₹{o.amount} • {o.paymentStatus}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* E. CATEGORIES MANAGEMENT (4 LOCKED CATEGORIES & EXCLUSIVE THEMES) */}
              {activeTab === 'categories' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h1 className="font-serif-romantic text-2xl font-bold text-stone-950">
                        4 Locked Occasion Categories
                      </h1>
                      <p className="text-xs text-stone-500">
                        Each category maps 1:1 to its own exclusive experience theme. Prices, copy, and live visibility can be edited anytime.
                      </p>
                    </div>
                  </div>

                  {catForm && (
                    <form
                      onSubmit={handleSaveCategory}
                      className="rounded-2xl border border-stone-300 bg-white p-6 space-y-4 shadow-sm"
                    >
                      <h2 className="font-serif-romantic text-lg font-bold">
                        Edit Category · {catForm.name}
                      </h2>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div>
                          <label className="block font-semibold mb-1">Name *</label>
                          <input
                            type="text"
                            required
                            value={catForm.name || ''}
                            onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                            className="w-full px-3 py-2 rounded-lg border border-stone-300"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Locked Slug</label>
                          <input
                            type="text"
                            readOnly
                            value={catForm.slug || ''}
                            className="w-full px-3 py-2 rounded-lg border border-stone-200 bg-stone-100 text-stone-600 font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Starting Price (₹)</label>
                          <input
                            type="number"
                            required
                            value={catForm.basePrice ?? 499}
                            onChange={(e) =>
                              setCatForm({ ...catForm, basePrice: Number(e.target.value) })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-stone-300"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Tagline</label>
                          <input
                            type="text"
                            value={catForm.tagline || ''}
                            onChange={(e) => setCatForm({ ...catForm, tagline: e.target.value })}
                            className="w-full px-3 py-2 rounded-lg border border-stone-300"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Icon Key / Emoji</label>
                          <input
                            type="text"
                            value={catForm.icon || 'Heart'}
                            onChange={(e) => setCatForm({ ...catForm, icon: e.target.value })}
                            className="w-full px-3 py-2 rounded-lg border border-stone-300"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Exclusive Theme (Locked 1:1)</label>
                          <input
                            type="text"
                            readOnly
                            value={
                              isCanonicalOccasionSlug(catForm.slug)
                                ? `${getCanonicalSpec(catForm.slug).themeName} (${getLockedThemeForCategory(catForm.slug)})`
                                : String(catForm.defaultTheme || '')
                            }
                            className="w-full px-3 py-2 rounded-lg border border-stone-200 bg-stone-100 text-stone-700 font-medium"
                          />
                        </div>
                      </div>
                      <div className="text-xs">
                        <label className="block font-semibold mb-1">Description</label>
                        <textarea
                          rows={2}
                          value={catForm.description || ''}
                          onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-stone-300"
                        />
                      </div>
                      <div className="flex items-center gap-2 justify-end">
                        <button
                          type="button"
                          onClick={() => setCatForm(null)}
                          className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-xl bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Save Category
                        </button>
                      </div>
                    </form>
                  )}

                  {(() => {
                    const canonicalCategories = categories.filter((c) => isCanonicalOccasionSlug(c.slug));
                    const retiredCategories = categories.filter((c) => !isCanonicalOccasionSlug(c.slug));
                    return (
                      <>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {canonicalCategories.map((cat) => {
                            const spec = getCanonicalSpec(cat.slug);
                            return (
                              <div
                                key={cat.id}
                                className="rounded-2xl border border-stone-200 bg-white p-5 flex flex-col justify-between gap-4"
                              >
                                <div>
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                      <span className="w-8 h-8 rounded-lg bg-rose-50 flex items-center justify-center shrink-0">
                                        <CategoryIcon icon={cat.icon} className="w-4 h-4 text-rose-700" />
                                      </span>
                                      <h3 className="font-serif-romantic text-lg font-bold">{cat.name}</h3>
                                    </div>
                                    <span className="font-bold text-stone-900 tabular-nums">
                                      ₹{cat.basePrice}
                                    </span>
                                  </div>
                                  <p className="text-xs text-stone-500 mt-1">{cat.description}</p>
                                  <div className="text-[11px] font-mono text-stone-500 mt-2">
                                    Slug: {cat.slug} · Theme: {spec.themeName}
                                  </div>
                                </div>

                                <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleCategory(cat)}
                                    className={`font-semibold cursor-pointer ${
                                      cat.isActive ? 'text-emerald-700' : 'text-stone-400'
                                    }`}
                                  >
                                    {cat.isActive ? 'Enabled on Storefront' : 'Disabled'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCatForm({
                                        ...cat,
                                        defaultTheme: getLockedThemeForCategory(cat.slug),
                                      })
                                    }
                                    className="px-3 py-1.5 rounded-lg border border-stone-200 hover:bg-stone-50 font-semibold cursor-pointer"
                                  >
                                    Edit Price &amp; Copy
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {retiredCategories.length > 0 && (
                          <details className="rounded-2xl border border-stone-200 bg-stone-50 p-4 text-xs text-stone-600">
                            <summary className="font-semibold cursor-pointer text-stone-800">
                              Archived Legacy Categories ({retiredCategories.length}) — Hidden from Storefront
                            </summary>
                            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {retiredCategories.map((cat) => (
                                <div
                                  key={cat.id}
                                  className="p-3 rounded-xl bg-white border border-stone-200 flex items-center justify-between gap-2"
                                >
                                  <div>
                                    <div className="font-semibold text-stone-800">{cat.name}</div>
                                    <div className="text-[11px] text-stone-400 font-mono">
                                      {cat.slug} · {cat.defaultTheme}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCategory(cat.id)}
                                    className="p-1.5 text-stone-400 hover:text-rose-700 cursor-pointer"
                                    title="Remove archived record"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          </details>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}

              {/* F. PACKAGES & TEMPLATES */}
              {activeTab === 'packages' && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <h1 className="font-serif-romantic text-2xl font-bold text-stone-950">
                      Pricing Packages & Surprise Templates
                    </h1>
                    <button
                      type="button"
                      onClick={() =>
                        setPkgForm({
                          name: '',
                          description: '',
                          price: 299,
                          maxPhotos: 12,
                          maxVideos: 3,
                          customAudio: true,
                          validityDays: 365,
                          isActive: true,
                          isPopular: false,
                          features: ['Custom love letter & photo clothesline', 'Private sharing link'],
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Package</span>
                    </button>
                  </div>

                  {pkgForm && (
                    <form
                      onSubmit={handleSavePackage}
                      className="rounded-2xl border border-stone-300 bg-white p-6 space-y-4"
                    >
                      <h2 className="font-serif-romantic text-lg font-bold">
                        {pkgForm.id ? 'Edit Package' : 'Create Package'}
                      </h2>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div>
                          <label className="block font-semibold mb-1">Package Name *</label>
                          <input
                            type="text"
                            required
                            value={pkgForm.name || ''}
                            onChange={(e) => setPkgForm({ ...pkgForm, name: e.target.value })}
                            className="w-full px-3 py-2 rounded-lg border border-stone-300"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Price (₹) *</label>
                          <input
                            type="number"
                            required
                            value={pkgForm.price ?? 299}
                            onChange={(e) =>
                              setPkgForm({ ...pkgForm, price: Number(e.target.value) })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-stone-300"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Validity (Days)</label>
                          <input
                            type="number"
                            value={pkgForm.validityDays ?? 365}
                            onChange={(e) =>
                              setPkgForm({ ...pkgForm, validityDays: Number(e.target.value) })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-stone-300"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Max Photos</label>
                          <input
                            type="number"
                            value={pkgForm.maxPhotos ?? 12}
                            onChange={(e) =>
                              setPkgForm({ ...pkgForm, maxPhotos: Number(e.target.value) })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-stone-300"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold mb-1">Max Videos</label>
                          <input
                            type="number"
                            value={pkgForm.maxVideos ?? 3}
                            onChange={(e) =>
                              setPkgForm({ ...pkgForm, maxVideos: Number(e.target.value) })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-stone-300"
                          />
                        </div>
                        <div className="flex items-end gap-4 pb-2">
                          <label className="flex items-center gap-1.5 font-semibold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={pkgForm.isPopular || false}
                              onChange={(e) =>
                                setPkgForm({ ...pkgForm, isPopular: e.target.checked })
                              }
                            />
                            <span>Popular</span>
                          </label>
                          <label className="flex items-center gap-1.5 font-semibold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={pkgForm.isActive !== false}
                              onChange={(e) =>
                                setPkgForm({ ...pkgForm, isActive: e.target.checked })
                              }
                            />
                            <span>Active</span>
                          </label>
                        </div>
                      </div>
                      <div className="text-xs">
                        <label className="block font-semibold mb-1">Description</label>
                        <input
                          type="text"
                          value={pkgForm.description || ''}
                          onChange={(e) => setPkgForm({ ...pkgForm, description: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-stone-300"
                        />
                      </div>

                      <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-3 text-xs">
                        <div className="font-semibold text-stone-800">
                          Experience Engine Entitlements & Feature Governance
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                          <div>
                            <label className="block font-semibold mb-1">Max Active Overlays</label>
                            <input
                              type="number"
                              min={1}
                              max={20}
                              value={pkgForm.maxOverlays ?? 6}
                              onChange={(e) =>
                                setPkgForm({ ...pkgForm, maxOverlays: Number(e.target.value) })
                              }
                              className="w-full px-3 py-1.5 rounded-lg border border-stone-300 bg-white"
                            />
                          </div>
                          <label className="flex items-center gap-2 font-medium cursor-pointer pt-4">
                            <input
                              type="checkbox"
                              checked={pkgForm.enable3DScenes !== false}
                              onChange={(e) =>
                                setPkgForm({ ...pkgForm, enable3DScenes: e.target.checked })
                              }
                            />
                            <span>Enable 3D Heart & Starlight Scenes</span>
                          </label>
                          <label className="flex items-center gap-2 font-medium cursor-pointer pt-4">
                            <input
                              type="checkbox"
                              checked={pkgForm.enableVoiceNotes !== false}
                              onChange={(e) =>
                                setPkgForm({ ...pkgForm, enableVoiceNotes: e.target.checked })
                              }
                            />
                            <span>Enable Voice Note Studio</span>
                          </label>
                          <label className="flex items-center gap-2 font-medium cursor-pointer">
                            <input
                              type="checkbox"
                              checked={pkgForm.enablePhotoBooth !== false}
                              onChange={(e) =>
                                setPkgForm({ ...pkgForm, enablePhotoBooth: e.target.checked })
                              }
                            />
                            <span>Enable Live Photo Booth Mode</span>
                          </label>
                          <label className="flex items-center gap-2 font-medium cursor-pointer sm:col-span-2">
                            <input
                              type="checkbox"
                              checked={pkgForm.enableAllInteractiveModules !== false}
                              onChange={(e) =>
                                setPkgForm({
                                  ...pkgForm,
                                  enableAllInteractiveModules: e.target.checked,
                                })
                              }
                            />
                            <span>Enable Scratch, Foggy, Spin Wheel & Proposal Modules</span>
                          </label>
                        </div>
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setPkgForm(null)}
                          className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-xl bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Save Package
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {packages.map((pkg) => (
                      <div
                        key={pkg.id}
                        className="rounded-2xl border border-stone-200 bg-white p-5 flex flex-col justify-between gap-4"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <h3 className="font-serif-romantic text-lg font-bold">{pkg.name}</h3>
                            <span className="font-bold text-rose-700 tabular-nums">₹{pkg.price}</span>
                          </div>
                          <p className="text-xs text-stone-500 mt-1">{pkg.description}</p>
                          <div className="text-xs text-stone-600 mt-3 space-y-1">
                            <div>Max Photos: {pkg.maxPhotos} • Max Videos: {pkg.maxVideos}</div>
                            <div>Validity: {pkg.validityDays} days • Active: {pkg.isActive ? 'Yes' : 'No'}</div>
                          </div>
                        </div>
                        <div className="pt-3 border-t border-stone-100 flex justify-between items-center text-xs">
                          <button
                            type="button"
                            onClick={() => setPkgForm(pkg)}
                            className="px-3 py-1.5 rounded-lg border border-stone-200 hover:bg-stone-50 font-semibold cursor-pointer"
                          >
                            Edit Price & Limits
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePackage(pkg.id)}
                            className="p-1.5 text-stone-400 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Occasion Engine Templates Reference */}
                  <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
                    <h2 className="font-serif-romantic text-lg font-bold text-stone-950">
                      Occasion Experience Templates
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                      {Object.values(OCCASION_PRESETS)
                        .filter((preset) => isCanonicalOccasionSlug(preset.slug))
                        .map((preset) => (
                          <div
                            key={preset.slug}
                            className="p-3.5 rounded-xl border border-stone-200 bg-stone-50 flex flex-col justify-between gap-2"
                          >
                            <div>
                              <div className="font-semibold text-stone-900">{preset.label}</div>
                              <div className="text-stone-500 mt-0.5">
                                Exclusive Theme: {getCanonicalSpec(preset.slug).themeName}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => navigateTo(`/demo/${preset.slug}`)}
                              className="inline-flex items-center gap-1 text-rose-700 font-semibold hover:underline cursor-pointer"
                            >
                              <span>Preview Live Demo</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              )}

              {/* G. WEBSITE & UPI SETTINGS */}
              {activeTab === 'settings' && settingsDraft && (
                <form
                  onSubmit={handleSaveSettings}
                  className="rounded-2xl border border-stone-200 bg-white p-6 space-y-6"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h1 className="font-serif-romantic text-2xl font-bold text-stone-950">
                        Website, Branding & Manual UPI Settings
                      </h1>
                      <p className="text-xs text-stone-500">
                        Updates apply live to the public landing page and every customer UPI checkout screen.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('payments')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-300 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-stone-800 cursor-pointer shrink-0"
                    >
                      <CreditCard className="w-3.5 h-3.5 text-rose-700" />
                      <span>Open Payment Verification ({kpis.pendingPayments})</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">
                        My UPI ID *
                      </label>
                      <input
                        type="text"
                        required
                        value={settingsDraft.upiId}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, upiId: e.target.value })
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">
                        Account Holder / Business Name *
                      </label>
                      <input
                        type="text"
                        value={settingsDraft.upiMerchantName || ''}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, upiMerchantName: e.target.value })
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">
                        Brand Name
                      </label>
                      <input
                        type="text"
                        value={settingsDraft.brandName}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, brandName: e.target.value })
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">
                        Support Email
                      </label>
                      <input
                        type="email"
                        value={settingsDraft.supportEmail}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, supportEmail: e.target.value })
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">
                        Support Phone
                      </label>
                      <input
                        type="text"
                        value={settingsDraft.supportPhone}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, supportPhone: e.target.value })
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">
                        WhatsApp Support Number (with country code, no +)
                      </label>
                      <input
                        type="text"
                        value={settingsDraft.whatsappNumber}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, whatsappNumber: e.target.value })
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 font-mono"
                      />
                    </div>
                  </div>

                  {/* Custom QR Code Upload */}
                  <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-3 text-xs">
                    <div className="font-semibold text-stone-800">
                      Custom UPI QR Code Image (Optional — if empty, QR is auto-generated from UPI ID + Order Amount)
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-stone-300 hover:bg-stone-100 font-semibold cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-rose-700" />
                        <span>{uploadingQr ? 'Uploading...' : 'Upload Custom QR Image'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleQrImageUpload(f);
                          }}
                          className="hidden"
                        />
                      </label>
                      {settingsDraft.upiQrUrl && (
                        <button
                          type="button"
                          onClick={() => setSettingsDraft({ ...settingsDraft, upiQrUrl: '' })}
                          className="text-rose-700 font-semibold hover:underline cursor-pointer"
                        >
                          Clear Custom QR (Use Dynamic QR)
                        </button>
                      )}
                    </div>
                    {settingsDraft.upiQrUrl && (
                      <img
                        src={settingsDraft.upiQrUrl}
                        alt="Merchant QR Preview"
                        className="h-32 w-32 object-contain rounded-lg border border-stone-200 bg-white p-1"
                      />
                    )}
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">
                        Customer UPI Payment Instructions
                      </label>
                      <textarea
                        rows={4}
                        value={settingsDraft.paymentInstructions || ''}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, paymentInstructions: e.target.value })
                        }
                        placeholder="Step-by-step UPI payment and UTR submission instructions shown on the checkout page..."
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 leading-relaxed"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">
                        Hero Banner Headline
                      </label>
                      <input
                        type="text"
                        value={settingsDraft.heroBannerTitle}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, heroBannerTitle: e.target.value })
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">
                        Hero Banner Subtitle
                      </label>
                      <textarea
                        rows={2}
                        value={settingsDraft.heroBannerSubtitle}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, heroBannerSubtitle: e.target.value })
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300"
                      />
                    </div>
                  </div>

                  {/* Experience Engine & 4-Theme Availability */}
                  <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-stone-900">
                          Category Experience Engine &amp; {EXCLUSIVE_THEMES_CATALOG.length}-Theme Availability
                        </div>
                        <p className="text-[11px] text-stone-500">
                          Manage the interactive experience engine and toggle any of the 4 exclusive themes platform-wide.
                        </p>
                      </div>
                      <label className="flex items-center gap-2 font-semibold text-stone-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settingsDraft.enableNewExperienceEngine !== false}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              enableNewExperienceEngine: e.target.checked,
                            })
                          }
                        />
                        <span>Enable Experience Engine</span>
                      </label>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {EXCLUSIVE_THEMES_CATALOG.map((th) => {
                        const disabledList = settingsDraft.disabledThemes || [];
                        const isEnabled = !disabledList.includes(th.id);
                        return (
                          <button
                            key={th.id}
                            type="button"
                            onClick={() => {
                              const nextDisabled = isEnabled
                                ? [...disabledList, th.id]
                                : disabledList.filter((id) => id !== th.id);
                              setSettingsDraft({ ...settingsDraft, disabledThemes: nextDisabled });
                            }}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                              isEnabled
                                ? 'bg-white border-emerald-300 text-emerald-800 hover:bg-emerald-50'
                                : 'bg-stone-200 border-stone-300 text-stone-500 line-through'
                            }`}
                          >
                            {isEnabled ? '✓ ' : '✕ '}
                            {th.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="px-6 py-3 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-sm font-semibold cursor-pointer"
                  >
                    Save Platform Settings
                  </button>
                </form>
              )}

              {/* H. PLATFORM CONTROL & ACTIVITY LOGS */}
              {activeTab === 'platform' && (
                <div className="space-y-6">
                  <div className="space-y-3">
                    <h1 className="font-serif-romantic text-2xl font-bold text-stone-950">
                      All Customer Surprise Projects & Link Control
                    </h1>
                    {projects.length === 0 ? (
                      <div className="rounded-2xl border border-stone-200 bg-white p-6 text-sm text-stone-500">
                        No surprise projects created yet.
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-stone-200 bg-white overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-stone-200 uppercase text-stone-500">
                            <tr>
                              <th className="py-3 px-4">Project</th>
                              <th className="py-3 px-4">Share Link</th>
                              <th className="py-3 px-4">Views</th>
                              <th className="py-3 px-4">Control</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-stone-100">
                            {projects.map((p) => (
                              <tr key={p.id}>
                                <td className="py-3 px-4">
                                  <div className="font-semibold text-stone-900">{p.title}</div>
                                  <div className="text-stone-500">{p.categorySlug}</div>
                                </td>
                                <td className="py-3 px-4 font-mono">
                                  <a
                                    href={generateProjectShareUrl(p.shareId)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-rose-700 hover:underline inline-flex items-center gap-1"
                                  >
                                    <span>/s/{p.shareId}</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                </td>
                                <td className="py-3 px-4 tabular-nums font-semibold">
                                  {p.viewCount || 0}
                                </td>
                                <td className="py-3 px-4">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await api.toggleProjectActiveAdmin(p.id, {
                                        isActive: !p.isActive,
                                      });
                                      if (isFirebaseVerifiedAdmin()) {
                                        syncProjectToFirestore(res.project).catch(() => {});
                                      }
                                      await fetchOverview();
                                      showNotice(
                                        `Project link ${p.isActive ? 'deactivated' : 'activated'}.`
                                      );
                                    }}
                                    className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                                      p.isActive
                                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                        : 'bg-rose-50 text-rose-800 border border-rose-200'
                                    }`}
                                  >
                                    {p.isActive ? 'Active (Click to Deactivate)' : 'Deactivated (Click to Enable)'}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Immutable Activity Logs */}
                  <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
                    <h2 className="font-serif-romantic text-lg font-bold text-stone-950">
                      Platform Activity Logs ({activityLogs.length})
                    </h2>
                    <div className="max-h-96 overflow-y-auto divide-y divide-stone-100 text-xs">
                      {activityLogs.map((log) => (
                        <div key={log.id} className="py-2.5 flex items-start justify-between gap-4">
                          <div>
                            <span className="font-mono font-bold text-stone-800">{log.action}</span>
                            <span className="text-stone-500 ml-2">({log.actorRole})</span>
                            {log.details && (
                              <p className="text-stone-600 mt-0.5">{log.details}</p>
                            )}
                          </div>
                          <span className="text-stone-400 tabular-nums shrink-0">
                            {new Date(log.createdAt).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Screenshot Proof Modal */}
      {previewProofUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPreviewProofUrl(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-lg w-full bg-white rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold">Uploaded Payment Screenshot</span>
              <button
                type="button"
                onClick={() => setPreviewProofUrl(null)}
                className="p-1 rounded-lg hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewProofUrl}
              alt="Customer payment proof"
              className="w-full max-h-[70vh] object-contain rounded-xl bg-stone-100"
            />
          </div>
        </div>
      )}

      {/* Issued Setup / Password Reset Link Modal */}
      {issuedLinkModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setIssuedLinkModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-lg w-full bg-white rounded-2xl border border-stone-200 p-6 space-y-4 shadow-xl"
          >
            <h2 className="font-serif-romantic text-xl font-bold text-stone-950">
              {issuedLinkModal.title}
            </h2>
            <p className="text-xs text-stone-600 leading-relaxed">
              Share this secure one-time password setup link with{' '}
              <strong>{issuedLinkModal.name || 'the customer'}</strong>. Opening it activates their personal dashboard immediately.
            </p>
            <div className="p-3 rounded-xl bg-stone-100 border border-stone-200 font-mono text-xs break-all select-all">
              {issuedLinkModal.link}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(issuedLinkModal.link);
                  showNotice('Setup link copied to clipboard.');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-stone-900 text-white text-xs font-semibold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Setup Link</span>
              </button>
              {issuedLinkModal.mobile && (
                <button
                  type="button"
                  onClick={() => {
                    const cleanPhone = issuedLinkModal.mobile!.replace(/[^0-9]/g, '');
                    const targetPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
                    const msg = `Hi ${issuedLinkModal.name || ''}, your LoveWish payment is verified! Open this link to set your password and customize your surprise: ${issuedLinkModal.link}`;
                    window.open(
                      `https://wa.me/${targetPhone}?text=${encodeURIComponent(msg)}`,
                      '_blank',
                      'noopener,noreferrer'
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <span>Send on WhatsApp</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIssuedLinkModal(null)}
                className="ml-auto px-4 py-2.5 rounded-xl border border-stone-300 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
