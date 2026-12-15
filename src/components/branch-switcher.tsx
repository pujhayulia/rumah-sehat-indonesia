"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Branch } from "@/types/database";

const BRANCH_COOKIE = "rsi_branch";

export function BranchSwitcher({ branches, saved }: { branches: Branch[]; saved: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const current = searchParams.get("branch") ?? saved ?? "all";

  function handleChange(value: string) {
    // Simpan pilihan supaya tetap terpakai di semua menu sampai diganti lagi
    document.cookie = `${BRANCH_COOKIE}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
    const params = new URLSearchParams(searchParams.toString());
    params.delete("branch");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
    router.refresh();
  }

  return (
    <select
      value={current}
      onChange={(e) => handleChange(e.target.value)}
      aria-label="Pilih cabang"
      className="w-full rounded-lg border border-orange-200 bg-orange-50 px-2 py-1.5 text-sm font-medium text-orange-700 outline-none transition-colors focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 dark:border-orange-900 dark:bg-orange-950/40 dark:text-orange-300"
    >
      <option value="all">Semua Cabang</option>
      {branches.map((b) => (
        <option key={b.id} value={b.id}>
          {b.name}
        </option>
      ))}
    </select>
  );
}
