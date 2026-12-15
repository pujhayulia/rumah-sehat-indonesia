"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Branch, Therapist } from "@/types/database";
import { createExpense, updateExpense } from "./actions";
import { EXPENSE_CATEGORIES, type ExpenseCategory } from "./categories";

export interface ExpenseValue {
  id: string;
  branch_id: string;
  transaction_date: string;
  category: ExpenseCategory;
  amount: number;
  description: string | null;
  therapist_id: string | null;
}

// Dipakai untuk catat pengeluaran baru, dan untuk edit kalau `expense` diisi.
export function ExpenseForm({
  branches,
  lockedBranch,
  defaultBranchId,
  therapists,
  today,
  expense,
  onDone,
}: {
  branches: Branch[];
  lockedBranch: { id: string; name: string } | null;
  defaultBranchId: string | null;
  therapists: Therapist[];
  today: string;
  expense?: ExpenseValue;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const isEdit = Boolean(expense);

  const [branchId, setBranchId] = useState(
    expense?.branch_id ?? lockedBranch?.id ?? defaultBranchId ?? branches[0]?.id ?? ""
  );
  const [date, setDate] = useState(expense?.transaction_date ?? today);
  const [category, setCategory] = useState<ExpenseCategory>(expense?.category ?? "operational");
  const [amount, setAmount] = useState(expense ? String(expense.amount) : "");
  const [description, setDescription] = useState(expense?.description ?? "");
  const [therapistId, setTherapistId] = useState(expense?.therapist_id ?? "");

  const therapistsInBranch = useMemo(() => therapists.filter((t) => t.branch_id === branchId), [therapists, branchId]);
  const hint = EXPENSE_CATEGORIES.find((c) => c.value === category)?.hint;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const input = {
      branchId,
      date,
      category,
      amount: Number(amount),
      description,
      therapistId: therapistId || null,
    };

    startTransition(async () => {
      const result = expense ? await updateExpense(expense.id, input) : await createExpense(input);
      if (result.error) {
        setError(result.error);
        return;
      }
      if (!isEdit) {
        setAmount("");
        setDescription("");
        setTherapistId("");
      }
      router.refresh();
      onDone?.();
    });
  }

  return (
    <form onSubmit={handleSubmit} className={`grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 ${isEdit ? "" : "card p-4"}`}>
      {!isEdit && (
        <div className="sm:col-span-2 lg:col-span-4">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">Catat Pengeluaran</h2>
        </div>
      )}

      <div>
        <label className="field-label">Cabang</label>
        {lockedBranch ? (
          <div className="rounded-lg border border-orange-100 bg-orange-50/60 px-3 py-2 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
            {lockedBranch.name}
          </div>
        ) : (
          <select
            value={branchId}
            onChange={(e) => {
              setBranchId(e.target.value);
              setTherapistId("");
            }}
            className="field-input"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div>
        <label className="field-label">Tanggal</label>
        <input
          type="date"
          required
          max={today}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="field-input"
        />
      </div>

      <div>
        <label className="field-label">Kategori</label>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
          className="field-input"
        >
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        {hint && <p className="mt-1 text-[11px] text-zinc-500">{hint}</p>}
      </div>

      <div>
        <label className="field-label">Nominal (Rp)</label>
        <input
          type="number"
          min={1}
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="field-input"
        />
      </div>

      {category === "meal_allowance" && (
        <div>
          <label className="field-label">Terapis</label>
          <select
            required
            value={therapistId}
            onChange={(e) => setTherapistId(e.target.value)}
            className="field-input"
          >
            <option value="">Pilih terapis</option>
            {therapistsInBranch.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className={category === "meal_allowance" ? "sm:col-span-1 lg:col-span-3" : "sm:col-span-2 lg:col-span-4"}>
        <label className="field-label">Keterangan</label>
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="mis. beli tisu & sabun, bayar listrik"
          className="field-input"
        />
      </div>

      {error && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-600 sm:col-span-2 lg:col-span-4 dark:bg-rose-950/30 dark:text-rose-400">
          {error}
        </p>
      )}

      <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
        <button type="submit" disabled={isPending} className="btn-primary">
          {isPending ? "Menyimpan..." : isEdit ? "Simpan Perubahan" : "Simpan Pengeluaran"}
        </button>
        {isEdit && (
          <button type="button" onClick={onDone} disabled={isPending} className="btn-secondary">
            Batal
          </button>
        )}
      </div>
    </form>
  );
}
