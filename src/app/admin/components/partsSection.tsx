"use client";

import {
  createPart,
  createPartCategory,
  deletePart,
  getAdminParts,
  getPartCategories,
  mergePart,
  updatePart,
  updatePartCategory,
} from "@/api/admin";
import { apiErrorMessage } from "@/api/config";
import DeleteBtn from "@/app/components/crudOperationBtns/deleteBtn";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import { useCallback, useEffect, useMemo, useState } from "react";
import { btnDanger, KpiCard, KpiRow, tabBtn as tabCls, tabsWrap } from "@/app/components/ui/panel";
import { FaBoxOpen, FaEyeSlash, FaLayerGroup, FaUserCog } from "react-icons/fa";
import toast from "react-hot-toast";

type Vehicle = "BIKE" | "SCOOTER" | "CAR";
type Kind = "PART" | "SERVICE";
type Status = "ACTIVE" | "CUSTOM" | "HIDDEN" | "MERGED";

type Category = { id: number; name: string; sortOrder: number };

type Part = {
  id: number;
  name: string;
  categoryId: number | null;
  categoryName: string | null;
  vehicleTypes: Vehicle[];
  kind: Kind;
  unit: string;
  aliases: string[];
  status: Status;
  custom: boolean;
  createdByBusinessId: number | null;
  createdByBusinessName: string | null;
  sameNameCount: number | null;
  mergedIntoId: number | null;
  createdAt: string;
};

const VEHICLES: { key: Vehicle; label: string }[] = [
  { key: "BIKE", label: "Bike" },
  { key: "SCOOTER", label: "Scooter" },
  { key: "CAR", label: "Car" },
];
const UNITS = ["pcs", "set", "pair", "litre", "bottle", "job"];

type Tab = "review" | "catalogue" | "categories";

// The editor works on a draft; mode says what Save does
type Draft = {
  mode: "new" | "edit" | "approve";
  id?: number;
  name: string;
  categoryId: string;
  vehicleTypes: Vehicle[];
  kind: Kind;
  unit: string;
  aliases: string;
};

const vehiclesText = (v: Vehicle[]) =>
  v.length === 0 ? "All" : v.map((x) => VEHICLES.find((o) => o.key === x)?.label ?? x).join(", ");

const fetchAll = (): Promise<[Category[], Part[], Part[], Part[]]> =>
  Promise.all([getPartCategories(), getAdminParts("ACTIVE"), getAdminParts("HIDDEN"), getAdminParts("CUSTOM")]);

const splitAliases = (text: string) =>
  text
    .split(/[,\n]/)
    .map((a) => a.trim())
    .filter(Boolean);

// Parts catalogue for garage bills: one list for every vehicle (each item says which vehicles it fits).
// Garages add items they cannot find while billing; they show up under "Garage items" to approve
// (into the catalogue), merge (into an existing item, keeping the garage's word as another name) or delete.
export default function PartsSection() {
  const [tab, setTab] = useState<Tab>("review");
  const [categories, setCategories] = useState<Category[]>([]);
  const [active, setActive] = useState<Part[]>([]);
  const [hidden, setHidden] = useState<Part[]>([]);
  const [custom, setCustom] = useState<Part[]>([]);
  const [loading, setLoading] = useState(true);

  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [merging, setMerging] = useState<Part | null>(null);

  // Catalogue filters
  const [q, setQ] = useState("");
  const [catFilter, setCatFilter] = useState("");
  const [vehicleFilter, setVehicleFilter] = useState("");
  const [showHidden, setShowHidden] = useState(false);

  const apply = useCallback(([cats, a, h, c]: [Category[], Part[], Part[], Part[]]) => {
    setCategories(cats);
    setActive(a);
    setHidden(h);
    setCustom(c);
  }, []);

  // After a change
  const load = useCallback(async () => {
    try {
      apply(await fetchAll());
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to load parts"));
    }
  }, [apply]);

  useEffect(() => {
    fetchAll()
      .then(apply)
      .catch((err) => toast.error(apiErrorMessage(err, "Failed to load parts")))
      .finally(() => setLoading(false));
  }, [apply]);

  const openNew = () =>
    setDraft({ mode: "new", name: "", categoryId: catFilter, vehicleTypes: [], kind: "PART", unit: "pcs", aliases: "" });

  const openEdit = (p: Part, mode: "edit" | "approve") =>
    setDraft({
      mode,
      id: p.id,
      name: p.name,
      categoryId: p.categoryId ? String(p.categoryId) : "",
      vehicleTypes: p.vehicleTypes,
      kind: p.kind,
      unit: p.unit,
      aliases: p.aliases.join(", "),
    });

  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim()) {
      toast.error("Type the item name");
      return;
    }
    if (!draft.categoryId && draft.mode !== "edit") {
      toast.error("Choose a category");
      return;
    }
    const body = {
      name: draft.name.trim(),
      categoryId: draft.categoryId ? Number(draft.categoryId) : null,
      vehicleTypes: draft.vehicleTypes,
      kind: draft.kind,
      unit: draft.unit.trim() || "pcs",
      aliases: splitAliases(draft.aliases),
      ...(draft.mode === "approve" ? { status: "ACTIVE" } : {}),
    };
    setSaving(true);
    try {
      if (draft.mode === "new") {
        await createPart(body);
        toast.success(`${body.name} added to the catalogue.`);
      } else {
        await updatePart(draft.id, body);
        toast.success(draft.mode === "approve" ? `${body.name} is now in the catalogue.` : "Saved.");
      }
      setDraft(null);
      await load();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to save"));
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (p: Part, status: "ACTIVE" | "HIDDEN") => {
    try {
      await updatePart(p.id, { status });
      toast.success(status === "HIDDEN" ? `${p.name} hidden.` : `${p.name} is back in the catalogue.`);
      await load();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to change"));
    }
  };

  const remove = async (p: Part) => {
    try {
      await deletePart(p.id);
      setCustom((prev) => prev.filter((x) => x.id !== p.id));
      toast.success(`${p.name} deleted.`);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to delete"));
    }
  };

  const doMerge = async (target: Part) => {
    if (!merging) return;
    try {
      await mergePart(merging.id, target.id);
      toast.success(`${merging.name} merged into ${target.name}.`);
      setMerging(null);
      await load();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to merge"));
    }
  };

  const shownCatalogue = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (showHidden ? hidden : active).filter(
      (p) =>
        (!catFilter || String(p.categoryId) === catFilter) &&
        (!vehicleFilter || p.vehicleTypes.length === 0 || p.vehicleTypes.includes(vehicleFilter as Vehicle)) &&
        (!term || [p.name, ...p.aliases].some((n) => n.toLowerCase().includes(term))),
    );
  }, [active, hidden, showHidden, q, catFilter, vehicleFilter]);

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <LoadingSvg />
      </div>
    );
  }

  const tabBtn = (key: Tab, label: string) => (
    <button
      key={key}
      onClick={() => setTab(key)}
      className={tabCls(tab === key)}
    >
      {label}
    </button>
  );

  return (
    <>
      <KpiRow>
        <KpiCard icon={<FaBoxOpen size={15} />} label="Catalogue items" value={active.length} hint="garages pick from these" />
        <KpiCard icon={<FaUserCog size={15} />} label="Garage items" value={custom.length} hint="added by garages, to review"
          tone={custom.length ? "bg-amber-50 text-amber-700" : "bg-gray-100 text-gray-400"} />
        <KpiCard icon={<FaEyeSlash size={15} />} label="Hidden" value={hidden.length} tone="bg-gray-100 text-gray-500" />
        <KpiCard icon={<FaLayerGroup size={15} />} label="Categories" value={categories.length} tone="bg-green-50 text-green-700" />
      </KpiRow>

      <div className={tabsWrap}>
        {tabBtn("review", `Garage items${custom.length ? ` (${custom.length})` : ""}`)}
        {tabBtn("catalogue", `Catalogue (${active.length})`)}
        {tabBtn("categories", `Categories (${categories.length})`)}
      </div>

      {tab === "review" && (
        <ReviewTab custom={custom} onApprove={(p) => openEdit(p, "approve")} onMerge={setMerging} onDelete={remove} />
      )}

      {tab === "catalogue" && (
        <>
          <div className="mb-5 flex flex-wrap gap-3 items-center rounded-xl border border-gray-200 bg-gray-50 p-4">
            <input
              className="form-control max-w-56"
              placeholder="Search name or other name"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <select className="form-control max-w-52" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              className="form-control max-w-36"
              value={vehicleFilter}
              onChange={(e) => setVehicleFilter(e.target.value)}
            >
              <option value="">All vehicles</option>
              {VEHICLES.map((v) => (
                <option key={v.key} value={v.key}>
                  {v.label}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1 text-sm">
              <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
              Hidden ({hidden.length})
            </label>
            <span className="text-[13px] text-gray-500 ml-auto">
              Showing <span className="font-bold text-secondary">{shownCatalogue.length}</span>
            </span>
            <button className="btn btn-primary" onClick={openNew}>
              + Add item
            </button>
          </div>

          <div className="rounded-xl bg-white px-3 lg:px-6 py-6 border border-gray-100 shadow-sm">
            <div className="overflow-x-auto">
              <table className="min-w-full w-full border-collapse text-sm">
                <thead className="border-b border-gray-200 bg-secondary/5 text-secondary">
                  <tr>
                    <th className="px-3 py-3 text-start">Item</th>
                    <th className="px-3 py-3 text-start">Category</th>
                    <th className="px-3 py-3 text-start">Vehicles</th>
                    <th className="px-3 py-3 text-start">Unit</th>
                    <th className="px-3 py-3 text-start">Other names</th>
                    <th className="px-3 py-3 text-start">Actions</th>
                  </tr>
                </thead>
                <tbody className="text-gray-700">
                  {shownCatalogue.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-[13px] text-gray-400">
                        Nothing found.
                      </td>
                    </tr>
                  ) : (
                    shownCatalogue.map((p) => (
                      <tr key={p.id} className="transition-colors hover:bg-secondary/5 align-top">
                        <td className="px-3 py-2">
                          <div className="font-medium">{p.name}</div>
                          {p.kind === "SERVICE" && (
                            <span className="inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold bg-blue-100 text-blue-800">Service</span>
                          )}
                          {p.createdByBusinessName && (
                            <div className="text-xs text-gray-400">from {p.createdByBusinessName}</div>
                          )}
                        </td>
                        <td className="px-3 py-2">{p.categoryName ?? "-"}</td>
                        <td className="px-3 py-2">{vehiclesText(p.vehicleTypes)}</td>
                        <td className="px-3 py-2">{p.unit}</td>
                        <td className="px-3 py-2 max-w-72 text-xs text-gray-500">{p.aliases.join(", ") || "-"}</td>
                        <td className="px-3 py-2">
                          <div className="flex gap-3">
                            <button
                              className="inline-flex items-center rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-[12px] font-medium text-gray-700 transition-all hover:border-secondary hover:text-secondary cursor-pointer"
                              onClick={() => openEdit(p, "edit")}
                            >
                              Edit
                            </button>
                            <button
                              className="inline-flex items-center rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-[12px] font-medium text-gray-700 transition-all hover:border-secondary hover:text-secondary cursor-pointer"
                              onClick={() => setStatus(p, p.status === "HIDDEN" ? "ACTIVE" : "HIDDEN")}
                            >
                              {p.status === "HIDDEN" ? "Show" : "Hide"}
                            </button>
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
      )}

      {tab === "categories" && <CategoriesTab categories={categories} active={active} onChanged={load} />}

      {draft && (
        <div className="fixed inset-0 z-[1000] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-lg w-full max-w-lg p-5 max-h-[90vh] overflow-y-auto">
            <h3 className="h6 mb-3">
              {draft.mode === "new" ? "New catalogue item" : draft.mode === "approve" ? "Add to catalogue" : "Edit item"}
            </h3>
            <div className="flex flex-col gap-3 text-sm">
              <label className="flex flex-col">
                Name
                <input
                  className="form-control py-2!"
                  maxLength={80}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </label>
              <label className="flex flex-col">
                Category
                <select
                  className="form-control py-2!"
                  value={draft.categoryId}
                  onChange={(e) => setDraft({ ...draft, categoryId: e.target.value })}
                >
                  <option value="">Choose...</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <div>
                Vehicles <span className="text-xs text-gray-500">(none ticked = every vehicle)</span>
                <div className="flex gap-4 mt-1">
                  {VEHICLES.map((v) => (
                    <label key={v.key} className="flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={draft.vehicleTypes.includes(v.key)}
                        onChange={() =>
                          setDraft({
                            ...draft,
                            vehicleTypes: draft.vehicleTypes.includes(v.key)
                              ? draft.vehicleTypes.filter((x) => x !== v.key)
                              : [...draft.vehicleTypes, v.key],
                          })
                        }
                      />
                      {v.label}
                    </label>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col">
                  Type
                  <select
                    className="form-control py-2!"
                    value={draft.kind}
                    onChange={(e) => setDraft({ ...draft, kind: e.target.value as Kind })}
                  >
                    <option value="PART">Part / fluid</option>
                    <option value="SERVICE">Labour / service</option>
                  </select>
                </label>
                <label className="flex flex-col">
                  Unit
                  <input
                    className="form-control py-2!"
                    list="part-units"
                    maxLength={20}
                    value={draft.unit}
                    onChange={(e) => setDraft({ ...draft, unit: e.target.value })}
                  />
                  <datalist id="part-units">
                    {UNITS.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </label>
              </div>
              <label className="flex flex-col">
                Other names <span className="text-xs text-gray-500">(comma separated, e.g. mobil, motor oil)</span>
                <textarea
                  className="form-control py-2!"
                  rows={2}
                  value={draft.aliases}
                  onChange={(e) => setDraft({ ...draft, aliases: e.target.value })}
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 mt-4">
              <button className="btn py-1.5!" onClick={() => setDraft(null)} disabled={saving}>
                Cancel
              </button>
              <button className="btn btn-primary py-1.5!" onClick={save} disabled={saving}>
                {draft.mode === "approve" ? "Add to catalogue" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {merging && <MergeDialog source={merging} active={active} onPick={doMerge} onClose={() => setMerging(null)} />}
    </>
  );
}

function ReviewTab({
  custom,
  onApprove,
  onMerge,
  onDelete,
}: {
  custom: Part[];
  onApprove: (p: Part) => void;
  onMerge: (p: Part) => void;
  onDelete: (p: Part) => void;
}) {
  return (
    <div className="rounded-xl bg-white px-3 lg:px-6 py-6 border border-gray-100 shadow-sm">
      <p className="text-sm text-gray-500 mb-3">
        Items garages typed while billing because they were not in the catalogue. Only that garage sees them until
        you add them to the catalogue or merge them into an existing item. Most typed first.
      </p>
      <div className="overflow-x-auto">
        <table className="min-w-full w-full border-collapse text-sm">
          <thead className="border-b border-gray-200 bg-secondary/5 text-secondary">
            <tr>
              <th className="px-3 py-3 text-start">Item</th>
              <th className="px-3 py-3 text-start">Garage</th>
              <th className="px-3 py-3 text-start">Typed by</th>
              <th className="px-3 py-3 text-start">Vehicles · unit</th>
              <th className="px-3 py-3 text-start">Added</th>
              <th className="px-3 py-3 text-start">Actions</th>
            </tr>
          </thead>
          <tbody className="text-gray-700">
            {custom.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-[13px] text-gray-400">
                  Nothing to review.
                </td>
              </tr>
            ) : (
              custom.map((p) => (
                <tr key={p.id} className="transition-colors hover:bg-secondary/5 align-top">
                  <td className="px-3 py-2">
                    <div className="font-medium">{p.name}</div>
                    {p.categoryName && <div className="text-xs text-gray-400">{p.categoryName}</div>}
                  </td>
                  <td className="px-3 py-2">{p.createdByBusinessName ?? `#${p.createdByBusinessId}`}</td>
                  <td className="px-3 py-2">
                    {(p.sameNameCount ?? 1) > 1 ? (
                      <span className="inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold bg-yellow-100 text-yellow-800">
                        {p.sameNameCount} garages
                      </span>
                    ) : (
                      "1 garage"
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {vehiclesText(p.vehicleTypes)} · {p.unit}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {p.createdAt ? new Date(p.createdAt).toLocaleDateString() : "-"}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex gap-3 items-center">
                      <button
                        className="inline-flex items-center rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-[12px] font-medium text-gray-700 transition-all hover:border-secondary hover:text-secondary cursor-pointer"
                        onClick={() => onApprove(p)}
                      >
                        Add to catalogue
                      </button>
                      <button
                        className="inline-flex items-center rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-[12px] font-medium text-gray-700 transition-all hover:border-secondary hover:text-secondary cursor-pointer"
                        onClick={() => onMerge(p)}
                      >
                        Merge into…
                      </button>
                      <DeleteBtn
                        deleteText="Delete"
                        className={btnDanger}
                        confirmTitle={`Delete "${p.name}"? The garage will no longer see it.`}
                        onConfirm={() => onDelete(p)}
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
  );
}

function MergeDialog({
  source,
  active,
  onPick,
  onClose,
}: {
  source: Part;
  active: Part[];
  onPick: (p: Part) => void;
  onClose: () => void;
}) {
  // Start with the first word of the garage's name, it usually finds the right item
  const [q, setQ] = useState(source.name.split(" ")[0] ?? "");
  const term = q.trim().toLowerCase();
  const list = active
    .filter((p) => !term || [p.name, ...p.aliases].some((n) => n.toLowerCase().includes(term)))
    .slice(0, 50);
  return (
    <div className="fixed inset-0 z-[1000] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-lg w-full max-w-lg p-5">
        <h3 className="h6 mb-1">Merge &quot;{source.name}&quot; into…</h3>
        <p className="text-xs text-gray-500 mb-3">
          &quot;{source.name}&quot; becomes another name of the item you pick, so garages typing it get that item.
        </p>
        <input className="form-control py-2! mb-2" autoFocus value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="max-h-72 overflow-y-auto border border-secondary/20 rounded">
          {list.length === 0 ? (
            <p className="text-gray-500 text-center py-4 text-sm">No catalogue item matches.</p>
          ) : (
            list.map((p) => (
              <button
                key={p.id}
                className="w-full text-start px-3 py-2 text-sm hover:bg-gray-100 cursor-pointer border-b border-secondary/10"
                onClick={() => onPick(p)}
              >
                <span className="font-medium">{p.name}</span>
                <span className="text-xs text-gray-500"> · {p.categoryName}</span>
                {p.aliases.length > 0 && <div className="text-xs text-gray-400">{p.aliases.join(", ")}</div>}
              </button>
            ))
          )}
        </div>
        <div className="flex justify-end mt-3">
          <button className="btn py-1.5!" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

function CategoriesTab({
  categories,
  active,
  onChanged,
}: {
  categories: Category[];
  active: Part[];
  onChanged: () => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: number; name: string; sortOrder: string } | null>(null);

  const counts = useMemo(() => {
    const m = new Map<number, number>();
    active.forEach((p) => p.categoryId && m.set(p.categoryId, (m.get(p.categoryId) ?? 0) + 1));
    return m;
  }, [active]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await createPartCategory({ name: name.trim() });
      setName("");
      toast.success("Category added.");
      await onChanged();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to add the category"));
    }
  };

  const saveEdit = async () => {
    if (!editing) return;
    try {
      await updatePartCategory(editing.id, {
        name: editing.name.trim(),
        sortOrder: editing.sortOrder.trim() === "" ? null : Number(editing.sortOrder),
      });
      setEditing(null);
      toast.success("Saved.");
      await onChanged();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to save"));
    }
  };

  return (
    <div className="rounded-xl bg-white px-3 lg:px-6 py-6 border border-gray-100 shadow-sm max-w-2xl">
      <form onSubmit={add} className="flex gap-2 mb-4">
        <input
          className="form-control py-1.5!"
          placeholder="New category name"
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="btn btn-primary py-1.5!" type="submit">
          Add
        </button>
      </form>
      <table className="min-w-full w-full border-collapse text-sm">
        <thead className="border-b border-gray-200 bg-secondary/5 text-secondary">
          <tr>
            <th className="px-3 py-2 text-start">Order</th>
            <th className="px-3 py-2 text-start">Category</th>
            <th className="px-3 py-2 text-start">Items</th>
            <th className="px-3 py-2 text-start"></th>
          </tr>
        </thead>
        <tbody>
          {categories.map((c) =>
            editing?.id === c.id ? (
              <tr key={c.id} className="border-b border-secondary/20">
                <td className="px-3 py-2">
                  <input
                    className="form-control py-1! w-20"
                    type="number"
                    value={editing.sortOrder}
                    onChange={(e) => setEditing({ ...editing, sortOrder: e.target.value })}
                  />
                </td>
                <td className="px-3 py-2">
                  <input
                    className="form-control py-1!"
                    maxLength={60}
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  />
                </td>
                <td className="px-3 py-2">{counts.get(c.id) ?? 0}</td>
                <td className="px-3 py-2 whitespace-nowrap">
                  <button className="btn btn-primary py-0.5! px-2! text-xs mr-2" onClick={saveEdit}>
                    Save
                  </button>
                  <button className="btn py-0.5! px-2! text-xs" onClick={() => setEditing(null)}>
                    Cancel
                  </button>
                </td>
              </tr>
            ) : (
              <tr key={c.id} className="transition-colors hover:bg-secondary/5">
                <td className="px-3 py-2 text-gray-500">{c.sortOrder}</td>
                <td className="px-3 py-2">{c.name}</td>
                <td className="px-3 py-2">{counts.get(c.id) ?? 0}</td>
                <td className="px-3 py-2">
                  <button
                    className="inline-flex items-center rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-[12px] font-medium text-gray-700 transition-all hover:border-secondary hover:text-secondary cursor-pointer"
                    onClick={() => setEditing({ id: c.id, name: c.name, sortOrder: String(c.sortOrder) })}
                  >
                    Edit
                  </button>
                </td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}
