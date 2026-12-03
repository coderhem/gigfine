"use client";

import { createCategory, deleteCategory, getCategories, updateCategory } from "@/api/admin";
import { BUSINESS_TYPE_LABEL } from "@/api/business";
import { apiErrorMessage } from "@/api/config";
import DeleteBtn from "@/app/components/crudOperationBtns/deleteBtn";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";

const TYPE_LABEL = BUSINESS_TYPE_LABEL as Record<string, string>;

type Category = { id: number; name: string; businessType: string | null };

const EMPTY_FORM = { name: "", businessType: "" };

// Categories = sub-kinds of a business type (GARAGE -> Car, Bike...; RIDE_SHARING -> Yango, Pathao...).
// Set on each business from the Businesses page. Type "Any type" fits every business.
export default function CategorySection() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  // Category being edited in the form; null = the form creates a new one
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  // All of them, once; the type filter is applied here so "Any type" rows can be shown on their own
  useEffect(() => {
    getCategories()
      .then(setCategories)
      .catch((err) => toast.error(apiErrorMessage(err, "Failed to load categories")))
      .finally(() => setLoading(false));
  }, []);

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) {
      toast.error("Category name is required");
      return;
    }
    const body = { name, businessType: form.businessType || null };
    setSaving(true);
    try {
      if (editingId == null) {
        const created = await createCategory(body);
        setCategories((prev) => sortByName([...prev, created]));
        toast.success(`Category "${created.name}" created.`);
      } else {
        const updated = await updateCategory(editingId, body);
        setCategories((prev) => sortByName(prev.map((c) => (c.id === updated.id ? updated : c))));
        toast.success(`Category "${updated.name}" updated.`);
      }
      resetForm();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to save the category"));
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (c: Category) => {
    setEditingId(c.id);
    setForm({ name: c.name, businessType: c.businessType ?? "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = async (c: Category) => {
    try {
      await deleteCategory(c.id);
      setCategories((prev) => prev.filter((x) => x.id !== c.id));
      if (editingId === c.id) resetForm();
      toast.success(`Category "${c.name}" deleted.`);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to delete the category"));
    }
  };

  const shown = categories.filter((c) =>
    typeFilter === "" ? true : typeFilter === "ANY" ? c.businessType == null : c.businessType === typeFilter,
  );

  return (
    <>
      <form
        onSubmit={handleSubmit}
        className="mb-4 flex flex-wrap gap-3 items-end bg-white p-4 rounded-xl shadow"
      >
        <label className="flex flex-col text-sm">
          Category name
          <input
            type="text"
            className="form-control py-2!"
            placeholder="e.g. Car, Bike, Yango"
            maxLength={100}
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          />
        </label>
        <label className="flex flex-col text-sm">
          Business type
          <select
            className="form-control py-2!"
            value={form.businessType}
            onChange={(e) => setForm((f) => ({ ...f, businessType: e.target.value }))}
          >
            <option value="">Any type</option>
            {Object.entries(TYPE_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn btn-primary py-2" disabled={saving}>
          {editingId == null ? "Add category" : "Save changes"}
        </button>
        {editingId != null && (
          <button type="button" className="btn py-2" onClick={resetForm} disabled={saving}>
            Cancel
          </button>
        )}
        <p className="w-full text-xs text-gray-500">
          A category with a business type can only be given to businesses of that type. &quot;Any
          type&quot; fits every business. A category used by businesses cannot move to another type.
        </p>
      </form>

      <div className="mb-3 flex flex-wrap gap-3 items-center justify-between">
        <p className="text-sm text-gray-500">
          Total: <span className="font-semibold text-primary">{shown.length}</span> categories
        </p>
        <label className="flex items-center gap-2 text-sm">
          Show
          <select
            className="form-control py-1!"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="">All types</option>
            {Object.entries(TYPE_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
            <option value="ANY">Any type only</option>
          </select>
        </label>
      </div>

      <div className="rounded-xl bg-white px-3 lg:px-6 py-6 shadow">
        <div className="overflow-x-auto">
          <table className="min-w-full w-full border-collapse text-sm">
            <thead className="bg-secondary/20 text-secondary">
              <tr>
                <th className="px-4 py-3 text-start">S.No.</th>
                <th className="px-4 py-3 text-start">Name</th>
                <th className="px-4 py-3 text-start">Business type</th>
                <th className="px-4 py-3 text-start">Actions</th>
              </tr>
            </thead>
            <tbody className="text-gray-700">
              {loading ? (
                <tr>
                  <td colSpan={4} className="py-6">
                    <div className="flex justify-center">
                      <LoadingSvg />
                    </div>
                  </td>
                </tr>
              ) : shown.length === 0 ? (
                <tr>
                  <td colSpan={4} className="pt-6 text-center text-gray-500">
                    No categories yet. Add one above.
                  </td>
                </tr>
              ) : (
                shown.map((c, i) => (
                  <tr
                    key={c.id}
                    className={`border-b border-secondary/20 hover:bg-gray-300/20 ${
                      editingId === c.id ? "bg-primary/10" : ""
                    }`}
                  >
                    <td className="px-4 py-3">{i + 1}</td>
                    <td className="px-4 py-3 font-medium">{c.name}</td>
                    <td className="px-4 py-3">
                      {c.businessType ? (
                        <span className="text-xs font-semibold px-2 py-1 rounded bg-secondary/10">
                          {TYPE_LABEL[c.businessType] ?? c.businessType}
                        </span>
                      ) : (
                        <span className="text-xs text-gray-500">Any type</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-3 items-center">
                        <button
                          className="text-xs underline text-secondary hover:text-primary cursor-pointer"
                          onClick={() => startEdit(c)}
                        >
                          Edit
                        </button>
                        <DeleteBtn
                          deleteText="Delete"
                          className="text-xs"
                          confirmTitle={`Delete "${c.name}"?`}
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

function sortByName(list: Category[]) {
  return [...list].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}
