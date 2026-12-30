import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, ShieldAlert, X } from 'lucide-react';
import { MediaImage } from '../components/MediaImage';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchAllComplaintsForEngineer,
  fetchAwarenessArticles,
  saveAwarenessArticle,
  updateComplaintStatus,
} from '../lib/complaints';
import {
  COMPLAINT_STATUSES,
  getStatusStyle,
  WARDS,
  type AwarenessArticle,
  type ComplaintRecord,
  type ComplaintStatus,
} from '../types/aqua';

export function EngineerPage() {
  const { firebaseUser, profile, isAuthorizedOfficial, authReady } = useAuth();
  const [activeTab, setActiveTab] = useState<'registry' | 'awareness'>('registry');
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [articles, setArticles] = useState<AwarenessArticle[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterWard, setFilterWard] = useState('All');
  const [filterStatus, setFilterStatus] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');

  const [selected, setSelected] = useState<ComplaintRecord | null>(null);
  const [nextStatus, setNextStatus] = useState<ComplaintStatus>('Acknowledged');
  const [assignedEngineer, setAssignedEngineer] = useState('');
  const [remarks, setRemarks] = useState('');
  const [correctiveAction, setCorrectiveAction] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [rows, arts] = await Promise.all([
        fetchAllComplaintsForEngineer(),
        fetchAwarenessArticles(),
      ]);
      setComplaints(rows);
      setArticles(arts);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not load registry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authReady && firebaseUser && isAuthorizedOfficial) {
      void loadData();
    }
  }, [authReady, firebaseUser, isAuthorizedOfficial]);

  const handleOpenDetail = (record: ComplaintRecord) => {
    setSelected(record);
    setNextStatus(record.status);
    setAssignedEngineer(record.assignedEngineer || profile?.name || '');
    setRemarks(record.engineerRemarks || '');
    setCorrectiveAction(record.correctiveAction || '');
    setFeedback(null);
  };

  const handleUpdate = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected || !firebaseUser) return;
    setSaving(true);
    setFeedback(null);
    try {
      await updateComplaintStatus({
        complaint: selected,
        newStatus: nextStatus,
        assignedEngineer,
        engineerRemarks: remarks,
        correctiveAction,
        actorName: profile?.name || firebaseUser.email || 'Official',
        actorUid: firebaseUser.uid,
      });
      setFeedback(`Updated ${selected.complaintId} to "${nextStatus}".`);
      setSelected(null);
      await loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleArticleApproval = async (article: AwarenessArticle) => {
    const updated = { ...article, approvedByPhed: !article.approvedByPhed };
    await saveAwarenessArticle(updated);
    setArticles((prev) => prev.map((a) => (a.articleId === article.articleId ? updated : a)));
  };

  if (!authReady) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 text-sm text-slate-600">
        Verifying engineer credentials...
      </div>
    );
  }

  if (!firebaseUser || !isAuthorizedOfficial) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <div className="aqua-surface rounded-2xl border border-sky-200/80 p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-sky-50 border border-sky-200 text-sky-700">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Authorized Engineer &amp; PDO Access Only</h1>
          <p className="text-sm text-slate-600">
            This dashboard is restricted to authorized Grama Panchayat, PDO, and PHED Water-Supply Engineer accounts.
            Citizens can track complaint progress publicly using their Complaint ID.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              to="/login"
              className="inline-flex min-h-[42px] items-center rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-sky-800"
            >
              Open Engineer / PDO Login
            </Link>
            <Link
              to="/track"
              className="inline-flex min-h-[42px] items-center rounded-lg border border-sky-200 bg-white px-5 py-2 text-sm font-semibold text-slate-800 hover:bg-sky-50"
            >
              Go to Citizen Complaint Tracking
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const filtered = complaints.filter((c) => {
    if (filterWard !== 'All' && c.ward !== filterWard) return false;
    if (filterStatus !== 'All' && c.status !== filterStatus) return false;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      return (
        c.complaintId.toLowerCase().includes(q) ||
        c.landmark.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.citizenName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const submittedCount = complaints.filter((c) => c.status === 'Submitted').length;
  const activeCount = complaints.filter((c) => c.status === 'Acknowledged' || c.status === 'In Progress').length;
  const resolvedCount = complaints.filter((c) => c.status === 'Resolved' || c.status === 'Closed').length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
            Engineer &amp; PDO Operations Dashboard
          </h1>
          <p className="text-sm text-slate-700 mt-1">
            Review citizen water observations, attached photographs, lab referrals, and awareness content.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-white/80 p-1 border border-sky-200">
          <button
            type="button"
            onClick={() => setActiveTab('registry')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              activeTab === 'registry' ? 'bg-sky-700 text-white' : 'text-slate-700 hover:bg-sky-50'
            }`}
          >
            Complaints Registry
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('awareness')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              activeTab === 'awareness' ? 'bg-sky-700 text-white' : 'text-slate-700 hover:bg-sky-50'
            }`}
          >
            Awareness Articles
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">{feedback}</div>
      )}

      {activeTab === 'registry' ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="aqua-surface rounded-xl border border-sky-200/80 p-4">
              <p className="text-xs text-slate-500">Total Complaints</p>
              <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">{complaints.length}</p>
            </div>
            <div className="aqua-surface rounded-xl border border-sky-200/80 p-4">
              <p className="text-xs text-slate-500">New Complaints</p>
              <p className="mt-1 font-display text-2xl font-bold text-sky-800 tabular-nums">{submittedCount}</p>
            </div>
            <div className="aqua-surface rounded-xl border border-sky-200/80 p-4">
              <p className="text-xs text-slate-500">Active Investigation</p>
              <p className="mt-1 font-display text-2xl font-bold text-amber-700 tabular-nums">{activeCount}</p>
            </div>
            <div className="aqua-surface rounded-xl border border-sky-200/80 p-4">
              <p className="text-xs text-slate-500">Resolved / Closed</p>
              <p className="mt-1 font-display text-2xl font-bold text-emerald-700 tabular-nums">{resolvedCount}</p>
            </div>
          </div>

          <div className="aqua-surface rounded-2xl border border-sky-200/80 p-4 flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search ID, landmark, citizen, or category..."
              className="flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm"
            />
            <select
              value={filterWard}
              onChange={(e) => setFilterWard(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="All">All Wards</option>
              {WARDS.map((w) => (
                <option key={w} value={w}>{w}</option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="All">All Statuses</option>
              {COMPLAINT_STATUSES.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>

          <div className="aqua-surface overflow-x-auto rounded-2xl border border-sky-200/80">
            {loading ? (
              <div className="flex items-center gap-2 p-8 text-sm text-slate-600">
                <Loader2 className="h-4 w-4 animate-spin text-sky-700" />
                <span>Loading complaints...</span>
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-sky-200/70 bg-sky-50/70 text-xs font-semibold text-slate-700">
                  <tr>
                    <th className="px-4 py-3">Complaint ID</th>
                    <th className="px-4 py-3">Ward / Locality</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Photos</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sky-100">
                  {filtered.map((item) => {
                    const style = getStatusStyle(item.status);
                    return (
                      <tr key={item.complaintId} className="hover:bg-sky-50/40">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {item.complaintId}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {item.ward} · {item.locality || item.landmark}
                        </td>
                        <td className="px-4 py-3 text-slate-700">{item.category}</td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-slate-600">
                          {item.imageUrls?.length || 0}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-block rounded border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${style.bg} ${style.border} ${style.text}`}>
                            {item.status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(item)}
                            className="text-xs font-semibold text-sky-800 hover:underline cursor-pointer"
                          >
                            Review &amp; Update
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                        No complaints match the current filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </>
      ) : (
        <div className="aqua-surface rounded-2xl border border-sky-200/80 p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900">Manage PHED-Reviewed Awareness Articles</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {articles.map((article) => (
              <div key={article.articleId} className="rounded-xl border border-sky-200 bg-white p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-slate-900">{article.title}</h3>
                  <button
                    type="button"
                    onClick={() => void handleToggleArticleApproval(article)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                      article.approvedByPhed
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-slate-100 text-slate-700 border border-slate-200'
                    }`}
                  >
                    {article.approvedByPhed ? 'Approved' : 'Pending'}
                  </button>
                </div>
                <p className="text-xs text-slate-600 line-clamp-2">{article.content}</p>
                <p className="text-[11px] text-slate-500">{article.sourceName}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <p className="font-mono text-sm font-bold text-sky-900">{selected.complaintId}</p>
                <p className="text-sm text-slate-600">
                  {selected.citizenName} · {selected.mobile} · {selected.ward}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Close detail dialog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="text-sm text-slate-700 space-y-1">
              <p><strong>Category:</strong> {selected.category}</p>
              <p><strong>Landmark:</strong> {selected.landmark}</p>
              <p><strong>Description:</strong> {selected.description}</p>
            </div>

            {selected.imageUrls?.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  Citizen Photographs ({selected.imageUrls.length})
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {selected.imageUrls.map((url, idx) => (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      onClick={() => setLightboxUrl(url)}
                      className="h-24 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 cursor-pointer"
                    >
                      <MediaImage src={url} alt={`Evidence ${idx + 1}`} />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={(e) => void handleUpdate(e)} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as ComplaintStatus)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {COMPLAINT_STATUSES.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Assigned Engineer / Official
                  </label>
                  <input
                    type="text"
                    value={assignedEngineer}
                    onChange={(e) => setAssignedEngineer(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Investigation Notes &amp; Engineer Remarks
                </label>
                <textarea
                  rows={3}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Corrective Action Taken
                </label>
                <textarea
                  rows={2}
                  value={correctiveAction}
                  onChange={(e) => setCorrectiveAction(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-sky-700 px-5 py-2 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Status Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <div className="relative max-h-[85vh] max-w-3xl overflow-hidden rounded-xl bg-black">
            <MediaImage src={lightboxUrl} alt="Full size evidence photograph" className="max-h-[85vh] w-auto object-contain" />
          </div>
        </div>
      )}
    </div>
  );
}
