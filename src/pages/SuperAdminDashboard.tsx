import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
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
  AlertTriangle,
} from 'lucide-react';
import { api, getAdminToken } from '../services/apiClient';
import {
  getCurrentFirebaseIdToken,
  resetFirebasePassword,
  signInWithGooglePopup,
} from '../services/firebaseClient';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  ADMIN_OWNER_EMAILS,
  AdminCloudStoreSnapshot,
  deleteCategoryFromFirestore,
  deletePackageFromFirestore,
  deriveDeterministicProjectId,
  detectLegacyServerMediaRefs,
  extractPaymentIdFromProofRef,
  fetchAdminCloudStoreSnapshot,
  fetchPaymentProofFromFirestore,
  getProjectCustomizationVersion,
  isFirebaseVerifiedAdmin,
  LegacyShareAuditReport,
  migrateCustomerUidInFirestoreAdmin,
  reviewPaymentAtomicInFirestore,
  runReadOnlyLegacyShareAudit,
  sanitizeValidProjectId,
  savePaymentToFirestore,
  savePlatformSettingsToFirestore,
  saveUserProfileToFirestore,
  subscribeAdminPaymentsFromFirestore,
  syncFullStoreToFirestore,
  syncOrderToFirestore,
  syncProjectToFirestore,
  toEpochMs,
  upsertCategoryToFirestore,
  upsertPackageToFirestore,
} from '../services/firestoreService';
import { usePlatform } from '../context/PlatformContext';
import { buildSurpriseConfigForOccasion, OCCASION_PRESETS } from '../utils/occasionTemplates';
import { compressQrImageToDataUrl } from '../utils/imageCompressor';
import {
  isDurableDataQrUrl,
  isLegacyApiMediaQrUrl,
  validateQrUploadFileMeta,
  validateQrUrlForSave,
} from '../utils/upiQrValidation';
import {
  formatPaymentStatusBadge,
  isPaidPaymentStatus,
} from '../utils/paymentStatus';
import { CategoryIcon } from '../components/CategoryIcon';
import { generateProjectShareUrl } from '../utils/storage';
import { copyTextToClipboard } from '../utils/clipboard';
import { isValidEmail, isValidUpiId, validateFileUpload } from '../utils/validation';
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
  DuplicateEmailGroup,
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
  const [loadFailed, setLoadFailed] = useState(false);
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
  const [auditRunning, setAuditRunning] = useState(false);
  const [auditReport, setAuditReport] = useState<LegacyShareAuditReport | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditMaxPages, setAuditMaxPages] = useState<number>(5);
  const [auditFilter, setAuditFilter] = useState<'ALL' | 'A' | 'B' | 'C' | 'D' | 'E' | 'COMPAT'>('ALL');

  // Filters & interactive state
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomerOrdersUid, setSelectedCustomerOrdersUid] = useState<string | null>(null);
  const [issuedLinkModal, setIssuedLinkModal] = useState<{
    title: string;
    link: string;
    mobile?: string;
    name?: string;
    loginId?: string;
    tempPassword?: string;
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
  const [qrPreviewFailed, setQrPreviewFailed] = useState(false);

  // Busy / double-submit locks and inline delete confirm
  const [refreshingOverview, setRefreshingOverview] = useState(false);
  const [reviewingPaymentId, setReviewingPaymentId] = useState<string | null>(null);
  const [busyCustomerUid, setBusyCustomerUid] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [savingCategory, setSavingCategory] = useState(false);
  const [busyCategoryId, setBusyCategoryId] = useState<string | null>(null);
  const [confirmDeleteCategoryId, setConfirmDeleteCategoryId] = useState<string | null>(null);
  const [savingPackage, setSavingPackage] = useState(false);
  const [busyPackageId, setBusyPackageId] = useState<string | null>(null);
  const [confirmDeletePackageId, setConfirmDeletePackageId] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [busyProjectId, setBusyProjectId] = useState<string | null>(null);
  const [duplicateGroups, setDuplicateGroups] = useState<DuplicateEmailGroup[]>([]);
  const [loadingDuplicates, setLoadingDuplicates] = useState(false);
  const [duplicatesError, setDuplicatesError] = useState<string | null>(null);
  const [migratingCustomerUid, setMigratingCustomerUid] = useState<string | null>(null);
  const [selectedTargetByEmail, setSelectedTargetByEmail] = useState<Record<string, string>>({});
  const [confirmMergeKey, setConfirmMergeKey] = useState<string | null>(null);
  const [mergingDuplicateKey, setMergingDuplicateKey] = useState<string | null>(null);

  const cloudReconciledRef = useRef(false);
  const overviewSnapshotRef = useRef<{
    categories: CategoryItem[];
    packages: PackagePlan[];
    settings: PlatformSettings | null;
    customers: UserProfile[];
    orders: OrderRecord[];
    payments: PaymentRecord[];
    projects: SurpriseProject[];
  } | null>(null);

  const showNotice = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4500);
  };

  const runCloudMutation = async (
    label: string,
    fn: () => Promise<void>
  ): Promise<boolean> => {
    if (!isFirebaseVerifiedAdmin()) {
      return false;
    }
    try {
      await fn();
      return true;
    } catch (err: any) {
      setError(
        `Saved locally on server, but Cloud Firestore sync failed (${label}): ${
          err?.message || 'Permission or network issue'
        }`
      );
      return false;
    }
  };

  const reconcileBidirectionalCloud = useCallback(
    async (serverData: {
      categories: CategoryItem[];
      packages: PackagePlan[];
      settings: PlatformSettings | null;
      customers: UserProfile[];
      orders: OrderRecord[];
      payments: PaymentRecord[];
      projects: SurpriseProject[];
    }) => {
      if (!isFirebaseVerifiedAdmin()) return;
      try {
        const cloud: AdminCloudStoreSnapshot | null = await fetchAdminCloudStoreSnapshot();
        if (!cloud) return;

        // 1. Restore any newer/missing Firestore records back into server store
        const hydrateRes = await api.hydrateAdminFromCloud({
          categories: cloud.categories,
          packages: cloud.packages,
          settings: cloud.settings,
          customers: cloud.customers,
          orders: cloud.orders,
          payments: cloud.payments,
          projects: cloud.projects,
        });

        const totalRestored = Object.values(hydrateRes.mergedCounts || {}).reduce(
          (a, b) => a + b,
          0
        );

        let latestServer = serverData;
        if (totalRestored > 0) {
          const freshOverview = await api.getAdminOverview();
          setKpis(freshOverview.kpis);
          setCustomers(freshOverview.customers || []);
          setOrders(freshOverview.orders || []);
          setPayments(freshOverview.payments || []);
          setCategories(freshOverview.categories || []);
          setPackages(freshOverview.packages || []);
          setProjects(freshOverview.projects || []);
          setSettings(freshOverview.settings);
          setSettingsDraft(freshOverview.settings);
          setActivityLogs(freshOverview.activityLogs || []);
          latestServer = {
            categories: freshOverview.categories || [],
            packages: freshOverview.packages || [],
            settings: freshOverview.settings || null,
            customers: freshOverview.customers || [],
            orders: freshOverview.orders || [],
            payments: freshOverview.payments || [],
            projects: freshOverview.projects || [],
          };
          overviewSnapshotRef.current = latestServer;
        }

        // 2. Push any newer or missing server records up to Firestore
        const failedSyncItems: string[] = [];
        const trySyncItem = async (label: string, fn: () => Promise<unknown>) => {
          try {
            await fn();
          } catch (itemErr: any) {
            failedSyncItems.push(label);
            console.warn(`Cloud sync skipped for ${label}:`, itemErr?.message || itemErr);
          }
        };

        if (!cloud.loadFailed?.categories) {
          const cloudCatMap = new Map(cloud.categories.map((c) => [c.id, c]));
          for (const cat of latestServer.categories.slice(0, 30)) {
            const cc = cloudCatMap.get(cat.id);
            if (!cc || toEpochMs(cat.updatedAt) > toEpochMs(cc.updatedAt)) {
              await trySyncItem(`categories/${cat.id}`, () => upsertCategoryToFirestore(cat));
            }
          }
        }

        if (!cloud.loadFailed?.packages) {
          const cloudPkgMap = new Map(cloud.packages.map((p) => [p.id, p]));
          for (const pkg of latestServer.packages.slice(0, 30)) {
            const cp = cloudPkgMap.get(pkg.id);
            if (!cp || toEpochMs(pkg.updatedAt) > toEpochMs(cp.updatedAt)) {
              await trySyncItem(`packages/${pkg.id}`, () => upsertPackageToFirestore(pkg));
            }
          }
        }

        if (
          !cloud.loadFailed?.settings &&
          latestServer.settings &&
          (!cloud.settings ||
            toEpochMs(latestServer.settings.updatedAt) > toEpochMs(cloud.settings.updatedAt))
        ) {
          await trySyncItem('platformSettings/public', () =>
            savePlatformSettingsToFirestore(latestServer.settings!)
          );
        }

        if (!cloud.loadFailed?.customers) {
          const cloudUserMap = new Map(cloud.customers.map((u) => [u.uid, u]));
          for (const cust of latestServer.customers.slice(0, 50)) {
            const cu = cloudUserMap.get(cust.uid);
            if (!cu || toEpochMs(cust.updatedAt) > toEpochMs(cu.updatedAt)) {
              await trySyncItem(`users/${cust.uid}`, () => saveUserProfileToFirestore(cust));
            }
          }
        }

        if (!cloud.loadFailed?.orders) {
          const cloudOrderMap = new Map(cloud.orders.map((o) => [o.id, o]));
          for (const ord of latestServer.orders.slice(0, 50)) {
            const co = cloudOrderMap.get(ord.id);
            if (!co || toEpochMs(ord.updatedAt) > toEpochMs(co.updatedAt)) {
              await trySyncItem(`orders/${ord.id}`, () => syncOrderToFirestore(ord));
            }
          }
        }

        if (!cloud.loadFailed?.payments) {
          const cloudPaymentMap = new Map(cloud.payments.map((p) => [p.id, p]));
          for (const pay of latestServer.payments.slice(0, 50)) {
            const cp = cloudPaymentMap.get(pay.id);
            if (!cp || toEpochMs(pay.updatedAt) > toEpochMs(cp.updatedAt)) {
              await trySyncItem(`payments/${pay.id}`, () => savePaymentToFirestore(pay));
            }
          }
        }

        if (!cloud.loadFailed?.projects) {
          const cloudProjMap = new Map(cloud.projects.map((p) => [p.id, p]));
          for (const proj of latestServer.projects.slice(0, 50)) {
            const cproj = cloudProjMap.get(proj.id);
            const serverVer = getProjectCustomizationVersion(proj);
            const cloudVer = getProjectCustomizationVersion(cproj);
            const shouldPush =
              !cproj ||
              cproj.ownerUid !== proj.ownerUid ||
              serverVer > cloudVer ||
              (serverVer === cloudVer && toEpochMs(proj.updatedAt) > toEpochMs(cproj.updatedAt));
            if (shouldPush) {
              await trySyncItem(`surpriseProjects/${proj.id}`, () => syncProjectToFirestore(proj));
            }
          }
        }

        if (totalRestored > 0) {
          await refreshBootstrap();
          showNotice(
            failedSyncItems.length > 0
              ? `Restored ${totalRestored} cloud updates; ${failedSyncItems.length} item(s) could not sync to Firestore.`
              : `Restored ${totalRestored} cloud updates and synced all devices.`
          );
        } else if (failedSyncItems.length > 0) {
          console.warn(
            `Bidirectional cloud sync completed with ${failedSyncItems.length} skipped item(s):`,
            failedSyncItems
          );
        }
      } catch (err: any) {
        console.warn('Bidirectional cloud sync issue:', err?.message || err);
      }
    },
    [refreshBootstrap]
  );

  const fetchOverview = useCallback(async (isManualRefresh = false) => {
    if (sessionLoading) return;
    if (isManualRefresh) setRefreshingOverview(true);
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
      setLoadFailed(false);

      const snapshotData = {
        categories: res.categories || [],
        packages: res.packages || [],
        settings: res.settings || null,
        customers: res.customers || [],
        orders: res.orders || [],
        payments: res.payments || [],
        projects: res.projects || [],
      };
      overviewSnapshotRef.current = snapshotData;

      if (isFirebaseVerifiedAdmin()) {
        cloudReconciledRef.current = true;
        await reconcileBidirectionalCloud(snapshotData);
      }
    } catch (err: any) {
      const status = typeof err?.status === 'number' ? err.status : 0;
      const msg = String(err?.message || '').toLowerCase();
      if (
        status === 401 ||
        status === 403 ||
        msg.includes('unauthorized') ||
        msg.includes('forbidden') ||
        msg.includes('super admin access required')
      ) {
        await logoutAdmin();
        navigateTo('/admin/login', true);
        return;
      }
      if (!isManualRefresh) {
        setLoadFailed(true);
      }
      setError(
        err?.message || 'Unable to load the Super Admin overview right now. Please try again.'
      );
    } finally {
      setLoading(false);
      if (isManualRefresh) setRefreshingOverview(false);
    }
  }, [sessionLoading, logoutAdmin, reconcileBidirectionalCloud]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  // Run bidirectional cloud reconciliation once Firebase Google Auth initializes
  useEffect(() => {
    if (
      firebaseAuthReady &&
      isFirebaseVerifiedAdmin() &&
      overviewSnapshotRef.current &&
      !cloudReconciledRef.current
    ) {
      cloudReconciledRef.current = true;
      reconcileBidirectionalCloud(overviewSnapshotRef.current);
    }
  }, [firebaseAuthReady, firebaseUser?.uid, reconcileBidirectionalCloud]);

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
    setError(null);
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
      cloudReconciledRef.current = false;
      await fetchOverview();
      await refreshBootstrap();
      showNotice(`Google Cloud Sync connected (${user.email}). Changes now sync across all devices.`);
    } catch (err: any) {
      setError(err?.message || 'Unable to verify Google Admin for Cloud Firestore sync.');
    } finally {
      setSyncingCloud(false);
    }
  };

  const handleSyncAllToFirestore = async () => {
    setSyncingCloud(true);
    setError(null);
    try {
      if (overviewSnapshotRef.current) {
        await reconcileBidirectionalCloud(overviewSnapshotRef.current);
      }
      const res = await syncFullStoreToFirestore({
        categories: overviewSnapshotRef.current?.categories || categories,
        packages: overviewSnapshotRef.current?.packages || packages,
        settings: overviewSnapshotRef.current?.settings || settings,
        customers: overviewSnapshotRef.current?.customers || customers,
        orders: overviewSnapshotRef.current?.orders || orders,
        payments: overviewSnapshotRef.current?.payments || payments,
        projects: overviewSnapshotRef.current?.projects || projects,
      });
      if (res.success) {
        await refreshBootstrap();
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

  // Payment review handler — Firestore is the authoritative source of truth.
  const handlePaymentReview = async (
    payment: PaymentRecord,
    action: 'verify' | 'reject' | 'refund'
  ) => {
    if (reviewingPaymentId) return;
    if (!isFirebaseVerifiedAdmin()) {
      setError(
        `Please sign in with an authorized Google Super Admin account (${ADMIN_OWNER_EMAILS.join(' or ')}) before approving, rejecting, or refunding UPI payments.`
      );
      return;
    }

    const linkedOrder = orders.find((o) => o.id === payment.orderId);
    if (!linkedOrder) {
      setError('Linked order record not found. Please refresh overview and try again.');
      return;
    }

    setReviewingPaymentId(payment.id);
    setError(null);
    try {
      const nowIso = new Date().toISOString();
      const note = paymentNotes[payment.id] || payment.adminNote || undefined;
      const utr = paymentUtrs[payment.id] || payment.utrNumber || undefined;
      const nextPayStatus: PaymentRecord['status'] =
        action === 'verify' ? 'verified' : action === 'refund' ? 'refunded' : 'rejected';
      const nextOrderStatus: OrderRecord['status'] =
        action === 'verify' ? 'approved' : action === 'refund' ? 'cancelled' : 'rejected';

      const candidatePayment: PaymentRecord = {
        ...payment,
        utrNumber: utr || payment.utrNumber,
        adminNote: note,
        status: nextPayStatus,
        verifiedBy: firebaseUser?.uid || payment.verifiedBy,
        verifiedAt: nowIso,
        updatedAt: nowIso,
      };
      const candidateOrder: OrderRecord = {
        ...linkedOrder,
        status: nextOrderStatus,
        paymentStatus: nextPayStatus,
        updatedAt: nowIso,
      };

      const existingProject = projects.find((p) => p.orderId === linkedOrder.id);
      let candidateProject: SurpriseProject | undefined = existingProject;
      if (action === 'verify' && !candidateProject) {
        const randHex = Array.from(crypto.getRandomValues(new Uint8Array(4)))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        const shareRand = Array.from(crypto.getRandomValues(new Uint8Array(8)))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        const newProjectId =
          deriveDeterministicProjectId(linkedOrder.id) || `proj_${Date.now()}_${randHex}`;
        const newShareId = `lw_${shareRand}`;
        candidateProject = {
          id: newProjectId,
          shareId: newShareId,
          ownerUid: linkedOrder.customerUid,
          orderId: linkedOrder.id,
          categoryId: linkedOrder.categoryId,
          categorySlug: linkedOrder.categorySlug,
          title: `${linkedOrder.partnerName}'s ${linkedOrder.categoryName}`,
          isPublic: true,
          isActive: true,
          config: buildSurpriseConfigForOccasion({
            occasionSlug: linkedOrder.categorySlug,
            recipientName: linkedOrder.partnerName,
            senderName: linkedOrder.customerName,
            occasionDate: linkedOrder.occasionDate,
            relationshipNote: linkedOrder.relationshipNote,
          }),
          viewCount: 0,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        candidateOrder.projectId = newProjectId;
      } else if (action === 'verify' && candidateProject) {
        const validExistingPid = sanitizeValidProjectId(candidateProject.id);
        if (!sanitizeValidProjectId(candidateOrder.projectId) && validExistingPid) {
          candidateOrder.projectId = validExistingPid;
        }
      }

      const matchedCustomer = customers.find((c) => c.uid === linkedOrder.customerUid);

      // Step 1: Commit to Firestore FIRST via transaction (prevents duplicate projects across tabs).
      const committed = await reviewPaymentAtomicInFirestore({
        payment: candidatePayment,
        order: candidateOrder,
        customerProfile: matchedCustomer,
        project: candidateProject,
        action,
      });

      // Step 2: Reconcile Express server cache with the exact Firestore-committed project/share IDs.
      let apiRes: Awaited<ReturnType<typeof api.verifyPaymentAdmin>> | null = null;
      let serverSyncWarning = false;
      try {
        apiRes = await api.verifyPaymentAdmin(payment.id, {
          action,
          adminNote: note,
          utrNumber: utr,
          projectId: committed.projectId ?? candidateProject?.id,
          shareId: committed.shareId ?? candidateProject?.shareId,
          generateTempPassword: false,
        });
      } catch {
        serverSyncWarning = true;
      }

      await fetchOverview().catch(() => {});
      await refreshBootstrap().catch(() => {});

      if (action === 'verify' && (apiRes?.setupLink || apiRes?.tempPassword)) {
        const fullLink = apiRes?.setupLink
          ? `${window.location.origin}${apiRes.setupLink}`
          : `${window.location.origin}/login`;
        setIssuedLinkModal({
          title: apiRes?.tempPassword
            ? 'Payment Verified & Legacy Login Ready'
            : 'Payment Verified & Account Setup Link Ready',
          link: fullLink,
          mobile: payment.customerMobile,
          name: payment.customerName,
          loginId: apiRes?.loginId || linkedOrder.customerEmail || payment.customerMobile,
          tempPassword: apiRes?.tempPassword,
        });
      } else if (serverSyncWarning) {
        showNotice(
          `Payment marked as ${formatPaymentStatusBadge(candidatePayment.status)} in Firestore. Local server cache will reconcile on next refresh.`
        );
      } else {
        showNotice(`Payment marked as ${formatPaymentStatusBadge(candidatePayment.status)} and persisted to Firestore.`);
      }
    } catch (err: any) {
      setError(
        `Firestore payment review failed — NO approval or rejection was applied: ${
          err?.message || 'Permission or network error.'
        }`
      );
    } finally {
      setReviewingPaymentId(null);
    }
  };

  // Customer management handlers
  const handleCustomerStatus = async (uid: string, status: UserProfile['status']) => {
    if (busyCustomerUid) return;
    setBusyCustomerUid(uid);
    setError(null);
    try {
      const res = await api.updateCustomerStatusAdmin(uid, { status });
      await runCloudMutation('customer status', async () => {
        await saveUserProfileToFirestore(res.customer);
        for (const p of projects.filter((item) => item.ownerUid === uid)) {
          await syncProjectToFirestore({ ...p, isActive: status === 'active' });
        }
      });
      await fetchOverview();
      showNotice(`Customer account updated to ${status}.`);
    } catch (err: any) {
      setError(err?.message || 'Unable to update customer status.');
    } finally {
      setBusyCustomerUid(null);
    }
  };

  const handleResetCustomerPassword = async (customer: UserProfile) => {
    if (busyCustomerUid) return;
    setBusyCustomerUid(customer.uid);
    setError(null);
    try {
      const isSynthetic =
        Boolean(customer.hasSyntheticEmail) ||
        !customer.email ||
        customer.email.endsWith('@customer.lovewish.local');
      const isLegacyUid = /^cust_[a-zA-Z0-9_-]+$/.test(customer.uid);

      // Real-email Firebase Auth accounts use native Firebase password reset emails (survive Render restarts with zero setup-token state)
      if (!isSynthetic && !isLegacyUid) {
        await resetFirebasePassword(customer.email);
        showNotice(
          `Native Firebase password reset email sent to ${customer.email}. This link is managed directly by Firebase Authentication and stays valid even if the server restarts.`
        );
        return;
      }

      // Legacy / synthetic @customer.lovewish.local accounts keep backward-compatible link flow
      const res = await api.resetCustomerPasswordAdmin(customer.uid);
      const fullLink = `${window.location.origin}${res.setupLink}`;
      setIssuedLinkModal({
        title: res.tempPassword
          ? 'Legacy Reset Link & Temporary Password Issued'
          : 'Secure Password Setup/Reset Link Issued',
        link: fullLink,
        mobile: customer.mobile,
        name: customer.fullName,
        loginId: res.loginId || customer.email || customer.mobile,
        tempPassword: res.tempPassword,
      });
      await fetchOverview();
    } catch (err: any) {
      setError(err?.message || 'Unable to issue password reset link.');
    } finally {
      setBusyCustomerUid(null);
    }
  };

  const fetchDuplicates = useCallback(async () => {
    setLoadingDuplicates(true);
    setDuplicatesError(null);
    try {
      const res = await api.getDuplicateCustomersAdmin();
      const groups = res.groups || [];
      setDuplicateGroups(groups);
      setSelectedTargetByEmail((prev) => {
        const next = { ...prev };
        for (const group of groups) {
          if (!next[group.normalizedEmail] || !group.accounts.some((a) => a.uid === next[group.normalizedEmail])) {
            // Suggest Firebase-linked account as default selection only (never auto-merges!)
            const preferred = group.accounts.find((a) => a.firebaseLinked) || group.accounts[0];
            if (preferred) next[group.normalizedEmail] = preferred.uid;
          }
        }
        return next;
      });
    } catch (err: any) {
      setDuplicatesError(err?.message || 'Unable to scan duplicate email records.');
    } finally {
      setLoadingDuplicates(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'customers') {
      void fetchDuplicates();
    }
  }, [activeTab, fetchDuplicates]);

  const handleMigratePendingFirestoreUid = async (customer: UserProfile) => {
    const pending = customer.pendingUidMigration;
    if (!pending || migratingCustomerUid) return;
    if (!isFirebaseVerifiedAdmin()) {
      setError(
        `Please sign in with a verified Super Admin Google account (${ADMIN_OWNER_EMAILS.join(' or ')}) before migrating Firestore UIDs.`
      );
      return;
    }
    setMigratingCustomerUid(customer.uid);
    setError(null);
    try {
      const result = await migrateCustomerUidInFirestoreAdmin({
        oldUid: pending.oldUid,
        newUid: pending.newUid || customer.uid,
        verifiedEmail: pending.verifiedEmail || customer.email,
        targetProfile: customer,
      });
      const hasIssues =
        !result.verifiedComplete ||
        result.skippedDocs.length > 0 ||
        result.warnings.length > 0 ||
        result.incompleteRecords.length > 0 ||
        result.remainingOrders > 0 ||
        result.remainingPayments > 0 ||
        result.remainingProjects > 0;
      if (hasIssues) {
        const details = [
          result.error ? `Error: ${result.error}` : '',
          result.incompleteRecords.length > 0
            ? `Incomplete: ${result.incompleteRecords.join(', ')}`
            : '',
          result.skippedDocs.length > 0 ? `Skipped: ${result.skippedDocs.join(', ')}` : '',
          result.warnings.length > 0 ? `Warnings: ${result.warnings.join(' | ')}` : '',
          result.remainingOrders + result.remainingPayments + result.remainingProjects > 0
            ? `Remaining on old UID: ${result.remainingOrders} orders, ${result.remainingPayments} payments, ${result.remainingProjects} projects`
            : '',
        ]
          .filter(Boolean)
          .join(' • ');
        setError(
          `Firestore migration is NOT verified complete; pending marker preserved for safe retry. ${details}`
        );
      } else {
        const adminFbToken = await getCurrentFirebaseIdToken(true);
        if (!adminFbToken) {
          setError(
            'Could not obtain a fresh verified Super Admin Firebase ID token. Pending marker preserved — sign in with Super Admin Google and retry verification.'
          );
          return;
        }
        await api.clearPendingMigrationAdmin(customer.uid, {
          oldUid: pending.oldUid,
          firebaseIdToken: adminFbToken,
          verification: {
            verifiedComplete: result.verifiedComplete,
            skippedDocs: result.skippedDocs,
            warnings: result.warnings,
            incompleteRecords: result.incompleteRecords,
            remainingOrders: result.remainingOrders,
            remainingPayments: result.remainingPayments,
            remainingProjects: result.remainingProjects,
          },
          migratedOrders: result.migratedOrders,
          migratedPayments: result.migratedPayments,
          migratedProofs: result.migratedProofs,
          migratedProjects: result.migratedProjects,
          note: result.isNoOp
            ? 'Verified no-op retry (0 remaining records on old UID)'
            : `Verified complete. Batches: ${result.batchesCommitted}/${result.totalBatchesPlanned}`,
        });
        showNotice(
          result.isNoOp
            ? 'Firestore migration verified complete (0 remaining records on old UID; no duplicate audit log written). Permanent lw_* share links untouched.'
            : `Firestore UID migrated and verified (${result.migratedOrders} orders, ${result.migratedPayments} payments, ${result.migratedProofs} proofs, ${result.migratedProjects} projects). Permanent lw_* share links untouched.`
        );
      }
      await fetchOverview();
      await fetchDuplicates();
    } catch (err: any) {
      setError(err?.message || 'Firestore UID migration failed. Pending marker preserved so you can retry safely.');
    } finally {
      setMigratingCustomerUid(null);
    }
  };

  const handleMergeDuplicatePair = async (
    normalizedEmail: string,
    sourceUid: string,
    targetUid: string
  ) => {
    const pairKey = `${sourceUid}->${targetUid}`;
    if (mergingDuplicateKey || sourceUid === targetUid) return;
    setMergingDuplicateKey(pairKey);
    setConfirmMergeKey(null);
    setError(null);
    try {
      const mergeRes = await api.mergeDuplicateCustomerAdmin({
        sourceUid,
        targetUid,
        confirmMerge: true,
      });

      let firestoreNote = '';
      if (isFirebaseVerifiedAdmin()) {
        try {
          const targetProfile = mergeRes.targetCustomer || customers.find((c) => c.uid === targetUid);
          const fsRes = await migrateCustomerUidInFirestoreAdmin({
            oldUid: sourceUid,
            newUid: targetUid,
            verifiedEmail: normalizedEmail,
            targetProfile,
          });
          const hasIssues =
            !fsRes.verifiedComplete ||
            fsRes.skippedDocs.length > 0 ||
            fsRes.warnings.length > 0 ||
            fsRes.incompleteRecords.length > 0 ||
            fsRes.remainingOrders > 0 ||
            fsRes.remainingPayments > 0 ||
            fsRes.remainingProjects > 0;
          if (hasIssues) {
            const issueCount =
              fsRes.skippedDocs.length + fsRes.incompleteRecords.length + fsRes.warnings.length;
            firestoreNote = ` Firestore migration NOT verified complete (${issueCount} issue(s), remaining: ${fsRes.remainingOrders}o/${fsRes.remainingPayments}p/${fsRes.remainingProjects}pr) — pending marker preserved.`;
          } else {
            const adminFbToken = await getCurrentFirebaseIdToken(true);
            if (!adminFbToken) {
              firestoreNote =
                ' Firestore writes finished, but fresh Super Admin token was unavailable to verify & clear pending marker.';
            } else {
              await api.clearPendingMigrationAdmin(targetUid, {
                oldUid: sourceUid,
                firebaseIdToken: adminFbToken,
                verification: {
                  verifiedComplete: fsRes.verifiedComplete,
                  skippedDocs: fsRes.skippedDocs,
                  warnings: fsRes.warnings,
                  incompleteRecords: fsRes.incompleteRecords,
                  remainingOrders: fsRes.remainingOrders,
                  remainingPayments: fsRes.remainingPayments,
                  remainingProjects: fsRes.remainingProjects,
                },
                migratedOrders: fsRes.migratedOrders,
                migratedPayments: fsRes.migratedPayments,
                migratedProofs: fsRes.migratedProofs,
                migratedProjects: fsRes.migratedProjects,
                note: 'Verified and cleared after confirmed duplicate email merge',
              });
              firestoreNote = ` Firestore synced & verified (${fsRes.migratedOrders} orders, ${fsRes.migratedPayments} payments, ${fsRes.migratedProofs} proofs, ${fsRes.migratedProjects} projects). Permanent lw_* share links untouched.`;
            }
          }
        } catch (fsErr: any) {
          firestoreNote = ` Firestore migration deferred (${fsErr?.message || 'retry from pending banner'}); pending marker saved.`;
        }
      } else {
        firestoreNote = ' Connect verified Super Admin Google Sync to finish Firestore ownership migration from the pending banner.';
      }

      await fetchOverview();
      await fetchDuplicates();
      showNotice(
        `Merged ${sourceUid.slice(0, 12)}… into ${targetUid.slice(0, 12)}… (${mergeRes.mergedOrders} orders, ${mergeRes.mergedPayments} payments, ${mergeRes.mergedProjects} projects).${firestoreNote}`
      );
    } catch (err: any) {
      setError(err?.message || 'Manual duplicate merge failed.');
    } finally {
      setMergingDuplicateKey(null);
    }
  };

  // Category CRUD
  const handleSaveCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (savingCategory || !catForm) return;
    if (!catForm.name?.trim() || !catForm.slug?.trim()) {
      setError('Category name and slug are required.');
      return;
    }
    const basePrice = Number(catForm.basePrice);
    if (!Number.isFinite(basePrice) || basePrice < 0) {
      setError('Starting price must be 0 or greater.');
      return;
    }
    setSavingCategory(true);
    setError(null);
    try {
      const res = await api.upsertCategoryAdmin({
        ...catForm,
        name: catForm.name.trim(),
        slug: catForm.slug.trim() as CategoryItem['slug'],
        basePrice,
      });
      const cloudSynced = await runCloudMutation('category save', () =>
        upsertCategoryToFirestore(res.category)
      );
      setCatForm(null);
      await fetchOverview();
      await refreshBootstrap();
      showNotice(
        cloudSynced
          ? 'Category saved & synced to Cloud Firestore.'
          : 'Category saved on server. Connect Google Cloud Sync to broadcast across all devices.'
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to save category.');
    } finally {
      setSavingCategory(false);
    }
  };

  const handleToggleCategory = async (cat: CategoryItem) => {
    if (busyCategoryId) return;
    setBusyCategoryId(cat.id);
    setError(null);
    try {
      const res = await api.upsertCategoryAdmin({ ...cat, isActive: !cat.isActive });
      await runCloudMutation('category toggle', () => upsertCategoryToFirestore(res.category));
      await fetchOverview();
      await refreshBootstrap();
      showNotice(`Category "${cat.name}" ${res.category.isActive ? 'enabled' : 'disabled'}.`);
    } catch (err: any) {
      setError(err?.message || 'Unable to toggle category.');
    } finally {
      setBusyCategoryId(null);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    if (busyCategoryId) return;
    setBusyCategoryId(id);
    setConfirmDeleteCategoryId(null);
    setError(null);
    try {
      await api.deleteCategoryAdmin(id);
      await runCloudMutation('category delete', () => deleteCategoryFromFirestore(id));
      await fetchOverview();
      await refreshBootstrap();
      showNotice('Category deleted.');
    } catch (err: any) {
      setError(err?.message || 'Failed to delete category.');
    } finally {
      setBusyCategoryId(null);
    }
  };

  // Package CRUD
  const handleSavePackage = async (e: FormEvent) => {
    e.preventDefault();
    if (savingPackage || !pkgForm) return;
    if (!pkgForm.name?.trim()) {
      setError('Package name is required.');
      return;
    }
    const parsedPrice = Number(pkgForm.price);
    const parsedValidity = Number(pkgForm.validityDays ?? 365);
    const parsedPhotos = Number(pkgForm.maxPhotos ?? 12);
    const parsedVideos = Number(pkgForm.maxVideos ?? 3);

    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError('Package price must be 0 or greater.');
      return;
    }
    if (!Number.isFinite(parsedValidity) || parsedValidity < 1) {
      setError('Validity must be at least 1 day.');
      return;
    }
    if (!Number.isFinite(parsedPhotos) || parsedPhotos < 1) {
      setError('Max photos must be at least 1.');
      return;
    }
    if (!Number.isFinite(parsedVideos) || parsedVideos < 0) {
      setError('Max videos must be 0 or greater.');
      return;
    }

    setSavingPackage(true);
    setError(null);
    try {
      const res = await api.upsertPackageAdmin({
        ...pkgForm,
        name: pkgForm.name.trim(),
        price: parsedPrice,
        validityDays: Math.floor(parsedValidity),
        maxPhotos: Math.floor(parsedPhotos),
        maxVideos: Math.floor(parsedVideos),
      });
      const cloudSynced = await runCloudMutation('package save', () =>
        upsertPackageToFirestore(res.package)
      );
      setPkgForm(null);
      await fetchOverview();
      await refreshBootstrap();
      showNotice(
        cloudSynced
          ? 'Package plan saved & synced to Cloud Firestore.'
          : 'Package plan saved on server. Connect Google Cloud Sync to broadcast across all devices.'
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to save package.');
    } finally {
      setSavingPackage(false);
    }
  };

  const handleDeletePackage = async (id: string) => {
    if (busyPackageId) return;
    setBusyPackageId(id);
    setConfirmDeletePackageId(null);
    setError(null);
    try {
      await api.deletePackageAdmin(id);
      await runCloudMutation('package delete', () => deletePackageFromFirestore(id));
      await fetchOverview();
      await refreshBootstrap();
      showNotice('Package deleted.');
    } catch (err: any) {
      setError(err?.message || 'Failed to delete package.');
    } finally {
      setBusyPackageId(null);
    }
  };

  // Platform Settings save + durable QR upload (PNG/JPEG <= 90 KB — survives Render restarts)
  const handleQrImageUpload = async (file: File) => {
    const metaCheck = validateQrUploadFileMeta(file.type, file.size);
    if (!metaCheck.ok) {
      setError(metaCheck.error || 'Please upload a valid PNG, JPG, or WebP QR image (max 10 MB).');
      return;
    }
    const check = validateFileUpload(file, { accept: 'image', maxBytes: 10 * 1024 * 1024 });
    if (!check.valid) {
      setError(check.error || 'Please upload a valid PNG, JPG, or WebP QR image (max 10 MB).');
      return;
    }
    setUploadingQr(true);
    setError(null);
    try {
      const compressed = await compressQrImageToDataUrl(file);
      if (settingsDraft) {
        setQrPreviewFailed(false);
        setSettingsDraft({ ...settingsDraft, upiQrUrl: compressed.dataUrl });
        const kb = Math.max(1, Math.round(compressed.sizeBytes / 1024));
        const fmt = compressed.mimeType === 'image/png' ? 'PNG' : 'JPEG';
        showNotice(`QR image compressed (${kb} KB ${fmt}, max 90 KB). Click Save Platform Settings to persist.`);
      }
    } catch (err: any) {
      // Preserve the existing settingsDraft.upiQrUrl untouched when compression/upload fails
      setError(err?.message || 'Failed to process QR code image. Existing QR setting was kept unchanged.');
    } finally {
      setUploadingQr(false);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (savingSettings || !settingsDraft) return;
    setError(null);

    if (!isValidUpiId(settingsDraft.upiId)) {
      setError('Please enter a valid UPI ID (e.g. merchant@okaxis).');
      return;
    }
    if (!settingsDraft.brandName.trim()) {
      setError('Brand Name is required.');
      return;
    }
    if (settingsDraft.supportEmail.trim() && !isValidEmail(settingsDraft.supportEmail)) {
      setError('Please enter a valid Support Email address or clear the field.');
      return;
    }

    const qrCheck = validateQrUrlForSave(settingsDraft.upiQrUrl ?? '', settings?.upiQrUrl);
    if (!qrCheck.ok) {
      setError(qrCheck.error || 'Invalid UPI QR image. Existing QR setting was kept unchanged.');
      return;
    }

    setSavingSettings(true);
    try {
      const res = await api.updatePlatformSettingsAdmin({
        ...settingsDraft,
        upiQrUrl: qrCheck.normalizedUrl,
        upiId: settingsDraft.upiId.trim(),
        brandName: settingsDraft.brandName.trim(),
        supportEmail: settingsDraft.supportEmail.trim(),
      });
      let cloudSyncResult: Awaited<ReturnType<typeof savePlatformSettingsToFirestore>> | null = null;
      const cloudSynced = await runCloudMutation('platform settings', async () => {
        cloudSyncResult = await savePlatformSettingsToFirestore(res.settings);
      });
      await fetchOverview();
      await refreshBootstrap();
      if (cloudSynced && cloudSyncResult && !(cloudSyncResult as any).qrCloudPersisted && (cloudSyncResult as any).qrReason === 'rules_limit') {
        showNotice(
          'Settings & QR saved on server. Note: Firestore security rules update must be deployed before inline QR images (>2 KB) replicate directly inside Firestore; customers still receive the QR from the server with automatic UPI QR fallback.'
        );
      } else if (qrCheck.warning) {
        showNotice(`Settings saved. Warning: ${qrCheck.warning}`);
      } else {
        showNotice(
          cloudSynced
            ? 'Website & UPI payment settings updated globally & synced to Cloud Firestore.'
            : 'Settings saved on server. Connect Google Cloud Sync so changes persist across restarts & all devices.'
        );
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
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

  const filteredPayments = payments.filter((p) => {
    if (paymentStatusFilter === 'all') return true;
    if (paymentStatusFilter === 'paid') return isPaidPaymentStatus(p.status);
    return p.status === paymentStatusFilter;
  });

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
      <header className="sticky top-0 z-30 bg-[#181416] text-white border-b border-stone-800 px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-rose-700 flex items-center justify-center shrink-0">
            <Heart className="w-4 h-4 fill-white text-white" />
          </div>
          <div className="min-w-0">
            <span className="font-serif-romantic text-base sm:text-lg font-bold truncate block sm:inline">
              LoveWish Admin
            </span>
            <span className="hidden md:inline text-xs text-stone-400 ml-2.5">
              Operations & Verification Console
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <button
            type="button"
            disabled={refreshingOverview}
            onClick={() => fetchOverview(true)}
            aria-label="Refresh"
            className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[38px] rounded-lg bg-stone-800 hover:bg-stone-700 disabled:opacity-50 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingOverview ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{refreshingOverview ? 'Refreshing...' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('/')}
            className="px-2.5 sm:px-3 py-1.5 min-h-[38px] rounded-lg bg-stone-800 hover:bg-stone-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <span className="sm:hidden">Site</span>
            <span className="hidden sm:inline">Public Site</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              await logoutAdmin();
              navigateTo('/admin/login');
            }}
            aria-label="Logout"
            className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[38px] rounded-lg bg-rose-700 hover:bg-rose-600 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </header>

      {!loading && firebaseAuthReady && !isFirebaseVerifiedAdmin() && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-950 px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Cloud Sync Not Connected:</strong> You logged in via passcode only. Connect Google Admin ({ADMIN_OWNER_EMAILS.join(' or ')}) so edits sync across all devices & survive server restarts.
          </span>
          <button
            type="button"
            disabled={syncingCloud}
            onClick={handleConnectGoogleAdmin}
            className="px-3 py-1 rounded-lg bg-stone-900 hover:bg-stone-800 text-white font-semibold cursor-pointer"
          >
            {syncingCloud ? 'Connecting...' : 'Connect Google Cloud Sync'}
          </button>
        </div>
      )}

      {toast && (
        <div className="bg-emerald-700 text-white px-4 py-2.5 text-xs font-semibold text-center">
          {toast}
        </div>
      )}

      {error && !loadFailed && (
        <div className="bg-rose-50 border-b border-rose-200 text-rose-800 px-4 py-2.5 text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
          <span>{error}</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={refreshingOverview}
              onClick={() => fetchOverview(true)}
              className="px-2.5 py-1 rounded-lg bg-rose-700 hover:bg-rose-600 disabled:opacity-50 text-white cursor-pointer"
            >
              Retry
            </button>
            <button type="button" onClick={() => setError(null)} className="cursor-pointer" aria-label="Dismiss error">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 py-5 sm:py-7 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Left Navigation */}
        <aside className="lg:col-span-3 rounded-2xl border border-stone-200 bg-white p-2 flex lg:flex-col overflow-x-auto no-scrollbar gap-1.5 lg:gap-1 min-w-0">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`shrink-0 lg:w-full flex items-center justify-between gap-2 px-3.5 py-2.5 min-h-[40px] rounded-xl text-xs sm:text-sm font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  active ? 'bg-stone-900 text-white' : 'text-stone-700 hover:bg-stone-100'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Icon className="w-4 h-4 shrink-0" />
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
        <main className="lg:col-span-9 space-y-6 min-w-0">
          {loading ? (
            <div className="h-72 rounded-2xl border border-stone-200 bg-white animate-pulse" />
          ) : loadFailed ? (
            <div className="rounded-2xl border border-rose-200 bg-white p-8 sm:p-10 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="font-serif-romantic text-2xl font-bold text-stone-950">
                  Could not load admin overview
                </h2>
                <p className="text-sm text-stone-600 max-w-md mx-auto">
                  {error || 'Please check your internet connection and try again.'}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    fetchOverview(false);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-sm font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Try Again</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('/admin/login')}
                  className="px-5 py-2.5 min-h-[44px] rounded-xl border border-stone-200 text-stone-700 hover:bg-stone-50 text-sm font-semibold cursor-pointer"
                >
                  Admin Login
                </button>
              </div>
            </div>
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

                  {/* Legacy /api/media/ Durability Warning (read-only detection; zero URLs deleted or modified) */}
                  {(() => {
                    const legacyProjects = projects
                      .map((proj) => ({
                        id: proj.id,
                        title: proj.title || proj.shareId || proj.id,
                        shareId: proj.shareId,
                        refs: detectLegacyServerMediaRefs(proj.config as unknown as Record<string, any>),
                      }))
                      .filter((p) => p.refs.length > 0);
                    const legacyProofCount = payments.filter(
                      (pay) => typeof pay.screenshotUrl === 'string' && pay.screenshotUrl.startsWith('/api/media/')
                    ).length;
                    if (legacyProjects.length === 0 && legacyProofCount === 0) return null;
                    return (
                      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3">
                        <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                        <div className="space-y-1 text-xs text-amber-950">
                          <div className="font-bold">
                            Legacy Temporary Server Media Detected (No URLs Were Deleted)
                          </div>
                          <p className="text-amber-900">
                            {legacyProjects.length > 0
                              ? `${legacyProjects.length} project(s) reference ephemeral /api/media/ paths (${legacyProjects
                                  .slice(0, 4)
                                  .map((p) => p.shareId || p.id)
                                  .join(', ')}${legacyProjects.length > 4 ? '…' : ''}). `
                              : ''}
                            {legacyProofCount > 0
                              ? `${legacyProofCount} legacy payment record(s) still reference /api/media/ proof screenshots. `
                              : ''}
                            These files may disappear on Render Free restarts. Existing permanent <code>lw_*</code> share links remain untouched — advise customers to re-upload compact photos (&le; 90 KB) or switch videos/large audio to external HTTPS URLs.
                          </p>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Cloud Firestore Sync Status Bar */}
                  <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="text-xs font-bold uppercase tracking-wider text-stone-500">
                        Firebase Cloud Firestore Sync
                      </div>
                      <p className="text-xs sm:text-sm text-stone-700">
                        {isFirebaseVerifiedAdmin()
                          ? `Verified Google Admin connected (${firebaseUser?.email}). Catalog, orders, payments & public shares sync live.`
                          : `Sign in with Google (${ADMIN_OWNER_EMAILS.join(' or ')}) to sync catalog, orders & public shares directly to Cloud Firestore.`}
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

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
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
                        className="rounded-2xl border border-stone-200 bg-white p-3.5 sm:p-5 space-y-1 min-w-0"
                      >
                        <div className="text-[11px] sm:text-xs text-stone-500 font-medium leading-snug">{stat.label}</div>
                        <div className="font-serif-romantic text-xl sm:text-3xl font-bold text-stone-950 tabular-nums">
                          {stat.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Quick Pending Payments Queue */}
                  <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 space-y-4">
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
                                  disabled={reviewingPaymentId === pay.id}
                                  onClick={() => handlePaymentReview(pay, 'verify')}
                                  className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                                >
                                  {reviewingPaymentId === pay.id ? 'Approving...' : 'Approve Payment'}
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
                      <option value="paid">PAID (Verified)</option>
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
                                <span
                                  className={`text-xs font-semibold uppercase ${
                                    isPaidPaymentStatus(pay.status)
                                      ? 'text-emerald-700'
                                      : pay.status === 'rejected' || pay.status === 'refunded'
                                      ? 'text-stone-600'
                                      : 'text-rose-700'
                                  }`}
                                >
                                  {formatPaymentStatusBadge(pay.status)}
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
                                  onClick={async () => {
                                    const proofId = extractPaymentIdFromProofRef(pay.screenshotUrl);
                                    if (proofId) {
                                      const dataUrl = await fetchPaymentProofFromFirestore(proofId);
                                      if (!dataUrl) {
                                        setError('Could not load private payment screenshot from Firestore. Please confirm you are signed in with the verified Super Admin Google account.');
                                        return;
                                      }
                                      setPreviewProofUrl(dataUrl);
                                      return;
                                    }
                                      if (pay.screenshotUrl!.startsWith('/api/media/')) {
                                        const token = getAdminToken();
                                        try {
                                          const resp = await fetch(pay.screenshotUrl!, {
                                            credentials: 'include',
                                            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
                                          });
                                          if (!resp.ok) {
                                            setError('Could not load private payment screenshot. Please refresh your admin session and try again.');
                                            return;
                                          }
                                          const blob = await resp.blob();
                                          const objUrl = URL.createObjectURL(blob);
                                          if (previewProofUrl && previewProofUrl.startsWith('blob:')) {
                                            URL.revokeObjectURL(previewProofUrl);
                                          }
                                          setPreviewProofUrl(objUrl);
                                          return;
                                        } catch {
                                          setError('Could not load payment screenshot right now. Please try again.');
                                          return;
                                        }
                                      }
                                      setPreviewProofUrl(pay.screenshotUrl!);
                                  }}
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
                              disabled={reviewingPaymentId === pay.id}
                              onClick={() => handlePaymentReview(pay, 'verify')}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>
                                {reviewingPaymentId === pay.id
                                  ? 'Processing...'
                                  : isPaidPaymentStatus(pay.status)
                                  ? 'PAID — Re-Generate Credentials'
                                  : 'Approve Payment (Mark PAID)'}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={reviewingPaymentId === pay.id}
                              onClick={() => handlePaymentReview(pay, 'reject')}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-300 text-rose-700 hover:bg-rose-50 disabled:opacity-50 text-xs font-semibold cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                            <button
                              type="button"
                              disabled={reviewingPaymentId === pay.id}
                              onClick={() => handlePaymentReview(pay, 'refund')}
                              className="px-3.5 py-2 rounded-xl border border-stone-300 text-stone-700 hover:bg-stone-50 disabled:opacity-50 text-xs font-semibold cursor-pointer"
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
                      <div className="relative flex-1 sm:flex-initial">
                        <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={orderSearch}
                          onChange={(e) => setOrderSearch(e.target.value)}
                          placeholder="Search code, customer, partner..."
                          className="pl-8 pr-3 py-2 rounded-xl border border-stone-300 bg-white text-xs w-full sm:w-56"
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
                    <table className="w-full min-w-[680px] text-left text-xs sm:text-sm">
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
                                disabled={busyOrderId === ord.id || ord.status === 'approved'}
                                onChange={async (e) => {
                                  const nextStatus = e.target.value as OrderRecord['status'];
                                  if (ord.status === 'approved') {
                                    setError(
                                      'Approved orders cannot be changed here. Use the Payments tab ("Reject" or "Mark Refunded") so payment and order statuses remain synchronized.'
                                    );
                                    return;
                                  }
                                  if (nextStatus === 'approved') {
                                    setError(
                                      'Orders cannot be approved directly here. Use the Payments tab ("Approve Payment (Mark PAID)") to verify payment and create the surprise project atomically.'
                                    );
                                    return;
                                  }
                                  if (busyOrderId) return;
                                  setBusyOrderId(ord.id);
                                  setError(null);
                                  try {
                                    const res = await api.updateOrderStatusAdmin(ord.id, {
                                      status: nextStatus,
                                    });
                                    await runCloudMutation('order status', () =>
                                      syncOrderToFirestore(res.order)
                                    );
                                    await fetchOverview();
                                    showNotice(`Order ${ord.orderCode} updated.`);
                                  } catch (err: any) {
                                    setError(err?.message || 'Unable to update order status.');
                                  } finally {
                                    setBusyOrderId(null);
                                  }
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold"
                              >
                                <option value="pending_payment">pending_payment</option>
                                <option value="payment_submitted">payment_submitted</option>
                                <option value="approved" disabled={ord.status !== 'approved'}>
                                  approved (use Payments tab)
                                </option>
                                <option value="rejected">rejected</option>
                                <option value="cancelled">cancelled</option>
                              </select>
                              {ord.status === 'approved' && (
                                <div className="text-[11px] text-stone-500 mt-1">
                                  Review in Payments tab
                                </div>
                              )}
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
                    <div className="relative w-full sm:w-auto">
                      <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={customerSearch}
                        onChange={(e) => setCustomerSearch(e.target.value)}
                        placeholder="Search customer name, phone, email..."
                        className="pl-8 pr-3 py-2 rounded-xl border border-stone-300 bg-white text-xs w-full sm:w-64"
                      />
                    </div>
                  </div>

                  {customers.some((c) => Boolean(c.pendingUidMigration)) && (
                    <div className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 sm:p-5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-start gap-2.5">
                          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                          <div>
                            <h2 className="text-sm font-bold text-amber-950">
                              Pending Firestore UID Migrations (
                              {customers.filter((c) => Boolean(c.pendingUidMigration)).length})
                            </h2>
                            <p className="text-xs text-amber-800">
                              Reassigns orders, payments, proofs, and projects in Firestore using chunked Admin batches. Permanent <code className="font-mono">lw_*</code> public share links are never modified.
                            </p>
                          </div>
                        </div>
                        {!isFirebaseVerifiedAdmin() && (
                          <span className="text-[11px] font-semibold text-amber-900 shrink-0">
                            Requires Super Admin Google Sync
                          </span>
                        )}
                      </div>
                      <div className="space-y-2">
                        {customers
                          .filter((c) => Boolean(c.pendingUidMigration))
                          .map((cust) => {
                            const mig = cust.pendingUidMigration!;
                            const isBusy = migratingCustomerUid === cust.uid;
                            return (
                              <div
                                key={`mig-${cust.uid}`}
                                className="rounded-xl border border-amber-200 bg-white p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                              >
                                <div className="space-y-1 min-w-0">
                                  <div className="font-semibold text-stone-900">
                                    {cust.fullName} · {mig.verifiedEmail || cust.email}
                                  </div>
                                  <div className="font-mono text-[11px] text-stone-600 break-all">
                                    {mig.oldUid} → {mig.newUid}
                                  </div>
                                  <div className="text-[11px] text-stone-500">
                                    Source: {mig.source} • Requested: {new Date(mig.requestedAt).toLocaleString()}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  disabled={isBusy || !isFirebaseVerifiedAdmin()}
                                  onClick={() => handleMigratePendingFirestoreUid(cust)}
                                  className="px-3 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white font-semibold shrink-0 cursor-pointer"
                                >
                                  {isBusy ? 'Migrating...' : 'Migrate Firestore UID'}
                                </button>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  )}

                  {/* Phase 4: Read-only Duplicate Email Detection & Manual Reconciliation */}
                  <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-bold text-stone-900">
                          Duplicate Email Review ({duplicateGroups.length})
                        </h2>
                        <p className="text-xs text-stone-500">
                          Detects customer records sharing the same email address. Accounts are never merged automatically—confirm each merge explicitly below.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={loadingDuplicates}
                        onClick={() => void fetchDuplicates()}
                        className="px-3 py-1.5 rounded-lg border border-stone-300 hover:bg-stone-50 disabled:opacity-50 text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${loadingDuplicates ? 'animate-spin' : ''}`} />
                        {loadingDuplicates ? 'Scanning...' : 'Refresh Scan'}
                      </button>
                    </div>

                    {duplicatesError && (
                      <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                        {duplicatesError}
                      </div>
                    )}

                    {!loadingDuplicates && !duplicatesError && duplicateGroups.length === 0 && (
                      <div className="text-xs text-emerald-700 bg-emerald-50/70 border border-emerald-200 rounded-lg px-3 py-2">
                        No duplicate customer email groups detected.
                      </div>
                    )}

                    {duplicateGroups.length > 0 && (
                      <div className="space-y-3">
                        {duplicateGroups.map((group) => {
                          const targetUid =
                            selectedTargetByEmail[group.normalizedEmail] ||
                            group.accounts[0]?.uid ||
                            '';
                          return (
                            <div
                              key={group.normalizedEmail}
                              className="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-2.5 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-stone-900">
                                  {group.normalizedEmail} · {group.accounts.length} accounts
                                </span>
                                <span className="text-[11px] text-stone-500">
                                  Select which record to keep, then merge duplicates into it manually.
                                </span>
                              </div>
                              <div className="space-y-2">
                                {group.accounts.map((acc) => {
                                  const isTarget = acc.uid === targetUid;
                                  const pairKey = `${acc.uid}->${targetUid}`;
                                  const awaitingConfirm = confirmMergeKey === pairKey;
                                  const isMerging = mergingDuplicateKey === pairKey;
                                  return (
                                    <div
                                      key={acc.uid}
                                      className={`rounded-lg border p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 bg-white ${
                                        isTarget ? 'border-emerald-400' : 'border-stone-200'
                                      }`}
                                    >
                                      <div className="space-y-0.5 min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <span className="font-semibold text-stone-900">
                                            {acc.fullName}
                                          </span>
                                          <span className="text-[11px] font-semibold text-stone-600">
                                            {acc.isLegacyGuestUid ? 'Legacy Guest UID' : 'Firebase UID'}
                                          </span>
                                          <span className="text-[11px] capitalize text-stone-600">
                                            • {acc.status}
                                          </span>
                                          {isTarget && (
                                            <span className="text-[11px] font-bold text-emerald-700">
                                              • Selected Target
                                            </span>
                                          )}
                                        </div>
                                        <div className="font-mono text-[11px] text-stone-500 break-all">
                                          {acc.uid}
                                        </div>
                                        <div className="text-[11px] text-stone-600">
                                          Orders: <strong>{acc.ordersCount}</strong> • Payments:{' '}
                                          <strong>{acc.paymentsCount}</strong> • Projects:{' '}
                                          <strong>{acc.projectsCount}</strong> • Legacy Password:{' '}
                                          {acc.hasPasswordHash ? 'Yes' : 'No'}
                                        </div>
                                      </div>

                                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                                        {!isTarget && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setConfirmMergeKey(null);
                                              setSelectedTargetByEmail((prev) => ({
                                                ...prev,
                                                [group.normalizedEmail]: acc.uid,
                                              }));
                                            }}
                                            className="px-2.5 py-1.5 rounded-lg border border-stone-300 hover:bg-stone-50 font-semibold cursor-pointer"
                                          >
                                            Keep This Record
                                          </button>
                                        )}
                                        {!isTarget && targetUid && !awaitingConfirm && (
                                          <button
                                            type="button"
                                            disabled={Boolean(mergingDuplicateKey)}
                                            onClick={() => setConfirmMergeKey(pairKey)}
                                            className="px-2.5 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white font-semibold cursor-pointer"
                                          >
                                            Merge Into Target
                                          </button>
                                        )}
                                        {!isTarget && targetUid && awaitingConfirm && (
                                          <div className="flex items-center gap-1.5">
                                            <button
                                              type="button"
                                              disabled={isMerging}
                                              onClick={() =>
                                                void handleMergeDuplicatePair(
                                                  group.normalizedEmail,
                                                  acc.uid,
                                                  targetUid
                                                )
                                              }
                                              className="px-2.5 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white font-semibold cursor-pointer"
                                            >
                                              {isMerging ? 'Merging...' : 'Confirm Merge'}
                                            </button>
                                            <button
                                              type="button"
                                              disabled={isMerging}
                                              onClick={() => setConfirmMergeKey(null)}
                                              className="px-2 py-1.5 rounded-lg border border-stone-300 hover:bg-stone-50 font-semibold cursor-pointer"
                                            >
                                              Cancel
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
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
                        const isLegacyUid = cust.uid.startsWith('cust_') || cust.firebaseLinked === false;
                        return (
                          <div
                            key={cust.uid}
                            className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 space-y-3"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div>
                                <div className="flex flex-wrap items-center gap-2.5">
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
                                  <span className="text-[11px] font-medium text-stone-500">
                                    • {isLegacyUid ? 'Legacy Guest UID' : 'Firebase UID'}
                                  </span>
                                  {cust.pendingUidMigration && (
                                    <span className="text-[11px] font-semibold text-amber-700">
                                      • Migration Pending
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-stone-500">
                                  Mobile: {cust.mobile || '—'} • Email: {cust.email} • Orders:{' '}
                                  <strong className="tabular-nums">{custOrders.length}</strong>
                                  {cust.linkedFromUids && cust.linkedFromUids.length > 0 && (
                                    <> • Linked from {cust.linkedFromUids.length} UID(s)</>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <button
                                  type="button"
                                  disabled={busyCustomerUid === cust.uid}
                                  onClick={() =>
                                    handleCustomerStatus(
                                      cust.uid,
                                      cust.status === 'active' ? 'suspended' : 'active'
                                    )
                                  }
                                  className="px-3 py-1.5 rounded-lg border border-stone-300 hover:bg-stone-50 disabled:opacity-50 font-semibold cursor-pointer"
                                >
                                  {busyCustomerUid === cust.uid
                                    ? 'Updating...'
                                    : cust.status === 'active'
                                    ? 'Suspend'
                                    : 'Activate'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busyCustomerUid === cust.uid}
                                  onClick={() => handleCustomerStatus(cust.uid, 'deactivated')}
                                  className="px-3 py-1.5 rounded-lg border border-stone-300 hover:bg-stone-50 disabled:opacity-50 font-semibold cursor-pointer"
                                >
                                  Deactivate
                                </button>
                                <button
                                  type="button"
                                  disabled={busyCustomerUid === cust.uid}
                                  onClick={() => handleResetCustomerPassword(cust)}
                                  className="px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white font-semibold cursor-pointer"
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
                                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 p-2.5 rounded-lg bg-stone-50"
                                  >
                                    <span className="break-words">
                                      <strong className="font-mono">{o.orderCode}</strong> — {o.categoryName} ({o.packageName}) for {o.partnerName}
                                    </span>
                                    <span className="font-semibold tabular-nums shrink-0">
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
                          disabled={savingCategory}
                          className="px-4 py-2 rounded-xl bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                        >
                          {savingCategory ? 'Saving...' : 'Save Category'}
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
                                    disabled={busyCategoryId === cat.id}
                                    onClick={() => handleToggleCategory(cat)}
                                    className={`font-semibold cursor-pointer disabled:opacity-50 ${
                                      cat.isActive ? 'text-emerald-700' : 'text-stone-400'
                                    }`}
                                  >
                                    {busyCategoryId === cat.id
                                      ? 'Updating...'
                                      : cat.isActive
                                      ? 'Enabled on Storefront'
                                      : 'Disabled'}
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
                                  {confirmDeleteCategoryId === cat.id ? (
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={busyCategoryId === cat.id}
                                        onClick={() => handleDeleteCategory(cat.id)}
                                        className="px-2 py-1 rounded bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                                      >
                                        Delete
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteCategoryId(null)}
                                        className="px-2 py-1 rounded border border-stone-300 text-stone-600 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={busyCategoryId === cat.id}
                                      onClick={() => setConfirmDeleteCategoryId(cat.id)}
                                      className="p-1.5 text-stone-400 hover:text-rose-700 disabled:opacity-50 cursor-pointer"
                                      title="Remove archived record"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  )}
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
                  <div className="flex flex-wrap items-center justify-between gap-3">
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
                      className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Package</span>
                    </button>
                  </div>

                  {pkgForm && (
                    <form
                      onSubmit={handleSavePackage}
                      className="rounded-2xl border border-stone-300 bg-white p-4 sm:p-6 space-y-4"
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
                          <label className="flex items-center gap-2 font-medium cursor-pointer pt-1 sm:pt-4">
                            <input
                              type="checkbox"
                              checked={pkgForm.enable3DScenes !== false}
                              onChange={(e) =>
                                setPkgForm({ ...pkgForm, enable3DScenes: e.target.checked })
                              }
                            />
                            <span>Enable 3D Heart & Starlight Scenes</span>
                          </label>
                          <label className="flex items-center gap-2 font-medium cursor-pointer pt-1 sm:pt-4">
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
                          disabled={savingPackage}
                          className="px-4 py-2 rounded-xl bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                        >
                          {savingPackage ? 'Saving...' : 'Save Package'}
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
                          {confirmDeletePackageId === pkg.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busyPackageId === pkg.id}
                                onClick={() => handleDeletePackage(pkg.id)}
                                className="px-2.5 py-1 rounded bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                              >
                                {busyPackageId === pkg.id ? 'Deleting...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePackageId(null)}
                                className="px-2.5 py-1 rounded border border-stone-300 text-stone-600 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={busyPackageId === pkg.id}
                              onClick={() => setConfirmDeletePackageId(pkg.id)}
                              className="p-1.5 text-stone-400 hover:text-rose-700 disabled:opacity-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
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
                  className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 space-y-6"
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
                        <span>{uploadingQr ? 'Compressing...' : 'Upload Custom QR Image (PNG/JPG, max 90 KB)'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          disabled={uploadingQr}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.currentTarget.value = '';
                            if (f) handleQrImageUpload(f);
                          }}
                          className="hidden"
                        />
                      </label>
                      {settingsDraft.upiQrUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setQrPreviewFailed(false);
                            setSettingsDraft({ ...settingsDraft, upiQrUrl: '' });
                          }}
                          className="text-rose-700 font-semibold hover:underline cursor-pointer"
                        >
                          Clear Custom QR (Use Dynamic QR)
                        </button>
                      )}
                    </div>
                    {settingsDraft.upiQrUrl && (
                      <div className="space-y-2">
                        {isLegacyApiMediaQrUrl(settingsDraft.upiQrUrl) && (
                          <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs flex items-start gap-2">
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                            <div>
                              <div className="font-semibold">Broken legacy QR path detected</div>
                              <div className="mt-0.5 leading-snug">
                                The current value (<span className="font-mono break-all">{settingsDraft.upiQrUrl}</span>) points to a temporary server file that does not survive restarts. Upload your real PNG or JPG QR image (compressed automatically to max 90 KB) and click Save Platform Settings. Checkout will safely use the auto-generated UPI QR until replaced.
                              </div>
                            </div>
                          </div>
                        )}
                        {qrPreviewFailed ? (
                          <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs">
                            Saved QR image could not be loaded (it may be an older temporary server path or unreachable link). Upload your PNG or JPG QR image (max 90 KB) and click Save Platform Settings so it persists durably.
                          </div>
                        ) : !isLegacyApiMediaQrUrl(settingsDraft.upiQrUrl) ? (
                          <img
                            loading="eager"
                            decoding="async"
                            src={settingsDraft.upiQrUrl}
                            alt="Merchant QR Preview"
                            onError={() => setQrPreviewFailed(true)}
                            className="h-32 w-32 object-contain rounded-lg border border-stone-200 bg-white p-1"
                          />
                        ) : null}
                        <div className="text-[11px] text-stone-500">
                          {isDurableDataQrUrl(settingsDraft.upiQrUrl)
                            ? 'Durable embedded PNG/JPEG QR image (<= 90 KB, survives server sleep & restarts).'
                            : settingsDraft.upiQrUrl.startsWith('data:image/')
                            ? 'Embedded QR image — re-upload as PNG/JPG (<= 90 KB) for full durability.'
                            : isLegacyApiMediaQrUrl(settingsDraft.upiQrUrl)
                            ? 'Obsolete /api/media/ path — new saves using /api/media/ are blocked.'
                            : 'External HTTPS QR image URL.'}
                        </div>
                      </div>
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
                    disabled={savingSettings || uploadingQr}
                    className="px-6 py-3 rounded-xl bg-rose-700 hover:bg-rose-600 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                  >
                    {savingSettings ? 'Saving Settings...' : 'Save Platform Settings'}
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
                        <table className="w-full min-w-[600px] text-left text-xs">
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
                                    disabled={busyProjectId === p.id}
                                    onClick={async () => {
                                      if (busyProjectId) return;
                                      setBusyProjectId(p.id);
                                      setError(null);
                                      try {
                                        const res = await api.toggleProjectActiveAdmin(p.id, {
                                          isActive: !p.isActive,
                                        });
                                        await runCloudMutation('project toggle', async () => {
                                          await syncProjectToFirestore(res.project);
                                        });
                                        await fetchOverview();
                                        showNotice(
                                          `Project link ${p.isActive ? 'deactivated' : 'activated'}.`
                                        );
                                      } catch (err: any) {
                                        setError(err?.message || 'Unable to update project status.');
                                      } finally {
                                        setBusyProjectId(null);
                                      }
                                    }}
                                    className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer disabled:opacity-50 ${
                                      p.isActive
                                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                        : 'bg-rose-50 text-rose-800 border border-rose-200'
                                    }`}
                                  >
                                    {busyProjectId === p.id
                                      ? 'Updating...'
                                      : p.isActive
                                      ? 'Active (Click to Deactivate)'
                                      : 'Deactivated (Click to Enable)'}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Read-Only Legacy Share & Compatibility Audit (Zero writes, IDs & categories only) */}
                  <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 space-y-4">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-serif-romantic text-lg font-bold text-stone-950 flex items-center gap-2">
                            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0" />
                            <span>Read-Only Legacy Share Audit</span>
                          </h2>
                          {auditError ? (
                            <span className="px-2 py-0.5 rounded-md border border-rose-300 bg-rose-50 text-[11px] font-bold text-rose-800 uppercase">
                              C. INCOMPLETE · ERROR
                            </span>
                          ) : auditReport ? (
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[11px] font-bold uppercase ${
                                auditReport.classification === 'VERIFIED_EMPTY'
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                  : auditReport.classification === 'LEGACY_DATA_FOUND'
                                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                                  : 'border-rose-300 bg-rose-50 text-rose-800'
                              }`}
                            >
                              {auditReport.classification === 'VERIFIED_EMPTY'
                                ? 'A. VERIFIED_EMPTY'
                                : auditReport.classification === 'LEGACY_DATA_FOUND'
                                ? 'B. LEGACY_DATA_FOUND'
                                : 'C. INCOMPLETE'}
                            </span>
                          ) : null}
                        </div>
                        <p className="text-xs text-stone-600">
                          Reads <code className="font-mono">publicShares</code>,{' '}
                          <code className="font-mono">surpriseProjects</code>,{' '}
                          <code className="font-mono">orders</code>,{' '}
                          <code className="font-mono">payments</code>, and{' '}
                          <code className="font-mono">users</code> via your verified Google Admin session
                          (enforced by Firestore Security Rules). Zero writes, zero migrations, and no passwords, hashes,
                          ciphertexts, emails, UTRs, or private content are displayed or logged.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <label className="inline-flex items-center gap-1.5 text-xs text-stone-600">
                          <span>Cap/col:</span>
                          <select
                            value={auditMaxPages}
                            onChange={(e) => setAuditMaxPages(Number(e.target.value))}
                            disabled={auditRunning}
                            className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-xs font-medium text-stone-800"
                          >
                            <option value={5}>500 docs</option>
                            <option value={10}>1,000 docs</option>
                            <option value={20}>2,000 docs</option>
                          </select>
                        </label>
                        {auditReport && (
                          <button
                            type="button"
                            onClick={async () => {
                              const formatMap = (m: Record<string, number>) => {
                                const entries = Object.entries(m);
                                return entries.length > 0
                                  ? entries.map(([k, v]) => `${k}=${v}`).join(', ')
                                  : 'none';
                              };
                              const clsLabel =
                                auditReport.classification === 'VERIFIED_EMPTY'
                                  ? 'A. VERIFIED_EMPTY'
                                  : auditReport.classification === 'LEGACY_DATA_FOUND'
                                  ? 'B. LEGACY_DATA_FOUND'
                                  : 'C. INCOMPLETE';
                              const cappedSummaries = auditReport.recordSummaries.slice(0, 100);
                              const lines = [
                                `LoveWish Read-Only Legacy Audit (${auditReport.ranAt})`,
                                `PROJECT_ID: ${firebaseConfig.projectId}`,
                                `DATABASE_ID: ${firebaseConfig.firestoreDatabaseId}`,
                                `STATUS: ${auditReport.completionStatus}${auditReport.incompleteReason ? ` — ${auditReport.incompleteReason}` : ''}`,
                                `CLASSIFICATION: ${clsLabel}`,
                                `totalDocumentsInspected: ${auditReport.totalDocumentsInspected}`,
                                `totalCleanDocuments: ${auditReport.totalCleanDocuments}`,
                                `totalProblematicDocuments: ${auditReport.totalProblematicDocuments}`,
                                `publicShares: ${auditReport.totalPublicShares} (${auditReport.pagesScannedPublicShares}p${auditReport.truncatedPublicShares ? ', truncated' : ''})`,
                                `surpriseProjects: ${auditReport.totalProjects} (${auditReport.pagesScannedProjects}p${auditReport.truncatedProjects ? ', truncated' : ''})`,
                                `orders: ${auditReport.totalOrders} (${auditReport.pagesScannedOrders}p${auditReport.truncatedOrders ? ', truncated' : ''}) | status: ${formatMap(auditReport.ordersByStatus)}`,
                                `  approved: ${auditReport.approvedOrdersCount} | projectRefs: ${auditReport.ordersWithProjectRefCount} | shareRefs: ${auditReport.ordersWithShareRefCount} | approvedMissingProjectOrShare: ${auditReport.ordersMissingProjectOrShareCount} | orderUserMismatches: ${auditReport.orderUserMismatchCount}`,
                                `payments: ${auditReport.totalPayments} (${auditReport.pagesScannedPayments}p${auditReport.truncatedPayments ? ', truncated' : ''}) | status: ${formatMap(auditReport.paymentsByStatus)}`,
                                `  proofMarkers: ${auditReport.paymentsWithProofRefCount} | legacyNonMarkerProofs: ${auditReport.paymentsWithLegacyProofCount} | unexpectedProjectOrShareRefs: ${auditReport.paymentsWithProjectOrShareRefCount} | paymentOrderMismatches: ${auditReport.paymentOrderMismatchCount} | paymentUserMismatches: ${auditReport.paymentUserMismatchCount}`,
                                `users: ${auditReport.totalUsers} (${auditReport.pagesScannedUsers}p${auditReport.truncatedUsers ? ', truncated' : ''}) | status: ${formatMap(auditReport.usersByStatus)}`,
                                `  withOrders: ${auditReport.usersWithOrdersCount} | unexpectedProjectOrShareRefs: ${auditReport.usersWithProjectOrShareRefCount} | nonCustomerRoleCount: ${auditReport.usersWithNonCustomerRoleCount}`,
                                `activeProjects: ${auditReport.activeProjectsCount}, unlockedShares: ${auditReport.unlockedSharesCount}, lockedShares: ${auditReport.lockedSharesCount}`,
                                `A_legacyHash: ${auditReport.legacyHashCount}`,
                                `B_lockedMissingPayload: ${auditReport.lockedMissingPayloadCount}`,
                                `C_lockedInvalidPayload: ${auditReport.lockedInvalidPayloadCount}`,
                                `D_unlockedStaleFields: ${auditReport.unlockedStaleFieldsCount}`,
                                `E_sensitiveFieldsDocs: ${auditReport.sensitiveFieldsCount}`,
                                `brokenReferences: ${auditReport.brokenReferenceCount}`,
                                `compatIssues: ${auditReport.compatibilityIssueCount}`,
                                `needsFutureMigrationDocs: ${auditReport.migrationNeededCount}`,
                                'Record IDs & Sanitized Status (no names/emails/phones/UTRs/URLs):',
                                ...(cappedSummaries.length === 0
                                  ? ['- None']
                                  : cappedSummaries.map(
                                      (r) =>
                                        `- [${r.collection}] ${r.docId} | status=${r.status}${r.flags.length ? ` | flags=${r.flags.join(',')}` : ''}`
                                    )),
                                ...(auditReport.recordSummaries.length > cappedSummaries.length
                                  ? [`- ... (${auditReport.recordSummaries.length - cappedSummaries.length} more omitted)`]
                                  : []),
                                'Findings (ID & issue category only — no private values):',
                                ...(auditReport.findings.length === 0
                                  ? ['- None']
                                  : auditReport.findings.map(
                                      (f) => `- [${f.collection}] ${f.docId}: ${f.issues.join(' | ')}`
                                    )),
                              ];
                              await copyTextToClipboard(lines.join('\n'));
                              showNotice('Sanitized ID-only audit report copied to clipboard.');
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy ID-Only Summary</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={auditRunning}
                          onClick={async () => {
                            if (auditRunning) return;
                            setAuditRunning(true);
                            setAuditError(null);
                            setAuditReport(null);
                            setAuditFilter('ALL');
                            try {
                              const report = await runReadOnlyLegacyShareAudit({
                                maxPages: auditMaxPages,
                                pageSize: 100,
                              });
                              setAuditReport(report);
                              showNotice(
                                `Audit ${report.completionStatus}: ${report.totalDocumentsInspected} docs inspected (${report.totalProblematicDocuments} flagged).`
                              );
                            } catch (err: any) {
                              setAuditError(
                                `INCOMPLETE — Audit could not complete: ${err?.message || 'Permission denied or network error.'}`
                              );
                            } finally {
                              setAuditRunning(false);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${auditRunning ? 'animate-spin' : ''}`} />
                          <span>{auditRunning ? 'Auditing...' : 'Run Read-Only Legacy Audit'}</span>
                        </button>
                      </div>
                    </div>

                    {!isFirebaseVerifiedAdmin() && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                        Connect verified Google Admin ({ADMIN_OWNER_EMAILS.join(' or ')}) above to read live{' '}
                        <code className="font-mono">publicShares</code>,{' '}
                        <code className="font-mono">surpriseProjects</code>,{' '}
                        <code className="font-mono">orders</code>,{' '}
                        <code className="font-mono">payments</code>, and{' '}
                        <code className="font-mono">users</code> collections.
                      </div>
                    )}

                    {auditError && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 font-medium">
                        {auditError}
                      </div>
                    )}

                    {auditReport && (
                      <div className="space-y-4">
                        {auditReport.completionStatus === 'INCOMPLETE' && (
                          <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 font-medium">
                            INCOMPLETE: {auditReport.incompleteReason} Increase the scan cap to complete all pages.
                          </div>
                        )}

                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                          <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                            <div className="text-stone-500">Total Inspected</div>
                            <div className="text-lg font-bold text-stone-950 tabular-nums mt-0.5">
                              {auditReport.totalDocumentsInspected}
                            </div>
                            <div className="text-[11px] text-stone-500 mt-0.5">
                              {auditReport.totalPublicShares}s · {auditReport.totalProjects}p · {auditReport.totalOrders}o · {auditReport.totalPayments}pay · {auditReport.totalUsers}u
                            </div>
                          </div>
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                            <div className="text-emerald-800">Clean Docs</div>
                            <div className="text-lg font-bold text-emerald-900 tabular-nums mt-0.5">
                              {auditReport.totalCleanDocuments}
                            </div>
                            <div className="text-[11px] text-emerald-700 mt-0.5">
                              {auditReport.unlockedSharesCount} unlocked · {auditReport.activeProjectsCount} active proj
                            </div>
                          </div>
                          <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3">
                            <div className="text-rose-800">Problematic Docs</div>
                            <div className="text-lg font-bold text-rose-900 tabular-nums mt-0.5">
                              {auditReport.totalProblematicDocuments}
                            </div>
                            <div className="text-[11px] text-rose-700 mt-0.5">
                              {auditReport.migrationNeededCount} need migration
                            </div>
                          </div>
                          <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                            <div className="text-stone-500">A Hash / B Missing</div>
                            <div className="text-lg font-bold text-stone-950 tabular-nums mt-0.5">
                              {auditReport.legacyHashCount} / {auditReport.lockedMissingPayloadCount}
                            </div>
                            <div className="text-[11px] text-stone-500 mt-0.5">
                              {auditReport.lockedSharesCount} locked shares
                            </div>
                          </div>
                          <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                            <div className="text-stone-500">C Invalid / D Stale</div>
                            <div className="text-lg font-bold text-stone-950 tabular-nums mt-0.5">
                              {auditReport.lockedInvalidPayloadCount} / {auditReport.unlockedStaleFieldsCount}
                            </div>
                            <div className="text-[11px] text-stone-500 mt-0.5">
                              E Sensitive: {auditReport.sensitiveFieldsCount}
                            </div>
                          </div>
                          <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                            <div className="text-stone-500">Broken Refs</div>
                            <div className="text-lg font-bold text-stone-950 tabular-nums mt-0.5">
                              {auditReport.brokenReferenceCount}
                            </div>
                            <div className="text-[11px] text-stone-500 mt-0.5">
                              Compat: {auditReport.compatibilityIssueCount} · {auditReport.pagesScannedPublicShares}/{auditReport.pagesScannedProjects}p
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                          <div className="rounded-xl border border-stone-200 bg-white p-3 space-y-1">
                            <div className="text-stone-500 font-medium">orders (counts &amp; refs only)</div>
                            <div className="text-base font-bold text-stone-950 tabular-nums">
                              {auditReport.totalOrders}{' '}
                              <span className="text-xs font-normal text-stone-500">
                                ({auditReport.pagesScannedOrders}p{auditReport.truncatedOrders ? ', truncated' : ''})
                              </span>
                            </div>
                            <div className="text-[11px] text-stone-600 leading-relaxed">
                              Approved: {auditReport.approvedOrdersCount} · Missing proj/share: {auditReport.ordersMissingProjectOrShareCount}
                              <br />
                              Proj refs: {auditReport.ordersWithProjectRefCount} · Share refs: {auditReport.ordersWithShareRefCount} · Owner mismatches: {auditReport.orderUserMismatchCount}
                            </div>
                          </div>
                          <div className="rounded-xl border border-stone-200 bg-white p-3 space-y-1">
                            <div className="text-stone-500 font-medium">payments (counts &amp; refs only)</div>
                            <div className="text-base font-bold text-stone-950 tabular-nums">
                              {auditReport.totalPayments}{' '}
                              <span className="text-xs font-normal text-stone-500">
                                ({auditReport.pagesScannedPayments}p{auditReport.truncatedPayments ? ', truncated' : ''})
                              </span>
                            </div>
                            <div className="text-[11px] text-stone-600 leading-relaxed">
                              Proof markers: {auditReport.paymentsWithProofRefCount} · Legacy proof format: {auditReport.paymentsWithLegacyProofCount}
                              <br />
                              Order mismatches: {auditReport.paymentOrderMismatchCount} · User mismatches: {auditReport.paymentUserMismatchCount}
                            </div>
                          </div>
                          <div className="rounded-xl border border-stone-200 bg-white p-3 space-y-1">
                            <div className="text-stone-500 font-medium">users (counts &amp; refs only)</div>
                            <div className="text-base font-bold text-stone-950 tabular-nums">
                              {auditReport.totalUsers}{' '}
                              <span className="text-xs font-normal text-stone-500">
                                ({auditReport.pagesScannedUsers}p{auditReport.truncatedUsers ? ', truncated' : ''})
                              </span>
                            </div>
                            <div className="text-[11px] text-stone-600 leading-relaxed">
                              With orders: {auditReport.usersWithOrdersCount} · Non-customer role: {auditReport.usersWithNonCustomerRoleCount}
                              <br />
                              Unexpected proj/share refs: {auditReport.usersWithProjectOrShareRefCount}
                            </div>
                          </div>
                        </div>

                        {auditReport.findings.length === 0 ? (
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-medium text-emerald-900">
                            {auditReport.completionStatus === 'COMPLETE'
                              ? 'No legacy hash, missing/invalid lockedPayload, stale field, sensitive field, or reference issues found.'
                              : 'No issues found in the scanned subset, but audit is INCOMPLETE because the collection reached the scan cap.'}
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              {(['ALL', 'A', 'B', 'C', 'D', 'E', 'COMPAT'] as const).map((cat) => (
                                <button
                                  key={cat}
                                  type="button"
                                  onClick={() => setAuditFilter(cat)}
                                  className={`px-2.5 py-1 rounded-lg border font-semibold cursor-pointer ${
                                    auditFilter === cat
                                      ? 'bg-stone-900 text-white border-stone-900'
                                      : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
                                  }`}
                                >
                                  {cat}
                                </button>
                              ))}
                            </div>
                            <div className="rounded-xl border border-stone-200 overflow-x-auto">
                              <table className="w-full min-w-[580px] text-left text-xs">
                                <thead className="border-b border-stone-200 bg-stone-50 uppercase text-stone-500">
                                  <tr>
                                    <th className="py-2.5 px-3">Collection</th>
                                    <th className="py-2.5 px-3">Document ID</th>
                                    <th className="py-2.5 px-3">State</th>
                                    <th className="py-2.5 px-3">Issue Categories (No Values Shown)</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-stone-100">
                                  {auditReport.findings
                                    .filter((f) => auditFilter === 'ALL' || f.categories.includes(auditFilter))
                                    .map((f) => (
                                      <tr key={`${f.collection}:${f.docId}`}>
                                        <td className="py-2.5 px-3 font-mono text-stone-600">{f.collection}</td>
                                        <td className="py-2.5 px-3 font-mono font-semibold text-stone-900 break-all">
                                          {f.docId}
                                        </td>
                                        <td className="py-2.5 px-3 text-stone-600 whitespace-nowrap">
                                          {f.isActive ? 'active' : 'inactive'} · {f.isPublic ? 'public' : 'private'}
                                          {f.siteLockEnabled ? ' · locked' : ''}
                                        </td>
                                        <td className="py-2.5 px-3 text-rose-800 space-y-1">
                                          {f.issues.map((issue, idx) => (
                                            <div key={idx}>{issue}</div>
                                          ))}
                                        </td>
                                      </tr>
                                    ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Immutable Activity Logs */}
                  <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 space-y-3">
                    <h2 className="font-serif-romantic text-lg font-bold text-stone-950">
                      Platform Activity Logs ({activityLogs.length})
                    </h2>
                    <div className="max-h-96 overflow-y-auto divide-y divide-stone-100 text-xs">
                      {activityLogs.map((log) => (
                        <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-start justify-between gap-1 sm:gap-4">
                          <div className="min-w-0">
                            <span className="font-mono font-bold text-stone-800 break-words">{log.action}</span>
                            <span className="text-stone-500 ml-2">({log.actorRole})</span>
                            {log.details && (
                              <p className="text-stone-600 mt-0.5 break-words">{log.details}</p>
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
          onClick={() => {
            if (previewProofUrl.startsWith('blob:')) URL.revokeObjectURL(previewProofUrl);
            setPreviewProofUrl(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-lg w-full max-h-[90dvh] overflow-y-auto bg-white rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold">Uploaded Payment Screenshot</span>
              <button
                type="button"
                aria-label="Close payment screenshot"
                onClick={() => {
                  if (previewProofUrl.startsWith('blob:')) URL.revokeObjectURL(previewProofUrl);
                  setPreviewProofUrl(null);
                }}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              loading="lazy"
              decoding="async"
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
            className="max-w-lg w-full max-h-[90dvh] overflow-y-auto bg-white rounded-2xl border border-stone-200 p-5 sm:p-6 space-y-4 shadow-xl"
          >
            <h2 className="font-serif-romantic text-xl font-bold text-stone-950">
              {issuedLinkModal.title}
            </h2>
            <p className="text-xs text-stone-600 leading-relaxed">
              {issuedLinkModal.tempPassword ? (
                <>
                  Share these one-time legacy login details with{' '}
                  <strong>{issuedLinkModal.name || 'the customer'}</strong>. No real email was provided on this order, so the temporary password is not shown again after closing.
                </>
              ) : (
                <>
                  Send this secure, single-use setup link (valid 72 hours) to{' '}
                  <strong>{issuedLinkModal.name || 'the customer'}</strong>. They will create or sign in to their own private Firebase Email/Password account — no plaintext password is generated or stored.
                </>
              )}
            </p>
            {(issuedLinkModal.loginId || issuedLinkModal.tempPassword) && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5 text-xs text-emerald-950">
                {issuedLinkModal.loginId && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-emerald-800 font-medium">Login Email / ID:</span>
                    <span className="font-mono font-bold break-all select-all">
                      {issuedLinkModal.loginId}
                    </span>
                  </div>
                )}
                {issuedLinkModal.tempPassword && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-emerald-800 font-medium">Legacy Temporary Password:</span>
                    <span className="font-mono font-bold break-all select-all">
                      {issuedLinkModal.tempPassword}
                    </span>
                  </div>
                )}
                <div className="text-[11px] text-emerald-800/90 pt-0.5">
                  Login Page: <span className="font-mono">{window.location.origin}/login</span>
                </div>
              </div>
            )}
            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-stone-500">
                {issuedLinkModal.tempPassword
                  ? 'Optional Custom Password Setup Link'
                  : 'One-Time Account Setup / Reset Link (Expires in 72h)'}
              </div>
              <div className="p-3 rounded-xl bg-stone-100 border border-stone-200 font-mono text-xs break-all select-all">
                {issuedLinkModal.link}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  const loginUrl = `${window.location.origin}/login`;
                  const textToCopy = issuedLinkModal.tempPassword
                    ? `Hi ${issuedLinkModal.name || ''},\nYour LoveWish payment is verified!\nLogin: ${loginUrl}\nID: ${issuedLinkModal.loginId || issuedLinkModal.mobile || ''}\nPassword: ${issuedLinkModal.tempPassword}\nOr set your own password: ${issuedLinkModal.link}`
                    : `Hi ${issuedLinkModal.name || ''},\nYour LoveWish payment is verified!\nLogin Email: ${issuedLinkModal.loginId || ''}\nSet your own private password & unlock your dashboard (link expires in 72h):\n${issuedLinkModal.link}`;
                  const ok = await copyTextToClipboard(textToCopy);
                  if (ok) {
                    showNotice(issuedLinkModal.tempPassword ? 'Login details copied to clipboard.' : 'Setup link copied to clipboard.');
                  } else {
                    setError('Clipboard copy unavailable here. Please select and copy the details above.');
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-stone-900 text-white text-xs font-semibold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{issuedLinkModal.tempPassword ? 'Copy Login Details' : 'Copy Setup Link'}</span>
              </button>
              {issuedLinkModal.mobile && (
                <button
                  type="button"
                  onClick={() => {
                    const cleanPhone = issuedLinkModal.mobile!.replace(/[^0-9]/g, '');
                    const targetPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
                    const loginUrl = `${window.location.origin}/login`;
                    const msg = issuedLinkModal.tempPassword
                      ? `Hi ${issuedLinkModal.name || ''}, your LoveWish payment is verified!\n\nLogin here: ${loginUrl}\nLogin ID: ${issuedLinkModal.loginId || issuedLinkModal.mobile}\nPassword: ${issuedLinkModal.tempPassword}\n\nOr set your own password: ${issuedLinkModal.link}`
                      : `Hi ${issuedLinkModal.name || ''}, your LoveWish payment is verified!\n\nLogin Email: ${issuedLinkModal.loginId || ''}\nOpen this secure one-time link to set your private password and customize your surprise (expires in 72h):\n${issuedLinkModal.link}`;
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
