"use client";

import { apiErrorMessage } from "@/api/config";
import { followJob, getTrackPreview, rateJob, vehicleLine } from "@/api/garageJobs";
import { formatRs, paisaOf } from "@/api/serviceBills";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import { Modal } from "@/app/business/orders/_components/billUi";
import { Card, JobBill, Progress, readyBy, Stars, StatusBadge, Stepper, Timeline, type Job } from "@/app/business/jobs/_components/jobUi";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import toast from "react-hot-toast";
import { FaCheck, FaDirections, FaGooglePlay, FaPhoneAlt, FaWrench } from "react-icons/fa";

type Preview = { garageName: string; jobNo: string; vehicleType?: string | null; vehicle?: string | null; status: string; createdAt: string };

const PLAY_URL = "https://play.google.com/store/apps/details?id=com.gigfine.app";

// A garage's tracking link (gigfine.com/track/<token>). Without login: garage, job no., vehicle,
// status. After login / sign-up the job joins the user's list and the full card shows here and
// in the app. No OTP for now: the link itself is the proof (KG "garage jobs").
export default function TrackJob() {
  const { token } = useParams<{ token: string }>();
  const { user } = useSelector((state: { auth: { user: { userId: number } | null } }) => state.auth);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rating, setRating] = useState(false);
  const userId = user?.userId ?? null;

  // localStorage is read after mount (no server / client mismatch)
  useEffect(() => {
    if (userId != null && localStorage.getItem("token")) {
      followJob(token)
        .then((j: Job) => setJob(j))
        .catch((err) => setError(apiErrorMessage(err, "This link does not work any more.")));
    } else {
      getTrackPreview(token)
        .then((p: Preview) => setPreview(p))
        .catch((err) => setError(apiErrorMessage(err, "This link does not work any more.")));
    }
  }, [token, userId]);

  if (error) {
    return (
      <section className="py-20">
        <div className="container max-w-md text-center">
          <FaWrench className="mx-auto mb-4 text-4xl text-gray-300" />
          <h2 className="h4">Job not found</h2>
          <p className="text-gray-500">{error} Ask the garage to send the link again.</p>
        </div>
      </section>
    );
  }

  if (!job && !preview) return <LoadingSvg className="absolute left-1/2 top-1/2 -translate-1/2 size-20" />;

  if (!job) {
    const next = encodeURIComponent(`/track/${token}`);
    const p = preview!;
    return (
      <section className="py-14">
        <div className="container max-w-lg">
          <div className="overflow-hidden rounded-3xl bg-white shadow-xl">
            <div className="bg-gradient-to-br from-secondary to-[#0A3D6E] p-6 text-white">
              <div className="text-sm text-white/80">{p.garageName}</div>
              <h2 className="h3 mb-1 text-white">
                {p.jobNo} · {p.vehicle || "Your vehicle"}
              </h2>
              <StatusBadge status={p.status} />
              <div className="mt-2 text-xs text-white/70">In the garage since {new Date(p.createdAt).toLocaleString()}</div>
            </div>
            <div className="p-6">
              <p className="text-gray-600">
                Log in or sign up on GIGFINE to follow this job: every step, work done, photos, ready time and the bill. No more phoning the garage.
              </p>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <Link href={`/login?next=${next}`} className="btn btn-primary py-2.5 text-center">
                  Log in
                </Link>
                <Link href={`/register?next=${next}`} className="btn py-2.5 text-center">
                  Sign up
                </Link>
              </div>
              <a href={PLAY_URL} target="_blank" rel="noreferrer" className="mt-4 flex items-center justify-center gap-2 text-sm font-semibold text-secondary">
                <FaGooglePlay /> Get the GIGFINE app: updates as notifications
              </a>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const g = job.garage;
  const open = job.status !== "DELIVERED" && job.status !== "CANCELLED";

  return (
    <section className="py-10">
      <div className="container max-w-3xl space-y-5">
        <div className="rounded-3xl bg-gradient-to-br from-secondary to-[#0A3D6E] p-6 text-white shadow-xl">
          <div className="flex flex-wrap items-start gap-3">
            <div className="flex-1">
              <div className="text-sm text-white/80">{g.name}</div>
              <h2 className="h3 mb-1 text-white">
                {job.jobNo} · {vehicleLine(job)}
              </h2>
              <StatusBadge status={job.status} />
            </div>
            <div className="flex gap-2">
              {g.phone && (
                <a href={`tel:${g.phone}`} className="btn py-2 bg-white/15! text-white! border-white/30! flex items-center gap-2">
                  <FaPhoneAlt /> Call
                </a>
              )}
              {g.latitude != null && g.longitude != null && (
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${g.latitude},${g.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn py-2 bg-white/15! text-white! border-white/30! flex items-center gap-2"
                >
                  <FaDirections /> Directions
                </a>
              )}
            </div>
          </div>
          {open && (
            <div className="mt-5">
              <Progress job={job} light />
            </div>
          )}
          {job.promisedAt && open && job.status !== "READY" && (
            <div className="mt-3 text-sm text-white/90">
              Ready by <b>{readyBy(job.promisedAt)}</b>
            </div>
          )}
          {job.status === "READY" && <div className="mt-3 font-bold">Your vehicle is ready. Collect it from the garage.</div>}
        </div>

        <Card>
          <Stepper status={job.status} />
        </Card>

        {job.canRate && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 p-5">
            <span className="flex-1 font-semibold">How was the service at {g.name}?</span>
            <button type="button" className="btn btn-primary py-2" onClick={() => setRating(true)}>
              Rate the garage
            </button>
          </div>
        )}
        {job.garageStars != null && (
          <Card title="Your rating">
            <Stars value={job.garageStars} size="text-xl" />
            {job.garageComment && <p className="mt-1 text-sm">“{job.garageComment}”</p>}
          </Card>
        )}

        <Card title={`Work (${job.tasksDone}/${job.tasksTotal})`}>
          {job.tasks.length === 0 ? (
            <p className="text-sm text-gray-500">The garage has not listed the work yet.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {job.tasks.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-2">
                  <span className={`flex size-6 shrink-0 items-center justify-center rounded-md border-2 ${t.done ? "border-green-600 bg-green-600 text-white" : "border-gray-300"}`}>
                    {t.done && <FaCheck className="text-xs" />}
                  </span>
                  <span className={`flex-1 font-semibold ${t.done ? "text-gray-500" : ""}`}>{t.name}</span>
                  {t.estimate != null && <span className="text-sm text-gray-500">~{formatRs(paisaOf(t.estimate))}</span>}
                </li>
              ))}
            </ul>
          )}
          {job.estimateTotal != null && !job.bill && (
            <div className="mt-3 flex justify-between border-t border-gray-100 pt-2 text-sm">
              <span>Estimate (final price on the bill)</span>
              <b>{formatRs(paisaOf(job.estimateTotal))}</b>
            </div>
          )}
        </Card>

        {job.bill && <JobBill bill={job.bill} />}

        {(job.reportedIssues || job.inspectionNotes) && (
          <Card title="Diagnosis">
            {job.reportedIssues && (
              <div className="mb-2 text-sm">
                <div className="text-xs font-semibold text-gray-500">You told</div>
                <div className="whitespace-pre-line">{job.reportedIssues}</div>
              </div>
            )}
            {job.inspectionNotes && (
              <div className="text-sm">
                <div className="text-xs font-semibold text-gray-500">Garage found</div>
                <div className="whitespace-pre-line">{job.inspectionNotes}</div>
              </div>
            )}
          </Card>
        )}

        <Card title="Updates">
          <Timeline updates={job.updates ?? []} />
        </Card>

        <p className="text-center text-sm text-gray-500">
          This job is in your GIGFINE account now. Chat with the garage in the{" "}
          <a href={PLAY_URL} target="_blank" rel="noreferrer" className="font-semibold text-secondary">
            GIGFINE app
          </a>
          .
        </p>
      </div>

      {rating && (
        <RateDialog
          job={job}
          onClose={() => setRating(false)}
          onDone={(j) => {
            setJob(j);
            setRating(false);
          }}
        />
      )}
    </section>
  );
}

function RateDialog({ job, onClose, onDone }: { job: Job; onClose: () => void; onDone: (j: Job) => void }) {
  const [garage, setGarage] = useState(0);
  const [mechanic, setMechanic] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      onDone(await rateJob(job.id, garage, comment.trim(), mechanic || null));
      toast.success("Thank you for rating.");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not save the rating"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={`Rate ${job.garage.name}`} onClose={onClose}>
      <div className="text-sm font-semibold text-gray-600">Garage</div>
      <Stars value={garage} onChange={setGarage} size="text-3xl" />
      {job.mechanicName && (
        <>
          <div className="mt-3 text-sm font-semibold text-gray-600">Mechanic: {job.mechanicName}</div>
          <Stars value={mechanic} onChange={setMechanic} size="text-3xl" />
        </>
      )}
      <textarea className="form-control mt-3" placeholder="Anything to say? (optional)" value={comment} onChange={(e) => setComment(e.target.value)} />
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="btn py-2" onClick={onClose}>
          Cancel
        </button>
        <button type="button" disabled={busy || garage === 0} className="btn btn-primary py-2 disabled:opacity-60" onClick={save}>
          Send rating
        </button>
      </div>
    </Modal>
  );
}
