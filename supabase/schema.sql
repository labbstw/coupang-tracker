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
    discount_rate         numeric(5,2),                       -- 降幅 %（相對 compare_price）
    is_historical_low     boolean     not null default false, -- 歷史新低：比近 30 天最低價還低
    is_mispriced          boolean     not null default false, -- 疑似標錯價：1 小時內價格砍半
    is_big_drop           boolean     not null default false, -- 大降價：比近 7 天常見價低 4 成以上
    mispriced_from        integer,                            -- 砍半前的價格
    low_30d               integer,                            -- 這次價格出現前 30 天的最低價
    common_price_7d       integer,                            -- 這次價格出現前，近 7 天停留最久的價格
    compare_price         integer,                            -- 卡片上劃掉的比較價
    price_changed_at      timestamptz,                        -- 現價首次出現的時間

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

-- 已存在的資料庫升級用（新建時上面已含這些欄位）
alter table products add column if not exists is_mispriced     boolean not null default false;
alter table products add column if not exists is_big_drop      boolean not null default false;
alter table products add column if not exists mispriced_from   integer;
alter table products add column if not exists low_30d          integer;
alter table products add column if not exists common_price_7d  integer;
alter table products add column if not exists compare_price    integer;
alter table products add column if not exists price_changed_at timestamptz;

create index if not exists idx_products_hist_low
    on products (discount_rate desc nulls last) where is_historical_low and is_active;
create index if not exists idx_products_alerts
    on products (discount_rate desc nulls last)
    where is_active and (is_mispriced or is_historical_low or is_big_drop);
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
--    p_min_days：規格首次被看到至少幾天後，才允許標記「歷史新低」「大降價」。
--                預設 0；上線初期歷史很短，建議之後調高（例如 7）避免冷啟動誤標。
--
--    三種標籤（都只比較同一規格 item_id 的價格）：
--      疑似標錯價：現價 <= 同來源上一筆價格的 50%，且上一筆價格在 2 小時內還被看到；
--                  降價後 24 小時內、且 3 小時內仍看得到現價才標。
--      歷史新低：  現價 < 現價出現前 30 天內的最低價；新低出現後 7 天內才標。
--      大降價：    現價 <= 近 7 天常見價 x 60%；常見價 = 現價出現前，近 7 天停留最久的價格。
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
               id, product_id, source, item_id, price, recorded_at, last_seen_at
        from price_history
        order by product_id, source, item_id, recorded_at desc, id desc
    ),
    fresh as (                -- 48 小時內仍被看到的觀測中，取最低價（連同它的規格）
        select distinct on (product_id) id, product_id, source, item_id, price, recorded_at, last_seen_at
        from latest
        where last_seen_at >= now() - interval '48 hours'
        order by product_id, price asc, last_seen_at desc
    ),
    calc0 as (                -- 目前顯示的價格與規格；cur_id 為 null 表示近期沒看到，不給標籤
        select p.product_id,
               coalesce(f.price,   p.current_price)       as cur_price,
               coalesce(f.source,  p.current_source)      as cur_source,
               coalesce(f.item_id, p.item_id, '')         as cur_item,
               f.id                                       as cur_id,
               f.recorded_at                              as cur_since,
               f.last_seen_at                             as cur_seen
        from products p
        left join fresh f on f.product_id = p.product_id
    ),
    prev as (                 -- 同來源、同規格的上一筆價格（判斷砍半）
        select distinct on (c.product_id) c.product_id, h.price, h.last_seen_at
        from calc0 c
        join price_history h on h.product_id = c.product_id and h.source = c.cur_source
                            and h.item_id = c.cur_item and h.id <> c.cur_id
                            and h.recorded_at <= c.cur_since
        where c.cur_id is not null
        order by c.product_id, h.recorded_at desc, h.id desc
    ),
    prior as (                -- 現價出現之前的同規格歷史（任何來源）
        select c.product_id,
               min(h.price) filter (where h.last_seen_at >= c.cur_since - interval '30 days') as low_30d,
               min(h.recorded_at) as first_at
        from calc0 c
        join price_history h on h.product_id = c.product_id and h.item_id = c.cur_item
                            and h.recorded_at < c.cur_since
        where c.cur_id is not null
        group by c.product_id
    ),
    spans as (                -- 近 7 天每個價格停留多久（每筆至少算 1 小時，只看過一次也算數）
        select c.product_id, h.price,
               sum(greatest(extract(epoch from least(h.last_seen_at, c.cur_since)
                                             - greatest(h.recorded_at, now() - interval '7 days')), 0)
                   + 3600) as secs
        from calc0 c
        join price_history h on h.product_id = c.product_id and h.item_id = c.cur_item
                            and h.recorded_at < c.cur_since
                            and h.last_seen_at >= now() - interval '7 days'
        where c.cur_id is not null
        group by c.product_id, h.price
    ),
    common as (
        select distinct on (product_id) product_id, price as common_7d
        from spans
        order by product_id, secs desc, price asc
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
        select c.*,
               st.min_price, st.max_price,
               la.recorded_at as low_date,
               greatest(coalesce(sr.price, round(st.med_price)::integer), c.cur_price) as ref_price,
               pv.price as prev_price, pv.last_seen_at as prev_seen,
               bf.low_30d, bf.first_at, cm.common_7d
        from calc0 c
        left join stats      st on st.product_id = c.product_id
        left join low_at     la on la.product_id = c.product_id
        left join search_ref sr on sr.product_id = c.product_id
        left join prev       pv on pv.product_id = c.product_id
        left join prior      bf on bf.product_id = c.product_id
        left join common     cm on cm.product_id = c.product_id
    ),
    flags as (
        select c.*,
               coalesce(c.cur_price <= c.prev_price * 0.5
                        and c.cur_since - c.prev_seen <= interval '2 hours'
                        and c.cur_since >= now() - interval '24 hours'
                        and c.cur_seen  >= now() - interval '3 hours', false) as f_mis,
               coalesce(c.cur_price < c.low_30d
                        and c.first_at  <= now() - make_interval(days => p_min_days)
                        and c.cur_since >= now() - interval '7 days'
                        and c.cur_seen  >= now() - interval '26 hours', false) as f_low,
               coalesce(c.cur_price <= c.common_7d * 0.6
                        and c.first_at  <= now() - make_interval(days => p_min_days)
                        and c.cur_seen  >= now() - interval '26 hours', false) as f_drop
        from calc c
    ),
    calc2 as (
        select f.*,
               least(coalesce(f.min_price, f.cur_price), f.cur_price) as low_price,
               greatest(coalesce(f.max_price, f.cur_price), f.cur_price) as high_price,
               -- 有標籤時和觸發標籤的價格比（取最高的那個）；沒有標籤時和參考價比
               coalesce(greatest(case when f.f_mis  then f.prev_price end,
                                 case when f.f_drop then f.common_7d end,
                                 case when f.f_low  then f.low_30d end),
                        f.ref_price) as cmp_price
        from flags f
    )
    update products p
    set current_price     = c.cur_price,
        current_source    = c.cur_source,
        item_id           = nullif(c.cur_item, ''),
        reference_price   = c.ref_price,
        lowest_price      = c.low_price,
        lowest_price_date = c.low_date,
        highest_price     = c.high_price,
        compare_price     = c.cmp_price,
        discount_rate     = round((c.cmp_price - c.cur_price)::numeric / nullif(c.cmp_price, 0) * 100, 1),
        is_mispriced      = c.f_mis,
        is_historical_low = c.f_low,
        is_big_drop       = c.f_drop,
        mispriced_from    = case when c.f_mis then c.prev_price end,
        low_30d           = c.low_30d,
        common_price_7d   = c.common_7d,
        price_changed_at  = c.cur_since,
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
