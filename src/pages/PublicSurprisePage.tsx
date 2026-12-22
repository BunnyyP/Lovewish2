import { useCallback, useEffect, useState } from 'react';
import { Heart, Lock, RefreshCw } from 'lucide-react';
import { api, ApiError } from '../services/apiClient';
import {
  fetchPublicShareFromFirestore,
  pickFresherProject,
} from '../services/firestoreService';
import {
  CanonicalOccasionSlug,
  EncryptedSurprisePayload,
  LoveCoupon,
  SurpriseConfig,
  SurpriseProject,
} from '../types';
import { SurpriseExperienceViewer } from '../components/SurpriseExperienceViewer';
import { getDemoConfigForOccasion } from '../utils/storage';
import { buildEternalLoveLetterDemoConfig } from '../components/eternal-love-letter/loveLetterHelpers';
import { hydrateSurpriseConfig } from '../utils/defaultAssets';
import { isCanonicalOccasionSlug } from '../utils/catalogLock';
import { getHistoryState, navigateTo } from '../utils/router';
import { stopAllThemeAudio } from '../utils/audio';

interface PublicSurprisePageProps {
  shareId?: string;
  demoSlug?: string;
}

function normalizeDemoSlug(rawSlug: string): CanonicalOccasionSlug {
  if (rawSlug === 'eternal-love-letter') return 'valentine';
  if (rawSlug === 'celebration-experience') return 'birthday';
  if (rawSlug === 'our-forever-story') return 'marriage-anniversary';
  if (rawSlug === 'the-big-question') return 'proposal';
  if (isCanonicalOccasionSlug(rawSlug)) return rawSlug;
  return 'birthday';
}

export function PublicSurprisePage({ shareId, demoSlug }: PublicSurprisePageProps) {
  const [project, setProject] = useState<SurpriseProject | null>(null);
  const [serverLocked, setServerLocked] = useState<boolean>(false);
  const [hasSiteLockPassword, setHasSiteLockPassword] = useState<boolean>(false);
  const [encryptedPayload, setEncryptedPayload] = useState<EncryptedSurprisePayload | undefined>(
    undefined
  );
  const [unlockToken, setUnlockToken] = useState<string | null>(null);
  const [demoConfig, setDemoConfig] = useState<SurpriseConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [errorStatus, setErrorStatus] = useState<number | null>(null);

  const loadSurprise = useCallback(() => {
    setLoading(true);
    setError(null);
    setErrorStatus(null);
    setServerLocked(false);
    setHasSiteLockPassword(false);
    setEncryptedPayload(undefined);
    setUnlockToken(null);

    if (demoSlug) {
      const canonical = normalizeDemoSlug(demoSlug);
      const cfg =
        canonical === 'valentine'
          ? buildEternalLoveLetterDemoConfig()
          : getDemoConfigForOccasion(canonical);
      setDemoConfig({
        ...hydrateSurpriseConfig(cfg),
        siteLockEnabled: false,
      });
      setLoading(false);
      return () => {};
    }

    if (!shareId) {
      setError('This surprise link is incomplete or missing its share code.');
      setErrorStatus(404);
      setLoading(false);
      return () => {};
    }

    let cancelled = false;
    Promise.allSettled([
      api.getPublicSurprise(shareId),
      fetchPublicShareFromFirestore(shareId),
    ])
      .then(([serverRes, fsRes]) => {
        if (cancelled) return;

        // Respect explicit server 403 (Admin/Customer paused or deactivated the link)
        if (
          serverRes.status === 'rejected' &&
          serverRes.reason instanceof ApiError &&
          serverRes.reason.status === 403
        ) {
          setErrorStatus(403);
          setError(
            serverRes.reason.message ||
              'This surprise link is currently deactivated or awaiting activation.'
          );
          return;
        }

        const fsShare =
          fsRes.status === 'fulfilled' &&
          fsRes.value &&
          fsRes.value.project.isPublic &&
          fsRes.value.project.isActive
            ? fsRes.value
            : null;

        if (serverRes.status === 'fulfilled') {
          const payload = serverRes.value;
          const isLocked = Boolean(payload.locked);
          const lockRequired = Boolean(payload.siteLockRequired ?? payload.project.config?.siteLockEnabled);
          const lockHasPw = Boolean(payload.hasSiteLockPassword);
          const fsLockedPayload = fsShare?.siteLockEnabled ? fsShare.lockedPayload : undefined;
          setServerLocked(isLocked);
          setHasSiteLockPassword(lockHasPw || Boolean(fsLockedPayload));
          setEncryptedPayload(fsLockedPayload);

          if (isLocked) {
            // Never allow client-side Firestore reads to bypass a locked surprise.
            setProject({
              ...payload.project,
              config: {
                ...hydrateSurpriseConfig(payload.project.config),
                siteLockEnabled: true,
              },
            });
            return;
          }

          const chosen = pickFresherProject(payload.project, fsShare?.project || null) || payload.project;
          // Respect lock flag if Firestore doc has siteLockEnabled toggled on
          if (!lockRequired && chosen === fsShare?.project && fsShare.siteLockEnabled) {
            setServerLocked(true);
            setHasSiteLockPassword(Boolean(fsLockedPayload));
            setEncryptedPayload(fsLockedPayload);
            setProject({
              ...payload.project,
              config: {
                ...hydrateSurpriseConfig(payload.project.config),
                siteLockEnabled: true,
              },
            });
            return;
          }
          setProject({
            ...chosen,
            config: {
              ...hydrateSurpriseConfig(chosen.config),
              siteLockEnabled: lockRequired,
            },
          });
          return;
        }

        if (fsShare) {
          if (fsShare.siteLockEnabled) {
            setServerLocked(true);
            setHasSiteLockPassword(Boolean(fsShare.lockedPayload));
            setEncryptedPayload(fsShare.lockedPayload);
            setProject({
              ...fsShare.project,
              config: {
                ...hydrateSurpriseConfig(fsShare.project.config),
                siteLockEnabled: true,
              },
            });
            return;
          }
          setServerLocked(false);
          setHasSiteLockPassword(false);
          setEncryptedPayload(undefined);
          setProject({
            ...fsShare.project,
            config: {
              ...hydrateSurpriseConfig(fsShare.project.config),
              siteLockEnabled: false,
            },
          });
          return;
        }

        const errReason = serverRes.status === 'rejected' ? serverRes.reason : null;
        setErrorStatus(errReason instanceof ApiError ? errReason.status : null);
        setError(
          errReason?.message ||
            'This surprise link is unavailable or has been paused by its creator.'
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [shareId, demoSlug]);

  useEffect(() => {
    return loadSurprise();
  }, [loadSurprise]);

  const [interactionError, setInteractionError] = useState<string | null>(null);
  const [interactionBusy, setInteractionBusy] = useState(false);

  const handleRecipientCoupons = (updatedCoupons: LoveCoupon[]) => {
    if (demoSlug && demoConfig) {
      setDemoConfig({ ...demoConfig, coupons: updatedCoupons });
      return;
    }
    if (!project || !shareId || interactionBusy) return;
    const prevCoupons = project.config.coupons;
    const redeemedCouponIds = updatedCoupons.filter((c) => c.redeemed).map((c) => c.id);
    setInteractionError(null);
    setInteractionBusy(true);
    setProject({
      ...project,
      config: { ...project.config, coupons: updatedCoupons },
    });
    api
      .interactPublicSurprise(shareId, { redeemedCouponIds }, unlockToken)
      .catch((err: any) => {
        setProject((curr) =>
          curr ? { ...curr, config: { ...curr.config, coupons: prevCoupons } } : curr
        );
        setInteractionError(err?.message || 'Unable to save coupon redemption. Please try again.');
      })
      .finally(() => setInteractionBusy(false));
  };

  const handleRecipientWish = (wish: string) => {
    const trimmed = wish.trim();
    if (!trimmed) return;
    const todayStr = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    if (demoSlug && demoConfig) {
      const prevHistory = demoConfig.savedWishesHistory || demoConfig.sealedWishesHistory || [];
      const entry = { id: Date.now().toString(), wish: trimmed, date: todayStr };
      setDemoConfig({
        ...demoConfig,
        sealedWish: trimmed,
        sealedWishDate: todayStr,
        savedWishesHistory: [entry, ...prevHistory],
        sealedWishesHistory: [entry, ...prevHistory],
      });
      return;
    }

    if (!project || !shareId || interactionBusy) return;
    const prevConfig = project.config;
    const prevHistory = project.config.savedWishesHistory || project.config.sealedWishesHistory || [];
    const entry = { id: Date.now().toString(), wish: trimmed, date: todayStr };
    setInteractionError(null);
    setInteractionBusy(true);
    setProject({
      ...project,
      config: {
        ...project.config,
        sealedWish: trimmed,
        sealedWishDate: todayStr,
        savedWishesHistory: [entry, ...prevHistory],
        sealedWishesHistory: [entry, ...prevHistory],
      },
    });
    api
      .interactPublicSurprise(
        shareId,
        {
          sealedWish: trimmed,
          sealedWishDate: todayStr,
        },
        unlockToken
      )
      .catch((err: any) => {
        setProject((curr) => (curr ? { ...curr, config: prevConfig } : curr));
        setInteractionError(err?.message || 'Unable to seal your wish right now. Please try again.');
      })
      .finally(() => setInteractionBusy(false));
  };

  const handleProposalAnswer = (answer: 'yes' | 'thinking') => {
    const answeredAt = new Date().toISOString();
    if (demoSlug && demoConfig) {
      setDemoConfig({
        ...demoConfig,
        experience: {
          ...(demoConfig.experience || {}),
          proposalAnswered: answer,
          proposalAnsweredAt: answeredAt,
        },
      });
      return;
    }
    if (!project || !shareId || interactionBusy) return;
    const prevConfig = project.config;
    setInteractionError(null);
    setInteractionBusy(true);
    setProject({
      ...project,
      config: {
        ...project.config,
        experience: {
          ...(project.config.experience || {}),
          proposalAnswered: answer,
          proposalAnsweredAt: answeredAt,
        },
      },
    });
    api
      .interactPublicSurprise(shareId, { proposalAnswered: answer }, unlockToken)
      .catch((err: any) => {
        setProject((curr) => (curr ? { ...curr, config: prevConfig } : curr));
        setInteractionError(err?.message || 'Unable to save your response. Please try again.');
      })
      .finally(() => setInteractionBusy(false));
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FFFDFB] flex flex-col items-center justify-center p-6 text-center font-sans-clean space-y-3">
        <Heart className="w-8 h-8 text-rose-600 animate-pulse fill-rose-600" />
        <p className="text-sm text-stone-600 font-medium">Unwrapping your LoveWish surprise...</p>
      </div>
    );
  }

  if (demoSlug && demoConfig) {
    const canonicalDemoSlug = normalizeDemoSlug(demoSlug);
    return (
      <SurpriseExperienceViewer
        config={demoConfig}
        readOnlyRecipient={true}
        onUpdateCoupons={handleRecipientCoupons}
        onSaveWish={handleRecipientWish}
        onAnswerProposal={handleProposalAnswer}
        onBackToStudio={() => {
          stopAllThemeAudio();
          const st = getHistoryState();
          const origin =
            typeof st.lovewishReturnTo === 'string' && st.lovewishReturnTo.startsWith('/')
              ? st.lovewishReturnTo
              : typeof st.lovewishFrom === 'string' &&
                  st.lovewishFrom.startsWith('/') &&
                  !st.lovewishFrom.startsWith('/demo/')
                ? st.lovewishFrom
                : '/';
          navigateTo(origin);
        }}
        backButtonLabel="Back to Home"
        onOrderDemo={() => navigateTo(`/order?category=${encodeURIComponent(canonicalDemoSlug)}`)}
        topBannerLabel={`Preview Only · ${demoConfig.occasionTitle}`}
      />
    );
  }

  if (error || !project) {
    const canRetry = Boolean(shareId) && errorStatus !== 403 && errorStatus !== 404;
    return (
      <div className="min-h-screen bg-[#FFFDFB] flex items-center justify-center p-6 text-center font-sans-clean">
        <div className="max-w-md w-full bg-white rounded-2xl border border-stone-200 p-8 space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="font-serif-romantic text-2xl font-bold text-stone-950">
            Surprise Link Unavailable
          </h1>
          <p className="text-sm text-stone-600 leading-relaxed">
            {error || 'We could not find a surprise for this link.'}
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-1">
            {canRetry && (
              <button
                type="button"
                onClick={loadSurprise}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-sm font-semibold cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Try Again</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigateTo('/')}
              className={`px-5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold cursor-pointer ${
                canRetry
                  ? 'border border-stone-200 text-stone-700 hover:bg-stone-50'
                  : 'bg-rose-700 hover:bg-rose-600 text-white'
              }`}
            >
              Visit LoveWish
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {interactionError && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 max-w-md w-[calc(100%-2rem)] px-4 py-3 rounded-xl bg-rose-900 text-white text-xs font-medium shadow-xl flex items-center justify-between gap-3">
          <span>{interactionError}</span>
          <button
            type="button"
            onClick={() => setInteractionError(null)}
            className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}
      <SurpriseExperienceViewer
        config={project.config}
        readOnlyRecipient={true}
        shareId={project.shareId}
        serverLocked={serverLocked}
        hasSiteLockPassword={hasSiteLockPassword}
        encryptedPayload={encryptedPayload}
        onRecipientUnlock={(result) => {
          if (result?.unlockToken) {
            setUnlockToken(result.unlockToken);
          }
          if (result?.decryptedConfig) {
            setProject((curr) =>
              curr
                ? {
                    ...curr,
                    config: hydrateSurpriseConfig(result.decryptedConfig!),
                  }
                : curr
            );
          } else if (result?.project) {
            setProject({
              ...result.project,
              config: hydrateSurpriseConfig(result.project.config),
            });
          }
          setServerLocked(false);
        }}
        onUpdateCoupons={handleRecipientCoupons}
        onSaveWish={handleRecipientWish}
        onAnswerProposal={handleProposalAnswer}
      />
    </>
  );
}
