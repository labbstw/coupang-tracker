# 酷澎史低狙擊

每小時掃描酷澎（台灣）特價與熱銷商品，記錄價格歷史，把「疑似標錯價」「歷史新低」「大降價」三種商品放在手機優先的網頁上，點擊後經分潤連結導向酷澎。

| 標籤 | 條件（都只比較同一規格） |
|---|---|
| 疑似標錯價 | 1 小時內價格砍半：現價 ≤ 同來源上一筆價格的 50%，且上一筆在 2 小時內還看得到；標 24 小時 |
| 歷史新低 | 比現價出現前 30 天內的最低價還低；規格至少觀察 `HISTORICAL_LOW_MIN_DAYS` 天；標 7 天 |
| 大降價 | 比近 7 天常見價（停留最久的價格）低 4 成以上 |

計算都在 `supabase/schema.sql` 的 `recompute_metrics()`，每次掃描結尾執行。

```
GitHub Actions (每小時第 10 分，台灣時間)            Vercel (Next.js)
  collector/daily_sync.py                              web/
     │  抓酷澎 Open API → 寫入                          │  讀取商品（唯讀）
     ▼                                                  ▼
  ┌──────────────── Supabase (PostgreSQL) ────────────────┐
  │ products · price_history · sync_logs · recompute_metrics() │
  └────────────────────────────────────────────────────────┘
                                   使用者點「前往酷澎」→ /api/go/[productId] → 302 → 酷澎（帶分潤碼）
```

## 目錄

| 路徑 | 說明 |
|---|---|
| `supabase/schema.sql` | 資料表、索引、`recompute_metrics()`、RLS。可重複執行 |
| `collector/` | Python 採集器（`daily_sync.py` 為每日主流程） |
| `web/` | Next.js 16（App Router）前端 + `/api/go/[productId]` 轉址 |
| `.github/workflows/daily_scrape.yml` | 每小時排程（檔名沿用舊名，`supabase/cron.sql` 以此檔名觸發） |
| `docs/API發現與限制彙整.md` | 酷澎 API 實測限制（給後續討論用） |

## 重要設計（請先讀）

- **價格歷史：近 31 天完整保留，更早的只留精簡版。** 標籤要回看 30 天，所以 31 天內（`HISTORY_RAW_DAYS`）的每次價格變動都保留；更早的只留每個規格的最低價、最高價，加上每個來源的最新一筆（狀態機與 search 參考價需要）。價格沒變只更新 `last_seen_at`，不新增列。
- **自動清除已無價格的商品。** search 連續 7 次對不到（`MAX_CONSECUTIVE_MISSES`）且超過 90 天（約 3 個月，`PURGE_UNSEEN_DAYS`）沒有出現在任何特價/熱銷清單，就整筆刪除（價格紀錄連帶刪除）；只要又出現在清單上就會重新加入。
- **200 元濾網。** 現價低於 200 元（`MIN_TRACK_PRICE`）的商品不加入，已在資料庫的會整筆刪除（價格紀錄連帶刪除），只看現價，曾經賣多高都不例外；之後若以 200 元以上出現，會當成新商品重新加入，歷史從頭累積。
- **關鍵字找新商品。** `collector/discovery_keywords.py` 的關鍵字每天輪流搜尋（`DISCOVERY_DAILY_LIMIT`，預設 100 次），把特價/熱銷清單沒出現過的商品帶進資料庫。
- **價格只在「同規格」內比較。** 同一個 `productId` 底下有多個規格（`itemId`），熱銷/活動/Goldbox 回傳的規格常和 search 回傳的不同。所以歷史、最低價、參考價都按 `item_id` 分開算；對不上規格就不會產生折扣。
- **參考價 = 同規格的 search 常態價**（沒有就用該規格的歷史中位數）。Goldbox 商品同規格下 search 價普遍較高，這就是「特價 vs 常態價」的來源。
- **「史低」只代表本站開始記錄以來最低**，網站文案已這樣標示，請不要改成「史上最低」。
- **分潤連結不長期存放。** 連結含動態 token；點擊時若資料庫連結超過 6 小時，`/api/go` 會即時向酷澎查詢**同規格**的新連結再轉址，查詢失敗就用舊連結，再失敗用 `fallback_url`（僅允許酷澎網域），最後回首頁，不會讓使用者卡住。
- **API 用量（每小時一次）**：約 110 次清單端點（Goldbox、活動、PL、101 個熱銷分類）+ 最多 33 次 search（反查 15、關鍵字 5、追蹤 13），每次請求間隔 1.2 秒（遠低於 search 每分鐘 50 次）。每次約 4–5 分鐘。

## 需要的環境變數

| 變數 | 用在哪 | 哪裡拿 | 機密？ |
|---|---|---|---|
| `COUPANG_ACCESS_KEY` | collector、web | Coupang Partners → Tools → Partners API | 是 |
| `COUPANG_SECRET_KEY` | collector、web | 同上 | 是 |
| `DATABASE_URL` | collector | Supabase → Connect → **Session pooler**（埠 5432） | 是 |
| `NEXT_PUBLIC_SUPABASE_URL` | web | Supabase → Project Settings → API | 否 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | web | 同上（`sb_publishable_…`） | 否（設計上可公開） |
| `SUPABASE_SECRET_KEY` | web（僅伺服器端） | 同上（`sb_secret_…`） | **是，絕不能加 `NEXT_PUBLIC_`** |
| `HISTORICAL_LOW_MIN_DAYS` | GitHub **Variable** | 自訂，建議 `7` | 否 |

> `DATABASE_URL` 請用 **Session pooler**。Direct connection 是 IPv6，GitHub Actions 連不上。密碼若含 `@ # /` 等符號，要百分比編碼（`@` → `%40`）。

---

## 上線流程

### 1. Supabase

1. 建立專案（Free 方案即可）。
2. 套用資料表，二選一：
   - 在 **SQL Editor** 貼上 `supabase/schema.sql` 全文執行；或
   - 設好 `collector/.env` 的 `DATABASE_URL` 後執行 `python apply_schema.py`。
3. 到 **Project Settings → API** 記下 Project URL、Publishable key、Secret key。

### 2. 本機驗證（建議）

```bash
cd collector
python -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # 填入三個變數
python -m unittest test_spec_parser test_item_id
python test_connection.py       # 驗證酷澎簽章 + 資料庫寫入（寫入會回復，不留資料）
python daily_sync.py            # 完整跑一次，約 8–10 分鐘
```

```bash
cd web
npm install
cp .env.example .env.local      # 填入上表 web 用的變數
npm run dev                     # http://localhost:3000
```

### 3. GitHub Actions（每日採集）

1. 把專案推到 GitHub（`.env`、`.env.local`、`.pgdata/` 已被 `.gitignore` 排除，推之前再確認 `git status`）。
2. **Settings → Secrets and variables → Actions → Secrets** 新增：
   `COUPANG_ACCESS_KEY`、`COUPANG_SECRET_KEY`、`DATABASE_URL`。
3. 同頁的 **Variables** 新增 `HISTORICAL_LOW_MIN_DAYS` = `7`（商品至少被觀察 7 天才能標「史低」，避免剛上線的冷啟動誤標）。
4. **Actions → Hourly price scan → Run workflow** 手動跑一次，確認成功。
5. 設定準時觸發（見下一節）。GitHub 自己的排程常延遲 2–6 小時，只當備援。

### 3-1. 準時觸發（Supabase pg_cron）

Supabase 的 `pg_cron` 每小時第 10 分呼叫 GitHub API 啟動 workflow。GitHub 自己的排程（每小時第 40 分）保留為備援：若前 45 分鐘內已有成功的執行，備援會自動跳過。

1. 建立 GitHub fine-grained token：GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token
   - Repository access：**Only select repositories** → `coupang-tracker`
   - Permissions → Repository permissions → **Actions：Read and write**（其餘不用開）
   - Expiration 最長一年，**到期前要換新**，否則準時觸發會停（備援排程仍會跑）
2. Supabase → SQL Editor 執行（把 token 貼進去；token 只存在 Supabase Vault，不進 repo）：
   ```sql
   select vault.create_secret('github_pat_...', 'github_dispatch_token', 'Triggers the daily sync workflow');
   ```
   之後換 token：
   ```sql
   select vault.update_secret(id, 'github_pat_新的...') from vault.secrets where name = 'github_dispatch_token';
   ```
3. 套用排程：`python apply_schema.py cron.sql`（或在 SQL Editor 貼上 `supabase/cron.sql`）。
4. 確認：`select * from cron.job;` 看到 `hourly-scan`；觸發後 `select status_code from net._http_response order by id desc limit 1;` 應為 `204`。

注意事項：
- 公開 repo 若 60 天沒有任何 commit，GitHub 會自動停用排程，需手動重新啟用。
- **repo 必須是公開的。** 公開 repo 的 Actions 不計分鐘；私有 repo 免費額度每月 2,000 分鐘，每小時掃描約需 3,600 分鐘，會中途停擺。金鑰都放在 GitHub Secrets，公開 repo 不會外洩。
- 每次執行會寫一筆 `sync_logs`（狀態、API 次數、耗時、錯誤），可在 Supabase Table Editor 查看。

### 4. Vercel（網站）

1. **Add New → Project**，匯入同一個 repo。
2. **Root Directory 設為 `web`**（Framework 會自動偵測為 Next.js）。
3. **Environment Variables** 新增（Production 與 Preview 都要）：
   `NEXT_PUBLIC_SUPABASE_URL`、`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`、`SUPABASE_SECRET_KEY`、`COUPANG_ACCESS_KEY`、`COUPANG_SECRET_KEY`。
4. Deploy。
5. （建議）**Settings → Functions → Function Region** 選離資料庫近的區域（Supabase 在孟買 `ap-south-1` 時選 `bom1`），可減少每次載入的資料庫延遲。
6. 驗證：開首頁看商品；點一個「前往酷澎搶購」確認會跳到酷澎且網址帶 `AF1077628` 之類的你的分潤碼；用 LINE 傳連結給自己，確認會跳出 LINE 內建瀏覽器。

> Vercel **Hobby 方案僅限個人／非商業使用**。網站有分潤收入，屬商業用途，正式營運前請確認是否需要 Pro 或改用其他主機。

### 5. 上線檢查清單

- [ ] `test_connection.py` 全部 OK，手動執行一次 workflow 成功
- [ ] 首頁底部／頂部有「分潤揭露」聲明（已內建，勿移除）
- [ ] 頁面標示「最後更新時間」（已內建）
- [ ] 已向 partnertw@coupang.com 確認條款是否允許價格快取與此用量（**尚未確認**）
- [ ] 所有曾貼在聊天或截圖中的密碼／金鑰已重設（見下）

---

## 安全注意

- **曾在對話中出現的機密請全部重設**：Supabase 資料庫密碼、Coupang Secret Key。重設後同步更新 `collector/.env`、`web/.env.local`、GitHub Secrets、Vercel 環境變數。
- 前端只持有 Publishable key，RLS 只允許讀取 `products`（上架中）與 `price_history`；`sync_logs` 不公開。寫入只有排程（直連資料庫）與 `/api/go`（Secret key，伺服器端）能做。
- `/api/go` 的 `fallback_url` 只接受 `https` 且網域為 `*.coupang.com`、`coupa.ng`、`coupang.onelink.me`，不會被用作開放式轉址。

## 已知限制

- **改成每小時掃描後，前幾天標籤會偏少**：疑似標錯價要有前一小時的價格才能比，大降價要累積 7 天常見價；過去 12 小時一筆的資料抓不到這兩種。
- 同一商品若某天榜單給的是 A 規格、隔天給 B 規格，歷史會分開累積，資料密度會比預期低。
- 清單商品每小時更新一次；只靠 search 追蹤的商品一天約更新一次。點進去時價格可能已變動，頁面已標示更新時間與「以酷澎頁面為準」。
- search 只回 10 筆且不能翻頁、關鍵字上限 50 字；商品名稱太通用時可能對不到（連續 7 次未命中會停止追蹤該商品）。
- 點擊時若連結過期需即時查詢酷澎（約 0.5 秒）；大量同時點擊會受 search 每分鐘 50 次上限影響（超限時會退回舊連結）。

## 調整參數（`collector/.env` 或 GitHub 環境變數）

| 變數 | 預設 | 說明 |
|---|---|---|
| `MIN_REQUEST_INTERVAL` | `1.2` | 每次酷澎請求最小間隔（秒） |
| `SYNC_MAX_EVENTS` | `10` | 每次抓商品的活動數 |
| `REVERSE_LOOKUP_LIMIT` | `15` | 步驟 2（反查常態價）每次 search 上限 |
| `TRACK_DAILY_LIMIT` | `300` | 步驟 3（追蹤清單）每個台灣日 search 上限 |
| `TRACK_PER_RUN` | `13` | 步驟 3 每次上限（把每日額度分到每小時） |
| `DISCOVERY_DAILY_LIMIT` / `DISCOVERY_PER_RUN` | `100` / `5` | 關鍵字搜尋每日／每次上限 |
| `HISTORY_RAW_DAYS` | `31` | 完整保留價格變動的天數 |
| `MIN_TRACK_PRICE` | `200` | 低於此價的商品不追蹤 |
| `HISTORICAL_LOW_MIN_DAYS` | `0` | 規格被看到至少幾天才可標「歷史新低」「大降價」 |

