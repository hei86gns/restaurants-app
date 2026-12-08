-- 食べログのお店ページのURLを保存する列を追加する（詳細画面から開いたり、人に共有したりする）
alter table public.restaurants
  add column if not exists tabelog_url text;
