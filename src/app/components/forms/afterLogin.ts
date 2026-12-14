import toast from "react-hot-toast";
import { logout } from "@/redux/auth/authSlice";
import { ADMIN_URL, isAdmin } from "@/api/admin";
import { BUSINESS_URL, isBusiness } from "@/api/business";
import { isLister } from "@/api/rental";

export type LoginVariant = "user" | "business" | "rental";

// Where a user goes once logged in on the user / business / rental site (password or Google).
// The token is already in localStorage.
export function goAfterLogin(
  user: unknown,
  variant: LoginVariant,
  router: { push: (href: string) => void },
  dispatch: (action: ReturnType<typeof logout>) => unknown,
) {
  // Admins don't use the user site — hand the session over to the admin panel
  if (isAdmin(user)) {
    const token = localStorage.getItem("token") ?? "";
    dispatch(logout());
    toast.success("Redirecting to admin panel...");
    window.location.href = `${ADMIN_URL}/admin/login#token=${encodeURIComponent(token)}`;
    return;
  }

  if (variant === "business") {
    toast.success("Login successful!");
    router.push("/business");
    return;
  }

  if (variant === "rental") {
    // Back to the page that sent them to login (only rental pages)
    const next = new URLSearchParams(window.location.search).get("next");
    toast.success("Login successful!");
    router.push(next?.startsWith("/rent") ? next : isLister(user) ? "/rent/landlord" : "/rent");
    return;
  }

  // Businesses use their own site — hand the session over like admins
  if (isBusiness(user)) {
    const token = localStorage.getItem("token") ?? "";
    dispatch(logout());
    toast.success("Redirecting to business panel...");
    window.location.href = `${BUSINESS_URL}/business/login#token=${encodeURIComponent(token)}`;
    return;
  }

  // A garage's tracking link sent them to log in: back to that job (only /track pages)
  const next = new URLSearchParams(window.location.search).get("next");
  toast.success("Login successful!");
  router.push(next?.startsWith("/track/") ? next : "/home");
}
