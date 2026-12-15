-- Migrasi 009:
--   1. Nota/bukti pembelian untuk pengeluaran (upload foto/PDF ke Storage)
--   2. Metode bayar "transfer" untuk pengeluaran yang tidak diambil dari kas tunai
--   3. Kas tunai harian: saldo awal, setoran, uang fisik dihitung, selisih
--   4. Penjualan barang (produk, stok, transaksi penjualan)
--
-- Jalankan SEKALI di SQL Editor Supabase. Aman dijalankan ulang.

-- =========================================================
-- 0. NILAI ENUM BARU
-- =========================================================
alter type payment_method add value if not exists 'transfer';
alter type transaction_category add value if not exists 'product_sale';

-- kategori pengeluaran yang lebih rinci
alter type transaction_category add value if not exists 'capital_return';   -- pengembalian modal
alter type transaction_category add value if not exists 'electricity';      -- listrik
alter type transaction_category add value if not exists 'phone_credit';     -- pulsa
alter type transaction_category add value if not exists 'staff_salary';     -- gaji tim
alter type transaction_category add value if not exists 'rent';             -- sewa tempat
alter type transaction_category add value if not exists 'dues';             -- iuran
alter type transaction_category add value if not exists 'transport';        -- transport
alter type transaction_category add value if not exists 'office_supplies';  -- ATK
alter type transaction_category add value if not exists 'supplies';         -- perlengkapan

-- =========================================================
-- 1. NOTA PENGELUARAN
--    File disimpan di bucket privat "receipts", path: <branch_id>/<tahun-bulan>/<acak>.jpg
-- =========================================================
alter table cash_transactions add column if not exists receipt_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

drop policy if exists "receipts read" on storage.objects;
create policy "receipts read" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and (public.fn_is_owner() or (storage.foldername(name))[1] = public.fn_current_branch_id()::text));

drop policy if exists "receipts upload" on storage.objects;
create policy "receipts upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and (public.fn_is_owner() or (storage.foldername(name))[1] = public.fn_current_branch_id()::text));

drop policy if exists "receipts delete" on storage.objects;
create policy "receipts delete" on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and (public.fn_is_owner() or (storage.foldername(name))[1] = public.fn_current_branch_id()::text));

-- =========================================================
-- 2. KAS TUNAI HARIAN (per cabang per hari)
--    Uang masuk/keluar tunai dihitung dari Buku Kas; yang disimpan di sini
--    hanya yang diisi manual oleh resepsionis.
-- =========================================================
create table if not exists cash_drawer_days (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches (id),
  day date not null,
  opening_balance numeric(12, 2) not null default 0, -- saldo awal (uang di laci saat buka)
  deposit numeric(12, 2) not null default 0,         -- uang yang disetor/diambil (ke owner/bank)
  commission_paid numeric(12, 2) not null default 0, -- fee terapis yang dibayar tunai dari laci hari itu
  closing_counted numeric(12, 2),                    -- uang fisik yang dihitung saat tutup
  note text,
  created_by uuid references profiles (id),
  updated_at timestamptz not null default now(),
  unique (branch_id, day)
);

alter table cash_drawer_days enable row level security;
drop policy if exists "owner full access cash_drawer_days" on cash_drawer_days;
create policy "owner full access cash_drawer_days" on cash_drawer_days for all
  using (fn_is_owner()) with check (fn_is_owner());
drop policy if exists "resepsionis own branch cash_drawer_days" on cash_drawer_days;
create policy "resepsionis own branch cash_drawer_days" on cash_drawer_days for all
  using (fn_current_branch_id() = branch_id) with check (fn_current_branch_id() = branch_id);

-- =========================================================
-- 3. PENJUALAN BARANG
-- =========================================================
create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches (id),
  name text not null,
  price numeric(12, 2) not null default 0,
  stock int,                                  -- null = stok tidak dicatat
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (branch_id, name)
);

create table if not exists product_sales (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches (id),
  product_id uuid not null references products (id),
  sale_date date not null default current_date,
  qty int not null check (qty > 0),
  unit_price numeric(12, 2) not null,
  total numeric(12, 2) not null,
  payment_method payment_method not null,
  buyer_name text,
  note text,
  created_by uuid references profiles (id),
  created_at timestamptz not null default now()
);

create index if not exists product_sales_date_idx on product_sales (sale_date);
create index if not exists product_sales_branch_idx on product_sales (branch_id);

alter table products enable row level security;
alter table product_sales enable row level security;

drop policy if exists "owner full access products" on products;
create policy "owner full access products" on products for all using (fn_is_owner()) with check (fn_is_owner());
drop policy if exists "resepsionis own branch products" on products;
create policy "resepsionis own branch products" on products for all
  using (fn_current_branch_id() = branch_id) with check (fn_current_branch_id() = branch_id);

drop policy if exists "owner full access product_sales" on product_sales;
create policy "owner full access product_sales" on product_sales for all using (fn_is_owner()) with check (fn_is_owner());
drop policy if exists "resepsionis own branch product_sales" on product_sales;
create policy "resepsionis own branch product_sales" on product_sales for all
  using (fn_current_branch_id() = branch_id) with check (fn_current_branch_id() = branch_id);

-- Penjualan otomatis tercatat di Buku Kas & mengurangi stok
alter table cash_transactions
  add column if not exists product_sale_id uuid references product_sales (id) on delete cascade;

create or replace function fn_product_sale_sync()
returns trigger as $$
declare
  product_name text;
begin
  -- kembalikan stok & hapus catatan kas lama (untuk ubah/hapus)
  if tg_op in ('UPDATE', 'DELETE') then
    update products set stock = stock + old.qty where id = old.product_id and stock is not null;
    delete from cash_transactions where product_sale_id = old.id;
  end if;

  if tg_op in ('INSERT', 'UPDATE') then
    update products set stock = stock - new.qty where id = new.product_id and stock is not null;
    select name into product_name from products where id = new.product_id;
    if new.total > 0 then
      insert into cash_transactions (transaction_date, type, category, amount, payment_method, description, product_sale_id, branch_id, created_by)
      values (new.sale_date, 'income', 'product_sale', new.total, new.payment_method,
              'Penjualan ' || coalesce(product_name, 'barang') || ' x' || new.qty, new.id, new.branch_id, new.created_by);
    end if;
    return new;
  end if;

  return old;
end;
$$ language plpgsql security definer set search_path = public;

drop trigger if exists trg_product_sale_sync on product_sales;
create trigger trg_product_sale_sync
  after insert or update or delete on product_sales
  for each row execute function fn_product_sale_sync();
