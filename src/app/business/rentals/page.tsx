"use client";

import { apiErrorMessage } from "@/api/config";
import { formatRs, paisaOf } from "@/api/serviceBills";
import { getGarageRentals, URGENCIES, URGENCY_COLOR, URGENCY_LABEL } from "@/api/vehicleRentals";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FaKey, FaSearch, FaTags } from "react-icons/fa";
import { gradient, StatTile, useOrderBusiness } from "../orders/_components/orderUi";
import { RentalCard, type Rental, type Summary } from "./_components/rentalUi";
import { ReturnModal } from "./_components/returnModal";

const FILTERS: [string, string][] = [
  ["OUT", "Out now"],
  ["OVERDUE", "Late"],
  ["TODAY", "Due today"],
  ["TOMORROW", "Due tomorrow"],
  ["LATER", "Later"],
  ["RETURNED", "Returned"],
  ["ALL", "All"],
];

const SORTS: [string, string][] = [
  ["DUE", "Return time (late first)"],
  ["NEWEST", "Newest first"],
  ["NAME", "Customer name (A-Z)"],
];

// Garage: the day's board of rented vehicles. Late red → today amber → tomorrow yellow → later green;
// Returned marks one complete. Search, sort, chips with counts, money still to get.
export default function BusinessRentals() {
  const { user, business, view, loading } = useOrderBusiness();
  const [filter, setFilter] = useState("OUT");
  const [sort, setSort] = useState("DUE");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [data, setData] = useState<{ rentals: Rental[]; summary: Summary } | null>(null);
  const [returning, setReturning] = useState<Rental | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(() => {
    getGarageRentals(filter, query, sort)
      .then(setData)
      .catch((err) => toast.error(apiErrorMessage(err, "Failed to load rentals")));
  }, [filter, query, sort]);

  useEffect(() => {
    if (view !== "garage") return;
    load();
    // colours move with the clock: refresh every 5 minutes while open
    const t = setInterval(load, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, [view, load]);

  if (loading || !user) return <LoadingSvg className="absolute left-1/2 top-1/2 -translate-1/2 size-20" />;
  if (view !== "garage") {
    return (
      <section className="py-16">
        <div className="container max-w-xl text-center">
          <h2 className="h3">Vehicle rentals</h2>
          <p className="text-gray-500">
            Rentals are for garages. Your business type is <b>{business?.type ?? "not set"}</b>. Ask GIGFINE to set it.
          </p>
        </div>
      </section>
    );
  }

  const s = data?.summary;
  const rentals = data?.rentals ?? [];
  const grouped = filter === "OUT" && sort === "DUE" && !query;

  const card = (r: Rental) => (
    <Link key={r.id} href={`/business/rentals/${r.id}`}>
      <RentalCard r={r} onReturned={() => setReturning(r)} />
    </Link>
  );

  return (
    <section className="pb-12">
      <div className={`${gradient} pt-8 pb-10 rounded-b-[2rem] shadow-lg`}>
        <div className="container">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="h3 mb-0 text-white">Vehicle rentals</h2>
              <p className="mb-0 text-sm text-white/80">Which vehicle is out, with whom, and when it must come back.</p>
            </div>
            <div className="flex gap-2">
              <Link href="/business/rentals/prices" className="btn py-2 bg-white/15! text-white! border-white/30! flex items-center gap-2">
                <FaTags /> Price list
              </Link>
              <Link href="/business/rentals/new" className="btn btn-primary py-2 flex items-center gap-2">
                <FaKey /> Rent out
              </Link>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <StatTile value={s ? s.overdue : "-"} label="Late" />
            <StatTile value={s ? s.dueToday : "-"} label="Due today" />
            <StatTile value={s ? s.out : "-"} label="Out now" />
            <StatTile value={s ? formatRs(paisaOf(s.toCollect)) : "-"} label="Still to get" />
          </div>
          {s && (
            <p className="mt-3 mb-0 text-sm text-white/80">
              Today: {s.startedToday} rented out · {s.returnedToday} came back
              {s.depositsHeld > 0 ? ` · deposits held ${formatRs(paisaOf(s.depositsHeld))}` : ""}
            </p>
          )}
        </div>
      </div>

      <div className="container">
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <div className="relative min-w-60 flex-1">
            <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              className="w-full rounded-full border border-gray-200 bg-white py-2 pl-9 pr-4 shadow-sm"
              placeholder="Search plate, name, phone or R-no."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <select className="rounded-full border border-gray-200 bg-white px-4 py-2 shadow-sm" value={sort} onChange={(e) => setSort(e.target.value)}>
            {SORTS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {FILTERS.map(([value, label]) => {
            const n = s?.counts?.[value];
            const color = URGENCY_COLOR[value as keyof typeof URGENCY_COLOR];
            return (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setData(null);
                  setFilter(value);
                }}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold cursor-pointer ${filter === value ? "text-white" : "bg-white shadow"}`}
                style={filter === value ? { background: color ?? "#0C589C" } : { color: color ?? "#0A3D6E" }}
              >
                {label} {n != null && <span className="opacity-70">{n}</span>}
              </button>
            );
          })}
        </div>

        {data === null ? (
          <div className="flex justify-center py-10">
            <LoadingSvg className="size-14" />
          </div>
        ) : rentals.length === 0 ? (
          <div className="mt-4 rounded-2xl bg-white p-10 text-center text-gray-500 shadow-md">
            {query ? "No rental matches the search." : filter === "OUT" ? "No vehicle is rented out. Click Rent out when a customer takes one." : "Nothing here."}
          </div>
        ) : grouped ? (
          URGENCIES.filter((u) => rentals.some((r) => r.urgency === u)).map((u) => {
            const color = URGENCY_COLOR[u as keyof typeof URGENCY_COLOR];
            const rows = rentals.filter((r) => r.urgency === u);
            return (
              <div key={u} className="mt-6">
                <h3 className="mb-3 flex items-center gap-3 text-base font-extrabold" style={{ color }}>
                  {URGENCY_LABEL[u as keyof typeof URGENCY_LABEL]} · {rows.length}
                  <span className="h-px flex-1" style={{ background: `${color}55` }} />
                </h3>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{rows.map(card)}</div>
              </div>
            );
          })
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{rentals.map(card)}</div>
        )}
      </div>

      {returning && (
        <ReturnModal
          rental={returning}
          onClose={() => setReturning(null)}
          onDone={() => {
            setReturning(null);
            load();
          }}
        />
      )}
    </section>
  );
}
