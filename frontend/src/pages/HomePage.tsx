import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import type { IncidentDetailResponse } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import type { NavPageId } from './OverviewPage';

interface HomePageProps {
  detail: IncidentDetailResponse;
  onNavigate: (page: NavPageId) => void;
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

export function HomePage({ detail, onNavigate }: HomePageProps) {
  const [lang, setLang] = useState<HomeLang>('en');
  const t = HOME_COPY[lang];

  useEffect(() => {
    document.documentElement.lang = lang === 'ta/en' ? 'ta' : lang;
    return () => {
      document.documentElement.lang = 'en';
    };
  }, [lang]);

  const conflictCount = detail.claims.filter(
    (c) => c.evidence_state === 'CONFLICTING'
  ).length;
  const supportedCount = detail.claims.filter(
    (c) => c.evidence_state === 'SUPPORTED'
  ).length;

  return (
    <div
      lang={lang === 'ta/en' ? 'ta' : lang}
      className="min-h-screen flex flex-col bg-canvas text-ink font-body overflow-x-hidden"
    >
      {/* Top Telemetry Announcement Strip (Deep Navy) */}
      <div className="bg-navy text-on-navy px-base py-xs text-center font-mono text-mono-xs tracking-wide">
        <span className="font-semibold">
          {detail.reports.length} live reports tracked
        </span>
        <span className="mx-sm opacity-60">·</span>
        <span>
          {detail.claims.length} independent atomic claims ({supportedCount} supported,{' '}
          {conflictCount} contradicted)
        </span>
        <span className="mx-sm opacity-60 hidden sm:inline">·</span>
        <span className="hidden sm:inline opacity-90">
          Zero auto-dispatch · {detail.incident.region} · IST
        </span>
      </div>

      {/* Editorial Top Navigation Bar */}
      <header className="bg-surface border-b border-ink/15">
        <div className="max-w-7xl mx-auto px-base lg:px-lg py-md flex flex-wrap items-center justify-between gap-md">
          <div className="flex items-center gap-sm">
            <div className="w-9 h-9 rounded-sm bg-navy text-on-navy flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                verified_user
              </span>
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
            <button
              type="button"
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

            <p className="font-body text-body-lg text-muted leading-relaxed max-w-xl">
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

          {/* RIGHT COLUMN (6 cols): Layered Editorial Evidence Proof Showcase */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, delay: 0.06, ease: 'easeOut' }}
            aria-label="Live evidence decomposition preview"
            className="lg:col-span-6 relative flex flex-col gap-md"
          >
            {/* Back Layer: Incoming Raw Chaos Reports */}
            <div className="bg-surface-ice border border-ink/15 rounded-md p-base lg:mr-10 flex flex-col gap-sm">
              <div className="flex items-center justify-between gap-sm">
                <span className="px-sm py-xs bg-surface text-ink border border-ink/15 rounded-sm font-mono text-mono-xs font-semibold">
                  CHAOTIC INTAKE · {detail.reports.length} REPORTS
                </span>
                <span className="font-mono text-mono-xs text-ink/75">
                  {detail.incident.id}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-xs">
                {detail.reports.slice(0, 3).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onNavigate('inspector')}
                    className="text-left bg-surface border border-ink/15 hover:border-navy rounded-sm p-sm flex flex-col gap-xs transition-colors"
                  >
                    <span className="font-mono text-mono-xs font-bold text-ink">
                      {r.id} · {r.modality.toUpperCase()}
                    </span>
                    <span className="font-body text-[11px] text-muted line-clamp-2">
                      {r.transcript || r.raw_text || r.visual_observations}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Front Overlapping Primary Focal Card (Full Deep Navy Border): Independent Claim States */}
            <div className="bg-surface border-2 border-navy rounded-md p-base lg:-mt-6 lg:ml-8 shadow-md flex flex-col gap-sm">
              <div className="flex items-center justify-between gap-sm pb-xs border-b border-ink/15">
                <span className="px-sm py-xs bg-navy text-on-navy rounded-sm font-mono text-mono-xs font-semibold">
                  CLAIM-LEVEL EVIDENCE GRAPH · LIVE
                </span>
                <span className="font-mono text-mono-xs text-muted">
                  SHA {detail.graph.graph_hash.slice(0, 8)}
                </span>
              </div>

              <div className="flex flex-col divide-y divide-ink/10">
                {detail.claims.slice(0, 4).map((claim) => (
                  <button
                    key={claim.id}
                    type="button"
                    onClick={() => onNavigate('workspace')}
                    className="py-sm text-left flex items-center justify-between gap-sm hover:bg-canvas/70 px-xs rounded-sm transition-colors"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-mono-xs text-muted mr-xs">
                        {claim.id}
                      </span>
                      <span className="font-body text-body-sm text-ink font-medium">
                        {claim.text}
                      </span>
                    </div>
                    <div className="shrink-0">
                      <StatusBadge state={claim.evidence_state} />
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Bottom Editorial Proof Callout Card */}
            <div className="bg-surface border border-ink/15 rounded-md p-md lg:ml-14 shadow-xs flex items-start gap-md">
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
