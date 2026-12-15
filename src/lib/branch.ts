import { cookies } from "next/headers";
import type { CurrentProfile } from "@/lib/supabase/profile";

// Cabang yang terakhir dipilih owner disimpan di cookie ini, supaya pilihannya
// tetap sama saat pindah menu sampai owner sendiri menggantinya.
export const BRANCH_COOKIE = "rsi_branch";

export interface BranchSelection {
  branchId: string | null; // null = semua cabang (khusus owner)
  isAll: boolean;
}

export async function getSavedBranch(): Promise<string | null> {
  const value = (await cookies()).get(BRANCH_COOKIE)?.value;
  return value && value !== "all" ? value : null;
}

export async function resolveBranchSelection(
  profile: CurrentProfile,
  searchParams: { branch?: string }
): Promise<BranchSelection> {
  if (profile.role === "resepsionis") {
    return { branchId: profile.branchId, isAll: false };
  }

  // ?branch= di URL (mis. link download) didahulukan, lalu pilihan tersimpan
  const requested = searchParams.branch ?? (await getSavedBranch()) ?? undefined;
  if (!requested || requested === "all") {
    return { branchId: null, isAll: true };
  }
  return { branchId: requested, isAll: false };
}
