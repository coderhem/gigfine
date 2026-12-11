"use client";

import { apiErrorMessage } from "@/api/config";
import { BILL_STATUS_BADGE, BILL_STATUS_LABEL, downloadStatement, getStatement, monthKey, PAYMENT_METHOD_LABEL, rs } from "@/api/serviceBills";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import Link from "next/link";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FaArrowLeft, FaChevronLeft, FaChevronRight, FaFileExcel } from "react-icons/fa";
import { Badge, gradient, StatTile, useOrderBusiness } from "../_components/orderUi";

type Party = {
  businessId?: number | null;
  name: string;
  bills: number;
  total: number;
  companyTotal: number;
  companyPaid: number;
  companyUnpaid: number;
  riderTotal: number;
  riderCollected: number;
};

type Row = {
  billId: number;
  billNo: string;
  orderId: number;
  orderTitle: string;
  riderName: string;
  vehicleNo?: string | null;
  partyName: string;
  status: keyof typeof BILL_STATUS_LABEL;
  issuedAt?: string | null;
  total: number;
  companyTotal: number;
  riderTotal: number;
  companyPaidOn?: string | null;
  paymentMethod?: string | null;
  paymentRef?: string | null;
  riderCollectedAt?: string | null;
};

type Statement = {
  month: string;
  side: "GARAGE" | "RIDE_SHARING";
  businessName: string;
  bills: number;
  accepted: number;
  paid: number;
  total: number;
  companyTotal: number;
  companyPaid: number;
  companyUnpaid: number;
  riderTotal: number;
  riderCollected: number;
  riderUncollected: number;
  parties: Party[];
  rows: Row[];
  truncated: boolean;
};

// Bills of a month from every order (User-Service GET /service-orders/statement). Garage: what each
// company owes it; ride business: what it owes each garage.
export default function BillStatementPage() {
  const { user, view, loading } = useOrderBusiness();
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [data, setData] = useState<Statement | null>(null);
  const key = monthKey(month);

  useEffect(() => {
    if (!view) return;
    let live = true;
    getStatement(key)
      .then((d) => live && setData(d))
      .catch((err) => toast.error(apiErrorMessage(err, "Failed to load the statement")));
    return () => {
      live = false;
    };
  }, [view, key]);

  if (loading || !user) return <LoadingSvg className="absolute left-1/2 top-1/2 -translate-1/2 size-20" />;
  if (!view) return <p className="py-16 text-center text-gray-500">Bill statements are for ride-sharing companies and garages.</p>;

  const garage = view === "garage";
  const now = new Date();
  const thisMonth = month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth();
  const move = (by: number) => {
    setData(null);
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + by, 1));
  };
  const d = data?.month === key ? data : null;

  return (
    <section className="pb-12">
      <div className={`${gradient} pt-8 pb-10 rounded-b-[2rem] shadow-lg`}>
        <div className="container">
          <Link href="/business/orders" className="flex items-center gap-2 text-sm text-white/80 hover:text-white">
            <FaArrowLeft /> Service orders
          </Link>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <h2 className="h3 mb-0 flex-1 text-white">Bills statement</h2>
            <div className="flex items-center gap-1 rounded-full bg-white/15 px-2 py-1 text-white">
              <button type="button" className="p-2 cursor-pointer" title="Previous month" onClick={() => move(-1)}><FaChevronLeft /></button>
              <span className="min-w-32 text-center font-bold">{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</span>
              <button type="button" className="p-2 cursor-pointer disabled:opacity-40" title="Next month" disabled={thisMonth} onClick={() => move(1)}><FaChevronRight /></button>
            </div>
            <button type="button" className="btn py-2 bg-white/15! text-white! border-white/30! flex items-center gap-2"
              onClick={() => downloadStatement(key).catch((err: unknown) => toast.error(apiErrorMessage(err, "Download failed")))}>
              <FaFileExcel /> Excel
            </button>
          </div>
          {d && (
            <>
              <div className="mt-4 text-3xl font-extrabold text-white">{rs(d.total)}</div>
              <p className="mb-0 text-sm text-white/80">
                {d.bills} bill{d.bills === 1 ? "" : "s"} · companies {rs(d.companyTotal)} · riders {rs(d.riderTotal)}
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <StatTile value={rs(d.companyPaid)} label={garage ? "Received" : "Paid"} />
                <StatTile value={rs(d.companyUnpaid)} label={garage ? "To receive" : "To pay"} />
                {garage && <StatTile value={rs(d.riderCollected)} label="From riders" />}
                {garage && <StatTile value={rs(d.riderUncollected)} label="Riders not marked" />}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="container mt-8">
        {!d ? (
          <LoadingSvg className="mx-auto size-16" />
        ) : d.bills === 0 ? (
          <p className="py-10 text-center text-gray-500">No bill sent this month.</p>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1fr_2.2fr]">
            <div className="rounded-2xl bg-white p-5 shadow-md">
              <h3 className="mb-3 text-lg font-extrabold text-[#0A3D6E]">{garage ? "By company" : "By garage"}</h3>
              <ul className="space-y-3">
                {d.parties.map((p) => (
                  <li key={p.businessId ?? p.name} className="rounded-xl border p-3 text-sm">
                    <div className="flex justify-between gap-2">
                      <b>{p.name}</b>
                      <span className={p.companyUnpaid === 0 ? "font-bold text-green-700" : "font-bold text-amber-800"}>
                        {p.companyUnpaid === 0 ? "All paid" : `${rs(p.companyUnpaid)} ${garage ? "to receive" : "to pay"}`}
                      </span>
                    </div>
                    <div className="text-xs text-gray-500">
                      {p.bills} bill{p.bills === 1 ? "" : "s"} · total {rs(p.total)} · company {rs(p.companyTotal)} (paid {rs(p.companyPaid)})
                      {p.riderTotal > 0 && ` · riders ${rs(p.riderTotal)}${garage ? ` (got ${rs(p.riderCollected)})` : ""}`}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl bg-white p-5 shadow-md">
              <h3 className="mb-3 text-lg font-extrabold text-[#0A3D6E]">Bills</h3>
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="text-left text-xs uppercase text-gray-500">
                    <tr>
                      <th className="py-2 pr-2">Sent</th>
                      <th className="py-2 pr-2">Bill / order</th>
                      <th className="py-2 pr-2">Rider</th>
                      <th className="py-2 pr-2">{garage ? "Company" : "Garage"}</th>
                      <th className="py-2 pr-2 text-right">Total</th>
                      <th className="py-2 pr-2">Company share</th>
                      <th className="py-2 pr-2">Rider share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {[...d.rows].reverse().map((r) => (
                      <tr key={r.billId}>
                        <td className="py-2 pr-2 text-xs text-gray-500">{r.issuedAt ? new Date(r.issuedAt).toLocaleDateString() : ""}</td>
                        <td className="py-2 pr-2">
                          <Link href={`/business/orders/${r.orderId}`} className="font-semibold text-secondary hover:underline">{r.billNo}</Link>
                          <div className="max-w-48 truncate text-xs text-gray-500">{r.orderTitle}</div>
                        </td>
                        <td className="py-2 pr-2">
                          {r.riderName}
                          {r.vehicleNo && <div className="text-xs text-gray-500">{r.vehicleNo}</div>}
                        </td>
                        <td className="py-2 pr-2">{r.partyName}</td>
                        <td className="py-2 pr-2 text-right font-bold">{rs(r.total)}</td>
                        <td className="py-2 pr-2 text-xs">
                          {r.companyTotal === 0 ? "—" : (
                            <>
                              {rs(r.companyTotal)}{" "}
                              {r.companyPaidOn ? (
                                <Badge className="bg-green-100 text-green-800">
                                  Paid · {PAYMENT_METHOD_LABEL[r.paymentMethod as keyof typeof PAYMENT_METHOD_LABEL] ?? ""}
                                </Badge>
                              ) : (
                                <Badge className={BILL_STATUS_BADGE[r.status]}>{BILL_STATUS_LABEL[r.status]}</Badge>
                              )}
                              {r.paymentRef && <div className="text-gray-500">ref {r.paymentRef}</div>}
                            </>
                          )}
                        </td>
                        <td className="py-2 pr-2 text-xs">
                          {r.riderTotal === 0 ? "—" : (
                            <>
                              {rs(r.riderTotal)}{" "}
                              {r.riderCollectedAt && <Badge className="bg-green-100 text-green-800">Paid at garage</Badge>}
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {d.truncated && <p className="mt-3 text-xs text-gray-500">Only the first 1000 bills are listed. Download Excel for all.</p>}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
