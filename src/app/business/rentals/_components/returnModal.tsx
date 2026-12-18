"use client";

import { apiErrorMessage } from "@/api/config";
import { formatRs, paisaOf } from "@/api/serviceBills";
import { lateText, PAY_METHOD_LABEL, PAY_METHODS, returnRental } from "@/api/vehicleRentals";
import { useState, type ReactNode } from "react";
import toast from "react-hot-toast";
import { Chip, Field, type Rental } from "./rentalUi";

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="mb-4 text-lg font-extrabold text-[#0A3D6E]">{title}</h3>
        {children}
      </div>
    </div>
  );
}

// The vehicle came back: km, extra charge, money received now, deposit given back → complete
export function ReturnModal({ rental, onClose, onDone }: { rental: Rental; onClose: () => void; onDone: (r: Rental) => void }) {
  const [km, setKm] = useState("");
  const [extra, setExtra] = useState("");
  const [why, setWhy] = useState("");
  const [paid, setPaid] = useState(rental.balance > 0 ? String(rental.balance) : "");
  const [paidTouched, setPaidTouched] = useState(false);
  const [method, setMethod] = useState("CASH");
  const [depositBack, setDepositBack] = useState(rental.deposit > 0);
  const [busy, setBusy] = useState(false);
  const late = rental.urgency === "OVERDUE";

  const onExtra = (v: string) => {
    setExtra(v);
    if (!paidTouched) {
      const due = rental.balance + (Number(v) || 0);
      setPaid(due > 0 ? String(due) : "");
    }
  };

  const save = async () => {
    if (km.trim() && !/^\d+$/.test(km.trim())) return toast.error("Km must be a whole number.");
    for (const [v, l] of [[extra, "Extra charge"], [paid, "Received"]]) {
      if (v.trim() && !(Number(v) >= 0)) return toast.error(`${l} is not a valid amount.`);
    }
    setBusy(true);
    try {
      const r = await returnRental(rental.id, {
        endKm: km.trim() ? Number(km) : null,
        extraAmount: extra.trim() ? Number(extra) : null,
        extraNote: why.trim() || null,
        paidNow: paid.trim() ? Number(paid) : null,
        method,
        depositReturned: rental.deposit > 0 ? depositBack : null,
      });
      toast.success(`${rental.plateNo} is back. Rental complete.`);
      onDone(r);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not save"));
      setBusy(false);
    }
  };

  return (
    <Modal title={`${rental.plateNo} came back`} onClose={onClose}>
      <p className={`-mt-2 mb-4 text-sm font-bold ${late ? "text-red-700" : "text-green-700"}`}>
        {late ? `${lateText(rental.lateMinutes)} late` : "On time"}
      </p>
      <div className="grid gap-3">
        <Field label={`Km now${rental.startKm != null ? ` (went out at ${rental.startKm})` : ""}`}>
          <input className="form-control py-2!" inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Extra charge (Rs)">
            <input className="form-control py-2!" inputMode="decimal" placeholder="Late fee, damage" value={extra} onChange={(e) => onExtra(e.target.value)} />
          </Field>
          <Field label="Why">
            <input className="form-control py-2!" value={why} onChange={(e) => setWhy(e.target.value)} />
          </Field>
        </div>
        <Field label="Received now (Rs)">
          <input
            className="form-control py-2!"
            inputMode="decimal"
            value={paid}
            onChange={(e) => {
              setPaidTouched(true);
              setPaid(e.target.value);
            }}
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          {PAY_METHODS.map((m) => (
            <Chip key={m} on={method === m} onClick={() => setMethod(m)}>
              {PAY_METHOD_LABEL[m as keyof typeof PAY_METHOD_LABEL]}
            </Chip>
          ))}
        </div>
        {rental.deposit > 0 && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={depositBack} onChange={(e) => setDepositBack(e.target.checked)} />
            Deposit {formatRs(paisaOf(rental.deposit))} given back
          </label>
        )}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="btn py-2 cursor-pointer" onClick={onClose}>
          Cancel
        </button>
        <button type="button" disabled={busy} className="btn py-2 bg-green-700! text-white! border-green-700! disabled:opacity-60 cursor-pointer" onClick={save}>
          {busy ? "Saving…" : "Mark returned · complete"}
        </button>
      </div>
    </Modal>
  );
}
