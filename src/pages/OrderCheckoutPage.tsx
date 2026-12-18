import { FormEvent, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Heart, ShieldCheck, Calendar } from 'lucide-react';
import { PublicNavbar } from '../components/PublicNavbar';
import { CategoryIcon } from '../components/CategoryIcon';
import { usePlatform } from '../context/PlatformContext';
import { api } from '../services/apiClient';
import { getCanonicalSpec } from '../utils/catalogLock';
import { navigateTo, useAppRoute } from '../utils/router';

export function OrderCheckoutPage() {
  const { categories, packages, bootstrapLoading } = usePlatform();
  const { query } = useAppRoute();

  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [partnerName, setPartnerName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [packageId, setPackageId] = useState('');
  const [occasionDate, setOccasionDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [relationshipNote, setRelationshipNote] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const qCat = query.get('category');
    const qPkg = query.get('package');
    if (qCat && categories.some((c) => c.id === qCat || c.slug === qCat)) {
      const matched = categories.find((c) => c.id === qCat || c.slug === qCat);
      if (matched) setCategoryId(matched.id);
    } else if (!categoryId && categories.length > 0) {
      setCategoryId(categories[0].id);
    }

    if (qPkg && packages.some((p) => p.id === qPkg)) {
      setPackageId(qPkg);
    } else if (!packageId && packages.length > 0) {
      const popular = packages.find((p) => p.isPopular) || packages[0];
      setPackageId(popular.id);
    }
  }, [categories, packages, query, categoryId, packageId]);

  const selectedCategory = categories.find((c) => c.id === categoryId) || categories[0];
  const selectedPackage = packages.find((p) => p.id === packageId) || packages[0];
  const selectedSpec = selectedCategory ? getCanonicalSpec(selectedCategory.slug) : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!customerName.trim() || !customerMobile.trim() || !partnerName.trim()) {
      setError('Please enter your name, mobile number, and your partner’s name.');
      return;
    }
    if (!selectedCategory || !selectedPackage) {
      setError('Please choose an occasion category and package.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createOrder({
        customerName: customerName.trim(),
        customerMobile: customerMobile.trim(),
        customerEmail: customerEmail.trim() || undefined,
        partnerName: partnerName.trim(),
        categoryId: selectedCategory.id,
        packageId: selectedPackage.id,
        occasionDate,
        relationshipNote: relationshipNote.trim() || undefined,
      });

      if (typeof window !== 'undefined') {
        sessionStorage.setItem(`lovewish_order_token_${res.order.id}`, res.orderAccessToken);
      }

      navigateTo(
        `/pay/${encodeURIComponent(res.order.id)}?token=${encodeURIComponent(res.orderAccessToken)}`
      );
    } catch (err: any) {
      setError(err?.message || 'Unable to place order right now. Please check your details.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFDFB] text-stone-900 font-sans-clean">
      <PublicNavbar />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <button
          type="button"
          onClick={() => navigateTo('/')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-stone-950 mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to LoveWish</span>
        </button>

        <div className="mb-8">
          <h1 className="font-serif-romantic text-3xl sm:text-4xl font-bold text-stone-950">
            Create Your Personalized Surprise Order
          </h1>
          <p className="text-sm sm:text-base text-stone-600 mt-1.5">
            Select one of our four signature categories below. Next, complete payment via our verified UPI QR code to unlock your tailored customization studio.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Form Column */}
          <div className="lg:col-span-7 space-y-6 min-w-0">
            {/* Step 1: Occasion & Package */}
            <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 space-y-5">
              <h2 className="font-serif-romantic text-xl font-bold text-stone-950">
                1. Occasion & Package
              </h2>

              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600">
                  Surprise Category (Includes Exclusive Theme) *
                </label>
                {bootstrapLoading && categories.length === 0 ? (
                  <div className="h-24 rounded-xl bg-stone-100 animate-pulse" />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {categories.map((cat) => {
                      const active = selectedCategory?.id === cat.id;
                      const catSpec = getCanonicalSpec(cat.slug);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setCategoryId(cat.id)}
                          className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all flex items-center gap-3 ${
                            active
                              ? 'border-rose-700 bg-rose-50/60 ring-1 ring-rose-700'
                              : 'border-stone-200 hover:border-stone-300 bg-white'
                          }`}
                        >
                          <span className="w-8 h-8 rounded-lg bg-rose-50 flex items-center justify-center shrink-0">
                            <CategoryIcon icon={cat.icon} className="w-4 h-4 text-rose-700" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-stone-900 truncate">
                              {cat.name}
                            </div>
                            <div className="text-[11px] font-medium text-rose-700 truncate">
                              {catSpec.themeName}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-600">
                  Select Package *
                </label>
                <div className="space-y-2.5">
                  {packages.map((pkg) => {
                    const active = selectedPackage?.id === pkg.id;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => setPackageId(pkg.id)}
                        className={`w-full p-4 rounded-xl border text-left cursor-pointer transition-all flex items-center justify-between gap-4 min-w-0 ${
                          active
                            ? 'border-rose-700 bg-rose-50/60 ring-1 ring-rose-700'
                            : 'border-stone-200 hover:border-stone-300 bg-white'
                        }`}
                      >
                        <div className="space-y-0.5 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-sm text-stone-950">{pkg.name}</span>
                            {pkg.isPopular && (
                              <span className="text-[11px] font-semibold text-rose-700">
                                Recommended
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-stone-500">
                            {pkg.maxPhotos} photos · {pkg.maxVideos} videos · {pkg.validityDays} days active
                          </div>
                        </div>
                        <div className="font-serif-romantic text-xl font-bold text-stone-950 tabular-nums shrink-0">
                          ₹{pkg.price}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Step 2: Your & Partner Details */}
            <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 space-y-4">
              <h2 className="font-serif-romantic text-xl font-bold text-stone-950">
                2. Your & Partner Details
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Your Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  />
                </div>

                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Mobile Number (WhatsApp / Login) *
                  </label>
                  <input
                    type="tel"
                    required
                    value={customerMobile}
                    onChange={(e) => setCustomerMobile(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none tabular-nums"
                  />
                </div>

                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Partner's Name (Recipient) *
                  </label>
                  <input
                    type="text"
                    required
                    value={partnerName}
                    onChange={(e) => setPartnerName(e.target.value)}
                    placeholder="e.g. Ananya"
                    className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  />
                </div>

                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Email Address (Optional, helpful for recovery)
                  </label>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  />
                </div>

                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Occasion Date
                  </label>
                  <div className="relative min-w-0">
                    <Calendar className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="date"
                      value={occasionDate}
                      onChange={(e) => setOccasionDate(e.target.value)}
                      className="w-full min-w-0 max-w-full appearance-none pl-9 pr-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none bg-white"
                    />
                  </div>
                </div>

                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Relationship Details (Optional)
                  </label>
                  <input
                    type="text"
                    value={relationshipNote}
                    onChange={(e) => setRelationshipNote(e.target.value)}
                    placeholder="e.g. Wife, Girlfriend, Best Friend"
                    className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Order Summary */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 space-y-5 shadow-sm min-w-0">
            <div className="flex items-center gap-2.5 pb-4 border-b border-stone-100">
              <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
                <Heart className="w-4 h-4 fill-rose-700" />
              </div>
              <div className="min-w-0">
                <h3 className="font-serif-romantic text-lg font-bold text-stone-950">
                  Order Summary
                </h3>
                <p className="text-xs text-stone-500">Calculated directly from live catalog</p>
              </div>
            </div>

            {selectedCategory && selectedPackage && (
              <div className="space-y-3 text-sm">
                <div className="flex justify-between gap-2 min-w-0">
                  <span className="text-stone-500 shrink-0">Occasion</span>
                  <span className="font-semibold text-stone-900 text-right min-w-0 break-words">{selectedCategory.name}</span>
                </div>
                {selectedSpec && (
                  <div className="flex justify-between gap-2 min-w-0">
                    <span className="text-stone-500 shrink-0">Exclusive Theme</span>
                    <span className="font-semibold text-rose-700 text-right min-w-0 break-words">{selectedSpec.themeName}</span>
                  </div>
                )}
                <div className="flex justify-between gap-2 min-w-0">
                  <span className="text-stone-500 shrink-0">Package</span>
                  <span className="font-semibold text-stone-900 text-right min-w-0 break-words">{selectedPackage.name}</span>
                </div>
                <div className="flex justify-between gap-2 min-w-0">
                  <span className="text-stone-500 shrink-0">For Partner</span>
                  <span className="font-semibold text-stone-900 text-right min-w-0 break-words">
                    {partnerName.trim() || '—'}
                  </span>
                </div>

                <ul className="pt-3 border-t border-stone-100 space-y-2 text-xs text-stone-600">
                  {selectedPackage.features.map((f) => (
                    <li key={f} className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>

                <div className="pt-4 border-t border-stone-200 flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-semibold text-stone-900">Total Payable Amount</span>
                  <span className="font-serif-romantic text-3xl font-bold text-rose-700 tabular-nums">
                    ₹{selectedPackage.price}
                  </span>
                </div>
              </div>
            )}

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !selectedCategory || !selectedPackage}
              className="w-full min-h-[44px] py-3.5 rounded-xl bg-rose-700 hover:bg-rose-600 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
            >
              <span>{submitting ? 'Generating Order...' : 'Proceed to UPI Payment'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-2 text-xs text-stone-500 pt-1">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>
                Your personal dashboard credentials are activated only after Super Admin verifies your UPI payment.
              </span>
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}
