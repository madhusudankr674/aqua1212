import { useState, type MouseEvent } from 'react';
import { Loader2, MapPin, Navigation } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

interface LocationPickerProps {
  latitude: number | null;
  longitude: number | null;
  onChange: (lat: number | null, lng: number | null) => void;
}

const DEFAULT_CENTER = { lat: 13.3409, lng: 77.101 }; // Karnataka community default bounds
const SPAN_LAT = 0.04;
const SPAN_LNG = 0.05;

export function LocationPicker({ latitude, longitude, onChange }: LocationPickerProps) {
  const { t } = useLanguage();
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const handleUseGps = () => {
    setGeoError(null);
    if (!('geolocation' in navigator)) {
      setGeoError('GPS geolocation is not supported by this browser. Enter coordinates manually or click the grid.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange(Number(pos.coords.latitude.toFixed(6)), Number(pos.coords.longitude.toFixed(6)));
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setGeoError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was denied. Please enter your nearest landmark manually.'
            : 'Unable to acquire GPS signal right now. You can click the grid or enter coordinates manually.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const handleGridClick = (event: MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const relX = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const relY = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    const centerLat = latitude ?? DEFAULT_CENTER.lat;
    const centerLng = longitude ?? DEFAULT_CENTER.lng;
    const nextLat = Number((centerLat + (0.5 - relY) * SPAN_LAT).toFixed(6));
    const nextLng = Number((centerLng + (relX - 0.5) * SPAN_LNG).toFixed(6));
    onChange(nextLat, nextLng);
  };

  const pinLeft =
    longitude !== null ? '50%' : '50%';
  const pinTop =
    latitude !== null ? '50%' : '50%';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleUseGps}
          disabled={locating}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-semibold text-sky-900 transition-colors hover:bg-sky-100 disabled:opacity-60 cursor-pointer"
        >
          {locating ? (
            <Loader2 className="h-4 w-4 animate-spin text-sky-700" aria-hidden="true" />
          ) : (
            <Navigation className="h-4 w-4 text-sky-700" aria-hidden="true" />
          )}
          <span>{locating ? t.report.gpsLoading : t.report.gpsBtn}</span>
        </button>

        {latitude !== null && longitude !== null && (
          <button
            type="button"
            onClick={() => onChange(null, null)}
            className="text-xs font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900 cursor-pointer"
          >
            Clear pin
          </button>
        )}
      </div>

      {geoError && (
        <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {geoError}
        </p>
      )}

      <div
        role="button"
        tabIndex={0}
        onClick={handleGridClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onChange(DEFAULT_CENTER.lat, DEFAULT_CENTER.lng);
          }
        }}
        aria-label="Interactive ward coordinate picker grid"
        className="relative h-40 w-full overflow-hidden rounded-xl border border-sky-200 bg-gradient-to-br from-sky-50 via-cyan-50/70 to-teal-50/70 cursor-crosshair select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
      >
        <svg className="absolute inset-0 h-full w-full text-sky-900/10" aria-hidden="true">
          <defs>
            <pattern id="aqua-grid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M 32 0 L 0 0 0 32" fill="none" stroke="currentColor" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#aqua-grid)" />
        </svg>

        {latitude !== null && longitude !== null ? (
          <div
            className="absolute -translate-x-1/2 -translate-y-full pointer-events-none flex flex-col items-center"
            style={{ left: pinLeft, top: pinTop }}
          >
            <MapPin className="h-7 w-7 fill-sky-700 text-white drop-shadow-sm" aria-hidden="true" />
            <span className="mt-0.5 rounded bg-slate-900/90 px-2 py-0.5 font-mono text-[11px] font-medium text-white tabular-nums whitespace-nowrap">
              {latitude.toFixed(5)}, {longitude.toFixed(5)}
            </span>
          </div>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-center px-4">
            <MapPin className="h-5 w-5 text-sky-700" aria-hidden="true" />
            <p className="text-xs font-medium text-slate-700">
              Tap to drop an optional GPS pin, or use your current location above
            </p>
          </div>
        )}
      </div>

      <p className="text-xs text-slate-600">{t.report.manualCoordsHint}</p>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="aqua-lat" className="block text-xs font-semibold text-slate-700 mb-1">
            {t.report.latLabel}
          </label>
          <input
            id="aqua-lat"
            type="number"
            step="any"
            value={latitude ?? ''}
            onChange={(e) => {
              const v = e.target.value;
              onChange(v === '' ? null : Number(v), longitude);
            }}
            placeholder="13.340900"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
          />
        </div>
        <div>
          <label htmlFor="aqua-lng" className="block text-xs font-semibold text-slate-700 mb-1">
            {t.report.lngLabel}
          </label>
          <input
            id="aqua-lng"
            type="number"
            step="any"
            value={longitude ?? ''}
            onChange={(e) => {
              const v = e.target.value;
              onChange(latitude, v === '' ? null : Number(v));
            }}
            placeholder="77.101000"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
          />
        </div>
      </div>
    </div>
  );
}
