"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export interface DrawerDayInput {
  branchId: string;
  day: string;
  openingBalance: number;
  commissionPaid: number;
  deposit: number;
  closingCounted: number | null;
  note: string;
}

// Simpan hitungan kas tunai (laci) untuk satu cabang di satu hari.
export async function saveDrawerDay(input: DrawerDayInput) {
  if (!input.branchId) return { error: "Pilih cabang dulu." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.day)) return { error: "Tanggal tidak valid." };
  if (input.day > new Date().toISOString().slice(0, 10)) return { error: "Tanggal tidak boleh di masa depan." };
  const numbers = [input.openingBalance, input.commissionPaid, input.deposit, input.closingCounted ?? 0];
  if (numbers.some((n) => !Number.isFinite(n) || n < 0)) return { error: "Nominal tidak boleh minus atau kosong." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error } = await supabase.from("cash_drawer_days").upsert(
    {
      branch_id: input.branchId,
      day: input.day,
      opening_balance: input.openingBalance,
      commission_paid: input.commissionPaid,
      deposit: input.deposit,
      closing_counted: input.closingCounted,
      note: input.note.trim() || null,
      created_by: user?.id ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "branch_id,day" }
  );
  if (error) return { error: error.message };

  revalidatePath("/kas");
  return { error: null };
}
