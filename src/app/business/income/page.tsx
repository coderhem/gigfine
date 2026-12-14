"use client";

import { apiErrorMessage } from "@/api/config";
import { downloadIncome, getIncome, isoDay } from "@/api/garageJobs";
import { formatRs, paisaOf } from "@/api/serviceBills";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { FaChevronLeft, FaChevronRight, FaDownload } from "react-icons/fa";
import { gradient, StatTile, useOrderBusiness } from "../orders/_components/orderUi";

type IncomeDay = { date: string; bills: number; total: number; received: number };
type IncomeRow = {
  billId: number;
  billNo: string;
  source: "JOB" | "ORDER";
  jobId?: number | null;
  orderId?: number | null;
  title: string;
  customer?: string | null;
  vehicleNo?: string | null;
  issuedAt: string;
  total: number;
  received: number;
  paid: boolean;
};
type Income = {
  from: string;
  to: string;
  bills: number;
  total: number;
  received: number;
  pending: number;
  walkInTotal: number;
  ordersTotal: number;
  jobsDelivered: number;
  days: IncomeDay[];
  rows: IncomeRow[];
};

type Mode = "today" | "yesterday" | "dates" | "month";

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

// Revenue of the garage: walk-in job bills + service order bills, by sent date
export default function BusinessIncome() {
  const { user, business, view, loading } = useOrderBusiness();
  const [mode, setMode] = useState<Mode>("today");
  const today = useMemo(() => new Date(), []);
  const [from, setFrom] = useState(isoDay(addDays(today, -6)));
  const [to, setTo] = useState(isoDay(today));
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  // income of one range ("from|to"); another range shows the spinner until it loads
  const [loaded, setLoaded] = useState<{ key: string; income: Income | null } | null>(null);

  const range = useMemo((): [string, string] => {
    switch (mode) {
      case "today":
        return [isoDay(today), isoDay(today)];
      case "yesterday":
        return [isoDay(addDays(today, -1)), isoDay(addDays(today, -1))];
      case "month":
        return [isoDay(month), isoDay(new Date(month.getFullYear(), month.getMonth() + 1, 0))];
      default:
        return from <= to ? [from, to] : [to, from];
    }
  }, [mode, today, month, from, to]);

  useEffect(() => {
    if (view !== "garage") return;
    const key = range.join("|");
    getIncome(range[0], range[1])
      .then((d: Income) => setLoaded({ key, income: d }))
      .catch((err) => {
        toast.error(apiErrorMessage(err, "Failed to load income"));
        setLoaded({ key, income: null });
      });
  }, [view, range]);

  if (loading || !user) return <LoadingSvg className="absolute left-1/2 top-1/2 -translate-1/2 size-20" />;
  if (view !== "garage") {
    return (
      <section className="py-16">
        <div className="container max-w-xl text-center">
          <h2 className="h3">Income</h2>
          <p className="text-gray-500">
            Income is for garages. Your business type is <b>{business?.type ?? "not set"}</b>.
          </p>
        </div>
      </section>
    );
  }

  const data = loaded?.key === range.join("|") ? loaded.income : null;
  const waiting = loaded?.key !== range.join("|");
  const thisMonth = month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth();
  const maxDay = Math.max(1, ...(data?.days ?? []).map((d) => paisaOf(d.total)));
  const walkIn = paisaOf(data?.walkInTotal);
  const orders = paisaOf(data?.ordersTotal);

  return (
    <section className="pb-12">
      <div className={`${gradient} pt-8 pb-10 rounded-b-[2rem] shadow-lg`}>
        <div className="container">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="h3 mb-0 text-white">Income</h2>
              <p className="mb-0 text-sm text-white/80">Bills you sent: walk-in job cards and service orders.</p>
            </div>
            <button
              type="button"
              className="btn py-2 bg-white/15! text-white! border-white/30! flex items-center gap-2"
              onClick={() => downloadIncome(range[0], range[1]).catch((err: unknown) => toast.error(apiErrorMessage(err, "Download failed")))}
            >
              <FaDownload /> CSV
            </button>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            {(
              [
                ["today", "Today"],
                ["yesterday", "Yesterday"],
                ["dates", "Dates"],
                ["month", "Monthly"],
              ] as [Mode, string][]
            ).map(([m, l]) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold cursor-pointer ${mode === m ? "bg-white text-[#0A3D6E]" : "bg-white/15 text-white"}`}
              >
                {l}
              </button>
            ))}
            {mode === "dates" && (
              <span className="flex items-center gap-2 text-white">
                <input type="date" className="rounded-lg px-2 py-1 text-gray-800" value={from} max={isoDay(today)} onChange={(e) => e.target.value && setFrom(e.target.value)} />
                to
                <input type="date" className="rounded-lg px-2 py-1 text-gray-800" value={to} max={isoDay(today)} onChange={(e) => e.target.value && setTo(e.target.value)} />
              </span>
            )}
            {mode === "month" && (
              <span className="flex items-center gap-2 text-white">
                <button type="button" className="p-2 cursor-pointer" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>
                  <FaChevronLeft />
                </button>
                <b className="min-w-32 text-center">{month.toLocaleDateString([], { month: "long", year: "numeric" })}</b>
                <button type="button" disabled={thisMonth} className="p-2 cursor-pointer disabled:opacity-30" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>
                  <FaChevronRight />
                </button>
              </span>
            )}
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <StatTile value={data ? formatRs(paisaOf(data.total)) : "-"} label={`Total · ${data?.bills ?? 0} bills`} />
            <StatTile value={data ? formatRs(paisaOf(data.received)) : "-"} label="Received" />
            <StatTile value={data ? formatRs(paisaOf(data.pending)) : "-"} label="To get" />
            <StatTile value={data ? data.jobsDelivered : "-"} label="Vehicles delivered" />
          </div>
        </div>
      </div>

      <div className="container mt-6">
        {waiting ? (
          <div className="flex justify-center py-10">
            <LoadingSvg className="size-14" />
          </div>
        ) : data === null ? (
          <p className="py-10 text-center text-gray-500">Could not load the income. Try again.</p>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
            <div className="space-y-5">
              <div className="rounded-2xl bg-white p-5 shadow-md">
                <h3 className="mb-3 text-base font-extrabold text-[#0A3D6E]">Where it came from</h3>
                <div className="flex h-3 overflow-hidden rounded-full bg-gray-100">
                  {walkIn > 0 && <div className="bg-secondary" style={{ flex: walkIn }} />}
                  {orders > 0 && <div className="bg-amber-400" style={{ flex: orders }} />}
                </div>
                <div className="mt-3 space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full bg-secondary" /> Walk-in jobs
                    </span>
                    <b>{formatRs(walkIn)}</b>
                  </div>
                  <div className="flex justify-between">
                    <span className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full bg-amber-400" /> Service orders
                    </span>
                    <b>{formatRs(orders)}</b>
                  </div>
                </div>
              </div>

              {data.days.length > 1 && (
                <div className="rounded-2xl bg-white p-5 shadow-md">
                  <h3 className="mb-3 text-base font-extrabold text-[#0A3D6E]">By day</h3>
                  <div className="space-y-1.5">
                    {data.days.map((d) => (
                      <div key={d.date} className="flex items-center gap-2 text-xs">
                        <span className="w-20 shrink-0 text-gray-500">
                          {new Date(`${d.date}T00:00:00`).toLocaleDateString([], { day: "numeric", month: "short" })}
                        </span>
                        <div className="h-3 flex-1 rounded-full bg-gray-100">
                          <div className="h-full rounded-full bg-secondary" style={{ width: `${(paisaOf(d.total) / maxDay) * 100}%` }} />
                        </div>
                        <span className="w-24 shrink-0 text-right font-semibold">{formatRs(paisaOf(d.total))}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white p-5 shadow-md">
              <h3 className="mb-3 text-base font-extrabold text-[#0A3D6E]">Bills ({data.rows.length})</h3>
              {data.rows.length === 0 ? (
                <p className="py-6 text-center text-gray-500">No bill sent in this time.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
                        <th className="py-2 pr-2">Sent</th>
                        <th className="py-2 pr-2">Bill</th>
                        <th className="py-2 pr-2">For</th>
                        <th className="py-2 pr-2 text-right">Total</th>
                        <th className="py-2 text-right">Received</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map((r) => (
                        <tr key={r.billId} className="border-b border-gray-100">
                          <td className="py-2 pr-2 whitespace-nowrap text-gray-500">{new Date(r.issuedAt).toLocaleDateString()}</td>
                          <td className="py-2 pr-2">
                            <Link className="font-semibold text-secondary hover:underline" href={r.source === "JOB" ? `/business/jobs/${r.jobId}` : `/business/orders/${r.orderId}`}>
                              {r.title}
                            </Link>
                            <div className="text-xs text-gray-400">
                              {r.billNo} · {r.source === "JOB" ? "Walk-in" : "Service order"}
                            </div>
                          </td>
                          <td className="py-2 pr-2">
                            {r.customer}
                            {r.vehicleNo && <div className="text-xs text-gray-400">{r.vehicleNo}</div>}
                          </td>
                          <td className="py-2 pr-2 text-right font-bold">{formatRs(paisaOf(r.total))}</td>
                          <td className={`py-2 text-right font-semibold ${r.paid ? "text-green-700" : "text-amber-700"}`}>
                            {r.paid ? "Paid" : formatRs(paisaOf(r.received))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
