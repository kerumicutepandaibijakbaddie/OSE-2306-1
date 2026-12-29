import React from 'react';
import { ArrowRight } from 'lucide-react';
import { PROJECT_SUBTITLE, PROJECT_TITLE } from '../lib/constants';
import { COMPANY_LOGO_URL } from './CompanyLogo';

interface LandingPageProps {
  onOpenLogin: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onOpenLogin }) => {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#0B192C] px-6 py-16 text-white">
      {/* Subtle architectural offshore grid backdrop */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
        aria-hidden="true"
      />

      <main className="relative z-10 w-full max-w-2xl rounded-xl border border-white/10 bg-[#0F223A]/85 p-10 text-center shadow-2xl backdrop-blur-sm sm:p-14">
        <div className="mx-auto inline-flex items-center justify-center rounded-lg bg-white px-5 py-3 shadow-sm">
          <img
            src={COMPANY_LOGO_URL}
            alt="OceanSTAR Company Logo"
            referrerPolicy="no-referrer"
            className="h-12 w-auto object-contain sm:h-14"
          />
        </div>

        <h1 className="mt-8 text-xl font-semibold leading-snug tracking-tight text-white [text-wrap:balance] sm:text-2xl">
          {PROJECT_TITLE}
        </h1>
        <p className="mt-2 text-sm font-medium tracking-wide text-sky-400">
          {PROJECT_SUBTITLE}
        </p>

        <p className="mx-auto mt-5 max-w-md text-sm leading-relaxed text-slate-300">
          A unified enterprise platform digitizing incident management, performance KPIs,
          regulatory compliance, MOC, scheduled waste tracking, leading indicators, and workforce
          training competency.
        </p>

        <div className="mt-9">
          <button
            type="button"
            onClick={onOpenLogin}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-[#0284C7] px-8 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0EA5E9]"
          >
            Login
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </main>
    </div>
  );
};
