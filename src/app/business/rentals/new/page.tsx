"use client";

import { apiErrorMessage } from "@/api/config";
import { addRentalDoc, createRental } from "@/api/vehicleRentals";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import toast from "react-hot-toast";
import { FaArrowLeft } from "react-icons/fa";
import { gradient, rentalsOn, useOrderBusiness } from "../../orders/_components/orderUi";
import { RentalForm, type PendingDoc } from "../_components/rentalForm";

// Rent out a vehicle: the rental number is made by the server (R-0001, R-0002… per garage)
export default function NewRental() {
  const { user, business, loading } = useOrderBusiness();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  if (loading || !user) return <LoadingSvg className="absolute left-1/2 top-1/2 -translate-1/2 size-20" />;
  if (!rentalsOn(business)) return <p className="py-16 text-center text-gray-500">Vehicle rentals are not turned on for your business. Ask GIGFINE to turn them on.</p>;

  const save = async (body: Record<string, unknown>, docs: PendingDoc[]) => {
    setBusy(true);
    try {
      const r = await createRental(body);
      let failed = 0;
      for (const d of docs) {
        try {
          await addRentalDoc(r.id, d.kind, d.file);
        } catch {
          failed++;
        }
      }
      if (failed) toast.error(`${failed} photo(s) did not upload. Add them again on the rental.`);
      toast.success(`${r.plateNo} rented out (${r.rentalNo}).`);
      router.replace(`/business/rentals/${r.id}`);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not save the rental"));
      setBusy(false);
    }
  };

  return (
    <section className="pb-12">
      <div className={`${gradient} pt-8 pb-10 rounded-b-[2rem] shadow-lg`}>
        <div className="container">
          <Link href="/business/rentals" className="mb-3 inline-flex items-center gap-2 text-sm text-white/80 hover:text-white">
            <FaArrowLeft /> Rentals
          </Link>
          <h2 className="h3 mb-0 text-white">Rent out a vehicle</h2>
          <p className="mb-0 text-sm text-white/80">Vehicle, customer, guarantor, return time and money. Photos of the documents keep you safe.</p>
        </div>
      </div>
      <div className="container mt-6 max-w-5xl">
        <RentalForm busy={busy} onSubmit={save} />
      </div>
    </section>
  );
}
