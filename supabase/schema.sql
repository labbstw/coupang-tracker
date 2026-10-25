-- =============================================================================
-- 酷澎史低狙擊 — Supabase (PostgreSQL) schema
-- 在 Supabase Dashboard > SQL Editor 貼上整份執行即可（可重複執行）。
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. products：商品主表（每個 productId 一列，存最新狀態與衍生指標）
-- ---------------------------------------------------------------------------
create table if not exists products (
    product_id            bigint primary key,                 -- 酷澎商品 ID
    product_name          text        not null,
    category_name         text,
    product_image         text,
    is_rocket             boolean     not null default false, -- 火箭速配/跨境
    is_free_shipping      boolean     not null default false,

    current_price         integer     not null,               -- 最新觀測到的最低有效價格
    current_source        text        not null,               -- goldbox | event | hot | pl | search
    item_id               text,                               -- current_price 對應的規格(itemId)；同 productId 可有多個規格，價格只能同規格比較
    first_purchase_price  integer,                            -- 新戶首購價（獨立存放，不混入一般價）
    reference_price       integer     not null,               -- 參考基準價（search 常態價，否則歷史中位數）
    lowest_price          integer     not null,               -- 本站記錄以來最低價
    lowest_price_date     timestamptz,
    highest_price         integer,                            -- 本站記錄以來最高價（同規格）
    discount_rate         numeric(5,2),                       -- 降幅 %
    is_historical_low     boolean     not null default false, -- 創本站史低 且 低於參考價 >=10%

    latest_affiliate_url  text,                               -- 最新抓到的 productUrl（含動態 token）
    url_updated_at        timestamptz,

    total_units           numeric(12,2),                      -- 由商品名稱解析的總單位數（1000ml、80抽x12包…）
    unit_type             text,                               -- ml / g / 抽 / 入 …
    unit_price            numeric(12,2),                      -- current_price / total_units

    last_search_at        timestamptz,                        -- 最近一次用名稱 search 的時間（含未命中）
    consecutive_misses    integer     not null default 0,     -- search 連續未命中次數（>=7 停止追蹤）
    is_active             boolean     not null default true,
    first_seen_at         timestamptz not null default now(),
    last_seen_at          timestamptz not null default now(),

    constraint products_current_source_chk
        check (current_source in ('goldbox', 'event', 'hot', 'pl', 'search'))
);

create index if not exists idx_products_hist_low
    on products (discount_rate desc nulls last) where is_historical_low and is_active;
create index if not exists idx_products_source     on products (current_source) where is_active;
create index if not exists idx_products_rocket     on products (is_rocket) where is_active;
create index if not exists idx_products_category   on products (category_name) where is_active;
create index if not exists idx_products_last_seen  on products (last_seen_at desc);
create index if not exists idx_products_search_q   on products (last_search_at nulls first)
    where is_active and consecutive_misses < 7;

-- ---------------------------------------------------------------------------
-- 2. price_history：價格變動表（狀態機：同 product_id+source 價格不變只更新 last_seen_at）
-- ---------------------------------------------------------------------------
create table if not exists price_history (
    id            bigserial primary key,
    product_id    bigint      not null references products (product_id) on delete cascade,
    price         integer     not null,
    source        text        not null,                       -- goldbox | event | hot | pl | search
    item_id       text        not null default '',            -- 規格；'' 表示連結中解析不到
    affiliate_url text,                                       -- 該規格最近一次觀測到的分潤連結
    recorded_at   timestamptz not null default now(),         -- 此價格首次被觀測到
    last_seen_at  timestamptz not null default now(),         -- 此價格最近一次被觀測到
    constraint price_history_source_chk
        check (source in ('goldbox', 'event', 'hot', 'pl', 'search'))
);

-- 已存在的資料庫升級用（新建時上面已含此欄位）
alter table products add column if not exists highest_price integer;
alter table price_history add column if not exists affiliate_url text;

create index if not exists idx_price_history_lookup
    on price_history (product_id, source, item_id, recorded_at desc, id desc);

-- ---------------------------------------------------------------------------
-- 3. sync_logs：排程執行紀錄
-- ---------------------------------------------------------------------------
create table if not exists sync_logs (
    id               bigserial primary key,
    run_started_at   timestamptz not null default now(),
    run_finished_at  timestamptz,
    duration_seconds numeric(10,1),
    status           text        not null default 'running',  -- running | success | failed
    products_seen    integer     not null default 0,
    new_products     integer     not null default 0,
    new_price_rows   integer     not null default 0,
    api_calls        integer     not null default 0,
    search_calls     integer     not null default 0,
    error_message    text,
    details          jsonb       not null default '{}'::jsonb
);

create index if not exists idx_sync_logs_started on sync_logs (run_started_at desc);

-- ---------------------------------------------------------------------------
-- 4. recompute_metrics()：每次排程結尾呼叫，一次算完所有衍生欄位
--    p_min_days：商品首次被看到至少幾天後，才允許標記「史低」。
--                預設 0；上線初期歷史很短，建議之後調高（例如 7）避免冷啟動誤標。
-- ---------------------------------------------------------------------------
create or replace function recompute_metrics(p_min_days integer default 0)
returns integer
language plpgsql
as $$
declare
    v_rows integer;
begin
    with latest as (          -- 每個 (商品, 來源, 規格) 的最新價格
        select distinct on (product_id, source, item_id)
               product_id, source, item_id, price, last_seen_at
        from price_history
        order by product_id, source, item_id, recorded_at desc, id desc
    ),
    fresh as (                -- 48 小時內仍被看到的觀測中，取最低價（連同它的規格）
        select distinct on (product_id) product_id, source, item_id, price
        from latest
        where last_seen_at >= now() - interval '48 hours'
        order by product_id, price asc
    ),
    calc0 as (                -- 目前顯示的價格與規格
        select p.product_id,
               coalesce(f.price,   p.current_price)       as cur_price,
               coalesce(f.source,  p.current_source)      as cur_source,
               coalesce(f.item_id, p.item_id, '')         as cur_item
        from products p
        left join fresh f on f.product_id = p.product_id
    ),
    stats as (                -- 只統計「同一規格」的歷史，避免把不同規格的價格混在一起
        select c.product_id,
               min(h.price) as min_price,
               max(h.price) as max_price,
               percentile_cont(0.5) within group (order by h.price) as med_price
        from calc0 c
        join price_history h on h.product_id = c.product_id and h.item_id = c.cur_item
        group by c.product_id
    ),
    low_at as (               -- 最低價發生的時間
        select distinct on (c.product_id) c.product_id, h.recorded_at
        from calc0 c
        join stats s on s.product_id = c.product_id
        join price_history h on h.product_id = c.product_id and h.item_id = c.cur_item
                            and h.price = s.min_price
        order by c.product_id, h.recorded_at desc
    ),
    search_ref as (           -- 同規格的最新 search 常態價（不論新舊）
        select c.product_id, l.price
        from calc0 c
        join latest l on l.product_id = c.product_id and l.source = 'search'
                     and l.item_id = c.cur_item
    ),
    calc as (
        select c.product_id, c.cur_price, c.cur_source, c.cur_item,
               st.min_price, st.max_price,
               la.recorded_at as low_date,
               greatest(coalesce(sr.price, round(st.med_price)::integer), c.cur_price) as ref_price
        from calc0 c
        left join stats      st on st.product_id = c.product_id
        left join low_at     la on la.product_id = c.product_id
        left join search_ref sr on sr.product_id = c.product_id
    ),
    calc2 as (
        select c.*,
               least(coalesce(c.min_price, c.cur_price), c.cur_price) as low_price,
               greatest(coalesce(c.max_price, c.cur_price), c.cur_price) as high_price,
               round((c.ref_price - c.cur_price)::numeric / nullif(c.ref_price, 0) * 100, 1) as disc
        from calc c
    )
    update products p
    set current_price     = c.cur_price,
        current_source    = c.cur_source,
        item_id           = nullif(c.cur_item, ''),
        reference_price   = c.ref_price,
        lowest_price      = c.low_price,
        lowest_price_date = c.low_date,
        highest_price     = c.high_price,
        discount_rate     = c.disc,
        -- 史低 = 現價 <= 本站記錄最低價，且價格曾經變動過（現價低於記錄過的最高價；價格從沒變過不算）
        is_historical_low = (c.cur_price <= c.low_price
                             and c.cur_price < coalesce(c.max_price, c.cur_price)
                             and p.first_seen_at <= now() - make_interval(days => p_min_days)),
        unit_price        = round(c.cur_price::numeric / nullif(p.total_units, 0), 2)
    from calc2 c
    where c.product_id = p.product_id;

    get diagnostics v_rows = row_count;

    -- 商品的分潤連結 = 「目前顯示規格」最近一次觀測到的連結（避免連到別的規格）
    update products p
    set latest_affiliate_url = u.affiliate_url,
        url_updated_at       = u.last_seen_at
    from (
        select distinct on (h.product_id) h.product_id, h.affiliate_url, h.last_seen_at
        from price_history h
        join products pp on pp.product_id = h.product_id and h.item_id = coalesce(pp.item_id, '')
        where h.affiliate_url is not null
        order by h.product_id, h.last_seen_at desc
    ) u
    where u.product_id = p.product_id;

    return v_rows;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Row Level Security：前端用 anon key 只能「讀」商品與價格；寫入只有排程（直連 DB 角色）能做
-- ---------------------------------------------------------------------------
alter table products      enable row level security;
alter table price_history enable row level security;
alter table sync_logs     enable row level security;

drop policy if exists "public read products" on products;
create policy "public read products" on products
    for select to anon, authenticated using (is_active);

drop policy if exists "public read price_history" on price_history;
create policy "public read price_history" on price_history
    for select to anon, authenticated using (true);
-- sync_logs 不開放任何公開讀取。
