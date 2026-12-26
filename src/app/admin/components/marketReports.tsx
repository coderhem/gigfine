"use client";

import {
  deleteMarketItem,
  dismissMarketReports,
  getMarketReports,
  removeMarketItem,
  restoreMarketItem,
} from "@/api/admin";
import { apiErrorMessage } from "@/api/config";
import { feedMediaUrl } from "@/api/mentions";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { BlueTick } from "./verifiedUsers";

// Market items people reported in the app. "Remove" hides the item (the seller sees the reason and cannot
// put it back), "Put back" undoes it, "Keep" closes the reports, "Delete" is for good.

type Filter = "OPEN" | "REMOVED" | "ALL";

type Report = {
  id: number;
  reason: string;
  note?: string;
  reporterId: number;
  reporterName: string;
  createdAt: string;
  handled: boolean;
};

type ReportedItem = {
  item: {
    id: number;
    title: string;
    description?: string;
    price: number;
    condition: string;
    status: "AVAILABLE" | "SOLD";
    photos: string[];
    video?: { url?: string } | null;
    sellerId: number;
    sellerName: string;
    byBusiness: boolean;
    verifiedSeller?: { userId: number } | null;
    removed: boolean;
    removedNote?: string;
  };
  sellerMobile?: string;
  sellerEmail?: string;
  openReports: number;
  removedAt?: string;
  reports: Report[];
};

const FILTER_LABEL: Record<Filter, string> = {
  OPEN: "Waiting",
  REMOVED: "Removed items",
  ALL: "All reported",
};

const REASON_LABEL: Record<string, string> = {
  SCAM: "Fake or scam",
  PROHIBITED: "Not allowed to sell",
  WRONG_INFO: "Wrong price, photo or details",
  SPAM: "Spam",
  OFFENSIVE: "Offensive",
  OTHER: "Something else",
};

const PAGE_SIZE = 20;

const when = (iso?: string) => (iso ? new Date(iso).toLocaleString("en-NP") : "");

export default function MarketReports() {
  const [filter, setFilter] = useState<Filter>("OPEN");
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<ReportedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<number | null>(null);
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    let live = true;
    getMarketReports(filter, page, PAGE_SIZE)
      .then((r) => live && setRows(r))
      .catch((e) => live && toast.error(apiErrorMessage(e, "Could not load the reports")))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [filter, page, reloads]);

  const load = () => {
    setLoading(true);
    setReloads((n) => n + 1);
  };

  const run = async (id: number, work: () => Promise<unknown>, done: string) => {
    setBusy(id);
    try {
      await work();
      toast.success(done);
      load();
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not update"));
    } finally {
      setBusy(null);
    }
  };

  const remove = (r: ReportedItem) => {
    const note = window.prompt(`Remove "${r.item.title}" from the Market. Why? (the seller sees this)`, "");
    if (note === null) return;
    run(r.item.id, () => removeMarketItem(r.item.id, note), "Removed from the Market");
  };

  const destroy = (r: ReportedItem) => {
    if (!window.confirm(`Delete "${r.item.title}" for good? Its photos, video and chats go too.`)) return;
    run(r.item.id, () => deleteMarketItem(r.item.id), "Deleted");
  };

  return (
    <>
      <p className="mb-5 rounded-xl border border-secondary/15 bg-secondary/5 px-4 py-3 text-[13px] text-[#0A3D6E]">
        Market items people reported in the app. <b>Remove</b> hides an item from buyers and tells the seller why; it can
        be put back. <b>Keep</b> closes the reports. <b>Delete</b> cannot be undone.
      </p>

      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
        <select
          className="form-control w-auto!"
          value={filter}
          onChange={(e) => {
            setLoading(true);
            setPage(0);
            setFilter(e.target.value as Filter);
          }}
        >
          {(Object.keys(FILTER_LABEL) as Filter[]).map((f) => (
            <option key={f} value={f}>
              {FILTER_LABEL[f]}
            </option>
          ))}
        </select>
        <button className="btn py-2" onClick={load}>
          Refresh
        </button>
      </div>

      <div className="relative rounded-xl bg-white px-3 lg:px-6 pt-6 pb-6 border border-gray-100 shadow-sm">
        <div className="overflow-x-auto">
          {loading ? (
            <div className="flex justify-center py-6">
              <LoadingSvg />
            </div>
          ) : (
            <table className="min-w-full w-full border-collapse text-sm">
              <thead className="border-b border-gray-200 bg-secondary/5 text-secondary">
                <tr>
                  <th className="px-3 py-3 text-start">Item</th>
                  <th className="px-3 py-3 text-start">Seller</th>
                  <th className="px-3 py-3 text-start">Reports</th>
                  <th className="px-3 py-3 text-start">Status</th>
                  <th className="px-3 py-3 text-start">Action</th>
                </tr>
              </thead>
              <tbody className="text-gray-700">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[13px] text-gray-400">
                      Nothing here.
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.item.id} className="border-b border-secondary/20 align-top">
                      <td className="px-3 py-3">
                        <b>{r.item.title}</b>
                        <div className="text-xs text-gray-600">
                          Rs {r.item.price.toLocaleString("en-IN")} · {r.item.condition === "NEW" ? "New" : "Second hand"} · #
                          {r.item.id}
                        </div>
                        {r.item.description && (
                          <div className="text-xs text-gray-500 mt-1 max-w-xs line-clamp-3">{r.item.description}</div>
                        )}
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {r.item.photos.map((p) => (
                            <a key={p} href={feedMediaUrl(p)} target="_blank" rel="noreferrer">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={feedMediaUrl(p)} alt="" loading="lazy" className="h-14 w-14 rounded object-cover" />
                            </a>
                          ))}
                        </div>
                        {r.item.video?.url && (
                          <a href={r.item.video.url} target="_blank" rel="noreferrer" className="text-xs underline text-secondary">
                            Video
                          </a>
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs">
                        <b className="text-sm">{r.item.sellerName}</b> {r.item.verifiedSeller && <BlueTick />}
                        <div className="text-gray-500">
                          {r.item.byBusiness ? "Business" : "Individual"} · user #{r.item.sellerId}
                        </div>
                        {r.sellerMobile && (
                          <a href={`tel:${r.sellerMobile}`} className="underline text-secondary">
                            {r.sellerMobile}
                          </a>
                        )}
                        <div>{r.sellerEmail}</div>
                      </td>
                      <td className="px-3 py-3">
                        <ul className="space-y-2 max-w-xs max-h-56 overflow-y-auto">
                          {r.reports.map((x) => (
                            <li key={x.id} className={`text-xs ${x.handled ? "text-gray-400" : ""}`}>
                              <b>{REASON_LABEL[x.reason] ?? x.reason}</b>
                              {x.note && <div>{x.note}</div>}
                              <div className="text-gray-500">
                                {x.reporterName} (#{x.reporterId}) · {when(x.createdAt)}
                              </div>
                            </li>
                          ))}
                          {r.reports.length === 0 && <li className="text-xs text-gray-400">No reports</li>}
                        </ul>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-1 rounded text-xs ${
                            r.item.removed
                              ? "bg-red-100 text-red-800"
                              : r.item.status === "SOLD"
                                ? "bg-gray-100 text-gray-700"
                                : "bg-green-100 text-green-800"
                          }`}
                        >
                          {r.item.removed ? "Removed" : r.item.status === "SOLD" ? "Sold" : "On sale"}
                        </span>
                        {r.item.removed && <div className="text-xs text-gray-500 mt-1">{when(r.removedAt)}</div>}
                        {r.item.removedNote && (
                          <div className="text-xs text-gray-500 mt-1 max-w-[10rem] whitespace-normal">
                            Reason: {r.item.removedNote}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-col gap-2 w-32">
                          {r.item.removed ? (
                            <button
                              className="btn btn-primary py-1! text-xs"
                              disabled={busy === r.item.id}
                              onClick={() => run(r.item.id, () => restoreMarketItem(r.item.id), "Back in the Market")}
                            >
                              Put back
                            </button>
                          ) : (
                            <button
                              className="btn btn-primary py-1! text-xs"
                              disabled={busy === r.item.id}
                              onClick={() => remove(r)}
                            >
                              Remove
                            </button>
                          )}
                          {!r.item.removed && r.openReports > 0 && (
                            <button
                              className="btn py-1! text-xs"
                              disabled={busy === r.item.id}
                              onClick={() => run(r.item.id, () => dismissMarketReports(r.item.id), "Kept, reports closed")}
                            >
                              Keep
                            </button>
                          )}
                          <button
                            className="btn py-1! text-xs bg-red-600! text-white!"
                            disabled={busy === r.item.id}
                            onClick={() => destroy(r)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
        {(page > 0 || rows.length === PAGE_SIZE) && (
          <div className="mt-4 flex items-center justify-end gap-3 text-sm">
            <button
              className="btn py-1! text-xs"
              disabled={loading || page === 0}
              onClick={() => {
                setLoading(true);
                setPage(page - 1);
              }}
            >
              Previous
            </button>
            Page {page + 1}
            <button
              className="btn py-1! text-xs"
              disabled={loading || rows.length < PAGE_SIZE}
              onClick={() => {
                setLoading(true);
                setPage(page + 1);
              }}
            >
              Next
            </button>
          </div>
        )}
      </div>
    </>
  );
}
