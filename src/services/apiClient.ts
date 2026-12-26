import {
  ActivityLog,
  AuthSessionUser,
  CategoryItem,
  DuplicateEmailGroup,
  OrderRecord,
  PackagePlan,
  PaymentRecord,
  PlatformSettings,
  SurpriseConfig,
  SurpriseProject,
  UserProfile,
} from '../types';

let customerTokenMemory: string | null = null;
let adminTokenMemory: string | null = null;
let firebaseIdTokenProvider: (() => Promise<string | null>) | null = null;

export function getCustomerToken(): string | null {
  return customerTokenMemory;
}

export function setCustomerToken(token: string | null) {
  customerTokenMemory = token || null;
}

export function getAdminToken(): string | null {
  return adminTokenMemory;
}

export function setAdminToken(token: string | null) {
  adminTokenMemory = token || null;
}

export function setFirebaseIdTokenProvider(fn: (() => Promise<string | null>) | null) {
  firebaseIdTokenProvider = fn;
}

export class ApiError extends Error {
  status: number;
  isNetworkError: boolean;
  isTimeout: boolean;
  constructor(
    message: string,
    status = 500,
    options?: { isNetworkError?: boolean; isTimeout?: boolean }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.isNetworkError = Boolean(options?.isNetworkError);
    this.isTimeout = Boolean(options?.isTimeout);
  }
}

export function isAuthApiError(err: unknown): boolean {
  if (err instanceof ApiError) {
    return err.status === 401;
  }
  const msg = String((err as Error)?.message || '').toLowerCase();
  return (
    msg.includes('authentication required') ||
    msg.includes('unauthorized') ||
    msg.includes('account not found') ||
    msg.includes('invalid session')
  );
}

const REQUEST_TIMEOUT_MS = 20_000;

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  tokenType: 'customer' | 'admin' | 'customer_or_admin' | 'none' = 'none'
): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ApiError(
      'You appear to be offline. Please check your internet connection and try again.',
      0,
      { isNetworkError: true }
    );
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'LoveWish-SPA',
    ...((options.headers as Record<string, string>) || {}),
  };

  const token =
    tokenType === 'admin'
      ? getAdminToken()
      : tokenType === 'customer'
      ? getCustomerToken()
      : tokenType === 'customer_or_admin'
      ? getCustomerToken() || getAdminToken()
      : null;

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  if (
    (tokenType === 'customer' || tokenType === 'customer_or_admin') &&
    firebaseIdTokenProvider &&
    !headers['X-Firebase-Id-Token']
  ) {
    try {
      const fbToken = await firebaseIdTokenProvider();
      if (fbToken) {
        headers['X-Firebase-Id-Token'] = fbToken;
      }
    } catch {
      // Ignore transient Firebase token fetch failures
    }
  }

  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  // Respect an external AbortSignal if provided by the caller
  const externalSignal = options.signal;
  const forwardAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', forwardAbort, { once: true });
    }
  }

  let res: Response;
  try {
    res = await fetch(path, {
      cache: 'no-store',
      ...options,
      credentials: 'include',
      headers,
      signal: controller.signal,
    });
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      if (externalSignal?.aborted) {
        throw new ApiError('Request was cancelled.', 0, { isNetworkError: true });
      }
      throw new ApiError(
        'The request timed out. Please check your connection and try again.',
        0,
        { isNetworkError: true, isTimeout: true }
      );
    }
    throw new ApiError(
      'Unable to reach LoveWish right now. Please check your internet connection and try again.',
      0,
      { isNetworkError: true }
    );
  } finally {
    globalThis.clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', forwardAbort);
    }
  }

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json().catch(() => null)
    : null;

  if (!res.ok || data?.success === false) {
    let fallbackMessage = `Request failed (${res.status})`;
    if (res.status === 429) {
      fallbackMessage = 'Too many attempts. Please wait a moment and try again.';
    } else if (res.status >= 502 && res.status <= 504) {
      fallbackMessage = 'The server is temporarily unavailable. Please try again in a moment.';
    } else if (res.status === 500) {
      fallbackMessage = 'A server error occurred while processing your request. Please try again.';
    }
    throw new ApiError(data?.error || fallbackMessage, res.status);
  }

  if (data === null) {
    throw new ApiError(
      'Received an unexpected response from the server. Please try again.',
      res.status
    );
  }

  return data as T;
}

export interface BootstrapData {
  success: boolean;
  categories: CategoryItem[];
  categoryMeta?: Array<{ slug: string; isActive: boolean; updatedAt: string }>;
  packages: PackagePlan[];
  settings: PlatformSettings;
}

export interface EntitledProjectSummary {
  id: string;
  title: string;
  shareId: string;
  categoryId: string;
  categorySlug: string;
  packageId: string;
  packageName: string;
  orderId: string;
  orderCode: string;
  partnerName: string;
  paymentStatus: 'paid';
  updatedAt: string;
}

export interface PendingOrderSummary {
  id: string;
  orderCode: string;
  categoryId: string;
  categorySlug: string;
  packageId: string;
  packageName: string;
  partnerName: string;
  status: string;
  paymentStatus: string;
  amount: number;
}

export interface CustomerEntitlements {
  approvedProjects: EntitledProjectSummary[];
  pendingOrders: PendingOrderSummary[];
  rejectedOrders: PendingOrderSummary[];
}

export const api = {
  // Public endpoints
  getBootstrap: () => apiRequest<BootstrapData>('/api/public/bootstrap'),

  getSession: () =>
    apiRequest<{
      success: boolean;
      customerUser: AuthSessionUser | null;
      adminUser: AuthSessionUser | null;
    }>('/api/auth/session'),

  createOrder: (payload: {
    customerName: string;
    customerMobile: string;
    customerEmail?: string;
    partnerName: string;
    categoryId: string;
    packageId: string;
    occasionDate?: string;
    relationshipNote?: string;
    firebaseIdToken?: string;
  }) =>
    apiRequest<{
      success: boolean;
      order: OrderRecord;
      payment: PaymentRecord;
      orderAccessToken: string;
    }>(
      '/api/public/orders',
      {
        method: 'POST',
        headers: payload.firebaseIdToken
          ? { Authorization: `Bearer ${payload.firebaseIdToken}` }
          : undefined,
        body: JSON.stringify(payload),
      },
      payload.firebaseIdToken ? 'none' : 'customer'
    ),

  getOrderForPayment: (orderId: string, accessToken?: string, firebaseIdToken?: string | null) => {
    const query = accessToken ? `?token=${encodeURIComponent(accessToken)}` : '';
    return apiRequest<{
      success: boolean;
      order: OrderRecord;
      payment: PaymentRecord;
      settings: PlatformSettings;
    }>(
      `/api/public/orders/${encodeURIComponent(orderId)}${query}`,
      {
        headers: firebaseIdToken ? { 'X-Firebase-Id-Token': firebaseIdToken } : undefined,
      },
      'customer_or_admin'
    );
  },

  submitPaymentProof: (
    orderId: string,
    payload: {
      accessToken?: string;
      utrNumber?: string;
      screenshotUrl?: string;
      firebaseIdToken?: string | null;
    }
  ) => {
    const { firebaseIdToken, ...body } = payload;
    return apiRequest<{
      success: boolean;
      order: OrderRecord;
      payment: PaymentRecord;
    }>(
      `/api/public/orders/${encodeURIComponent(orderId)}/payment-proof`,
      {
        method: 'POST',
        headers: firebaseIdToken ? { 'X-Firebase-Id-Token': firebaseIdToken } : undefined,
        body: JSON.stringify(body),
      },
      'customer_or_admin'
    );
  },

  getPublicSurprise: (shareId: string, unlockToken?: string | null) =>
    apiRequest<{
      success: boolean;
      locked?: boolean;
      siteLockRequired?: boolean;
      hasSiteLockPassword?: boolean;
      project: SurpriseProject;
    }>(`/api/public/surprises/${encodeURIComponent(shareId)}`, {
      headers: unlockToken ? { 'X-Surprise-Unlock-Token': unlockToken } : undefined,
    }),

  unlockPublicSurprise: (shareId: string, password: string) =>
    apiRequest<{
      success: boolean;
      locked?: boolean;
      siteLockRequired?: boolean;
      hasSiteLockPassword?: boolean;
      unlockToken?: string;
      project?: SurpriseProject;
    }>(`/api/public/surprises/${encodeURIComponent(shareId)}/unlock`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  interactPublicSurprise: (
    shareId: string,
    payload: {
      redeemedCouponIds?: string[];
      coupons?: SurpriseConfig['coupons'];
      sealedWish?: string;
      sealedWishDate?: string;
      proposalAnswered?: 'yes' | 'thinking';
    },
    unlockToken?: string | null
  ) =>
    apiRequest<{
      success: boolean;
      config: SurpriseConfig;
    }>(`/api/public/surprises/${encodeURIComponent(shareId)}/interact`, {
      method: 'POST',
      headers: unlockToken ? { 'X-Surprise-Unlock-Token': unlockToken } : undefined,
      body: JSON.stringify(payload),
    }),

  // Auth endpoints
  loginCustomer: (identifier: string, password: string) =>
    apiRequest<{
      success: boolean;
      token: string;
      user: AuthSessionUser;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    }),

  logoutCustomer: () =>
    apiRequest<{ success: boolean }>('/api/auth/logout', { method: 'POST' }),

  logoutAdmin: () =>
    apiRequest<{ success: boolean }>('/api/admin/logout', { method: 'POST' }),

  firebaseExchange: (payload: {
    idToken: string;
    email: string;
    displayName?: string;
    fullName?: string;
    mobile?: string;
    uid: string;
    roleHint?: 'customer' | 'admin';
  }) =>
    apiRequest<{
      success: boolean;
      token: string;
      created?: boolean;
      user: AuthSessionUser;
    }>('/api/auth/firebase-exchange', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  firebaseLink: (idToken: string) =>
    apiRequest<{
      success: boolean;
      token: string;
      user: AuthSessionUser;
    }>(
      '/api/auth/firebase-link',
      {
        method: 'POST',
        body: JSON.stringify({ idToken }),
      },
      'customer'
    ),

  getSetupInfo: (token: string) =>
    apiRequest<{
      success: boolean;
      email: string;
      mobile: string;
      fullName: string;
      orderCode: string;
      purpose?: 'setup' | 'reset';
      hasSyntheticEmail?: boolean;
    }>(`/api/auth/setup-info?token=${encodeURIComponent(token)}`),

  completeSetup: (token: string, password: string, firebaseIdToken?: string) =>
    apiRequest<{
      success: boolean;
      sessionToken: string;
      firebaseLinked?: boolean;
      emailVerificationRequired?: boolean;
      user: AuthSessionUser;
    }>('/api/auth/complete-setup', {
      method: 'POST',
      body: JSON.stringify({ token, password, firebaseIdToken }),
    }),

  changePassword: (currentPassword: string, newPassword: string) =>
    apiRequest<{ success: boolean; message: string }>(
      '/api/auth/change-password',
      {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      },
      'customer'
    ),

  requestPasswordReset: (identifier: string) =>
    apiRequest<{ success: boolean; message: string }>('/api/auth/request-reset', {
      method: 'POST',
      body: JSON.stringify({ identifier }),
    }),

  // Customer endpoints
  getCustomerDashboard: () =>
    apiRequest<{
      success: boolean;
      user: AuthSessionUser;
      orders: OrderRecord[];
      payments: PaymentRecord[];
      projects: SurpriseProject[];
    }>('/api/customer/dashboard', {}, 'customer'),

  getCustomerEntitlements: () =>
    apiRequest<{
      success: boolean;
      entitlements: CustomerEntitlements;
    }>('/api/customer/entitlements', {}, 'customer'),

  updateCustomerProfile: (payload: { fullName: string; mobile?: string }) =>
    apiRequest<{ success: boolean; user: AuthSessionUser }>(
      '/api/customer/profile',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      'customer'
    ),

  getCustomerProject: (projectId: string) =>
    apiRequest<{ success: boolean; project: SurpriseProject }>(
      `/api/customer/projects/${encodeURIComponent(projectId)}`,
      {},
      'customer'
    ),

  verifyProjectCustomization: (projectId: string, password?: string) =>
    apiRequest<{
      success: boolean;
      verified: boolean;
      hasCustomizationPassword: boolean;
      customizationToken: string;
    }>(
      `/api/customer/projects/${encodeURIComponent(projectId)}/verify-customization`,
      {
        method: 'POST',
        body: JSON.stringify({ password: password ?? '' }),
      },
      'customer'
    ),

  lockProjectCustomization: (projectId: string) =>
    apiRequest<{ success: boolean }>(
      `/api/customer/projects/${encodeURIComponent(projectId)}/lock-customization`,
      { method: 'POST' },
      'customer'
    ),

  saveCustomerProject: (
    projectId: string,
    payload: {
      title?: string;
      isPublic?: boolean;
      config: SurpriseConfig;
      clearCustomizationPassword?: boolean;
      clearSiteLockPassword?: boolean;
      expectedVersion?: number;
    },
    customizationToken?: string | null
  ) =>
    apiRequest<{
      success: boolean;
      project: SurpriseProject;
      customizationToken?: string;
    }>(
      `/api/customer/projects/${encodeURIComponent(projectId)}`,
      {
        method: 'PUT',
        headers: customizationToken
          ? { 'X-Customization-Token': customizationToken }
          : undefined,
        body: JSON.stringify(payload),
      },
      'customer'
    ),

  regenerateProjectShareId: (projectId: string) =>
    apiRequest<{ success: boolean; project: SurpriseProject }>(
      `/api/customer/projects/${encodeURIComponent(projectId)}/regenerate-share`,
      { method: 'POST' },
      'customer'
    ),

  // Admin endpoints
  getAdminBootstrapStatus: () =>
    apiRequest<{
      success: boolean;
      hasClaimedPasscode: boolean;
      hasEnvPasscode: boolean;
    }>('/api/admin/bootstrap-status'),

  claimAdminPasscode: (email: string, passcode: string) =>
    apiRequest<{
      success: boolean;
      token: string;
      user: AuthSessionUser;
    }>('/api/admin/claim', {
      method: 'POST',
      body: JSON.stringify({ email, passcode }),
    }),

  loginAdminPasscode: (passcode: string) =>
    apiRequest<{
      success: boolean;
      token: string;
      user: AuthSessionUser;
    }>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),

  getAdminOverview: () =>
    apiRequest<{
      success: boolean;
      user: AuthSessionUser;
      kpis: {
        totalCustomers: number;
        totalOrders: number;
        totalRevenue: number;
        pendingPayments: number;
        approvedPayments: number;
        rejectedPayments: number;
        activeSurpriseLinks: number;
      };
      customers: UserProfile[];
      orders: OrderRecord[];
      payments: PaymentRecord[];
      categories: CategoryItem[];
      packages: PackagePlan[];
      projects: SurpriseProject[];
      settings: PlatformSettings;
      activityLogs: ActivityLog[];
    }>('/api/admin/overview', {}, 'admin'),

  verifyPaymentAdmin: (
    paymentId: string,
    payload: {
      action: 'verify' | 'reject' | 'refund';
      adminNote?: string;
      utrNumber?: string;
      projectId?: string;
      shareId?: string;
      generateTempPassword?: boolean;
    }
  ) =>
    apiRequest<{
      success: boolean;
      payment: PaymentRecord;
      order: OrderRecord;
      project?: SurpriseProject;
      setupLink?: string;
      tempPassword?: string;
      loginId?: string;
    }>(
      `/api/admin/payments/${encodeURIComponent(paymentId)}/review`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      'admin'
    ),

  updateCustomerStatusAdmin: (
    uid: string,
    payload: { status: UserProfile['status'] }
  ) =>
    apiRequest<{ success: boolean; customer: UserProfile }>(
      `/api/admin/customers/${encodeURIComponent(uid)}/status`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      'admin'
    ),

  resetCustomerPasswordAdmin: (uid: string) =>
    apiRequest<{
      success: boolean;
      setupLink: string;
      tempPassword?: string;
      loginId?: string;
    }>(
      `/api/admin/customers/${encodeURIComponent(uid)}/reset-password`,
      { method: 'POST' },
      'admin'
    ),

  linkGuestCustomerAdmin: (payload: {
    sourceUid: string;
    targetUid: string;
    confirmMerge: boolean;
  }) =>
    apiRequest<{
      success: boolean;
      mergedOrders: number;
      mergedPayments: number;
      mergedProjects: number;
      targetCustomer: UserProfile;
    }>(
      '/api/admin/customers/link-guest',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      'admin'
    ),

  clearPendingMigrationAdmin: (
    uid: string,
    payload: {
      oldUid: string;
      firebaseIdToken: string;
      verification: {
        verifiedComplete: boolean;
        skippedDocs: string[];
        warnings: string[];
        incompleteRecords: string[];
        remainingOrders: number;
        remainingPayments: number;
        remainingProjects: number;
      };
      migratedOrders?: number;
      migratedPayments?: number;
      migratedProjects?: number;
      migratedProofs?: number;
      note?: string;
    }
  ) =>
    apiRequest<{
      success: boolean;
      customer: UserProfile;
    }>(
      `/api/admin/customers/${encodeURIComponent(uid)}/clear-pending-migration`,
      {
        method: 'POST',
        headers: payload.firebaseIdToken
          ? { 'x-firebase-id-token': payload.firebaseIdToken }
          : undefined,
        body: JSON.stringify(payload),
      },
      'admin'
    ),

  getDuplicateCustomersAdmin: () =>
    apiRequest<{
      success: boolean;
      groups: DuplicateEmailGroup[];
      totalGroups: number;
    }>('/api/admin/customers/duplicates', {}, 'admin'),

  mergeDuplicateCustomerAdmin: (payload: {
    sourceUid: string;
    targetUid: string;
    confirmMerge: boolean;
  }) =>
    apiRequest<{
      success: boolean;
      mergedOrders: number;
      mergedPayments: number;
      mergedProjects: number;
      sourceUid: string;
      targetUid: string;
      targetCustomer: UserProfile;
    }>(
      '/api/admin/customers/merge-duplicate',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      'admin'
    ),

  updateOrderStatusAdmin: (
    orderId: string,
    payload: { status: OrderRecord['status'] }
  ) =>
    apiRequest<{ success: boolean; order: OrderRecord }>(
      `/api/admin/orders/${encodeURIComponent(orderId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      'admin'
    ),

  upsertCategoryAdmin: (category: Partial<CategoryItem> & { name: string; slug: string }) =>
    apiRequest<{ success: boolean; category: CategoryItem }>(
      '/api/admin/categories',
      {
        method: 'POST',
        body: JSON.stringify(category),
      },
      'admin'
    ),

  deleteCategoryAdmin: (id: string) =>
    apiRequest<{ success: boolean }>(
      `/api/admin/categories/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      'admin'
    ),

  upsertPackageAdmin: (pkg: Partial<PackagePlan> & { name: string; price: number }) =>
    apiRequest<{ success: boolean; package: PackagePlan }>(
      '/api/admin/packages',
      {
        method: 'POST',
        body: JSON.stringify(pkg),
      },
      'admin'
    ),

  deletePackageAdmin: (id: string) =>
    apiRequest<{ success: boolean }>(
      `/api/admin/packages/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      'admin'
    ),

  updatePlatformSettingsAdmin: (settings: Partial<PlatformSettings>) =>
    apiRequest<{ success: boolean; settings: PlatformSettings }>(
      '/api/admin/settings',
      {
        method: 'PUT',
        body: JSON.stringify(settings),
      },
      'admin'
    ),

  toggleProjectActiveAdmin: (projectId: string, payload: { isActive?: boolean; isPublic?: boolean }) =>
    apiRequest<{ success: boolean; project: SurpriseProject }>(
      `/api/admin/projects/${encodeURIComponent(projectId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      'admin'
    ),

  hydrateAdminFromCloud: (payload: {
    categories?: CategoryItem[];
    packages?: PackagePlan[];
    settings?: PlatformSettings | null;
    customers?: UserProfile[];
    orders?: OrderRecord[];
    payments?: PaymentRecord[];
    projects?: SurpriseProject[];
  }) =>
    apiRequest<{
      success: boolean;
      mergedCounts: {
        categories: number;
        packages: number;
        settings: number;
        customers: number;
        orders: number;
        payments: number;
        projects: number;
      };
    }>(
      '/api/admin/hydrate-from-cloud',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      'admin'
    ),
};
