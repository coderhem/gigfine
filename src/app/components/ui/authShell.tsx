import Link from "next/link";
import type { ReactNode } from "react";

// Full-screen login page (reference.md, structure from the reference admin login; GIGFINE colours):
// a slim brand bar, one centred card, one small footer line. The public header / footer are hidden
// on these pages (HeaderSwitcher / Footer, AUTH_PAGES) and globals.css drops main's header gap.

// Pages drawn with this shell
export const AUTH_PAGES = ["/business/login", "/admin/login"];
export const isAuthPage = (pathname: string) => AUTH_PAGES.some((p) => pathname === p || pathname.startsWith(p + "/"));

export default function AuthShell({
  subtitle,
  icon,
  title,
  lead,
  children,
}: {
  // Under GIGFINE in the brand bar, e.g. "Business panel"
  subtitle: string;
  icon: ReactNode;
  title: ReactNode;
  lead: string;
  children: ReactNode;
}) {
  const year = new Date().getFullYear();
  return (
    <div className="auth-shell panel min-h-dvh flex flex-col bg-gray-100">
      {/* Brand bar */}
      <header className="w-full shrink-0 border-b border-gray-200 bg-white shadow-sm">
        <div className="container py-3">
          <Link href="/" className="inline-flex items-center gap-3">
            <span className="h-9 w-1.5 rounded-full bg-secondary" />
            <span className="leading-tight">
              <span className="block text-[17px] font-extrabold text-secondary">GIGFINE</span>
              <span className="block text-[11px] text-gray-400">{subtitle}</span>
            </span>
          </Link>
        </div>
      </header>

      {/* Card */}
      <div className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="auth-card w-full max-w-[400px] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-lg animate-fadeIn">
          <div className="h-1.5 bg-gradient-to-r from-secondary to-primary" />
          <div className="px-6 sm:px-8 pt-8 pb-8">
            <div className="mb-7 text-center">
              <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-secondary/10 text-2xl text-secondary">
                {icon}
              </div>
              <h1 className="mb-1 text-[22px] font-bold text-[#0A3D6E]">{title}</h1>
              <p className="mb-0 text-[13px] text-gray-400">{lead}</p>
            </div>
            {children}
            <p className="mb-0 mt-6 text-center text-[11px] text-gray-400">© {year} GIGFINE</p>
          </div>
        </div>
      </div>

      {/* One small footer line */}
      <footer className="w-full shrink-0 border-t border-gray-200 bg-white">
        <div className="container flex flex-col items-center justify-between gap-2 py-3 text-[12px] text-gray-500 sm:flex-row">
          <span>
            <span className="font-bold text-secondary">REPORT</span> · <span className="font-bold text-primary">RESOLVE</span>
          </span>
          <span>© {year} GIGFINE. All rights reserved.</span>
          <span className="flex gap-3">
            <Link href="/contact-us" className="hover:text-primary">Help</Link>
            <Link href="/terms-&-conditions" className="hover:text-primary">Terms</Link>
            <Link href="/privacy-policy" className="hover:text-primary">Privacy</Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
