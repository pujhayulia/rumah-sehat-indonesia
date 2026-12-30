"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

import { EXPENSE_CATEGORY_VALUES, type ExpenseCategory } from "./categories";

export interface ExpenseInput {
  branchId: string;
  date: string;
  category: ExpenseCategory;
  amount: number;
  description: string;
  therapistId: string | null;
  allTherapists?: boolean; // uang makan untuk semua terapis sekaligus
  paymentMethod: "cash" | "transfer"; // cash = diambil dari kas tunai klinik
  receiptPath: string | null; // path nota di Storage (bucket receipts)
}

const RECEIPT_BUCKET = "receipts";

function validate(input: ExpenseInput) {
  if (!input.branchId) return "Pilih cabang terlebih dahulu.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return "Tanggal tidak valid.";
  if (input.date > new Date().toISOString().slice(0, 10)) return "Tanggal tidak boleh setelah hari ini.";
  if (!(input.amount > 0)) return "Nominal harus lebih dari 0.";
  if (input.category !== "operational" && !EXPENSE_CATEGORY_VALUES.includes(input.category)) return "Kategori tidak valid.";
  if (input.category === "meal_allowance" && !input.therapistId && !input.allTherapists)
    return "Pilih terapis penerima uang makan (atau Semua terapis).";
  if (input.paymentMethod !== "cash" && input.paymentMethod !== "transfer") return "Metode bayar tidak valid.";
  if (input.receiptPath && !input.receiptPath.startsWith(`${input.branchId}/`)) return "File nota tidak valid.";
  return null;
}

function revalidateMoneyPages() {
  revalidatePath("/pengeluaran");
  revalidatePath("/kas");
  revalidatePath("/laporan");
  revalidatePath("/dashboard");
}

function toRow(input: ExpenseInput) {
  return {
    branch_id: input.branchId,
    transaction_date: input.date,
    type: "expense" as const,
    category: input.category,
    amount: input.amount,
    description: input.description.trim() || null,
    therapist_id: input.category === "meal_allowance" ? input.therapistId : null,
    payment_method: input.paymentMethod,
    receipt_path: input.receiptPath,
  };
}

export async function createExpense(input: ExpenseInput) {
  const problem = validate(input);
  if (problem) return { error: problem };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error } = await supabase.from("cash_transactions").insert({ ...toRow(input), created_by: user?.id ?? null });
  if (error) return { error: error.message };

  revalidateMoneyPages();
  return { error: null };
}

// Hanya catatan manual yang bisa diubah/dihapus di sini — komisi dari kunjungan
// ikut berubah otomatis lewat edit kunjungan.
export async function updateExpense(id: string, input: ExpenseInput) {
  const problem = validate(input);
  if (problem) return { error: problem };

  const supabase = await createClient();
  const { data: old } = await supabase.from("cash_transactions").select("receipt_path").eq("id", id).maybeSingle();
  const { error } = await supabase
    .from("cash_transactions")
    .update(toRow(input))
    .eq("id", id)
    .eq("type", "expense")
    .is("visit_id", null);
  if (error) return { error: error.message };

  // nota lama yang diganti/dihapus ikut dibuang dari penyimpanan
  if (old?.receipt_path && old.receipt_path !== input.receiptPath) {
    await supabase.storage.from(RECEIPT_BUCKET).remove([old.receipt_path]);
  }

  revalidateMoneyPages();
  return { error: null };
}

export async function deleteExpense(id: string) {
  const supabase = await createClient();
  const { data: old } = await supabase.from("cash_transactions").select("receipt_path").eq("id", id).maybeSingle();
  const { error } = await supabase
    .from("cash_transactions")
    .delete()
    .eq("id", id)
    .eq("type", "expense")
    .is("visit_id", null);
  if (error) return { error: error.message };

  if (old?.receipt_path) await supabase.storage.from(RECEIPT_BUCKET).remove([old.receipt_path]);

  revalidateMoneyPages();
  return { error: null };
}

// Membersihkan file yang sudah terupload tapi pengeluarannya batal disimpan
export async function discardReceipt(path: string) {
  const supabase = await createClient();
  await supabase.storage.from(RECEIPT_BUCKET).remove([path]);
  return { error: null };
}
