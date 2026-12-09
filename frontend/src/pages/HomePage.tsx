import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import type { IncidentDetailResponse } from '../types';
import type { NavPageId } from './OverviewPage';

interface HomePageProps {
  detail: IncidentDetailResponse | null;
  onNavigate: (page: NavPageId) => void;
  onStartTour?: () => void;
}

type HomeLang = 'en' | 'ta' | 'ta/en' | 'hi';

const HOME_COPY: Record<
  HomeLang,
  {
    eyebrow: string;
    headlineTop: string;
    headlineAccent: string;
    description: string;
    primaryCta: string;
    secondaryCta: string;
    readIn: string;
    navOverview: string;
    navMap: string;
    navGraph: string;
    navInspector: string;
    navDecision: string;
    navReport: string;
    calloutTitle: string;
    calloutBody: string;
    calloutLink: string;
  }
> = {
  en: {
    eyebrow: 'Claim-level proof · free · built for emergency teams',
    headlineTop: 'Chaos floods the control room.',
    headlineAccent: 'Evidence clears the path.',
    description:
      'During monsoon floods, operators are hit with panicked voice notes, forwarded photos, and conflicting texts. CrisisProof splits every report into testable claims, verifies each one deterministically, and shows what is proven—and what is still missing.',
    primaryCta: 'Report an emergency →',
    secondaryCta: 'Open Operator EOC',
    readIn: 'Read this in',
    navOverview: 'Overview',
    navMap: 'Live Map',
    navGraph: 'Evidence Graph',
    navInspector: 'Inspector',
    navDecision: 'Decision Review',
    navReport: 'Report incident',
    calloutTitle: 'Contradiction caught',
    calloutBody:
      'RPT-01 reports chest-deep water blocking Railway Road, while RPT-03 drove past slowly. CrisisProof abstains from auto-dispatch and flags a visual scout check.',
    calloutLink: 'See graph',
  },
  ta: {
    eyebrow: 'உரிமைகோரல் நிலை ஆதாரம் · இலவசம் · அவசர கட்டுப்பாட்டு மையங்களுக்கு',
    headlineTop: 'அவசர நேரத்தில் குழப்பமான தகவல்கள்.',
    headlineAccent: 'தெளிவான ஆதாரம் வழி காட்டும்.',
    description:
      'மழை வெள்ளத்தின் போது வரும் குரல் பதிவுகள், புகைப்படங்கள் மற்றும் முரண்பட்ட செய்திகளை CrisisProof தனித்தனி உரிமைகோரல்களாகப் பிரித்து, எது நிரூபிக்கப்பட்டது, எது இன்னும் உறுதிப்படுத்தப்படவில்லை என்பதை தெளிவாகக் காட்டும்.',
    primaryCta: 'அவசர அறிக்கை சமர்ப்பி →',
    secondaryCta: 'கட்டுப்பாட்டு மையம் திற',
    readIn: 'மொழி தேர்வு',
    navOverview: 'மேலோட்டம்',
    navMap: 'நேரடி வரைபடம்',
    navGraph: 'ஆதார வரைபடம்',
    navInspector: 'ஆய்வாளர்',
    navDecision: 'முடிவு ஆய்வு',
    navReport: 'அறிக்கை செய்',
    calloutTitle: 'முரண்பாடு கண்டறியப்பட்டது',
    calloutBody:
      'RPT-01 சாலை முழுமையாக அடைக்கப்பட்டது என்கிறது; RPT-03 வாகனங்கள் மெதுவாகச் செல்கின்றன என்கிறது. தானியங்கி அனுப்புதலைத் தவிர்த்து கள ஆய்வு பரிந்துரைக்கப்படுகிறது.',
    calloutLink: 'வரைபடம் பார்',
  },
  'ta/en': {
    eyebrow: 'Claim-level proof · free · Tamil + English emergency intelligence',
    headlineTop: 'Chaos floods the control room.',
    headlineAccent: 'Clear evidence guides action.',
    description:
      'Monsoon flood time-la varra panicked voice notes, WhatsApp photos, and conflicting texts-a CrisisProof atomic claims-a split panni, edhu proven, edhu unverified-nu clear-a kaatum.',
    primaryCta: 'Report an emergency →',
    secondaryCta: 'Open Operator EOC',
    readIn: 'Read this in',
    navOverview: 'Overview',
    navMap: 'Live Map',
    navGraph: 'Evidence Graph',
    navInspector: 'Inspector',
    navDecision: 'Decision Review',
    navReport: 'Report incident',
    calloutTitle: 'Contradiction caught',
    calloutBody:
      'RPT-01 Railway Road full block-nu solludhu, aana RPT-03 traffic moving-nu solludhu. Auto-dispatch pannaama visual scout check flag aagudhu.',
    calloutLink: 'See graph',
  },
  hi: {
    eyebrow: 'दावा-स्तरीय प्रमाण · निःशुल्क · आपातकालीन टीमों के लिए',
    headlineTop: 'अराजकता कंट्रोल रूम को घेरती है।',
    headlineAccent: 'स्पष्ट प्रमाण रास्ता दिखाता है।',
    description:
      'बाढ़ के दौरान ऑपरेटरों को घबराए हुए वॉइस नोट्स, फ़ॉरवर्ड फ़ोटो और विरोधाभासी संदेश मिलते हैं। CrisisProof हर रिपोर्ट को अलग-अलग दावों में बाँटकर दिखाता है कि क्या सिद्ध है और क्या अभी अधूरा है।',
    primaryCta: 'आपातकालीन रिपोर्ट भेजें →',
    secondaryCta: 'ऑपरेटर EOC खोलें',
    readIn: 'इस भाषा में पढ़ें',
    navOverview: 'सारांश',
    navMap: 'लाइव मैप',
    navGraph: 'प्रमाण ग्राफ़',
    navInspector: 'इंस्पेक्टर',
    navDecision: 'निर्णय समीक्षा',
    navReport: 'रिपोर्ट करें',
    calloutTitle: 'विरोधाभास पकड़ा गया',
    calloutBody:
      'RPT-01 कहता है कि रेलवे रोड पूरी तरह बंद है, जबकि RPT-03 के अनुसार यातायात धीरे चल रहा है। सिस्टम ऑटो-डिस्पैच रोककर स्काउट जाँच का सुझाव देता है।',
    calloutLink: 'ग्राफ़ देखें',
  },
};

const LANG_OPTIONS: Array<{ id: HomeLang; label: string }> = [
  { id: 'en', label: 'English' },
  { id: 'ta', label: 'தமிழ்' },
  { id: 'ta/en', label: 'Tamil + EN' },
  { id: 'hi', label: 'हिन्दी' },
];

export function HomePage({ detail, onNavigate, onStartTour }: HomePageProps) {
  const [lang, setLang] = useState<HomeLang>('en');
  const t = HOME_COPY[lang];

  useEffect(() => {
    document.documentElement.lang = lang === 'ta/en' ? 'ta' : lang;
    return () => {
      document.documentElement.lang = 'en';
    };
  }, [lang]);

  const reportCount = detail?.reports.length ?? 3;
  const claimCount = detail?.claims.length ?? 4;
  const conflictCount =
    detail?.claims.filter((c) => c.evidence_state === 'CONFLICTING').length ?? 1;
  const supportedCount =
    detail?.claims.filter((c) => c.evidence_state === 'SUPPORTED').length ?? 1;
  const regionLabel = detail?.incident.region ?? 'Chennai, Tamil Nadu';

  return (
    <div
      lang={lang === 'ta/en' ? 'ta' : lang}
      className="min-h-screen flex flex-col bg-canvas text-ink font-body overflow-x-hidden"
    >
      {/* Top Telemetry Announcement Strip (Deep Navy) */}
      <div className="bg-navy text-on-navy px-base py-xs text-center font-mono text-mono-xs tracking-wide">
        <span className="font-semibold">
          {reportCount} live reports tracked
        </span>
        <span className="mx-sm opacity-60">·</span>
        <span>
          {claimCount} independent atomic claims ({supportedCount} supported,{' '}
          {conflictCount} contradicted)
        </span>
        <span className="mx-sm opacity-60 hidden sm:inline">·</span>
        <span className="hidden sm:inline opacity-90">
          Zero auto-dispatch · {regionLabel} · IST
        </span>
      </div>

      {/* Editorial Top Navigation Bar */}
      <header className="bg-surface border-b border-ink/15">
        <div className="max-w-7xl mx-auto px-base lg:px-lg py-md flex flex-wrap items-center justify-between gap-md">
          <div className="flex items-center gap-sm">
            <div className="w-10 h-10 rounded-sm bg-surface border border-ink/15 flex items-center justify-center shrink-0 overflow-hidden p-0.5">
              <img
                src="/images/crisisproof-logo.png"
                alt="CrisisProof owl emblem"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="flex flex-col">
              <span className="font-headline text-headline-md text-ink font-semibold leading-tight">
                CrisisProof
              </span>
              <span className="font-mono text-mono-xs text-muted leading-tight">
                Claim-Level Evidence Graph
              </span>
            </div>
          </div>

          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-lg font-label text-label-lg text-ink"
          >
            <button
              type="button"
              onClick={() => onNavigate('overview')}
              className="hover:text-primary transition-colors"
            >
              {t.navOverview}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="hover:text-primary transition-colors"
            >
              {t.navMap}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('graph')}
              className="hover:text-primary transition-colors"
            >
              {t.navGraph}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('inspector')}
              className="hover:text-primary transition-colors"
            >
              {t.navInspector}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('decision')}
              className="hover:text-primary transition-colors"
            >
              {t.navDecision}
            </button>
          </nav>

          <div className="flex items-center gap-sm">
            {onStartTour && (
              <button
                type="button"
                onClick={onStartTour}
                className="inline-flex items-center gap-xs px-md py-sm bg-canvas text-ink border border-ink/20 hover:border-navy rounded-sm font-label text-label-md font-medium transition-colors"
              >
                <span className="material-symbols-outlined text-[16px] text-primary" aria-hidden="true">
                  help
                </span>
                <span>How to Use</span>
              </button>
            )}
            <button
              type="button"
              data-tour="report-incident-btn"
              onClick={() => onNavigate('citizen-report')}
              className="inline-flex items-center gap-xs px-base py-sm bg-navy text-on-navy hover:bg-navy-hover rounded-sm font-label text-label-md font-semibold transition-colors"
            >
              <span>{t.navReport}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setLang((prev) =>
                  prev === 'en' ? 'ta' : prev === 'ta' ? 'hi' : 'en'
                )
              }
              aria-label="Quick toggle language"
              className="inline-flex items-center gap-xs px-md py-sm bg-surface text-ink border border-ink/20 hover:border-navy rounded-full font-mono text-mono-xs"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                language
              </span>
              <span>{lang.toUpperCase()}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Split Section */}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 max-w-7xl w-full mx-auto px-base lg:px-lg py-xl lg:py-section flex flex-col justify-center focus:outline-none"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-xl items-center">
          {/* LEFT COLUMN (6 cols): Editorial Headline, Narrative, CTAs & Language Bar */}
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: 'easeOut' }}
            className="lg:col-span-6 flex flex-col gap-lg"
          >
            <p className="font-mono text-mono-sm text-primary font-semibold">
              {t.eyebrow}
            </p>

            <h1 className="font-headline text-4xl sm:text-5xl lg:text-[56px] font-bold tracking-tight leading-[1.06] text-ink">
              <span className="block">{t.headlineTop}</span>
              <span className="block text-primary mt-xs">{t.headlineAccent}</span>
            </h1>

            <p className="font-body text-body-lg text-muted leading-relaxed max-w-[540px]">
              {t.description}
            </p>

            <div className="flex flex-wrap items-center gap-md pt-xs">
              <button
                type="button"
                onClick={() => onNavigate('citizen-report')}
                className="inline-flex items-center justify-center gap-sm px-lg py-md bg-primary text-on-primary hover:bg-primary-hover rounded-sm font-label text-label-lg font-semibold transition-colors shadow-sm"
              >
                {t.primaryCta}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('overview')}
                className="inline-flex items-center justify-center gap-sm px-lg py-md bg-surface text-ink border border-ink/25 hover:border-navy rounded-sm font-label text-label-lg font-semibold transition-colors"
              >
                {t.secondaryCta}
              </button>
            </div>

            {/* Inline Multilingual Switcher Pill Bar */}
            <div className="flex flex-wrap items-center gap-sm pt-sm">
              <span className="font-body text-body-sm text-muted">{t.readIn}</span>
              <div
                role="group"
                aria-label="Home page language selector"
                className="inline-flex flex-wrap items-center p-xs bg-surface-ice/60 border border-ink/15 rounded-sm gap-xs"
              >
                {LANG_OPTIONS.map((opt) => {
                  const active = lang === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setLang(opt.id)}
                      className={`px-md py-xs rounded-sm font-label text-label-md transition-colors ${
                        active
                          ? 'bg-surface text-ink font-semibold shadow-xs border border-ink/15'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.section>

          {/* RIGHT COLUMN (6 cols): JalRekha-style Overlapping 2-Image Visual Proof Showcase */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, delay: 0.06, ease: 'easeOut' }}
            aria-label="Visual flood evidence showcase"
            className="lg:col-span-6 flex flex-col gap-md"
          >
            <div className="relative w-full max-w-[540px] mx-auto pt-xs pb-16 sm:pb-24">
              {/* Back Square Photo: Aerial Corridor */}
              <button
                type="button"
                onClick={() => onNavigate('map')}
                aria-label="Open Live Situation Map"
                className="group relative block w-[74%] aspect-square rounded-md overflow-hidden border border-ink/15 shadow-md bg-navy text-left"
              >
                <img
                  src="/images/hero-flood-corridor.jpg"
                  alt="Aerial monsoon view of Chennai railway road corridor"
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                />
                <span className="absolute top-3 left-3 px-sm py-xs bg-surface/95 text-ink border border-ink/15 rounded-sm font-mono text-mono-xs font-semibold shadow-xs">
                  Monsoon Flooding · Railway Road
                </span>
              </button>

              {/* Overlapping Front Square Photo (Primary Focal Box with Full Navy Border) */}
              <button
                type="button"
                onClick={() => onNavigate('inspector')}
                aria-label="Open Evidence Inspector"
                className="group absolute right-0 bottom-0 w-[62%] aspect-square rounded-md overflow-hidden border-2 border-navy ring-4 ring-surface shadow-xl bg-navy text-left"
              >
                <img
                  src="/images/hero-flood-verified.jpg"
                  alt="Street-level monsoon floodwater photo submitted for verification"
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                />
                <span className="absolute top-3 left-3 px-sm py-xs bg-surface/95 text-ink border border-ink/15 rounded-sm font-mono text-mono-xs font-semibold shadow-xs">
                  Waterlogged Road · Knee-Deep
                </span>
              </button>
            </div>

            {/* Bottom Editorial Proof Callout Card */}
            <div className="bg-surface border border-ink/15 rounded-md p-md max-w-[540px] mx-auto w-full shadow-xs flex items-start gap-md">
              <div className="w-8 h-8 rounded-full bg-contradicted-bg border border-contradicted-border text-contradicted-text flex items-center justify-center shrink-0 mt-0.5">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  warning
                </span>
              </div>
              <div className="flex flex-col gap-xs text-body-sm">
                <p className="text-ink leading-relaxed">
                  <strong className="font-semibold">{t.calloutTitle}</strong> — {t.calloutBody}{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('graph')}
                    className="font-semibold text-navy underline hover:text-primary"
                  >
                    {t.calloutLink}
                  </button>
                </p>
              </div>
            </div>
          </motion.section>
        </div>
      </main>
    </div>
  );
}
