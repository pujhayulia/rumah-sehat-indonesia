"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

function revalidateSalesPages() {
  revalidatePath("/penjualan");
  revalidatePath("/kas");
  revalidatePath("/laporan");
  revalidatePath("/dashboard");
}

export interface ProductInput {
  branchId: string;
  name: string;
  price: number;
  stock: number | null; // null = stok tidak dicatat
  active: boolean;
}

function validateProduct(input: ProductInput) {
  if (!input.branchId) return "Pilih cabang dulu.";
  if (!input.name.trim()) return "Nama barang wajib diisi.";
  if (!Number.isFinite(input.price) || input.price < 0) return "Harga tidak valid.";
  if (input.stock !== null && (!Number.isInteger(input.stock) || input.stock < 0)) return "Stok harus angka bulat, minimal 0.";
  return null;
}

function friendly(message: string) {
  if (message.includes("products_branch_id_name_key")) return "Nama barang ini sudah ada di cabang tersebut.";
  return message;
}

export async function createProduct(input: ProductInput) {
  const problem = validateProduct(input);
  if (problem) return { error: problem };
  const supabase = await createClient();
  const { error } = await supabase.from("products").insert({
    branch_id: input.branchId,
    name: input.name.trim(),
    price: input.price,
    stock: input.stock,
    active: input.active,
  });
  if (error) return { error: friendly(error.message) };
  revalidatePath("/penjualan");
  return { error: null };
}

export async function updateProduct(id: string, input: ProductInput) {
  const problem = validateProduct(input);
  if (problem) return { error: problem };
  const supabase = await createClient();
  const { error } = await supabase
    .from("products")
    .update({ name: input.name.trim(), price: input.price, stock: input.stock, active: input.active })
    .eq("id", id);
  if (error) return { error: friendly(error.message) };
  revalidatePath("/penjualan");
  return { error: null };
}

export interface SaleInput {
  branchId: string;
  date: string;
  productId: string;
  qty: number;
  unitPrice: number;
  paymentMethod: "cash" | "qris" | "transfer";
  buyerName: string;
  note: string;
}

export async function createSale(input: SaleInput) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { error: "Tanggal tidak valid." };
  if (input.date > new Date().toISOString().slice(0, 10)) return { error: "Tanggal tidak boleh di masa depan." };
  if (!Number.isInteger(input.qty) || input.qty < 1) return { error: "Jumlah minimal 1." };
  if (!Number.isFinite(input.unitPrice) || input.unitPrice < 0) return { error: "Harga tidak valid." };
  if (!["cash", "qris", "transfer"].includes(input.paymentMethod)) return { error: "Metode bayar tidak valid." };

  const supabase = await createClient();
  const { data: product } = await supabase
    .from("products")
    .select("id, branch_id, name, stock, active")
    .eq("id", input.productId)
    .maybeSingle();
  if (!product || product.branch_id !== input.branchId) return { error: "Barang tidak ditemukan di cabang ini." };
  if (!product.active) return { error: "Barang ini sudah tidak dijual (nonaktif)." };
  if (product.stock !== null && product.stock < input.qty) {
    return { error: `Stok ${product.name} tinggal ${product.stock}.` };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { error } = await supabase.from("product_sales").insert({
    branch_id: input.branchId,
    product_id: input.productId,
    sale_date: input.date,
    qty: input.qty,
    unit_price: input.unitPrice,
    total: input.qty * input.unitPrice,
    payment_method: input.paymentMethod,
    buyer_name: input.buyerName.trim() || null,
    note: input.note.trim() || null,
    created_by: user?.id ?? null,
  });
  if (error) return { error: error.message };
  revalidateSalesPages();
  return { error: null };
}

// Hapus penjualan: stok dikembalikan & catatan di Buku Kas ikut terhapus (otomatis oleh database)
export async function deleteSale(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("product_sales").delete().eq("id", id);
  if (error) return { error: error.message };
  revalidateSalesPages();
  return { error: null };
}
