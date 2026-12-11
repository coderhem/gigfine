"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { MdLogout } from "react-icons/md";
import { FaBell, FaClipboardList, FaFileInvoice, FaFlag } from "react-icons/fa";
import headerLogo from "@/public/images/gigfine-logo-img.png";
import { logout } from "@/redux/auth/authSlice";
import { isBusiness } from "@/api/business";
import { initials } from "@/app/business/orders/_components/orderUi";

// Approved businesses only. `match` decides which tab is lit (sub-pages light their tab too).
const NAV = [
  { href: "/business", label: "Reports", icon: FaFlag, match: (p: string) => p === "/business" || p.startsWith("/business/reports") },
  // Ride-sharing companies and garages (other types see a short note there)
  {
    href: "/business/orders",
    label: "Orders",
    icon: FaClipboardList,
    match: (p: string) => p.startsWith("/business/orders") && !p.startsWith("/business/orders/statement"),
  },
  { href: "/business/orders/statement", label: "Bills", icon: FaFileInvoice, match: (p: string) => p.startsWith("/business/orders/statement") },
  { href: "/business/notifications", label: "Notifications", icon: FaBell, match: (p: string) => p.startsWith("/business/notifications") },
];

// Header for business.gigfine.com (/business/*). Same height on every screen (main has a fixed
// top gap): tabs show icons only on small screens.
const BusinessHeader = () => {
  const { user } = useSelector((state: { auth: { user: { name?: string; roles?: string[] } | null } }) => state.auth);
  const dispatch = useDispatch();
  const router = useRouter();
  const pathname = usePathname() ?? "";

  const handleLogout = () => {
    dispatch(logout());
    router.push("/business/login");
  };

  return (
    <header className="fixed left-0 right-0 z-30 bg-white/95 backdrop-blur shadow-md">
      <div className="container">
        <div className="py-3 md:py-4 flex items-center justify-between gap-3">
          <Link href="/business" className="flex shrink-0 items-center gap-2">
            <Image
              src={headerLogo}
              width={600}
              height={200}
              alt="GIGFINE Business"
              loading="eager"
              className="w-24 md:w-40 h-auto"
            />
            <span className="max-sm:hidden text-xs font-bold uppercase tracking-wide px-2 py-1 rounded-md bg-secondary text-white">
              Business
            </span>
          </Link>

          {user ? (
            <div className="flex min-w-0 items-center gap-2 md:gap-4">
              {isBusiness(user) && (
                <nav aria-label="Business" className="flex items-center gap-1 rounded-full bg-gray-100 p-1">
                  {NAV.map(({ href, label, icon: Icon, match }) => {
                    const active = match(pathname);
                    return (
                      <Link
                        key={href}
                        href={href}
                        title={label}
                        aria-current={active ? "page" : undefined}
                        className={`flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold transition-colors ${
                          active ? "bg-secondary text-white shadow" : "text-secondary hover:bg-white"
                        }`}
                      >
                        <Icon className="shrink-0" size={14} />
                        <span className="max-lg:hidden">{label}</span>
                      </Link>
                    );
                  })}
                </nav>
              )}
              <div className="flex items-center gap-2 border-l pl-2 md:pl-4">
                <span
                  className="max-sm:hidden inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-extrabold text-primary"
                  title={user.name}
                >
                  {initials(user.name ?? "")}
                </span>
                <span className="max-xl:hidden max-w-36 truncate text-sm font-semibold text-secondary">{user.name}</span>
                <button
                  type="button"
                  className="flex items-center gap-1 rounded-full p-2 text-gray-500 hover:bg-gray-100 hover:text-primary transition-colors cursor-pointer"
                  onClick={handleLogout}
                  title="Logout"
                >
                  <MdLogout size={18} />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link href="/business/login" className="btn btn-primary py-2">
                Login
              </Link>
              <Link href="/business/register" className="btn btn-blue py-2 max-sm:hidden">
                Register
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default BusinessHeader;
