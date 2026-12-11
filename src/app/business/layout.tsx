import type { Metadata } from "next";
import BusinessShell from "./_components/businessShell";

// Logged-in area — keep it out of search results
export const metadata: Metadata = {
  title: "Business Panel",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  // Logged-in business: sidebar menu + logout (see businessShell.tsx)
  return <BusinessShell>{children}</BusinessShell>;
}
