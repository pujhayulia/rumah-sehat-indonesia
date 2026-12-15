"use client";

import { createClient } from "@/lib/supabase/client";

export const RECEIPT_BUCKET = "receipts";
const MAX_SIDE = 1600; // foto nota diperkecil supaya hemat kuota penyimpanan
const MAX_BYTES = 5 * 1024 * 1024;

// Perkecil foto (JPEG) sebelum diupload; PDF dikirim apa adanya.
async function shrinkImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

// Upload nota ke Supabase Storage. Mengembalikan path file, atau pesan error.
export async function uploadReceipt(file: File, branchId: string, date: string) {
  const isPdf = file.type === "application/pdf";
  if (!isPdf && !file.type.startsWith("image/")) {
    return { path: null, error: "File nota harus berupa foto (JPG/PNG) atau PDF." };
  }
  const body = await shrinkImage(file);
  if (body.size > MAX_BYTES) return { path: null, error: "Ukuran file nota maksimal 5 MB." };

  const ext = isPdf ? "pdf" : body.type === "image/jpeg" ? "jpg" : file.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `${branchId}/${date.slice(0, 7)}/${crypto.randomUUID()}.${ext}`;
  const supabase = createClient();
  const { error } = await supabase.storage
    .from(RECEIPT_BUCKET)
    .upload(path, body, { contentType: isPdf ? "application/pdf" : body.type || file.type, upsert: false });
  if (error) return { path: null, error: `Gagal upload nota: ${error.message}` };
  return { path, error: null };
}
