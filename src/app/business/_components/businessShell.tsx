"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useDispatch, useSelector } from "react-redux";
import { MdLogout, MdMenu, MdMenuOpen } from "react-icons/md";
import { FaAt, FaBell, FaBriefcase, FaChartLine, FaClipboardList, FaFileInvoice, FaFlag, FaKey, FaWrench } from "react-icons/fa";
import type { IconType } from "react-icons";
import { logout } from "@/redux/auth/authSlice";
import { isBusiness } from "@/api/business";
import { initials } from "@/app/business/orders/_components/orderUi";
import { clearBusinessSession } from "./businessSession";
import { getUnseenMentions } from "@/api/mentions";

// Business panel after login (business.gigfine.com): a sidebar with the menu and logout, like the
// admin panel (see reference.md). The public header / footer are hidden while it shows.

type ShellUser = { name?: string; roles?: string[] } | null;
const useShellUser = () => useSelector((state: { auth: { user: ShellUser } }) => state.auth.user);

// Pages that keep the public look: login / sign-up / apply
const PUBLIC_PAGES = ["/business/login", "/business/register", "/business/apply"];

// True on a business panel page for a logged-in, approved business
export function useBusinessShell() {
  const user = useShellUser();
  const pathname = usePathname() ?? "";
  const inPanel = pathname === "/business" || pathname.startsWith("/business/");
  return inPanel && isBusiness(user) && !PUBLIC_PAGES.some((p) => pathname.startsWith(p));
}

// `match` decides which item is lit (sub-pages light their item too)
const NAV: { href: string; label: string; icon: IconType; match: (p: string) => boolean }[] = [
  { href: "/business", label: "Reports", icon: FaFlag, match: (p) => p === "/business" || p.startsWith("/business/reports") },
  // Home posts / comments that name the business (badge = unseen, see useUnseenMentions)
  { href: "/business/mentions", label: "Mentions", icon: FaAt, match: (p) => p.startsWith("/business/mentions") },
  // Ride-sharing companies and garages (other types see a short note there)
  {
    href: "/business/orders",
    label: "Service orders",
    icon: FaClipboardList,
    match: (p) => p.startsWith("/business/orders") && !p.startsWith("/business/orders/statement"),
  },
  // Garages: walk-in job cards + income (other types see a short note there)
  { href: "/business/jobs", label: "Job cards", icon: FaWrench, match: (p) => p.startsWith("/business/jobs") },
  // Garages: rented bikes / cars, return board coloured by return time, public price list
  { href: "/business/rentals", label: "Vehicle rentals", icon: FaKey, match: (p) => p.startsWith("/business/rentals") },
  { href: "/business/income", label: "Income", icon: FaChartLine, match: (p) => p.startsWith("/business/income") },
  { href: "/business/orders/statement", label: "Bills statement", icon: FaFileInvoice, match: (p) => p.startsWith("/business/orders/statement") },
  { href: "/business/notifications", label: "Notifications", icon: FaBell, match: (p) => p.startsWith("/business/notifications") },
];

// The Mentions page fires this after marking everything seen, so the badge goes to 0 at once
export const MENTIONS_CHANGED = "business-mentions";

// Unseen mentions for the sidebar badge: read when the page changes and on MENTIONS_CHANGED
function useUnseenMentions(enabled: boolean, pathname: string) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const read = () =>
      getUnseenMentions()
        .then((n) => alive && setCount(n))
        .catch(() => {});
    read();
    window.addEventListener(MENTIONS_CHANGED, read);
    return () => {
      alive = false;
      window.removeEventListener(MENTIONS_CHANGED, read);
    };
  }, [enabled, pathname]);
  return count;
}

// Sidebar: "collapsed" (icons only) / "expanded", saved in localStorage. null = automatic:
// icons only below lg, full width from lg. Same behaviour as the admin dashboard.
type SidebarPref = "collapsed" | "expanded" | null;
const SIDEBAR_KEY = "businessSidebar";
const SIDEBAR_EVENT = "business-sidebar";
const subscribeSidebar = (cb: () => void) => {
  window.addEventListener(SIDEBAR_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(SIDEBAR_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
};
const readSidebar = (): SidebarPref => {
  const v = localStorage.getItem(SIDEBAR_KEY);
  return v === "collapsed" || v === "expanded" ? v : null;
};
const saveSidebar = (v: SidebarPref) => {
  if (v) localStorage.setItem(SIDEBAR_KEY, v);
  else localStorage.removeItem(SIDEBAR_KEY);
  window.dispatchEvent(new Event(SIDEBAR_EVENT));
};

export default function BusinessShell({ children }: { children: React.ReactNode }) {
  const show = useBusinessShell();
  const user = useShellUser();
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const dispatch = useDispatch();
  const pref = useSyncExternalStore(subscribeSidebar, readSidebar, () => null);
  const unseenMentions = useUnseenMentions(show, pathname);

  if (!show) return <>{children}</>;

  const collapsed = pref === "collapsed";
  const expanded = pref === "expanded";
  const sb = {
    width: collapsed ? "w-16" : expanded ? "w-64 lg:w-64" : "w-16 lg:w-64",
    offset: collapsed ? "ml-16" : "ml-16 lg:ml-64",
    left: collapsed ? "left-16" : "left-16 lg:left-64",
    label: collapsed ? "hidden" : expanded ? "inline" : "hidden lg:inline",
    block: collapsed ? "hidden" : expanded ? "block" : "hidden lg:block",
    iconOnly: collapsed ? "" : expanded ? "hidden" : "lg:hidden",
    center: collapsed ? "justify-center" : expanded ? "" : "max-lg:justify-center",
    // Fixed bars in the pages (bottom action bars) start after the sidebar: left-[var(--shell-left,0px)]
    leftVar: collapsed ? "[--shell-left:4rem]" : "[--shell-left:4rem] lg:[--shell-left:16rem]",
  };
  const isWide = () => window.matchMedia("(min-width: 1024px)").matches;
  const toggle = () => {
    const showing = expanded || (pref === null && isWide());
    saveSidebar(showing ? "collapsed" : "expanded");
  };
  const handleLogout = () => {
    clearBusinessSession();
    dispatch(logout());
    router.push("/business/login");
  };
  const active = NAV.find((n) => n.match(pathname));
  const name = user?.name ?? "";

  return (
    <div className={`business-shell panel ${sb.leftVar} flex min-h-screen bg-gray-100`}>
      {/* Opened on a small screen it lies over the page */}
      {expanded && <div className="lg:hidden fixed inset-0 z-90 bg-black/40" onClick={() => saveSidebar(null)} />}

      <aside className={`fixed z-100 left-0 top-0 h-dvh ${sb.width} bg-white text-gray-700 border-r border-gray-200 shadow-sm flex flex-col transition-[width] duration-200`}>
        {/* Brand: accent bar + name */}
        <Link href="/business" className={`shrink-0 h-16 border-b border-gray-200 px-4 flex items-center gap-3 ${sb.center}`}>
          <span className={`${sb.label} h-9 w-1.5 shrink-0 rounded-full bg-secondary`} />
          <FaBriefcase className={`${sb.iconOnly} text-xl shrink-0 text-secondary`} />
          <span className={`${sb.label} min-w-0 leading-tight`}>
            <span className="block text-[17px] font-extrabold text-secondary whitespace-nowrap">GIGFINE</span>
            <span className="block text-[12px] text-gray-500 whitespace-nowrap">Business panel</span>
          </span>
        </Link>

        <nav aria-label="Business" className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-2 lg:p-3 space-y-1.5">
          {NAV.map(({ href, label, icon: Icon, match }) => {
            const on = match(pathname);
            return (
              <Link
                key={href}
                href={href}
                title={label}
                aria-current={on ? "page" : undefined}
                onClick={() => {
                  // Picking a page on a small screen closes the menu again
                  if (expanded && !isWide()) saveSidebar(null);
                }}
                className={`w-full rounded-lg px-3 py-2.5 text-[14px] font-medium transition-all duration-200 flex gap-3 items-center ${sb.center} ${
                  on ? "bg-secondary text-white shadow-md shadow-secondary/25 font-semibold" : "text-gray-700 hover:bg-gray-100 hover:text-secondary"
                }`}
              >
                <span className="relative shrink-0">
                  <Icon size={15} />
                  {href === "/business/mentions" && unseenMentions > 0 && (
                    <span className="absolute -top-2 -right-2.5 min-w-4 h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold leading-4 text-center">
                      {unseenMentions > 99 ? "99+" : unseenMentions}
                    </span>
                  )}
                </span>
                <span className={`${sb.label} truncate`}>{label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Who is logged in + logout, pinned at the bottom */}
        <div className="shrink-0 border-t border-gray-200 p-2 lg:p-3 space-y-2">
          <div className={`flex items-center gap-2 ${sb.center}`} title={name}>
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-extrabold text-primary">
              {initials(name)}
            </span>
            <span className={`${sb.label} min-w-0 truncate text-[13px] font-semibold text-secondary`}>{name}</span>
          </div>
          <button type="button" title="Logout" onClick={handleLogout}
            className="w-full btn btn-primary flex items-center gap-2 justify-center px-2">
            <MdLogout className="shrink-0 text-lg" />
            <span className={sb.label}>Logout</span>
          </button>
          <div className={`${sb.block} pt-1 text-center text-[11px] text-gray-400 space-x-3`}>
            <Link href="/contact-us" className="hover:text-primary">Help</Link>
            <Link href="/privacy-policy" className="hover:text-primary">Privacy</Link>
            <Link href="/terms-&-conditions" className="hover:text-primary">Terms</Link>
          </div>
        </div>
      </aside>

      {/* Content: fixed top bar with the page title, then the page */}
      <div className={`${sb.offset} flex-1 min-w-0 flex flex-col transition-[margin] duration-200`}>
        <div className={`fixed z-20 ${sb.left} right-0 top-0 h-16 px-3 lg:px-5 bg-white shadow flex items-center gap-2 lg:gap-3 transition-[left] duration-200`}>
          <button
            type="button"
            onClick={toggle}
            title="Show / hide menu"
            aria-label="Show / hide menu"
            className="shrink-0 rounded-lg p-2 text-2xl text-secondary hover:bg-gray-100 cursor-pointer"
          >
            {collapsed ? <MdMenu /> : expanded ? <MdMenuOpen /> : (
              <>
                <MdMenu className="lg:hidden" />
                <MdMenuOpen className="max-lg:hidden" />
              </>
            )}
          </button>
          {active && (
            <span className="max-sm:hidden inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary/10 text-secondary">
              <active.icon size={15} />
            </span>
          )}
          <h2 className="truncate text-[17px] font-bold text-[#0A3D6E] mb-0">{active?.label ?? "Business panel"}</h2>
        </div>
        <div key={pathname} className="flex-1 pt-16 animate-fadeIn">{children}</div>
      </div>
    </div>
  );
}
