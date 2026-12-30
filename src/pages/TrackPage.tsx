import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Clock, Loader2, Search } from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { fetchMyComplaints, getRecentReceipts, lookupPublicComplaint, type LocalReceipt } from '../lib/complaints';
import {
  COMPLAINT_STATUSES,
  extractLast4Digits,
  getStatusStyle,
  type ComplaintRecord,
  type PublicComplaintTracking,
} from '../types/aqua';

export function TrackPage() {
  const { t } = useLanguage();
  const { firebaseUser } = useAuth();
  const [searchParams] = useSearchParams();

  const [complaintId, setComplaintId] = useState(searchParams.get('id') || '');
  const [last4, setLast4] = useState(searchParams.get('v') || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PublicComplaintTracking | null>(null);

  const [myReports, setMyReports] = useState<ComplaintRecord[]>([]);
  const [recentReceipts, setRecentReceipts] = useState<LocalReceipt[]>([]);
  const [loadingMine, setLoadingMine] = useState(false);

  const runSearch = async (id: string, verify: string) => {
    setError(null);
    setResult(null);
    if (!id.trim() || verify.replace(/\D/g, '').length !== 4) {
      setError('Enter a valid Complaint ID and the last 4 digits of your mobile number.');
      return;
    }
    setLoading(true);
    try {
      const response = await lookupPublicComplaint(id, verify);
      if (response.status === 'not_found') {
        setError(t.track.notFound);
      } else if (response.status === 'mismatch') {
        setError('The last 4 mobile digits did not match that Complaint ID.');
      } else {
        setResult(response.record);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify complaint right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const preId = searchParams.get('id');
    const preV = searchParams.get('v');
    if (preId && preV) {
      setComplaintId(preId);
      setLast4(preV);
      void runSearch(preId, preV);
    }
  }, [searchParams]);

  useEffect(() => {
    setRecentReceipts(getRecentReceipts());
    if (!firebaseUser) {
      setMyReports([]);
      return;
    }
    setLoadingMine(true);
    fetchMyComplaints(firebaseUser.uid)
      .then(setMyReports)
      .catch(() => setMyReports([]))
      .finally(() => setLoadingMine(false));
  }, [firebaseUser]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void runSearch(complaintId, last4);
  };

  const currentIdx = result ? COMPLAINT_STATUSES.indexOf(result.status) : -1;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">{t.track.title}</h1>
        <p className="text-sm text-slate-700 sm:text-base">{t.track.subtitle}</p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="aqua-surface rounded-2xl border border-sky-200/80 p-6 space-y-4 shadow-xs"
      >
        <div className="grid gap-4 sm:grid-cols-12">
          <div className="sm:col-span-6">
            <label htmlFor="track-id" className="block text-xs font-semibold text-slate-700 mb-1">
              {t.track.complaintIdLabel}
            </label>
            <input
              id="track-id"
              type="text"
              value={complaintId}
              onChange={(e) => setComplaintId(e.target.value.toUpperCase())}
              placeholder="e.g. AQ-2026-W1-ABCD1234"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono uppercase text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="track-last4" className="block text-xs font-semibold text-slate-700 mb-1">
              {t.track.mobileLast4Label}
            </label>
            <input
              id="track-last4"
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={last4}
              onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="3210"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
            />
          </div>
          <div className="sm:col-span-3 flex items-end">
            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-sky-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-60 cursor-pointer"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              <span>{loading ? t.track.searchingBtn : t.track.searchBtn}</span>
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-700" />
            <span>{error}</span>
          </p>
        )}
      </form>

      {result && (
        <div className="aqua-surface rounded-2xl border border-sky-200/80 p-6 sm:p-8 space-y-8 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-sky-200/70 pb-4">
            <div>
              <p className="text-xs font-medium text-slate-500">{t.track.detailsTitle}</p>
              <h2 className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">{result.complaintId}</h2>
              <p className="mt-1 text-sm text-slate-600">
                {result.ward}
                {result.locality ? ` · ${result.locality}` : ''} · {result.category}
              </p>
            </div>
            <span
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${getStatusStyle(result.status).bg} ${
                getStatusStyle(result.status).border
              } ${getStatusStyle(result.status).text}`}
            >
              {t.statuses[result.status] || result.status}
            </span>
          </div>

          <div className="space-y-4">
            <h3 className="font-display text-sm font-semibold text-slate-900">Workflow Progress</h3>
            <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {COMPLAINT_STATUSES.map((statusStep, idx) => {
                const done = idx <= currentIdx;
                const active = statusStep === result.status;
                const style = getStatusStyle(statusStep);
                return (
                  <li
                    key={statusStep}
                    className={`flex items-center gap-3 rounded-lg border p-3 text-xs ${
                      active
                        ? `${style.bg} ${style.border} ${style.text} font-semibold`
                        : done
                          ? 'border-emerald-200 bg-emerald-50/60 text-slate-900'
                          : 'border-slate-200 bg-slate-50 text-slate-500'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                    ) : (
                      <Clock className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                    )}
                    <span>{t.statuses[statusStep] || statusStep}</span>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="grid gap-4 sm:grid-cols-3 text-sm">
            <div className="rounded-xl border border-sky-200/70 bg-sky-50/60 p-4">
              <p className="text-xs font-semibold text-slate-500">{t.track.assignedEngineerLabel}</p>
              <p className="mt-1 font-medium text-slate-900">{result.assignedEngineer || 'Pending assignment'}</p>
            </div>
            <div className="rounded-xl border border-sky-200/70 bg-sky-50/60 p-4">
              <p className="text-xs font-semibold text-slate-500">{t.track.remarksLabel}</p>
              <p className="mt-1 text-slate-800">{result.engineerRemarks || 'Awaiting field inspection.'}</p>
            </div>
            <div className="rounded-xl border border-sky-200/70 bg-sky-50/60 p-4">
              <p className="text-xs font-semibold text-slate-500">{t.track.correctiveActionLabel}</p>
              <p className="mt-1 text-slate-800">{result.correctiveAction || 'No action logged yet.'}</p>
            </div>
          </div>

          {result.imageUrls?.length > 0 && (
            <div className="space-y-3">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Attached Citizen Photographs ({result.imageUrls.length})
              </h3>
              <div className="grid gap-3 sm:grid-cols-3">
                {result.imageUrls.map((url, idx) => (
                  <div key={`${url}-${idx}`} className="h-40 overflow-hidden rounded-xl border border-sky-200 bg-sky-50">
                    <MediaImage src={url} alt={`Complaint evidence ${idx + 1}`} />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900">{t.track.timelineTitle}</h3>
            <div className="space-y-3">
              {(result.timeline || []).map((entry, idx) => (
                <div key={`${entry.timestampIso}-${idx}`} className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{t.statuses[entry.status] || entry.status}</span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {new Date(entry.timestampIso).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600">{entry.remarks}</p>
                  <p className="mt-1 text-xs text-slate-500">Updated by: {entry.updatedBy}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {firebaseUser && (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-slate-900">{t.track.myReportsTitle}</h2>
          {loadingMine ? (
            <div className="aqua-surface rounded-xl border border-sky-200/80 p-6 flex items-center gap-2 text-sm text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin text-sky-700" />
              <span>Loading your submitted complaints...</span>
            </div>
          ) : myReports.length === 0 ? (
            <div className="aqua-surface rounded-xl border border-sky-200/80 p-6 text-sm text-slate-600">
              You have not submitted any water issue reports yet.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {myReports.map((item) => {
                const verifyDigits = extractLast4Digits(item.mobile);
                const style = getStatusStyle(item.status);
                return (
                  <button
                    key={item.complaintId}
                    type="button"
                    onClick={() => {
                      setComplaintId(item.complaintId);
                      setLast4(verifyDigits);
                      void runSearch(item.complaintId, verifyDigits);
                    }}
                    className="aqua-surface text-left rounded-xl border border-sky-200/80 p-5 space-y-2 hover:border-sky-400 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-sky-900 tabular-nums">{item.complaintId}</span>
                      <span className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${style.bg} ${style.border} ${style.text}`}>
                        {item.status}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-900">{item.category}</p>
                    <p className="text-xs text-slate-600">
                      {item.ward} · {item.landmark} · {item.imageUrls?.length || 0} photo(s)
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}
      {!firebaseUser && recentReceipts.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-slate-900">Your Recent Submissions</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {recentReceipts.map((item) => (
              <button
                key={item.complaintId}
                type="button"
                onClick={() => {
                  setComplaintId(item.complaintId);
                  setLast4(item.last4);
                  void runSearch(item.complaintId, item.last4);
                }}
                className="aqua-surface text-left rounded-xl border border-sky-200/80 p-5 space-y-2 hover:border-sky-400 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-sky-900 tabular-nums">{item.complaintId}</span>
                  <span className="rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                    {item.status}
                  </span>
                </div>
                <p className="text-sm font-medium text-slate-900">{item.category}</p>
                <p className="text-xs text-slate-600">
                  {item.ward} · {item.landmark} · {item.photoCount} photo(s)
                </p>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
