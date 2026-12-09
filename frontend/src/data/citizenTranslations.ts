export const LANGUAGES = [
  { id: 'en', label: 'English' },
  { id: 'ta', label: 'தமிழ்' },
  { id: 'ta/en', label: 'Tamil + English' },
  { id: 'hi', label: 'हिन्दी' },
] as const;

export type LangId = (typeof LANGUAGES)[number]['id'];

export interface CitizenCopy {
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

export const COPY: Record<LangId, CitizenCopy> = {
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

export interface AddressSuggestion {
  label: string;
  lat: number;
  lon: number;
}

export const LOCAL_ADDRESS_PRESETS: AddressSuggestion[] = [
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

export const CATEGORIES = [
  { label: 'Monsoon Flooding', icon: 'flood' },
  { label: 'Road Blocked', icon: 'block' },
  { label: 'Medical Aid', icon: 'medical_services' },
  { label: 'Stranded Residents', icon: 'groups' },
  { label: 'Utility / Power Hazard', icon: 'bolt' },
] as const;

export function isMeaninglessGibberish(text: string): boolean {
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
