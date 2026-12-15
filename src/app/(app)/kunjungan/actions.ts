"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export interface VisitItemInput {
  therapistId: string;
  serviceId: string;
  price: number;
  commissionAmount: number;
  paymentMethod: "qris" | "cash";
  note: string;
}

export interface CreateVisitsInput {
  branchId: string;
  patientName: string;
  age: number | null;
  complaint: string;
  recommendation: string;
  visitDate: string;
  isSpecial: boolean;
  items: VisitItemInput[];
  bookingId?: string;
}

export async function createVisits(input: CreateVisitsInput) {
  if (input.items.length === 0) {
    return { error: "Minimal harus ada 1 layanan." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const rows = input.items.map((item) => ({
    branch_id: input.branchId,
    visit_date: input.visitDate,
    patient_name: input.patientName,
    age: input.age,
    complaint: input.complaint || null,
    recommendation: input.recommendation || null,
    therapist_id: item.therapistId,
    service_id: item.serviceId,
    // pasien istimewa selalu Rp0, apa pun yang dikirim form
    price: input.isSpecial ? 0 : item.price,
    commission_amount: input.isSpecial ? 0 : item.commissionAmount,
    is_special: input.isSpecial,
    payment_method: item.paymentMethod,
    note: item.note || null,
    created_by: user?.id ?? null,
  }));

  const { error } = await supabase.from("visits").insert(rows);

  if (error) {
    return { error: error.message };
  }

  // Ada pasien -> tanda "tidak ada pasien" hari itu tidak berlaku lagi
  await supabase.from("no_patient_days").delete().eq("branch_id", input.branchId).eq("day", input.visitDate);

  if (input.bookingId) {
    // Booking otomatis ditandai selesai — kalau ini gagal, kunjungannya tetap tersimpan,
    // jadi tidak perlu digagalkan seluruhnya cuma karena langkah pelengkap ini.
    await supabase.from("bookings").update({ status: "done" }).eq("id", input.bookingId);
    revalidatePath("/booking");
  }

  revalidatePath("/kunjungan");
  revalidatePath("/dashboard");
  return { error: null };
}

export async function deleteVisit(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("visits").delete().eq("id", id);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/kunjungan");
  revalidatePath("/dashboard");
  return { error: null };
}

export async function markNoPatientDay(input: { branchId: string; day: string; note: string }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { count } = await supabase
    .from("visits")
    .select("id", { count: "exact", head: true })
    .eq("branch_id", input.branchId)
    .eq("visit_date", input.day);
  if (count && count > 0) {
    return { error: "Sudah ada kunjungan hari ini, jadi tidak bisa ditandai tanpa pasien." };
  }

  const { error } = await supabase.from("no_patient_days").upsert(
    {
      branch_id: input.branchId,
      day: input.day,
      note: input.note.trim() || null,
      created_by: user?.id ?? null,
    },
    { onConflict: "branch_id,day" }
  );

  if (error) return { error: error.message };
  revalidatePath("/kunjungan");
  revalidatePath("/dashboard");
  revalidatePath("/laporan");
  return { error: null };
}

export async function unmarkNoPatientDay(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("no_patient_days").delete().eq("id", id);

  if (error) return { error: error.message };
  revalidatePath("/kunjungan");
  revalidatePath("/dashboard");
  revalidatePath("/laporan");
  return { error: null };
}

export interface UpdateVisitInput {
  visitDate: string;
  patientName: string;
  age: number | null;
  complaint: string;
  recommendation: string;
  therapistId: string;
  serviceId: string;
  paymentMethod: "qris" | "cash";
  isSpecial: boolean;
}

// Edit satu kunjungan (mis. salah pilih terapis). Catatan kas yang terkait
// (pemasukan & komisi) dibuat ulang supaya Buku Kas dan Laporan ikut benar.
export async function updateVisit(id: string, input: UpdateVisitInput) {
  if (!input.patientName.trim()) return { error: "Nama pasien harus diisi." };
  if (!input.therapistId || !input.serviceId) return { error: "Terapis dan layanan harus dipilih." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.visitDate) || input.visitDate > new Date().toISOString().slice(0, 10)) {
    return { error: "Tanggal tidak valid." };
  }

  const supabase = await createClient();
  const { data: old, error: readError } = await supabase
    .from("visits")
    .select("branch_id, service_id, is_special, price, commission_amount, created_by")
    .eq("id", id)
    .maybeSingle();
  if (readError || !old) return { error: readError?.message ?? "Kunjungan tidak ditemukan." };

  // Harga lama dipertahankan kalau layanan & status istimewa tidak berubah,
  // supaya edit nama/terapis tidak ikut mengubah harga yang sudah dibayar.
  let price = Number(old.price);
  let commission = Number(old.commission_amount);
  if (input.isSpecial) {
    price = 0;
    commission = 0;
  } else if (input.serviceId !== old.service_id || old.is_special) {
    const { data: p } = await supabase
      .from("service_prices")
      .select("price, commission_amount")
      .eq("branch_id", old.branch_id)
      .eq("service_id", input.serviceId)
      .maybeSingle();
    if (!p) return { error: "Layanan ini tidak tersedia di cabang kunjungan." };
    price = Number(p.price);
    commission = Number(p.commission_amount);
  }

  const patientName = input.patientName.trim();
  const { error } = await supabase
    .from("visits")
    .update({
      visit_date: input.visitDate,
      patient_name: patientName,
      age: input.age,
      complaint: input.complaint || null,
      recommendation: input.recommendation || null,
      therapist_id: input.therapistId,
      service_id: input.serviceId,
      payment_method: input.paymentMethod,
      is_special: input.isSpecial,
      price,
      commission_amount: commission,
    })
    .eq("id", id);
  if (error) return { error: error.message };

  // Sinkronkan Buku Kas (sama seperti trigger saat kunjungan dibuat)
  const { error: delError } = await supabase.from("cash_transactions").delete().eq("visit_id", id);
  if (delError) return { error: `Kunjungan tersimpan, tapi Buku Kas gagal diperbarui: ${delError.message}` };

  const base = {
    transaction_date: input.visitDate,
    visit_id: id,
    therapist_id: input.therapistId,
    branch_id: old.branch_id,
    created_by: old.created_by,
  };
  const rows = [
    ...(price > 0
      ? [{ ...base, type: "income", category: "service_income", amount: price, payment_method: input.paymentMethod, description: `Pemasukan layanan: ${patientName}` }]
      : []),
    ...(commission > 0
      ? [{ ...base, type: "expense", category: "commission_payout", amount: commission, payment_method: "cash", description: `Komisi terapis untuk: ${patientName}` }]
      : []),
  ];
  if (rows.length > 0) {
    const { error: insError } = await supabase.from("cash_transactions").insert(rows);
    if (insError) return { error: `Kunjungan tersimpan, tapi Buku Kas gagal diperbarui: ${insError.message}` };
  }

  await supabase.from("no_patient_days").delete().eq("branch_id", old.branch_id).eq("day", input.visitDate);

  revalidatePath("/kunjungan");
  revalidatePath("/dashboard");
  revalidatePath("/kas");
  revalidatePath("/laporan");
  return { error: null };
}
