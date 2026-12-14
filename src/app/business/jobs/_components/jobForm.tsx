"use client";

import { apiErrorMessage } from "@/api/config";
import { apiDateTime, lookupCustomer, POWERTRAIN_LABEL, VEHICLE_LABEL } from "@/api/garageJobs";
import { getCatalogue, searchParts } from "@/api/serviceBills";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import toast from "react-hot-toast";
import { FaTimes } from "react-icons/fa";
import type { Part } from "@/app/business/orders/_components/billUi";
import type { Job } from "./jobUi";

type Vehicle = {
  powertrain?: string | null;
  vehicleType?: string | null;
  plateNo?: string | null;
  brand?: string | null;
  model?: string | null;
  color?: string | null;
  odometerKm?: number | null;
};

type Lookup = {
  found: boolean;
  onGigfine: boolean;
  customerName?: string | null;
  customerPhone?: string | null;
  customerAddress?: string | null;
  vehicles?: Vehicle[];
};

type TaskDraft = { key: number; partId: number | null; name: string; kind: "PART" | "SERVICE"; unit: string; estimate: string };

let taskKey = 0;

// "2026-12-13T17:30:00" -> value of <input type="datetime-local">
const toLocalInput = (iso?: string | null) => (iso ? iso.slice(0, 16) : "");

const text = (s: string) => (s.trim() ? s.trim() : null);

const phoneDigits = (s: string) => {
  const d = s.replace(/\D/g, "");
  return d.startsWith("977") && d.length === 13 ? d.slice(3) : d;
};

// New job (with first work items) or edit of the card's details
export function JobForm({ job, busy, onSubmit }: { job?: Job; busy: boolean; onSubmit: (body: Record<string, unknown>) => void }) {
  const [phone, setPhone] = useState(job?.customerPhone ?? "");
  const [name, setName] = useState(job?.customerName ?? "");
  const [address, setAddress] = useState(job?.customerAddress ?? "");
  const [powertrain, setPowertrain] = useState(job?.powertrain ?? "ENGINE");
  const [vehicleType, setVehicleType] = useState(job?.vehicleType ?? "BIKE");
  const [plate, setPlate] = useState(job?.plateNo ?? "");
  const [brand, setBrand] = useState(job?.brand ?? "");
  const [model, setModel] = useState(job?.model ?? "");
  const [color, setColor] = useState(job?.color ?? "");
  const [km, setKm] = useState(job?.odometerKm != null ? String(job.odometerKm) : "");
  const [issues, setIssues] = useState(job?.reportedIssues ?? "");
  const [inspection, setInspection] = useState(job?.inspectionNotes ?? "");
  const [mechanic, setMechanic] = useState(job?.mechanicName ?? "");
  const [promised, setPromised] = useState(toLocalInput(job?.promisedAt));
  const [tasks, setTasks] = useState<TaskDraft[]>([]);
  // the last lookup and the number it was for (shown only while the field still has that number)
  const [found, setFound] = useState<{ phone: string; lookup: Lookup } | null>(null);
  const lookup = found && found.phone === phoneDigits(phone) ? found.lookup : null;
  const [parts, setParts] = useState<Part[] | null>(null);
  const [taskQuery, setTaskQuery] = useState("");

  // A phone seen before fills the name, address and the last vehicle (new job only)
  useEffect(() => {
    if (job) return;
    const d = phoneDigits(phone);
    if (!/^9[78]\d{8}$/.test(d)) return;
    let live = true;
    lookupCustomer(d)
      .then((l: Lookup) => {
        if (!live) return;
        setFound({ phone: d, lookup: l });
        if (l.found) {
          setName((v) => v || l.customerName || "");
          setAddress((v) => v || l.customerAddress || "");
        }
      })
      .catch(() => setFound(null));
    return () => {
      live = false;
    };
  }, [phone, job]);

  useEffect(() => {
    if (job) return;
    getCatalogue()
      .then((c: { parts?: Part[] }) => setParts(c.parts ?? []))
      .catch(() => setParts([]));
  }, [job]);

  const results = useMemo<Part[]>(
    () => (parts && taskQuery.trim() ? searchParts(parts, taskQuery, vehicleType, 8) : []),
    [parts, taskQuery, vehicleType],
  );

  const pickVehicle = (v: Vehicle) => {
    if (v.powertrain) setPowertrain(v.powertrain);
    if (v.vehicleType) setVehicleType(v.vehicleType);
    setPlate(v.plateNo ?? "");
    setBrand(v.brand ?? "");
    setModel(v.model ?? "");
    setColor(v.color ?? "");
    setKm(v.odometerKm != null ? String(v.odometerKm) : "");
  };

  const addTask = (t: Omit<TaskDraft, "key" | "estimate">) => {
    setTasks((ts) => [...ts, { ...t, key: ++taskKey, estimate: "" }]);
    setTaskQuery("");
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const d = phoneDigits(phone);
    if (!/^9[78]\d{8}$/.test(d)) {
      toast.error("Enter the owner's mobile number (98XXXXXXXX).");
      return;
    }
    const kmNum = km.trim() ? Number(km) : null;
    if (kmNum != null && (!Number.isInteger(kmNum) || kmNum < 0)) {
      toast.error("Km must be a whole number.");
      return;
    }
    for (const t of tasks) {
      if (t.estimate.trim() && !(Number(t.estimate) >= 0)) {
        toast.error(`Check the estimate of "${t.name}".`);
        return;
      }
    }
    onSubmit({
      customerName: text(name),
      customerPhone: d,
      customerAddress: text(address),
      powertrain,
      vehicleType,
      plateNo: text(plate),
      brand: text(brand),
      model: text(model),
      color: text(color),
      odometerKm: kmNum,
      reportedIssues: text(issues),
      inspectionNotes: text(inspection),
      mechanicName: text(mechanic),
      promisedAt: apiDateTime(promised || null),
      ...(job
        ? {}
        : {
            tasks: tasks.map((t) => ({
              partId: t.partId,
              name: t.name,
              kind: t.kind,
              unit: t.unit,
              estimate: t.estimate.trim() ? Number(t.estimate) : null,
            })),
          }),
    });
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <Section step={1} title="Owner">
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Mobile number *">
            <input className="form-control py-2!" inputMode="tel" placeholder="98XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Field label="Name">
            <input className="form-control py-2!" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Address">
            <input className="form-control py-2!" value={address} onChange={(e) => setAddress(e.target.value)} />
          </Field>
        </div>
        {lookup && (
          <div className="mt-3 rounded-xl bg-secondary/5 p-3 text-sm">
            {lookup.onGigfine ? (
              <b className="text-green-700">On GIGFINE: the owner gets every update in the app.</b>
            ) : (
              <span className="text-gray-600">Not on GIGFINE yet: share the tracking link after saving.</span>
            )}
            {(lookup.vehicles?.length ?? 0) > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                <span className="text-gray-500">Vehicles before:</span>
                {lookup.vehicles!.map((v, i) => (
                  <button key={i} type="button" className="rounded-full bg-white px-3 py-0.5 font-semibold shadow cursor-pointer" onClick={() => pickVehicle(v)}>
                    {[v.plateNo, v.brand, v.model].filter(Boolean).join(" ") || VEHICLE_LABEL[v.vehicleType as keyof typeof VEHICLE_LABEL]}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </Section>

      <Section step={2} title="Vehicle">
        <div className="flex flex-wrap gap-2">
          {Object.entries(POWERTRAIN_LABEL).map(([v, l]) => (
            <Chip key={v} on={powertrain === v} onClick={() => setPowertrain(v)}>
              {l as string}
            </Chip>
          ))}
          <span className="mx-1 w-px bg-gray-200" />
          {["BIKE", "SCOOTER", "CAR"].map((v) => (
            <Chip key={v} on={vehicleType === v} onClick={() => setVehicleType(v)}>
              {VEHICLE_LABEL[v as keyof typeof VEHICLE_LABEL]}
            </Chip>
          ))}
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <Field label="Number plate">
            <input className="form-control py-2! uppercase" placeholder="BA 2 PA 1234" value={plate} onChange={(e) => setPlate(e.target.value)} />
          </Field>
          <Field label="Brand">
            <input className="form-control py-2!" placeholder="Honda" value={brand} onChange={(e) => setBrand(e.target.value)} />
          </Field>
          <Field label="Model">
            <input className="form-control py-2!" placeholder="Shine" value={model} onChange={(e) => setModel(e.target.value)} />
          </Field>
          <Field label="Colour">
            <input className="form-control py-2!" value={color} onChange={(e) => setColor(e.target.value)} />
          </Field>
          <Field label="Km reading">
            <input className="form-control py-2!" inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value)} />
          </Field>
        </div>
      </Section>

      <Section step={3} title="Diagnosis">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Problems the owner told">
            <textarea className="form-control py-2! min-h-24" placeholder="Brake noise, starts late…" value={issues} onChange={(e) => setIssues(e.target.value)} />
          </Field>
          <Field label="Mechanic's inspection">
            <textarea className="form-control py-2! min-h-24" value={inspection} onChange={(e) => setInspection(e.target.value)} />
          </Field>
          <Field label="Mechanic">
            <input className="form-control py-2!" placeholder="Name of the mechanic on it" value={mechanic} onChange={(e) => setMechanic(e.target.value)} />
          </Field>
          <Field label="Ready by">
            <input className="form-control py-2!" type="datetime-local" value={promised} onChange={(e) => setPromised(e.target.value)} />
          </Field>
        </div>
      </Section>

      {!job && (
        <Section step={4} title="Work to do">
          <p className="-mt-1 mb-3 text-sm text-gray-500">The owner sees each item and its tick. You can add more later.</p>
          {tasks.length > 0 && (
            <div className="mb-3 space-y-2">
              {tasks.map((t) => (
                <div key={t.key} className="flex items-center gap-2 rounded-xl bg-gray-50 px-3 py-2">
                  <span className="flex-1 font-semibold">{t.name}</span>
                  <input
                    className="form-control w-36! py-1!"
                    placeholder="Estimate Rs"
                    inputMode="decimal"
                    value={t.estimate}
                    onChange={(e) => setTasks((ts) => ts.map((x) => (x.key === t.key ? { ...x, estimate: e.target.value } : x)))}
                  />
                  <button type="button" className="p-1 text-gray-400 hover:text-red-600 cursor-pointer" onClick={() => setTasks((ts) => ts.filter((x) => x.key !== t.key))}>
                    <FaTimes />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="relative">
            <input
              className="form-control py-2!"
              placeholder="Type a part or service (brake shoe, servicing…)"
              value={taskQuery}
              onChange={(e) => setTaskQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (taskQuery.trim()) addTask({ partId: null, name: taskQuery.trim(), kind: "SERVICE", unit: "job" });
                }
              }}
            />
            {taskQuery.trim() && (
              <div className="absolute z-10 mt-1 max-h-64 w-full overflow-y-auto rounded-xl bg-white shadow-lg">
                {results.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="block w-full px-4 py-2 text-left hover:bg-gray-50 cursor-pointer"
                    onClick={() => addTask({ partId: p.id, name: p.name, kind: p.kind === "PART" ? "PART" : "SERVICE", unit: p.unit })}
                  >
                    {p.name} <span className="text-xs text-gray-400">{p.kind === "PART" ? "part" : "service"}</span>
                  </button>
                ))}
                <button
                  type="button"
                  className="block w-full px-4 py-2 text-left font-semibold text-secondary hover:bg-gray-50 cursor-pointer"
                  onClick={() => addTask({ partId: null, name: taskQuery.trim(), kind: "SERVICE", unit: "job" })}
                >
                  + Add “{taskQuery.trim()}”
                </button>
              </div>
            )}
          </div>
        </Section>
      )}

      <div className="flex justify-end">
        <button type="submit" disabled={busy} className="btn btn-primary px-8 py-2.5 disabled:opacity-60">
          {busy ? "Saving…" : job ? "Save changes" : "Open job card"}
        </button>
      </div>
    </form>
  );
}

function Section({ step, title, children }: { step: number; title: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-md">
      <h3 className="mb-3 flex items-center gap-2 text-base font-extrabold text-[#0A3D6E]">
        <span className="flex size-6 items-center justify-center rounded-full bg-secondary text-xs text-white">{step}</span>
        {title}
      </h3>
      {children}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-semibold text-gray-600">{label}</span>
      {children}
    </label>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-4 py-1.5 text-sm font-semibold cursor-pointer ${on ? "bg-secondary text-white" : "bg-gray-100 text-[#0A3D6E]"}`}
    >
      {children}
    </button>
  );
}

export const jobFormError = (err: unknown) => apiErrorMessage(err, "Could not save the job");
