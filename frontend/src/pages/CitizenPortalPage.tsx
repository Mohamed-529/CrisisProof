import { useEffect, useMemo, useRef, useState } from 'react';
import type { SubmitReportParams } from '../api';
import type { IncidentDetailResponse, ReportModality, ReportRecord } from '../types';
import { GeoMapCanvas } from '../components/GeoMapCanvas';
import { StatusBadge, formatISTDateTime } from '../components/StatusBadge';

interface CitizenPortalPageProps {
  detail: IncidentDetailResponse;
  activeSubPage: 'report' | 'confirm';
  lastSubmittedReport: ReportRecord | null;
  onSubPageChange: (sub: 'report' | 'confirm') => void;
  onSubmitReport: (params: SubmitReportParams) => Promise<ReportRecord | null>;
  onOpenOperatorWorkspace: () => void;
}

const LANGUAGES = [
  { id: 'en', label: 'English' },
  { id: 'ta', label: 'தமிழ்' },
  { id: 'ta/en', label: 'Tamil + English' },
  { id: 'hi', label: 'हिन्दी' },
] as const;

type LangId = (typeof LANGUAGES)[number]['id'];

const COPY: Record<
  LangId,
  {
    portalSubtitle: string;
    categoryLabel: string;
    voiceTitle: string;
    voiceDesc: string;
    recordBtn: string;
    stopBtn: string;
    uploadClip: string;
    textTitle: string;
    textDesc: string;
    textPlaceholder: string;
    locationTitle: string;
    locationDesc: string;
    streetLabel: string;
    streetPlaceholder: string;
    attachGps: string;
    mapTitle: string;
    submitBtn: string;
    submittingBtn: string;
    emptyErr: string;
    gibberishErr: string;
  }
> = {
  en: {
    portalSubtitle: 'CITIZEN & FIELD PORTAL',
    categoryLabel: 'Incident Category (Optional):',
    voiceTitle: '1. Voice Note',
    voiceDesc: 'Multi-channel live field audio capture or upload (.wav, .mp3, .webm)',
    recordBtn: 'Record Voice',
    stopBtn: 'Stop Recording',
    uploadClip: 'Upload Clip',
    textTitle: '3. Verbatim Text Update',
    textDesc: 'Your exact words are preserved without AI rewriting or alteration',
    textPlaceholder:
      'Describe what you directly observe (water depth, blocked lanes, stranded people, medical need)...',
    locationTitle: 'Location & GPS Provenance',
    locationDesc: 'Street landmark paired with live device telemetry',
    streetLabel: 'Street / Landmark',
    streetPlaceholder: 'Enter nearest street, junction, or civic landmark',
    attachGps: 'Attach Live GPS',
    mapTitle: 'Live Google Maps & Report Locations',
    submitBtn: 'Submit Emergency Report',
    submittingBtn: 'Submitting & Extracting Claims…',
    emptyErr: 'Please enter a verbatim text update, attach a photo, or record a voice note.',
    gibberishErr:
      'Please enter a meaningful description of the emergency (e.g., location and what happened) or attach a photo/voice note.',
  },
  ta: {
    portalSubtitle: 'குடிமக்கள் & கள அவசர தளம்',
    categoryLabel: 'சம்பவ வகை (விருப்பம்):',
    voiceTitle: '1. குரல் பதிவு (Voice Note)',
    voiceDesc: 'நேரடி கள ஆடியோ பதிவு அல்லது பதிவேற்றம் (.wav, .mp3, .webm)',
    recordBtn: 'குரல் பதிவு செய்',
    stopBtn: 'பதிவை நிறுத்து',
    uploadClip: 'ஆடியோ பதிவேற்று',
    textTitle: '3. நேரடி எழுத்து தகவல்',
    textDesc: 'உங்கள் வார்த்தைகள் AI மாற்றம் இன்றி அப்படியே பாதுகாக்கப்படும்',
    textPlaceholder:
      'நீங்கள் நேரில் பார்த்ததை எழுதுங்கள் (தண்ணீர் ஆழம், சாலை அடைப்பு, சிக்கிய மக்கள், மருத்துவ தேவை)...',
    locationTitle: 'இடம் & GPS உறுதிப்படுத்தல்',
    locationDesc: 'தெரு அடையாளம் மற்றும் நேரடி GPS இருப்பிடம்',
    streetLabel: 'தெரு / முக்கிய அடையாளம்',
    streetPlaceholder: 'அருகிலுள்ள தெரு, சந்திப்பு அல்லது அடையாளத்தை உள்ளிடவும்',
    attachGps: 'நேரடி GPS இணைக்கவும்',
    mapTitle: 'நேரடி Google Maps & அறிக்கை இடங்கள்',
    submitBtn: 'அவசர அறிக்கையை சமர்ப்பி',
    submittingBtn: 'சமர்ப்பிக்கப்பட்டு ஆய்வு செய்யப்படுகிறது…',
    emptyErr: 'தயவுசெய்து உரை தகவல், புகைப்படம் அல்லது குரல் பதிவை இணைக்கவும்.',
    gibberishErr:
      'தயவுசெய்து தெளிவான அவசர தகவலை உள்ளிடவும் (உதா: இடம் மற்றும் என்ன நடந்தது) அல்லது புகைப்படம்/குரல் பதிவை இணைக்கவும்.',
  },
  'ta/en': {
    portalSubtitle: 'CITIZEN PORTAL · தமிழ் + ENGLISH',
    categoryLabel: 'Incident Category (Optional):',
    voiceTitle: '1. Voice Note (குரல் பதிவு)',
    voiceDesc: 'Live audio record pannunga illa clip upload pannunga (.wav, .mp3, .webm)',
    recordBtn: 'Record Voice (பதிவு)',
    stopBtn: 'Stop Recording',
    uploadClip: 'Upload Clip',
    textTitle: '3. Verbatim Text Update (நேரடி தகவல்)',
    textDesc: 'Unga exact words apdiye save aagum — AI rewrite pannadhu',
    textPlaceholder:
      'Neenga paatha situation-a clear-a ezhudhunga (e.g., Railway Road-la knee-deep thanni, road block)...',
    locationTitle: 'Location & GPS Provenance (இடம்)',
    locationDesc: 'Street landmark + live GPS location pin',
    streetLabel: 'Street / Landmark (தெரு / இடம்)',
    streetPlaceholder: 'Nearest street, junction, or landmark enter pannunga',
    attachGps: 'Attach Live GPS (நேரடி GPS)',
    mapTitle: 'Live Google Maps & Real Report Locations',
    submitBtn: 'Submit Emergency Report (சமர்ப்பி)',
    submittingBtn: 'Submitting & Extracting Claims…',
    emptyErr: 'Text update, photo, illa voice note edhavadhu onnu kudunga.',
    gibberishErr:
      'Clear-ana emergency details ezhudhunga (e.g., street name + water level) — random letters accept aagadhu.',
  },
  hi: {
    portalSubtitle: 'नागरिक और फील्ड आपातकालीन पोर्टल',
    categoryLabel: 'घटना श्रेणी (वैकल्पिक):',
    voiceTitle: '1. वॉइस नोट (Voice Note)',
    voiceDesc: 'सीधा ऑडियो रिकॉर्ड करें या फ़ाइल अपलोड करें (.wav, .mp3, .webm)',
    recordBtn: 'आवाज़ रिकॉर्ड करें',
    stopBtn: 'रिकॉर्डिंग रोकें',
    uploadClip: 'ऑडियो अपलोड करें',
    textTitle: '3. मूल लिखित अपडेट',
    textDesc: 'आपके शब्द बिना किसी AI बदलाव के सुरक्षित रखे जाते हैं',
    textPlaceholder:
      'जो आपने देखा उसका स्पष्ट विवरण लिखें (पानी की गहराई, सड़क अवरोध, फंसे हुए लोग, चिकित्सा सहायता)...',
    locationTitle: 'स्थान और GPS प्रमाण',
    locationDesc: 'सड़क का नाम और लाइव GPS लोकेशन',
    streetLabel: 'सड़क / प्रमुख स्थान',
    streetPlaceholder: 'नजदीकी सड़क, चौराहा या पहचान चिह्न लिखें',
    attachGps: 'लाइव GPS जोड़ें',
    mapTitle: 'लाइव Google Maps और रिपोर्ट स्थान',
    submitBtn: 'आपातकालीन रिपोर्ट भेजें',
    submittingBtn: 'रिपोर्ट भेजी और जाँची जा रही है…',
    emptyErr: 'कृपया लिखित जानकारी, फ़ोटो या वॉइस नोट जोड़ें।',
    gibberishErr:
      'कृपया स्पष्ट आपातकालीन विवरण लिखें (जैसे स्थान और स्थिति) या फ़ोटो/वॉइस नोट जोड़ें।',
  },
};

function isMeaninglessGibberish(text: string): boolean {
  const s = text.trim();
  if (!s) return true;
  if (/[^\x00-\x7F]/.test(s)) return s.length < 2;
  const letters = s.toLowerCase().replace(/[^a-z]/g, '');
  if (letters.length < 3 || new Set(letters).size <= 1) return true;
  const tokens = s.split(/\s+/).filter(Boolean);
  if (tokens.length === 1) {
    const word = tokens[0].toLowerCase().replace(/[^a-z]/g, '');
    if (word.length >= 6) {
      const vowels = (word.match(/[aeiou]/g) ?? []).length;
      if (vowels / word.length < 0.22 || /[bcdfghjklmnpqrstvwxyz]{5,}/.test(word)) {
        return true;
      }
    }
  }
  const longWords = tokens
    .map((t) => t.toLowerCase().replace(/[^a-z]/g, ''))
    .filter((w) => w.length >= 6);
  if (longWords.length > 0 && tokens.length <= 2) {
    const mash = longWords.filter((w) => {
      const vowels = (w.match(/[aeiou]/g) ?? []).length;
      return vowels / w.length < 0.16 || /[bcdfghjklmnpqrstvwxyz]{6,}/.test(w);
    });
    if (mash.length === longWords.length) return true;
  }
  return false;
}

interface AddressSuggestion {
  label: string;
  lat: number;
  lon: number;
}

const LOCAL_ADDRESS_PRESETS: AddressSuggestion[] = [
  { label: 'Railway Road, Alandur, Chennai, Tamil Nadu', lat: 12.9975, lon: 80.2006 },
  { label: 'Railway Road North End, Guindy, Chennai, Tamil Nadu', lat: 13.0052, lon: 80.2054 },
  { label: 'Adyar Bridge, Adyar, Chennai, Tamil Nadu', lat: 13.0067, lon: 80.2565 },
  { label: 'Velachery Main Road, Velachery, Chennai, Tamil Nadu', lat: 12.9815, lon: 80.218 },
  { label: 'Guindy Industrial Estate, Guindy, Chennai, Tamil Nadu', lat: 13.0067, lon: 80.2206 },
  { label: 'Anna Salai (Mount Road), Chennai, Tamil Nadu', lat: 13.0604, lon: 80.2496 },
  { label: 'T. Nagar Bus Terminus, T. Nagar, Chennai, Tamil Nadu', lat: 13.0418, lon: 80.2341 },
  { label: 'Anna Nagar 2nd Avenue, Chennai, Tamil Nadu', lat: 13.085, lon: 80.2101 },
  { label: 'Tambaram Sanatorium, Chennai, Tamil Nadu', lat: 12.9249, lon: 80.1 },
  { label: 'OMR Sholinganallur Junction, Chennai, Tamil Nadu', lat: 12.901, lon: 80.2279 },
];

const CATEGORIES = [
  { label: 'Monsoon Flooding', icon: 'flood' },
  { label: 'Road Blocked', icon: 'block' },
  { label: 'Medical Aid', icon: 'medical_services' },
  { label: 'Stranded Residents', icon: 'groups' },
  { label: 'Utility / Power Hazard', icon: 'bolt' },
];

const BAR_COUNT = 24;

export function CitizenPortalPage({
  detail,
  activeSubPage,
  lastSubmittedReport,
  onSubPageChange,
  onSubmitReport,
  onOpenOperatorWorkspace,
}: CitizenPortalPageProps) {
  const [language, setLanguage] = useState<LangId>('en');
  const [selectedMapReportId, setSelectedMapReportId] = useState<string | null>(
    detail.reports[0]?.id ?? null
  );
  const t = COPY[language];

  const [category, setCategory] = useState('Monsoon Flooding');
  const [locationHint, setLocationHint] = useState('Railway Road, Alandur, Chennai');
  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  useEffect(() => {
    document.documentElement.lang = language === 'ta/en' ? 'ta' : language;
    return () => {
      document.documentElement.lang = 'en';
    };
  }, [language]);

  useEffect(() => {
    const query = locationHint.trim();
    if (!showSuggestions || query.length < 2) {
      setAddressSuggestions([]);
      return;
    }
    const qLower = query.toLowerCase();
    const localMatches = LOCAL_ADDRESS_PRESETS.filter((p) =>
      p.label.toLowerCase().includes(qLower)
    );
    setAddressSuggestions(localMatches.slice(0, 5));

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&countrycodes=in&limit=5`;
        const res = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return;
        const rows = (await res.json()) as Array<{
          display_name: string;
          lat: string;
          lon: string;
        }>;
        if (rows.length > 0) {
          const remote: AddressSuggestion[] = rows.map((r) => ({
            label: r.display_name,
            lat: Number(r.lat),
            lon: Number(r.lon),
          }));
          setAddressSuggestions(remote);
        }
      } catch {
        // Keep instant local matches on network abort/offline
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [locationHint, showSuggestions]);
  const [rawText, setRawText] = useState('');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [exifScanKey, setExifScanKey] = useState(0);
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [audioBars, setAudioBars] = useState<number[]>(() => [
    24, 52, 76, 38, 90, 62, 28, 74, 48, 86, 36, 66, 26, 54, 78, 38, 22, 34, 20, 32, 18, 20, 16, 14,
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (audioCtxRef.current) void audioCtxRef.current.close();
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [photoPreviewUrl]);

  const handlePhotoSelected = (selected: File | null) => {
    if (photoPreviewUrl) {
      URL.revokeObjectURL(photoPreviewUrl);
      setPhotoPreviewUrl(null);
    }
    setPhotoFile(selected);
    if (selected) {
      setPhotoPreviewUrl(URL.createObjectURL(selected));
      setExifScanKey((k) => k + 1);
    }
  };

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is unavailable in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lon: Number(pos.coords.longitude.toFixed(5)),
        });
        setError(null);
      },
      () =>
        setError(
          'GPS permission not granted — report will still be accepted and marked LOCATION_UNCONFIRMED.'
        )
    );
  };

  const handleToggleRecording = async () => {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone recording is unavailable in this browser; upload an audio clip or type text.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        setAudioFile(new File([blob], `CLIP_${Date.now()}.webm`, { type: 'audio/webm' }));
        stream.getTracks().forEach((t) => t.stop());
      };

      const AudioCtx = window.AudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        src.connect(analyser);
        audioCtxRef.current = ctx;
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(data);
          setAudioBars(
            Array.from({ length: BAR_COUNT }, (_, idx) => {
              const val = data[idx % data.length] ?? 0;
              return Math.max(14, Math.min(100, Math.round((val / 255) * 100)));
            })
          );
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      }

      setRecSeconds(0);
      timerRef.current = window.setInterval(() => setRecSeconds((s) => s + 1), 1000);
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setError(null);
    } catch {
      setError('Microphone permission denied; you can still upload a clip or type your report.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawText.trim() && !photoFile && !audioFile) {
      setError(t.emptyErr);
      return;
    }
    if (!photoFile && !audioFile && isMeaninglessGibberish(rawText)) {
      setError(t.gibberishErr);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const chosenModality: ReportModality = photoFile
        ? 'photo'
        : audioFile
        ? 'voice'
        : 'text';
      const chosenFile = photoFile ?? audioFile ?? null;
      const textPayload = rawText.trim()
        ? `[${category}] ${rawText.trim()}`
        : `[${category}] Submitted ${chosenModality} evidence`;

      const created = await onSubmitReport({
        incidentId: detail.incident.id,
        modality: chosenModality,
        rawText: textPayload,
        reporterRole: 'Citizen',
        reporterName: 'Citizen Field Reporter',
        language,
        locationHint: locationHint.trim() || undefined,
        latitude: coords?.lat ?? null,
        longitude: coords?.lon ?? null,
        file: chosenFile,
      });
      if (created) {
        setRawText('');
        setAudioFile(null);
        handlePhotoSelected(null);
        onSubPageChange('confirm');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmedReport =
    lastSubmittedReport ?? detail.reports[detail.reports.length - 1] ?? null;

  const claimsFromConfirmedReport = useMemo(() => {
    if (!confirmedReport) return [];
    return detail.claims.filter(
      (c) =>
        c.supporting_report_ids.includes(confirmedReport.id) ||
        c.contradicting_report_ids.includes(confirmedReport.id) ||
        c.mentioning_report_ids.includes(confirmedReport.id)
    );
  }, [confirmedReport, detail.claims]);

  const demoPhotoFallback =
    detail.reports.find((r) => r.media_url && r.modality === 'photo')?.media_url ?? null;

  const formattedTimer = `00:${String(recSeconds).padStart(2, '0')}`;

  if (activeSubPage === 'confirm') {
    /* =====================================================================
       PAGE 02 — EXACT 1:1 STITCH 02_report_submission_confirmation_receipt
       ===================================================================== */
    return (
      <div className="min-h-screen flex flex-col bg-canvas text-ink font-body">
        {/* Exact Stitch Minimal Deep Navy Header */}
        <header className="bg-navy text-on-navy border-b border-ink/15">
          <div className="max-w-5xl mx-auto px-base lg:px-lg py-md flex flex-wrap items-center justify-between gap-md">
            <div className="flex items-center gap-md">
              <div className="w-8 h-8 rounded-sm bg-surface text-navy flex items-center justify-center">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  verified_user
                </span>
              </div>
              <div className="flex items-center gap-sm">
                <span className="font-headline text-headline-md text-on-navy tracking-tight">
                  CrisisProof
                </span>
                <span className="font-mono text-mono-xs text-surface-ice uppercase tracking-wider">
                  FORENSIC INTAKE RECEIPT
                </span>
              </div>
            </div>
            <div className="flex items-center gap-md">
              <span className="font-mono text-mono-sm text-surface-ice tabular-nums">
                {confirmedReport?.id ?? 'RPT-04'}
              </span>
              <button
                type="button"
                onClick={onOpenOperatorWorkspace}
                className="inline-flex items-center gap-xs px-md py-xs bg-navy-hover text-surface-ice hover:text-on-navy border border-surface-ice/30 rounded-sm font-label text-label-md"
              >
                <span>Operator EOC</span>
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>
          </div>
        </header>

        {/* Centered Forensic Confirmation Stage */}
        <main className="flex-1 max-w-5xl w-full mx-auto px-base lg:px-lg py-lg flex flex-col gap-lg">
          {/* Top Receipt Banner: Ice Blue Section Panel + Crisp Amber Status Badge + Deep Navy Corner Brackets */}
          <section
            aria-label="Submission confirmation"
            className="relative bg-surface-ice border border-ink/15 rounded-md p-lg flex flex-col gap-base"
          >
            <span className="pointer-events-none absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-navy rounded-tl-sm" aria-hidden="true" />
            <span className="pointer-events-none absolute top-0 right-0 w-2.5 h-2.5 border-t-2 border-r-2 border-navy rounded-tr-sm" aria-hidden="true" />
            <span className="pointer-events-none absolute bottom-0 left-0 w-2.5 h-2.5 border-b-2 border-l-2 border-navy rounded-bl-sm" aria-hidden="true" />
            <span className="pointer-events-none absolute bottom-0 right-0 w-2.5 h-2.5 border-b-2 border-r-2 border-navy rounded-br-sm" aria-hidden="true" />

            <div className="flex flex-wrap items-start justify-between gap-md pb-base border-b border-ink/15">
              <div className="flex flex-col gap-sm">
                <div>
                  <span
                    role="status"
                    className="inline-flex items-center gap-xs px-md py-xs bg-unverified-bg text-unverified-text border border-unverified-border rounded-full"
                  >
                    <span className="w-2 h-2 rounded-full bg-unverified-text animate-telemetry" aria-hidden="true" />
                    <span className="font-mono text-mono-sm">Received · Pending Verification</span>
                  </span>
                </div>
                <h1 className="font-headline text-headline-lg text-ink">
                  Report {confirmedReport?.id ?? 'RPT-04'} logged for claim-level verification
                </h1>
                <p className="font-body text-body-md text-ink/85 max-w-prose">
                  Your multimodal evidence has been hashed and preserved verbatim.{' '}
                  {claimsFromConfirmedReport.length} atomic claim(s) were extracted and queued for
                  independent EOC operator corroboration.
                </p>
              </div>

              <span
                role="status"
                className={`inline-flex items-center gap-xs px-md py-xs rounded-full border ${
                  confirmedReport?.exif?.has_gps || confirmedReport?.latitude !== null
                    ? 'bg-supported-bg text-supported-text border-supported-border'
                    : 'bg-location-unconfirmed-bg text-location-unconfirmed-text border-location-unconfirmed-border'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  my_location
                </span>
                <span className="font-mono text-mono-xs">
                  {confirmedReport?.exif?.has_gps || confirmedReport?.latitude !== null
                    ? 'GPS PROVENANCE ATTACHED'
                    : 'LOCATION UNCONFIRMED'}
                </span>
              </span>
            </div>

            {/* 4 Forensic Metadata Inner White Cards */}
            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-md">
              <div className="bg-surface border border-ink/15 rounded-sm p-md flex flex-col gap-xs">
                <dt className="font-label text-label-sm text-muted uppercase">Report Reference ID</dt>
                <dd className="font-mono text-mono-md text-ink tabular-nums">
                  {confirmedReport?.id ?? '—'}
                </dd>
              </div>
              <div className="bg-surface border border-ink/15 rounded-sm p-md flex flex-col gap-xs">
                <dt className="font-label text-label-sm text-muted uppercase">Intake Timestamp (IST)</dt>
                <dd className="font-mono text-mono-md text-ink tabular-nums">
                  {confirmedReport ? formatISTDateTime(confirmedReport.submitted_at) : '—'}
                </dd>
              </div>
              <div className="bg-surface border border-ink/15 rounded-sm p-md flex flex-col gap-xs">
                <dt className="font-label text-label-sm text-muted uppercase">Captured Coordinates</dt>
                <dd className="font-mono text-mono-md text-ink tabular-nums">
                  {confirmedReport?.latitude !== null && confirmedReport?.longitude !== null
                    ? `${confirmedReport.latitude}° N, ${confirmedReport.longitude}° E`
                    : confirmedReport?.location_hint || 'Unconfirmed'}
                </dd>
              </div>
              <div className="bg-surface border border-ink/15 rounded-sm p-md flex flex-col gap-xs">
                <dt className="font-label text-label-sm text-muted uppercase">Graph SHA-256</dt>
                <dd className="font-mono text-mono-sm text-ink truncate tabular-nums">
                  {detail.graph.graph_hash}
                </dd>
              </div>
            </dl>
          </section>

          {/* 5-2-5 Side-by-Side Breakdown with Center Directional Rail (EXTRACT -> PARSE -> INDEX) */}
          <section
            aria-label="Evidence and atomic claims comparison"
            className="grid grid-cols-1 lg:grid-cols-12 gap-base items-stretch"
          >
            {/* LEFT (5 cols): Preserved Verbatim Evidence */}
            <div className="lg:col-span-5 bg-surface-ice border border-ink/15 rounded-md p-base flex flex-col gap-base">
              <header className="flex items-center justify-between gap-sm pb-sm border-b border-ink/15">
                <div>
                  <h2 className="font-headline text-headline-md text-ink">
                    Preserved Verbatim Evidence
                  </h2>
                  <p className="font-body text-body-sm text-ink/80">Immutable citizen inputs</p>
                </div>
                <span className="font-mono text-mono-xs text-ink">
                  {confirmedReport?.modality.toUpperCase()}
                </span>
              </header>

              {confirmedReport?.media_url && confirmedReport.modality === 'photo' && (
                <article className="bg-surface border border-ink/15 rounded-sm p-md flex flex-col gap-sm">
                  <div className="flex flex-wrap items-center justify-between gap-xs">
                    <span className="inline-flex items-center gap-xs font-label text-label-md text-ink">
                      <span className="material-symbols-outlined text-[16px] text-navy" aria-hidden="true">
                        photo_camera
                      </span>
                      <span>Photo Upload</span>
                    </span>
                    <span className="font-mono text-mono-xs text-muted tabular-nums">
                      {confirmedReport.exif?.timestamp ? 'EXIF OK' : 'NO EXIF'}
                    </span>
                  </div>
                  <div className="relative rounded-sm overflow-hidden border border-ink/15">
                    <img
                      src={confirmedReport.media_url}
                      alt="Preserved photograph"
                      className="w-full h-40 object-cover"
                    />
                    <span className="pointer-events-none absolute top-xs left-xs w-2.5 h-2.5 border-t-2 border-l-2 border-surface" aria-hidden="true" />
                    <span className="pointer-events-none absolute top-xs right-xs w-2.5 h-2.5 border-t-2 border-r-2 border-surface" aria-hidden="true" />
                    <span className="pointer-events-none absolute bottom-xs left-xs w-2.5 h-2.5 border-b-2 border-l-2 border-surface" aria-hidden="true" />
                    <span className="pointer-events-none absolute bottom-xs right-xs w-2.5 h-2.5 border-b-2 border-r-2 border-surface" aria-hidden="true" />
                  </div>
                </article>
              )}

              {confirmedReport && (
                <article className="bg-surface border border-ink/15 rounded-sm p-md flex flex-col gap-sm">
                  <div className="flex flex-wrap items-center justify-between gap-xs">
                    <span className="inline-flex items-center gap-xs font-label text-label-md text-ink">
                      <span className="material-symbols-outlined text-[16px] text-navy" aria-hidden="true">
                        edit_note
                      </span>
                      <span>Verbatim Submission</span>
                    </span>
                    <span className="font-mono text-mono-xs text-muted">UNALTERED</span>
                  </div>
                  <blockquote className="font-body text-body-sm text-ink bg-canvas border border-ink/15 rounded-sm p-sm">
                    “{confirmedReport.transcript || confirmedReport.raw_text || confirmedReport.visual_observations}”
                  </blockquote>
                </article>
              )}
            </div>

            {/* CENTER RAIL (2 cols): EXTRACT -> PARSE -> INDEX */}
            <div
              className="lg:col-span-2 flex lg:flex-col items-center justify-center gap-md py-sm"
              aria-label="Claim decomposition pipeline"
            >
              <div className="hidden lg:flex flex-col items-center justify-around h-full w-full py-xl">
                {(['EXTRACT', 'PARSE', 'INDEX'] as const).map((step) => (
                  <div key={step} className="flex flex-col items-center gap-xs w-full">
                    <span className="font-mono text-mono-xs text-ink bg-surface border border-navy px-xs py-xs rounded-sm">
                      {step}
                    </span>
                    <svg className="w-full h-6" viewBox="0 0 120 24" fill="none" aria-hidden="true">
                      <line
                        x1="4"
                        y1="12"
                        x2="108"
                        y2="12"
                        stroke="#0F1E3C"
                        strokeWidth="1.5"
                        strokeDasharray="6 6"
                        className="animate-edge-flow"
                      />
                      <polygon points="108,8 116,12 108,16" fill="#0F1E3C" />
                    </svg>
                  </div>
                ))}
              </div>
              <div className="flex lg:hidden items-center gap-xs px-md py-xs bg-surface text-ink border border-navy rounded-full">
                <span className="font-mono text-mono-xs">EXTRACT → PARSE → INDEX</span>
              </div>
            </div>

            {/* RIGHT (5 cols): Extracted Atomic Claims */}
            <div className="lg:col-span-5 bg-surface-ice border border-ink/15 rounded-md p-base flex flex-col gap-base relative">
              <span className="pointer-events-none absolute top-0 left-0 w-2 h-2 border-t-2 border-l-2 border-navy rounded-tl-sm" aria-hidden="true" />
              <span className="pointer-events-none absolute top-0 right-0 w-2 h-2 border-t-2 border-r-2 border-navy rounded-tr-sm" aria-hidden="true" />
              <span className="pointer-events-none absolute bottom-0 left-0 w-2 h-2 border-b-2 border-l-2 border-navy rounded-bl-sm" aria-hidden="true" />
              <span className="pointer-events-none absolute bottom-0 right-0 w-2 h-2 border-b-2 border-r-2 border-navy rounded-br-sm" aria-hidden="true" />

              <header className="flex items-center justify-between gap-sm pb-sm border-b border-ink/15">
                <div>
                  <h2 className="font-headline text-headline-md text-ink">
                    Extracted Atomic Claims
                  </h2>
                  <p className="font-body text-body-sm text-ink/80">
                    Independent verification queue
                  </p>
                </div>
                <span className="font-mono text-mono-xs text-ink">
                  {claimsFromConfirmedReport.length} CLAIMS
                </span>
              </header>

              {claimsFromConfirmedReport.map((c) => (
                <article
                  key={c.id}
                  className="bg-surface border border-ink/15 rounded-sm p-md flex flex-col gap-sm hover:border-navy transition-colors duration-100"
                >
                  <div className="flex flex-wrap items-center justify-between gap-sm">
                    <span className="font-mono text-mono-xs text-muted tabular-nums">
                      {c.id} · {c.category.toUpperCase()}
                    </span>
                    <StatusBadge state={c.evidence_state} compact />
                  </div>
                  <p className="font-body text-body-sm text-ink">{c.text}</p>
                  <div className="flex items-center justify-between pt-xs border-t border-ink/15 font-mono text-mono-xs text-muted">
                    <span>{c.state_rationale.slice(0, 42)}</span>
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* Bottom Action Bar */}
          <footer className="flex flex-wrap items-center justify-between gap-md pt-base border-t border-ink/15">
            <button
              type="button"
              onClick={() => onSubPageChange('report')}
              className="inline-flex items-center gap-xs px-base py-md bg-surface text-ink border border-ink/25 rounded-sm hover:border-navy font-label text-label-lg"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add_circle
              </span>
              <span>Add Follow-Up Report</span>
            </button>
            <button
              type="button"
              onClick={onOpenOperatorWorkspace}
              className="inline-flex items-center gap-xs px-lg py-md bg-navy text-on-navy border border-navy rounded-sm hover:bg-navy-hover font-label text-label-lg"
            >
              <span>Open Operator Workspace</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </footer>
        </main>
      </div>
    );
  }

  /* =====================================================================
     PAGE 01 — EXACT 1:1 STITCH 01_public_emergency_reporting (NO SIDEBAR)
     ===================================================================== */
  return (
    <div
      lang={language === 'ta/en' ? 'ta' : language}
      className="min-h-screen flex flex-col bg-canvas text-ink font-body"
    >
      <div role="status" aria-live="polite" className="sr-only">
        {submitting
          ? 'Submitting emergency report for atomic claim decomposition.'
          : error
            ? `Submission error: ${error}`
            : recording
              ? `Recording voice note: ${recSeconds} seconds elapsed.`
              : ''}
      </div>
      {/* Exact Stitch Minimal Header Chrome with Deep Navy Command Anchor */}
      <header className="bg-navy text-on-navy border-b border-ink/15">
        <div className="max-w-7xl mx-auto px-base lg:px-lg py-md flex flex-wrap items-center justify-between gap-md">
          <div className="flex items-center gap-md">
            <div className="w-8 h-8 rounded-sm bg-surface text-navy flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                verified_user
              </span>
            </div>
            <div className="flex items-baseline gap-sm">
              <span className="font-headline text-headline-md text-on-navy tracking-tight">
                CrisisProof
              </span>
              <span className="font-mono text-mono-xs text-surface-ice uppercase tracking-wider hidden sm:inline">
                {t.portalSubtitle}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-md">
            {/* Exact Stitch Compact Multi-Language Pill Selector */}
            <nav
              aria-label="Language selector"
              className="inline-flex items-center p-xs bg-navy-hover border border-surface-ice/30 rounded-full gap-xs"
            >
              {LANGUAGES.map((lang) => {
                const active = language === lang.id;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setLanguage(lang.id)}
                    className={`px-md py-xs rounded-full font-label text-label-md transition-colors duration-100 ${
                      active
                        ? 'bg-surface text-ink border border-ink/15'
                        : 'text-surface-ice hover:text-on-navy'
                    }`}
                  >
                    {lang.label}
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={onOpenOperatorWorkspace}
              className="inline-flex items-center gap-xs px-md py-xs bg-navy-hover text-surface-ice hover:text-on-navy border border-surface-ice/30 rounded-sm font-mono text-mono-xs"
            >
              <span>OPERATOR EOC</span>
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content: Exact Stitch 2-Column Split Grid (7 Left Stacked Cards | 5 Right Location & Submit) */}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 max-w-7xl w-full mx-auto px-base lg:px-lg py-lg flex flex-col gap-base focus:outline-none"
      >
        {/* Compact Optional Incident Category Chips */}
        <section
          aria-label="Incident category"
          className="flex flex-wrap items-center justify-between gap-sm pb-sm border-b border-ink/15"
        >
          <div className="flex flex-wrap items-center gap-sm">
            <span className="font-label text-label-md text-muted mr-xs">
              {t.categoryLabel}
            </span>
            {CATEGORIES.map((cat) => {
              const active = category === cat.label;
              return (
                <button
                  key={cat.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategory(cat.label)}
                  className={`inline-flex items-center gap-xs px-md py-xs rounded-full border font-label text-label-md transition-colors duration-100 ${
                    active
                      ? 'bg-navy text-on-navy border-navy'
                      : 'bg-surface text-muted border-ink/15 hover:border-navy hover:text-ink'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    {cat.icon}
                  </span>
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>
          <span className="font-mono text-mono-xs text-muted tabular-nums">
            INCIDENT · {detail.incident.id} · IST
          </span>
        </section>

        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start"
        >
          {/* LEFT COLUMN (7 cols): ALL 3 Multimodal Input Cards Stacked Vertically */}
          <div className="lg:col-span-7 flex flex-col gap-base">
            {/* Panel 1: Voice Note */}
            <article className="relative bg-surface-ice border border-ink/15 rounded-md p-base flex flex-col gap-md">
              <span className="pointer-events-none absolute top-0 left-0 w-2 h-2 border-t-2 border-l-2 border-navy rounded-tl-sm" aria-hidden="true" />
              <span className="pointer-events-none absolute top-0 right-0 w-2 h-2 border-t-2 border-r-2 border-navy rounded-tr-sm" aria-hidden="true" />
              <span className="pointer-events-none absolute bottom-0 left-0 w-2 h-2 border-b-2 border-l-2 border-navy rounded-bl-sm" aria-hidden="true" />
              <span className="pointer-events-none absolute bottom-0 right-0 w-2 h-2 border-b-2 border-r-2 border-navy rounded-br-sm" aria-hidden="true" />

              <header className="flex items-center justify-between gap-sm pb-sm border-b border-ink/15">
                <div className="flex items-center gap-sm">
                  <span className="material-symbols-outlined text-[20px] text-navy" aria-hidden="true">
                    mic
                  </span>
                  <div>
                    <h2 className="font-headline text-headline-sm text-ink">{t.voiceTitle}</h2>
                    <p className="font-body text-body-sm text-ink/80">
                      {t.voiceDesc}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-xs">
                  <span className="inline-flex items-center gap-xs px-sm py-xs bg-contradicted-bg text-ink border border-contradicted-border rounded-full font-mono text-mono-xs tabular-nums">
                    <span
                      className={`w-2 h-2 rounded-full bg-primary ${
                        recording ? 'animate-telemetry' : ''
                      }`}
                    />
                    <span>{recording ? 'REC LIVE' : audioFile ? 'CLIP READY' : 'STANDBY'}</span>
                  </span>
                  <span className="inline-flex items-center px-sm py-xs bg-surface text-ink border border-ink/15 rounded-sm font-mono text-mono-xs tabular-nums">
                    {formattedTimer}
                  </span>
                </div>
              </header>

              <div className="bg-surface border border-ink/15 rounded-sm p-md flex flex-col gap-md">
                <div className="flex flex-wrap items-center justify-between gap-sm">
                  <div className="flex items-center gap-sm">
                    <button
                      type="button"
                      onClick={() => void handleToggleRecording()}
                      className={`inline-flex items-center gap-xs px-md py-sm border rounded-sm font-label text-label-md transition-colors duration-100 ${
                        recording
                          ? 'bg-primary text-on-primary border-primary hover:bg-primary-hover'
                          : 'bg-navy text-on-navy border-navy hover:bg-navy-hover'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        {recording ? 'stop_circle' : 'graphic_eq'}
                      </span>
                      <span>{recording ? t.stopBtn : t.recordBtn}</span>
                    </button>
                    <label className="inline-flex items-center gap-xs px-md py-sm bg-canvas text-ink border border-ink/15 rounded-sm hover:border-navy cursor-pointer font-label text-label-md">
                      <span className="material-symbols-outlined text-[18px] text-navy" aria-hidden="true">
                        upload_file
                      </span>
                      <span>{t.uploadClip}</span>
                      <input
                        type="file"
                        accept="audio/*"
                        className="sr-only"
                        onChange={(e) => setAudioFile(e.target.files?.[0] ?? null)}
                      />
                    </label>
                  </div>
                  <span className="font-mono text-mono-xs text-muted tabular-nums">
                    {audioFile ? audioFile.name : '48kHz · 2CH PCM · READY'}
                  </span>
                </div>

                {/* Multi-Channel Acoustic Frequency Visualizer with dB ticks & Playhead Scrubber */}
                <div
                  aria-label="Multi-channel acoustic frequency visualizer"
                  className="bg-canvas border border-ink/15 rounded-sm p-sm flex flex-col gap-xs"
                >
                  <div className="flex items-stretch gap-sm">
                    <div
                      className="flex flex-col justify-between py-xs pr-xs border-r border-ink/15 font-mono text-mono-xs text-muted tabular-nums"
                      aria-hidden="true"
                    >
                      <span>0dB</span>
                      <span>-12</span>
                      <span>-24</span>
                    </div>
                    <div className="relative flex-1 flex flex-col justify-center gap-xs py-xs min-w-0">
                      <div className="flex items-end gap-xs h-7">
                        {audioBars.map((pct, i) => (
                          <span
                            key={`l-${i}`}
                            className={`flex-1 rounded-sm transition-all duration-75 ${
                              i < 16 ? 'bg-navy' : 'bg-navy-border'
                            }`}
                            style={{ height: `${Math.max(18, pct)}%` }}
                          />
                        ))}
                      </div>
                      <div className="flex items-start gap-xs h-5">
                        {audioBars.map((pct, i) => (
                          <span
                            key={`r-${i}`}
                            className={`flex-1 rounded-sm transition-all duration-75 ${
                              i < 16 ? 'bg-navy-border' : 'bg-border'
                            }`}
                            style={{ height: `${Math.max(16, Math.round(pct * 0.7))}%` }}
                          />
                        ))}
                      </div>
                      <div
                        className="absolute inset-y-0 left-[68%] w-px bg-navy pointer-events-none flex flex-col items-center"
                        aria-hidden="true"
                      >
                        <span className="w-2 h-2 bg-primary rounded-full -mt-1" />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-xs border-t border-ink/15 font-mono text-mono-xs text-muted tabular-nums">
                    <span>PLAYHEAD {formattedTimer}</span>
                    <span>{audioFile ? audioFile.name.toUpperCase() : 'VERBATIM AUDIO'}</span>
                  </div>
                </div>
              </div>
            </article>

            {/* Panel 2: Photo Evidence (JPEG / PNG / WEBP) */}
            <article className="relative bg-surface-ice border border-ink/15 rounded-md p-base flex flex-col gap-md">
              <span className="pointer-events-none absolute top-0 left-0 w-2 h-2 border-t-2 border-l-2 border-navy rounded-tl-sm" aria-hidden="true" />
              <span className="pointer-events-none absolute top-0 right-0 w-2 h-2 border-t-2 border-r-2 border-navy rounded-tr-sm" aria-hidden="true" />
              <span className="pointer-events-none absolute bottom-0 left-0 w-2 h-2 border-b-2 border-l-2 border-navy rounded-bl-sm" aria-hidden="true" />
              <span className="pointer-events-none absolute bottom-0 right-0 w-2 h-2 border-b-2 border-r-2 border-navy rounded-br-sm" aria-hidden="true" />

              <header className="flex items-center justify-between gap-sm pb-sm border-b border-ink/15">
                <div className="flex items-center gap-sm">
                  <span className="material-symbols-outlined text-[20px] text-navy" aria-hidden="true">
                    photo_camera
                  </span>
                  <div>
                    <h2 className="font-headline text-headline-sm text-ink">
                      2. Photo Evidence (JPEG / PNG / WEBP)
                    </h2>
                    <p className="font-body text-body-sm text-ink/80">
                      Original image bytes and EXIF headers preserved for forensic verification
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-xs px-sm py-xs bg-supported-bg text-supported-text border border-supported-border rounded-full font-mono text-mono-xs">
                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                    verified
                  </span>
                  <span>{photoFile ? 'EXIF QUEUED' : 'EXIF READY'}</span>
                </span>
              </header>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-md items-stretch">
                <div className="sm:col-span-5 relative rounded-sm overflow-hidden border border-ink/15 bg-navy min-h-[164px] flex items-center justify-center">
                  {photoPreviewUrl || demoPhotoFallback ? (
                    <img
                      src={photoPreviewUrl ?? demoPhotoFallback ?? ''}
                      alt="Photo evidence framing preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="font-mono text-mono-xs text-surface-ice">NO PHOTO ATTACHED</span>
                  )}
                  <span className="pointer-events-none absolute top-sm left-sm w-3 h-3 border-t-2 border-l-2 border-surface" aria-hidden="true" />
                  <span className="pointer-events-none absolute top-sm right-sm w-3 h-3 border-t-2 border-r-2 border-surface" aria-hidden="true" />
                  <span className="pointer-events-none absolute bottom-sm left-sm w-3 h-3 border-b-2 border-l-2 border-surface" aria-hidden="true" />
                  <span className="pointer-events-none absolute bottom-sm right-sm w-3 h-3 border-b-2 border-r-2 border-surface" aria-hidden="true" />
                  {exifScanKey > 0 && (
                    <div key={exifScanKey} className="pointer-events-none absolute inset-0">
                      <div className="h-0.5 w-full bg-primary animate-exif-scan" />
                    </div>
                  )}
                  <div className="absolute bottom-xs left-xs right-xs bg-surface border border-navy rounded-sm px-xs py-xs flex items-center justify-between gap-xs">
                    <span className="font-mono text-mono-xs text-ink tabular-nums">
                      {coords ? `${coords.lat}°N ${coords.lon}°E` : 'EXIF GPS CHECK'}
                    </span>
                    <span className="font-mono text-mono-xs text-muted tabular-nums">IST</span>
                  </div>
                </div>

                <div className="sm:col-span-7 flex flex-col justify-between gap-sm bg-surface border border-ink/15 rounded-sm p-md">
                  <div className="flex flex-col gap-xs">
                    <div className="flex items-center justify-between gap-sm">
                      <span className="font-mono text-mono-xs text-ink truncate">
                        {photoFile ? photoFile.name : 'No custom photo selected (optional)'}
                      </span>
                      <span className="font-mono text-mono-xs text-muted tabular-nums">
                        {photoFile ? `${(photoFile.size / (1024 * 1024)).toFixed(2)} MB` : 'MAX 15 MB'}
                      </span>
                    </div>
                    <dl className="grid grid-cols-2 gap-x-md gap-y-xs pt-xs border-t border-ink/15">
                      <div>
                        <dt className="font-label text-label-sm text-muted">EXIF Timestamp</dt>
                        <dd className="font-mono text-mono-xs text-ink tabular-nums">
                          Checked on submit
                        </dd>
                      </div>
                      <div>
                        <dt className="font-label text-label-sm text-muted">Scope Rule</dt>
                        <dd className="font-mono text-mono-xs text-ink">Visible frame only</dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="font-label text-label-sm text-muted">Embedded EXIF GPS</dt>
                        <dd className="font-mono text-mono-xs text-ink tabular-nums">
                          {coords
                            ? `${coords.lat}° N, ${coords.lon}° E · Device GPS`
                            : 'Pillow EXIF IFD inspected deterministically'}
                        </dd>
                      </div>
                    </dl>
                  </div>
                  <div className="flex items-center justify-between gap-sm pt-xs">
                    <label className="inline-flex items-center gap-xs px-md py-xs bg-canvas text-ink border border-ink/15 rounded-sm hover:border-navy cursor-pointer font-label text-label-md">
                      <span className="material-symbols-outlined text-[16px] text-navy" aria-hidden="true">
                        add_a_photo
                      </span>
                      <span>{photoFile ? 'Replace Photo' : 'Attach Photo'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        onChange={(e) => handlePhotoSelected(e.target.files?.[0] ?? null)}
                      />
                    </label>
                    <span className="font-mono text-mono-xs text-muted">SHA-256 LOCKED</span>
                  </div>
                </div>
              </div>
            </article>

            {/* Panel 3: Verbatim Text Update */}
            <article className="bg-surface-ice border border-ink/15 rounded-md p-base flex flex-col gap-md">
              <header className="flex items-center justify-between gap-sm pb-sm border-b border-ink/15">
                <div className="flex items-center gap-sm">
                  <span className="material-symbols-outlined text-[20px] text-navy" aria-hidden="true">
                    edit_note
                  </span>
                  <div>
                    <h2 className="font-headline text-headline-sm text-ink">
                      {t.textTitle}
                    </h2>
                    <p className="font-body text-body-sm text-ink/80">
                      {t.textDesc}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-mono-xs text-ink uppercase">RAW INPUT</span>
              </header>

              <label className="flex flex-col gap-xs">
                <span className="sr-only">Verbatim emergency update</span>
                <textarea
                  rows={4}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  className="w-full p-md bg-surface text-ink placeholder:text-muted-light border border-ink/15 rounded-sm font-body text-body-md focus:outline-none focus:border-navy focus:ring-1 focus:ring-navy"
                  placeholder={t.textPlaceholder}
                />
                <div className="flex flex-wrap items-center justify-between gap-sm pt-xs">
                  <span className="font-body text-body-sm text-ink/80">
                    Claims will be extracted separately for operator verification; original text
                    remains immutable.
                  </span>
                  <span className="font-mono text-mono-xs text-ink tabular-nums">
                    {rawText.length} chars
                  </span>
                </div>
              </label>
            </article>
          </div>

          {/* RIGHT COLUMN (5 cols): Location & GPS Provenance + 2.5D Isometric Map + Submit CTA */}
          <aside className="lg:col-span-5 flex flex-col gap-base">
            <article className="relative bg-surface-ice border border-ink/15 rounded-md p-base flex flex-col gap-md">
              <span className="pointer-events-none absolute top-0 left-0 w-2 h-2 border-t-2 border-l-2 border-navy rounded-tl-sm" aria-hidden="true" />
              <span className="pointer-events-none absolute top-0 right-0 w-2 h-2 border-t-2 border-r-2 border-navy rounded-tr-sm" aria-hidden="true" />
              <span className="pointer-events-none absolute bottom-0 left-0 w-2 h-2 border-b-2 border-l-2 border-navy rounded-bl-sm" aria-hidden="true" />
              <span className="pointer-events-none absolute bottom-0 right-0 w-2 h-2 border-b-2 border-r-2 border-navy rounded-br-sm" aria-hidden="true" />

              <header className="flex items-center justify-between gap-sm pb-sm border-b border-ink/15">
                <div className="flex items-center gap-sm">
                  <span className="material-symbols-outlined text-[20px] text-navy" aria-hidden="true">
                    pin_drop
                  </span>
                  <div>
                    <h2 className="font-headline text-headline-sm text-ink">
                      {t.locationTitle}
                    </h2>
                    <p className="font-body text-body-sm text-ink/80">
                      {t.locationDesc}
                    </p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-xs px-sm py-xs rounded-full border font-mono text-mono-xs ${
                    coords
                      ? 'bg-supported-bg text-supported-text border-supported-border'
                      : 'bg-location-unconfirmed-bg text-location-unconfirmed-text border-location-unconfirmed-border'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-navy animate-telemetry" />
                  <span>{coords ? 'GPS LOCKED' : 'NO GPS PIN'}</span>
                </span>
              </header>

              {/* Street / Landmark Input with Live Address Autocomplete */}
              <div className="relative flex flex-col gap-xs">
                <label className="flex flex-col gap-xs">
                  <span className="font-label text-label-md text-ink">{t.streetLabel}</span>
                  <input
                    type="text"
                    value={locationHint}
                    onFocus={() => setShowSuggestions(true)}
                    onBlur={() => window.setTimeout(() => setShowSuggestions(false), 180)}
                    onChange={(e) => {
                      setLocationHint(e.target.value);
                      setShowSuggestions(true);
                    }}
                    placeholder={t.streetPlaceholder}
                    autoComplete="off"
                    aria-autocomplete="list"
                    aria-expanded={showSuggestions && addressSuggestions.length > 0}
                    className="w-full px-md py-sm bg-surface text-ink placeholder:text-muted-light border border-ink/15 rounded-sm font-body text-body-md focus:outline-none focus:border-navy focus:ring-1 focus:ring-navy"
                  />
                </label>

                {showSuggestions && addressSuggestions.length > 0 && (
                  <ul
                    role="listbox"
                    aria-label="Matching address suggestions"
                    className="absolute left-0 right-0 top-full mt-1 z-30 max-h-52 overflow-y-auto rounded-sm border border-ink/20 bg-surface shadow-md divide-y divide-ink/10"
                  >
                    {addressSuggestions.map((item) => (
                      <li key={`${item.lat}-${item.lon}-${item.label}`}>
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setLocationHint(item.label);
                            setCoords({
                              lat: Number(item.lat.toFixed(5)),
                              lon: Number(item.lon.toFixed(5)),
                            });
                            setShowSuggestions(false);
                          }}
                          className="w-full px-md py-sm text-left hover:bg-canvas flex items-start gap-sm"
                        >
                          <span
                            className="material-symbols-outlined text-[16px] text-navy shrink-0 mt-0.5"
                            aria-hidden="true"
                          >
                            location_on
                          </span>
                          <span className="flex flex-col min-w-0">
                            <span className="font-body text-body-sm text-ink truncate">
                              {item.label}
                            </span>
                            <span className="font-mono text-mono-xs text-muted tabular-nums">
                              {item.lat.toFixed(4)}° N, {item.lon.toFixed(4)}° E
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Full-Width Deep Navy Attach Live GPS Button + Coordinate Well */}
              <div className="flex flex-col gap-sm">
                <button
                  type="button"
                  onClick={handleCaptureGps}
                  className="w-full inline-flex items-center justify-center gap-sm px-base py-md bg-navy text-on-navy border border-navy rounded-sm hover:bg-navy-hover transition-colors duration-100"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    my_location
                  </span>
                  <span className="font-label text-label-lg">{t.attachGps}</span>
                </button>

                <div className="bg-surface border border-ink/15 rounded-sm px-md py-sm flex items-center justify-between gap-sm">
                  <span className="font-mono text-mono-sm text-ink tabular-nums">
                    {coords ? `${coords.lat}° N, ${coords.lon}° E` : 'Coordinates not attached'}
                  </span>
                  <span className="font-mono text-mono-xs text-muted tabular-nums">
                    {coords ? 'WGS84 LOCKED' : 'OPTIONAL'}
                  </span>
                </div>
              </div>

              {/* Real Interactive OpenStreetMap & Sector Preview */}
              <div className="flex flex-col gap-xs">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-ink">
                    {t.mapTitle}
                  </span>
                  <span className="font-mono text-mono-xs text-ink">
                    {detail.incident.region.toUpperCase()}
                  </span>
                </div>
                <GeoMapCanvas
                  reports={detail.reports}
                  claims={detail.claims}
                  region={detail.incident.region}
                  selectedReportId={selectedMapReportId}
                  onSelectReport={(rid) => {
                    setSelectedMapReportId(rid);
                    setCoords(null);
                  }}
                  focusCoords={coords ? { ...coords, label: locationHint } : null}
                  compact
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-sm border border-contradicted-border bg-contradicted-bg p-sm font-body text-body-sm text-contradicted-text"
                >
                  {error}
                </div>
              )}

              {/* Primary Submission CTA: Full-Width Coral Red */}
              <footer className="pt-md border-t border-ink/15 flex flex-col gap-sm">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-sm px-base py-md bg-primary text-on-primary border border-primary rounded-sm hover:bg-primary-hover disabled:opacity-50 transition-colors duration-100"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    send
                  </span>
                  <span className="font-label text-label-lg font-semibold">
                    {submitting ? t.submittingBtn : t.submitBtn}
                  </span>
                </button>
                <p className="font-body text-body-sm text-ink/80 text-center">
                  Generates an immutable receipt ID. Reports enter human-in-the-loop verification
                  immediately.
                </p>
              </footer>
            </article>
          </aside>
        </form>
      </main>
    </div>
  );
}
