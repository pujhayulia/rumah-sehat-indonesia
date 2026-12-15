"use client";

import { Fragment, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatRupiah } from "@/lib/format";
import type { Service, ServicePrice, Therapist, Visit } from "@/types/database";
import { deleteVisit } from "./actions";
import { VisitEditForm } from "./visit-edit-form";

export type VisitRow = Visit & {
  therapists: { name: string } | null;
  services: { name: string } | null;
  branches: { name: string } | null;
};

export function VisitList({
  visits,
  showBranch,
  emptyText = "Belum ada kunjungan hari ini.",
  therapists,
  services,
  prices,
  maxDate,
}: {
  visits: VisitRow[];
  showBranch: boolean;
  emptyText?: string;
  therapists: Therapist[];
  services: Service[];
  prices: ServicePrice[];
  maxDate: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [editingId, setEditingId] = useState<string | null>(null);

  function handleDelete(id: string) {
    if (!confirm("Hapus kunjungan ini? Pemasukan & komisi terkait juga akan terhapus.")) return;
    startTransition(async () => {
      await deleteVisit(id);
      router.refresh();
    });
  }

  return (
    <div className="table-wrap">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="table-head-row">
              {showBranch && <th className="px-4 py-2 font-medium">Cabang</th>}
              <th className="px-4 py-2 font-medium">Pasien</th>
              <th className="px-4 py-2 font-medium">Umur</th>
              <th className="px-4 py-2 font-medium">Terapis</th>
              <th className="px-4 py-2 font-medium">Layanan</th>
              <th className="px-4 py-2 font-medium">Bayar</th>
              <th className="px-4 py-2 font-medium text-right">Harga</th>
              <th className="px-4 py-2 font-medium text-right">Komisi</th>
              <th className="px-4 py-2 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {visits.length === 0 && (
              <tr>
                <td colSpan={showBranch ? 9 : 8} className="px-4 py-6 text-center text-zinc-400">
                  {emptyText}
                </td>
              </tr>
            )}
            {visits.map((v) => (
              <Fragment key={v.id}>
                <tr className="table-row">
                  {showBranch && <td className="px-4 py-2 text-zinc-500">{v.branches?.name ?? "-"}</td>}
                  <td className="px-4 py-2">
                    {v.patient_name}
                    {v.is_special && <span className="badge badge-orange ml-2">Istimewa</span>}
                  </td>
                  <td className="px-4 py-2">{v.age ?? "-"}</td>
                  <td className="px-4 py-2">{v.therapists?.name ?? "-"}</td>
                  <td className="px-4 py-2">
                    {v.services?.name ?? "-"}
                    {v.note && <span className="block text-xs text-zinc-400">{v.note}</span>}
                  </td>
                  <td className="px-4 py-2">
                    <span className={`badge ${v.payment_method === "qris" ? "badge-orange" : "badge-muted"}`}>
                      {v.payment_method}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-right">{formatRupiah(v.price)}</td>
                  <td className="px-4 py-2 text-right text-zinc-500">{formatRupiah(v.commission_amount)}</td>
                  <td className="whitespace-nowrap px-4 py-2 text-right">
                    <button
                      onClick={() => setEditingId(editingId === v.id ? null : v.id)}
                      className="mr-3 text-xs font-medium text-orange-700 hover:underline dark:text-orange-300"
                    >
                      Edit
                    </button>
                    <button onClick={() => handleDelete(v.id)} disabled={isPending} className="btn-danger-text">
                      Hapus
                    </button>
                  </td>
                </tr>
                {editingId === v.id && (
                  <tr>
                    <td colSpan={showBranch ? 9 : 8} className="bg-orange-50/30 px-4 py-4 dark:bg-zinc-950">
                      <VisitEditForm
                        visit={v}
                        therapists={therapists}
                        services={services}
                        prices={prices}
                        maxDate={maxDate}
                        onDone={() => setEditingId(null)}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
