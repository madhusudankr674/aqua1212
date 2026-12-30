import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Loader2, LogIn, LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

type RoleTab = 'resident' | 'engineer' | 'pdo';

const ROLE_CONFIG = {
  resident: {
    id: 'resident' as RoleTab,
    tabLabel: 'Residents Login',
    title: 'Residents & Citizen Portal Login',
    subtitle: 'For community residents reporting drinking-water issues and tracking local resolution updates.',
    roleRequirement: 'Citizen Account (Automatic upon Google Sign-In)',
    signInLabel: 'Sign in as Resident with Google',
    capabilities: [
      'Submit structured drinking-water observations with ward, landmark, and photos',
      'Track live complaint status and view engineer investigation updates',
      'Save default contact details for faster reporting',
    ],
  },
  engineer: {
    id: 'engineer' as RoleTab,
    tabLabel: 'Engineer Login',
    title: 'Water-Supply & PHED Engineer Login',
    subtitle: 'For authorized field engineers managing water complaints, inspections, corrective actions, and lab referrals.',
    roleRequirement: 'Authorized Engineer or PDO Account',
    signInLabel: 'Sign in as Engineer with Google',
    capabilities: [
      'View all ward complaints on the searchable registry',
      'Acknowledge issues, record field inspection notes, and log corrective actions',
      'Refer samples for authorized water-testing laboratory evaluation',
    ],
  },
  pdo: {
    id: 'pdo' as RoleTab,
    tabLabel: 'PDO Login',
    title: 'Panchayat Development Officer (PDO) Login',
    subtitle: 'For the PDO and portal administrators overseeing water governance and awareness reviews.',
    roleRequirement: 'Authorized Administrator / PDO Account',
    signInLabel: 'Sign in as PDO with Google',
    capabilities: [
      'Monitor community-wide drinking-water observation trends',
      'Review and approve PHED-referenced awareness articles',
      'Oversee timely complaint resolution and transparency logs',
    ],
  },
};

export function LoginPage() {
  const { firebaseUser, profile, signingIn, authError, signInWithGoogle, signOut, updateProfileDetails } = useAuth();
  const [activeTab, setActiveTab] = useState<RoleTab>('resident');

  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [locality, setLocality] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (profile) {
      setName(profile.name || '');
      setMobile(profile.mobile || '');
      setLocality(profile.locality || '');
    }
  }, [profile]);

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await updateProfileDetails({ name, mobile, locality });
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  if (firebaseUser) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 space-y-6">
        <div className="aqua-surface rounded-2xl border border-sky-200/80 p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-sky-200/70 pb-4">
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900">Your Aqua Connect Account</h1>
              <p className="text-sm text-slate-600">{firebaseUser.email}</p>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>

          <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Default Mobile Number</label>
                <input
                  type="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Default Village / Locality</label>
              <input
                type="text"
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-sky-700 px-5 py-2 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-60 cursor-pointer"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Save Contact Details</span>
              </button>
              {savedNotice && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  Saved
                </span>
              )}
            </div>
          </form>

          <div className="flex flex-wrap gap-3 border-t border-sky-200/70 pt-5">
            <Link
              to="/report"
              className="inline-flex min-h-[42px] items-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800"
            >
              Report Water Issue
            </Link>
            <Link
              to="/track"
              className="inline-flex min-h-[42px] items-center rounded-lg border border-sky-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-sky-50"
            >
              View My Submitted Complaints
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const config = ROLE_CONFIG[activeTab];

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <div className="aqua-surface rounded-2xl border border-sky-200/80 p-6 sm:p-8 space-y-6 shadow-xs">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-bold text-slate-900">Aqua Connect Portal Login</h1>
          <p className="text-sm text-slate-600">
            Select your role to sign in securely with Google.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-1 rounded-xl bg-sky-50 p-1 border border-sky-200">
          {Object.values(ROLE_CONFIG).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`rounded-lg px-2 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === item.id ? 'bg-white text-sky-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.tabLabel}
            </button>
          ))}
        </div>

        <div className="space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">{config.title}</h2>
            <p className="mt-1 text-sm text-slate-600">{config.subtitle}</p>
            <p className="mt-2 text-xs font-medium text-sky-800">{config.roleRequirement}</p>
          </div>

          <ul className="space-y-2 text-sm text-slate-700">
            {config.capabilities.map((cap) => (
              <li key={cap} className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-sky-700 mt-0.5" aria-hidden="true" />
                <span>{cap}</span>
              </li>
            ))}
          </ul>

          {authError && (
            <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              {authError}
            </p>
          )}

          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            disabled={signingIn}
            className="w-full inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-sky-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-60 cursor-pointer"
          >
            {signingIn ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
            <span>{signingIn ? 'Signing in...' : config.signInLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
