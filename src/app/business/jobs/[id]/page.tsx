"use client";

import { apiErrorMessage } from "@/api/config";
import {
  addJobNote,
  addJobPhoto,
  addJobTask,
  deleteJobBill,
  deleteJobTask,
  editJob,
  getJob,
  isOpenJob,
  JOB_STATUSES,
  JOB_STATUS_COLOR,
  JOB_STATUS_LABEL,
  markJobPaid,
  saveJobBill,
  setJobPromise,
  setJobStatus,
  undoJobPaid,
  updateJobTask,
  vehicleLine,
  VEHICLE_LABEL,
  POWERTRAIN_LABEL,
} from "@/api/garageJobs";
import { formatRs, paisaOf, PAYMENT_METHODS, PAYMENT_METHOD_LABEL } from "@/api/serviceBills";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FaArrowLeft, FaCamera, FaCheck, FaClock, FaCopy, FaEdit, FaFileInvoice, FaPlus, FaShareAlt, FaSms, FaStickyNote, FaTrash, FaWhatsapp } from "react-icons/fa";
import { BillEditor, Modal } from "../../orders/_components/billUi";
import { Badge, gradient, useOrderBusiness } from "../../orders/_components/orderUi";
import { JobForm, jobFormError } from "../_components/jobForm";
import { Card, customerLabel, JobBill, Progress, readyBy, Stars, Stepper, StatusBadge, Timeline, type Job, type JobTask } from "../_components/jobUi";

type Dialog = null | "status" | "note" | "photo" | "promise" | "task" | "bill" | "edit" | "share" | "paid";

// One job card, garage side: status, work ticks, notes, photos, ready time, bill, link for the owner
export default function JobDetail() {
  const { id } = useParams<{ id: string }>();
  const { user, loading } = useOrderBusiness();
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    getJob(id)
      .then((j: Job) => setJob(j))
      .catch((err) => setError(apiErrorMessage(err, "Could not load the job")));
  }, [id]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  // Runs a change, shows the new card, closes the dialog
  const run = async (fn: () => Promise<Job | unknown>, done?: string) => {
    setBusy(true);
    try {
      const r = await fn();
      if (r && typeof r === "object" && "jobNo" in r) setJob(r as Job);
      else load();
      if (done) toast.success(done);
      setDialog(null);
      return true;
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not save"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (loading || !user || (!job && !error)) {
    return <LoadingSvg className="absolute left-1/2 top-1/2 -translate-1/2 size-20" />;
  }
  if (!job) {
    return (
      <section className="py-16">
        <div className="container max-w-xl text-center">
          <p className="text-gray-500">{error}</p>
          <Link href="/business/jobs" className="btn btn-primary">
            Back to job cards
          </Link>
        </div>
      </section>
    );
  }

  const garage = job.view === "GARAGE";
  const open = isOpenJob(job.status);
  const editable = garage && open;
  const updates = job.updates ?? [];

  const tick = (t: JobTask) => run(() => updateJobTask(job.id, t.id, { done: !t.done }));
  const removeTask = (t: JobTask) => {
    if (confirm(`Remove "${t.name}" from the work list?`)) run(() => deleteJobTask(job.id, t.id), "Removed.");
  };

  return (
    <section className="pb-12">
      <div className={`${gradient} pt-8 pb-8 rounded-b-[2rem] shadow-lg`}>
        <div className="container">
          <Link href="/business/jobs" className="mb-3 inline-flex items-center gap-2 text-sm text-white/80 hover:text-white">
            <FaArrowLeft /> Job cards
          </Link>
          <div className="flex flex-wrap items-start gap-4">
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="h3 mb-0 text-white">
                  {job.jobNo} · {vehicleLine(job)}
                </h2>
                <StatusBadge status={job.status} />
              </div>
              <p className="mb-0 mt-1 text-sm text-white/80">
                {customerLabel(job)} · {job.customerPhone}
                {job.customerOnGigfine ? " · follows on GIGFINE" : " · not on GIGFINE yet"}
              </p>
            </div>
            {garage && (
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn py-2 bg-white/15! text-white! border-white/30! flex items-center gap-2" onClick={() => setDialog("share")}>
                  <FaShareAlt /> Owner link
                </button>
                {editable && (
                  <button type="button" className="btn py-2 bg-white/15! text-white! border-white/30! flex items-center gap-2" onClick={() => setDialog("edit")}>
                    <FaEdit /> Edit
                  </button>
                )}
                {open && (
                  <button type="button" className="btn btn-primary py-2 flex items-center gap-2" onClick={() => setDialog("status")}>
                    Change status
                  </button>
                )}
              </div>
            )}
          </div>
          {open && (
            <div className="mt-5">
              <Progress job={job} light />
            </div>
          )}
        </div>
      </div>

      <div className="container mt-6 grid gap-5 lg:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          <Card>
            <Stepper status={job.status} />
            <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
              <FaClock className="text-secondary" />
              {job.promisedAt ? (
                <span>
                  Ready by <b>{readyBy(job.promisedAt)}</b>
                </span>
              ) : (
                <span className="text-gray-500">No ready time told</span>
              )}
              {editable && (
                <button type="button" className="font-semibold text-secondary cursor-pointer" onClick={() => setDialog("promise")}>
                  {job.promisedAt ? "Change" : "Set ready time"}
                </button>
              )}
            </div>
          </Card>

          <Card
            title={`Work (${job.tasksDone}/${job.tasksTotal})`}
            right={
              editable && (
                <button type="button" className="flex items-center gap-1 text-sm font-semibold text-secondary cursor-pointer" onClick={() => setDialog("task")}>
                  <FaPlus /> Add work
                </button>
              )
            }
          >
            {job.tasks.length === 0 ? (
              <p className="text-sm text-gray-500">No work items yet. Add what you will do so the owner can follow each tick.</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {job.tasks.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 py-2">
                    <button
                      type="button"
                      disabled={!editable || busy}
                      onClick={() => tick(t)}
                      className={`flex size-6 shrink-0 items-center justify-center rounded-md border-2 ${
                        t.done ? "border-green-600 bg-green-600 text-white" : "border-gray-300"
                      } ${editable ? "cursor-pointer" : ""}`}
                      title={t.done ? "Mark not done" : "Mark done"}
                    >
                      {t.done && <FaCheck className="text-xs" />}
                    </button>
                    <div className="flex-1">
                      <div className={`font-semibold ${t.done ? "text-gray-400 line-through" : ""}`}>{t.name}</div>
                      {t.note && <div className="text-xs text-gray-500">{t.note}</div>}
                    </div>
                    {t.estimate != null && <span className="text-sm text-gray-500">~{formatRs(paisaOf(t.estimate))}</span>}
                    {editable && !t.done && (
                      <button type="button" className="p-1 text-gray-300 hover:text-red-600 cursor-pointer" title="Remove" onClick={() => removeTask(t)}>
                        <FaTrash />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {job.estimateTotal != null && (
              <div className="mt-3 flex justify-between border-t border-gray-100 pt-2 text-sm">
                <span>Estimate</span>
                <b>{formatRs(paisaOf(job.estimateTotal))}</b>
              </div>
            )}
          </Card>

          <Card
            title="Timeline"
            right={
              editable && (
                <div className="flex gap-3 text-sm font-semibold text-secondary">
                  <button type="button" className="flex items-center gap-1 cursor-pointer" onClick={() => setDialog("note")}>
                    <FaStickyNote /> Note
                  </button>
                  <button type="button" className="flex items-center gap-1 cursor-pointer" onClick={() => setDialog("photo")}>
                    <FaCamera /> Photo
                  </button>
                </div>
              )
            }
          >
            <Timeline updates={updates} />
          </Card>
        </div>

        <div className="space-y-5">
          {job.bill ? (
            <JobBill bill={job.bill}>
              {garage && (
                <div className="flex flex-wrap gap-2">
                  {job.status !== "CANCELLED" && (
                    <button type="button" className="btn py-2 flex items-center gap-2" onClick={() => setDialog("bill")}>
                      <FaEdit /> {job.bill.status === "DRAFT" ? "Edit draft" : "Change bill"}
                    </button>
                  )}
                  {job.bill.status !== "DRAFT" &&
                    (job.bill.riderCollectedAt ? (
                      <button type="button" disabled={busy} className="btn py-2" onClick={() => run(() => undoJobPaid(job.id), "Marked not paid.")}>
                        Undo paid
                      </button>
                    ) : (
                      <button type="button" className="btn btn-primary py-2" onClick={() => setDialog("paid")}>
                        Owner paid
                      </button>
                    ))}
                </div>
              )}
              {job.bill.riderCollectedAt && (
                <p className="mt-2 text-xs text-gray-500">
                  Paid {new Date(job.bill.riderCollectedAt).toLocaleString()}
                  {job.bill.riderCollectMethod ? ` · ${PAYMENT_METHOD_LABEL[job.bill.riderCollectMethod as keyof typeof PAYMENT_METHOD_LABEL] ?? job.bill.riderCollectMethod}` : ""}
                </p>
              )}
            </JobBill>
          ) : (
            garage &&
            job.status !== "CANCELLED" && (
              <Card title="Bill">
                <p className="text-sm text-gray-500">Make the bill from the work done. The owner sees it in GIGFINE once you send it.</p>
                <button type="button" className="btn btn-primary mt-2 py-2 flex items-center gap-2" onClick={() => setDialog("bill")}>
                  <FaFileInvoice /> Make bill
                </button>
              </Card>
            )
          )}

          <Card title="Vehicle">
            <Info label="Type" value={[POWERTRAIN_LABEL[job.powertrain as keyof typeof POWERTRAIN_LABEL], VEHICLE_LABEL[job.vehicleType as keyof typeof VEHICLE_LABEL]].filter(Boolean).join(" · ")} />
            <Info label="Plate" value={job.plateNo} />
            <Info label="Brand / model" value={[job.brand, job.model].filter(Boolean).join(" ")} />
            <Info label="Colour" value={job.color} />
            <Info label="Km" value={job.odometerKm != null ? job.odometerKm.toLocaleString() : null} />
            <Info label="Mechanic" value={job.mechanicName} />
          </Card>

          <Card title="Diagnosis">
            <Info label="Owner told" value={job.reportedIssues} block />
            <Info label="Inspection" value={job.inspectionNotes} block />
          </Card>

          <Card title="Owner">
            <Info label="Name" value={job.customerName} />
            <Info label="Mobile" value={job.customerPhone} />
            <Info label="Address" value={job.customerAddress} />
          </Card>

          {job.garageStars != null && (
            <Card title="Rating">
              <Stars value={job.garageStars} size="text-xl" />
              {job.garageComment && <p className="mt-1 text-sm">“{job.garageComment}”</p>}
              {job.mechanicStars != null && (
                <div className="mt-2 text-sm">
                  Mechanic: <Stars value={job.mechanicStars} size="text-base" />
                </div>
              )}
            </Card>
          )}
        </div>
      </div>

      {dialog === "status" && <StatusDialog job={job} busy={busy} onClose={() => setDialog(null)} onSave={(s, note) => run(() => setJobStatus(job.id, s, note), `Status: ${JOB_STATUS_LABEL[s as keyof typeof JOB_STATUS_LABEL]}.`)} />}
      {dialog === "note" && (
        <TextDialog title="Note for the owner" placeholder="Rear brake shoe worn out, changing it." busy={busy} onClose={() => setDialog(null)} onSave={(t) => run(() => addJobNote(job.id, t), "Note added.")} />
      )}
      {dialog === "photo" && <PhotoDialog busy={busy} onClose={() => setDialog(null)} onSave={(f, c) => run(() => addJobPhoto(job.id, f, c), "Photo added.")} />}
      {dialog === "promise" && <PromiseDialog job={job} busy={busy} onClose={() => setDialog(null)} onSave={(v) => run(() => setJobPromise(job.id, v), "Ready time saved.")} />}
      {dialog === "task" && <TaskDialog busy={busy} onClose={() => setDialog(null)} onSave={(t) => run(() => addJobTask(job.id, t), "Work added. The owner is told.")} />}
      {dialog === "paid" && <PaidDialog busy={busy} onClose={() => setDialog(null)} onSave={(m) => run(() => markJobPaid(job.id, m), "Marked paid.")} />}
      {dialog === "share" && job.trackUrl && <ShareDialog job={job} onClose={() => setDialog(null)} />}
      {dialog === "edit" && (
        <Modal wide title={`Edit ${job.jobNo}`} onClose={() => setDialog(null)}>
          <JobForm
            job={job}
            busy={busy}
            onSubmit={async (body) => {
              setBusy(true);
              try {
                setJob(await editJob(job.id, body));
                toast.success("Saved.");
                setDialog(null);
              } catch (err) {
                toast.error(jobFormError(err));
              } finally {
                setBusy(false);
              }
            }}
          />
        </Modal>
      )}
      {dialog === "bill" && (
        <BillEditor
          existing={job.bill ?? null}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            load();
          }}
          job={{
            customer: customerLabel(job),
            subtitle: `${job.jobNo} · ${vehicleLine(job)}`,
            vehicle: job.vehicleType ?? null,
            save: (b) => saveJobBill(job.id, b),
            deleteDraft: () => deleteJobBill(job.id),
          }}
        />
      )}
    </section>
  );
}

function Info({ label, value, block = false }: { label: string; value?: string | null; block?: boolean }) {
  if (!value) return null;
  return block ? (
    <div className="mb-2 text-sm">
      <div className="text-xs font-semibold text-gray-500">{label}</div>
      <div className="whitespace-pre-line">{value}</div>
    </div>
  ) : (
    <div className="flex justify-between gap-3 py-0.5 text-sm">
      <span className="text-gray-500">{label}</span>
      <span className="text-right font-semibold">{value}</span>
    </div>
  );
}

function Actions({ busy, onClose, onSave, label = "Save", disabled = false }: { busy: boolean; onClose: () => void; onSave: () => void; label?: string; disabled?: boolean }) {
  return (
    <div className="mt-5 flex justify-end gap-2">
      <button type="button" className="btn py-2" onClick={onClose}>
        Cancel
      </button>
      <button type="button" disabled={busy || disabled} className="btn btn-primary py-2 disabled:opacity-60" onClick={onSave}>
        {busy ? "Saving…" : label}
      </button>
    </div>
  );
}

function StatusDialog({ job, busy, onClose, onSave }: { job: Job; busy: boolean; onClose: () => void; onSave: (s: string, note: string) => void }) {
  const [status, setStatus] = useState(job.status);
  const [note, setNote] = useState("");
  return (
    <Modal title="Change status" onClose={onClose}>
      <div className="grid gap-2 sm:grid-cols-2">
        {JOB_STATUSES.map((s: string) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatus(s)}
            className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-left font-semibold cursor-pointer ${status === s ? "border-secondary bg-secondary/5" : "border-gray-100"}`}
          >
            <span className="size-3 rounded-full" style={{ background: JOB_STATUS_COLOR[s as keyof typeof JOB_STATUS_COLOR] }} />
            {JOB_STATUS_LABEL[s as keyof typeof JOB_STATUS_LABEL]}
          </button>
        ))}
      </div>
      {(status === "DELIVERED" || status === "CANCELLED") && (
        <p className="mt-3 text-sm text-amber-700">This closes the job card. It cannot be changed after.</p>
      )}
      <textarea className="form-control mt-3" placeholder="Note for the owner (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      <Actions busy={busy} disabled={status === job.status} onClose={onClose} onSave={() => onSave(status, note)} />
    </Modal>
  );
}

function TextDialog({ title, placeholder, busy, onClose, onSave }: { title: string; placeholder: string; busy: boolean; onClose: () => void; onSave: (t: string) => void }) {
  const [text, setText] = useState("");
  return (
    <Modal title={title} onClose={onClose}>
      <textarea autoFocus className="form-control min-h-28" placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} />
      <Actions busy={busy} disabled={!text.trim()} onClose={onClose} onSave={() => onSave(text.trim())} />
    </Modal>
  );
}

function PhotoDialog({ busy, onClose, onSave }: { busy: boolean; onClose: () => void; onSave: (f: File, caption: string) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);
  return (
    <Modal title="Add a photo" onClose={onClose}>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const f = e.target.files?.[0] ?? null;
          if (f && f.size > 8 * 1024 * 1024) {
            toast.error("The photo is over 8 MB.");
            return;
          }
          setFile(f);
          setPreview(f ? URL.createObjectURL(f) : null);
        }}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {preview && <img src={preview} alt="" className="mt-3 max-h-64 rounded-xl" />}
      <input className="form-control mt-3 py-2!" placeholder="Caption (optional): old brake shoe" value={caption} onChange={(e) => setCaption(e.target.value)} />
      <Actions busy={busy} disabled={!file} label="Upload" onClose={onClose} onSave={() => file && onSave(file, caption)} />
    </Modal>
  );
}

function PromiseDialog({ job, busy, onClose, onSave }: { job: Job; busy: boolean; onClose: () => void; onSave: (v: string | null) => void }) {
  const [value, setValue] = useState(job.promisedAt ? job.promisedAt.slice(0, 16) : "");
  return (
    <Modal title="Ready by" onClose={onClose}>
      <input type="datetime-local" className="form-control py-2!" value={value} onChange={(e) => setValue(e.target.value)} />
      <div className="mt-5 flex justify-between gap-2">
        {job.promisedAt ? (
          <button type="button" className="btn py-2 text-red-600!" disabled={busy} onClick={() => onSave(null)}>
            Clear
          </button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <button type="button" className="btn py-2" onClick={onClose}>
            Cancel
          </button>
          <button type="button" disabled={busy || !value} className="btn btn-primary py-2 disabled:opacity-60" onClick={() => onSave(value)}>
            Save
          </button>
        </div>
      </div>
    </Modal>
  );
}

function TaskDialog({ busy, onClose, onSave }: { busy: boolean; onClose: () => void; onSave: (t: Record<string, unknown>) => void }) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"SERVICE" | "PART">("SERVICE");
  const [estimate, setEstimate] = useState("");
  const [note, setNote] = useState("");
  const bad = estimate.trim() !== "" && !(Number(estimate) >= 0);
  return (
    <Modal title="Add work" onClose={onClose}>
      <p className="-mt-2 mb-3 text-sm text-gray-500">Found something new? Add it: the owner is told.</p>
      <input autoFocus className="form-control py-2!" placeholder="Clutch plate change" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="mt-3 flex gap-2">
        {(["SERVICE", "PART"] as const).map((k) => (
          <button key={k} type="button" onClick={() => setKind(k)} className={`rounded-full px-4 py-1.5 text-sm font-semibold cursor-pointer ${kind === k ? "bg-secondary text-white" : "bg-gray-100"}`}>
            {k === "PART" ? "Part" : "Service"}
          </button>
        ))}
      </div>
      <input className="form-control mt-3 py-2!" inputMode="decimal" placeholder="Estimate Rs (optional)" value={estimate} onChange={(e) => setEstimate(e.target.value)} />
      <input className="form-control mt-3 py-2!" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      <Actions
        busy={busy}
        disabled={!name.trim() || bad}
        label="Add"
        onClose={onClose}
        onSave={() =>
          onSave({
            name: name.trim(),
            kind,
            unit: kind === "PART" ? "pcs" : "job",
            estimate: estimate.trim() ? Number(estimate) : null,
            note: note.trim() || null,
          })
        }
      />
    </Modal>
  );
}

function PaidDialog({ busy, onClose, onSave }: { busy: boolean; onClose: () => void; onSave: (m: string) => void }) {
  const [method, setMethod] = useState("CASH");
  return (
    <Modal title="Owner paid" onClose={onClose}>
      <div className="flex flex-wrap gap-2">
        {PAYMENT_METHODS.map((m: string) => (
          <button key={m} type="button" onClick={() => setMethod(m)} className={`rounded-full px-4 py-1.5 text-sm font-semibold cursor-pointer ${method === m ? "bg-secondary text-white" : "bg-gray-100"}`}>
            {PAYMENT_METHOD_LABEL[m as keyof typeof PAYMENT_METHOD_LABEL] ?? m}
          </button>
        ))}
      </div>
      <Actions busy={busy} label="Mark paid" onClose={onClose} onSave={() => onSave(method)} />
    </Modal>
  );
}

function ShareDialog({ job, onClose }: { job: Job; onClose: () => void }) {
  const url = job.trackUrl!;
  const message = `${job.garage.name}: your ${vehicleLine(job)} is job ${job.jobNo}. Follow the work, photos and bill here: ${url}`;
  const phone = job.customerPhone.replace(/\D/g, "");
  return (
    <Modal title="Link for the owner" onClose={onClose}>
      <p className="-mt-2 text-sm text-gray-500">
        {job.customerOnGigfine
          ? "The owner already follows this job on GIGFINE. You can still send the link."
          : "The owner opens the link, signs up or logs in on GIGFINE, and follows the job from home."}
      </p>
      <div className="mt-3 flex items-center gap-2 rounded-xl bg-gray-50 p-3">
        <code className="flex-1 break-all text-sm">{url}</code>
        <button
          type="button"
          className="p-2 text-secondary cursor-pointer"
          title="Copy"
          onClick={() => navigator.clipboard.writeText(url).then(() => toast.success("Link copied."))}
        >
          <FaCopy />
        </button>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <a className="btn py-2 flex items-center gap-2" target="_blank" rel="noreferrer" href={`https://wa.me/977${phone}?text=${encodeURIComponent(message)}`}>
          <FaWhatsapp className="text-green-600" /> WhatsApp
        </a>
        <a className="btn py-2 flex items-center gap-2" href={`sms:+977${phone}?body=${encodeURIComponent(message)}`}>
          <FaSms /> SMS
        </a>
        <button type="button" className="btn py-2 flex items-center gap-2" onClick={() => navigator.clipboard.writeText(message).then(() => toast.success("Message copied."))}>
          <FaCopy /> Copy message
        </button>
      </div>
      <div className="mt-4">
        <Badge className="bg-gray-100 text-gray-600">Anyone with this link can follow the job after logging in</Badge>
      </div>
    </Modal>
  );
}
