"use client";

import { getMyBusiness, isBusiness } from "@/api/business";
import { apiErrorMessage } from "@/api/config";
import {
  downloadRiderTemplate,
  normalizePhone,
  parseRiderFile,
  parseRiderText,
  searchRiders,
  VEHICLE_TYPE_LABEL,
} from "@/api/serviceOrders";
import { getMyProfile } from "@/api/user";
import { logout, setUser } from "@/redux/auth/authSlice";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import toast from "react-hot-toast";
import { FaCheckCircle, FaFileUpload, FaPaste, FaTimes, FaUserPlus } from "react-icons/fa";
import { useDispatch, useSelector } from "react-redux";
import { cacheBusiness, cachedBusiness, markProfileFresh, profileFresh } from "@/app/business/_components/businessSession";

export type Counts = {
  total: number;
  pending: number;
  approved: number;
  completed: number;
  rejected: number;
  cancelled: number;
};

export type RiderInput = {
  riderName: string;
  riderPhone: string;
  vehicleNo?: string | null;
  vehicleType?: string | null;
  registered?: boolean; // found on GIGFINE (hint only)
};

// What the API takes for a rider (no UI-only fields)
export const toApiRider = (r: RiderInput) => ({
  riderName: r.riderName,
  riderPhone: r.riderPhone,
  vehicleNo: r.vehicleNo ?? null,
  vehicleType: r.vehicleType ?? null,
});

// Shapes of the backend DTOs (ServiceOrderDtos)
export type BusinessRef = {
  businessId: number;
  name: string;
  phone?: string | null;
  businessLocation?: string | null;
  status?: "INVITED" | "ACCEPTED" | "DECLINED" | null; // a garage on an order
  note?: string | null;
};

export type OrderRider = {
  id: number;
  riderName: string;
  riderPhone: string;
  vehicleNo?: string | null;
  vehicleType?: string | null;
  registered: boolean;
  status: string;
  garage?: BusinessRef | null;
  note?: string | null;
  servedAt?: string | null;
  ratingStars?: number | null;
  ratingComment?: string | null;
  // The rider's SENT bill (null until a garage sends one)
  billId?: number | null;
  billNo?: string | null;
  billStatus?: "ISSUED" | "DISPUTED" | "ACCEPTED" | null;
  billTotal?: number | null; // rupees
  billRiderTotal?: number | null;
};

export type Order = {
  id: number;
  rideBusiness: BusinessRef;
  title: string;
  description?: string | null;
  status: string;
  garages: BusinessRef[];
  riders: OrderRider[];
  counts: Counts;
  createdAt?: string;
};

export type Draft = {
  id: string;
  title?: string;
  description?: string;
  garageBusinessIds?: number[];
  riders?: RiderInput[];
  updatedAt?: string;
};

// What the server read from an Excel / CSV / pasted list
export type ParsedList = {
  riders: (RiderInput & { registered: boolean })[];
  skipped: { row: number; text: string; reason: string }[];
};

export type RiderMatch = { found: boolean; riderName?: string; riderPhone?: string; vehicleNo?: string | null };

export type Business = { id: number; type?: string | null; rentalsEnabled?: boolean };

// Vehicle rentals on for this business (admin switch; garages by default). Older backends without
// the field: garages only.
export const rentalsOn = (b?: Business | null) =>
  typeof b?.rentalsEnabled === "boolean" ? b.rentalsEnabled : b?.type === "GARAGE";
type Auth = { auth: { user: { userId: number; name: string } | null } };

export type OrderView = "ride" | "garage";

// Logged-in, approved business + its own business row (type decides ride / garage view)
export function useOrderBusiness() {
  const { user } = useSelector((state: Auth) => state.auth);
  const router = useRouter();
  const dispatch = useDispatch();
  // Loaded once per page load (businessSession.ts): no spinner on every menu click
  const [business, setBusiness] = useState<Business | null | undefined>(() => cachedBusiness<Business>(user));

  useEffect(() => {
    if (!user || !localStorage.getItem("token")) {
      dispatch(logout());
      router.replace("/business/login");
      return;
    }
    if (cachedBusiness(user) !== undefined) return;
    const loadBusiness = (userId: number) =>
      getMyBusiness(userId).then((b) => {
        cacheBusiness(userId, b);
        setBusiness(b ?? null);
      });
    (profileFresh(user)
      ? loadBusiness(user.userId)
      : getMyProfile().then((profile) => {
          dispatch(setUser(profile));
          markProfileFresh(profile);
          if (!isBusiness(profile)) {
            router.replace("/business/apply");
            return;
          }
          return loadBusiness(profile.userId);
        }))
      .catch((err) => {
        toast.error(apiErrorMessage(err, "Failed to load your business"));
        setBusiness(null);
      });
  }, []);

  const view: OrderView | null =
    business?.type === "RIDE_SHARING" ? "ride" : business?.type === "GARAGE" ? "garage" : null;
  return { user, business, view, loading: business === undefined };
}

export const gradient = "bg-gradient-to-br from-secondary to-[#0A3D6E]";

// Done / in service / waiting / rejected as one bar
export function SegmentBar({ counts, light = false }: { counts: Counts; light?: boolean }) {
  const parts: [number, string][] = [
    [counts.completed, "bg-green-600"],
    [counts.approved, "bg-blue-600"],
    [counts.rejected, "bg-red-500"],
    [counts.pending, "bg-amber-400"],
  ];
  const total = parts.reduce((s, [n]) => s + n, 0);
  return (
    <div className={`flex h-2 w-full overflow-hidden rounded-full ${light ? "bg-white/20" : "bg-gray-200"}`}>
      {total > 0 &&
        parts.map(([n, cls], i) => (n > 0 ? <div key={i} className={cls} style={{ flex: n }} /> : null))}
    </div>
  );
}

export function StatTile({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className="flex-1 min-w-24 rounded-2xl bg-white/12 px-3 py-3 text-center">
      <div className="text-2xl font-extrabold text-white">{value}</div>
      <div className="text-xs text-white/80">{label}</div>
    </div>
  );
}

export function Badge({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${className}`}>
      {children}
    </span>
  );
}

export function initials(name: string) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return ((parts[0][0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function Avatar({ name, tone = "bg-secondary/10 text-secondary" }: { name: string; tone?: string }) {
  return (
    <span className={`inline-flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${tone}`}>
      {initials(name)}
    </span>
  );
}

/**
 * The riders being typed for an order: one-by-one with type-ahead (phone 6+ digits or vehicle
 * number 3+ → GIGFINE matches, click = fill), or "Paste a list" (one rider per line), plus the list.
 */
export function RiderEditor({
  riders,
  onChange,
  taken = [],
}: {
  riders: RiderInput[];
  onChange: (riders: RiderInput[]) => void;
  taken?: string[]; // phones already on the order
}) {
  const empty = { riderName: "", riderPhone: "", vehicleNo: "", vehicleType: "" };
  const [form, setForm] = useState(empty);
  const [registered, setRegistered] = useState(false);
  const [matches, setMatches] = useState<RiderMatch[]>([]);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const used = new Set([...taken, ...riders.map((r) => r.riderPhone)]);

  const typed = (field: "riderPhone" | "vehicleNo", value: string) => {
    setForm((f) => ({ ...f, [field]: value }));
    setRegistered(false);
    if (timer.current) clearTimeout(timer.current);
    const q = value.trim();
    const letters = /[A-Za-z]/.test(q);
    const enough = letters ? q.replace(/[^A-Za-z0-9]/g, "").length >= 3 : q.replace(/\D/g, "").length >= 6;
    if (!enough) {
      setMatches([]);
      setQuery("");
      return;
    }
    timer.current = setTimeout(async () => {
      setQuery(q);
      setSearching(true);
      try {
        setMatches(await searchRiders(q));
      } catch {
        setMatches([]);
      } finally {
        setSearching(false);
      }
    }, 300);
  };

  const pick = (m: RiderMatch) => {
    setForm((f) => ({ ...f, riderName: m.riderName ?? "", riderPhone: m.riderPhone ?? "", vehicleNo: m.vehicleNo ?? "" }));
    setRegistered(true);
    setMatches([]);
    setQuery("");
    setError(null);
  };

  const add = () => {
    const phone = normalizePhone(form.riderPhone);
    const name = form.riderName.trim();
    const problem = !phone
      ? "Phone must be 10 digits starting with 9."
      : used.has(phone)
        ? "This phone is already on the order."
        : !name
          ? "Rider name is required."
          : null;
    if (problem) {
      setError(problem);
      return;
    }
    onChange([
      ...riders,
      {
        riderName: name,
        riderPhone: phone!,
        vehicleNo: form.vehicleNo.trim().toUpperCase() || null,
        vehicleType: form.vehicleType || null,
        registered,
      },
    ]);
    setForm(empty);
    setRegistered(false);
    setError(null);
  };

  // The server reads Excel / CSV / pasted lines (same rules as the app) and marks GIGFINE riders
  const [reading, setReading] = useState(false);
  const [preview, setPreview] = useState<ParsedList | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);

  const read = async (call: () => Promise<ParsedList>) => {
    setReading(true);
    try {
      setPreview(await call());
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not read the list"));
    } finally {
      setReading(false);
    }
  };

  const fresh = (preview?.riders ?? []).filter((r) => !used.has(r.riderPhone));

  const addPreview = () => {
    onChange([...riders, ...fresh]);
    toast.success(`${fresh.length} rider${fresh.length === 1 ? "" : "s"} added.`);
    setPreview(null);
    setPasteText("");
    setPasteOpen(false);
  };

  const showNoMatch = query && !searching && matches.length === 0 && !registered;

  return (
    <div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="relative">
          <label className="flex flex-col text-sm">
            Phone *
            <input
              className="form-control py-2!"
              placeholder="98XXXXXXXX"
              value={form.riderPhone}
              onChange={(e) => typed("riderPhone", e.target.value)}
            />
          </label>
        </div>
        <label className="flex flex-col text-sm">
          Vehicle number
          <input
            className="form-control py-2! uppercase"
            placeholder="BA 2 PA 1234"
            value={form.vehicleNo}
            onChange={(e) => typed("vehicleNo", e.target.value)}
          />
        </label>
      </div>

      {searching && <div className="mt-2 h-1 w-full animate-pulse rounded bg-secondary/30" />}
      {matches.length > 0 && (
        <ul className="mt-2 divide-y rounded-xl border border-secondary/20 bg-white shadow-lg">
          {matches.map((m) => (
            <li key={m.riderPhone}>
              <button
                type="button"
                className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-secondary/5 cursor-pointer"
                onClick={() => pick(m)}
              >
                <Avatar name={m.riderName ?? ""} />
                <span className="flex-1">
                  <span className="block font-semibold">{m.riderName}</span>
                  <span className="block text-xs text-gray-500">
                    {m.riderPhone}
                    {m.vehicleNo ? ` · ${m.vehicleNo}` : ""}
                  </span>
                </span>
                {m.riderPhone && used.has(m.riderPhone) && <span className="text-xs text-gray-400">Added</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {showNoMatch && (
        <p className="mt-2 text-xs text-amber-800">
          No rider found on GIGFINE. Type the name below; they will not get notifications.
        </p>
      )}
      {registered && (
        <p className="mt-2 flex items-center gap-1 text-xs text-green-700">
          <FaCheckCircle /> On GIGFINE: they get notifications and can rate the garage.
        </p>
      )}

      <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto]">
        <label className="flex flex-col text-sm">
          Rider name *
          <input
            className="form-control py-2!"
            value={form.riderName}
            onChange={(e) => setForm((f) => ({ ...f, riderName: e.target.value }))}
            onKeyDown={(e) => e.key === "Enter" && add()}
          />
        </label>
        <label className="flex flex-col text-sm">
          Vehicle
          <select
            className="form-control py-2!"
            value={form.vehicleType}
            onChange={(e) => setForm((f) => ({ ...f, vehicleType: e.target.value }))}
          >
            <option value="">—</option>
            {Object.entries(VEHICLE_TYPE_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && <p className="mt-2 text-sm font-semibold text-red-600">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary py-2 flex items-center gap-2" onClick={add}>
          <FaUserPlus /> Add rider
        </button>
        <button type="button" className="btn py-2 flex items-center gap-2" disabled={reading} onClick={() => fileInput.current?.click()}>
          <FaFileUpload /> Upload Excel / CSV
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) read(() => parseRiderFile(f));
          }}
        />
        <button type="button" className="btn py-2 flex items-center gap-2" onClick={() => setPasteOpen((v) => !v)}>
          <FaPaste /> {pasteOpen ? "Close paste" : "Paste a list"}
        </button>
        <button
          type="button"
          className="text-sm text-secondary underline cursor-pointer"
          onClick={() => downloadRiderTemplate().catch((err: unknown) => toast.error(apiErrorMessage(err, "Download failed")))}
        >
          Excel template
        </button>
      </div>
      <p className="mt-2 text-xs text-gray-500">
        Excel / CSV: columns <b>Name, Phone, Vehicle number, Vehicle type</b> (any order; other columns are ignored), or no
        header at all. Up to 500 rows.
      </p>

      {pasteOpen && (
        <div className="mt-3 rounded-xl bg-gray-50 p-3">
          <p className="mb-2 text-xs text-gray-600">
            One rider per line: <b>name, phone, vehicle number</b> (comma, tab or semicolon; copy rows from Excel
            works). Example: <code>Gopal Thapa, 9811111111, BA 2 PA 1234</code>
          </p>
          <textarea
            className="form-control w-full font-mono text-sm"
            rows={6}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-primary py-2 mt-2"
            onClick={() => read(() => parseRiderText(pasteText))}
            disabled={!pasteText.trim() || reading}
          >
            Read list
          </button>
        </div>
      )}

      {reading && <div className="mt-3 h-1 w-full animate-pulse rounded bg-secondary/30" />}

      {preview && (
        <div className="mt-3 rounded-2xl border border-secondary/20 bg-white p-4 shadow-lg">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex-1">
              <div className="text-lg font-extrabold text-[#0A3D6E]">
                {fresh.length} rider{fresh.length === 1 ? "" : "s"} found
              </div>
              <div className="text-xs text-gray-500">
                {[
                  `${fresh.filter((r) => r.registered).length} on GIGFINE`,
                  preview.riders.length - fresh.length > 0 && `${preview.riders.length - fresh.length} already on the order`,
                  preview.skipped.length > 0 && `${preview.skipped.length} row${preview.skipped.length === 1 ? "" : "s"} skipped`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </div>
            <button type="button" className="btn py-2" onClick={() => setPreview(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary py-2" disabled={fresh.length === 0} onClick={addPreview}>
              Add {fresh.length} rider{fresh.length === 1 ? "" : "s"}
            </button>
          </div>
          <ul className="mt-3 max-h-64 divide-y overflow-y-auto text-sm">
            {fresh.map((r) => (
              <li key={r.riderPhone} className="flex items-center gap-2 py-1.5">
                <Avatar name={r.riderName} />
                <span className="flex-1">
                  <b>{r.riderName}</b> {r.registered && <FaCheckCircle className="inline text-green-600" size={11} />}
                  <span className="block text-xs text-gray-500">
                    {[r.riderPhone, r.vehicleNo, r.vehicleType && VEHICLE_TYPE_LABEL[r.vehicleType as keyof typeof VEHICLE_TYPE_LABEL]]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
              </li>
            ))}
            {preview.skipped.map((s) => (
              <li key={`s${s.row}`} className="py-1.5 text-xs text-amber-800">
                Row {s.row}: {s.reason} <span className="text-gray-400">— {s.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {riders.length > 0 && (
        <ul className="mt-4 divide-y rounded-xl border border-gray-100">
          {riders.map((r, i) => (
            <li key={r.riderPhone} className="flex items-center gap-3 px-3 py-2">
              <span className="w-6 text-xs text-gray-400">{i + 1}</span>
              <Avatar name={r.riderName} />
              <span className="flex-1">
                <span className="block font-semibold">
                  {r.riderName} {r.registered && <FaCheckCircle className="inline text-green-600" size={12} />}
                </span>
                <span className="block text-xs text-gray-500">
                  {[r.riderPhone, r.vehicleNo, r.vehicleType && VEHICLE_TYPE_LABEL[r.vehicleType as keyof typeof VEHICLE_TYPE_LABEL]]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <button
                type="button"
                className="p-2 text-gray-400 hover:text-red-600 cursor-pointer"
                title="Remove"
                onClick={() => onChange(riders.filter((_, j) => j !== i))}
              >
                <FaTimes />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
