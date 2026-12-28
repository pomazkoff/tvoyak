-- Клиент подписывается на cat_bag_runs и cat_bag_strokes в общем канале
-- партии. Без этих таблиц в публикации supabase_realtime падает вся подписка.

do $$
declare
  v_table text;
begin
  foreach v_table in array array['cat_bag_runs', 'cat_bag_strokes'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end;
$$;
