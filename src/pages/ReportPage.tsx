import { useEffect, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  LogIn,
  RefreshCw,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { DisclaimerBanner } from '../components/DisclaimerBanner';
import { LocationPicker } from '../components/LocationPicker';
import { MediaImage } from '../components/MediaImage';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { createComplaint } from '../lib/complaints';
import {
  compressImageFile,
  uploadSinglePhoto,
  validateSelectedImages,
} from '../lib/imageUpload';
import {
  extractLast4Digits,
  formatBytes,
  generateComplaintId,
  ISSUE_CATEGORIES,
  MAX_PHOTOS_PER_REPORT,
  validateComplaintInput,
  WARDS,
  type ComplaintRecord,
  type CompressedPhoto,
  type IssueCategory,
  type Ward,
} from '../types/aqua';

function getCurrentLocalDateTime(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 16);
}

const PROVIDER_LABELS: Record<string, string> = {
  'vercel-blob': 'Vercel Blob CDN',
  cloudinary: 'Cloudinary CDN',
  'firebase-storage': 'Firebase Storage',
  'firestore-media': 'Cloud Database',
};

export function ReportPage() {
  const { t } = useLanguage();
  const { firebaseUser, profile, signingIn, authError, signInWithGoogle } = useAuth();

  const [citizenName, setCitizenName] = useState('');
  const [mobile, setMobile] = useState('');
  const [ward, setWard] = useState<Ward>('Ward 1');
  const [locality, setLocality] = useState('');
  const [category, setCategory] = useState<IssueCategory>('Muddy or cloudy water');
  const [observationDate, setObservationDate] = useState(getCurrentLocalDateTime);
  const [continuingIssue, setContinuingIssue] = useState(true);
  const [description, setDescription] = useState('');
  const [landmark, setLandmark] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);

  const [photos, setPhotos] = useState<CompressedPhoto[]>([]);
  const [compressing, setCompressing] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittingStage, setSubmittingStage] = useState<'idle' | 'uploading' | 'saving'>('idle');
  const [submittedRecord, setSubmittedRecord] = useState<ComplaintRecord | null>(null);

  useEffect(() => {
    if (profile) {
      setCitizenName((prev) => prev || profile.name || '');
      setMobile((prev) => prev || profile.mobile || '');
      if (profile.locality) {
        setLocality((prev) => prev || profile.locality);
      }
    }
  }, [profile]);

  const processSelectedFiles = async (fileList: File[]) => {
    if (fileList.length === 0) return;
    const validationErr = validateSelectedImages(photos.length, fileList);
    if (validationErr) {
      setPhotoError(validationErr);
      return;
    }

    setPhotoError(null);
    setCompressing(true);
    try {
      const compressed = await Promise.all(fileList.map((file) => compressImageFile(file)));
      setPhotos((prev) => [...prev, ...compressed].slice(0, MAX_PHOTOS_PER_REPORT));
    } catch (err) {
      setPhotoError(
        err instanceof Error
          ? err.message
          : 'Unable to optimize selected photograph. Please try a JPG, JPEG, or PNG image.'
      );
    } finally {
      setCompressing(false);
    }
  };

  const handleFileInputChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files || []);
    event.target.value = '';
    await processSelectedFiles(selected);
  };

  const handleDrop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (compressing || submittingStage !== 'idle' || photos.length >= MAX_PHOTOS_PER_REPORT) return;
    const dropped = Array.from(event.dataTransfer.files || []);
    await processSelectedFiles(dropped);
  };

  const handleRemovePhoto = (id: string) => {
    setPhotos((prev) => prev.filter((item) => item.id !== id));
    setPhotoError(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitError(null);

    if (!firebaseUser) {
      // Allow direct submission without requiring Google Sign-In (avoids auth/unauthorized-domain blockers)
    }

    const input = {
      citizenName,
      mobile,
      ward,
      locality,
      category,
      description,
      latitude,
      longitude,
      landmark,
      observationDate,
      continuingIssue,
    };

    const errors = validateComplaintInput(input);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setSubmitError('Please review the highlighted fields before submitting.');
      return;
    }

    const complaintId = generateComplaintId(ward);
    const uploadedUrls: string[] = [];
    const storageProviders: string[] = [];

    try {
      if (photos.length > 0) {
        setSubmittingStage('uploading');
        for (const photo of photos) {
          setPhotos((prev) =>
            prev.map((p) =>
              p.id === photo.id
                ? { ...p, uploadStatus: 'uploading', uploadProgress: 10, errorMessage: undefined }
                : p
            )
          );

          try {
            const result = await uploadSinglePhoto(complaintId, photo, (pct) => {
              setPhotos((prev) =>
                prev.map((p) =>
                  p.id === photo.id ? { ...p, uploadProgress: pct } : p
                )
              );
            });
            uploadedUrls.push(result.url);
            storageProviders.push(result.provider);
            setPhotos((prev) =>
              prev.map((p) =>
                p.id === photo.id
                  ? {
                      ...p,
                      uploadStatus: 'uploaded',
                      uploadProgress: 100,
                      uploadedUrl: result.url,
                      provider: result.provider,
                    }
                  : p
              )
            );
          } catch (uploadErr) {
            const msg =
              uploadErr instanceof Error ? uploadErr.message : 'Image upload failed. Please retry.';
            setPhotos((prev) =>
              prev.map((p) =>
                p.id === photo.id ? { ...p, uploadStatus: 'error', errorMessage: msg } : p
              )
            );
            throw uploadErr;
          }
        }
      }

      setSubmittingStage('saving');
      const created = await createComplaint({
        complaintId,
        citizenUid: firebaseUser?.uid || 'guest',
        input,
        imageUrls: uploadedUrls,
        imageStorageProviders: storageProviders,
      });
      setSubmittedRecord(created);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Unable to submit report. Please check your connection and try again.'
      );
    } finally {
      setSubmittingStage('idle');
    }
  };

  const handleReset = () => {
    setPhotos([]);
    setPhotoError(null);
    setDescription('');
    setLandmark('');
    setLatitude(null);
    setLongitude(null);
    setObservationDate(getCurrentLocalDateTime());
    setSubmittedRecord(null);
    setFieldErrors({});
    setSubmitError(null);
  };

  if (submittedRecord) {
    const last4 = extractLast4Digits(submittedRecord.mobile);
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="aqua-surface rounded-2xl border border-emerald-200 p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900">{t.report.successTitle}</h1>
              <p className="mt-1 text-sm text-slate-600">{t.report.successSubtitle}</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-4">
              <p className="text-xs font-medium text-slate-600">{t.report.complaintIdLabel}</p>
              <p className="mt-1 font-mono text-lg font-bold text-sky-900 tabular-nums select-all">
                {submittedRecord.complaintId}
              </p>
            </div>
            <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-4">
              <p className="text-xs font-medium text-slate-600">{t.report.verifyHintLabel}</p>
              <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">{last4}</p>
            </div>
          </div>

          {submittedRecord.imageUrls.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-slate-700">
                Permanently Attached Photographs ({submittedRecord.imageUrls.length})
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                {submittedRecord.imageUrls.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="overflow-hidden rounded-xl border border-sky-200 bg-sky-50"
                  >
                    <div className="h-32 w-full">
                      <MediaImage src={url} alt={`Submitted evidence photo ${idx + 1}`} />
                    </div>
                    {submittedRecord.imageStorageProviders?.[idx] && (
                      <p className="px-2.5 py-1.5 text-[11px] font-medium text-emerald-800 bg-emerald-50 border-t border-emerald-100">
                        Saved · {PROVIDER_LABELS[submittedRecord.imageStorageProviders[idx]] || 'Permanent Storage'}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to={`/track?id=${encodeURIComponent(submittedRecord.complaintId)}&v=${encodeURIComponent(last4)}`}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-sky-700 px-6 py-2.5 text-sm font-semibold text-white hover:bg-sky-800"
            >
              {t.report.trackNowBtn}
            </Link>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>{t.report.reportAnotherBtn}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isBusy = compressing || submittingStage !== 'idle';

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">{t.report.title}</h1>
        <p className="text-sm text-slate-700 sm:text-base">{t.report.subtitle}</p>
      </div>

      <DisclaimerBanner compact />

      {!firebaseUser && (
        <div className="aqua-surface rounded-2xl border border-sky-200 p-4 sm:p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <h2 className="font-display text-sm font-bold text-slate-900">
              Direct Reporting Enabled — Google Sign-In is Optional
            </h2>
            <p className="text-xs text-slate-600">
              You can upload photos and submit your report right away below, or optionally sign in with Google to sync reports across devices.
            </p>
            {authError && (
              <p role="alert" className="text-xs font-medium text-amber-800 pt-1">
                {authError} You can still submit your report directly below without signing in.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            disabled={signingIn}
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg border border-sky-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-sky-50 disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            {signingIn ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4 text-sky-700" />}
            <span>{signingIn ? 'Signing in...' : 'Optional: Sign in'}</span>
          </button>
        </div>
      )}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="aqua-surface rounded-2xl border border-sky-200/80 p-6 sm:p-8 space-y-8 shadow-xs"
      >
        {/* Section 1: Citizen Details */}
        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900 border-b border-sky-200/70 pb-2">
            {t.report.citizenSection}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="report-name" className="block text-xs font-semibold text-slate-700 mb-1">
                {t.report.nameLabel} *
              </label>
              <input
                id="report-name"
                type="text"
                value={citizenName}
                onChange={(e) => setCitizenName(e.target.value)}
                required
                placeholder="e.g. Ramesh Kumar"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
              />
              {fieldErrors.citizenName && <p className="mt-1 text-xs text-rose-700">{fieldErrors.citizenName}</p>}
            </div>

            <div>
              <label htmlFor="report-mobile" className="block text-xs font-semibold text-slate-700 mb-1">
                {t.report.mobileLabel} *
              </label>
              <input
                id="report-mobile"
                type="tel"
                inputMode="numeric"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                required
                placeholder="e.g. 9876543210"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
              />
              {fieldErrors.mobile && <p className="mt-1 text-xs text-rose-700">{fieldErrors.mobile}</p>}
            </div>

            <div>
              <label htmlFor="report-ward" className="block text-xs font-semibold text-slate-700 mb-1">
                {t.report.wardLabel} *
              </label>
              <select
                id="report-ward"
                value={ward}
                onChange={(e) => setWard(e.target.value as Ward)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
              >
                {WARDS.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="report-locality" className="block text-xs font-semibold text-slate-700 mb-1">
                {t.report.localityLabel}
              </label>
              <input
                id="report-locality"
                type="text"
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
                placeholder="e.g. Gubbi Town / Cross Road"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
              />
              {fieldErrors.locality && <p className="mt-1 text-xs text-rose-700">{fieldErrors.locality}</p>}
            </div>
          </div>
        </section>

        {/* Section 2: Water Observation Details */}
        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900 border-b border-sky-200/70 pb-2">
            {t.report.observationSection}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="report-category" className="block text-xs font-semibold text-slate-700 mb-1">
                {t.report.categoryLabel} *
              </label>
              <select
                id="report-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as IssueCategory)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
              >
                {ISSUE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {t.categories[cat] || cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="report-date" className="block text-xs font-semibold text-slate-700 mb-1">
                {t.report.dateLabel} *
              </label>
              <input
                id="report-date"
                type="datetime-local"
                value={observationDate}
                onChange={(e) => setObservationDate(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={continuingIssue}
              onChange={(e) => setContinuingIssue(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
            />
            <span>{t.report.continuingLabel}</span>
          </label>

          <div>
            <label htmlFor="report-description" className="block text-xs font-semibold text-slate-700 mb-1">
              {t.report.descriptionLabel} *
            </label>
            <textarea
              id="report-description"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              placeholder="Describe colour, smell, duration, affected households, or pipeline leak location..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
            />
            {fieldErrors.description && <p className="mt-1 text-xs text-rose-700">{fieldErrors.description}</p>}
          </div>
        </section>

        {/* Section 3: Location & Landmark */}
        <section className="space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900 border-b border-sky-200/70 pb-2">
            {t.report.locationSection}
          </h2>
          <div>
            <label htmlFor="report-landmark" className="block text-xs font-semibold text-slate-700 mb-1">
              {t.report.landmarkLabel} *
            </label>
            <input
              id="report-landmark"
              type="text"
              value={landmark}
              onChange={(e) => setLandmark(e.target.value)}
              required
              placeholder="e.g. Near Government Primary School Overhead Tank"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
            />
            {fieldErrors.landmark && <p className="mt-1 text-xs text-rose-700">{fieldErrors.landmark}</p>}
          </div>

          <LocationPicker
            latitude={latitude}
            longitude={longitude}
            onChange={(lat, lng) => {
              setLatitude(lat);
              setLongitude(lng);
            }}
          />
          {fieldErrors.coordinates && <p className="text-xs text-rose-700">{fieldErrors.coordinates}</p>}
        </section>

        {/* Section 4: Fixed Supporting Photographs Uploader */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-sky-200/70 pb-2">
            <h2 className="font-display text-lg font-bold text-slate-900">{t.report.photosSection}</h2>
            <span className="font-mono text-xs font-medium text-slate-600 tabular-nums">
              {photos.length}/{MAX_PHOTOS_PER_REPORT} attached
            </span>
          </div>

          <p className="text-xs text-slate-600">{t.report.photosHint}</p>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!isBusy && photos.length < MAX_PHOTOS_PER_REPORT) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => void handleDrop(e)}
            className={`rounded-xl border-2 border-dashed p-5 transition-colors ${
              isDragging
                ? 'border-sky-600 bg-sky-50'
                : 'border-sky-200 bg-sky-50/45'
            }`}
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white border border-sky-200 text-sky-700">
                  {compressing ? (
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  ) : (
                    <UploadCloud className="h-5 w-5" aria-hidden="true" />
                  )}
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {compressing
                      ? 'Optimizing photograph for upload...'
                      : photos.length >= MAX_PHOTOS_PER_REPORT
                        ? 'Maximum 3 photographs attached'
                        : 'Add JPG, JPEG, PNG, or WebP evidence'}
                  </p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Drag and drop here on desktop, or use Camera / Gallery on mobile.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <label
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-sky-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800 whitespace-nowrap ${
                    isBusy || photos.length >= MAX_PHOTOS_PER_REPORT
                      ? 'opacity-50 pointer-events-none'
                      : 'cursor-pointer'
                  }`}
                >
                  <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t.report.cameraBtn}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    capture="environment"
                    disabled={isBusy || photos.length >= MAX_PHOTOS_PER_REPORT}
                    onChange={(e) => void handleFileInputChange(e)}
                    className="sr-only"
                  />
                </label>

                <label
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-sky-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-sky-50 whitespace-nowrap ${
                    isBusy || photos.length >= MAX_PHOTOS_PER_REPORT
                      ? 'opacity-50 pointer-events-none'
                      : 'cursor-pointer'
                  }`}
                >
                  <ImagePlus className="h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
                  <span>{t.report.galleryBtn}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                    multiple
                    disabled={isBusy || photos.length >= MAX_PHOTOS_PER_REPORT}
                    onChange={(e) => void handleFileInputChange(e)}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
          </div>

          {photoError && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-700" aria-hidden="true" />
              <span>{photoError}</span>
            </p>
          )}

          {photos.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-3">
              {photos.map((photo, index) => (
                <div
                  key={photo.id}
                  className={`overflow-hidden rounded-xl border bg-white ${
                    photo.uploadStatus === 'error'
                      ? 'border-rose-300'
                      : photo.uploadStatus === 'uploaded'
                        ? 'border-emerald-300'
                        : 'border-sky-200'
                  }`}
                >
                  <div className="relative h-40 bg-slate-100">
                    <img
                      src={photo.dataUrl}
                      alt={`Water observation preview ${index + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(photo.id)}
                      disabled={submittingStage !== 'idle'}
                      aria-label={`Remove photograph ${index + 1}`}
                      className="absolute right-2 top-2 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900/80 text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>

                    {photo.uploadStatus === 'uploading' && (
                      <div className="absolute inset-x-0 bottom-0 bg-slate-900/80 px-3 py-2 text-white">
                        <div className="flex items-center justify-between text-[11px] font-medium mb-1">
                          <span>Uploading...</span>
                          <span className="font-mono tabular-nums">{photo.uploadProgress}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/25">
                          <div
                            className="h-full bg-sky-400 transition-all duration-200"
                            style={{ width: `${photo.uploadProgress}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {photo.uploadStatus === 'uploaded' && (
                      <div className="absolute bottom-2 left-2 rounded-md bg-emerald-700/95 px-2 py-0.5 text-[11px] font-semibold text-white">
                        Uploaded
                      </div>
                    )}
                  </div>

                  <div className="space-y-1 px-3 py-2 text-xs text-slate-600">
                    <p className="truncate font-medium text-slate-800">{photo.fileName}</p>
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                      <span>
                        {formatBytes(photo.originalSize)} → {formatBytes(photo.compressedSize)}
                      </span>
                      <span className="font-semibold text-emerald-700">-{photo.reductionPercent}%</span>
                    </div>
                    <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                      {photo.width}×{photo.height} px · JPEG
                    </p>
                    {photo.errorMessage && (
                      <p className="text-[11px] font-medium text-rose-700 pt-0.5">{photo.errorMessage}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {submitError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
          >
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-700 mt-0.5" aria-hidden="true" />
            <span>{submitError}</span>
          </div>
        )}

        <div className="pt-2 flex flex-wrap items-center gap-4">
          <button
            type="submit"
            disabled={isBusy}
            className="w-full sm:w-auto inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-sky-700 px-8 py-3 text-sm font-semibold text-white transition-colors hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            {submittingStage !== 'idle' && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>
              {submittingStage === 'uploading'
                ? t.report.uploadingBtn
                : submittingStage === 'saving'
                  ? t.report.submittingBtn
                  : t.report.submitBtn}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
