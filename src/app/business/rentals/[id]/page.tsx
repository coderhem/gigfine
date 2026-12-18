"use client";

import { apiErrorMessage } from "@/api/config";
import { formatRs, paisaOf } from "@/api/serviceBills";
import {
  addRentalDoc,
  addRentalPayment,
  cancelRental,
  deleteRentalDoc,
  docBlobUrl,
  DOC_KIND_LABEL,
  DOC_KINDS,
  dueText,
  editRental,
  extendRental,
  getRental,
  PAY_METHOD_LABEL,
  PAY_METHODS,
  RATE_UNIT_PLURAL,
  RENTAL_VEHICLE_LABEL,
  setDepositReturned,
  toLocalInput,
  URGENCY_COLOR,
  URGENCY_LABEL,
  whenText,
} from "@/api/vehicleRentals";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import toast from "react-hot-toast";
import { FaArrowLeft, FaPhone, FaShieldAlt, FaUser, FaWhatsapp } from "react-icons/fa";
import { useOrderBusiness } from "../../orders/_components/orderUi";
import { RentalForm } from "../_components/rentalForm";
import { Chip, Field, type Rental, type RentalDoc } from "../_components/rentalUi";
import { Modal, ReturnModal } from "../_components/returnModal";

const fmt = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "-";
const rs = (rupees: number) => formatRs(paisaOf(rupees));

// One rented vehicle: banner by return time, vehicle, customer + guarantor (call / WhatsApp), money,
// document photos, history; Returned, Extend, Payment, Edit, Cancel.
export default function RentalDetail() {
  const { id } = useParams<{ id: string }>();
  const { user, loading } = useOrderBusiness();
  const [r, setR] = useState<Rental | null>(null);
  const [modal, setModal] = useState<"" | "return" | "extend" | "pay" | "edit">("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    getRental(Number(id))
      .then(setR)
      .catch((err) => toast.error(apiErrorMessage(err, "Failed to load the rental")));
  }, [id]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  const run = async (call: () => Promise<Rental>, done?: string) => {
    setBusy(true);
    try {
      setR(await call());
      if (done) toast.success(done);
      setModal("");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not save"));
    } finally {
      setBusy(false);
    }
  };

  if (loading || !user || !r) return <LoadingSvg className="absolute left-1/2 top-1/2 -translate-1/2 size-20" />;

  const color = URGENCY_COLOR[r.urgency as keyof typeof URGENCY_COLOR] ?? "#9E9E9E";
  const active = r.status === "ACTIVE";
  const remind =
    r.urgency === "OVERDUE"
      ? `Namaste ${r.customerName}, the ${r.vehicle} (${r.plateNo}) was due back ${dueText(r.dueAt)}. Please return it as soon as possible or call us.`
      : `Namaste ${r.customerName}, a reminder: please return the ${r.vehicle} (${r.plateNo}) ${dueText(r.dueAt)}. Thank you!`;

  return (
    <section className="pb-12">
      <div className="pt-8 pb-10 rounded-b-[2rem] shadow-lg text-white" style={{ background: color }}>
        <div className="container">
          <Link href="/business/rentals" className="mb-3 inline-flex items-center gap-2 text-sm text-white/80 hover:text-white">
            <FaArrowLeft /> Rentals
          </Link>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="h3 mb-0 text-white">
                {r.plateNo} · {r.rentalNo}
              </h2>
              <p className="mb-0 text-lg font-bold">{URGENCY_LABEL[r.urgency as keyof typeof URGENCY_LABEL]}</p>
              <p className="mb-0 text-sm text-white/90">{whenText(r)} · out since {fmt(r.startAt)}</p>
            </div>
            {active && (
              <div className="flex flex-wrap gap-2">
                <button className="btn py-2 bg-white/15! text-white! border-white/40! cursor-pointer" onClick={() => setModal("extend")}>
                  Extend
                </button>
                <button className="btn py-2 bg-white/15! text-white! border-white/40! cursor-pointer" onClick={() => setModal("pay")}>
                  Payment
                </button>
                <button className="btn py-2 bg-white! text-green-800! border-white! cursor-pointer font-bold" onClick={() => setModal("return")}>
                  Returned
                </button>
              </div>
            )}
            {!active && r.balance > 0 && (
              <button className="btn py-2 bg-white! text-[#0A3D6E]! cursor-pointer" onClick={() => setModal("pay")}>
                Money received · {rs(r.balance)} left
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="container mt-6 grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card title={`${RENTAL_VEHICLE_LABEL[r.vehicleType as keyof typeof RENTAL_VEHICLE_LABEL] ?? "Vehicle"} · ${r.vehicle}${r.color ? ` · ${r.color}` : ""}`}>
            <p className="mb-0 text-gray-600">
              {[r.startKm != null && `Km out ${r.startKm}`, r.endKm != null && `Km back ${r.endKm}`, r.kmDriven != null && `${r.kmDriven} km driven`]
                .filter(Boolean)
                .join(" · ") || "No km reading"}
            </p>
            {r.vehicleNote && <p className="mb-0 mt-1">{r.vehicleNote}</p>}
          </Card>
          <div className="grid gap-5 md:grid-cols-2">
            <Person
              icon={<FaUser />}
              title="Customer"
              name={r.customerName}
              phone={r.customerPhone}
              lines={[r.customerAddress, r.licenseNo && `Licence ${r.licenseNo}`, r.customerIdNo && `Citizenship ${r.customerIdNo}`]}
              whatsApp={active ? `https://wa.me/977${r.customerPhone}?text=${encodeURIComponent(remind)}` : undefined}
            />
            {r.guarantorName ? (
              <Person
                icon={<FaShieldAlt />}
                title={`Guarantor${r.guarantorRelation ? ` · ${r.guarantorRelation}` : ""}`}
                name={r.guarantorName}
                phone={r.guarantorPhone}
                lines={[r.guarantorAddress, r.guarantorIdNo && `Citizenship ${r.guarantorIdNo}`]}
              />
            ) : (
              <Card title="Guarantor">
                <p className="mb-0 text-amber-700">No guarantor on this rental.</p>
              </Card>
            )}
          </div>
          <Docs r={r} busy={busy} run={run} />
        </div>

        <div className="space-y-5">
          <Card title="Money">
            <Row label={r.rate != null && r.rateUnit ? `${rs(r.rate)} × ${r.quantity ?? 1} ${RATE_UNIT_PLURAL[r.rateUnit as keyof typeof RATE_UNIT_PLURAL]}` : "Rent"} value={rs(r.amount)} />
            {r.extra > 0 && <Row label="Extra (extension / late / damage)" value={rs(r.extra)} />}
            <Row label="Received" value={rs(r.paid)} className="text-green-700" />
            <hr className="my-2" />
            <Row label={r.balance >= 0 ? "Still to get" : "To give back"} value={rs(Math.abs(r.balance))} className={`font-extrabold ${r.balance > 0 ? "text-red-700" : ""}`} />
            {r.deposit > 0 && (
              <div className="mt-3 flex items-center justify-between text-sm text-gray-600">
                <span>
                  Deposit {rs(r.deposit)} · {r.depositReturned ? "given back" : "held"}
                </span>
                <button className="font-semibold text-secondary cursor-pointer" disabled={busy} onClick={() => run(() => setDepositReturned(r.id, !r.depositReturned))}>
                  {r.depositReturned ? "Mark held" : "Given back"}
                </button>
              </div>
            )}
          </Card>
          <Card title="History">
            <ul className="mb-0 space-y-2 pl-0">
              {(r.history ?? []).map((h, i) => (
                <li key={i} className="list-none text-sm">
                  <div>{h.text}</div>
                  <div className="text-xs text-gray-400">{fmt(h.createdAt)}</div>
                </li>
              ))}
            </ul>
          </Card>
          {active && (
            <div className="flex gap-2">
              <button className="btn flex-1 py-2 cursor-pointer" onClick={() => setModal("edit")}>
                Edit details
              </button>
              <button
                className="btn flex-1 py-2 text-red-700! cursor-pointer"
                onClick={() => {
                  if (confirm("Cancel this rental? Use this when the vehicle never went out.")) run(() => cancelRental(r.id), "Rental cancelled");
                }}
              >
                Cancel rental
              </button>
            </div>
          )}
        </div>
      </div>

      {modal === "return" && <ReturnModal rental={r} onClose={() => setModal("")} onDone={(x) => { setR(x); setModal(""); load(); }} />}
      {modal === "extend" && <ExtendModal r={r} busy={busy} onClose={() => setModal("")} onSave={(due, extra) => run(() => extendRental(r.id, due, extra), `Return moved to ${dueText(due)}`)} />}
      {modal === "pay" && <PayModal r={r} busy={busy} onClose={() => setModal("")} onSave={(amount, method) => run(() => addRentalPayment(r.id, amount, method), `Saved ${rs(amount)}`)} />}
      {modal === "edit" && (
        <Modal title={`Edit ${r.rentalNo}`} onClose={() => setModal("")}>
          <RentalForm rental={r} busy={busy} onSubmit={(body) => run(() => editRental(r.id, body), "Saved")} />
        </Modal>
      )}
    </section>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-md">
      <h3 className="mb-2 text-base font-extrabold text-[#0A3D6E]">{title}</h3>
      {children}
    </div>
  );
}

function Row({ label, value, className = "" }: { label: string; value: string; className?: string }) {
  return (
    <div className={`flex justify-between gap-2 text-sm ${className}`}>
      <span className="text-gray-500">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}

function Person({ icon, title, name, phone, lines, whatsApp }: { icon: ReactNode; title: string; name: string; phone?: string | null; lines: (string | null | undefined | false)[]; whatsApp?: string }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-md">
      <div className="mb-1 flex items-center gap-2 text-sm font-bold text-gray-500">
        {icon} {title}
      </div>
      <div className="text-lg font-extrabold">{name}</div>
      {phone && <div>{phone}</div>}
      {lines.filter(Boolean).map((l, i) => (
        <div key={i} className="text-sm text-gray-500">
          {l}
        </div>
      ))}
      {phone && (
        <div className="mt-3 flex gap-2">
          <a href={`tel:${phone}`} className="btn py-1.5 px-3 text-sm flex items-center gap-2">
            <FaPhone /> Call
          </a>
          {whatsApp && (
            <a href={whatsApp} target="_blank" rel="noreferrer" className="btn py-1.5 px-3 text-sm flex items-center gap-2 text-green-700!">
              <FaWhatsapp /> Remind
            </a>
          )}
        </div>
      )}
    </div>
  );
}

function DocThumb({ d, onDelete }: { d: RentalDoc; onDelete: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null;
    docBlobUrl(d.fileName)
      .then((x: string) => {
        u = x;
        setUrl(x);
      })
      .catch(() => setUrl(null));
    return () => {
      if (u) URL.revokeObjectURL(u);
    };
  }, [d.fileName]);
  return (
    <div>
      <a href={url ?? undefined} target="_blank" rel="noreferrer" className="block aspect-[4/3] overflow-hidden rounded-xl bg-gray-100">
        {url && <img src={url} alt={DOC_KIND_LABEL[d.kind as keyof typeof DOC_KIND_LABEL]} className="h-full w-full object-cover" />}
      </a>
      <div className="mt-1 flex items-center justify-between text-xs">
        <span className="truncate">{DOC_KIND_LABEL[d.kind as keyof typeof DOC_KIND_LABEL] ?? d.kind}</span>
        <button className="text-gray-400 hover:text-red-600 cursor-pointer" onClick={onDelete}>
          Delete
        </button>
      </div>
    </div>
  );
}

function Docs({ r, busy, run }: { r: Rental; busy: boolean; run: (call: () => Promise<Rental>, done?: string) => void }) {
  const [kind, setKind] = useState("CUSTOMER_LICENSE");
  return (
    <div className="rounded-2xl bg-white p-5 shadow-md">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="mb-0 text-base font-extrabold text-[#0A3D6E]">Documents & photos</h3>
        <div className="flex items-center gap-2">
          <select className="form-control py-1.5! w-auto!" value={kind} onChange={(e) => setKind(e.target.value)}>
            {DOC_KINDS.map((k) => (
              <option key={k} value={k}>
                {DOC_KIND_LABEL[k as keyof typeof DOC_KIND_LABEL]}
              </option>
            ))}
          </select>
          <label className={`btn btn-primary py-1.5 px-3 text-sm cursor-pointer ${busy ? "opacity-60" : ""}`}>
            Add photo
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                if (f.size > 8 * 1024 * 1024) return toast.error("Photo must be less than 8 MB.");
                run(() => addRentalDoc(r.id, kind, f), "Photo saved");
              }}
            />
          </label>
        </div>
      </div>
      {(r.docs ?? []).length === 0 ? (
        <p className="mb-0 text-sm text-gray-500">No photos yet. Add the licence, citizenship and the guarantor&apos;s document.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {(r.docs ?? []).map((d) => (
            <DocThumb
              key={d.id}
              d={d}
              onDelete={() => {
                if (confirm(`Delete ${DOC_KIND_LABEL[d.kind as keyof typeof DOC_KIND_LABEL]}?`)) run(() => deleteRentalDoc(r.id, d.id));
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ExtendModal({ r, busy, onClose, onSave }: { r: Rental; busy: boolean; onClose: () => void; onSave: (dueLocal: string, extra: number | null) => void }) {
  const base = new Date(r.dueAt) < new Date() ? new Date() : new Date(r.dueAt);
  base.setDate(base.getDate() + 1);
  const [due, setDue] = useState(toLocalInput(base));
  const [extra, setExtra] = useState("");
  return (
    <Modal title="Extend rental" onClose={onClose}>
      <div className="grid gap-3">
        <Field label="New return time">
          <input className="form-control py-2!" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
        <Field label="Add to the rent (Rs)">
          <input className="form-control py-2!" inputMode="decimal" value={extra} onChange={(e) => setExtra(e.target.value)} />
        </Field>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn py-2 cursor-pointer" onClick={onClose}>
          Cancel
        </button>
        <button
          className="btn btn-primary py-2 disabled:opacity-60"
          disabled={busy}
          onClick={() => {
            if (extra.trim() && !(Number(extra) >= 0)) return toast.error("Extra is not a valid amount.");
            onSave(due, extra.trim() ? Number(extra) : null);
          }}
        >
          Extend
        </button>
      </div>
    </Modal>
  );
}

function PayModal({ r, busy, onClose, onSave }: { r: Rental; busy: boolean; onClose: () => void; onSave: (amount: number, method: string) => void }) {
  const [amount, setAmount] = useState(r.balance > 0 ? String(r.balance) : "");
  const [method, setMethod] = useState("CASH");
  return (
    <Modal title="Money received" onClose={onClose}>
      <Field label="Amount (Rs)">
        <input className="form-control py-2!" inputMode="decimal" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <div className="mt-3 flex flex-wrap gap-2">
        {PAY_METHODS.map((m) => (
          <Chip key={m} on={method === m} onClick={() => setMethod(m)}>
            {PAY_METHOD_LABEL[m as keyof typeof PAY_METHOD_LABEL]}
          </Chip>
        ))}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn py-2 cursor-pointer" onClick={onClose}>
          Cancel
        </button>
        <button
          className="btn btn-primary py-2 disabled:opacity-60"
          disabled={busy}
          onClick={() => {
            if (!(Number(amount) > 0)) return toast.error("Enter the amount received.");
            onSave(Number(amount), method);
          }}
        >
          Save
        </button>
      </div>
    </Modal>
  );
}
