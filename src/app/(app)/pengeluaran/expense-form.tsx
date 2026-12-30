"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Branch, Therapist } from "@/types/database";
import { uploadReceipt } from "@/lib/receipt-upload";
import { createExpense, discardReceipt, updateExpense } from "./actions";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABEL, type ExpenseCategory } from "./categories";

export interface ExpenseValue {
  id: string;
  branch_id: string;
  transaction_date: string;
  category: ExpenseCategory;
  amount: number;
  description: string | null;
  therapist_id: string | null;
  payment_method: string;
  receipt_path: string | null;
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
  const [category, setCategory] = useState<ExpenseCategory>(expense?.category ?? "supplies");
  const [amount, setAmount] = useState(expense ? String(expense.amount) : "");
  const [description, setDescription] = useState(expense?.description ?? "");
  // "all" = uang makan untuk semua terapis sekaligus (disimpan tanpa nama terapis)
  const [therapistId, setTherapistId] = useState(
    expense?.therapist_id ?? (expense?.category === "meal_allowance" ? "all" : "")
  );
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "transfer">(
    expense?.payment_method === "transfer" ? "transfer" : "cash"
  );
  const [file, setFile] = useState<File | null>(null);
  const [removeReceipt, setRemoveReceipt] = useState(false);
  const [fileKey, setFileKey] = useState(0); // untuk mengosongkan input file setelah simpan

  const therapistsInBranch = useMemo(() => therapists.filter((t) => t.branch_id === branchId), [therapists, branchId]);
  const hint = EXPENSE_CATEGORIES.find((c) => c.value === category)?.hint;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      let receiptPath = removeReceipt ? null : (expense?.receipt_path ?? null);
      let uploaded: string | null = null;
      if (file) {
        const up = await uploadReceipt(file, branchId, date);
        if (up.error) {
          setError(up.error);
          return;
        }
        receiptPath = uploaded = up.path;
      }

      const input = {
        branchId,
        date,
        category,
        amount: Number(amount),
        description,
        therapistId: therapistId && therapistId !== "all" ? therapistId : null,
        allTherapists: therapistId === "all",
        paymentMethod,
        receiptPath,
      };
      const result = expense ? await updateExpense(expense.id, input) : await createExpense(input);
      if (result.error) {
        if (uploaded) await discardReceipt(uploaded);
        setError(result.error);
        return;
      }
      if (!isEdit) {
        setAmount("");
        setDescription("");
        setTherapistId("");
        setFile(null);
        setFileKey((k) => k + 1);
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
          {expense?.category === "operational" && (
            <option value="operational">{EXPENSE_CATEGORY_LABEL.operational} (lama)</option>
          )}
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

      <div>
        <label className="field-label">Dibayar pakai</label>
        <div className="flex gap-2">
          {(
            [
              ["cash", "Tunai (kas klinik)"],
              ["transfer", "Transfer"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setPaymentMethod(value)}
              className={`toggle-btn normal-case ${paymentMethod === value ? "toggle-btn-active" : "toggle-btn-inactive"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="mt-1 text-[11px] text-zinc-500">
          {paymentMethod === "cash" ? "Mengurangi uang tunai di laci kasir." : "Tidak mengurangi uang tunai di laci."}
        </p>
      </div>

      <div className="sm:col-span-1 lg:col-span-3">
        <label className="field-label">Foto / file nota (opsional)</label>
        <input
          key={fileKey}
          type="file"
          accept="image/*,application/pdf"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setRemoveReceipt(false);
          }}
          className="block w-full text-sm text-zinc-600 file:mr-3 file:rounded-lg file:border-0 file:bg-orange-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-orange-800 hover:file:bg-orange-200 dark:text-zinc-400"
        />
        {expense?.receipt_path && !file && (
          <label className="mt-1 flex items-center gap-2 text-[11px] text-zinc-500">
            <input type="checkbox" checked={removeReceipt} onChange={(e) => setRemoveReceipt(e.target.checked)} />
            Hapus nota yang sudah ada (pilih file baru untuk menggantinya)
          </label>
        )}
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
            <option value="all">Semua terapis</option>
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
