import { cache } from "react";

// A vehicle of a garage's rental price list for the share page (gigfine.com/v/<id>, 2026-12-28). Read on the
// server from the public API (GET /api/v1/vehicle-rentals/public/listings/{id}, no login), cached for a minute.
// null = hidden, removed or a bad id.

export type RentalVehicle = {
  id: number;
  title: string;
  perHour?: number | null;
  perDay?: number | null;
  perWeek?: number | null;
  perMonth?: number | null;
  deposit?: number | null;
  units: number;
  available: number;
  note?: string | null;
  terms?: { gear?: string | null; fuel?: string | null; licence?: boolean | null; helmet?: boolean | null; delivery?: boolean | null; kmPerDay?: number | null } | null;
  photos?: string[];
  garage?: { name: string; location?: string | null; mapsUrl?: string | null; rating?: number | null; ratingCount?: number } | null;
};

const API = (process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || "https://api.gigfine.com").replace(/\/$/, "");

export const getVehicle = cache(async (id: string): Promise<RentalVehicle | null> => {
  if (!/^\d{1,12}$/.test(id)) return null;
  try {
    const res = await fetch(`${API}/api/v1/vehicle-rentals/public/listings/${id}`, { next: { revalidate: 60 } });
    if (!res.ok) return null;
    return (await res.json()) as RentalVehicle;
  } catch {
    return null;
  }
});

const rs = (n: number) => `Rs ${n.toLocaleString("en-IN")}`;

export const prices = (v: RentalVehicle) =>
  ([[v.perHour, "hour"], [v.perDay, "day"], [v.perWeek, "week"], [v.perMonth, "month"]] as const)
    .filter(([p]) => p != null)
    .map(([p, unit]) => `${rs(p as number)} / ${unit}`);

// Same words as the app (rental_api.dart RentalTerms.chips)
export const conditions = (v: RentalVehicle) => {
  const t = v.terms ?? {};
  const fuel: Record<string, string> = { SAME_LEVEL: "Return with the same fuel", FULL_TANK: "Return with a full tank", INCLUDED: "Fuel included" };
  return [
    t.gear === "MANUAL" ? "Manual" : t.gear === "AUTOMATIC" ? "Automatic" : null,
    t.licence ? "Licence needed" : null,
    t.helmet ? "Helmet included" : null,
    t.fuel ? fuel[t.fuel] : null,
    t.kmPerDay ? `Up to ${t.kmPerDay} km a day` : null,
    t.delivery ? "Delivered to you" : null,
    v.deposit != null ? `Deposit ${rs(v.deposit)}` : null,
  ].filter((x): x is string => !!x);
};
