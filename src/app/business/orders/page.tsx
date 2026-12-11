"use client";

import { apiErrorMessage } from "@/api/config";
import {
  countsSummary,
  deleteDraft,
  downloadMyOrders,
  getDrafts,
  getGarageOrders,
  getMyOrders,
  ORDER_STATUS_BADGE,
  ORDER_STATUS_LABEL,
} from "@/api/serviceOrders";
import BusinessLogo from "@/app/components/businessLogo";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import Link from "next/link";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FaCarSide, FaDownload, FaFileInvoice, FaPlus, FaTimes, FaUsers } from "react-icons/fa";
import {
  Badge,
  gradient,
  SegmentBar,
  StatTile,
  useOrderBusiness,
  type BusinessRef,
  type Draft,
  type Order,
} from "./_components/orderUi";

const FILTERS: [string, string][] = [
  ["", "All"],
  ["PENDING", "Waiting"],
  ["OPEN", "Open"],
  ["COMPLETED", "Completed"],
  ["CANCELLED", "Cancelled"],
];

// Service orders. Ride-sharing business: drafts, its orders, New order, Excel of everything.
// Garage: orders it is asked to take or took.
export default function BusinessOrders() {
  const { user, business, view, loading } = useOrderBusiness();
  const [status, setStatus] = useState("");
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);

  useEffect(() => {
    if (!view) return;
    (view === "ride" ? getMyOrders(status) : getGarageOrders(status))
      .then((data) => setOrders(Array.isArray(data) ? data : []))
      .catch((err) => {
        toast.error(apiErrorMessage(err, "Failed to load orders"));
        setOrders([]);
      });
  }, [view, status]);

  useEffect(() => {
    if (view !== "ride") return;
    getDrafts()
      .then((d) => setDrafts(Array.isArray(d) ? d : []))
      .catch(() => setDrafts([])); // Redis down: no drafts shown
  }, [view]);

  if (loading || !user) {
    return <LoadingSvg className="absolute left-1/2 top-1/2 -translate-1/2 size-20" />;
  }

  if (!view) {
    return (
      <section className="py-16">
        <div className="container max-w-xl text-center">
          <h2 className="h3">Service orders</h2>
          <p className="text-gray-500">
            Service orders are for ride-sharing companies and garages. Your business type is{" "}
            <b>{business?.type ?? "not set"}</b>. Ask GIGFINE to set it.
          </p>
        </div>
      </section>
    );
  }

  const list = orders ?? [];
  const active = list.filter((o) => o.status === "OPEN" || o.status === "PENDING").length;
  const waiting = list.reduce((s, o) => s + (o.counts?.pending ?? 0) + (o.counts?.approved ?? 0), 0);
  const served = list.reduce((s, o) => s + (o.counts?.completed ?? 0), 0);
  const myId = business?.id;

  const removeDraft = async (d: Draft) => {
    if (!confirm(`Delete draft "${d.title || "Untitled"}"?`)) return;
    try {
      await deleteDraft(d.id);
      setDrafts((prev) => prev.filter((x) => x.id !== d.id));
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to delete the draft"));
    }
  };

  return (
    <section className="pb-12">
      <div className={`${gradient} pt-8 pb-10 rounded-b-[2rem] shadow-lg`}>
        <div className="container">
          <div className="flex flex-wrap items-center gap-4 justify-between">
            <div className="flex items-center gap-4">
              <BusinessLogo size="size-14" />
              <div>
                <h2 className="h3 mb-0 text-white">Service orders</h2>
                <p className="mb-0 text-sm text-white/80">
                  {view === "ride"
                    ? "Send your riders to partner garages and follow every service."
                    : "Riders sent by ride-sharing partners. Accept an order, then tick riders as you serve them."}
                </p>
              </div>
            </div>
            {view === "garage" && (
              <Link href="/business/orders/statement" className="btn py-2 bg-white/15! text-white! border-white/30! flex items-center gap-2">
                <FaFileInvoice /> Bills statement
              </Link>
            )}
            {view === "ride" && (
              <div className="flex gap-2">
                <Link href="/business/orders/statement" className="btn py-2 bg-white/15! text-white! border-white/30! flex items-center gap-2">
                  <FaFileInvoice /> Bills statement
                </Link>
                <button
                  type="button"
                  className="btn py-2 bg-white/15! text-white! border-white/30! flex items-center gap-2"
                  onClick={() => downloadMyOrders().catch((err) => toast.error(apiErrorMessage(err, "Download failed")))}
                >
                  <FaDownload /> Excel
                </button>
                <Link href="/business/orders/new" className="btn btn-primary py-2 flex items-center gap-2">
                  <FaPlus /> New order
                </Link>
              </div>
            )}
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <StatTile value={active} label="Open orders" />
            <StatTile value={waiting} label="Riders waiting" />
            <StatTile value={served} label="Served" />
          </div>
        </div>
      </div>

      <div className="container">
        {view === "ride" && drafts.length > 0 && (
          <div className="mt-8">
            <h3 className="mb-3 text-lg font-extrabold text-[#0A3D6E]">Drafts ({drafts.length})</h3>
            <div className="flex gap-3 overflow-x-auto pb-2">
              {drafts.map((d) => (
                <div key={d.id} className="relative w-60 shrink-0 rounded-2xl bg-white p-4 shadow-md hover:shadow-lg">
                  <button
                    type="button"
                    className="absolute right-2 top-2 p-1 text-gray-400 hover:text-red-600 cursor-pointer"
                    title="Delete draft"
                    onClick={() => removeDraft(d)}
                  >
                    <FaTimes />
                  </button>
                  <Link href={`/business/orders/new?draft=${encodeURIComponent(d.id)}`} className="block">
                    <div className="pr-5 font-extrabold text-[#0A3D6E] truncate">{d.title || "Untitled order"}</div>
                    <div className="mt-3 flex gap-4 text-sm">
                      <span className="flex items-center gap-1">
                        <FaUsers className="text-secondary" /> {d.riders?.length ?? 0}
                      </span>
                      <span className="flex items-center gap-1">
                        <FaCarSide className="text-secondary" /> {d.garageBusinessIds?.length ?? 0}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-gray-500">
                      Edited {d.updatedAt ? new Date(d.updatedAt).toLocaleString() : "-"}
                    </div>
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-8 flex flex-wrap gap-2">
          {FILTERS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setOrders(null);
                setStatus(value);
              }}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold cursor-pointer ${
                status === value ? "bg-secondary text-white" : "bg-white text-[#0A3D6E] shadow"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {orders === null ? (
            <div className="col-span-full flex justify-center py-10">
              <LoadingSvg />
            </div>
          ) : list.length === 0 ? (
            <p className="col-span-full py-10 text-center text-gray-500">
              {view === "ride"
                ? 'No orders here yet. Click "New order" to send riders to your partner garages.'
                : "No orders here yet. Ride-sharing companies you work with send their riders here."}
            </p>
          ) : (
            list.map((o) => {
              const mine = view === "garage" ? o.garages?.find((g: BusinessRef) => g.businessId === myId) : null;
              const ask = mine && mine.status !== "ACCEPTED" && o.status !== "CANCELLED";
              return (
                <Link
                  key={o.id}
                  href={`/business/orders/${o.id}`}
                  className="group flex overflow-hidden rounded-2xl bg-white shadow-md hover:shadow-xl transition-shadow"
                >
                  <span
                    className={`w-1.5 ${
                      o.status === "COMPLETED"
                        ? "bg-green-600"
                        : o.status === "PENDING"
                          ? "bg-amber-500"
                          : o.status === "CANCELLED"
                            ? "bg-gray-400"
                            : "bg-secondary"
                    }`}
                  />
                  <div className="flex-1 p-4">
                    <div className="flex items-start gap-2">
                      <div className="flex-1 text-lg font-extrabold text-[#0A3D6E] group-hover:text-primary">{o.title}</div>
                      {ask ? (
                        <Badge className={mine.status === "DECLINED" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}>
                          {mine.status === "DECLINED" ? "You declined" : "Accept?"}
                        </Badge>
                      ) : (
                        <Badge className={ORDER_STATUS_BADGE[o.status as keyof typeof ORDER_STATUS_BADGE]}>
                          {ORDER_STATUS_LABEL[o.status as keyof typeof ORDER_STATUS_LABEL] ?? o.status}
                        </Badge>
                      )}
                    </div>
                    <div className="mt-1 truncate text-sm text-gray-500">
                      {view === "ride"
                        ? (o.garages ?? []).map((g: BusinessRef) => g.name).join(", ")
                        : `From ${o.rideBusiness?.name}`}
                    </div>
                    <div className="mt-4">
                      <SegmentBar counts={o.counts} />
                    </div>
                    <div className="mt-2 flex justify-between text-sm">
                      <span className="font-semibold">
                        {o.counts?.total} rider{o.counts?.total === 1 ? "" : "s"} · {countsSummary(o.counts)}
                      </span>
                      <span className="text-gray-400">
                        {o.createdAt ? new Date(o.createdAt).toLocaleDateString() : ""}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
