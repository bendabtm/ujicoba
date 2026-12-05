create or replace function set_toko_id() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.toko_id is null then
    new.toko_id := auth_toko_id();
  end if;
  if new.toko_id is null then
    raise exception 'tidak ada toko untuk pengguna ini';
  end if;
  return new;
end;
$$;

create trigger trg_products_toko_id before insert on products
  for each row execute function set_toko_id();
create trigger trg_categories_toko_id before insert on categories
  for each row execute function set_toko_id();
create trigger trg_customers_toko_id before insert on customers
  for each row execute function set_toko_id();
create trigger trg_drawers_toko_id before insert on drawers
  for each row execute function set_toko_id();
create trigger trg_cash_entries_toko_id before insert on cash_entries
  for each row execute function set_toko_id();
create trigger trg_product_barcodes_toko_id before insert on product_barcodes
  for each row execute function set_toko_id();
