"use client";

import { createCollabs, deleteCollab, getCollabs, searchBusinesses, updateCollabNote } from "@/api/admin";
import { BUSINESS_STATUS_LABEL, BUSINESS_TYPE_LABEL } from "@/api/business";
import { apiErrorMessage } from "@/api/config";
import DeleteBtn from "@/app/components/crudOperationBtns/deleteBtn";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import {
  Avatar,
  btnMain,
  btnOutline,
  Card,
  DataTable,
  Field,
  FilterBar,
  inputCls,
  KpiCard,
  KpiRow,
  labelCls,
  StatusBadge,
  tdCls,
} from "@/app/components/ui/panel";
import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { FaCarSide, FaEdit, FaExclamationTriangle, FaHandshake, FaPlus, FaSearch, FaTools } from "react-icons/fa";

const TYPE_LABEL = BUSINESS_TYPE_LABEL as Record<string, string>;
const STATUS_LABEL = BUSINESS_STATUS_LABEL as Record<string, string>;

type Side = {
  businessId: number;
  userId: number;
  name: string;
  phone: string | null;
  businessLocation: string | null;
  type: string | null;
  status: string;
};

type Collab = {
  id: number;
  rideBusiness: Side;
  garageBusiness: Side;
  note: string | null;
  createdByAdminId: number | null;
  createdAt: string;
};

type Business = { id: number; businessName: string; businessLocation?: string; type?: string | null };

// Ride-sharing business (Yango...) <-> garage businesses. Later its service orders can only go to
// these garages. Only APPROVED businesses of the right type can be linked; delete ends a collab.
export default function CollabSection() {
  const [collabs, setCollabs] = useState<Collab[]>([]);
  const [rideBusinesses, setRideBusinesses] = useState<Business[]>([]);
  const [garages, setGarages] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);

  // Create form
  const [rideId, setRideId] = useState("");
  const [garageIds, setGarageIds] = useState<number[]>([]);
  const [garageSearch, setGarageSearch] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  // List filter + note editing
  const [rideFilter, setRideFilter] = useState("");
  const [editing, setEditing] = useState<{ id: number; note: string } | null>(null);

  useEffect(() => {
    Promise.all([
      getCollabs(),
      searchBusinesses({ status: "APPROVED", sortBy: "name", direction: "asc" }),
    ])
      .then(([list, approved]: [Collab[], Business[]]) => {
        setCollabs(list);
        setRideBusinesses(approved.filter((b) => b.type === "RIDE_SHARING"));
        setGarages(approved.filter((b) => b.type === "GARAGE"));
      })
      .catch((err) => toast.error(apiErrorMessage(err, "Failed to load collabs")))
      .finally(() => setLoading(false));
  }, []);

  // Garages the chosen ride business already works with are not offered again
  const linkedGarageIds = useMemo(
    () =>
      new Set(
        collabs
          .filter((c) => String(c.rideBusiness.businessId) === rideId)
          .map((c) => c.garageBusiness.businessId),
      ),
    [collabs, rideId],
  );

  const garageOptions = garages.filter(
    (g) =>
      !linkedGarageIds.has(g.id) &&
      `${g.businessName} ${g.businessLocation ?? ""}`.toLowerCase().includes(garageSearch.trim().toLowerCase()),
  );

  const toggleGarage = (id: number) =>
    setGarageIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const pickRide = (id: string) => {
    setRideId(id);
    setGarageIds([]);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rideId) {
      toast.error("Choose the ride-sharing business");
      return;
    }
    if (garageIds.length === 0) {
      toast.error("Choose at least one garage");
      return;
    }
    setSaving(true);
    try {
      const made: Collab[] = await createCollabs({
        rideBusinessId: Number(rideId),
        garageBusinessIds: garageIds,
        note: note.trim() || null,
      });
      setCollabs((prev) => [...made.reverse(), ...prev]);
      toast.success(`${made.length} collab${made.length === 1 ? "" : "s"} created.`);
      setGarageIds([]);
      setNote("");
      setGarageSearch("");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to create the collab"));
    } finally {
      setSaving(false);
    }
  };

  const saveNote = async () => {
    if (!editing) return;
    try {
      const updated: Collab = await updateCollabNote(editing.id, editing.note.trim() || null);
      setCollabs((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setEditing(null);
      toast.success("Note saved.");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to save the note"));
    }
  };

  const handleDelete = async (c: Collab) => {
    try {
      await deleteCollab(c.id);
      setCollabs((prev) => prev.filter((x) => x.id !== c.id));
      toast.success(`Collab ${c.rideBusiness.name} ↔ ${c.garageBusiness.name} deleted.`);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to delete the collab"));
    }
  };

  // A side that is no longer approved or changed type since the collab was made
  const warning = (s: Side, type: string) =>
    s.status !== "APPROVED"
      ? STATUS_LABEL[s.status] ?? s.status
      : s.type !== type
        ? `now ${s.type ? TYPE_LABEL[s.type] ?? s.type : "no type"}`
        : null;

  const sideCell = (s: Side, type: string, tone: string) => {
    const warn = warning(s, type);
    return (
      <div className="flex items-start gap-2.5">
        <Avatar name={s.name} tone={tone} />
        <div className="min-w-0">
          <div className="font-semibold text-[#0A3D6E]">{s.name}</div>
          <div className="text-[11px] text-gray-400">
            {s.phone ?? "—"}
            {s.businessLocation ? ` · ${s.businessLocation}` : ""}
          </div>
          {warn && <div className="mt-1"><StatusBadge tone="amber">{warn}</StatusBadge></div>}
        </div>
      </div>
    );
  };

  const shown = rideFilter ? collabs.filter((c) => String(c.rideBusiness.businessId) === rideFilter) : collabs;

  // Ride businesses in the list (also ones no longer approved), for the filter
  const rideFilterOptions = useMemo(() => {
    const seen = new Map<number, string>();
    collabs.forEach((c) => seen.set(c.rideBusiness.businessId, c.rideBusiness.name));
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [collabs]);

  const garageCount = useMemo(() => new Set(collabs.map((c) => c.garageBusiness.businessId)).size, [collabs]);
  const attention = collabs.filter(
    (c) => warning(c.rideBusiness, "RIDE_SHARING") || warning(c.garageBusiness, "GARAGE"),
  ).length;

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <LoadingSvg />
      </div>
    );
  }

  return (
    <div className="panel animate-fadeIn">
      <KpiRow>
        <KpiCard icon={<FaHandshake size={16} />} label="Collabs" value={collabs.length} hint="ride-sharing ↔ garage links" />
        <KpiCard icon={<FaCarSide size={16} />} label="Ride-sharing" value={rideFilterOptions.length}
          hint={`${rideBusinesses.length} approved in total`} />
        <KpiCard icon={<FaTools size={16} />} label="Garages linked" value={garageCount}
          hint={`${garages.length} approved in total`} tone="bg-green-50 text-green-700" />
        <KpiCard icon={<FaExclamationTriangle size={15} />} label="Needs a look" value={attention}
          hint={attention ? "not approved or type changed" : "all fine"}
          tone={attention ? "bg-amber-50 text-amber-700" : "bg-gray-100 text-gray-400"} />
      </KpiRow>

      <Card title="New collab" subtitle="Only these garages get the company's service orders.">
        <form onSubmit={handleCreate}>
          <div className="grid gap-5 md:grid-cols-2">
            <div className="flex flex-col gap-4">
              <Field label="Ride-sharing business">
                <select className={inputCls} value={rideId} onChange={(e) => pickRide(e.target.value)}>
                  <option value="">Choose…</option>
                  {rideBusinesses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.businessName}
                    </option>
                  ))}
                </select>
              </Field>
              {rideBusinesses.length === 0 && (
                <p className="mb-0 text-[12px] text-amber-700">
                  No approved business with type &quot;{TYPE_LABEL.RIDE_SHARING}&quot;. Set the type on the Businesses page.
                </p>
              )}
              <Field label="Note (optional)">
                <textarea
                  className={`${inputCls} h-auto py-2`}
                  rows={3}
                  maxLength={500}
                  placeholder="e.g. what was agreed"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </Field>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-end justify-between gap-3">
                <span className={labelCls}>
                  Garages <span className="text-secondary">({garageIds.length} chosen)</span>
                </span>
                <div className="relative w-48">
                  <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={12} />
                  <input
                    type="text"
                    className={`${inputCls} h-[32px] pl-8 text-[12px]`}
                    placeholder="Search garage"
                    value={garageSearch}
                    onChange={(e) => setGarageSearch(e.target.value)}
                  />
                </div>
              </div>
              <div className="max-h-56 overflow-y-auto rounded-lg border border-gray-200 bg-gray-50 p-2">
                {!rideId ? (
                  <p className="mb-0 py-6 text-center text-[13px] text-gray-400">Choose the ride-sharing business first.</p>
                ) : garageOptions.length === 0 ? (
                  <p className="mb-0 py-6 text-center text-[13px] text-gray-400">
                    {garages.length === 0
                      ? `No approved business with type "${TYPE_LABEL.GARAGE}".`
                      : "No more garages to add."}
                  </p>
                ) : (
                  garageOptions.map((g) => {
                    const on = garageIds.includes(g.id);
                    return (
                      <label
                        key={g.id}
                        className={`mb-1 flex cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-2 text-[13px] transition-all last:mb-0 ${
                          on ? "border-secondary/40 bg-secondary/5" : "border-transparent bg-white hover:border-gray-200"
                        }`}
                      >
                        <input type="checkbox" className="accent-[#0c589c]" checked={on} onChange={() => toggleGarage(g.id)} />
                        <span className="font-medium text-[#0A3D6E]">{g.businessName}</span>
                        {g.businessLocation && <span className="text-[11px] text-gray-400">{g.businessLocation}</span>}
                      </label>
                    );
                  })
                )}
              </div>
              {rideId && linkedGarageIds.size > 0 && (
                <p className="mb-0 text-[11px] text-gray-400">
                  {linkedGarageIds.size} garage{linkedGarageIds.size === 1 ? "" : "s"} already linked (hidden).
                </p>
              )}
            </div>
          </div>
          <div className="mt-4 flex justify-end border-t border-gray-100 pt-4">
            <button type="submit" className={btnMain} disabled={saving}>
              <FaPlus size={12} /> Create collab{garageIds.length > 1 ? `s (${garageIds.length})` : ""}
            </button>
          </div>
        </form>
      </Card>

      <FilterBar>
        <Field label="Ride-sharing business" className="w-full sm:w-64">
          <select className={inputCls} value={rideFilter} onChange={(e) => setRideFilter(e.target.value)}>
            <option value="">All</option>
            {rideFilterOptions.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </Field>
        <p className="mb-0 ml-auto text-[13px] text-gray-500">
          Showing <span className="font-bold text-secondary">{shown.length}</span> of {collabs.length} collabs
        </p>
      </FilterBar>

      <Card>
        <DataTable
          head={["#", "Ride-sharing", "Garage", "Note", "Created", ""]}
          empty={shown.length === 0 ? (collabs.length === 0 ? "No collabs yet. Create one above." : "No collab for this business.") : undefined}
        >
          {shown.map((c, i) => (
            <tr key={c.id} className="transition-colors hover:bg-secondary/5">
              <td className={`${tdCls} text-[11px] text-gray-400`}>{i + 1}</td>
              <td className={tdCls}>{sideCell(c.rideBusiness, "RIDE_SHARING", "bg-secondary/10 text-secondary")}</td>
              <td className={tdCls}>{sideCell(c.garageBusiness, "GARAGE", "bg-green-50 text-green-700")}</td>
              <td className={`${tdCls} max-w-64`}>
                {editing?.id === c.id ? (
                  <div className="flex flex-col gap-2">
                    <textarea
                      className={`${inputCls} h-auto py-1.5 text-[12px]`}
                      rows={2}
                      maxLength={500}
                      autoFocus
                      value={editing.note}
                      onChange={(e) => setEditing({ id: c.id, note: e.target.value })}
                    />
                    <div className="flex gap-2">
                      <button type="button" className="btn btn-primary px-3! py-1! text-[12px]" onClick={saveNote}>
                        Save
                      </button>
                      <button type="button" className={`${btnOutline} py-1 text-[12px]`} onClick={() => setEditing(null)}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <span className="whitespace-pre-wrap text-gray-600">{c.note || <span className="text-gray-300">—</span>}</span>
                )}
              </td>
              <td className={`${tdCls} whitespace-nowrap`}>
                <div>{c.createdAt ? new Date(c.createdAt).toLocaleDateString() : "—"}</div>
                {c.createdByAdminId != null && <div className="text-[11px] text-gray-400">by admin #{c.createdByAdminId}</div>}
              </td>
              <td className={`${tdCls} text-right`}>
                <div className="flex items-center justify-end gap-2">
                  <button type="button" className={btnOutline} title="Edit note" onClick={() => setEditing({ id: c.id, note: c.note ?? "" })}>
                    <FaEdit size={12} /> Note
                  </button>
                  <DeleteBtn
                    deleteText="End"
                    className="rounded-lg! border border-red-200 bg-white px-3 py-1.5 text-[13px]! font-medium text-red-600 hover:bg-red-50"
                    confirmTitle={`End collab ${c.rideBusiness.name} ↔ ${c.garageBusiness.name}?`}
                    onConfirm={() => handleDelete(c)}
                  />
                </div>
              </td>
            </tr>
          ))}
        </DataTable>
      </Card>
    </div>
  );
}
