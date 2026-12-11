"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSelector } from "react-redux";
import { GIGFINE_PLAY_URL, RENTAL_PLAY_URL, RIDE_SHARING_APPS } from "@/app/seo";
import GooglePlayBadge from "@/app/components/landing/googlePlayBadge";
import AdminFooter from "./adminFooter";
import { useBusinessShell } from "@/app/business/_components/businessShell";
import { isAuthPage } from "@/app/components/ui/authShell";

// Absolute hrefs: relative ones broke on nested routes (/client/profile → /client/contact-us)
const LINKS = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/register", label: "Register" },
  { href: "/contact-us", label: "Contact Us" },
  { href: "/contact-for-business", label: "Partner With Us" },
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms-&-conditions", label: "Terms & Conditions" },
  { href: "/delete-account", label: "Delete account" },
];

// rent.gigfine.com only serves /rent/* and the legal pages (see src/proxy.ts)
const RENT_LINKS = [
  { href: "/rent", label: "Find rooms" },
  { href: "/rent/register?as=landlord", label: "List your house" },
  { href: "/rent/register?as=agent", label: "Become an agent" },
  { href: "/privacy-policy", label: "Privacy Policy" },
  { href: "/terms-&-conditions", label: "Terms & Conditions" },
  { href: "/delete-account?app=RENTAL", label: "Delete account" },
];

const Footer = () => {
  const year = new Date().getFullYear();
  const pathname = usePathname() ?? "";
  const isRent = pathname.startsWith("/rent");
  const loggedIn = !!useSelector((state: { auth: { user: unknown } }) => state.auth.user);
  // Business panel sidebar has its own Help / Privacy / Terms links
  const businessShell = useBusinessShell();
  if (businessShell) return null;
  // Login pages draw their own small footer (AuthShell)
  if (isAuthPage(pathname)) return null;
  // Admin: a one-line footer; the dashboard draws it itself, beside its fixed sidebar
  if (pathname.startsWith("/admin/dashboard")) return null;
  if (pathname.startsWith("/admin")) return <AdminFooter />;
  // Business panel after login: one small line, not the public site footer
  if (loggedIn && (pathname === "/business" || pathname.startsWith("/business/"))) {
    return (
      <footer className="border-t bg-white py-4">
        <div className="container flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
          <span>© {year} GIGFINE Business</span>
          <span className="flex gap-4">
            <Link href="/contact-us" className="hover:text-primary">Help</Link>
            <Link href="/privacy-policy" className="hover:text-primary">Privacy</Link>
            <Link href="/terms-&-conditions" className="hover:text-primary">Terms</Link>
          </span>
        </div>
      </footer>
    );
  }
  const links = isRent ? RENT_LINKS : LINKS;
  return (
    <footer className="bg-secondary text-white [&_p]:mb-0 pt-8 pb-5">
      <div className="container">
        <div className="flex flex-wrap justify-between gap-6 pb-6 border-b border-white/15">
          <div className="max-w-md">
            <p className="text-xl font-bold">
              GIGFINE
            </p>
            {/* Rent: no phone / WhatsApp here — the client wants visits booked through "Request to visit" */}
            {isRent ? (
              <p className="text-white/75 text-sm mt-2">
                Rooms and flats for rent in Nepal — every visit arranged by the GIGFINE office.
              </p>
            ) : (
              <p className="text-white/75 text-sm mt-2">
                Report ride-sharing problems in Nepal — for passengers and riders
                of {RIDE_SHARING_APPS.join(", ")} and more.
              </p>
            )}
            {/* Each site links its own Android app */}
            <GooglePlayBadge
              href={isRent ? RENTAL_PLAY_URL : GIGFINE_PLAY_URL}
              label={isRent ? "Download the GIGFINE Rent app on Google Play" : undefined}
              wrapperClassName="mt-4"
              caption={<p className="text-white/75 text-sm mb-2">Get the app</p>}
            />
          </div>
          <nav aria-label="Footer">
            <ul className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
              {links.map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    className="text-white hover:text-primary focus:text-primary"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <p className="text-center text-sm text-white/70 pt-4">
          © {year} GIGFINE. All rights reserved.
        </p>
      </div>
    </footer>
  );
};

export default Footer;
