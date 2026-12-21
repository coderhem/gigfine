"use client";

import { formatRs, paisaOf } from "@/api/serviceBills";
import { RATE_UNIT_LABEL, RATE_UNITS, URGENCY_COLOR, URGENCY_LABEL, whenText } from "@/api/vehicleRentals";
import type { ReactNode } from "react";
import { FaUser } from "react-icons/fa";

export type Listing = {
  id: number;
  vehicleType: string;
  brand?: string | null;
  model: string; // the type name, shown as "Type" (Pulsar)
  cc?: number | null;
  modelYear?: number | null; // 2022
  title: string;
  perHour?: number | null;
  perDay?: number | null;
  perWeek?: number | null;
  perMonth?: number | null;
  deposit?: number | null;
  units: number;
  out: number;
  available: number;
  note?: string | null;
  active: boolean;
};

export type RentalDoc = { id: number; kind: string; fileName: string; createdAt?: string };

export type Rental = {
  id: number;
  rentalNo: string;
  listingId?: number | null;
  vehicleType?: string | null;
  brand?: string | null;
  model?: string | null;
  cc?: number | null;
  modelYear?: number | null;
  vehicle: string;
  plateNo: string;
  color?: string | null;
  startKm?: number | null;
  endKm?: number | null;
  kmDriven?: number | null;
  vehicleNote?: string | null;
  customerName: string;
  customerPhone: string;
  customerAddress?: string | null;
  licenseNo?: string | null;
  customerIdNo?: string | null;
  guarantorName?: string | null;
  guarantorPhone?: string | null;
  guarantorAddress?: string | null;
  guarantorRelation?: string | null;
  guarantorIdNo?: string | null;
  startAt: string;
  dueAt: string;
  rateUnit?: string | null;
  rate?: number | null;
  quantity?: number | null;
  amount: number;
  extra: number;
  paid: number;
  balance: number;
  deposit: number;
  depositReturned: boolean;
  status: "ACTIVE" | "RETURNED" | "CANCELLED";
  urgency: string;
  lateMinutes: number;
  returnedAt?: string | null;
  note?: string | null;
  docCount: number;
  docs?: RentalDoc[];
  history?: { text: string; createdAt: string }[];
};

export type Summary = {
  out: number;
  overdue: number;
  dueToday: number;
  dueTomorrow: number;
  later: number;
  startedToday: number;
  returnedToday: number;
  toCollect: number;
  depositsHeld: number;
  counts: Record<string, number>;
};

export const priceOf = (l: Listing, unit: string) =>
  ({ HOUR: l.perHour, DAY: l.perDay, WEEK: l.perWeek, MONTH: l.perMonth })[unit] ?? null;

// "Rs 1,500 / day" chips
export function Prices({ listing }: { listing: Listing }) {
  return (
    <div className="flex flex-wrap gap-2">
      {RATE_UNITS.filter((u) => priceOf(listing, u) != null).map((u) => (
        <span key={u} className={`rounded-lg px-2.5 py-1 text-sm ${u === "DAY" ? "bg-secondary/10" : "bg-gray-100"}`}>
          <b className="text-[#0A3D6E]">{formatRs(paisaOf(priceOf(listing, u)))}</b>{" "}
          <span className="text-gray-500">/ {RATE_UNIT_LABEL[u as keyof typeof RATE_UNIT_LABEL].toLowerCase()}</span>
        </span>
      ))}
    </div>
  );
}

// One rented vehicle on the board, with a coloured bar by return time
export function RentalCard({ r, onReturned }: { r: Rental; onReturned?: () => void }) {
  const color = URGENCY_COLOR[r.urgency as keyof typeof URGENCY_COLOR] ?? "#9E9E9E";
  return (
    <div className="flex h-full overflow-hidden rounded-2xl bg-white shadow-md transition hover:shadow-lg">
      <div className="w-1.5 shrink-0" style={{ background: color }} />
      <div className="min-w-0 flex-1 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-lg font-extrabold tracking-wide text-gray-900">{r.plateNo}</div>
            <div className="truncate text-xs text-gray-500">
              {r.vehicle} · {r.rentalNo}
            </div>
          </div>
          <span className="shrink-0 rounded-full px-3 py-0.5 text-xs font-bold" style={{ color, background: `${color}1f` }}>
            {URGENCY_LABEL[r.urgency as keyof typeof URGENCY_LABEL] ?? r.urgency}
          </span>
        </div>
        <div className="mt-2 flex items-center gap-2 truncate text-sm text-gray-700">
          <FaUser className="text-gray-400" /> {r.customerName} · {r.customerPhone}
        </div>
        <div className="mt-1 text-sm font-bold" style={{ color }}>
          {whenText(r)}
        </div>
        <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
          {r.balance > 0 && <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-red-700">To get {formatRs(paisaOf(r.balance))}</span>}
          {r.balance < 0 && <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-blue-700">To give back {formatRs(paisaOf(-r.balance))}</span>}
          {r.deposit > 0 && !r.depositReturned && (
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600">Deposit {formatRs(paisaOf(r.deposit))}</span>
          )}
        </div>
        {r.status === "ACTIVE" && onReturned && (
          <div className="mt-3 flex justify-end gap-2">
            {/* a button, not <a>: the card is already inside a Link */}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                window.location.href = `tel:${r.customerPhone}`;
              }}
              className="btn py-1.5 px-3 text-sm cursor-pointer"
            >
              Call
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onReturned();
              }}
              className="btn py-1.5 px-3 text-sm bg-green-700! text-white! border-green-700! cursor-pointer"
            >
              Returned
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function Section({ step, title, hint, children }: { step: number; title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-md">
      <h3 className="mb-1 flex items-center gap-2 text-base font-extrabold text-[#0A3D6E]">
        <span className="flex size-6 items-center justify-center rounded-full bg-secondary text-xs text-white">{step}</span>
        {title}
      </h3>
      {hint && <p className="mb-3 text-sm text-gray-500">{hint}</p>}
      <div className={hint ? "" : "mt-3"}>{children}</div>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-gray-600">{label}</span>
      {children}
    </label>
  );
}

export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-4 py-1.5 text-sm font-semibold cursor-pointer ${on ? "bg-secondary text-white" : "bg-gray-100 text-[#0A3D6E]"}`}
    >
      {children}
    </button>
  );
}
