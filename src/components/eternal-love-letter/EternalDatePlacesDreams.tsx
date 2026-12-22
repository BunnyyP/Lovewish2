import { useState, useEffect, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  CalendarHeart,
  Check,
  Compass,
  Heart,
  Home,
  MapPin,
  Minus,
  Plane,
  Plus,
  RotateCcw,
  Sparkles,
  Star,
} from 'lucide-react';
import { FutureDreamItem, MemoryPlaceItem, SurpriseConfig } from '../../types';
import { sound } from '../../utils/audio';
import { MobileSlideDeck } from '../cinematic/MobileSlideDeck';

interface EternalDateCounterSectionProps {
  config: SurpriseConfig;
}

interface DurationBreakdown {
  years: number;
  months: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalDays: number;
  daysUntilNextAnniversary: number;
  nextAnniversaryNumber: number;
  anniversaryProgressPct: number;
}

function computeAccurateRelationshipDuration(startDateStr: string, now: Date): DurationBreakdown | null {
  const parts = startDateStr.split('-').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [y, m, d] = parts;
  const start = new Date(y, m - 1, d, 0, 0, 0, 0);
  if (Number.isNaN(start.getTime())) return null;

  // Guard against future start date
  if (now.getTime() < start.getTime()) {
    return {
      years: 0,
      months: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      totalDays: 0,
      daysUntilNextAnniversary: Math.ceil((start.getTime() - now.getTime()) / 86400000),
      nextAnniversaryNumber: 1,
      anniversaryProgressPct: 0,
    };
  }

  let years = now.getFullYear() - start.getFullYear();
  let months = now.getMonth() - start.getMonth();
  let days = now.getDate() - start.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonthLastDay = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
    days += prevMonthLastDay;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const totalDays = Math.floor((now.getTime() - start.getTime()) / 86400000);

  let nextAnniv = new Date(now.getFullYear(), start.getMonth(), start.getDate(), 0, 0, 0, 0);
  if (nextAnniv.getTime() <= now.getTime()) {
    nextAnniv = new Date(now.getFullYear() + 1, start.getMonth(), start.getDate(), 0, 0, 0, 0);
  }
  const prevAnniv = new Date(nextAnniv.getFullYear() - 1, start.getMonth(), start.getDate(), 0, 0, 0, 0);
  const daysUntilNextAnniversary = Math.max(
    0,
    Math.ceil((nextAnniv.getTime() - now.getTime()) / 86400000)
  );
  const yearSpan = Math.max(1, nextAnniv.getTime() - prevAnniv.getTime());
  const anniversaryProgressPct = Math.min(
    100,
    Math.max(0, Math.round(((now.getTime() - prevAnniv.getTime()) / yearSpan) * 100))
  );

  return {
    years: Math.max(0, years),
    months: Math.max(0, months),
    days: Math.max(0, days),
    hours: now.getHours(),
    minutes: now.getMinutes(),
    seconds: now.getSeconds(),
    totalDays,
    daysUntilNextAnniversary,
    nextAnniversaryNumber: Math.max(1, nextAnniv.getFullYear() - start.getFullYear()),
    anniversaryProgressPct,
  };
}

export function EternalDateCounterSection({ config }: EternalDateCounterSectionProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  if (!config.relationshipStartDate) return null;
  const stats = computeAccurateRelationshipDuration(config.relationshipStartDate, now);
  if (!stats) return null;

  const formattedStartDate = new Date(`${config.relationshipStartDate}T00:00:00`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const milestones = (config.experience?.timelineEvents || []).filter(
    (ev) => Boolean(ev.title?.trim()) || Boolean(ev.description?.trim())
  );

  return (
    <section id="ell-date" className="py-2 sm:py-5 px-3 sm:px-4">
      <div className="max-w-5xl mx-auto space-y-4 sm:space-y-6">
        <div className="text-center space-y-1">
          <div className="inline-flex items-center gap-2 text-[10.5px] sm:text-[11px] uppercase tracking-[0.24em] font-semibold text-[#881337]">
            <CalendarHeart className="w-3.5 h-3.5 text-[#B45309]" />
            <span>Our Date · Every Second Beside You</span>
          </div>
          <h2 className="font-cormorant text-2xl sm:text-4xl font-bold text-[#3E0D1D]">
            Loving You Since {formattedStartDate}
          </h2>
        </div>

        {/* Live Counter Card */}
        <div className="rounded-3xl bg-[#FFFDF9] border border-[#DFC9A6] shadow-[0_22px_55px_rgba(74,14,34,0.1)] p-4 sm:p-8 space-y-4 sm:space-y-6">
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 sm:gap-3">
            {[
              { label: 'Years', value: stats.years },
              { label: 'Months', value: stats.months },
              { label: 'Days', value: stats.days },
              { label: 'Hours', value: String(stats.hours).padStart(2, '0') },
              { label: 'Minutes', value: String(stats.minutes).padStart(2, '0') },
              { label: 'Seconds', value: String(stats.seconds).padStart(2, '0') },
            ].map((cell) => (
              <div
                key={cell.label}
                className="rounded-2xl bg-[#FAF2E6] border border-[#DFC9A6] py-4 px-2 text-center"
              >
                <div className="font-cormorant text-3xl sm:text-4xl font-bold text-[#881337] tabular-nums">
                  {cell.value}
                </div>
                <div className="text-[11px] uppercase tracking-[0.18em] text-[#6B4E42] font-semibold mt-1">
                  {cell.label}
                </div>
              </div>
            ))}
          </div>

          {/* Anniversary & Total Days Bar */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-[#E6D7C3]">
            <div className="p-4 rounded-2xl bg-[#FBF4E8] border border-[#E6D7C3] flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#7C6356] font-semibold">
                  Total Days Together
                </p>
                <p className="font-cormorant text-2xl sm:text-3xl font-bold text-[#3E0D1D] tabular-nums mt-0.5">
                  {stats.totalDays.toLocaleString()} Days of Us
                </p>
              </div>
              <Heart className="w-7 h-7 fill-[#881337] text-[#881337] shrink-0" />
            </div>

            <div className="p-4 rounded-2xl bg-[#FBF4E8] border border-[#E6D7C3] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs font-semibold text-[#5B0E24]">
                <span>Year {stats.nextAnniversaryNumber} Anniversary Countdown</span>
                <span className="tabular-nums text-[#881337]">
                  {stats.daysUntilNextAnniversary === 0
                    ? 'Happy Anniversary Today!'
                    : `${stats.daysUntilNextAnniversary} days left`}
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#E9DAC2] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#881337] to-[#D4AF37] transition-all duration-700"
                  style={{ width: `${stats.anniversaryProgressPct}%` }}
                />
              </div>
              <p className="text-[11px] text-[#7C6356]">
                {stats.anniversaryProgressPct}% through our current year together
              </p>
            </div>
          </div>

          {/* Optional Milestone Chronicle Cards */}
          {milestones.length > 0 && (
            <div className="pt-4 border-t border-[#E6D7C3] space-y-4">
              <p className="text-[11px] uppercase tracking-[0.22em] font-semibold text-[#881337]">
                Cherished Milestones Along The Way
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {milestones.map((ev, idx) => (
                  <div
                    key={ev.id || idx}
                    className="p-4 rounded-2xl bg-[#FAF6F0] border border-[#DFC9A6] space-y-1.5"
                  >
                    <div className="text-[11px] font-semibold text-[#B45309] uppercase tracking-wider">
                      {ev.date}
                    </div>
                    <h4 className="font-cormorant text-xl font-bold text-[#3E0D1D]">{ev.title}</h4>
                    <p className="font-lora text-xs sm:text-sm text-[#6B4E42] leading-relaxed">
                      {ev.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

interface EternalMemoryMapSectionProps {
  config: SurpriseConfig;
}

// Equirectangular map projection onto a 1000 x 500 SVG viewport
function projectLatLng(lat: number, lng: number): { x: number; y: number } {
  const x = ((lng + 180) / 360) * 1000;
  const y = ((90 - lat) / 180) * 500;
  return {
    x: Math.max(24, Math.min(976, x)),
    y: Math.max(24, Math.min(476, y)),
  };
}

export function EternalMemoryMapSection({ config }: EternalMemoryMapSectionProps) {
  const places: MemoryPlaceItem[] = useMemo(
    () =>
      (config.experience?.places || []).filter(
        (pl) => Boolean(pl.name?.trim()) && Number.isFinite(pl.lat) && Number.isFinite(pl.lng)
      ),
    [config.experience?.places]
  );

  const [selectedId, setSelectedId] = useState<string>(() => places[0]?.id || '');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (places.length > 0 && !places.some((p) => p.id === selectedId)) {
      setSelectedId(places[0].id);
    }
  }, [places, selectedId]);

  if (places.length === 0) return null;

  const activePlace = places.find((p) => p.id === selectedId) || places[0];

  const handleFocusPlace = (place: MemoryPlaceItem) => {
    setSelectedId(place.id);
    sound.playPop();
    if (zoom > 1) {
      const { x, y } = projectLatLng(place.lat, place.lng);
      setPan({
        x: Math.max(-220, Math.min(220, (500 - x) * 0.45)),
        y: Math.max(-110, Math.min(110, (250 - y) * 0.45)),
      });
    }
  };

  return (
    <section id="ell-places" className="py-2 sm:py-5 px-3 sm:px-4">
      <div className="max-w-6xl mx-auto space-y-4 sm:space-y-6">
        <div className="text-center space-y-1">
          <div className="inline-flex items-center gap-2 text-[10.5px] sm:text-[11px] uppercase tracking-[0.24em] font-semibold text-[#881337]">
            <Compass className="w-3.5 h-3.5 text-[#B45309]" />
            <span>Our Places · Interactive Memory Map</span>
          </div>
          <h2 className="font-cormorant text-2xl sm:text-4xl font-bold text-[#3E0D1D]">
            Corners Of The World Marked By Us
          </h2>
          <p className="hidden sm:block font-lora text-sm text-[#6B4E42]">
            Tap any glowing pin on the heirloom atlas to revisit the story behind each place
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Interactive SVG Heirloom Map */}
          <div className="lg:col-span-7 rounded-3xl bg-[#F4E9D6] border border-[#D4B88C] shadow-[0_20px_50px_rgba(74,14,34,0.1)] p-3 sm:p-4 flex flex-col justify-between relative overflow-hidden">
            {/* Map Zoom Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2 px-1">
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6B4E42]">
                Interactive Atlas • {places.length} Memory Pins
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(1, Number((z - 0.35).toFixed(2))))}
                  aria-label="Zoom out map"
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-[#FFFDF9] border border-[#DFC9A6] text-[#5B0E24] hover:bg-[#FAF2E6] cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.35).toFixed(2))))}
                  aria-label="Zoom in map"
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-[#FFFDF9] border border-[#DFC9A6] text-[#5B0E24] hover:bg-[#FAF2E6] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  aria-label="Reset map view"
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-[#FFFDF9] border border-[#DFC9A6] text-[#5B0E24] hover:bg-[#FAF2E6] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="relative rounded-2xl bg-gradient-to-b from-[#EDE0CA] to-[#E5D3B6] border border-[#DFC9A6] overflow-hidden aspect-[16/9] min-h-[160px] max-h-[210px] lg:min-h-[260px] lg:max-h-none">
              <svg
                viewBox="0 0 1000 500"
                className="w-full h-full transition-transform duration-500 ease-out select-none"
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                  transformOrigin: 'center center',
                }}
              >
                {/* Latitude / Longitude Cartography Grid */}
                {[100, 175, 250, 325, 400].map((y) => (
                  <line
                    key={`lat-${y}`}
                    x1="0"
                    y1={y}
                    x2="1000"
                    y2={y}
                    stroke="#B4915C"
                    strokeOpacity="0.22"
                    strokeDasharray="4 5"
                  />
                ))}
                {[166, 333, 500, 666, 833].map((x) => (
                  <line
                    key={`lng-${x}`}
                    x1={x}
                    y1="0"
                    x2={x}
                    y2="500"
                    stroke="#B4915C"
                    strokeOpacity="0.22"
                    strokeDasharray="4 5"
                  />
                ))}

                {/* Stylized World Continent Silhouettes (Equirectangular Coordinate Alignment) */}
                <g fill="#FFFDF9" fillOpacity="0.88" stroke="#C9A66B" strokeWidth="1.2">
                  {/* North & Central America */}
                  <path d="M125,75 L270,62 L320,108 L292,168 L242,202 L262,238 L225,248 L195,205 L165,155 L112,118 Z" />
                  {/* South America */}
                  <path d="M275,260 L338,272 L370,326 L340,402 L302,455 L284,432 L276,348 Z" />
                  {/* Europe */}
                  <path d="M465,86 L558,76 L582,126 L546,154 L486,156 L464,132 Z" />
                  {/* Africa */}
                  <path d="M462,174 L554,172 L592,228 L572,315 L534,394 L496,350 L476,278 L448,225 Z" />
                  {/* Asia (Middle East, India, East Asia) */}
                  <path d="M565,78 L785,68 L875,112 L845,192 L782,226 L732,206 L706,258 L678,222 L620,192 L572,162 Z" />
                  {/* Maritime SE Asia & Japan */}
                  <path d="M768,266 L836,276 L824,302 L760,292 Z" />
                  <path d="M862,135 L890,125 L886,162 L858,166 Z" />
                  {/* Australia */}
                  <path d="M792,332 L890,336 L902,396 L835,415 L784,378 Z" />
                </g>

                {/* Connecting Travel Thread Between Places */}
                {places.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#881337"
                    strokeOpacity="0.45"
                    strokeWidth="2"
                    strokeDasharray="6 5"
                    points={places
                      .map((pl) => {
                        const pt = projectLatLng(pl.lat, pl.lng);
                        return `${pt.x},${pt.y}`;
                      })
                      .join(' ')}
                  />
                )}

                {/* Location Pins */}
                {places.map((place, idx) => {
                  const pt = projectLatLng(place.lat, place.lng);
                  const isActive = place.id === activePlace.id;
                  return (
                    <g
                      key={place.id || idx}
                      transform={`translate(${pt.x}, ${pt.y})`}
                      onClick={() => handleFocusPlace(place)}
                      role="button"
                      tabIndex={0}
                      aria-label={`Select memory location ${place.name}`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleFocusPlace(place);
                        }
                      }}
                      className="cursor-pointer focus:outline-none"
                    >
                      {isActive && (
                        <circle r="22" fill="#9F1239" fillOpacity="0.18">
                          <animate
                            attributeName="r"
                            values="12;26;12"
                            dur="2.2s"
                            repeatCount="indefinite"
                          />
                        </circle>
                      )}
                      <circle
                        r={isActive ? 11 : 8}
                        fill={isActive ? '#881337' : '#B45309'}
                        stroke="#FFFDF9"
                        strokeWidth="2.5"
                      />
                      <text
                        y="3.5"
                        textAnchor="middle"
                        fontSize="9"
                        fontWeight="700"
                        fill="#FFFDF9"
                      >
                        {idx + 1}
                      </text>
                      {/* Clean Label Tag */}
                      <g transform="translate(0, -18)">
                        <rect
                          x="-44"
                          y="-16"
                          width="88"
                          height="16"
                          rx="8"
                          fill={isActive ? '#4A0E22' : '#FFFDF9'}
                          stroke="#C9A66B"
                          strokeWidth="1"
                        />
                        <text
                          y="-5"
                          textAnchor="middle"
                          fontSize="8.5"
                          fontWeight="700"
                          fill={isActive ? '#FFFDF9' : '#4A0E22'}
                        >
                          {place.name.slice(0, 14)}
                        </text>
                      </g>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Pin Quick Selector Strip */}
            <div className="flex flex-wrap gap-2 pt-3">
              {places.map((pl, idx) => (
                <button
                  key={pl.id || idx}
                  type="button"
                  onClick={() => handleFocusPlace(pl)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer border transition-all min-h-[38px] ${
                    pl.id === activePlace.id
                      ? 'bg-[#881337] text-white border-[#881337]'
                      : 'bg-[#FFFDF9] text-[#5B0E24] border-[#DFC9A6] hover:border-[#881337]'
                  }`}
                >
                  <MapPin className="w-3 h-3" />
                  <span>{pl.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Focused Place Memory Card */}
          <div className="lg:col-span-5 rounded-3xl bg-[#FFFDF9] border border-[#DFC9A6] shadow-[0_20px_50px_rgba(74,14,34,0.1)] overflow-hidden flex flex-col justify-between">
            {activePlace.imageUrl && (
              <div className="h-32 sm:h-52 overflow-hidden bg-[#F5ECE0] border-b border-[#E6D7C3]">
                <img
                  loading="lazy"
                  decoding="async"
                  src={activePlace.imageUrl}
                  alt={activePlace.name}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
            )}

            <div className="p-4 sm:p-7 flex-1 flex flex-col justify-between space-y-2.5 sm:space-y-4">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] uppercase tracking-[0.2em] font-semibold text-[#881337]">
                  <span>{activePlace.countryOrArea || 'Special Coordinates'}</span>
                  {activePlace.date && <span className="text-[#B45309]">{activePlace.date}</span>}
                </div>
                <h3 className="font-cormorant text-2xl sm:text-3xl font-bold text-[#3E0D1D]">
                  {activePlace.name}
                </h3>
                <p className="font-lora text-sm sm:text-base text-[#442C22] leading-relaxed">
                  {activePlace.description}
                </p>
              </div>

              <div className="pt-3 border-t border-[#E6D7C3] flex items-center justify-between text-xs text-[#7C6356]">
                <span>
                  {activePlace.lat.toFixed(2)}°, {activePlace.lng.toFixed(2)}°
                </span>
                <span className="font-semibold text-[#881337]">Saved in Our Atlas</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

interface EternalDreamsSectionProps {
  config: SurpriseConfig;
}

export function EternalDreamsSection({ config }: EternalDreamsSectionProps) {
  const dreams: FutureDreamItem[] = (config.experience?.dreams || []).filter(
    (d) => Boolean(d.title?.trim()) || Boolean(d.description?.trim())
  );
  const [celebratedIds, setCelebratedIds] = useState<Set<string>>(
    () => new Set(dreams.filter((d) => d.achieved).map((d) => d.id))
  );

  if (dreams.length === 0) return null;

  const toggleDreamStamp = (id: string) => {
    setCelebratedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    sound.playSparkleChime();
  };

  const getCategoryIcon = (cat?: FutureDreamItem['category']) => {
    switch (cat) {
      case 'travel':
        return Plane;
      case 'home':
        return Home;
      case 'adventure':
        return Compass;
      case 'milestone':
        return Star;
      case 'promise':
      default:
        return Heart;
    }
  };

  return (
    <section id="ell-dreams" className="py-2 sm:py-5 px-3 sm:px-4">
      <div className="max-w-5xl mx-auto space-y-4 sm:space-y-6">
        <div className="text-center space-y-1">
          <div className="inline-flex items-center gap-2 text-[10.5px] sm:text-[11px] uppercase tracking-[0.24em] font-semibold text-[#881337]">
            <Sparkles className="w-3.5 h-3.5 text-[#B45309]" />
            <span>Our Dreams · Future Together</span>
          </div>
          <h2 className="font-cormorant text-2xl sm:text-4xl font-bold text-[#3E0D1D]">
            Everything Still Waiting For Us
          </h2>
          <p className="hidden sm:block font-lora text-sm text-[#6B4E42]">
            A keepsake list of places to see, promises to keep, and mornings yet to share
          </p>
        </div>

        <MobileSlideDeck
          items={dreams}
          itemLabel="Dream"
          tone="burgundy"
          desktopClassName="grid grid-cols-1 md:grid-cols-2 gap-6"
          getKey={(dream, idx) => dream.id || idx}
          renderItem={(dream, idx) => {
            const Icon = getCategoryIcon(dream.category);
            const isChecked = celebratedIds.has(dream.id);
            return (
              <motion.div
                key={dream.id || idx}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
                className={`rounded-3xl border overflow-hidden transition-all flex flex-col justify-between ${
                  isChecked
                    ? 'bg-[#FFFDF9] border-[#C9A66B] shadow-[0_18px_42px_rgba(180,83,9,0.12)]'
                    : 'bg-[#FFFDF9] border-[#DFC9A6] shadow-[0_14px_34px_rgba(74,14,34,0.08)]'
                }`}
              >
                {dream.imageUrl && (
                  <div className="h-32 sm:h-40 md:h-44 overflow-hidden bg-[#F5ECE0] border-b border-[#E6D7C3]">
                    <img
                      loading="lazy"
                      decoding="async"
                      src={dream.imageUrl}
                      alt={dream.title}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                )}

                <div className="p-4 sm:p-6 md:p-7 space-y-3 sm:space-y-4 flex-1 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.2em] font-semibold text-[#881337]">
                        <Icon className="w-3.5 h-3.5 text-[#B45309]" />
                        <span>{dream.timeframe || dream.category || 'Dream Together'}</span>
                      </span>
                      {dream.destination && (
                        <span className="text-xs font-medium text-[#7C6356] truncate">{dream.destination}</span>
                      )}
                    </div>

                    <h3 className="font-cormorant text-xl sm:text-2xl font-bold text-[#3E0D1D] leading-snug">
                      {dream.title}
                    </h3>

                    <p className="font-lora text-sm sm:text-base text-[#442C22] leading-relaxed">
                      {dream.description}
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-[#E6D7C3] flex items-center justify-between gap-2">
                    <span className="text-[11px] sm:text-xs font-medium text-[#7C6356]">
                      {isChecked ? 'Stamped for our forever' : 'Tap to claim together'}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleDreamStamp(dream.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer border transition-colors min-h-[38px] shrink-0 ${
                        isChecked
                          ? 'bg-[#881337] text-white border-[#881337]'
                          : 'bg-[#FAF6F0] text-[#5B0E24] border-[#DFC9A6] hover:border-[#881337]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{isChecked ? 'Wished Together' : 'Wish Together'}</span>
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          }}
        />
      </div>
    </section>
  );
}
