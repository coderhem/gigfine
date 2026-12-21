"use client";

import {
  getBusinessDocUrlAdmin,
  getCategories,
  searchBusinesses,
  updateBusinessCategories,
  updateBusinessLocation,
  updateBusinessStatus,
  updateBusinessRentals,
  updateBusinessType,
} from "@/api/admin";
import { BUSINESS_STATUS_LABEL, BUSINESS_TYPE_LABEL } from "@/api/business";
import { apiErrorMessage } from "@/api/config";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import Pagination from "@/app/components/paginationUI/pagination";
import { mapsLink } from "@/app/rent/_components/locationMap";
import { Fancybox as NativeFancybox } from "@fancyapps/ui";
import dynamic from "next/dynamic";
import { KpiCard, KpiRow } from "@/app/components/ui/panel";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FaBuilding, FaCarSide, FaCheckCircle, FaHourglassHalf, FaTools } from "react-icons/fa";

const PER_PAGE = 10;

// Leaflet needs `window`: client only
const LocationMap = dynamic(() => import("@/app/rent/_components/locationMap"), { ssr: false });

type PinEdit = { userId: number; name: string; lat: number | null; lng: number | null };

type Category = { id: number; name: string; businessType: string | null };

// Categories of one business being picked in the modal
type CategoryEdit = {
  userId: number;
  name: string;
  type: string | null;
  options: Category[] | null; // null = loading
  selected: number[];
};

const STATUS_LABEL = BUSINESS_STATUS_LABEL as Record<string, string>;
const TYPE_LABEL = BUSINESS_TYPE_LABEL as Record<string, string>;

const STATUS_BADGE: Record<string, string> = {
  PENDING: "bg-yellow-100 text-yellow-800",
  APPROVED: "bg-green-100 text-green-800",
};

// Must match SORT_FIELDS in BusinessServiceImpl
const SORT_OPTIONS: Record<string, string> = {
  createdAt: "Applied date",
  approvedAt: "Approved date",
  name: "Business name",
  mobile: "Phone",
  registrationNo: "Registration No.",
  panNo: "PAN/VAT No.",
  ownerName: "Owner name",
  status: "Status",
};

const EMPTY_FILTERS = {
  status: "",
  name: "",
  mobile: "",
  registrationNo: "",
  panNo: "",
  sortBy: "createdAt",
  direction: "desc",
};

// Shows a registration certificate / PAN image in a lightbox (has a close button).
// type "image" is needed because a blob: URL has no file extension.
async function openDocument(fileName: string) {
  try {
    const url = await getBusinessDocUrlAdmin(fileName);
    NativeFancybox.show([{ src: url, type: "image" }], {
      on: { destroy: () => URL.revokeObjectURL(url) },
    });
  } catch (err) {
    toast.error(apiErrorMessage(err, "Failed to load document"));
  }
}

export default function BusinessSection() {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  // Business whose map pin the admin is setting / fixing
  const [pinEdit, setPinEdit] = useState<PinEdit | null>(null);
  const [savingPin, setSavingPin] = useState(false);
  // Business whose categories the admin is picking (optional for now)
  const [catEdit, setCatEdit] = useState<CategoryEdit | null>(null);
  const [savingCats, setSavingCats] = useState(false);

  const fetchBusinesses = async () => {
    setLoading(true);
    try {
      setBusinesses(await searchBusinesses(filters));
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to load businesses"));
    } finally {
      setLoading(false);
    }
  };

  // Text filters hit the backend after a short pause in typing
  useEffect(() => {
    const timer = setTimeout(fetchBusinesses, 400);
    setPage(1);
    return () => clearTimeout(timer);
  }, [filters]);

  const setFilter = (key: keyof typeof EMPTY_FILTERS, value: string) =>
    setFilters((prev) => ({ ...prev, [key]: value }));

  const handleStatus = async (userId: number, status: string) => {
    try {
      const updated = await updateBusinessStatus(userId, status);
      setBusinesses((prev) => prev.map((b) => (b.userId === userId ? updated : b)));
      toast.success(
        status === "APPROVED"
          ? "Business approved. The user now has the business role."
          : "Business moved back to pending.",
      );
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to update status"));
    }
  };

  // Picked from a <select> only, so the value always matches the backend enum. "" clears it.
  const handleType = async (userId: number, type: string) => {
    try {
      const updated = await updateBusinessType(userId, type || null);
      setBusinesses((prev) => prev.map((b) => (b.userId === userId ? updated : b)));
      toast.success(type ? `Type set to ${TYPE_LABEL[type]}.` : "Type cleared.");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to update type"));
    }
  };

  // Vehicle rentals switch: "" = default (garages on, others off), "on", "off"
  const handleRentals = async (b: { id: number; userId: number; businessName?: string }, value: string) => {
    try {
      const s = await updateBusinessRentals(b.id, value === "" ? null : value === "on");
      setBusinesses((prev) =>
        prev.map((x) => (x.id === b.id ? { ...x, rentalsEnabled: s.rentalsEnabled, rentalsSetting: s.rentalsSetting } : x)),
      );
      toast.success(`Vehicle rentals ${s.rentalsEnabled ? "on" : "off"} for ${b.businessName ?? "this business"}.`);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to change rentals"));
    }
  };

  // Offers the business type's categories + the "Any type" ones; a business without a type gets only those
  const openCategories = async (b: {
    userId: number;
    businessName: string;
    type?: string | null;
    categories?: Category[];
  }) => {
    setCatEdit({
      userId: b.userId,
      name: b.businessName,
      type: b.type ?? null,
      options: null,
      selected: (b.categories ?? []).map((c: Category) => c.id),
    });
    try {
      const all: Category[] = await getCategories(b.type ?? undefined);
      const options = b.type ? all : all.filter((c) => c.businessType == null);
      setCatEdit((prev) => (prev && prev.userId === b.userId ? { ...prev, options } : prev));
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to load categories"));
      setCatEdit(null);
    }
  };

  const toggleCategory = (id: number) =>
    setCatEdit((prev) =>
      prev
        ? {
            ...prev,
            selected: prev.selected.includes(id)
              ? prev.selected.filter((x) => x !== id)
              : [...prev.selected, id],
          }
        : prev,
    );

  const saveCategories = async () => {
    if (!catEdit) return;
    setSavingCats(true);
    try {
      const updated = await updateBusinessCategories(catEdit.userId, catEdit.selected);
      setBusinesses((prev) => prev.map((b) => (b.userId === catEdit.userId ? updated : b)));
      toast.success(catEdit.selected.length ? "Categories saved." : "Categories cleared.");
      setCatEdit(null);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to save categories"));
    } finally {
      setSavingCats(false);
    }
  };

  // lat / lng null clears the pin
  const savePin = async (lat: number | null, lng: number | null) => {
    if (!pinEdit) return;
    setSavingPin(true);
    try {
      const updated = await updateBusinessLocation(pinEdit.userId, lat, lng);
      setBusinesses((prev) => prev.map((b) => (b.userId === pinEdit.userId ? updated : b)));
      toast.success(lat == null ? "Map pin removed." : "Map pin saved.");
      setPinEdit(null);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to save the map pin"));
    } finally {
      setSavingPin(false);
    }
  };

  const textFilter = (key: keyof typeof EMPTY_FILTERS, label: string) => (
    <label className="flex flex-col text-sm">
      {label}
      <input
        type="text"
        className="form-control py-2!"
        value={filters[key]}
        onChange={(e) => setFilter(key, e.target.value)}
      />
    </label>
  );

  const docButton = (fileName: string | null, label: string) =>
    fileName ? (
      <button
        className="inline-flex items-center rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-[12px] font-medium text-gray-700 transition-all hover:border-secondary hover:text-secondary cursor-pointer"
        onClick={() => openDocument(fileName)}
      >
        {label}
      </button>
    ) : (
      <span className="text-xs text-gray-400">No {label}</span>
    );

  return (
    <>
      <KpiRow>
        <KpiCard icon={<FaBuilding size={16} />} label="Businesses" value={businesses.length} hint="matching the filters" />
        <KpiCard icon={<FaCheckCircle size={16} />} label="Approved" tone="bg-green-50 text-green-700"
          value={businesses.filter((b) => b.status === "APPROVED").length} />
        <KpiCard icon={<FaHourglassHalf size={15} />} label="Pending"
          tone={businesses.some((b) => b.status === "PENDING") ? "bg-amber-50 text-amber-700" : "bg-gray-100 text-gray-400"}
          value={businesses.filter((b) => b.status === "PENDING").length} hint="waiting for approval" />
        <KpiCard icon={<FaCarSide size={16} />} label="Ride-sharing · Garages"
          value={`${businesses.filter((b) => b.type === "RIDE_SHARING").length} · ${businesses.filter((b) => b.type === "GARAGE").length}`}
          hint={<span className="inline-flex items-center gap-1"><FaTools size={9} /> can work together</span>} />
      </KpiRow>

      <div className="mb-5 flex flex-wrap gap-4 items-end rounded-xl border border-gray-200 bg-gray-50 p-4">
        <label className="flex flex-col text-sm">
          Status
          <select
            className="form-control py-2!"
            value={filters.status}
            onChange={(e) => setFilter("status", e.target.value)}
          >
            <option value="">All</option>
            {Object.entries(STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {textFilter("name", "Business name")}
        {textFilter("mobile", "Phone")}
        {textFilter("registrationNo", "Registration No.")}
        {textFilter("panNo", "PAN/VAT No.")}
        <label className="flex flex-col text-sm">
          Sort by
          <select
            className="form-control py-2!"
            value={filters.sortBy}
            onChange={(e) => setFilter("sortBy", e.target.value)}
          >
            {Object.entries(SORT_OPTIONS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col text-sm">
          Order
          <select
            className="form-control py-2!"
            value={filters.direction}
            onChange={(e) => setFilter("direction", e.target.value)}
          >
            <option value="desc">Newest / Z-A</option>
            <option value="asc">Oldest / A-Z</option>
          </select>
        </label>
        <button className="btn py-2" onClick={() => setFilters(EMPTY_FILTERS)}>
          Clear
        </button>
      </div>

      <div className="relative rounded-xl bg-white px-3 lg:px-6 pt-6 pb-14 border border-gray-100 shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full w-full border-collapse text-sm">
            <thead className="border-b border-gray-200 bg-secondary/5 text-secondary">
              <tr>
                <th className="px-4 py-3 text-start">S.No.</th>
                <th className="px-4 py-3 text-start">Business</th>
                <th className="px-4 py-3 text-start">Type</th>
                <th className="px-4 py-3 text-start">Categories</th>
                <th className="px-4 py-3 text-start">Phone</th>
                <th className="px-4 py-3 text-start">Reg. No.</th>
                <th className="px-4 py-3 text-start">PAN/VAT No.</th>
                <th className="px-4 py-3 text-start">Location</th>
                <th className="px-4 py-3 text-start">Owner</th>
                <th className="px-4 py-3 text-start">Documents</th>
                <th className="px-4 py-3 text-start">Applied</th>
                <th className="px-4 py-3 text-start">Status</th>
              </tr>
            </thead>
            <tbody className="text-gray-700">
              {loading ? (
                <tr>
                  <td colSpan={12} className="py-6">
                    <div className="flex justify-center">
                      <LoadingSvg />
                    </div>
                  </td>
                </tr>
              ) : businesses.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-[13px] text-gray-400">
                    No businesses found.
                  </td>
                </tr>
              ) : (
                businesses
                  .slice((page - 1) * PER_PAGE, page * PER_PAGE)
                  .map((b, i) => (
                    <tr
                      key={b.id}
                      className="transition-colors hover:bg-secondary/5"
                    >
                      <td className="px-4 py-3">{(page - 1) * PER_PAGE + i + 1}</td>
                      <td className="px-4 py-3">
                        {b.businessName}
                        <div className="text-xs text-gray-500">{b.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        {/* Empty at sign-up is allowed; the admin sets it here */}
                        <select
                          className={`form-control py-1! text-xs! min-w-32 ${
                            b.type ? "" : "border-yellow-500! bg-yellow-50!"
                          }`}
                          value={b.type ?? ""}
                          onChange={(e) => handleType(b.userId, e.target.value)}
                        >
                          <option value="">Not set</option>
                          {Object.entries(TYPE_LABEL).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                        {/* Vehicle rentals (price list + rentals board): any business type can get it */}
                        <label className="mt-1.5 block text-[11px] text-gray-500">
                          Vehicle rentals{" "}
                          <span className={`font-bold ${b.rentalsEnabled ? "text-green-700" : "text-gray-400"}`}>
                            {b.rentalsEnabled ? "ON" : "OFF"}
                          </span>
                          <select
                            className="form-control py-1! text-xs! min-w-32 mt-0.5"
                            value={b.rentalsSetting == null ? "" : b.rentalsSetting ? "on" : "off"}
                            onChange={(e) => handleRentals(b, e.target.value)}
                          >
                            <option value="">Default (garages on)</option>
                            <option value="on">On</option>
                            <option value="off">Off</option>
                          </select>
                        </label>
                      </td>
                      <td className="px-4 py-3">
                        {/* Optional for now: empty is allowed */}
                        <div className="flex flex-wrap gap-1 max-w-48">
                          {(b.categories ?? []).length === 0 ? (
                            <span className="text-xs text-gray-400">None</span>
                          ) : (
                            b.categories.map((c: Category) => (
                              <span
                                key={c.id}
                                className="inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold bg-secondary/10 whitespace-nowrap"
                              >
                                {c.name}
                              </span>
                            ))
                          )}
                        </div>
                        <button
                          className="inline-flex items-center rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-[12px] font-medium text-gray-700 transition-all hover:border-secondary hover:text-secondary cursor-pointer"
                          onClick={() => openCategories(b)}
                        >
                          {(b.categories ?? []).length ? "Edit" : "Set"}
                        </button>
                      </td>
                      <td className="px-4 py-3">{b.businessPhone}</td>
                      <td className="px-4 py-3">{b.registrationNo}</td>
                      <td className="px-4 py-3">{b.panNo}</td>
                      <td className="px-4 py-3">
                        {b.businessLocation}
                        <div className="flex gap-2 text-xs">
                          {b.latitude != null ? (
                            <a href={mapsLink(b.latitude, b.longitude)} target="_blank" rel="noreferrer">
                              View pin
                            </a>
                          ) : (
                            <span className="text-yellow-700">No pin</span>
                          )}
                          <button
                            className="underline text-secondary hover:text-primary cursor-pointer"
                            onClick={() =>
                              setPinEdit({
                                userId: b.userId,
                                name: b.businessName,
                                lat: b.latitude ?? null,
                                lng: b.longitude ?? null,
                              })
                            }
                          >
                            {b.latitude != null ? "Edit pin" : "Set pin"}
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {b.ownerName}
                        <div className="text-xs text-gray-500">{b.ownerPhone}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          {docButton(b.registrationCertImage, "Reg. Certificate")}
                          {docButton(b.panImage, "PAN Card")}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {b.createdAt ? new Date(b.createdAt).toLocaleDateString() : "-"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <span
                            className={`text-xs font-semibold px-2 py-1 rounded w-fit ${
                              STATUS_BADGE[b.status] ?? "bg-secondary/10"
                            }`}
                          >
                            {STATUS_LABEL[b.status] ?? b.status}
                          </span>
                          {b.status === "APPROVED" ? (
                            <button
                              className="text-xs underline text-red cursor-pointer w-fit"
                              onClick={() => handleStatus(b.userId, "PENDING")}
                            >
                              Move to pending
                            </button>
                          ) : (
                            <button
                              className="btn btn-primary py-1! px-2! text-xs w-fit"
                              onClick={() => handleStatus(b.userId, "APPROVED")}
                            >
                              Approve
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
          <Pagination
            currentPage={page}
            totalPages={Math.ceil(businesses.length / PER_PAGE)}
            onPageChange={setPage}
          />
        </div>
      </div>

      {catEdit && (
        <div className="fixed inset-0 z-[1000] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-4">
            <h3 className="h6 mb-1">Categories: {catEdit.name}</h3>
            <p className="text-xs text-gray-500 mb-3">
              {catEdit.type
                ? `Showing ${TYPE_LABEL[catEdit.type] ?? catEdit.type} categories and the ones for any type.`
                : "This business has no type yet, so only \"Any type\" categories are shown. Set the type first to see more."}{" "}
              Add new ones on the Categories page.
            </p>
            <div className="max-h-72 overflow-y-auto border border-secondary/20 rounded p-2">
              {catEdit.options == null ? (
                <div className="flex justify-center py-4">
                  <LoadingSvg />
                </div>
              ) : catEdit.options.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-4">No categories for this type yet.</p>
              ) : (
                catEdit.options.map((c) => (
                  <label
                    key={c.id}
                    className="flex items-center gap-2 px-2 py-1 text-sm rounded hover:bg-gray-100 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={catEdit.selected.includes(c.id)}
                      onChange={() => toggleCategory(c.id)}
                    />
                    {c.name}
                    {c.businessType == null && <span className="text-xs text-gray-400">(any type)</span>}
                  </label>
                ))
              )}
            </div>
            <div className="flex flex-wrap gap-2 justify-end mt-3">
              <button className="btn py-1! px-3! text-sm" onClick={() => setCatEdit(null)} disabled={savingCats}>
                Cancel
              </button>
              <button
                className="btn btn-primary py-1! px-3! text-sm"
                onClick={saveCategories}
                disabled={savingCats || catEdit.options == null}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {pinEdit && (
        <div className="fixed inset-0 z-[1000] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-4">
            <h3 className="h6 mb-1">Map pin: {pinEdit.name}</h3>
            <p className="text-xs text-gray-500 mb-2">
              Tap the map or drag the pin to the business&apos;s exact spot.
            </p>
            <LocationMap
              latitude={pinEdit.lat}
              longitude={pinEdit.lng}
              onChange={(lat, lng) => setPinEdit((p) => (p ? { ...p, lat, lng } : p))}
              className="h-72"
            />
            <div className="flex flex-wrap gap-2 justify-end mt-3">
              <button className="btn py-1! px-3! text-sm" onClick={() => setPinEdit(null)} disabled={savingPin}>
                Cancel
              </button>
              <button
                className="btn py-1! px-3! text-sm text-red"
                onClick={() => savePin(null, null)}
                disabled={savingPin}
              >
                Remove pin
              </button>
              <button
                className="btn btn-primary py-1! px-3! text-sm"
                onClick={() => savePin(pinEdit.lat, pinEdit.lng)}
                disabled={savingPin || pinEdit.lat == null}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
