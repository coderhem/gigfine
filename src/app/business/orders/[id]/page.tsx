"use client";

import { apiErrorMessage } from "@/api/config";
import {
  acceptOrder,
  addRiders,
  cancelOrder,
  declineOrder,
  downloadOrder,
  editOrder,
  GARAGE_STATUS_BADGE,
  GARAGE_STATUS_LABEL,
  getMyGarages,
  getOrder,
  ORDER_STATUS_LABEL,
  removeRider,
  RIDER_STATUS_BADGE,
  RIDER_STATUS_LABEL,
  setRiderStatus,
  VEHICLE_TYPE_LABEL,
} from "@/api/serviceOrders";
import { getOrderBills, rs } from "@/api/serviceBills";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import Link from "next/link";
import { use, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  FaArrowLeft,
  FaBan,
  FaCheck,
  FaCheckCircle,
  FaEdit,
  FaFileExcel,
  FaFilePdf,
  FaFileInvoice,
  FaHourglassHalf,
  FaPhoneAlt,
  FaStar,
  FaStickyNote,
  FaTools,
  FaUserMinus,
  FaUserPlus,
} from "react-icons/fa";
import {
  Avatar,
  Badge,
  gradient,
  RiderEditor,
  SegmentBar,
  StatTile,
  useOrderBusiness,
  toApiRider,
  type BusinessRef,
  type Order,
  type OrderRider,
  type RiderInput,
} from "../_components/orderUi";
import { BillBadge, BillEditor, BillsCard, BillView, type Bill, type OrderBills } from "../_components/billUi";

type Props = { params: Promise<{ id: string }> };

const QUICK_NOTES = ["Not reached yet", "Not coming", "Coming tomorrow", "Not eligible"];

// One service order: the ride business (edit, add / remove riders, cancel, reports) or a garage
// (accept / decline, tick riders → approve / complete / reject / note, reports).
export default function OrderDetail({ params }: Props) {
  const { id } = use(params);
  const { user, business, view, loading } = useOrderBusiness();
  const [order, setOrder] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);
  const [ticked, setTicked] = useState<number[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [noteFor, setNoteFor] = useState<{ status: string | null } | null>(null);
  const [noteText, setNoteText] = useState("");
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [bills, setBills] = useState<OrderBills | null>(null);
  const [editor, setEditor] = useState<{ riders: OrderRider[]; existing: Bill | null } | null>(null);
  const [viewing, setViewing] = useState<number | null>(null); // order rider id

  useEffect(() => {
    if (!view) return;
    getOrder(id)
      .then(setOrder)
      .catch((err) => toast.error(apiErrorMessage(err, "Failed to load the order")));
    getOrderBills(id)
      .then(setBills)
      .catch(() => setBills(null)); // bills are extra: the order still works
  }, [view, id]);

  // After a bill change: bills and rider rows (issuing completes riders)
  const reloadBills = () => {
    getOrderBills(id).then(setBills).catch(() => undefined);
    getOrder(id).then(setOrder).catch(() => undefined);
  };
  const billOf = (riderId: number) => bills?.bills.find((b) => b.orderRiderId === riderId) ?? null;

  const myId = business?.id;
  const mine = view === "garage" ? order?.garages?.find((g: BusinessRef) => g.businessId === myId) : null;
  const iAccepted = mine && (mine.status == null || mine.status === "ACCEPTED");

  const canTick = (r: OrderRider) => {
    if (view !== "garage" || !order || order.status === "CANCELLED" || !iAccepted) return false;
    if (r.status === "COMPLETED" || r.status === "CANCELLED") return false;
    return r.status === "PENDING" || !r.garage || r.garage.businessId === myId;
  };

  // Garage: may make / change this rider's bill
  const canBill = (r: OrderRider) => {
    if (view !== "garage" || !order || order.status === "CANCELLED" || !iAccepted) return false;
    if (r.status === "CANCELLED" || r.status === "REJECTED") return false;
    if (r.status !== "PENDING" && r.garage && r.garage.businessId !== myId) return false;
    const own = billOf(r.id);
    if (!own && r.billStatus) return false; // another garage's bill
    return own?.status !== "ACCEPTED";
  };

  const run = async (call: () => Promise<Order>, done: string) => {
    setBusy(true);
    try {
      const o = await call();
      setOrder(o);
      setTicked([]);
      toast.success(done);
      return true;
    } catch (err) {
      toast.error(apiErrorMessage(err, "Something went wrong"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (order?.riders ?? []).filter((r: OrderRider) => {
      if (filter && r.status !== filter) return false;
      if (!q) return true;
      return (
        r.riderName?.toLowerCase().includes(q) ||
        r.riderPhone?.includes(q) ||
        (r.vehicleNo ?? "").toLowerCase().replace(/\s/g, "").includes(q.replace(/\s/g, ""))
      );
    });
  }, [order, search, filter]);

  if (loading || !user || (view && !order)) {
    return <LoadingSvg className="absolute left-1/2 top-1/2 -translate-1/2 size-20" />;
  }
  if (!view || !order) {
    return <p className="py-16 text-center text-gray-500">Service orders are for ride-sharing companies and garages.</p>;
  }

  const c = order.counts ?? {};
  const tickable = shown.filter(canTick);
  const allTicked = tickable.length > 0 && tickable.every((r: OrderRider) => ticked.includes(r.id));

  const applyStatus = (status: string | null) => {
    if (status === "REJECTED" || status === null) {
      setNoteText("");
      setNoteFor({ status });
      return;
    }
    run(() => setRiderStatus(order.id, ticked, status, null),
      `${RIDER_STATUS_LABEL[status as keyof typeof RIDER_STATUS_LABEL]} for ${ticked.length} rider${ticked.length === 1 ? "" : "s"}.`);
  };

  const download = (pdf: boolean) => downloadOrder(order.id, pdf).catch((err: unknown) => toast.error(apiErrorMessage(err, "Download failed")));

  return (
    <section className="pb-32">
      <div className={`${gradient} pt-8 pb-10 rounded-b-[2rem] shadow-lg`}>
        <div className="container">
          <Link href="/business/orders" className="flex items-center gap-2 text-sm text-white/80 hover:text-white">
            <FaArrowLeft /> Service orders
          </Link>
          <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="h3 mb-1 text-white">{order.title}</h2>
              <p className="mb-0 text-sm text-white/80">
                From {order.rideBusiness?.name} · {order.createdAt ? new Date(order.createdAt).toLocaleDateString() : ""}
              </p>
              {order.description && <p className="mt-2 max-w-2xl text-white/90">{order.description}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-white/20 px-3 py-1 text-sm font-bold text-white">
                {ORDER_STATUS_LABEL[order.status as keyof typeof ORDER_STATUS_LABEL] ?? order.status}
              </span>
              <button type="button" className="btn py-1.5 bg-white/15! text-white! border-white/30! flex items-center gap-2" onClick={() => download(false)}>
                <FaFileExcel /> Excel
              </button>
              <button type="button" className="btn py-1.5 bg-white/15! text-white! border-white/30! flex items-center gap-2" onClick={() => download(true)}>
                <FaFilePdf /> PDF
              </button>
              {view === "ride" && order.status !== "CANCELLED" && (
                <>
                  <button type="button" className="btn py-1.5 bg-white! text-secondary! flex items-center gap-2" onClick={() => setEditing(true)}>
                    <FaEdit /> Edit
                  </button>
                  <button type="button" className="btn py-1.5 btn-primary flex items-center gap-2" onClick={() => setAdding(true)}>
                    <FaUserPlus /> Add riders
                  </button>
                </>
              )}
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <StatTile value={c.total ?? 0} label="Riders" />
            <StatTile value={c.completed ?? 0} label="Done" />
            <StatTile value={(c.pending ?? 0) + (c.approved ?? 0)} label="Waiting" />
            <StatTile value={c.rejected ?? 0} label="Rejected" />
          </div>
          <div className="mt-5">
            <SegmentBar counts={c} light />
          </div>
        </div>
      </div>

      <div className="container mt-8 grid gap-6 lg:grid-cols-[1fr_2.2fr]">
        <div className="space-y-4">
          {view === "garage" && mine && !iAccepted && order.status !== "CANCELLED" && (
            <div className={`rounded-2xl border p-5 ${mine.status === "DECLINED" ? "border-red-200 bg-red-50" : "border-amber-300 bg-amber-50"}`}>
              <div className="text-lg font-extrabold text-[#0A3D6E]">
                {mine.status === "DECLINED" ? "You declined this order" : `${order.rideBusiness?.name} asks you to take this order`}
              </div>
              <p className="mt-1 text-sm text-gray-600">
                {mine.status === "DECLINED"
                  ? `${mine.note ? `Reason: ${mine.note}. ` : ""}You can still accept it.`
                  : `${c.total} rider${c.total === 1 ? "" : "s"}. Once you accept, they are told to come to you.`}
              </p>
              <div className="mt-4 flex gap-2">
                {mine.status !== "DECLINED" && (
                  <button type="button" className="btn py-2 text-red-600! flex-1" disabled={busy}
                    onClick={() => { setNoteText(""); setNoteFor({ status: "DECLINE" }); }}>
                    Decline
                  </button>
                )}
                <button type="button" className="btn py-2 bg-green-600! text-white! flex-1 flex items-center justify-center gap-2" disabled={busy}
                  onClick={() => run(() => acceptOrder(order.id), "Order accepted. The company and its riders are told.")}>
                  <FaCheck /> {mine.status === "DECLINED" ? "Accept now" : "Accept order"}
                </button>
              </div>
            </div>
          )}

          {view === "ride" && order.status === "PENDING" && (
            <div className="flex items-start gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
              <FaHourglassHalf className="mt-0.5" />
              <span>
                {order.garages?.every((g: BusinessRef) => g.status === "DECLINED")
                  ? "Every garage declined. Edit the order to choose another garage."
                  : "Waiting for a garage to accept. Your riders are told once one does."}
              </span>
            </div>
          )}

          <div className="rounded-2xl bg-white p-5 shadow-md">
            <h3 className="mb-3 text-lg font-extrabold text-[#0A3D6E]">Garages</h3>
            <ul className="space-y-3">
              {(order.garages ?? []).map((g: BusinessRef) => (
                <li key={g.businessId} className="flex items-start gap-3">
                  <span className="inline-flex size-10 items-center justify-center rounded-xl bg-secondary/10 text-secondary">
                    <FaTools />
                  </span>
                  <div className="flex-1">
                    <div className="font-bold">{g.name}</div>
                    <div className="text-xs text-gray-500">
                      {[g.businessLocation, g.phone].filter(Boolean).join(" · ")}
                    </div>
                    {g.status && (
                      <Badge className={`mt-1 ${GARAGE_STATUS_BADGE[g.status as keyof typeof GARAGE_STATUS_BADGE]}`}>
                        {GARAGE_STATUS_LABEL[g.status as keyof typeof GARAGE_STATUS_LABEL]}
                      </Badge>
                    )}
                    {g.status === "DECLINED" && g.note && <div className="mt-1 text-xs text-red-600">“{g.note}”</div>}
                  </div>
                  {g.phone && view === "ride" && (
                    <a href={`tel:${g.phone}`} className="p-2 text-green-600" title={`Call ${g.phone}`}>
                      <FaPhoneAlt />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {bills && (
            <BillsCard data={bills} view={view} companyName={order.rideBusiness?.name ?? "Company"} onChanged={reloadBills} />
          )}

          {view === "ride" && ["OPEN", "PENDING"].includes(order.status) && (
            <button type="button" className="w-full text-sm text-red-600 underline cursor-pointer"
              onClick={() => confirm("Cancel this order? Riders still waiting are told the service is no longer offered.") &&
                run(() => cancelOrder(order.id), "Order cancelled.")}>
              Cancel order
            </button>
          )}
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-md">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="mb-0 flex-1 text-lg font-extrabold text-[#0A3D6E]">Riders</h3>
            <input className="form-control py-1.5! max-w-60" placeholder="Search name, phone, vehicle" value={search}
              onChange={(e) => setSearch(e.target.value)} />
            <select className="form-control py-1.5!" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">All</option>
              {Object.entries(RIDER_STATUS_LABEL).map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-xs uppercase text-gray-500">
                <tr>
                  {view === "garage" && (
                    <th className="py-2 pr-2">
                      <input type="checkbox" checked={allTicked} disabled={tickable.length === 0}
                        onChange={() => setTicked(allTicked ? [] : tickable.map((r: OrderRider) => r.id))} />
                    </th>
                  )}
                  <th className="py-2 pr-2">Rider</th>
                  <th className="py-2 pr-2">Vehicle</th>
                  <th className="py-2 pr-2">Status</th>
                  <th className="py-2 pr-2">Garage / note</th>
                  <th className="py-2 pr-2">Bill</th>
                  <th className="py-2 pr-2">Rating</th>
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y">
                {shown.length === 0 && (
                  <tr><td colSpan={8} className="py-6 text-center text-gray-400">No rider matches.</td></tr>
                )}
                {shown.map((r: OrderRider) => (
                  <tr key={r.id} className={ticked.includes(r.id) ? "bg-secondary/5" : ""}>
                    {view === "garage" && (
                      <td className="py-3 pr-2">
                        <input type="checkbox" checked={ticked.includes(r.id)} disabled={!canTick(r)}
                          onChange={() => setTicked((t) => (t.includes(r.id) ? t.filter((x) => x !== r.id) : [...t, r.id]))} />
                      </td>
                    )}
                    <td className="py-3 pr-2">
                      <div className="flex items-center gap-2">
                        <Avatar name={r.riderName} />
                        <div>
                          <div className="font-semibold">
                            {r.riderName} {r.registered && <FaCheckCircle className="inline text-green-600" size={11} title="On GIGFINE" />}
                          </div>
                          <a href={`tel:${r.riderPhone}`} className="text-xs text-gray-500 hover:text-primary">{r.riderPhone}</a>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-2 text-gray-600">
                      {[r.vehicleNo, r.vehicleType && VEHICLE_TYPE_LABEL[r.vehicleType as keyof typeof VEHICLE_TYPE_LABEL]].filter(Boolean).join(" · ") || "—"}
                    </td>
                    <td className="py-3 pr-2">
                      <Badge className={RIDER_STATUS_BADGE[r.status as keyof typeof RIDER_STATUS_BADGE]}>
                        {RIDER_STATUS_LABEL[r.status as keyof typeof RIDER_STATUS_LABEL] ?? r.status}
                      </Badge>
                    </td>
                    <td className="py-3 pr-2 text-xs">
                      {r.garage && r.status !== "PENDING" && <div>{r.garage.name}{r.servedAt ? ` · ${new Date(r.servedAt).toLocaleDateString()}` : ""}</div>}
                      {r.note && <div className="mt-1 rounded bg-amber-50 px-2 py-1 text-amber-900">“{r.note}”</div>}
                    </td>
                    <td className="py-3 pr-2 text-xs">
                      <BillCell rider={r} bill={billOf(r.id)} canBill={canBill(r)}
                        onView={() => setViewing(r.id)}
                        onEdit={() => setEditor({ riders: [r], existing: billOf(r.id) })} />
                    </td>
                    <td className="py-3 pr-2">
                      {r.ratingStars != null ? (
                        <span className="flex items-center gap-1 text-amber-500" title={r.ratingComment ?? ""}>
                          <FaStar /> {r.ratingStars}
                        </span>
                      ) : "—"}
                    </td>
                    <td className="py-3 text-right">
                      {view === "ride" && r.status === "PENDING" && order.status !== "CANCELLED" && (
                        <button type="button" className="p-2 text-gray-400 hover:text-red-600 cursor-pointer" title="Remove"
                          disabled={busy}
                          onClick={() => confirm(`Remove ${r.riderName}?`) &&
                            run(() => removeRider(order.id, r.id), `${r.riderName} removed.`)}>
                          <FaUserMinus />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {view === "garage" && ticked.length > 0 && (
        <div className="fixed bottom-0 left-[var(--shell-left,0px)] right-0 z-20 border-t bg-white shadow-2xl">
          <div className="container flex flex-wrap items-center gap-2 py-3">
            <span className="mr-auto font-extrabold text-[#0A3D6E]">{ticked.length} selected</span>
            {(() => {
              const billable = (order.riders ?? []).filter((r: OrderRider) => ticked.includes(r.id) && canBill(r));
              return billable.length > 0 && (
                <button type="button" className="btn py-2 bg-[#0A3D6E]! text-white! flex items-center gap-2" disabled={busy}
                  onClick={() => setEditor({ riders: billable, existing: billable.length === 1 ? billOf(billable[0].id) : null })}>
                  <FaFileInvoice /> {billable.length === 1 ? "Make bill" : `Same bill for ${billable.length}`}
                </button>
              );
            })()}
            <button type="button" className="btn py-2 bg-secondary! text-white! flex items-center gap-2" disabled={busy} onClick={() => applyStatus("APPROVED")}>
              <FaCheck /> Approve
            </button>
            <button type="button" className="btn py-2 bg-green-600! text-white! flex items-center gap-2" disabled={busy} onClick={() => applyStatus("COMPLETED")}>
              <FaCheckCircle /> Complete
            </button>
            <button type="button" className="btn py-2 bg-red-600! text-white! flex items-center gap-2" disabled={busy} onClick={() => applyStatus("REJECTED")}>
              <FaBan /> Reject
            </button>
            <button type="button" className="btn py-2 bg-amber-600! text-white! flex items-center gap-2" disabled={busy} onClick={() => applyStatus(null)}>
              <FaStickyNote /> Note
            </button>
            <button type="button" className="btn py-2" disabled={busy} onClick={() => applyStatus("PENDING")}>
              Back to pending
            </button>
          </div>
        </div>
      )}

      {noteFor && (
        <Modal onClose={() => setNoteFor(null)} title={noteFor.status === "DECLINE" ? "Why decline?" : noteFor.status === "REJECTED" ? "Why reject?" : "Add a note"}>
          <textarea className="form-control w-full" rows={3} maxLength={500} autoFocus value={noteText} onChange={(e) => setNoteText(e.target.value)} />
          <div className="mt-2 flex flex-wrap gap-2">
            {QUICK_NOTES.map((q) => (
              <button key={q} type="button" className="rounded-full bg-gray-100 px-3 py-1 text-xs hover:bg-gray-200 cursor-pointer" onClick={() => setNoteText(q)}>
                {q}
              </button>
            ))}
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className="btn py-2" onClick={() => setNoteFor(null)}>Cancel</button>
            <button type="button" className="btn btn-primary py-2" disabled={busy || !noteText.trim()}
              onClick={async () => {
                const ok = noteFor.status === "DECLINE"
                  ? await run(() => declineOrder(order.id, noteText.trim()), "Order declined. The company is told.")
                  : await run(() => setRiderStatus(order.id, ticked, noteFor.status, noteText.trim()),
                      noteFor.status ? "Rejected." : "Note saved.");
                if (ok) setNoteFor(null);
              }}>
              Save
            </button>
          </div>
        </Modal>
      )}

      {editor && (
        <BillEditor orderId={order.id} companyName={order.rideBusiness?.name ?? "Company"} riders={editor.riders} existing={editor.existing}
          onClose={() => setEditor(null)}
          onSaved={() => { setEditor(null); setViewing(null); setTicked([]); reloadBills(); }} />
      )}

      {viewing != null && billOf(viewing) && (
        <BillView bill={billOf(viewing)!} view={view} companyName={order.rideBusiness?.name ?? "Company"}
          onClose={() => setViewing(null)} onChanged={reloadBills}
          onEdit={(() => {
            const r = (order.riders ?? []).find((x: OrderRider) => x.id === viewing);
            return r && canBill(r) ? () => { setViewing(null); setEditor({ riders: [r], existing: billOf(r.id) }); } : undefined;
          })()} />
      )}

      {editing && <EditModal order={order} onClose={() => setEditing(false)} onSaved={(o) => { setOrder(o); setEditing(false); }} />}

      {adding && (
        <AddModal
          taken={(order.riders ?? []).map((r: OrderRider) => r.riderPhone)}
          onClose={() => setAdding(false)}
          onAdd={async (riders) => {
            const ok = await run(() => addRiders(order.id, riders.map(toApiRider)),
              `${riders.length} rider${riders.length === 1 ? "" : "s"} added.`);
            if (ok) setAdding(false);
          }}
        />
      )}
    </section>
  );
}

// The bill in a rider row: status + total, then View / Make bill / Continue / Fix / Change
function BillCell({ rider, bill, canBill, onView, onEdit }: {
  rider: OrderRider; bill: Bill | null; canBill: boolean; onView: () => void; onEdit: () => void;
}) {
  const status = bill?.status ?? rider.billStatus ?? null;
  const total = bill?.total ?? rider.billTotal;
  if (!status) {
    return canBill && rider.status !== "PENDING" ? (
      <button type="button" className="font-semibold text-secondary underline cursor-pointer" onClick={onEdit}>Make bill</button>
    ) : <span className="text-gray-400">—</span>;
  }
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1">
        <b>{rs(total)}</b>
        <BillBadge bill={{ status, companyPaidAt: bill?.companyPaidAt ?? null }} />
      </div>
      <div className="flex gap-2">
        {bill && status !== "DRAFT" && (
          <button type="button" className="text-secondary underline cursor-pointer" onClick={onView}>
            {status === "ISSUED" && !canBill ? "Check" : "View"}
          </button>
        )}
        {canBill && (
          <button type="button" className="text-secondary underline cursor-pointer" onClick={onEdit}>
            {status === "DRAFT" ? "Continue" : status === "DISPUTED" ? "Fix" : "Change"}
          </button>
        )}
      </div>
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="mb-4 text-lg font-extrabold text-[#0A3D6E]">{title}</h3>
        {children}
      </div>
    </div>
  );
}

// Title, details and garages; new garages are asked to accept
function EditModal({ order, onClose, onSaved }: { order: Order; onClose: () => void; onSaved: (o: Order) => void }) {
  const [title, setTitle] = useState(order.title);
  const [description, setDescription] = useState(order.description ?? "");
  const [picked, setPicked] = useState<number[]>((order.garages ?? []).map((g: BusinessRef) => g.businessId));
  const [garages, setGarages] = useState<BusinessRef[] | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getMyGarages()
      .then((list: BusinessRef[]) => {
        // Garages on the order stay listed even if no longer partners
        const extra = (order.garages ?? []).filter((g: BusinessRef) => !list.some((p) => p.businessId === g.businessId));
        setGarages([...list, ...extra]);
      })
      .catch((err) => toast.error(apiErrorMessage(err, "Failed to load garages")));
  }, [order]);

  const before = Object.fromEntries((order.garages ?? []).map((g: BusinessRef) => [g.businessId, g]));

  return (
    <Modal title="Edit order" onClose={onClose}>
      <label className="flex flex-col text-sm">
        Title *
        <input className="form-control py-2!" maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="mt-3 flex flex-col text-sm">
        Details
        <textarea className="form-control" rows={3} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <div className="mt-4 text-sm font-bold">Garages</div>
      {garages === null ? (
        <LoadingSvg />
      ) : (
        <ul className="mt-2 space-y-1">
          {garages.map((g) => (
            <li key={g.businessId}>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={picked.includes(g.businessId)}
                  onChange={() => setPicked((p) => (p.includes(g.businessId) ? p.filter((x) => x !== g.businessId) : [...p, g.businessId]))} />
                {g.name}
                <span className="text-xs text-gray-400">
                  {before[g.businessId]?.status ? GARAGE_STATUS_LABEL[before[g.businessId].status as keyof typeof GARAGE_STATUS_LABEL] : "new: will be asked"}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="btn py-2" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-primary py-2" disabled={saving || !title.trim() || picked.length === 0}
          onClick={async () => {
            setSaving(true);
            try {
              const o = await editOrder(order.id, { title, description: description.trim() || null, garageBusinessIds: picked });
              toast.success("Order updated.");
              onSaved(o);
            } catch (err) {
              toast.error(apiErrorMessage(err, "Failed to update the order"));
            } finally {
              setSaving(false);
            }
          }}>
          Save changes
        </button>
      </div>
    </Modal>
  );
}

function AddModal({ taken, onClose, onAdd }: { taken: string[]; onClose: () => void; onAdd: (r: RiderInput[]) => void }) {
  const [riders, setRiders] = useState<RiderInput[]>([]);
  return (
    <Modal title="Add riders" onClose={onClose}>
      <RiderEditor riders={riders} onChange={setRiders} taken={taken} />
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="btn py-2" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-primary py-2" disabled={riders.length === 0} onClick={() => onAdd(riders)}>
          Add {riders.length || ""} rider{riders.length === 1 ? "" : "s"}
        </button>
      </div>
    </Modal>
  );
}
