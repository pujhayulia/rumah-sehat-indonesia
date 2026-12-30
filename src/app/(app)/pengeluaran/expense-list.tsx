"use client";

import { Fragment, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatRupiah } from "@/lib/format";
import type { Branch, Therapist } from "@/types/database";
import { deleteExpense } from "./actions";
import { ExpenseForm, type ExpenseValue } from "./expense-form";
import { EXPENSE_CATEGORY_LABEL as LABEL } from "./categories";

export type ExpenseRow = ExpenseValue & {
  therapists: { name: string } | null;
  branches: { name: string } | null;
  receipt_url: string | null; // link sementara untuk melihat nota
};


export function ExpenseList({
  expenses,
  showBranch,
  branches,
  lockedBranch,
  therapists,
  today,
}: {
  expenses: ExpenseRow[];
  showBranch: boolean;
  branches: Branch[];
  lockedBranch: { id: string; name: string } | null;
  therapists: Therapist[];
  today: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [editingId, setEditingId] = useState<string | null>(null);

  function handleDelete(id: string) {
    if (!confirm("Hapus catatan pengeluaran ini?")) return;
    startTransition(async () => {
      const result = await deleteExpense(id);
      if (result.error) alert(result.error);
      router.refresh();
    });
  }

  const columns = 8 + (showBranch ? 1 : 0);

  return (
    <div className="table-wrap">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="table-head-row">
              <th className="px-4 py-2 font-medium">Tanggal</th>
              {showBranch && <th className="px-4 py-2 font-medium">Cabang</th>}
              <th className="px-4 py-2 font-medium">Kategori</th>
              <th className="px-4 py-2 font-medium">Keterangan</th>
              <th className="px-4 py-2 font-medium">Terapis</th>
              <th className="px-4 py-2 font-medium">Bayar</th>
              <th className="px-4 py-2 font-medium">Nota</th>
              <th className="px-4 py-2 text-right font-medium">Nominal</th>
              <th className="px-4 py-2 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {expenses.length === 0 && (
              <tr>
                <td colSpan={columns} className="px-4 py-6 text-center text-zinc-400">
                  Belum ada pengeluaran pada rentang ini.
                </td>
              </tr>
            )}
            {expenses.map((e) => (
              <Fragment key={e.id}>
                <tr className="table-row">
                  <td className="whitespace-nowrap px-4 py-2">{e.transaction_date}</td>
                  {showBranch && <td className="px-4 py-2 text-zinc-500">{e.branches?.name ?? "-"}</td>}
                  <td className="px-4 py-2">{LABEL[e.category] ?? e.category}</td>
                  <td className="px-4 py-2 text-zinc-500">{e.description ?? "-"}</td>
                  <td className="px-4 py-2">
                    {e.therapists?.name ?? (e.category === "meal_allowance" ? "Semua terapis" : "-")}
                  </td>
                  <td className="px-4 py-2">
                    <span className={`badge ${e.payment_method === "transfer" ? "badge-muted" : "badge-orange"}`}>
                      {e.payment_method === "transfer" ? "Transfer" : "Tunai"}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2">
                    {e.receipt_url ? (
                      <a
                        href={e.receipt_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-medium text-orange-700 hover:underline dark:text-orange-300"
                      >
                        Lihat nota
                      </a>
                    ) : (
                      <span className="text-xs text-zinc-400">-</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 text-right font-medium text-rose-600">
                    {formatRupiah(e.amount)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 text-right">
                    <button
                      onClick={() => setEditingId(editingId === e.id ? null : e.id)}
                      className="mr-3 text-xs font-medium text-orange-700 hover:underline dark:text-orange-300"
                    >
                      Edit
                    </button>
                    <button onClick={() => handleDelete(e.id)} disabled={isPending} className="btn-danger-text">
                      Hapus
                    </button>
                  </td>
                </tr>
                {editingId === e.id && (
                  <tr>
                    <td colSpan={columns} className="bg-orange-50/30 px-4 py-4 dark:bg-zinc-950">
                      <ExpenseForm
                        branches={branches}
                        lockedBranch={lockedBranch}
                        defaultBranchId={null}
                        therapists={therapists}
                        today={today}
                        expense={e}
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
