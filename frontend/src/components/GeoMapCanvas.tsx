import { useMemo } from 'react';
import { ExternalLink, MapPin, MapPinOff } from 'lucide-react';
import type { ClaimRecord, ReportRecord } from '../types';

interface GeoMapCanvasProps {
  reports: ReportRecord[];
  claims: ClaimRecord[];
  region: string;
  selectedReportId?: string | null;
  onSelectReport?: (reportId: string) => void;
  showConfirmed?: boolean;
  showUncertain?: boolean;
  compact?: boolean;
  tilted?: boolean;
  crosshair?: boolean;
  focusCoords?: { lat: number; lon: number; label?: string } | null;
}

interface PlottedMarker {
  id: string;
  label: string;
  sublabel: string;
  lat: number;
  lon: number;
  confirmed: boolean;
  modality: string;
}

/** Resolve real Chennai / Tamil Nadu coordinates for known street hints when GPS EXIF is absent. */
function resolveRealCoordinates(
  report: ReportRecord,
  index: number
): { lat: number; lon: number; confirmed: boolean } {
  if (report.exif?.has_gps && report.exif.latitude !== null && report.exif.longitude !== null) {
    return { lat: report.exif.latitude, lon: report.exif.longitude, confirmed: true };
  }
  if (report.latitude !== null && report.longitude !== null) {
    return { lat: report.latitude, lon: report.longitude, confirmed: true };
  }

  const hint = `${report.location_hint ?? ''} ${report.raw_text ?? ''}`.toLowerCase();
  if (hint.includes('north') && hint.includes('railway')) {
    return { lat: 13.0052, lon: 80.2054, confirmed: false };
  }
  if (hint.includes('railway')) {
    const corridor: Array<[number, number]> = [
      [12.9975, 80.2006],
      [13.0014, 80.2028],
      [13.0052, 80.2054],
    ];
    const [lat, lon] = corridor[index % corridor.length];
    return { lat, lon, confirmed: false };
  }
  if (hint.includes('adyar')) return { lat: 13.0067, lon: 80.2565, confirmed: false };
  if (hint.includes('velachery')) return { lat: 12.9815, lon: 80.218, confirmed: false };
  if (hint.includes('guindy')) return { lat: 13.0067, lon: 80.2206, confirmed: false };
  if (hint.includes('t nagar') || hint.includes('t. nagar')) return { lat: 13.0418, lon: 80.2341, confirmed: false };
  if (hint.includes('anna nagar')) return { lat: 13.085, lon: 80.2101, confirmed: false };
  if (hint.includes('mount road') || hint.includes('anna salai')) return { lat: 13.0604, lon: 80.2496, confirmed: false };
  if (hint.includes('tambaram')) return { lat: 12.9249, lon: 80.1, confirmed: false };

  return {
    lat: 12.9975 + index * 0.0032,
    lon: 80.2006 + index * 0.0028,
    confirmed: false,
  };
}

function buildGoogleMapsEmbedUrl(lat: number, lon: number, zoom = 16): string {
  return `https://maps.google.com/maps?q=${lat.toFixed(5)},${lon.toFixed(5)}&t=&z=${zoom}&ie=UTF8&iwloc=&output=embed`;
}

export function GeoMapCanvas({
  reports,
  region,
  selectedReportId = null,
  onSelectReport,
  showConfirmed = true,
  showUncertain = true,
  compact = false,
  focusCoords = null,
}: GeoMapCanvasProps) {
  const markers = useMemo<PlottedMarker[]>(() => {
    return reports.map((r, idx) => {
      const resolved = resolveRealCoordinates(r, idx);
      return {
        id: r.id,
        label: r.location_hint || 'Railway Road, Chennai (Approx)',
        sublabel: `${r.id} · ${r.modality.toUpperCase()}`,
        lat: resolved.lat,
        lon: resolved.lon,
        confirmed: resolved.confirmed,
        modality: r.modality,
      };
    });
  }, [reports]);

  const visibleMarkers = markers.filter((m) =>
    m.confirmed ? showConfirmed : showUncertain
  );

  const activeMarker =
    visibleMarkers.find((m) => m.id === selectedReportId) ?? visibleMarkers[0] ?? null;

  const mapLat = focusCoords?.lat ?? activeMarker?.lat ?? 12.9975;
  const mapLon = focusCoords?.lon ?? activeMarker?.lon ?? 80.2006;
  const activeLabel = focusCoords?.label ?? activeMarker?.label ?? region;
  const gmapsEmbedUrl = buildGoogleMapsEmbedUrl(mapLat, mapLon, compact ? 15 : 16);
  const gmapsDirectLink = `https://www.google.com/maps/search/?api=1&query=${mapLat.toFixed(5)},${mapLon.toFixed(5)}`;

  return (
    <div
      className={`relative w-full overflow-hidden rounded-[6px] border border-[#0F1E3C]/15 bg-[#E8F1F7] flex flex-col ${
        compact ? 'h-[240px] sm:h-[265px]' : 'h-full min-h-[340px] lg:min-h-[440px]'
      }`}
    >
      {/* Real Interactive Google Maps Viewport */}
      <div className="relative flex-1 w-full min-h-[165px]">
        <iframe
          key={`${mapLat.toFixed(4)}-${mapLon.toFixed(4)}`}
          title={`Live Google Map for ${activeLabel}`}
          src={gmapsEmbedUrl}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="w-full h-full border-0 block"
        />

        {/* Top-Right Live Coordinates & Open in Google Maps Link */}
        <div className="absolute top-2 right-2 z-10 flex items-center gap-1.5 rounded-[4px] border border-[#0F1E3C]/20 bg-white/95 px-2 py-1 font-mono-code text-[10px] font-semibold text-[#0F1E3C] shadow-sm">
          <span>
            {mapLat.toFixed(4)}° N, {mapLon.toFixed(4)}° E
          </span>
          <a
            href={gmapsDirectLink}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open location in Google Maps"
            className="text-[#0F1E3C] hover:text-[#C93B32]"
          >
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      {/* Interactive Report Location Switcher Bar (Click any report to jump Google Maps) */}
      <div className="bg-white/95 border-t border-[#0F1E3C]/15 px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {visibleMarkers.map((m) => {
            const isSelected = !focusCoords && activeMarker?.id === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectReport?.(m.id)}
                aria-pressed={isSelected}
                aria-label={`${m.sublabel}: ${m.confirmed ? 'GPS CONFIRMED' : 'UNCONFIRMED ZONE'} at ${m.label}`}
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-[4px] border text-left font-mono-code text-[10px] transition-colors ${
                  isSelected
                    ? 'bg-[#0F1E3C] text-white border-[#0F1E3C]'
                    : m.confirmed
                      ? 'bg-[#E0F2FE] text-[#0F1E3C] border-[#7DD3FC] hover:bg-[#BAE6FD]'
                      : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] hover:bg-[#FEF3C7]'
                }`}
              >
                {m.confirmed ? (
                  <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                ) : (
                  <MapPinOff className="h-3 w-3 shrink-0" aria-hidden="true" />
                )}
                <span className="font-bold">{m.id}</span>
                <span className="opacity-85">
                  {m.confirmed ? 'GPS CONFIRMED' : 'UNCONFIRMED ZONE'}
                </span>
              </button>
            );
          })}
        </div>

        <span className="font-mono-code text-[10px] text-[#475569] uppercase truncate max-w-full sm:max-w-[220px]">
          GOOGLE MAPS · {activeLabel}
        </span>
      </div>
    </div>
  );
}
