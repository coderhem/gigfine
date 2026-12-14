"use client";

import { apiErrorMessage } from "@/api/config";
import { getGarageJobs, JOB_STATUSES, JOB_STATUS_LABEL } from "@/api/garageJobs";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { FaChartLine, FaPlus, FaSearch } from "react-icons/fa";
import { gradient, StatTile, useOrderBusiness } from "../orders/_components/orderUi";
import { JobCard, type Job } from "./_components/jobUi";

type JobList = { jobs: Job[]; open: number; ready: number; done: number; counts: Record<string, number> };

const SORTS: [string, string][] = [
  ["newest", "Newest first"],
  ["oldest", "Oldest first"],
  ["ready", "Ready time"],
  ["updated", "Last updated"],
  ["progress", "Least done first"],
];

function sortJobs(jobs: Job[], sort: string) {
  const t = (s?: string | null) => (s ? new Date(s).getTime() : 0);
  const list = [...jobs];
  switch (sort) {
    case "oldest":
      return list.sort((a, b) => t(a.createdAt) - t(b.createdAt));
    case "ready":
      // jobs with a ready time first, soonest first
      return list.sort((a, b) => (t(a.promisedAt) || Infinity) - (t(b.promisedAt) || Infinity));
    case "updated":
      return list.sort((a, b) => t(b.updatedAt ?? b.createdAt) - t(a.updatedAt ?? a.createdAt));
    case "progress":
      return list.sort((a, b) => a.progress - b.progress);
    default:
      return list.sort((a, b) => t(b.createdAt) - t(a.createdAt));
  }
}

// Garage job cards: walk-in vehicles. Filter by status, search, sort, New job.
export default function BusinessJobs() {
  const { user, business, view, loading } = useOrderBusiness();
  const [filter, setFilter] = useState("ACTIVE");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("newest");
  const [data, setData] = useState<JobList | null>(null);

  // search waits until typing stops
  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    if (view !== "garage") return;
    getGarageJobs(filter, query)
      .then((d: JobList) => setData(d))
      .catch((err) => {
        toast.error(apiErrorMessage(err, "Failed to load jobs"));
        setData({ jobs: [], open: 0, ready: 0, done: 0, counts: {} });
      });
  }, [view, filter, query]);

  const jobs = useMemo(() => sortJobs(data?.jobs ?? [], sort), [data, sort]);

  if (loading || !user) {
    return <LoadingSvg className="absolute left-1/2 top-1/2 -translate-1/2 size-20" />;
  }

  if (view !== "garage") {
    return (
      <section className="py-16">
        <div className="container max-w-xl text-center">
          <h2 className="h3">Job cards</h2>
          <p className="text-gray-500">
            Job cards are for garages. Your business type is <b>{business?.type ?? "not set"}</b>. Ask GIGFINE to set it.
          </p>
        </div>
      </section>
    );
  }

  const counts = data?.counts ?? {};
  const all = Object.values(counts).reduce((s, n) => s + n, 0);
  const active = (counts.RECEIVED ?? 0) + (counts.INSPECTING ?? 0) + (counts.IN_PROGRESS ?? 0) + (counts.WAITING_PARTS ?? 0) + (counts.READY ?? 0);
  const chips: [string, string, number][] = [
    ["ACTIVE", "Active", active],
    ["ALL", "All", all],
    ...JOB_STATUSES.map((s: string): [string, string, number] => [s, JOB_STATUS_LABEL[s as keyof typeof JOB_STATUS_LABEL], counts[s] ?? 0]),
  ];

  return (
    <section className="pb-12">
      <div className={`${gradient} pt-8 pb-10 rounded-b-[2rem] shadow-lg`}>
        <div className="container">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="h3 mb-0 text-white">Job cards</h2>
              <p className="mb-0 text-sm text-white/80">
                Vehicles brought in by anyone. Keep the card up to date: the owner follows it on GIGFINE and stops phoning.
              </p>
            </div>
            <div className="flex gap-2">
              <Link href="/business/income" className="btn py-2 bg-white/15! text-white! border-white/30! flex items-center gap-2">
                <FaChartLine /> Income
              </Link>
              <Link href="/business/jobs/new" className="btn btn-primary py-2 flex items-center gap-2">
                <FaPlus /> New job
              </Link>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <StatTile value={data ? data.open : "-"} label="In the garage" />
            <StatTile value={data ? data.ready : "-"} label="Ready to collect" />
            <StatTile value={data ? data.done : "-"} label="Delivered" />
          </div>
        </div>
      </div>

      <div className="container">
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <div className="relative min-w-60 flex-1">
            <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              className="w-full rounded-full border border-gray-200 bg-white py-2 pl-9 pr-4 shadow-sm"
              placeholder="Search job no., plate, phone, name"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <select className="rounded-full border border-gray-200 bg-white px-4 py-2 shadow-sm" value={sort} onChange={(e) => setSort(e.target.value)}>
            {SORTS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {chips.map(([value, label, n]) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setData(null);
                setFilter(value);
              }}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold cursor-pointer ${
                filter === value ? "bg-secondary text-white" : "bg-white text-[#0A3D6E] shadow"
              }`}
            >
              {label} <span className={filter === value ? "text-white/80" : "text-gray-400"}>{n}</span>
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data === null ? (
            <div className="col-span-full flex justify-center py-10">
              <LoadingSvg className="size-14" />
            </div>
          ) : jobs.length === 0 ? (
            <div className="col-span-full rounded-2xl bg-white p-10 text-center text-gray-500 shadow-md">
              {query ? "No job matches the search." : filter === "ACTIVE" ? "No vehicle in the garage. Tap New job when one comes in." : "No jobs here."}
            </div>
          ) : (
            jobs.map((j) => (
              <Link key={j.id} href={`/business/jobs/${j.id}`}>
                <JobCard job={j} />
              </Link>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
