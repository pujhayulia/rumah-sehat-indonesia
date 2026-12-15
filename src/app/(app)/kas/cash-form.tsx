"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Branch, Therapist } from "@/types/database";
import { createCashEntry } from "./actions";

// Pengeluaran sekarang dicatat di menu Pengeluaran; di sini hanya pemasukan
// di luar kunjungan pasien.
export function CashForm({
  branches,
  lockedBranch,
  defaultBranchId,
}: {
  branches: Branch[];
  lockedBranch: { id: string; name: string } | null;
  defaultBranchId: string | null;
  therapists?: Therapist[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [branchId, setBranchId] = useState(lockedBranch?.id ?? defaultBranchId ?? branches[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!amount || Number(amount) <= 0 || !branchId) {
      setError("Cabang dan nominal harus diisi.");
      return;
    }
    setError(null);

    startTransition(async () => {
      const result = await createCashEntry({
        branchId,
        type: "income",
        category: "other",
        amount: Number(amount),
        description,
        therapistId: null,
      });

      if (result.error) {
        setError(result.error);
        return;
      }

      setAmount("");
      setDescription("");
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="card grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
      <div className="sm:col-span-3">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">Catat Pemasukan Lain</h2>
        <p className="text-xs text-zinc-500">
          Uang masuk di luar kunjungan pasien (tercatat untuk hari ini). Untuk pengeluaran, pakai menu{" "}
          <a href="/pengeluaran" className="font-medium text-orange-700 underline dark:text-orange-300">
            Pengeluaran
          </a>
          .
        </p>
      </div>

      <div>
        <label className="field-label">Cabang</label>
        {lockedBranch ? (
          <div className="rounded-lg border border-orange-100 bg-orange-50/60 px-3 py-2 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
            {lockedBranch.name}
          </div>
        ) : (
          <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="field-input">
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div>
        <label className="field-label">Nominal (Rp)</label>
        <input
          type="number"
          min={0}
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="field-input"
        />
      </div>

      <div>
        <label className="field-label">Keterangan</label>
        <input value={description} onChange={(e) => setDescription(e.target.value)} className="field-input" />
      </div>

      {error && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-600 sm:col-span-3 dark:bg-rose-950/30 dark:text-rose-400">
          {error}
        </p>
      )}

      <div className="sm:col-span-3">
        <button type="submit" disabled={isPending} className="btn-primary">
          {isPending ? "Menyimpan..." : "Simpan Pemasukan"}
        </button>
      </div>
    </form>
  );
}
