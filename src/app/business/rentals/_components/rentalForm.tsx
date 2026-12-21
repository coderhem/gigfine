"use client";

import { formatRs, paisaOf } from "@/api/serviceBills";
import {
  addUnits,
  apiDateTime,
  DOC_KIND_LABEL,
  getMyListings,
  lookupRentalCustomer,
  modelYearOf,
  PAY_METHOD_LABEL,
  PAY_METHODS,
  RATE_UNIT_LABEL,
  RATE_UNIT_PLURAL,
  RATE_UNITS,
  RENTAL_VEHICLE_LABEL,
  toLocalInput,
  YEAR_ERROR,
} from "@/api/vehicleRentals";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FaCamera, FaCheckCircle, FaMinus, FaPlus } from "react-icons/fa";
import { Chip, Field, priceOf, Section, type Listing, type Rental } from "./rentalUi";

type Lookup = {
  found: boolean;
  customerName?: string | null;
  customerAddress?: string | null;
  licenseNo?: string | null;
  customerIdNo?: string | null;
  guarantorName?: string | null;
  guarantorPhone?: string | null;
  guarantorAddress?: string | null;
  guarantorRelation?: string | null;
  guarantorIdNo?: string | null;
  rentals: number;
  lateReturns: number;
  outNow: number;
  overdueNow: number;
};

export type PendingDoc = { kind: string; file: File };

const phoneDigits = (s: string) => {
  const d = s.replace(/\D/g, "");
  return d.startsWith("977") && d.length === 13 ? d.slice(3) : d;
};
const okPhone = (s: string) => /^9\d{9}$/.test(phoneDigits(s));
const text = (s: string) => (s.trim() ? s.trim() : null);
const money = (s: string) => (s.trim() ? Number(s) : null);
const amountText = (rupees?: number | null) => (rupees == null ? "" : String(rupees));

// Rent out a vehicle (or fix the details of one that is out): vehicle, customer (phone first, a
// returning customer is filled in and late returns are warned), guarantor, time & money, photos
export function RentalForm({
  rental,
  busy,
  onSubmit,
}: {
  rental?: Rental;
  busy: boolean;
  onSubmit: (body: Record<string, unknown>, docs: PendingDoc[]) => void;
}) {
  const [listings, setListings] = useState<Listing[]>([]);
  const [listingId, setListingId] = useState<number | null>(rental?.listingId ?? null);
  const [vehicleType, setVehicleType] = useState(rental?.vehicleType ?? "BIKE");
  const [plate, setPlate] = useState(rental?.plateNo ?? "");
  const [brand, setBrand] = useState(rental?.brand ?? "");
  const [model, setModel] = useState(rental?.model ?? "");
  const [cc, setCc] = useState(rental?.cc != null ? String(rental.cc) : "");
  const [year, setYear] = useState(rental?.modelYear != null ? String(rental.modelYear) : "");
  const [color, setColor] = useState(rental?.color ?? "");
  const [startKm, setStartKm] = useState(rental?.startKm != null ? String(rental.startKm) : "");
  const [vehicleNote, setVehicleNote] = useState(rental?.vehicleNote ?? "");

  const [phone, setPhone] = useState(rental?.customerPhone ?? "");
  const [name, setName] = useState(rental?.customerName ?? "");
  const [address, setAddress] = useState(rental?.customerAddress ?? "");
  const [license, setLicense] = useState(rental?.licenseNo ?? "");
  const [idNo, setIdNo] = useState(rental?.customerIdNo ?? "");

  const [gName, setGName] = useState(rental?.guarantorName ?? "");
  const [gPhone, setGPhone] = useState(rental?.guarantorPhone ?? "");
  const [gAddress, setGAddress] = useState(rental?.guarantorAddress ?? "");
  const [gRelation, setGRelation] = useState(rental?.guarantorRelation ?? "");
  const [gIdNo, setGIdNo] = useState(rental?.guarantorIdNo ?? "");

  const [unit, setUnit] = useState(rental?.rateUnit ?? "DAY");
  const [qty, setQty] = useState(rental?.quantity ?? 1);
  const [start, setStart] = useState(toLocalInput(rental ? new Date(rental.startAt) : new Date()));
  const [due, setDue] = useState(toLocalInput(rental ? new Date(rental.dueAt) : addUnits(new Date(), "DAY", 1)));
  const [dueTyped, setDueTyped] = useState(!!rental);
  const [rate, setRate] = useState(amountText(rental?.rate));
  const [amount, setAmount] = useState(amountText(rental?.amount));
  const [amountTyped, setAmountTyped] = useState(!!rental);
  const [deposit, setDeposit] = useState(rental?.deposit ? String(rental.deposit) : "");
  const [advance, setAdvance] = useState("");
  const [method, setMethod] = useState("CASH");
  const [note, setNote] = useState(rental?.note ?? "");
  const [docs, setDocs] = useState<PendingDoc[]>([]);

  const [found, setFound] = useState<{ phone: string; lookup: Lookup } | null>(null);
  const lookup = found && found.phone === phoneDigits(phone) ? found.lookup : null;

  useEffect(() => {
    getMyListings()
      .then((l: Listing[]) => setListings(l.filter((x) => x.active)))
      .catch(() => setListings([]));
  }, []);

  // Return time and rent follow unit × how many, until typed by hand
  useEffect(() => {
    if (!dueTyped && start) setDue(toLocalInput(addUnits(new Date(start), unit, qty)));
  }, [start, unit, qty, dueTyped]);
  useEffect(() => {
    if (!amountTyped && rate.trim() && Number(rate) >= 0) setAmount(String(Math.round(Number(rate) * qty * 100) / 100));
  }, [rate, qty, amountTyped]);

  // A phone seen before fills the customer and the last guarantor (new rental only)
  useEffect(() => {
    if (rental) return;
    const d = phoneDigits(phone);
    if (!/^9\d{9}$/.test(d)) return;
    let live = true;
    lookupRentalCustomer(d)
      .then((l: Lookup) => {
        if (!live) return;
        setFound({ phone: d, lookup: l });
        if (l.found || l.customerName) {
          setName((v) => v || l.customerName || "");
          setAddress((v) => v || l.customerAddress || "");
          setLicense((v) => v || l.licenseNo || "");
          setIdNo((v) => v || l.customerIdNo || "");
          setGName((v) => v || l.guarantorName || "");
          setGPhone((v) => v || l.guarantorPhone || "");
          setGAddress((v) => v || l.guarantorAddress || "");
          setGRelation((v) => v || l.guarantorRelation || "");
          setGIdNo((v) => v || l.guarantorIdNo || "");
        }
      })
      .catch(() => setFound(null));
    return () => {
      live = false;
    };
  }, [phone, rental]);

  const listing = listings.find((l) => l.id === listingId);

  const pickListing = (l: Listing) => {
    setListingId(l.id);
    setVehicleType(l.vehicleType);
    setBrand(l.brand ?? "");
    setModel(l.model);
    setCc(l.cc != null ? String(l.cc) : "");
    setYear(l.modelYear != null ? String(l.modelYear) : "");
    let u = unit;
    if (priceOf(l, u) == null) u = RATE_UNITS.find((x) => priceOf(l, x) != null) ?? u;
    setUnit(u);
    const p = priceOf(l, u);
    if (p != null) setRate(String(p));
    if (!deposit && l.deposit) setDeposit(String(l.deposit));
    setAmountTyped(false);
  };

  const pickUnit = (u: string) => {
    setUnit(u);
    const p = listing ? priceOf(listing, u) : null;
    if (p != null) setRate(String(p));
    setDueTyped(false);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!plate.trim()) return toast.error("Enter the vehicle number.");
    if (!listingId && !model.trim() && !brand.trim()) return toast.error("Pick a vehicle from the price list or type the type (e.g. Pulsar).");
    if (year.trim() && modelYearOf(year) == null) return toast.error(YEAR_ERROR());
    if (!okPhone(phone)) return toast.error("Enter the customer's mobile number (98XXXXXXXX).");
    if (!name.trim()) return toast.error("Enter the customer's name.");
    if (gPhone.trim() && !okPhone(gPhone)) return toast.error("Guarantor phone must be a 10-digit mobile number.");
    if (gPhone.trim() && !gName.trim()) return toast.error("Enter the guarantor's name.");
    if (!due || new Date(due) <= new Date(start)) return toast.error("Return time must be after the start.");
    if (!(Number(amount) >= 0) || !amount.trim()) return toast.error("Enter the rent amount.");
    for (const [v, l] of [[rate, "Rate"], [deposit, "Deposit"], [advance, "Paid now"]]) {
      if (v.trim() && !(Number(v) >= 0)) return toast.error(`${l} is not a valid amount.`);
    }
    onSubmit(
      {
        listingId,
        vehicleType,
        brand: text(brand),
        model: text(model),
        cc: cc.trim() ? Number(cc) : null,
        modelYear: modelYearOf(year),
        plateNo: plate.trim(),
        color: text(color),
        startKm: startKm.trim() ? Number(startKm) : null,
        vehicleNote: text(vehicleNote),
        customerName: name.trim(),
        customerPhone: phoneDigits(phone),
        customerAddress: text(address),
        licenseNo: text(license),
        customerIdNo: text(idNo),
        guarantorName: text(gName),
        guarantorPhone: gPhone.trim() ? phoneDigits(gPhone) : null,
        guarantorAddress: text(gAddress),
        guarantorRelation: text(gRelation),
        guarantorIdNo: text(gIdNo),
        startAt: apiDateTime(start),
        dueAt: apiDateTime(due),
        rateUnit: unit,
        rate: money(rate),
        quantity: qty,
        amount: money(amount),
        deposit: money(deposit) ?? 0,
        ...(rental ? {} : { advance: money(advance), method }),
        note: text(note),
      },
      docs,
    );
  };

  const input = "form-control py-2!";

  return (
    <form onSubmit={submit} className="space-y-5">
      <Section step={1} title="Vehicle">
        {listings.length > 0 && (
          <>
            <p className="mb-2 text-xs text-gray-500">From your price list</p>
            <div className="mb-3 flex flex-wrap gap-2">
              {listings.map((l) => (
                <Chip key={l.id} on={l.id === listingId} onClick={() => pickListing(l)}>
                  {l.title}
                  {l.units > 1 ? ` · ${l.available} free` : ""}
                </Chip>
              ))}
            </div>
          </>
        )}
        <div className="flex flex-wrap gap-2">
          {Object.entries(RENTAL_VEHICLE_LABEL).map(([v, l]) => (
            <Chip key={v} on={vehicleType === v} onClick={() => setVehicleType(v)}>
              {l}
            </Chip>
          ))}
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-4">
          <Field label="Vehicle number *">
            <input className={`${input} uppercase`} placeholder="BA 12 PA 3456" value={plate} onChange={(e) => setPlate(e.target.value)} />
          </Field>
          <Field label="Brand">
            <input className={input} placeholder="Bajaj" value={brand} onChange={(e) => setBrand(e.target.value)} />
          </Field>
          <Field label="Type">
            <input className={input} placeholder="Pulsar" value={model} onChange={(e) => setModel(e.target.value)} />
          </Field>
          <Field label="cc">
            <input className={input} inputMode="numeric" placeholder="220" value={cc} onChange={(e) => setCc(e.target.value)} />
          </Field>
          <Field label="Model (year)">
            <input className={input} inputMode="numeric" placeholder="2022" value={year} onChange={(e) => setYear(e.target.value)} />
          </Field>
          <Field label="Colour">
            <input className={input} value={color} onChange={(e) => setColor(e.target.value)} />
          </Field>
          <Field label="Km now (meter)">
            <input className={input} inputMode="numeric" value={startKm} onChange={(e) => setStartKm(e.target.value)} />
          </Field>
          <div>
            <Field label="Condition">
              <input className={input} placeholder="Fuel, scratches, helmet given…" value={vehicleNote} onChange={(e) => setVehicleNote(e.target.value)} />
            </Field>
          </div>
        </div>
      </Section>

      <Section step={2} title="Customer">
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Mobile number *">
            <input className={input} inputMode="tel" placeholder="98XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Field label="Full name *">
            <input className={input} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Address">
            <input className={input} value={address} onChange={(e) => setAddress(e.target.value)} />
          </Field>
          <Field label="Licence no.">
            <input className={input} value={license} onChange={(e) => setLicense(e.target.value)} />
          </Field>
          <Field label="Citizenship no.">
            <input className={input} value={idNo} onChange={(e) => setIdNo(e.target.value)} />
          </Field>
        </div>
        {lookup?.found && (
          <div
            className={`mt-3 rounded-xl p-3 text-sm font-semibold ${
              lookup.overdueNow > 0 ? "bg-red-50 text-red-700" : lookup.lateReturns > 0 ? "bg-amber-50 text-amber-800" : "bg-green-50 text-green-700"
            }`}
          >
            {[
              `${lookup.rentals} earlier rental${lookup.rentals === 1 ? "" : "s"} here`,
              lookup.lateReturns > 0 && `came back late ${lookup.lateReturns}×`,
              lookup.outNow > 0 && `has ${lookup.outNow} out now`,
              lookup.overdueNow > 0 && `${lookup.overdueNow} LATE now`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </div>
        )}
      </Section>

      <Section step={3} title="Guarantor (takes the risk)" hint="The person who answers for the vehicle if the customer does not bring it back.">
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Name">
            <input className={input} value={gName} onChange={(e) => setGName(e.target.value)} />
          </Field>
          <Field label="Mobile">
            <input className={input} inputMode="tel" value={gPhone} onChange={(e) => setGPhone(e.target.value)} />
          </Field>
          <Field label="Relation">
            <input className={input} placeholder="Brother, friend…" value={gRelation} onChange={(e) => setGRelation(e.target.value)} />
          </Field>
          <Field label="Citizenship no.">
            <input className={input} value={gIdNo} onChange={(e) => setGIdNo(e.target.value)} />
          </Field>
          <div className="md:col-span-2">
            <Field label="Address">
              <input className={input} value={gAddress} onChange={(e) => setGAddress(e.target.value)} />
            </Field>
          </div>
        </div>
      </Section>

      <Section step={4} title="Time & money">
        <div className="flex flex-wrap items-center gap-2">
          {RATE_UNITS.map((u) => (
            <Chip key={u} on={unit === u} onClick={() => pickUnit(u)}>
              Per {RATE_UNIT_LABEL[u as keyof typeof RATE_UNIT_LABEL].toLowerCase()}
            </Chip>
          ))}
          <span className="ml-4 text-sm font-semibold">How many {RATE_UNIT_PLURAL[unit as keyof typeof RATE_UNIT_PLURAL]}</span>
          <button type="button" className="rounded-full bg-gray-100 p-2 cursor-pointer" onClick={() => { setQty((q) => Math.max(1, q - 1)); setDueTyped(false); }}>
            <FaMinus />
          </button>
          <b className="w-8 text-center text-lg">{qty}</b>
          <button type="button" className="rounded-full bg-gray-100 p-2 cursor-pointer" onClick={() => { setQty((q) => q + 1); setDueTyped(false); }}>
            <FaPlus />
          </button>
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-4">
          <Field label="Starts">
            <input className={input} type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="Comes back *">
            <input
              className={`${input} font-bold`}
              type="datetime-local"
              value={due}
              onChange={(e) => {
                setDue(e.target.value);
                setDueTyped(true);
              }}
            />
          </Field>
          <Field label={`Rate per ${RATE_UNIT_LABEL[unit as keyof typeof RATE_UNIT_LABEL].toLowerCase()} (Rs)`}>
            <input className={input} inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
          </Field>
          <Field label="Rent total (Rs) *">
            <input
              className={input}
              inputMode="decimal"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setAmountTyped(true);
              }}
            />
          </Field>
          <Field label="Deposit held (Rs)">
            <input className={input} inputMode="decimal" value={deposit} onChange={(e) => setDeposit(e.target.value)} />
          </Field>
          {!rental && (
            <Field label="Paid now (Rs)">
              <input className={input} inputMode="decimal" value={advance} onChange={(e) => setAdvance(e.target.value)} />
            </Field>
          )}
          <div className="md:col-span-2">
            <Field label="Note">
              <input className={input} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
          </div>
        </div>
        {!rental && Number(advance) > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {PAY_METHODS.map((m) => (
              <Chip key={m} on={method === m} onClick={() => setMethod(m)}>
                {PAY_METHOD_LABEL[m as keyof typeof PAY_METHOD_LABEL]}
              </Chip>
            ))}
          </div>
        )}
      </Section>

      {!rental && (
        <Section step={5} title="Photos of documents">
          <div className="flex flex-wrap gap-2">
            {["CUSTOMER_LICENSE", "CUSTOMER_ID", "GUARANTOR_ID", "VEHICLE"].map((k) => {
              const has = docs.some((d) => d.kind === k);
              return (
                <label key={k} className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold cursor-pointer ${has ? "bg-green-50 text-green-700" : "bg-gray-100 text-[#0A3D6E]"}`}>
                  {has ? <FaCheckCircle /> : <FaCamera />}
                  {DOC_KIND_LABEL[k as keyof typeof DOC_KIND_LABEL]}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      if (f.size > 8 * 1024 * 1024) return toast.error("Photo must be less than 8 MB.");
                      setDocs((ds) => [...ds.filter((d) => d.kind !== k), { kind: k, file: f }]);
                    }}
                  />
                </label>
              );
            })}
          </div>
        </Section>
      )}

      <div className="flex justify-end">
        <button type="submit" disabled={busy} className="btn btn-primary px-8 py-2.5 disabled:opacity-60">
          {busy ? "Saving…" : rental ? "Save changes" : `Rent out${Number(amount) > 0 ? ` · ${formatRs(paisaOf(Number(amount)))}` : ""}`}
        </button>
      </div>
    </form>
  );
}
