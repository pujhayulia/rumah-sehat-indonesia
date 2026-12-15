"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

import type { ExpenseCategory } from "./categories";

export interface ExpenseInput {
  branchId: string;
  date: string;
  category: ExpenseCategory;
  amount: number;
  description: string;
  therapistId: string | null;
}

function validate(input: ExpenseInput) {
  if (!input.branchId) return "Pilih cabang terlebih dahulu.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return "Tanggal tidak valid.";
  if (input.date > new Date().toISOString().slice(0, 10)) return "Tanggal tidak boleh setelah hari ini.";
  if (!(input.amount > 0)) return "Nominal harus lebih dari 0.";
  if (!["operational", "meal_allowance", "other"].includes(input.category)) return "Kategori tidak valid.";
  if (input.category === "meal_allowance" && !input.therapistId) return "Pilih terapis penerima uang makan.";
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
    payment_method: "cash" as const,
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
  const { error } = await supabase
    .from("cash_transactions")
    .update(toRow(input))
    .eq("id", id)
    .eq("type", "expense")
    .is("visit_id", null);
  if (error) return { error: error.message };

  revalidateMoneyPages();
  return { error: null };
}

export async function deleteExpense(id: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("cash_transactions")
    .delete()
    .eq("id", id)
    .eq("type", "expense")
    .is("visit_id", null);
  if (error) return { error: error.message };

  revalidateMoneyPages();
  return { error: null };
}
