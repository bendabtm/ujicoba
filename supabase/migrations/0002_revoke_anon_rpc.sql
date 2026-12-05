revoke execute on function auth_toko_id() from anon;
revoke execute on function create_sale(uuid, uuid, text, text, sale_item_input[], bigint, sale_payment_input[], bigint, bigint, text) from anon;
revoke execute on function pay_kasbon(uuid, bigint, uuid) from anon;
