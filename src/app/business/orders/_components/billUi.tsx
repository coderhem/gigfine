"use client";

import { apiErrorMessage } from "@/api/config";
import {
  acceptBills,
  addPart,
  BILL_STATUS_BADGE,
  BILL_STATUS_LABEL,
  billTotals,
  deleteBillDraft,
  disputeBill,
  downloadBills,
  exactPart,
  formatRs,
  getCatalogue,
  lineAmount,
  markBillsPaid,
  markRiderCollected,
  paisaOf,
  parsePaisa,
  parseQuantity,
  PAYMENT_METHOD_LABEL,
  PAYMENT_METHODS,
  rs,
  saveBill,
  searchParts,
  undoBillsPaid,
  undoRiderCollected,
  VAT_PERCENT,
} from "@/api/serviceBills";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import toast from "react-hot-toast";
import { FaCheck, FaCheckCircle, FaClock, FaFileExcel, FaMoneyBillWave, FaPlus, FaTimes, FaTrash } from "react-icons/fa";
import { Badge, type OrderRider, type OrderView } from "./orderUi";

// Garage bills on the website business portal (same flow as the app, gigfine-app KG §2k "Garage bills").

// ---------- shapes of the backend DTOs (ServiceBillDtos) ----------

export type Part = {
  id: number;
  name: string;
  categoryId?: number | null;
  categoryName?: string | null;
  vehicleTypes?: string[];
  kind: "PART" | "SERVICE";
  unit: string;
  aliases?: string[];
  custom?: boolean;
  existing?: boolean;
};

export type BillItem = {
  partId?: number | null;
  name: string;
  kind: string;
  unit: string;
  quantity: number;
  unitPrice: number; // rupees
  amount: number;
  payer: "COMPANY" | "RIDER";
};

export type Bill = {
  id: number;
  billNo: string;
  orderId: number;
  orderRiderId: number;
  riderName: string;
  riderPhone?: string | null;
  vehicleNo?: string | null;
  garage?: { businessId: number; name: string; phone?: string | null } | null;
  status: "DRAFT" | "ISSUED" | "DISPUTED" | "ACCEPTED";
  items: BillItem[];
  subtotal: number;
  discount: number;
  vatEnabled: boolean;
  vat: number;
  total: number;
  companyTotal: number;
  riderTotal: number;
  note?: string | null;
  disputeNote?: string | null;
  version: number;
  issuedAt?: string | null;
  companyPaidAt?: string | null;
  companyPaidOn?: string | null;
  paymentMethod?: string | null;
  paymentRef?: string | null;
  riderCollectedAt?: string | null;
  riderCollectMethod?: string | null;
};

export type BillSummary = {
  bills: number;
  issued: number;
  disputed: number;
  accepted: number;
  drafts: number;
  total: number;
  companyTotal: number;
  riderTotal: number;
  paid: number;
  companyPaid: number;
  companyUnpaid: number;
  riderCollected: number;
  riderUncollected: number;
  garages: { businessId: number; name: string; bills: number; total: number }[];
  items: { name: string; unit: string; quantity: number; total: number }[];
};

export type OrderBills = { orderId: number; bills: Bill[]; summary: BillSummary };

export const isPayable = (b: Bill) => b.status === "ACCEPTED" && paisaOf(b.companyTotal) > 0 && !b.companyPaidAt;

const methodLabel = (m?: string | null) => (m ? PAYMENT_METHOD_LABEL[m as keyof typeof PAYMENT_METHOD_LABEL] ?? m : "");
const day = (s?: string | null) => (s ? new Date(s).toLocaleDateString() : "");
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const today = () => new Date().toISOString().slice(0, 10);

export function BillBadge({ bill }: { bill: Pick<Bill, "status" | "companyPaidAt"> }) {
  return bill.companyPaidAt ? (
    <Badge className="bg-green-100 text-green-800">Paid</Badge>
  ) : (
    <Badge className={BILL_STATUS_BADGE[bill.status]}>{BILL_STATUS_LABEL[bill.status] ?? bill.status}</Badge>
  );
}

export function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className={`max-h-[92vh] w-full ${wide ? "max-w-4xl" : "max-w-2xl"} overflow-y-auto rounded-2xl bg-white p-6 shadow-xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start gap-3">
          <h3 className="mb-0 flex-1 text-lg font-extrabold text-[#0A3D6E]">{title}</h3>
          <button type="button" className="p-1 text-gray-400 hover:text-gray-700 cursor-pointer" onClick={onClose} title="Close">
            <FaTimes />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ---------- garage: make / change a bill ----------

type Line = {
  key: number;
  partId: number | null;
  name: string;
  kind: string;
  unit: string;
  qty: string;
  price: string; // rupees text
  payer: "COMPANY" | "RIDER";
};

let lineKey = 0;
const fromItem = (i: BillItem): Line => ({
  key: ++lineKey,
  partId: i.partId ?? null,
  name: i.name,
  kind: i.kind,
  unit: i.unit,
  qty: String(i.quantity),
  price: String(i.unitPrice),
  payer: i.payer,
});

// Last price + payer per item name, in this browser (the app keeps the same on the phone)
const PRICE_KEY = "bill.price.";
function lastPrice(name: string): { price: string; payer: "COMPANY" | "RIDER" } | null {
  try {
    const v = localStorage.getItem(PRICE_KEY + name.toLowerCase());
    if (!v) return null;
    const [p, payer] = v.split("|");
    return { price: p, payer: payer === "RIDER" ? "RIDER" : "COMPANY" };
  } catch {
    return null;
  }
}
function rememberPrices(lines: Line[]) {
  try {
    for (const l of lines) if (l.price.trim()) localStorage.setItem(PRICE_KEY + l.name.toLowerCase(), `${l.price.trim()}|${l.payer}`);
  } catch {
    // only a convenience
  }
}

// A walk-in vehicle's job card (garage jobs): the owner pays every line; saved through the job
export type JobBillTarget = {
  customer: string;
  subtitle: string;
  vehicle: string | null;
  save: (bill: { lines: SaveLine[]; discount: number; vat: boolean; note: string; issue: boolean }) => Promise<unknown>;
  deleteDraft: () => Promise<unknown>;
};

export type SaveLine = { partId?: number | null; name: string; kind: string; unit: string; quantity: number; unitPrice: number; payer: "COMPANY" | "RIDER" };

export function BillEditor({
  orderId = 0,
  companyName = "",
  riders = [],
  existing,
  onClose,
  onSaved,
  job,
}: {
  orderId?: number;
  companyName?: string;
  riders?: OrderRider[];
  existing: Bill | null;
  onClose: () => void;
  onSaved: () => void;
  job?: JobBillTarget;
}) {
  const [lines, setLines] = useState<Line[]>(() => (existing?.items ?? []).map(fromItem));
  const [discount, setDiscount] = useState(existing && existing.discount > 0 ? String(existing.discount) : "");
  const [vat, setVat] = useState(existing?.vatEnabled ?? false);
  const [note, setNote] = useState(existing?.note ?? "");
  const [parts, setParts] = useState<Part[] | null>(null);
  const [query, setQuery] = useState("");
  const [newItem, setNewItem] = useState<{ name: string; kind: "PART" | "SERVICE"; unit: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const vehicle = job ? job.vehicle : (riders[0]?.vehicleType ?? null);
  const sent = existing != null && existing.status !== "DRAFT";

  useEffect(() => {
    getCatalogue()
      .then((c) => setParts(c.parts ?? []))
      .catch((err) => {
        toast.error(apiErrorMessage(err, "Could not load the items list"));
        setParts([]);
      });
  }, []);

  const results = useMemo<Part[]>(() => (parts && query.trim() ? searchParts(parts, query, vehicle, 12) : []), [parts, query, vehicle]);
  const exact = parts ? exactPart(parts, query) : null;

  const addLine = (p: Part) => {
    const last = lastPrice(p.name);
    setLines((ls) => [
      ...ls,
      { key: ++lineKey, partId: p.id, name: p.name, kind: p.kind, unit: p.unit, qty: "1", price: last?.price ?? "", payer: job ? "RIDER" : (last?.payer ?? "COMPANY") },
    ]);
    setQuery("");
  };

  const createItem = async () => {
    if (!newItem) return;
    setBusy(true);
    try {
      const p: Part = await addPart({ name: newItem.name, vehicle, kind: newItem.kind, unit: newItem.unit });
      if (p.existing) toast.success(`Already in the list as "${p.name}".`);
      setParts((ps) => (ps && !ps.some((x) => x.id === p.id) ? [...ps, p] : ps));
      addLine(p);
      setNewItem(null);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not add the item"));
    } finally {
      setBusy(false);
    }
  };

  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const parsed = lines.map((l) => {
    const q = parseQuantity(l.qty);
    const p = parsePaisa(l.price);
    return { line: l, q, p, amount: q != null && p != null ? lineAmount(q, p) : 0 };
  });
  const discountPaisa = discount.trim() ? parsePaisa(discount) : 0;
  const totals = billTotals(parsed.map((x) => ({ amount: x.amount, payer: x.line.payer })), discountPaisa ?? 0, vat);
  const problem =
    lines.length === 0
      ? "Add at least one item."
      : parsed.find((x) => x.q == null)
        ? `Quantity of ${parsed.find((x) => x.q == null)!.line.name} is not valid.`
        : parsed.find((x) => x.p == null)
          ? `Give the price of ${parsed.find((x) => x.p == null)!.line.name}.`
          : discountPaisa == null
            ? "Discount is not a valid amount."
            : (discountPaisa ?? 0) > totals.subtotal
              ? "Discount is more than the subtotal."
              : null;

  const save = async (issue: boolean) => {
    if (problem) {
      toast.error(problem);
      return;
    }
    if (issue && !sent && job && !confirm(`Send the bill to ${job.customer}? Total ${formatRs(totals.total)}.`)) return;
    if (issue && !sent && !job && !confirm(`Send the bill${riders.length > 1 ? ` to ${plural(riders.length, "rider")}` : ""}? The rider${riders.length > 1 ? "s are" : " is"} marked completed.`)) return;
    setBusy(true);
    try {
      await (job ? job.save : (b: Parameters<JobBillTarget["save"]>[0]) => saveBill(orderId, riders.map((r) => r.id), b))({
        lines: parsed.map((x) => ({
          partId: x.line.partId,
          name: x.line.name,
          kind: x.line.kind,
          unit: x.line.unit,
          quantity: x.q!,
          unitPrice: x.p!,
          payer: job ? "RIDER" : x.line.payer,
        })),
        discount: discountPaisa ?? 0,
        vat,
        note,
        issue,
      });
      rememberPrices(lines);
      toast.success(issue ? (sent ? "Changes sent." : job ? "Bill sent. The owner is told." : "Bill sent. The company is told.") : "Draft saved.");
      onSaved();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not save the bill"));
    } finally {
      setBusy(false);
    }
  };

  const removeDraft = async () => {
    if (!existing || !confirm("Delete this draft?")) return;
    setBusy(true);
    try {
      if (job) await job.deleteDraft();
      else await deleteBillDraft(orderId, existing.orderRiderId);
      toast.success("Draft deleted.");
      onSaved();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not delete the draft"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal wide onClose={onClose} title={job ? `Bill · ${job.customer}` : riders.length === 1 ? `Bill · ${riders[0].riderName}` : `Same bill for ${plural(riders.length, "rider")}`}>
      {job && <p className="-mt-2 mb-3 text-sm text-gray-500">{job.subtitle}</p>}
      {riders.length > 1 && (
        <p className="-mt-2 mb-3 text-sm text-gray-500">{riders.map((r) => r.riderName).join(", ")}</p>
      )}
      {existing?.status === "DISPUTED" && existing.disputeNote && (
        <div className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">
          {companyName} asked for a change: “{existing.disputeNote}”
        </div>
      )}

      <div className="relative">
        <input
          className="form-control w-full py-2!"
          placeholder={parts === null ? "Loading items…" : "Search an item: engine oil, mobil, brake shoe, labour…"}
          value={query}
          disabled={parts === null}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query.trim() && (
          <ul className="absolute z-10 mt-1 max-h-72 w-full divide-y overflow-y-auto rounded-xl border bg-white shadow-lg">
            {results.map((p) => (
              <li key={p.id}>
                <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-secondary/5 cursor-pointer" onClick={() => addLine(p)}>
                  <span className="flex-1">
                    <b>{p.name}</b>
                    <span className="ml-2 text-xs text-gray-500">{[p.categoryName, p.unit].filter(Boolean).join(" · ")}</span>
                  </span>
                  {p.custom && <span className="text-xs text-amber-700">Your item</span>}
                  <FaPlus className="text-secondary" />
                </button>
              </li>
            ))}
            {!exact && (
              <li>
                <button type="button" className="w-full px-3 py-2 text-left text-sm font-semibold text-secondary hover:bg-secondary/5 cursor-pointer"
                  onClick={() => setNewItem({ name: query.trim(), kind: "PART", unit: "pcs" })}>
                  + Add “{query.trim()}” as a new item
                </button>
              </li>
            )}
          </ul>
        )}
      </div>

      {newItem && (
        <div className="mt-3 flex flex-wrap items-end gap-2 rounded-xl bg-gray-50 p-3 text-sm">
          <label className="flex flex-1 flex-col">
            New item
            <input className="form-control py-1.5!" maxLength={80} value={newItem.name} onChange={(e) => setNewItem({ ...newItem, name: e.target.value })} />
          </label>
          <label className="flex flex-col">
            Type
            <select className="form-control py-1.5!" value={newItem.kind}
              onChange={(e) => {
                const kind = e.target.value as "PART" | "SERVICE";
                setNewItem({ ...newItem, kind, unit: kind === "SERVICE" ? "job" : "pcs" });
              }}>
              <option value="PART">Part</option>
              <option value="SERVICE">Labour / service</option>
            </select>
          </label>
          <label className="flex w-24 flex-col">
            Unit
            <input className="form-control py-1.5!" maxLength={20} value={newItem.unit} onChange={(e) => setNewItem({ ...newItem, unit: e.target.value })} />
          </label>
          <button type="button" className="btn btn-primary py-1.5" disabled={busy || !newItem.name.trim()} onClick={createItem}>Add</button>
          <button type="button" className="btn py-1.5" onClick={() => setNewItem(null)}>Cancel</button>
        </div>
      )}

      <div className="mt-4 overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="py-2 pr-2">Item</th>
              <th className="py-2 pr-2">Qty</th>
              <th className="py-2 pr-2">Price (Rs)</th>
              {!job && <th className="py-2 pr-2">Paid by</th>}
              <th className="py-2 pr-2 text-right">Amount</th>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y">
            {parsed.length === 0 && (
              <tr><td colSpan={6} className="py-6 text-center text-gray-400">Search above and add what was used.</td></tr>
            )}
            {parsed.map(({ line: l, q, p, amount }) => (
              <tr key={l.key}>
                <td className="py-2 pr-2 font-semibold">
                  {l.name}
                  <div className="text-xs font-normal text-gray-500">{l.kind === "SERVICE" ? "Labour / service" : "Part"}</div>
                </td>
                <td className="py-2 pr-2">
                  <div className="flex items-center gap-1">
                    <input className={`form-control w-20 py-1! ${q == null ? "border-red-400!" : ""}`} value={l.qty} onChange={(e) => update(l.key, { qty: e.target.value })} />
                    <span className="text-xs text-gray-500">{l.unit}</span>
                  </div>
                </td>
                <td className="py-2 pr-2">
                  <input className={`form-control w-28 py-1! ${p == null && l.price.trim() ? "border-red-400!" : ""}`} inputMode="decimal" placeholder="0"
                    value={l.price} onChange={(e) => update(l.key, { price: e.target.value })} />
                </td>
                {!job && (
                  <td className="py-2 pr-2">
                    <select className="form-control py-1!" value={l.payer} onChange={(e) => update(l.key, { payer: e.target.value as "COMPANY" | "RIDER" })}>
                      <option value="COMPANY">{companyName}</option>
                      <option value="RIDER">Rider</option>
                    </select>
                  </td>
                )}
                <td className="py-2 pr-2 text-right font-bold">{formatRs(amount)}</td>
                <td className="py-2 text-right">
                  <button type="button" className="p-2 text-gray-400 hover:text-red-600 cursor-pointer" title="Remove"
                    onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>
                    <FaTimes />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="space-y-3 text-sm">
          <label className="flex flex-col">
            Discount (Rs)
            <input className="form-control py-1.5!" inputMode="decimal" placeholder="0" value={discount} onChange={(e) => setDiscount(e.target.value)} />
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={vat} onChange={(e) => setVat(e.target.checked)} />
            Add VAT {VAT_PERCENT}% <span className="text-xs text-gray-500">(only if your garage is VAT registered)</span>
          </label>
          <label className="flex flex-col">
            Note
            <textarea className="form-control" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        </div>
        <div className="rounded-xl bg-gray-50 p-4 text-sm">
          <Row label="Subtotal" value={formatRs(totals.subtotal)} />
          {totals.discount > 0 && <Row label="Discount" value={formatRs(-totals.discount)} />}
          {vat && <Row label={`VAT ${VAT_PERCENT}%`} value={formatRs(totals.vat)} />}
          <Row label="Total" value={formatRs(totals.total)} bold />
          {!job && <Row label={`${companyName} pays`} value={formatRs(totals.company)} />}
          {!job && <Row label="Rider pays" value={formatRs(totals.rider)} />}
          {riders.length > 1 && (
            <div className="mt-2 border-t pt-2 text-xs text-gray-500">
              All {riders.length} riders together: {formatRs(totals.total * riders.length)}
            </div>
          )}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {existing?.status === "DRAFT" && (
          <button type="button" className="btn py-2 text-red-600! flex items-center gap-2" disabled={busy} onClick={removeDraft}>
            <FaTrash /> Delete draft
          </button>
        )}
        <span className="flex-1" />
        <button type="button" className="btn py-2" onClick={onClose}>Cancel</button>
        {!sent && (
          <button type="button" className="btn py-2" disabled={busy} onClick={() => save(false)}>Save draft</button>
        )}
        <button type="button" className="btn py-2 bg-green-600! text-white! flex items-center gap-2" disabled={busy} onClick={() => save(true)}>
          <FaCheck /> {sent ? "Send changes" : `Send bill · ${formatRs(totals.total)}`}
        </button>
      </div>
    </Modal>
  );
}

function Row({ label, value, bold = false }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between py-0.5 ${bold ? "mt-1 text-base font-extrabold text-[#0A3D6E]" : ""}`}>
      <span>{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}

// ---------- company: how it paid ----------

export function PayModal({
  amount,
  bills,
  onClose,
  onPay,
}: {
  amount: number; // paisa
  bills: number;
  onClose: () => void;
  onPay: (method: string, reference: string, paidOn: string) => Promise<boolean>;
}) {
  const [method, setMethod] = useState<string | null>(null);
  const [reference, setReference] = useState("");
  const [paidOn, setPaidOn] = useState(today());
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={`Paid ${formatRs(amount)}`} onClose={onClose}>
      <p className="-mt-2 text-sm text-gray-500">
        {bills === 1 ? "Your share of this bill, paid to the garage." : `Your share of ${bills} bills.`}
      </p>
      <div className="mt-3 text-sm font-bold">How?</div>
      <div className="mt-2 flex flex-wrap gap-2">
        {PAYMENT_METHODS.map((m) => (
          <button key={m} type="button"
            className={`rounded-full border px-4 py-1.5 text-sm cursor-pointer ${method === m ? "border-green-600 bg-green-600 text-white" : "border-gray-300 hover:bg-gray-50"}`}
            onClick={() => setMethod(m)}>
            {methodLabel(m)}
          </button>
        ))}
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {method && method !== "CASH" && (
          <label className="flex flex-col text-sm">
            Reference / transaction no. (optional)
            <input className="form-control py-2!" maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} />
          </label>
        )}
        <label className="flex flex-col text-sm">
          Paid on
          <input type="date" className="form-control py-2!" max={today()} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
        </label>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="btn py-2" onClick={onClose}>Cancel</button>
        <button type="button" className="btn py-2 bg-green-600! text-white! flex items-center gap-2" disabled={!method || !paidOn || busy}
          onClick={async () => {
            setBusy(true);
            const ok = await onPay(method!, method === "CASH" ? "" : reference, paidOn);
            setBusy(false);
            if (ok) onClose();
          }}>
          <FaCheck /> Mark paid
        </button>
      </div>
    </Modal>
  );
}

// ---------- one bill, read only, with what this viewer may do ----------

export function BillView({
  bill,
  view,
  companyName,
  onClose,
  onChanged,
  onEdit,
}: {
  bill: Bill;
  view: OrderView;
  companyName: string;
  onClose: () => void;
  onChanged: () => void; // reload bills + order
  onEdit?: () => void; // garage: change the bill
}) {
  const b = bill;
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState(false);
  const [disputing, setDisputing] = useState(false);
  const [disputeText, setDisputeText] = useState("");
  const [collectMethod, setCollectMethod] = useState("CASH");
  const companyPaisa = paisaOf(b.companyTotal);
  const riderPaisa = paisaOf(b.riderTotal);

  const run = async (call: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await call();
      toast.success(done);
      onChanged();
      return true;
    } catch (err) {
      toast.error(apiErrorMessage(err, "Something went wrong"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const ids = [b.orderRiderId];
  return (
    <Modal title={`Bill ${b.billNo}`} onClose={onClose}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex-1 text-base font-extrabold text-[#0A3D6E]">{b.garage?.name ?? "Garage"}</span>
        <BillBadge bill={b} />
      </div>
      <p className="text-sm text-gray-500">
        {[b.riderName, b.vehicleNo, day(b.issuedAt), b.version > 1 && `changed ${b.version - 1}×`].filter(Boolean).join(" · ")}
      </p>
      {b.status === "DISPUTED" && b.disputeNote && (
        <div className="mt-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">Asked to change: “{b.disputeNote}”. Waiting for the garage.</div>
      )}

      <table className="mt-3 min-w-full text-sm">
        <tbody className="divide-y">
          {b.items.map((i, n) => (
            <tr key={n}>
              <td className="py-2 pr-2">
                <div className="font-semibold">{i.name}</div>
                <div className={`text-xs ${i.payer === "RIDER" ? "text-amber-800" : "text-gray-500"}`}>
                  {i.quantity} {i.unit} × {rs(i.unitPrice)} · {i.payer === "RIDER" ? "rider pays" : `${companyName} pays`}
                </div>
              </td>
              <td className="py-2 text-right font-bold">{rs(i.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 rounded-xl bg-gray-50 p-4 text-sm">
        <Row label="Subtotal" value={rs(b.subtotal)} />
        {paisaOf(b.discount) > 0 && <Row label="Discount" value={formatRs(-paisaOf(b.discount))} />}
        {b.vatEnabled && <Row label={`VAT ${VAT_PERCENT}%`} value={rs(b.vat)} />}
        <Row label="Total" value={rs(b.total)} bold />
        <Row label={`${companyName} pays`} value={rs(b.companyTotal)} />
        <Row label="Rider pays" value={rs(b.riderTotal)} />
      </div>
      {b.note && <p className="mt-2 text-sm text-gray-500">Garage note: {b.note}</p>}

      {b.status !== "DRAFT" && (companyPaisa > 0 || riderPaisa > 0) && (
        <div className="mt-4 rounded-xl border p-4 text-sm">
          <div className="mb-2 font-extrabold text-[#0A3D6E]">Payment</div>
          {companyPaisa > 0 && (
            <PayRow
              done={!!b.companyPaidAt}
              title={b.companyPaidAt ? `${companyName} paid ${rs(b.companyTotal)}` : `${companyName} to pay ${rs(b.companyTotal)}`}
              detail={b.companyPaidAt
                ? [methodLabel(b.paymentMethod), b.paymentRef && `ref ${b.paymentRef}`, day(b.companyPaidOn)].filter(Boolean).join(" · ")
                : b.status === "ACCEPTED" ? "Not paid yet" : "Paid after the bill is accepted"}
              undo={view === "ride" && b.companyPaidAt
                ? () => confirm("Take back \"paid\"? The garage is told.") && run(() => undoBillsPaid(b.orderId, ids), "Marked not paid.")
                : undefined}
              busy={busy}
            />
          )}
          {riderPaisa > 0 && (
            <PayRow
              done={!!b.riderCollectedAt}
              title={b.riderCollectedAt ? `Rider paid ${rs(b.riderTotal)} at the garage` : `Rider to pay ${rs(b.riderTotal)} at the garage`}
              detail={b.riderCollectedAt ? [methodLabel(b.riderCollectMethod), day(b.riderCollectedAt)].filter(Boolean).join(" · ") : "Not marked yet"}
              undo={view === "garage" && b.riderCollectedAt
                ? () => confirm("Rider has not paid?") && run(() => undoRiderCollected(b.orderId, ids), "Marked not paid by the rider.")
                : undefined}
              busy={busy}
            />
          )}
        </div>
      )}

      {disputing && (
        <div className="mt-4">
          <textarea className="form-control w-full" rows={3} maxLength={500} autoFocus placeholder="What is wrong? e.g. Oil price is too high"
            value={disputeText} onChange={(e) => setDisputeText(e.target.value)} />
          <div className="mt-2 flex flex-wrap gap-2">
            {["Price too high", "Item not needed", "Should be free", "Wrong rider"].map((q) => (
              <button key={q} type="button" className="rounded-full bg-gray-100 px-3 py-1 text-xs hover:bg-gray-200 cursor-pointer" onClick={() => setDisputeText(q)}>{q}</button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-5 flex flex-wrap justify-end gap-2">
        {view === "ride" && (b.status === "ISSUED" || b.status === "DISPUTED") && (
          disputing ? (
            <>
              <button type="button" className="btn py-2" onClick={() => setDisputing(false)}>Back</button>
              <button type="button" className="btn py-2 bg-red-600! text-white!" disabled={busy || !disputeText.trim()}
                onClick={() => run(() => disputeBill(b.orderId, b.orderRiderId, disputeText.trim()), "Sent to the garage. They will change the bill.").then((ok) => ok && setDisputing(false))}>
                Send
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn py-2 text-red-600!" disabled={busy} onClick={() => setDisputing(true)}>Ask to change</button>
              <button type="button" className="btn py-2 bg-green-600! text-white! flex items-center gap-2" disabled={busy}
                onClick={() => run(() => acceptBills(b.orderId, ids), "Bill accepted. The garage is told.")}>
                <FaCheck /> Accept
              </button>
            </>
          )
        )}
        {view === "ride" && isPayable(b) && (
          <button type="button" className="btn py-2 bg-green-600! text-white! flex items-center gap-2" disabled={busy} onClick={() => setPaying(true)}>
            <FaMoneyBillWave /> Mark paid · {rs(b.companyTotal)}
          </button>
        )}
        {view === "garage" && b.status !== "DRAFT" && riderPaisa > 0 && !b.riderCollectedAt && (
          <div className="flex items-center gap-2">
            <select className="form-control py-2!" value={collectMethod} onChange={(e) => setCollectMethod(e.target.value)}>
              {PAYMENT_METHODS.filter((m) => m !== "BANK").map((m) => <option key={m} value={m}>{methodLabel(m)}</option>)}
            </select>
            <button type="button" className="btn py-2 bg-green-600! text-white! flex items-center gap-2" disabled={busy}
              onClick={() => run(() => markRiderCollected(b.orderId, ids, collectMethod), "Marked as paid by the rider.")}>
              <FaMoneyBillWave /> Rider paid {rs(b.riderTotal)} here
            </button>
          </div>
        )}
        {view === "garage" && onEdit && b.status !== "ACCEPTED" && (
          <button type="button" className="btn btn-primary py-2" onClick={onEdit}>
            {b.status === "DISPUTED" ? "Fix bill" : "Change"}
          </button>
        )}
      </div>

      {paying && (
        <PayModal amount={companyPaisa} bills={1} onClose={() => setPaying(false)}
          onPay={(method, reference, paidOn) => run(() => markBillsPaid(b.orderId, ids, method, reference, paidOn), "Marked paid. The garage is told.")} />
      )}
    </Modal>
  );
}

function PayRow({ done, title, detail, undo, busy }: { done: boolean; title: string; detail: string; undo?: () => void; busy: boolean }) {
  return (
    <div className="flex items-center gap-3 py-1.5">
      {done ? <FaCheckCircle className="text-green-600" size={18} /> : <FaClock className="text-amber-600" size={18} />}
      <div className="flex-1">
        <div className="font-semibold">{title}</div>
        <div className="text-xs text-gray-500">{detail}</div>
      </div>
      {undo && (
        <button type="button" className="text-sm text-secondary underline cursor-pointer" disabled={busy} onClick={undo}>Undo</button>
      )}
    </div>
  );
}

// ---------- order page card: totals, accept / pay many, Excel ----------

export function BillsCard({
  data,
  view,
  companyName,
  onChanged,
}: {
  data: OrderBills;
  view: OrderView;
  companyName: string;
  onChanged: () => void;
}) {
  const s = data.summary;
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState(false);
  const waiting = data.bills.filter((b) => b.status === "ISSUED");
  const payable = data.bills.filter(isPayable);
  const payTotal = payable.reduce((t, b) => t + paisaOf(b.companyTotal), 0);
  if (s.bills === 0 && s.drafts === 0) return null;

  const run = async (call: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await call();
      toast.success(done);
      onChanged();
      return true;
    } catch (err) {
      toast.error(apiErrorMessage(err, "Something went wrong"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl bg-white p-5 shadow-md">
      <div className="flex items-center gap-2">
        <h3 className="mb-0 flex-1 text-lg font-extrabold text-[#0A3D6E]">Bills · {rs(s.total)}</h3>
        <button type="button" className="p-2 text-green-700 cursor-pointer" title="Download bills (Excel)"
          onClick={() => downloadBills(data.orderId).catch((err: unknown) => toast.error(apiErrorMessage(err, "Download failed")))}>
          <FaFileExcel />
        </button>
      </div>
      <p className="text-sm text-gray-500">
        {[plural(s.bills, "sent bill"), s.issued > 0 && `${s.issued} to check`, s.disputed > 0 && `${s.disputed} disputed`,
          s.accepted > 0 && `${s.accepted} accepted`, s.drafts > 0 && plural(s.drafts, "draft")].filter(Boolean).join(" · ")}
      </p>
      <div className="mt-2 text-sm">
        <Row label={`${companyName} pays`} value={rs(s.companyTotal)} />
        <Row label="Riders pay" value={rs(s.riderTotal)} />
        {paisaOf(s.companyTotal) > 0 && (
          <div className={`mt-1 font-semibold ${paisaOf(s.companyUnpaid) === 0 ? "text-green-700" : "text-amber-800"}`}>
            {paisaOf(s.companyUnpaid) === 0
              ? view === "ride" ? "All paid to the garages" : "All received"
              : `Paid ${rs(s.companyPaid)} · ${view === "ride" ? "still to pay" : "to receive"} ${rs(s.companyUnpaid)}`}
          </div>
        )}
        {paisaOf(s.riderTotal) > 0 && view === "garage" && (
          <div className="text-xs text-gray-500">From riders: {rs(s.riderCollected)} of {rs(s.riderTotal)}</div>
        )}
      </div>
      {s.garages.length > 1 && (
        <ul className="mt-3 space-y-1 border-t pt-2 text-sm">
          {s.garages.map((g) => (
            <li key={g.businessId} className="flex justify-between">
              <span>{g.name} <span className="text-xs text-gray-400">({g.bills})</span></span>
              <b>{rs(g.total)}</b>
            </li>
          ))}
        </ul>
      )}
      {s.items.length > 0 && (
        <details className="mt-3 border-t pt-2 text-sm">
          <summary className="cursor-pointer font-semibold text-[#0A3D6E]">What was used</summary>
          <ul className="mt-2 space-y-1">
            {s.items.map((i) => (
              <li key={`${i.name}|${i.unit}`} className="flex justify-between gap-2">
                <span>{i.name} <span className="text-xs text-gray-400">{i.quantity} {i.unit}</span></span>
                <b>{rs(i.total)}</b>
              </li>
            ))}
          </ul>
        </details>
      )}
      {view === "ride" && waiting.length > 0 && (
        <button type="button" className="btn mt-4 w-full py-2 bg-green-600! text-white! flex items-center justify-center gap-2" disabled={busy}
          onClick={() => confirm(`Accept ${plural(waiting.length, "bill")}? Total ${formatRs(waiting.reduce((t, b) => t + paisaOf(b.total), 0))}. The garage can no longer change them.`) &&
            run(() => acceptBills(data.orderId, waiting.map((b) => b.orderRiderId)), `${plural(waiting.length, "bill")} accepted.`)}>
          <FaCheck /> Accept {plural(waiting.length, "new bill")}
        </button>
      )}
      {view === "ride" && payable.length > 0 && (
        <button type="button" className="btn mt-2 w-full py-2 bg-secondary! text-white! flex items-center justify-center gap-2" disabled={busy}
          onClick={() => setPaying(true)}>
          <FaMoneyBillWave /> Mark {plural(payable.length, "bill")} paid · {formatRs(payTotal)}
        </button>
      )}
      {paying && (
        <PayModal amount={payTotal} bills={payable.length} onClose={() => setPaying(false)}
          onPay={(method, reference, paidOn) =>
            run(() => markBillsPaid(data.orderId, payable.map((b) => b.orderRiderId), method, reference, paidOn),
              `${plural(payable.length, "bill")} marked paid. The garage is told.`)} />
      )}
    </div>
  );
}
