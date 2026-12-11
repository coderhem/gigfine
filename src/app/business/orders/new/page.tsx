"use client";

import { apiErrorMessage } from "@/api/config";
import { createOrder, deleteDraft, getDraft, getMyGarages, saveDraft } from "@/api/serviceOrders";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { FaArrowLeft, FaCheck, FaCloud, FaCloudUploadAlt, FaPaperPlane } from "react-icons/fa";
import {
  gradient,
  RiderEditor,
  toApiRider,
  useOrderBusiness,
  type BusinessRef,
  type RiderInput,
} from "../_components/orderUi";

type Save = "new" | "saving" | "saved" | "failed" | "editing";

// New service order (ride-sharing business). Every change is saved as a draft on the server
// (Redis) a moment later, so several orders can be typed at once and continued later
// (/business/orders/new?draft=<id>). Send = the order is made and the draft deleted.
export default function NewOrder() {
  const { user, view, loading } = useOrderBusiness();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [title, setTitle] = useState("Free servicing");
  const [description, setDescription] = useState("");
  const [garages, setGarages] = useState<BusinessRef[] | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [riders, setRiders] = useState<RiderInput[]>([]);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [save, setSave] = useState<Save>("new");
  const [sending, setSending] = useState(false);

  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saving = useRef<Promise<void> | null>(null);
  const latest = useRef({ title, description, picked, riders, draftId });
  useEffect(() => {
    latest.current = { title, description, picked, riders, draftId };
  }, [title, description, picked, riders, draftId]);

  // Load garages and the draft (?draft=id) once
  useEffect(() => {
    if (view !== "ride") return;
    const id = new URLSearchParams(window.location.search).get("draft");
    Promise.all([getMyGarages(), id ? getDraft(id) : Promise.resolve(null)])
      .then(([list, draft]) => {
        setGarages(list ?? []);
        if (draft) {
          setDraftId(draft.id);
          setTitle(draft.title ?? "");
          setDescription(draft.description ?? "");
          setPicked(draft.garageBusinessIds ?? []);
          setRiders(draft.riders ?? []);
          setSave("saved");
        } else if (list?.length === 1) {
          setPicked([list[0].businessId]);
        }
      })
      .catch((err) => {
        toast.error(apiErrorMessage(err, "Failed to load"));
        setGarages([]);
      })
      .finally(() => setReady(true));
  }, [view]);

  const doSave = useCallback(async () => {
    if (saving.current) {
      await saving.current;
      if (!dirty.current) return;
    }
    dirty.current = false;
    const s = latest.current;
    setSave("saving");
    const run = (async () => {
      try {
        const saved = await saveDraft({
          id: s.draftId,
          title: s.title,
          description: s.description,
          garageBusinessIds: s.picked,
          riders: s.riders.map(toApiRider),
        });
        setDraftId(saved.id);
        latest.current.draftId = saved.id;
        setSave(dirty.current ? "editing" : "saved");
      } catch {
        dirty.current = true;
        setSave("failed");
      }
    })();
    saving.current = run;
    await run;
    saving.current = null;
  }, []);

  // Any change → save 1.2 s after the last one. The run when loading finishes is not a change.
  const settled = useRef(false);
  useEffect(() => {
    if (!ready) return;
    if (!settled.current) {
      settled.current = true;
      return;
    }
    dirty.current = true;
    setSave("editing");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(doSave, 1200);
  }, [ready, title, description, picked, riders, doSave]);

  // Save before leaving the page
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      if (timer.current) clearTimeout(timer.current);
      if (dirty.current) void doSave();
    };
  }, [doSave]);

  const send = async () => {
    const problem = !title.trim()
      ? "Write what the riders get (step 1)."
      : picked.length === 0
        ? "Choose at least one garage (step 2)."
        : riders.length === 0
          ? "Add at least one rider (step 3)."
          : null;
    if (problem) return toast.error(problem);
    if (timer.current) clearTimeout(timer.current);
    setSending(true);
    try {
      const order = await createOrder({
        title,
        description: description.trim() || null,
        garageBusinessIds: picked,
        riders: riders.map(toApiRider),
        draftId: latest.current.draftId,
      });
      dirty.current = false;
      toast.success(`Order sent. ${picked.length} garage${picked.length === 1 ? " is" : "s are"} asked to accept.`);
      router.push(`/business/orders/${order.id}`);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to send the order"));
    } finally {
      setSending(false);
    }
  };

  const removeDraft = async () => {
    if (!confirm("Delete this draft?")) return;
    if (timer.current) clearTimeout(timer.current);
    dirty.current = false;
    try {
      if (latest.current.draftId) await deleteDraft(latest.current.draftId);
      router.push("/business/orders");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to delete the draft"));
    }
  };

  if (loading || !user || (view === "ride" && !ready)) {
    return <LoadingSvg className="absolute left-1/2 top-1/2 -translate-1/2 size-20" />;
  }
  if (view !== "ride") {
    return <p className="py-16 text-center text-gray-500">Only a ride-sharing business makes service orders.</p>;
  }

  const saveLabel: Record<Save, [string, React.ReactNode]> = {
    new: ["New", <FaCloud key="i" />],
    editing: ["Editing…", <FaCloud key="i" />],
    saving: ["Saving…", <FaCloudUploadAlt key="i" />],
    saved: ["Draft saved", <FaCheck key="i" />],
    failed: ["Not saved — retry", <FaCloud key="i" />],
  };

  const step = (n: number, title: string, sub?: string) => (
    <div className="mb-4 flex items-center gap-3">
      <span className={`${gradient} inline-flex size-8 items-center justify-center rounded-full text-sm font-extrabold text-white`}>
        {n}
      </span>
      <div>
        <div className="text-lg font-extrabold text-[#0A3D6E]">{title}</div>
        {sub && <div className="text-xs text-gray-500">{sub}</div>}
      </div>
    </div>
  );

  return (
    <section className="pb-28">
      <div className={`${gradient} py-8 rounded-b-[2rem]`}>
        <div className="container flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/business/orders" className="flex items-center gap-2 text-sm text-white/80 hover:text-white">
              <FaArrowLeft /> Service orders
            </Link>
            <h2 className="h3 mb-0 mt-2 text-white">{draftId ? "Draft order" : "New order"}</h2>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => save === "failed" && doSave()}
              className="flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-sm text-white"
            >
              {saveLabel[save][1]} {saveLabel[save][0]}
            </button>
            {draftId && (
              <button type="button" className="text-sm text-white/80 underline cursor-pointer" onClick={removeDraft}>
                Delete draft
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="container mt-8 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-6">
          <div className="rounded-2xl bg-white p-6 shadow-md">
            {step(1, "What riders get", "e.g. Bike wash, Mobil change, Full service")}
            <label className="flex flex-col text-sm">
              Title *
              <input className="form-control py-2!" maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="mt-3 flex flex-col text-sm">
              Details (optional)
              <textarea
                className="form-control"
                rows={3}
                maxLength={2000}
                placeholder="e.g. Engine oil change, wash, brake check"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-md">
            {step(2, "Partner garages", "Each garage is asked to accept; riders are told once one does")}
            {garages && garages.length === 0 ? (
              <p className="text-sm text-gray-500">
                You have no partner garage yet. GIGFINE links your business with garages; contact us to add one.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {(garages ?? []).map((g) => {
                  const on = picked.includes(g.businessId);
                  return (
                    <button
                      key={g.businessId}
                      type="button"
                      onClick={() =>
                        setPicked((p) => (on ? p.filter((x) => x !== g.businessId) : [...p, g.businessId]))
                      }
                      className={`rounded-full border px-4 py-2 text-sm font-semibold cursor-pointer ${
                        on ? "border-secondary bg-secondary text-white" : "border-gray-200 bg-white text-[#0A3D6E]"
                      }`}
                    >
                      {on && <FaCheck className="mr-1 inline" size={11} />}
                      {g.name}
                      {g.businessLocation && <span className={`ml-1 text-xs ${on ? "text-white/80" : "text-gray-400"}`}>{g.businessLocation}</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-md">
          {step(3, `Riders (${riders.length})`, "Search by phone or vehicle number, type them in, or paste a list")}
          <RiderEditor riders={riders} onChange={setRiders} />
        </div>
      </div>

      <div className="fixed bottom-0 left-[var(--shell-left,0px)] right-0 z-20 border-t bg-white/95 backdrop-blur">
        <div className="container flex items-center justify-between gap-3 py-3">
          <div>
            <div className="font-extrabold text-[#0A3D6E]">
              {riders.length} rider{riders.length === 1 ? "" : "s"} · {picked.length} garage{picked.length === 1 ? "" : "s"}
            </div>
            <div className="text-xs text-gray-500">Saved as a draft until you send</div>
          </div>
          <button type="button" className="btn btn-primary py-2.5 px-6 flex items-center gap-2" onClick={send} disabled={sending}>
            <FaPaperPlane /> {sending ? "Sending…" : "Send order"}
          </button>
        </div>
      </div>
    </section>
  );
}
