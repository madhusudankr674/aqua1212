import { useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { BrandMark } from './BrandMark';

export function Layout({ children }: { children: ReactNode }) {
  const { language, toggleLanguage, t } = useLanguage();
  const { firebaseUser, profile } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { to: '/', label: t.nav.home },
    { to: '/report', label: t.nav.report },
    { to: '/track', label: t.nav.track },
    { to: '/engineer', label: t.nav.engineer },
    { to: '/awareness', label: t.nav.awareness },
    { to: '/about', label: t.nav.about },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 border-b border-sky-200/70 bg-white/88 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="flex shrink-0 items-center gap-2.5 text-slate-900 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
          >
            <BrandMark className="h-7 w-7 shrink-0" />
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
              {t.brandName}
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                    isActive
                      ? 'border-sky-600 text-slate-900 font-semibold'
                      : 'border-transparent hover:text-slate-900 hover:border-sky-300'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={toggleLanguage}
              aria-label={language === 'en' ? 'Switch to Kannada' : 'Switch to English'}
              className="min-h-[40px] rounded-lg border border-sky-200 bg-sky-50/80 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-sky-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {language === 'en' ? 'ಕನ್ನಡ' : 'English'}
            </button>

            <Link
              to="/login"
              className="hidden sm:inline-flex min-h-[40px] items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-800 whitespace-nowrap shrink-0"
            >
              {firebaseUser ? profile?.name?.split(' ')[0] || t.nav.account : t.nav.login}
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-label="Toggle navigation menu"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-sky-200 text-slate-700 hover:bg-sky-50 lg:hidden cursor-pointer"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="border-t border-sky-200/70 bg-white/95 px-4 py-3 lg:hidden">
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `min-h-[44px] flex items-center rounded-lg px-3 py-2 text-sm font-medium ${
                      isActive ? 'bg-sky-50 text-sky-900 font-semibold' : 'text-slate-700 hover:bg-sky-50/70'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <Link
                to="/login"
                onClick={() => setMobileOpen(false)}
                className="mt-2 min-h-[44px] flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800"
              >
                {firebaseUser ? `${t.nav.account} (${profile?.name || firebaseUser.email})` : t.nav.login}
              </Link>
            </nav>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-slate-800 bg-slate-900 text-slate-300">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-10 md:grid-cols-3">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5 text-white">
                <BrandMark className="h-7 w-7 shrink-0" />
                <span className="font-display text-lg font-bold tracking-tight">{t.brandName}</span>
              </div>
              <p className="text-sm font-medium text-sky-300">{t.tagline}</p>
              <p className="text-xs leading-relaxed text-slate-400">
                Community Water Reporting &amp; Awareness Portal supporting citizens, local water bodies, and public
                health engineering teams across wards and localities.
              </p>
            </div>

            <div className="space-y-3">
              <h3 className="font-display text-sm font-semibold text-white">Portal Navigation</h3>
              <ul className="grid grid-cols-2 gap-2 text-sm">
                {navItems.map((item) => (
                  <li key={item.to}>
                    <Link to={item.to} className="hover:text-white transition-colors">
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="font-display text-sm font-semibold text-white">Academic &amp; Panchayat Context</h3>
              <p className="text-xs leading-relaxed text-slate-400">
                Channabasaveshwara Institute of Technology · Department of Computer Science &amp; Engineering · VTU
                2025 Scheme · Semester III · Course 1BCP308 · Team ILLUMINATORS
              </p>
              <p className="text-xs leading-relaxed text-slate-400">
                Water Supply Support: Contact your local Grama Panchayat, Municipal Water Desk, or authorized PHED
                Water-Supply Engineer.
              </p>
            </div>
          </div>

          <div className="mt-10 border-t border-slate-800 pt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs text-slate-400">
            <p>
              Aqua Connect records citizen observations only; formal laboratory testing is required to certify drinking
              water safety.
            </p>
            <p className="whitespace-nowrap">Team ILLUMINATORS · CIT</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
