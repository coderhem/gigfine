"use client";

import { useEffect, useState, type ReactNode } from "react";
import { formatRs, paisaOf } from "@/api/serviceBills";
import {
  JOB_STATUS_BADGE,
  JOB_STATUS_COLOR,
  JOB_STATUS_LABEL,
  photoBlobUrl,
  vehicleLine,
} from "@/api/garageJobs";
import { Badge } from "@/app/business/orders/_components/orderUi";
import type { Bill } from "@/app/business/orders/_components/billUi";

// Garage job cards on the business site (same as the app's jobs module)

export type JobTask = {
  id: number;
  partId?: number | null;
  name: string;
  kind: "PART" | "SERVICE";
  quantity?: number | null;
  unit?: string | null;
  estimate?: number | null; // rupees
  note?: string | null;
  done: boolean;
  doneAt?: string | null;
};

export type JobUpdate = {
  id: number;
  type: "CREATED" | "STATUS" | "NOTE" | "PHOTO" | "TASK_ADDED" | "TASK_DONE" | "PROMISE" | "BILL";
  status?: string | null;
  text?: string | null;
  photo?: string | null;
  createdAt: string;
};

export type Job = {
  id: number;
  jobNo: string;
  view: "GARAGE" | "OWNER" | "ADMIN";
  garage: { businessId: number; name: string; phone?: string; businessLocation?: string; latitude?: number; longitude?: number };
  status: string;
  customerName?: string | null;
  customerPhone: string;
  customerAddress?: string | null;
  customerOnGigfine: boolean;
  powertrain?: string | null;
  vehicleType?: string | null;
  plateNo?: string | null;
  brand?: string | null;
  model?: string | null;
  color?: string | null;
  odometerKm?: number | null;
  reportedIssues?: string | null;
  inspectionNotes?: string | null;
  mechanicName?: string | null;
  promisedAt?: string | null;
  tasksTotal: number;
  tasksDone: number;
  progress: number;
  estimateTotal?: number | null;
  tasks: JobTask[];
  updates?: JobUpdate[];
  bill?: (Bill & { jobId?: number; jobNo?: string }) | null;
  garageStars?: number | null;
  garageComment?: string | null;
  mechanicStars?: number | null;
  canRate: boolean;
  trackUrl?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  readyAt?: string | null;
  closedAt?: string | null;
};

export const customerLabel = (j: Job) => j.customerName || j.customerPhone;

// "Today 5:30 PM", "Tomorrow 10:00 AM", "Mon 15 Dec, 2:00 PM"
export function readyBy(iso: string) {
  const t = new Date(iso);
  const day = new Date(t.getFullYear(), t.getMonth(), t.getDate());
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((day.getTime() - today.getTime()) / 86400000);
  const clock = t.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (diff === 0) return `Today ${clock}`;
  if (diff === 1) return `Tomorrow ${clock}`;
  if (diff === -1) return `Yesterday ${clock}`;
  return `${t.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })}, ${clock}`;
}

export function StatusBadge({ status }: { status: string }) {
  return (
    <Badge className={JOB_STATUS_BADGE[status as keyof typeof JOB_STATUS_BADGE] ?? "bg-gray-100 text-gray-600"}>
      {JOB_STATUS_LABEL[status as keyof typeof JOB_STATUS_LABEL] ?? status}
    </Badge>
  );
}

export function Progress({ job, light = false }: { job: Job; light?: boolean }) {
  const color = JOB_STATUS_COLOR[job.status as keyof typeof JOB_STATUS_COLOR] ?? "#0C589C";
  return (
    <div className="flex items-center gap-3">
      <div className={`h-2 flex-1 overflow-hidden rounded-full ${light ? "bg-white/25" : "bg-gray-100"}`}>
        <div className="h-full rounded-full transition-all" style={{ width: `${job.progress}%`, background: light ? "#fff" : color }} />
      </div>
      <span className={`text-xs font-bold ${light ? "text-white" : "text-gray-500"}`}>
        {job.tasksTotal > 0 ? `${job.tasksDone}/${job.tasksTotal} done · ` : ""}
        {job.progress}%
      </span>
    </div>
  );
}

const STEPS = ["RECEIVED", "INSPECTING", "IN_PROGRESS", "READY", "DELIVERED"];

export function Stepper({ status }: { status: string }) {
  if (status === "CANCELLED") return <StatusBadge status="CANCELLED" />;
  const at = STEPS.indexOf(status === "WAITING_PARTS" ? "IN_PROGRESS" : status);
  return (
    <div className="flex items-start">
      {STEPS.map((s, i) => (
        <div key={s} className="flex flex-1 flex-col items-center text-center">
          <div className="flex w-full items-center">
            <div className={`h-0.5 flex-1 ${i === 0 ? "invisible" : i <= at ? "bg-secondary" : "bg-gray-200"}`} />
            <div
              className={`flex size-7 items-center justify-center rounded-full text-xs font-bold ${
                i <= at ? "text-white" : "bg-gray-200 text-gray-500"
              }`}
              style={i <= at ? { background: JOB_STATUS_COLOR[s as keyof typeof JOB_STATUS_COLOR] } : undefined}
            >
              {i < at ? "✓" : i + 1}
            </div>
            <div className={`h-0.5 flex-1 ${i === STEPS.length - 1 ? "invisible" : i < at ? "bg-secondary" : "bg-gray-200"}`} />
          </div>
          <div className={`mt-1 text-[11px] ${i === at ? "font-extrabold text-[#0A3D6E]" : "text-gray-500"}`}>
            {i === 2 && status === "WAITING_PARTS" ? "Waiting parts" : JOB_STATUS_LABEL[s as keyof typeof JOB_STATUS_LABEL]}
          </div>
        </div>
      ))}
    </div>
  );
}

export function JobCard({ job, ownerView = false }: { job: Job; ownerView?: boolean }) {
  const color = JOB_STATUS_COLOR[job.status as keyof typeof JOB_STATUS_COLOR] ?? "#0C589C";
  const late = job.promisedAt && job.status !== "READY" && job.status !== "DELIVERED" && new Date(job.promisedAt) < new Date();
  return (
    <div className="group flex h-full overflow-hidden rounded-2xl bg-white shadow-md transition-shadow hover:shadow-xl">
      <span className="w-1.5" style={{ background: color }} />
      <div className="flex-1 p-4">
        <div className="flex items-start gap-2">
          <span className="font-extrabold text-[#0A3D6E]">{job.jobNo}</span>
          <span className="flex-1 truncate font-bold group-hover:text-primary">{vehicleLine(job)}</span>
          <StatusBadge status={job.status} />
        </div>
        <div className="mt-1 truncate text-sm text-gray-500">
          {ownerView ? job.garage.name : [customerLabel(job), job.customerOnGigfine ? "on GIGFINE" : null].filter(Boolean).join(" · ")}
        </div>
        {job.status !== "DELIVERED" && job.status !== "CANCELLED" && (
          <div className="mt-3">
            <Progress job={job} />
          </div>
        )}
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {job.promisedAt && job.status !== "READY" && job.status !== "DELIVERED" && job.status !== "CANCELLED" && (
            <span className={late ? "font-bold text-red-700" : "text-gray-500"}>Ready by {readyBy(job.promisedAt)}</span>
          )}
          {job.bill && (
            <span className={job.bill.riderCollectedAt ? "font-semibold text-green-700" : "text-gray-500"}>
              Bill {formatRs(paisaOf(job.bill.total))}
              {job.bill.status === "DRAFT" ? " · draft" : job.bill.riderCollectedAt ? " · paid" : ""}
            </span>
          )}
          <span className="ml-auto text-gray-400">{new Date(job.createdAt).toLocaleDateString()}</span>
        </div>
      </div>
    </div>
  );
}

// A private timeline photo (fetched with the token)
export function JobPhoto({ file }: { file: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let url: string | null = null;
    photoBlobUrl(file)
      .then((u: string) => {
        url = u;
        setSrc(u);
      })
      .catch(() => setFailed(true));
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);
  if (failed) return <div className="mt-2 rounded-xl bg-gray-100 p-4 text-center text-xs text-gray-500">Photo not available</div>;
  if (!src) return <div className="mt-2 h-40 animate-pulse rounded-xl bg-gray-100" />;
  return (
    <a href={src} target="_blank" rel="noreferrer">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="Job photo" className="mt-2 max-h-72 rounded-xl object-cover" />
    </a>
  );
}

const UPDATE_TITLE: Record<string, string> = {
  CREATED: "Job opened",
  NOTE: "Note from the garage",
  PHOTO: "Photo",
  TASK_ADDED: "New work added",
  TASK_DONE: "Done",
  PROMISE: "Ready time",
  BILL: "Bill",
};

export function Timeline({ updates }: { updates: JobUpdate[] }) {
  return (
    <ol className="relative space-y-4 border-l-2 border-gray-200 pl-5">
      {updates.map((u) => (
        <li key={u.id} className="relative">
          <span
            className="absolute -left-[27px] top-1 size-3 rounded-full ring-4 ring-white"
            style={{ background: u.type === "STATUS" ? JOB_STATUS_COLOR[u.status as keyof typeof JOB_STATUS_COLOR] : "#0A3D6E" }}
          />
          <div className="flex gap-2 text-sm">
            <span className="flex-1 font-bold">
              {u.type === "STATUS" ? JOB_STATUS_LABEL[u.status as keyof typeof JOB_STATUS_LABEL] : UPDATE_TITLE[u.type] ?? u.type}
            </span>
            <span className="text-xs text-gray-400">{new Date(u.createdAt).toLocaleString()}</span>
          </div>
          {u.text && <div className="text-sm text-gray-700">{u.text}</div>}
          {u.photo && <JobPhoto file={u.photo} />}
        </li>
      ))}
    </ol>
  );
}

export function Card({ title, right, children }: { title?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-md">
      {(title || right) && (
        <div className="mb-3 flex items-center gap-2">
          {title && <h3 className="flex-1 text-base font-extrabold text-[#0A3D6E]">{title}</h3>}
          {right}
        </div>
      )}
      {children}
    </div>
  );
}

// Read-only bill of a job (the owner pays it all)
export function JobBill({ bill, children }: { bill: NonNullable<Job["bill"]>; children?: ReactNode }) {
  return (
    <Card
      title={bill.billNo ? `Bill ${bill.billNo}` : "Bill"}
      right={
        bill.status === "DRAFT" ? (
          <Badge className="bg-amber-100 text-amber-800">Draft</Badge>
        ) : bill.riderCollectedAt ? (
          <Badge className="bg-green-100 text-green-800">Paid</Badge>
        ) : (
          <Badge className="bg-amber-100 text-amber-800">To pay</Badge>
        )
      }
    >
      <table className="w-full text-sm">
        <tbody>
          {bill.items.map((i, n) => (
            <tr key={n} className="border-b border-gray-100">
              <td className="py-1.5">
                <div className="font-semibold">{i.name}</div>
                <div className="text-xs text-gray-500">
                  {i.quantity} {i.unit} × {formatRs(paisaOf(i.unitPrice))}
                </div>
              </td>
              <td className="py-1.5 text-right font-bold">{formatRs(paisaOf(i.amount))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 space-y-0.5 text-sm">
        <Line label="Subtotal" value={formatRs(paisaOf(bill.subtotal))} />
        {paisaOf(bill.discount) > 0 && <Line label="Discount" value={formatRs(-paisaOf(bill.discount))} />}
        {bill.vatEnabled && <Line label="VAT 13%" value={formatRs(paisaOf(bill.vat))} />}
        <div className="flex justify-between pt-1 text-base font-extrabold text-[#0A3D6E]">
          <span>Total</span>
          <span>{formatRs(paisaOf(bill.total))}</span>
        </div>
        {bill.note && <p className="pt-2 text-gray-500">Note: {bill.note}</p>}
      </div>
      {children && <div className="mt-4">{children}</div>}
    </Card>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span>{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}

export function Stars({ value, onChange, size = "text-2xl" }: { value: number; onChange?: (n: number) => void; size?: string }) {
  return (
    <span className={`${size} text-amber-500`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button key={i} type="button" disabled={!onChange} className={onChange ? "cursor-pointer" : ""} onClick={() => onChange?.(i)}>
          {i <= value ? "★" : "☆"}
        </button>
      ))}
    </span>
  );
}
