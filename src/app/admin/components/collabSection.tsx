"use client";

import { createCollabs, deleteCollab, getCollabs, searchBusinesses, updateCollabNote } from "@/api/admin";
import { BUSINESS_STATUS_LABEL, BUSINESS_TYPE_LABEL } from "@/api/business";
import { apiErrorMessage } from "@/api/config";
import DeleteBtn from "@/app/components/crudOperationBtns/deleteBtn";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";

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

  const sideCell = (s: Side, type: string) => {
    const warn = warning(s, type);
    return (
      <>
        <div className="font-medium">{s.name}</div>
        <div className="text-xs text-gray-500">
          {s.phone ?? "-"}
          {s.businessLocation ? ` · ${s.businessLocation}` : ""}
        </div>
        {warn && <span className="text-xs px-2 py-0.5 rounded bg-yellow-100 text-yellow-800">{warn}</span>}
      </>
    );
  };

  const shown = rideFilter ? collabs.filter((c) => String(c.rideBusiness.businessId) === rideFilter) : collabs;

  // Ride businesses in the list (also ones no longer approved), for the filter
  const rideFilterOptions = useMemo(() => {
    const seen = new Map<number, string>();
    collabs.forEach((c) => seen.set(c.rideBusiness.businessId, c.rideBusiness.name));
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [collabs]);

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <LoadingSvg />
      </div>
    );
  }

  return (
    <>
      <form onSubmit={handleCreate} className="mb-4 bg-white p-4 rounded-xl shadow">
        <h3 className="h6 mb-3">New collab</h3>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-3">
            <label className="flex flex-col text-sm">
              Ride-sharing business
              <select className="form-control py-2!" value={rideId} onChange={(e) => pickRide(e.target.value)}>
                <option value="">Choose...</option>
                {rideBusinesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.businessName}
                  </option>
                ))}
              </select>
            </label>
            {rideBusinesses.length === 0 && (
              <p className="text-xs text-yellow-700">
                No approved business with type &quot;{TYPE_LABEL.RIDE_SHARING}&quot;. Set the type on the
                Businesses page.
              </p>
            )}
            <label className="flex flex-col text-sm">
              Note (optional)
              <textarea
                className="form-control py-2!"
                rows={3}
                maxLength={500}
                placeholder="e.g. what was agreed"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          </div>

          <div className="flex flex-col text-sm">
            <div className="flex items-center justify-between">
              <span>Garages ({garageIds.length} chosen)</span>
              <input
                type="text"
                className="form-control py-1! text-xs! max-w-44"
                placeholder="Search garage"
                value={garageSearch}
                onChange={(e) => setGarageSearch(e.target.value)}
              />
            </div>
            <div className="mt-1 max-h-52 overflow-y-auto border border-secondary/20 rounded p-2">
              {!rideId ? (
                <p className="text-gray-500 text-center py-4">Choose the ride-sharing business first.</p>
              ) : garageOptions.length === 0 ? (
                <p className="text-gray-500 text-center py-4">
                  {garages.length === 0
                    ? `No approved business with type "${TYPE_LABEL.GARAGE}".`
                    : "No more garages to add."}
                </p>
              ) : (
                garageOptions.map((g) => (
                  <label
                    key={g.id}
                    className="flex items-center gap-2 px-2 py-1 rounded hover:bg-gray-100 cursor-pointer"
                  >
                    <input type="checkbox" checked={garageIds.includes(g.id)} onChange={() => toggleGarage(g.id)} />
                    {g.businessName}
                    {g.businessLocation && <span className="text-xs text-gray-400">{g.businessLocation}</span>}
                  </label>
                ))
              )}
            </div>
            {rideId && linkedGarageIds.size > 0 && (
              <p className="text-xs text-gray-500 mt-1">
                {linkedGarageIds.size} garage{linkedGarageIds.size === 1 ? "" : "s"} already linked (hidden).
              </p>
            )}
          </div>
        </div>
        <button type="submit" className="btn btn-primary py-2 mt-3" disabled={saving}>
          Create collab
        </button>
      </form>

      <div className="mb-3 flex flex-wrap gap-3 items-center justify-between">
        <p className="text-sm text-gray-500">
          Total: <span className="font-semibold text-primary">{shown.length}</span> collabs
        </p>
        <label className="flex items-center gap-2 text-sm">
          Ride-sharing business
          <select className="form-control py-1!" value={rideFilter} onChange={(e) => setRideFilter(e.target.value)}>
            <option value="">All</option>
            {rideFilterOptions.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="rounded-xl bg-white px-3 lg:px-6 py-6 shadow">
        <div className="overflow-x-auto">
          <table className="min-w-full w-full border-collapse text-sm">
            <thead className="bg-secondary/20 text-secondary">
              <tr>
                <th className="px-4 py-3 text-start">S.No.</th>
                <th className="px-4 py-3 text-start">Ride-sharing</th>
                <th className="px-4 py-3 text-start">Garage</th>
                <th className="px-4 py-3 text-start">Note</th>
                <th className="px-4 py-3 text-start">Created</th>
                <th className="px-4 py-3 text-start">Actions</th>
              </tr>
            </thead>
            <tbody className="text-gray-700">
              {shown.length === 0 ? (
                <tr>
                  <td colSpan={6} className="pt-6 text-center text-gray-500">
                    No collabs yet. Create one above.
                  </td>
                </tr>
              ) : (
                shown.map((c, i) => (
                  <tr key={c.id} className="border-b border-secondary/20 hover:bg-gray-300/20 align-top">
                    <td className="px-4 py-3">{i + 1}</td>
                    <td className="px-4 py-3">{sideCell(c.rideBusiness, "RIDE_SHARING")}</td>
                    <td className="px-4 py-3">{sideCell(c.garageBusiness, "GARAGE")}</td>
                    <td className="px-4 py-3 max-w-64">
                      {editing?.id === c.id ? (
                        <div className="flex flex-col gap-1">
                          <textarea
                            className="form-control py-1! text-xs!"
                            rows={2}
                            maxLength={500}
                            value={editing.note}
                            onChange={(e) => setEditing({ id: c.id, note: e.target.value })}
                          />
                          <div className="flex gap-2">
                            <button className="btn btn-primary py-0.5! px-2! text-xs" onClick={saveNote}>
                              Save
                            </button>
                            <button className="btn py-0.5! px-2! text-xs" onClick={() => setEditing(null)}>
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <span className="whitespace-pre-wrap">{c.note || <span className="text-gray-400">-</span>}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {c.createdAt ? new Date(c.createdAt).toLocaleDateString() : "-"}
                      {c.createdByAdminId != null && (
                        <div className="text-xs text-gray-500">by admin #{c.createdByAdminId}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-3 items-center">
                        <button
                          className="text-xs underline text-secondary hover:text-primary cursor-pointer"
                          onClick={() => setEditing({ id: c.id, note: c.note ?? "" })}
                        >
                          Edit note
                        </button>
                        <DeleteBtn
                          deleteText="Delete"
                          className="text-xs"
                          confirmTitle={`End collab ${c.rideBusiness.name} ↔ ${c.garageBusiness.name}?`}
                          onConfirm={() => handleDelete(c)}
                        />
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
