"use client";

import { apiErrorMessage } from "@/api/config";
import {
  countsSummary,
  downloadOrderAdmin,
  GARAGE_STATUS_BADGE,
  GARAGE_STATUS_LABEL,
  getAllOrdersAdmin,
  ORDER_STATUS_BADGE,
  ORDER_STATUS_LABEL,
  RIDER_STATUS_BADGE,
  RIDER_STATUS_LABEL,
  VEHICLE_TYPE_LABEL,
} from "@/api/serviceOrders";
import type { BusinessRef, Order, OrderRider } from "@/app/business/orders/_components/orderUi";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import { Fragment, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FaChevronDown, FaChevronRight, FaFileExcel, FaFilePdf, FaStar } from "react-icons/fa";

const badge = "inline-block rounded-full px-2 py-0.5 text-xs font-semibold";

// Admin: every service order (ride-sharing company → riders → garages), newest 300.
// Read only (no admin approval, user decision 2026-12-03); Excel / PDF per order.
export default function ServiceOrders() {
  const [status, setStatus] = useState("");
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    getAllOrdersAdmin(status)
      .then((d) => setOrders(Array.isArray(d) ? d : []))
      .catch((err) => {
        toast.error(apiErrorMessage(err, "Failed to load service orders"));
        setOrders([]);
      });
  }, [status]);

  const text = q.trim().toLowerCase();
  const shown = (orders ?? []).filter(
    (o) =>
      !text ||
      o.title?.toLowerCase().includes(text) ||
      o.rideBusiness?.name?.toLowerCase().includes(text) ||
      (o.garages ?? []).some((g: BusinessRef) => g.name?.toLowerCase().includes(text)),
  );

  const download = (id: number, pdf: boolean) =>
    downloadOrderAdmin(id, pdf).catch((err) => toast.error(apiErrorMessage(err, "Download failed")));

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-xl bg-white p-4 shadow">
        <label className="flex flex-col text-sm">
          Status
          <select className="form-control py-2!" value={status} onChange={(e) => { setOrders(null); setStatus(e.target.value); }}>
            <option value="">All</option>
            {Object.entries(ORDER_STATUS_LABEL).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col text-sm">
          Search
          <input className="form-control py-2!" placeholder="Order, company or garage" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <p className="mb-1 ml-auto text-sm text-gray-500">
          Total: <span className="font-semibold text-primary">{shown.length}</span> orders
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl bg-white px-3 py-4 shadow lg:px-6">
        <table className="min-w-full w-full border-collapse text-sm">
          <thead className="bg-secondary/20 text-secondary">
            <tr>
              <th className="px-3 py-3" />
              <th className="px-3 py-3 text-start">Order</th>
              <th className="px-3 py-3 text-start">Company</th>
              <th className="px-3 py-3 text-start">Garages</th>
              <th className="px-3 py-3 text-start">Riders</th>
              <th className="px-3 py-3 text-start">Status</th>
              <th className="px-3 py-3 text-start">Created</th>
              <th className="px-3 py-3 text-start">Report</th>
            </tr>
          </thead>
          <tbody className="text-gray-700">
            {orders === null ? (
              <tr><td colSpan={8} className="py-6"><div className="flex justify-center"><LoadingSvg /></div></td></tr>
            ) : shown.length === 0 ? (
              <tr><td colSpan={8} className="pt-6 text-center text-gray-500">No service orders.</td></tr>
            ) : (
              shown.map((o) => (
                <Fragment key={o.id}>
                  <tr className="border-b border-secondary/20 align-top hover:bg-gray-300/20 cursor-pointer" onClick={() => setOpen(open === o.id ? null : o.id)}>
                    <td className="px-3 py-3 text-gray-400">{open === o.id ? <FaChevronDown /> : <FaChevronRight />}</td>
                    <td className="px-3 py-3 font-semibold">
                      {o.title}
                      <div className="text-xs font-normal text-gray-500">#{o.id}</div>
                    </td>
                    <td className="px-3 py-3">{o.rideBusiness?.name}</td>
                    <td className="px-3 py-3">
                      {(o.garages ?? []).map((g: BusinessRef) => (
                        <div key={g.businessId} className="flex items-center gap-1">
                          {g.name}
                          {g.status && (
                            <span className={`${badge} ${GARAGE_STATUS_BADGE[g.status as keyof typeof GARAGE_STATUS_BADGE]}`}>
                              {GARAGE_STATUS_LABEL[g.status as keyof typeof GARAGE_STATUS_LABEL]}
                            </span>
                          )}
                        </div>
                      ))}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {o.counts?.total} · {countsSummary(o.counts)}
                    </td>
                    <td className="px-3 py-3">
                      <span className={`${badge} ${ORDER_STATUS_BADGE[o.status as keyof typeof ORDER_STATUS_BADGE]}`}>
                        {ORDER_STATUS_LABEL[o.status as keyof typeof ORDER_STATUS_LABEL] ?? o.status}
                      </span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">{o.createdAt ? new Date(o.createdAt).toLocaleDateString() : "-"}</td>
                    <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                      <div className="flex gap-2">
                        <button type="button" className="text-green-700 hover:text-green-900 cursor-pointer" title="Excel" onClick={() => download(o.id, false)}>
                          <FaFileExcel size={18} />
                        </button>
                        <button type="button" className="text-red-600 hover:text-red-800 cursor-pointer" title="PDF" onClick={() => download(o.id, true)}>
                          <FaFilePdf size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                  {open === o.id && (
                    <tr className="bg-gray-50">
                      <td />
                      <td colSpan={7} className="px-3 py-4">
                        {o.description && <p className="mb-3 text-gray-600">{o.description}</p>}
                        {(o.garages ?? []).some((g: BusinessRef) => g.status === "DECLINED" && g.note) && (
                          <p className="mb-3 text-xs text-red-600">
                            {(o.garages ?? []).filter((g: BusinessRef) => g.status === "DECLINED" && g.note)
                              .map((g: BusinessRef) => `${g.name} declined: “${g.note}”`).join(" · ")}
                          </p>
                        )}
                        <table className="min-w-full text-xs">
                          <thead className="text-left text-gray-500">
                            <tr>
                              <th className="py-1 pr-3">Rider</th>
                              <th className="py-1 pr-3">Phone</th>
                              <th className="py-1 pr-3">Vehicle</th>
                              <th className="py-1 pr-3">On GIGFINE</th>
                              <th className="py-1 pr-3">Status</th>
                              <th className="py-1 pr-3">Garage</th>
                              <th className="py-1 pr-3">Note</th>
                              <th className="py-1 pr-3">Rating</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y">
                            {(o.riders ?? []).map((r: OrderRider) => (
                              <tr key={r.id}>
                                <td className="py-1.5 pr-3 font-semibold">{r.riderName}</td>
                                <td className="py-1.5 pr-3">{r.riderPhone}</td>
                                <td className="py-1.5 pr-3">
                                  {[r.vehicleNo, r.vehicleType && VEHICLE_TYPE_LABEL[r.vehicleType as keyof typeof VEHICLE_TYPE_LABEL]].filter(Boolean).join(" · ") || "-"}
                                </td>
                                <td className="py-1.5 pr-3">{r.registered ? "Yes" : "No"}</td>
                                <td className="py-1.5 pr-3">
                                  <span className={`${badge} ${RIDER_STATUS_BADGE[r.status as keyof typeof RIDER_STATUS_BADGE]}`}>
                                    {RIDER_STATUS_LABEL[r.status as keyof typeof RIDER_STATUS_LABEL] ?? r.status}
                                  </span>
                                </td>
                                <td className="py-1.5 pr-3">{r.garage?.name ?? "-"}</td>
                                <td className="py-1.5 pr-3">{r.note ?? "-"}</td>
                                <td className="py-1.5 pr-3">
                                  {r.ratingStars != null ? (
                                    <span className="flex items-center gap-1 text-amber-500" title={r.ratingComment ?? ""}>
                                      <FaStar /> {r.ratingStars}
                                      {r.ratingComment && <span className="text-gray-600"> “{r.ratingComment}”</span>}
                                    </span>
                                  ) : "-"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
