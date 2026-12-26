import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { api, isAuthApiError } from '../services/apiClient';
import { usePlatform } from '../context/PlatformContext';
import { SurpriseConfig, LoveCoupon, SurpriseProject, CloudSyncStatus } from '../types';
import { SurpriseExperienceViewer } from '../components/SurpriseExperienceViewer';

const CustomizerModal = lazy(() =>
  import('../components/CustomizerModal').then((m) => ({ default: m.CustomizerModal }))
);
import {
  fetchCustomerProjectByIdFromFirestore,
  getMediaDurabilityWarnings,
  getProjectCustomizationVersion,
  pickFresherProject,
  sanitizeConfigMediaForCloud,
  syncProjectToFirestore,
} from '../services/firestoreService';
import { uploadMediaToCloudStorage } from '../services/mediaCloudService';
import { hydrateSurpriseConfig } from '../utils/defaultAssets';
import { navigateTo } from '../utils/router';

interface ProjectCustomizerPageProps {
  projectId: string;
}

export function ProjectCustomizerPage({ projectId }: ProjectCustomizerPageProps) {
  const { sessionLoading, logoutCustomer, firebaseUser } = usePlatform();
  const [project, setProject] = useState<SurpriseProject | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus | null>(null);
  const [retryingCloud, setRetryingCloud] = useState(false);
  const [isCustomizerOpen, setIsCustomizerOpen] = useState(true);
  const [customizationToken, setCustomizationToken] = useState<string | null>(null);
  const [isCustomizationUnlocked, setIsCustomizationUnlocked] = useState<boolean>(true);

  const loadProject = useCallback(async () => {
    if (sessionLoading) return;
    setLoading(true);
    setError(null);
    try {
      const [apiRes, fsProj] = await Promise.all([
        api.getCustomerProject(projectId),
        firebaseUser?.uid
          ? fetchCustomerProjectByIdFromFirestore(projectId).catch(() => null)
          : Promise.resolve(null),
      ]);
      const chosen =
        fsProj && fsProj.ownerUid === apiRes.project.ownerUid
          ? pickFresherProject(apiRes.project, fsProj) || apiRes.project
          : apiRes.project;
      setProject({
        ...chosen,
        config: hydrateSurpriseConfig(chosen.config),
      });
      setIsCustomizationUnlocked(!apiRes.project.hasCustomizationPassword);
    } catch (err: any) {
      if (isAuthApiError(err)) {
        await logoutCustomer();
        navigateTo('/login', true);
        return;
      }
      setError(err?.message || 'Could not load this surprise project.');
    } finally {
      setLoading(false);
    }
  }, [projectId, sessionLoading, logoutCustomer, firebaseUser?.uid]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  // Cross-device freshness check when returning to this tab while not actively editing
  useEffect(() => {
    if (!firebaseUser?.emailVerified || isCustomizerOpen) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchCustomerProjectByIdFromFirestore(projectId)
          .then((fsProj) => {
            if (!fsProj) return;
            setProject((prev) => {
              if (!prev || fsProj.ownerUid !== prev.ownerUid) return prev;
              const fresher = pickFresherProject(prev, fsProj);
              if (!fresher || fresher === prev) return prev;
              return { ...fresher, config: hydrateSurpriseConfig(fresher.config) };
            });
          })
          .catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [firebaseUser?.emailVerified, isCustomizerOpen, projectId]);

  const handleRetryCloudSync = async () => {
    if (!project || retryingCloud) return;
    setRetryingCloud(true);
    setCloudStatus('pending');
    try {
      if (!firebaseUser?.emailVerified) {
        setCloudStatus('local_only');
        setSaveNotice(
          'Saved to LoveWish studio only. Connect & verify your email/Google account in your dashboard for permanent cloud sync.'
        );
        return;
      }
      const syncRes = await syncProjectToFirestore(project, {
        clearSiteLock: !project.config?.siteLockEnabled,
      });
      if (syncRes.synced) {
        const mediaWarnings = getMediaDurabilityWarnings(project.config);
        setCloudStatus('synced');
        if (syncRes.needsPassphraseForUpdate && project.config?.siteLockEnabled) {
          setSaveNotice(
            'Synced to cloud. Re-enter your 12+ character Site Lock passphrase and save again to update the encrypted recipient link.'
          );
        } else if (mediaWarnings.length > 0) {
          setSaveNotice(mediaWarnings[0]);
        } else {
          setSaveNotice(null);
        }
      } else {
        setCloudStatus(syncRes.reason === 'unverified' || syncRes.reason === 'unauthenticated' ? 'local_only' : 'failed');
        setSaveNotice('Could not complete cloud sync. Please try again.');
      }
    } catch (syncErr: any) {
      setCloudStatus('failed');
      setSaveNotice(`Cloud sync failed: ${syncErr?.message || 'Please retry shortly.'}`);
    } finally {
      setRetryingCloud(false);
    }
  };

  const handleSaveCloud = async (
    nextConfig: SurpriseConfig,
    options?: { clearCustomizationPassword?: boolean; clearSiteLockPassword?: boolean }
  ): Promise<{
    success: boolean;
    cloudSynced?: boolean;
    cloudStatus?: CloudSyncStatus;
    message?: string;
  }> => {
    if (!project) return { success: false, cloudSynced: false, cloudStatus: 'failed', message: 'Project not loaded' };
    setSaveNotice(null);
    setCloudStatus('pending');
    try {
      const sanitized = await sanitizeConfigMediaForCloud(nextConfig);
      const updatedTitle = `${sanitized.occasionTitle || 'Surprise'} for ${sanitized.recipientName}`;
      const expectedVersion = getProjectCustomizationVersion(project);
      const res = await api.saveCustomerProject(
        project.id,
        {
          title: updatedTitle,
          config: sanitized,
          clearCustomizationPassword: options?.clearCustomizationPassword,
          clearSiteLockPassword: options?.clearSiteLockPassword,
          expectedVersion,
        },
        customizationToken
      );
      if (res.customizationToken) {
        setCustomizationToken(res.customizationToken);
        setIsCustomizationUnlocked(true);
      } else if (options?.clearCustomizationPassword) {
        setCustomizationToken(null);
        setIsCustomizationUnlocked(true);
      }
      setProject({
        ...res.project,
        config: hydrateSurpriseConfig(res.project.config),
      });
      const incomingPassphrase = (sanitized.siteLockPassword || '').trim();
      let syncedToCloud = false;
      let nextCloudStatus: CloudSyncStatus = 'local_only';

      const mediaWarnings = getMediaDurabilityWarnings(sanitized);
      if (firebaseUser?.emailVerified) {
        try {
          const syncRes = await syncProjectToFirestore(
            { ...res.project, config: sanitized },
            {
              siteLockPassphrase: incomingPassphrase || undefined,
              clearSiteLock: options?.clearSiteLockPassword || !sanitized.siteLockEnabled,
            }
          );
          if (syncRes.synced) {
            syncedToCloud = true;
            nextCloudStatus = 'synced';
            if (syncRes.needsPassphraseForUpdate && sanitized.siteLockEnabled) {
              setSaveNotice(
                'Changes synced to cloud. Re-enter your 12+ character Site Lock passphrase and save again to update the encrypted recipient link.'
              );
            } else if (mediaWarnings.length > 0) {
              setSaveNotice(mediaWarnings[0]);
            }
          } else {
            nextCloudStatus =
              syncRes.reason === 'unverified' || syncRes.reason === 'unauthenticated'
                ? 'local_only'
                : 'failed';
            setSaveNotice(
              'Saved to your studio, but direct cloud backup did not complete. Tap Retry Cloud Sync.'
            );
          }
        } catch (syncErr: any) {
          nextCloudStatus = 'failed';
          setSaveNotice(
            `Saved to studio only — cloud sync failed (${syncErr?.message || 'network or permission error'}). Tap Retry Cloud Sync.`
          );
        }
      } else {
        nextCloudStatus = 'local_only';
        setSaveNotice(
          mediaWarnings.length > 0
            ? `${mediaWarnings[0]} Also link & verify your email or Google account in your dashboard for permanent cloud sync.`
            : 'Saved to LoveWish studio only. Link & verify your email or Google account in your dashboard for permanent cloud sync.'
        );
      }

      setCloudStatus(nextCloudStatus);
      return {
        success: true,
        cloudSynced: syncedToCloud,
        cloudStatus: nextCloudStatus,
        ...(nextCloudStatus === 'failed'
          ? { message: 'Saved locally, but cloud sync failed. Please retry cloud sync.' }
          : mediaWarnings.length > 0
          ? { message: mediaWarnings[0] }
          : {}),
      };
    } catch (err: any) {
      if (err?.status === 403 && String(err?.message || '').toLowerCase().includes('unlock customization')) {
        setIsCustomizationUnlocked(false);
        setCustomizationToken(null);
      }
      setCloudStatus('failed');
      return {
        success: false,
        cloudSynced: false,
        cloudStatus: 'failed',
        message: err?.message || 'Failed to save changes to cloud.',
      };
    }
  };

  const handleLockCustomization = async () => {
    setCustomizationToken(null);
    setIsCustomizationUnlocked(false);
    if (project) {
      await api.lockProjectCustomization(project.id).catch(() => {});
    }
  };

  const handleUpdateCoupons = async (coupons: LoveCoupon[]) => {
    if (!project) return;
    const nextConfig = { ...project.config, coupons };
    setProject({ ...project, config: nextConfig });
    const res = await handleSaveCloud(nextConfig);
    if (!res.success) {
      setSaveNotice(res.message || 'Could not save coupon update to cloud.');
    }
  };

  const handleSaveWish = async (wish: string) => {
    if (!project) return;
    const todayStr = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const history = project.config.savedWishesHistory || project.config.sealedWishesHistory || [];
    const entry = { id: Date.now().toString(), wish, date: todayStr };
    const nextConfig: SurpriseConfig = {
      ...project.config,
      sealedWish: wish,
      sealedWishDate: todayStr,
      savedWishesHistory: [entry, ...history],
      sealedWishesHistory: [entry, ...history],
    };
    setProject({ ...project, config: nextConfig });
    const res = await handleSaveCloud(nextConfig);
    if (!res.success) {
      setSaveNotice(res.message || 'Could not save your wish to cloud.');
    }
  };

  const handleSavePhotoBoothStrip = async (strip: {
    id: string;
    url: string;
    caption: string;
    createdAt: string;
  }) => {
    if (!project) return;
    let persistedUrl = strip.url;
    if (import.meta.env.VITE_ENABLE_FIREBASE_STORAGE === 'true') {
      try {
        const uploaded = await uploadMediaToCloudStorage(
          strip.url,
          `photobooth_${Date.now()}.png`,
          'image/png'
        );
        if (uploaded?.url && !uploaded.url.startsWith('blob:')) {
          persistedUrl = uploaded.url;
        }
      } catch {
        // Keep original data URL fallback for sanitizer if upload failed
      }
    }
    const savedStrip = { ...strip, url: persistedUrl };
    const existingStrips = project.config.experience?.photoBoothStrips || [];
    const nextConfig: SurpriseConfig = {
      ...project.config,
      experience: {
        ...(project.config.experience || {}),
        photoBoothStrips: [savedStrip, ...existingStrips].slice(0, 12),
      },
    };
    setProject({ ...project, config: nextConfig });
    const res = await handleSaveCloud(nextConfig);
    if (!res.success) {
      setSaveNotice(res.message || 'Could not save photo booth strip to cloud.');
    }
  };

  if (loading || sessionLoading) {
    return (
      <div className="min-h-screen bg-[#FFFDFB] flex items-center justify-center p-6 font-sans-clean">
        <div className="text-sm text-stone-600">Loading your LoveWish Customization Studio...</div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="min-h-screen bg-[#FFFDFB] flex items-center justify-center p-6 text-center font-sans-clean">
        <div className="max-w-md w-full bg-white rounded-2xl border border-stone-200 p-8 space-y-4 shadow-sm">
          <h2 className="font-serif-romantic text-2xl font-bold text-stone-950">
            {error && /access denied|pending|rejected|cancelled|inactive|linked/i.test(error)
              ? 'Studio Access Locked'
              : 'Unable to Open Studio'}
          </h2>
          <p className="text-sm text-stone-600">{error || 'Project not found.'}</p>
          <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
            <button
              type="button"
              onClick={loadProject}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-sm font-semibold cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Try Again</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/dashboard')}
              className="px-5 py-2.5 min-h-[44px] rounded-xl border border-stone-200 text-stone-700 hover:bg-stone-50 text-sm font-semibold cursor-pointer"
            >
              Back to My Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {(saveNotice || cloudStatus === 'failed' || cloudStatus === 'pending') && (
        <div
          className={`fixed bottom-4 right-4 z-50 max-w-sm px-4 py-3 rounded-xl text-white text-xs font-semibold shadow-lg flex flex-col gap-2 ${
            cloudStatus === 'failed'
              ? 'bg-rose-800'
              : cloudStatus === 'local_only'
              ? 'bg-amber-800'
              : cloudStatus === 'pending'
              ? 'bg-sky-800'
              : 'bg-stone-900'
          }`}
        >
          <span>
            {cloudStatus === 'pending'
              ? 'Syncing changes to cloud...'
              : saveNotice || 'Cloud sync failed. Please retry.'}
          </span>
          <div className="flex items-center justify-end gap-3">
            {cloudStatus === 'failed' && (
              <button
                type="button"
                disabled={retryingCloud}
                onClick={handleRetryCloudSync}
                className="px-2.5 py-1 rounded-lg bg-white text-rose-900 hover:bg-rose-50 disabled:opacity-60 cursor-pointer shrink-0"
              >
                {retryingCloud ? 'Retrying...' : 'Retry Cloud Sync'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setSaveNotice(null)}
              className="underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <SurpriseExperienceViewer
        config={project.config}
        readOnlyRecipient={false}
        shareId={project.shareId}
        onUpdateCoupons={handleUpdateCoupons}
        onSaveWish={handleSaveWish}
        onSavePhotoBoothStrip={handleSavePhotoBoothStrip}
        onOpenCustomizer={() => setIsCustomizerOpen(true)}
        onBackToStudio={() => navigateTo('/dashboard')}
        topBannerLabel={`Studio Preview • ${project.title} (/s/${project.shareId})`}
      />

      {isCustomizerOpen && (
        <Suspense fallback={null}>
          <CustomizerModal
            config={project.config}
            isOpen={isCustomizerOpen}
            onClose={() => setIsCustomizerOpen(false)}
            onSave={(newCfg) => setProject({ ...project, config: hydrateSurpriseConfig(newCfg) })}
            ownerAuthenticated={isCustomizationUnlocked && !project.hasCustomizationPassword}
            projectId={project.id}
            hasCustomizationPassword={Boolean(project.hasCustomizationPassword)}
            hasSiteLockPassword={Boolean(project.hasSiteLockPassword)}
            projectShareId={project.shareId}
            onCustomizationUnlocked={(token) => {
              setCustomizationToken(token);
              setIsCustomizationUnlocked(true);
            }}
            onLockCustomization={handleLockCustomization}
            onSaveAsync={handleSaveCloud}
          />
        </Suspense>
      )}
    </>
  );
}
