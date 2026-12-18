import { useEffect, useState } from 'react';
import { Heart, Lock } from 'lucide-react';
import { api, ApiError } from '../services/apiClient';
import {
  fetchPublicShareFromFirestore,
  pickFresherProject,
} from '../services/firestoreService';
import {
  CanonicalOccasionSlug,
  LoveCoupon,
  SurpriseConfig,
  SurpriseProject,
} from '../types';
import { SurpriseExperienceViewer } from '../components/SurpriseExperienceViewer';
import { getDemoConfigForOccasion } from '../utils/storage';
import { buildEternalLoveLetterDemoConfig } from '../components/eternal-love-letter/loveLetterHelpers';
import { hydrateSurpriseConfig } from '../utils/defaultAssets';
import { isCanonicalOccasionSlug } from '../utils/catalogLock';
import { navigateTo } from '../utils/router';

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
  const [firestorePasswordHash, setFirestorePasswordHash] = useState<string>('');
  const [demoConfig, setDemoConfig] = useState<SurpriseConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    setFirestorePasswordHash('');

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
      return;
    }

    if (shareId) {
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
            setError(
              serverRes.reason.message ||
                'This surprise link is currently deactivated or awaiting activation.'
            );
            return;
          }

          const serverProj =
            serverRes.status === 'fulfilled' ? serverRes.value.project : null;
          const fsShare =
            fsRes.status === 'fulfilled' &&
            fsRes.value &&
            fsRes.value.project.isPublic &&
            fsRes.value.project.isActive
              ? fsRes.value
              : null;

          const chosen = pickFresherProject(serverProj, fsShare?.project || null);
          if (chosen) {
            const serverHash =
              serverRes.status === 'fulfilled'
                ? serverRes.value.siteLockPasswordHash || ''
                : '';
            const fsHash = fsShare?.siteLockPasswordHash || '';
            const passwordHash =
              chosen === fsShare?.project
                ? fsHash || serverHash
                : serverHash || fsHash;
            setFirestorePasswordHash(chosen.config?.siteLockEnabled ? passwordHash : '');
            setProject({
              ...chosen,
              config: hydrateSurpriseConfig(chosen.config),
            });
            return;
          }

          const errMessage =
            serverRes.status === 'rejected'
              ? serverRes.reason?.message
              : undefined;
          setError(
            errMessage ||
              'This surprise link is unavailable or has been paused by its creator.'
          );
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });

      return () => {
        cancelled = true;
      };
    }
  }, [shareId, demoSlug]);

  const handleRecipientCoupons = (updatedCoupons: LoveCoupon[]) => {
    if (demoSlug && demoConfig) {
      setDemoConfig({ ...demoConfig, coupons: updatedCoupons });
      return;
    }
    if (!project || !shareId) return;
    const redeemedCouponIds = updatedCoupons.filter((c) => c.redeemed).map((c) => c.id);
    setProject({
      ...project,
      config: { ...project.config, coupons: updatedCoupons },
    });
    api.interactPublicSurprise(shareId, { redeemedCouponIds }).catch(() => {});
  };

  const handleRecipientWish = (wish: string) => {
    const todayStr = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    if (demoSlug && demoConfig) {
      const prevHistory = demoConfig.savedWishesHistory || demoConfig.sealedWishesHistory || [];
      const entry = { id: Date.now().toString(), wish, date: todayStr };
      setDemoConfig({
        ...demoConfig,
        sealedWish: wish,
        sealedWishDate: todayStr,
        savedWishesHistory: [entry, ...prevHistory],
        sealedWishesHistory: [entry, ...prevHistory],
      });
      return;
    }

    if (!project || !shareId) return;
    const prevHistory = project.config.savedWishesHistory || project.config.sealedWishesHistory || [];
    const entry = { id: Date.now().toString(), wish, date: todayStr };
    setProject({
      ...project,
      config: {
        ...project.config,
        sealedWish: wish,
        sealedWishDate: todayStr,
        savedWishesHistory: [entry, ...prevHistory],
        sealedWishesHistory: [entry, ...prevHistory],
      },
    });
    api
      .interactPublicSurprise(shareId, {
        sealedWish: wish,
        sealedWishDate: todayStr,
      })
      .catch(() => {});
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
    if (!project || !shareId) return;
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
      .interactPublicSurprise(shareId, { proposalAnswered: answer })
      .catch(() => {});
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
        onBackToStudio={() => navigateTo('/')}
        backButtonLabel="Back to Home"
        onOrderDemo={() => navigateTo(`/order?category=${encodeURIComponent(canonicalDemoSlug)}`)}
        topBannerLabel={`Preview Only (${demoConfig.occasionTitle}) — Order to customize & get your private share link`}
      />
    );
  }

  if (error || !project) {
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
          <button
            type="button"
            onClick={() => navigateTo('/')}
            className="px-5 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-sm font-semibold cursor-pointer"
          >
            Visit LoveWish
          </button>
        </div>
      </div>
    );
  }

  return (
    <SurpriseExperienceViewer
      config={project.config}
      readOnlyRecipient={true}
      shareId={project.shareId}
      siteLockPasswordHash={firestorePasswordHash}
      onUpdateCoupons={handleRecipientCoupons}
      onSaveWish={handleRecipientWish}
      onAnswerProposal={handleProposalAnswer}
    />
  );
}
