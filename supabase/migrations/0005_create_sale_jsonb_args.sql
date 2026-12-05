drop function if exists create_sale(uuid, uuid, text, text, sale_item_input[], bigint, sale_payment_input[], bigint, bigint, text);

create or replace function create_sale(
  p_session_id uuid,
  p_customer_id uuid,
  p_buyer_name text,
  p_note text,
  p_items jsonb,
  p_discount_total bigint,
  p_payments jsonb,
  p_cash_received bigint,
  p_change_given bigint,
  p_device_code text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_toko_id uuid := auth_toko_id();
  v_member_id uuid;
  v_sale_id uuid := gen_random_uuid();
  v_subtotal bigint := 0;
  v_total bigint;
  v_receipt_no text;
  v_seq bigint;
  item record;
  pay record;
  v_cost_c100 bigint;
begin
  if v_toko_id is null then raise exception 'tidak ada toko untuk pengguna ini'; end if;
  select id into v_member_id from members where auth_user_id = auth.uid() and toko_id = v_toko_id limit 1;
  if v_member_id is null then raise exception 'anggota tidak ditemukan untuk toko ini'; end if;

  select coalesce(max(substring(receipt_no from '\d+$')::bigint), 0) + 1 into v_seq
    from sales where toko_id = v_toko_id and receipt_no like p_device_code || '-%';
  v_receipt_no := p_device_code || '-' || lpad(v_seq::text, 6, '0');

  for item in select * from jsonb_to_recordset(p_items) as x(
    product_id uuid, unit_id uuid, free_name text, qty bigint, qty_base bigint, unit_price bigint, discount bigint
  ) loop
    v_subtotal := v_subtotal + (item.qty * item.unit_price - coalesce(item.discount,0));
  end loop;
  v_total := v_subtotal - coalesce(p_discount_total, 0);

  insert into sales (id, toko_id, session_id, member_id, receipt_no, customer_id, buyer_name, note,
    subtotal, discount_total, total, cash_received, change_given, occurred_at, business_date)
  values (v_sale_id, v_toko_id, p_session_id, v_member_id, v_receipt_no, p_customer_id, p_buyer_name, p_note,
    v_subtotal, coalesce(p_discount_total,0), v_total, coalesce(p_cash_received,0), coalesce(p_change_given,0), now(), current_date);

  for item in select * from jsonb_to_recordset(p_items) as x(
    product_id uuid, unit_id uuid, free_name text, qty bigint, qty_base bigint, unit_price bigint, discount bigint
  ) loop
    v_cost_c100 := 0;
    if item.product_id is not null then
      select current_cost_c100 into v_cost_c100 from products where id = item.product_id and toko_id = v_toko_id;
    end if;
    insert into sale_items (sale_id, product_id, unit_id, free_name, qty, qty_base, unit_price, discount, line_total, cost_c100)
    values (v_sale_id, item.product_id, item.unit_id, item.free_name, item.qty, item.qty_base, item.unit_price, coalesce(item.discount,0),
      item.qty * item.unit_price - coalesce(item.discount,0), v_cost_c100);

    if item.product_id is not null then
      update products set stock_qty = stock_qty - item.qty_base, updated_at = now() where id = item.product_id and toko_id = v_toko_id;
      insert into stock_movements (toko_id, product_id, qty_base, type, ref_id, member_id)
      values (v_toko_id, item.product_id, -item.qty_base, 'sale', v_sale_id, v_member_id);
    end if;
  end loop;

  for pay in select * from jsonb_to_recordset(p_payments) as x(method text, amount bigint, reference text) loop
    insert into sale_payments (sale_id, method, amount, reference) values (v_sale_id, pay.method, pay.amount, pay.reference);
    if pay.method = 'kasbon' then
      if p_customer_id is null then raise exception 'pelanggan wajib untuk kasbon'; end if;
      insert into customer_ledger (toko_id, customer_id, account, type, amount, sale_id, member_id)
      values (v_toko_id, p_customer_id, 'kasbon', 'utang', pay.amount, v_sale_id, v_member_id);
      update customers set kasbon_balance = kasbon_balance + pay.amount, updated_at = now() where id = p_customer_id and toko_id = v_toko_id;
    elsif pay.method = 'saldo' then
      if p_customer_id is null then raise exception 'pelanggan wajib untuk pakai saldo'; end if;
      insert into customer_ledger (toko_id, customer_id, account, type, amount, sale_id, member_id)
      values (v_toko_id, p_customer_id, 'saldo', 'pakai', pay.amount, v_sale_id, v_member_id);
      update customers set saldo_balance = saldo_balance - pay.amount, updated_at = now() where id = p_customer_id and toko_id = v_toko_id;
    end if;
  end loop;

  return v_sale_id;
end;
$$;

revoke execute on function create_sale(uuid, uuid, text, text, jsonb, bigint, jsonb, bigint, bigint, text) from anon;
