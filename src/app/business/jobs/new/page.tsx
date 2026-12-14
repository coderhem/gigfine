"use client";

import { createJob } from "@/api/garageJobs";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import toast from "react-hot-toast";
import { FaArrowLeft } from "react-icons/fa";
import { gradient, useOrderBusiness } from "../../orders/_components/orderUi";
import { JobForm, jobFormError } from "../_components/jobForm";

// New job card: the job number is made by the server (#0001, #0002… per garage)
export default function NewJob() {
  const { user, view, loading } = useOrderBusiness();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  if (loading || !user) return <LoadingSvg className="absolute left-1/2 top-1/2 -translate-1/2 size-20" />;
  if (view !== "garage") {
    return <p className="py-16 text-center text-gray-500">Job cards are for garages.</p>;
  }

  const save = async (body: Record<string, unknown>) => {
    setBusy(true);
    try {
      const job = await createJob(body);
      toast.success(`Job ${job.jobNo} opened.`);
      router.replace(`/business/jobs/${job.id}`);
    } catch (err) {
      toast.error(jobFormError(err));
      setBusy(false);
    }
  };

  return (
    <section className="pb-12">
      <div className={`${gradient} pt-8 pb-10 rounded-b-[2rem] shadow-lg`}>
        <div className="container">
          <Link href="/business/jobs" className="mb-3 inline-flex items-center gap-2 text-sm text-white/80 hover:text-white">
            <FaArrowLeft /> Job cards
          </Link>
          <h2 className="h3 mb-0 text-white">New job</h2>
          <p className="mb-0 text-sm text-white/80">A vehicle came in. Note the owner, the vehicle and what is wrong.</p>
        </div>
      </div>
      <div className="container mt-6 max-w-4xl">
        <JobForm busy={busy} onSubmit={save} />
      </div>
    </section>
  );
}
