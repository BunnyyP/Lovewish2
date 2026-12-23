import { ArrowLeft, FileText, Mail, ShieldCheck } from 'lucide-react';
import { PublicNavbar } from '../components/PublicNavbar';
import { usePlatform } from '../context/PlatformContext';
import { navigateTo } from '../utils/router';

interface LegalPageProps {
  mode: 'privacy' | 'terms';
}

export function LegalPage({ mode }: LegalPageProps) {
  const { settings } = usePlatform();
  const brandName = settings?.brandName || 'Lovewish';
  const supportEmail = settings?.supportEmail || 'support@lovewish.in';
  const isPrivacy = mode === 'privacy';

  return (
    <div className="min-h-screen bg-[#FCF7F4] text-[#261119] font-dm-sans antialiased">
      <PublicNavbar />

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
        <button
          type="button"
          onClick={() => navigateTo('/')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 hover:text-rose-800 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Home</span>
        </button>

        <header className="space-y-3 border-b border-rose-200/80 pb-6">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-rose-800">
            {isPrivacy ? <ShieldCheck className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
            <span>{isPrivacy ? 'Privacy & Data Protection' : 'Terms & Conditions'}</span>
          </div>
          <h1 className="font-fraunces text-3xl sm:text-4xl font-bold text-[#2B0D18]">
            {isPrivacy ? `${brandName} Privacy Policy` : `${brandName} Terms of Service`}
          </h1>
          <p className="text-sm text-[#5C444D]">
            Last updated: December 2026
          </p>
        </header>

        {isPrivacy ? (
          <div className="space-y-6 text-sm leading-relaxed text-[#3D252E]">
            <section className="space-y-2">
              <h2 className="font-fraunces text-xl font-bold text-[#2B0D18]">1. Information We Collect</h2>
              <p>
                We collect only what is needed to fulfill and host your personalized digital surprise:
                your name, mobile number, optional email address, your recipient&apos;s name, occasion
                date, optional relationship note, UPI transaction reference (UTR) and payment
                screenshot for order verification, and any photos, audio, video, or messages you
                choose to upload into your Surprise Studio.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-fraunces text-xl font-bold text-[#2B0D18]">2. How We Use Your Information</h2>
              <p>
                Your details are used strictly to verify UPI payments manually, activate your private
                customer dashboard, render your personalized surprise link, and provide customer
                support. We do not sell, rent, or trade your personal information or uploaded memories
                to advertisers or data brokers.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-fraunces text-xl font-bold text-[#2B0D18]">3. Private Surprise Links &amp; Access</h2>
              <p>
                Each published surprise uses a unique private sharing link (<code>/s/...</code>) that
                is marked non-indexable for search engines. You may optionally enable a passcode lock
                or regenerate your share link at any time from your dashboard. Payment proof screenshots
                and customer account records are protected behind authentication.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-fraunces text-xl font-bold text-[#2B0D18]">4. Storage, Sessions &amp; Third-Party Services</h2>
              <p>
                Sign-in sessions use secure HTTP-only cookies and in-memory tokens. Short-lived browser
                storage is used only for draft recovery, checkout session continuity, and unlocked
                surprise state. {brandName} uses Google Firebase (Authentication and Firestore) for
                cloud sync, Google Fonts for typography, and optional YouTube or Google Drive embeds
                only when you explicitly add a video or music link.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-fraunces text-xl font-bold text-[#2B0D18]">5. Your Choices &amp; Deletion Requests</h2>
              <p>
                You can update your profile, pause your sharing link, or delete uploaded media files
                from your dashboard at any time. To request full deletion or export of your account,
                order records, or payment proof, email us at{' '}
                <a href={`mailto:${supportEmail}`} className="text-rose-800 underline font-medium">
                  {supportEmail}
                </a>.
              </p>
            </section>
          </div>
        ) : (
          <div className="space-y-6 text-sm leading-relaxed text-[#3D252E]">
            <section className="space-y-2">
              <h2 className="font-fraunces text-xl font-bold text-[#2B0D18]">1. Service Overview</h2>
              <p>
                {brandName} provides personalized, interactive digital surprise websites for Birthdays,
                Valentine&apos;s Day, Marriage Anniversaries, and Proposals. Hosting validity and media
                limits follow the package selected at checkout.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-fraunces text-xl font-bold text-[#2B0D18]">2. Orders &amp; UPI Payment Verification</h2>
              <p>
                All orders are priced in INR as shown at checkout. Customer accounts and Surprise Studio
                access are activated only after manual verification of the submitted UPI transaction
                reference (UTR) or payment screenshot. If a payment cannot be verified or is rejected,
                access remains pending until resolved with support.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-fraunces text-xl font-bold text-[#2B0D18]">3. Refunds &amp; Cancellations</h2>
              <p>
                Because digital surprise studios are provisioned immediately upon verification, orders
                that have been approved and customized are generally non-refundable. Duplicate payments
                or unverified orders may be reviewed for refund or adjustment by contacting support.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-fraunces text-xl font-bold text-[#2B0D18]">4. Acceptable Content &amp; Responsibility</h2>
              <p>
                You are responsible for ensuring you have the right to upload and share any photos,
                videos, music, or messages added to your surprise. Unlawful, abusive, harassing,
                infringing, or non-consensual content is strictly prohibited and may result in immediate
                link deactivation without refund.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-fraunces text-xl font-bold text-[#2B0D18]">5. Contact &amp; Support</h2>
              <p>
                For questions about these terms, order verification, or content removal requests,
                please reach out to{' '}
                <a href={`mailto:${supportEmail}`} className="text-rose-800 underline font-medium">
                  {supportEmail}
                </a>.
              </p>
            </section>
          </div>
        )}

        <div className="rounded-2xl border border-rose-200/80 bg-white p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-sm text-[#3D252E]">
            <Mail className="w-4 h-4 text-rose-700 shrink-0" />
            <span>Questions? Contact {supportEmail}</span>
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold">
            <button
              type="button"
              onClick={() => navigateTo(isPrivacy ? '/terms' : '/privacy')}
              className="text-rose-800 hover:underline cursor-pointer"
            >
              {isPrivacy ? 'Read Terms of Service' : 'Read Privacy Policy'}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
