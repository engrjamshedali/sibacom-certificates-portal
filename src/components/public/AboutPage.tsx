import React from 'react';

interface AboutPageProps {
  onNavigate: (path: string) => void;
}

export function AboutPage({ onNavigate }: AboutPageProps) {
  return (
    <article className="max-w-3xl mx-auto px-6 py-14 lg:py-20">
      <div className="text-xs tracking-widest uppercase font-semibold text-slate-500">
        Institutional Charter · Sukkur IBA University
      </div>

      <h1 className="font-editorial text-4xl lg:text-5xl font-bold text-[#0B2545] mt-3 leading-tight">
        About the SiBACom Certificate Issuance &amp; Verification System
      </h1>

      <p className="text-sm tracking-wide uppercase text-[#8B1E2B] font-semibold mt-3">
        Preserving Academic Integrity &amp; Verifiable Recognition
      </p>

      <div className="my-8 border-b border-slate-200" />

      <div className="space-y-6 text-slate-700 leading-relaxed text-[16px]">
        <p className="first-letter:text-5xl first-letter:font-editorial first-letter:font-bold first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:text-[#0B2545]">
          The SiBACom Certificate Portal is the official credential issuance and online verification infrastructure of Sukkur IBA University for its flagship Computing, Research, and Innovation Symposiums, technical workshops, and national inter-university competitions.
        </p>

        <p>
          Traditional paper certificates and static PDF exports are vulnerable to unauthorized duplication or modification. To protect both recipients and external academic or corporate evaluators, every credential generated through this portal receives a deterministic institutional identifier (such as{' '}
          <span className="font-mono-code text-sm text-[#0B2545]">SBC-2026-PART-0001</span>) and a server-anchored QR verification endpoint.
        </p>

        <h2 className="font-editorial text-2xl font-bold text-[#0B2545] pt-4">
          01. Server-Authoritative Verification
        </h2>
        <p>
          Scanning a QR code never relies solely on encoded payload text. Each verification request queries the authoritative Sukkur IBA University database in real time, confirming whether the certificate exists, inspecting its exact issuance metadata, and checking whether the record remains active or has been formally revoked.
        </p>

        <h2 className="font-editorial text-2xl font-bold text-[#0B2545] pt-4">
          02. Permanent Audit &amp; Revocation Governance
        </h2>
        <p>
          All issued and revoked credentials are preserved permanently for institutional auditability. Whenever a credential is superseded or revoked due to administrative correction, its revocation reason is recorded alongside the authorizing officer and reflected instantaneously across public verification checks.
        </p>

        <h2 className="font-editorial text-2xl font-bold text-[#0B2545] pt-4">
          03. Privacy &amp; Role-Based Administration
        </h2>
        <p>
          Public verification exposes only the minimum credential attestation fields needed by employers and universities—recipient name, event, category, issue date, and issuing authority—while keeping private participant contact emails and registration identifiers protected behind role-based administrative access.
        </p>
      </div>

      <div className="mt-12 pt-8 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onNavigate('/verify')}
          className="px-5 py-2.5 bg-[#0B2545] text-white text-sm font-semibold rounded-md hover:bg-[#133866] cursor-pointer"
        >
          Verify a Certificate
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="text-sm font-semibold text-slate-600 hover:text-[#0B2545] cursor-pointer"
        >
          Return to Portal Home
        </button>
      </div>
    </article>
  );
}
