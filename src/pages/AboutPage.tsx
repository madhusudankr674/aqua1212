import { GraduationCap, Layers, MapPin, ShieldCheck } from 'lucide-react';
import { PANCHAYAT_WATER_TOWER_IMG } from '../lib/awarenessData';

export function AboutPage() {
  const layers = [
    {
      title: 'Presentation',
      desc: 'Responsive React components, bilingual EN/KN views, accessible mobile camera & gallery forms.',
    },
    {
      title: 'Application',
      desc: 'Auth/Language contexts, multi-step complaint workflows, tracking verification lookup.',
    },
    {
      title: 'Business Logic',
      desc: 'Single-pass image compression, input sanitization, state transitions, and RBAC checks.',
    },
    {
      title: 'Data Layer',
      desc: 'Cloud Firestore atomic batches, audit trail, permanent Vercel Blob / Firebase Storage & upload API.',
    },
    {
      title: 'Infrastructure',
      desc: 'Firebase Auth, Zero-Trust Firestore rules, and Vercel Serverless /api/uploads endpoint.',
    },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 space-y-10">
      <div className="grid gap-8 lg:grid-cols-12 items-center">
        <div className="lg:col-span-7 space-y-4">
          <p className="text-xs font-semibold text-sky-800">
            VTU 2025 Scheme · Semester III · Course 1BCP308 (Community / Societal Project)
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            About Aqua Connect &amp; Team ILLUMINATORS
          </h1>
          <p className="text-sm leading-relaxed text-slate-700 sm:text-base">
            Aqua Connect is a community drinking-water observation reporting and safe-water awareness portal designed
            by <strong>Team ILLUMINATORS</strong> from the Department of Computer Science and Engineering at{' '}
            <strong>Channabasaveshwara Institute of Technology (CIT)</strong>.
          </p>
          <p className="text-sm leading-relaxed text-slate-700 sm:text-base">
            The system addresses the lack of traceability in informal complaint channels such as telephone calls and
            WhatsApp messages by giving citizens and Panchayat engineers a unified, timestamped registry with reliable
            photographic evidence.
          </p>
        </div>

        <div className="lg:col-span-5">
          <div className="h-64 sm:h-72 overflow-hidden rounded-2xl border border-sky-200/80 bg-sky-100">
            <img
              src={PANCHAYAT_WATER_TOWER_IMG}
              alt="Elevated community drinking water overhead tank"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <div className="aqua-surface rounded-xl border border-sky-200/80 p-6 space-y-2.5">
          <GraduationCap className="h-6 w-6 text-sky-700" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-slate-900">Academic Institution</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Channabasaveshwara Institute of Technology · Department of Computer Science &amp; Engineering · VTU 2025
            Scheme · Semester III · 1BCP308
          </p>
        </div>
        <div className="aqua-surface rounded-xl border border-sky-200/80 p-6 space-y-2.5">
          <MapPin className="h-6 w-6 text-sky-700" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-slate-900">Universal Community Scope</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Designed for any Grama Panchayat, municipal ward, or local water supply network—adaptable across{' '}
            <strong>all wards and localities</strong>.
          </p>
        </div>
        <div className="aqua-surface rounded-xl border border-sky-200/80 p-6 space-y-2.5">
          <ShieldCheck className="h-6 w-6 text-sky-700" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-slate-900">Zero-Trust Governance</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Citizens submit and track issues with PII protection, while authorized PHED and Panchayat engineers manage
            investigation notes, corrective actions, and lab referrals.
          </p>
        </div>
      </div>

      <section className="aqua-surface rounded-2xl border border-sky-200/80 p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-2.5">
          <Layers className="h-5 w-5 text-sky-700" aria-hidden="true" />
          <h2 className="font-display text-xl font-bold text-slate-900">Modular 5-Layer System Architecture</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 text-sm">
          {layers.map((layer) => (
            <div key={layer.title} className="rounded-lg border border-sky-200/80 bg-sky-50/70 p-4">
              <p className="font-display font-bold text-slate-900">{layer.title}</p>
              <p className="mt-1 text-xs text-slate-600">{layer.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
