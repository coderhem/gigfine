"use client";

import { apiErrorMessage } from "@/api/config";
import { formatRs, paisaOf } from "@/api/serviceBills";
import { deleteListing, getMyListings, modelYearOf, RENTAL_VEHICLE_LABEL, saveListing, YEAR_ERROR } from "@/api/vehicleRentals";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FaArrowLeft, FaPlus } from "react-icons/fa";
import { gradient, rentalsOn, useOrderBusiness } from "../../orders/_components/orderUi";
import { Chip, Field, Prices, type Listing } from "../_components/rentalUi";
import { Modal } from "../_components/returnModal";

// Garage: the rental price list everyone sees (app: Garage tab → "Rent a bike or car", with the
// garage's map link). One row per type (API field `model`, e.g. Pulsar) + model year (2022) with price per hour / day / week / month.
export default function RentalPrices() {
  const { user, business, loading } = useOrderBusiness();
  const on = rentalsOn(business);
  const [list, setList] = useState<Listing[] | null>(null);
  const [editing, setEditing] = useState<Listing | "new" | null>(null);

  const load = useCallback(() => {
    getMyListings()
      .then(setList)
      .catch((err) => toast.error(apiErrorMessage(err, "Failed to load the price list")));
  }, []);

  useEffect(() => {
    if (on) load();
  }, [on, load]);

  if (loading || !user) return <LoadingSvg className="absolute left-1/2 top-1/2 -translate-1/2 size-20" />;
  if (!on) return <p className="py-16 text-center text-gray-500">Vehicle rentals are not turned on for your business. Ask GIGFINE to turn them on.</p>;

  return (
    <section className="pb-12">
      <div className={`${gradient} pt-8 pb-10 rounded-b-[2rem] shadow-lg`}>
        <div className="container">
          <Link href="/business/rentals" className="mb-3 inline-flex items-center gap-2 text-sm text-white/80 hover:text-white">
            <FaArrowLeft /> Rentals
          </Link>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="h3 mb-0 text-white">Rental price list</h2>
              <p className="mb-0 text-sm text-white/80">Everyone on GIGFINE sees these prices with your location and a Google Maps link.</p>
            </div>
            <button className="btn btn-primary py-2 flex items-center gap-2 cursor-pointer" onClick={() => setEditing("new")}>
              <FaPlus /> Add vehicle
            </button>
          </div>
        </div>
      </div>
      <div className="container mt-6">
        {list === null ? (
          <div className="flex justify-center py-10">
            <LoadingSvg className="size-14" />
          </div>
        ) : list.length === 0 ? (
          <div className="rounded-2xl bg-white p-10 text-center text-gray-500 shadow-md">No vehicles yet. Click Add vehicle.</div>
        ) : (
          Object.keys(RENTAL_VEHICLE_LABEL)
            .filter((t) => list.some((l) => l.vehicleType === t))
            .map((t) => (
              <div key={t} className="mb-6">
                <h3 className="mb-3 text-base font-extrabold text-[#0A3D6E]">{RENTAL_VEHICLE_LABEL[t as keyof typeof RENTAL_VEHICLE_LABEL]}</h3>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {list
                    .filter((l) => l.vehicleType === t)
                    .map((l) => (
                      <div key={l.id} className="rounded-2xl bg-white p-5 shadow-md">
                        <div className="mb-2 flex items-start justify-between gap-2">
                          <b className="text-lg">{l.title}</b>
                          {!l.active && <span className="rounded-full bg-gray-100 px-3 py-0.5 text-xs font-bold text-gray-500">Hidden</span>}
                        </div>
                        <Prices listing={l} />
                        <p className="mb-0 mt-2 text-sm text-gray-500">
                          {l.available} of {l.units} free now
                          {l.deposit ? ` · deposit ${formatRs(paisaOf(l.deposit))}` : ""}
                          {l.note ? ` · ${l.note}` : ""}
                        </p>
                        <div className="mt-3 flex gap-3 text-sm font-semibold">
                          <button className="text-secondary cursor-pointer" onClick={() => setEditing(l)}>
                            Edit
                          </button>
                          <button
                            className="text-red-700 cursor-pointer"
                            onClick={async () => {
                              if (!confirm(`Delete ${l.title}? Old rentals keep their details.`)) return;
                              try {
                                await deleteListing(l.id);
                                load();
                              } catch (err) {
                                toast.error(apiErrorMessage(err, "Could not delete"));
                              }
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            ))
        )}
      </div>
      {editing && (
        <ListingModal
          listing={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </section>
  );
}

function ListingModal({ listing, onClose, onSaved }: { listing?: Listing; onClose: () => void; onSaved: () => void }) {
  const s = (n?: number | null) => (n == null ? "" : String(n));
  const [type, setType] = useState(listing?.vehicleType ?? "BIKE");
  const [brand, setBrand] = useState(listing?.brand ?? "");
  const [model, setModel] = useState(listing?.model ?? "");
  const [cc, setCc] = useState(s(listing?.cc));
  const [year, setYear] = useState(s(listing?.modelYear));
  const [hour, setHour] = useState(s(listing?.perHour));
  const [day, setDay] = useState(s(listing?.perDay));
  const [week, setWeek] = useState(s(listing?.perWeek));
  const [month, setMonth] = useState(s(listing?.perMonth));
  const [deposit, setDeposit] = useState(s(listing?.deposit));
  const [units, setUnits] = useState(s(listing?.units ?? 1));
  const [note, setNote] = useState(listing?.note ?? "");
  const [active, setActive] = useState(listing?.active ?? true);
  const [busy, setBusy] = useState(false);

  const num = (v: string) => (v.trim() ? Number(v) : null);
  const save = async () => {
    if (!model.trim()) return toast.error("Enter the type (e.g. Pulsar).");
    if (year.trim() && modelYearOf(year) == null) return toast.error(YEAR_ERROR());
    if (![hour, day, week, month].some((v) => Number(v) > 0)) return toast.error("Give at least one price.");
    for (const v of [hour, day, week, month, deposit]) if (v.trim() && !(Number(v) >= 0)) return toast.error("Check the prices.");
    setBusy(true);
    try {
      await saveListing(listing?.id, {
        vehicleType: type,
        brand: brand.trim() || null,
        model: model.trim(),
        cc: num(cc),
        modelYear: modelYearOf(year),
        perHour: num(hour),
        perDay: num(day),
        perWeek: num(week),
        perMonth: num(month),
        deposit: num(deposit),
        units: num(units) ?? 1,
        note: note.trim() || null,
        active,
      });
      toast.success("Saved");
      onSaved();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not save"));
      setBusy(false);
    }
  };

  const input = "form-control py-2!";
  return (
    <Modal title={listing ? `Change ${listing.title}` : "Add a vehicle"} onClose={onClose}>
      <div className="mb-3 flex flex-wrap gap-2">
        {Object.entries(RENTAL_VEHICLE_LABEL).map(([v, l]) => (
          <Chip key={v} on={type === v} onClick={() => setType(v)}>
            {l}
          </Chip>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="Brand">
          <input className={input} placeholder="Bajaj" value={brand} onChange={(e) => setBrand(e.target.value)} />
        </Field>
        <Field label="Type *">
          <input className={input} placeholder="Pulsar" value={model} onChange={(e) => setModel(e.target.value)} />
        </Field>
        <Field label="cc">
          <input className={input} inputMode="numeric" placeholder="220" value={cc} onChange={(e) => setCc(e.target.value)} />
        </Field>
        <Field label="Model (year)">
          <input className={input} inputMode="numeric" placeholder="2022" value={year} onChange={(e) => setYear(e.target.value)} />
        </Field>
      </div>
      <p className="mt-4 mb-2 text-sm font-bold">Prices (Rs) — fill the ones you offer</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Per hour">
          <input className={input} inputMode="decimal" value={hour} onChange={(e) => setHour(e.target.value)} />
        </Field>
        <Field label="Per day">
          <input className={input} inputMode="decimal" value={day} onChange={(e) => setDay(e.target.value)} />
        </Field>
        <Field label="Per week">
          <input className={input} inputMode="decimal" value={week} onChange={(e) => setWeek(e.target.value)} />
        </Field>
        <Field label="Per month">
          <input className={input} inputMode="decimal" value={month} onChange={(e) => setMonth(e.target.value)} />
        </Field>
        <Field label="Deposit (Rs)">
          <input className={input} inputMode="decimal" value={deposit} onChange={(e) => setDeposit(e.target.value)} />
        </Field>
        <Field label="How many you have">
          <input className={input} inputMode="numeric" value={units} onChange={(e) => setUnits(e.target.value)} />
        </Field>
      </div>
      <div className="mt-3">
        <Field label="Note">
          <input className={input} placeholder="Helmet included, licence needed…" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Show to the public
      </label>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn py-2 cursor-pointer" onClick={onClose}>
          Cancel
        </button>
        <button className="btn btn-primary py-2 disabled:opacity-60" disabled={busy} onClick={save}>
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
    </Modal>
  );
}
