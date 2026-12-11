// "use client";
// import { usePathname } from "next/navigation";
// import MainHeader from "./mainHeader";
// import LoggedHeader from "./loggedHeader";
// import { useSelector } from "react-redux";

// export default function HeaderSwitcher() {
// const user = useSelector((state) => state.auth.user);

//   const isLoggedIn = !!user;

//   const pathname = usePathname();

//   const dashboardRoutes = ["/dashboard", "/home"];

//   return dashboardRoutes.includes(pathname) ? <LoggedHeader /> : <MainHeader />;
// }

"use client";
import MainHeader from "./mainHeader";
import LoggedHeader from "./loggedHeader";
import BusinessHeader from "./businessHeader";
import RentalHeader from "./rentalHeader";
import { useSelector } from "react-redux";
import { usePathname } from "next/navigation";
import { useBusinessShell } from "@/app/business/_components/businessShell";
import { isAuthPage } from "@/app/components/ui/authShell";

export default function HeaderSwitcher() {
  const pathname = usePathname();
  
  // Admin pages मा header नै नदेखाउने
  const user = useSelector((state: any) => state.auth.user);
  const businessShell = useBusinessShell();
  // Login pages draw their own brand bar (AuthShell)
  if (isAuthPage(pathname)) return null;
  if (pathname.startsWith("/admin")) {
    return null;
  }
  // business.gigfine.com has its own header
  if (pathname === "/business" || pathname.startsWith("/business/")) {
    // Logged-in business: the sidebar has the menu and logout, so no header
    return businessShell ? null : <BusinessHeader />;
  }
  // rent.gigfine.com has its own header too
  if (pathname === "/rent" || pathname.startsWith("/rent/")) {
    return <RentalHeader />;
  }

  return user ? <LoggedHeader /> : <MainHeader />;
}
