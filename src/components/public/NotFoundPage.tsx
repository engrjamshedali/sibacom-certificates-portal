import React from 'react';

interface NotFoundPageProps {
  onNavigate: (path: string) => void;
}

export function NotFoundPage({ onNavigate }: NotFoundPageProps) {
  return (
    <div className="max-w-2xl mx-auto px-6 py-24 text-center">
      <div className="text-xs font-mono-code tracking-widest uppercase text-[#8B1E2B] font-semibold">
        HTTP 404 · Page Not Found
      </div>
      <h1 className="font-editorial text-4xl font-bold text-[#0B2545] mt-3">
        The requested portal page does not exist.
      </h1>
      <p className="text-sm text-slate-600 mt-3">
        Check the URL or use the links below to return to the SiBACom Certificate Portal or verify a certificate ID.
      </p>
      <div className="mt-8 flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="px-5 py-2.5 bg-[#0B2545] text-white text-sm font-semibold rounded-md hover:bg-[#133866] cursor-pointer"
        >
          Go to Home
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/verify')}
          className="px-5 py-2.5 border border-slate-300 text-slate-700 text-sm font-semibold rounded-md hover:bg-slate-50 cursor-pointer"
        >
          Verify Certificate
        </button>
      </div>
    </div>
  );
}
