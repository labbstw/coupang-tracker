# 酷澎（台灣）Partners 開放 API：實測發現與限制彙整

> 用途：提供給其他 AI / 顧問討論「每日史低價提醒網站」的架構。
> 實測日期：2026-10-17。以下標示「實測」者為實際呼叫結果，標示「未驗證」者為推測或待確認。
> 本文件不含任何金鑰。

---

## 1. 專案目標

- 做一個**每日自動更新**的動態網頁，當商品價格創下**歷史低點**時出現在頁面上提醒。
- 點擊後透過**我的分潤連結**導向酷澎購買。
- 目標客群：愛撿便宜、衝動性購買的消費者。
- 營運方式：系統每日自動產出「疑似史低」候選清單，**由我人工挑選並手動推播**（LINE / Telegram / 社群等），不追求完全自動。
- 已同意的資料策略（兩條線並行）：
  1. 追蹤熱銷品 + 每日特價（goldbox）。
  2. 把熱銷榜與 goldbox 上出現過的商品全部記錄下來，之後每天用**商品名稱**呼叫 search 專門追蹤。

## 2. API 基本資訊

- Base URL：`https://api-gateway.tw.coupang.com/v2/providers/affiliate_open_api/apis/openapi/v1/`
- Reco API 另有 v2 端點：`.../openapi/v2/products/reco`（POST）
- 認證：HMAC-SHA256，放在 `Authorization` header。
  - 簽章訊息 = `signed-date + HTTP方法 + path + query`
  - signed-date 格式 `yyMMdd'T'HHmmss'Z'`（GMT）
  - header 格式：`CEA algorithm=HmacSHA256, access-key=..., signed-date=..., signature=...`
  - 簽章會過期，每次請求重新產生。
- Access Key / Secret Key 只能放在後端排程，**不能放在前端網頁**。
- 官方文件頁：https://partners.tw.coupang.com/#help/open-api （分頁：Guide / Document / Reco API / FAQ）

## 3. 端點清單與官方標示的限制

| 端點 | 說明 | 官方限制 |
|---|---|---|
| GET `/products/hotcategories` | 熱門分類列表 | — |
| GET `/products/hotcategories/{categoryId}` | 分類熱門商品 | — |
| GET `/products/bestcategories/{categoryId}` | 分類最佳商品 | — |
| GET `/products/goldbox` | 每日特價 | 每天 07:30 更新 |
| GET `/products/coupangPL` | Coupang 自有品牌商品 | — |
| GET `/products/coupangPL/{brandId}` | 各自有品牌商品 | — |
| GET `/products/search` | 關鍵字搜尋 | **每分鐘最多 50 次** |
| GET `/events` | 熱門活動列表 | — |
| GET `/events/{eventId}/products` | 活動商品 | — |
| GET `/reports/clicks` `/orders` `/cancels` `/commission` | 我的點擊/訂單/取消/收益日報 | **每小時最多 500 次**；每天 12:00 更新 |
| GET `/reports/ads/*`（impression-click, orders, cancels, performance, commission） | 橫幅與動態橫幅廣告報表 | 同上 |
| POST `/deeplink` | Coupang URL 轉成帶追蹤碼短網址 | — |
| POST `/v2/.../products/reco` | 廣告位即時推薦（可帶 site/app/device/imp/user/affiliate 參數） | 每分鐘最多 1000 次 |

## 4. 實測發現（重點）

### 4.1 回傳欄位
- 商品類回傳欄位：`productId`、`productName`、`productPrice`、`productImage`、`productUrl`、`categoryName`、`isRocket`、`isFreeShipping`。
- goldbox 另有 `rank`、`keyword`（值為 "Gold box"）。
- search 的 `data` 結構為 `{landingUrl, productData[]}`，商品另可能有 `firstPurchasePrice`。
- events 清單欄位：`eventId`、`eventName`、`landingUrl`、`productCount`、`startDate`、`endDate`。
- **沒有原價、折扣率、價格歷史欄位**（goldbox 與 search 皆無）。→ 歷史價格必須自己每天記錄累積。

### 4.2 分潤連結
- 每個商品的 `productUrl` **已經內含我的追蹤碼**（`AF1077628`），不需要另外呼叫 deeplink。
- 連結內含動態值（`traceid`、`requestId`、`token` 等），**每次呼叫都不同** → 不要把連結長期存起來重複使用；應儲存 `productId`，顯示時再取當下連結（是否過期未驗證）。
- API 回應訊息會提醒：寫文章時必須聲明「我可能會從合作夥伴的活動中收取佣金」→ 網頁需放分潤揭露。

### 4.3 各端點筆數限制（實測）
- `goldbox`：一次 30 筆，無分頁。
- `hotcategories`：只回 **10 個分類**（茶飲 543、泡麵 352、面紙 668、深層水/其他飲料 565、洗髮精 681、其他零食 506、沐浴乳 690、一般洗衣精 926、殺菌乳 2611、馬鈴薯/甘薯零食 6218）。
- `hotcategories/{id}`：每分類約 17–20 筆；10 個分類合計 168 個不重複商品。
- `search`：**一次最多 10 筆**。`limit` 超過 10 回 400「limit is out of range」；`page`、`offset` 參數**無效**（回傳與第一頁相同）。→ 不能翻頁。
- `bestcategories/{id}`：用熱銷分類的 ID（如 543）呼叫會回 400「category id is not found」→ 兩者分類 ID 體系不同，best 的 ID 來源尚未找到。
- `events`：20 個活動；`events/{id}/products` 每活動 20 筆（測 5 個活動得 74 個新商品，全部約 300 個）。
- `coupangPL`：20 筆商品。
- `hotcategories/{id}` 對任意數字：非真實分類 ID 回 rCode 0 但 0 筆（不報錯）；真實 ID（352、543、668）正常。→ **推測**其他真實分類 ID 也可用，尚未驗證，且需先取得酷澎完整分類 ID 清單（未知來源，可能要從網站分類樹整理）。

### 4.4 吞吐量（實測）
- 20 個不同關鍵字的 search：耗時約 9 秒（約 0.45 秒/次），共得 138 個新的不重複商品（新商品比例約 69%），未被限流。
- 一輪總測試（熱銷+goldbox+5 個活動+20 次 search）：**409 個不重複商品**，總耗時不到一分鐘。
- 理論上限：search 50 次/分鐘 ≈ 7.2 萬次/天；每次 10 筆。實務估算：每天 2000 個關鍵字約 40 分鐘，可掃到約 1 萬多個商品（未考慮重複與規格變體）。

### 4.5 關鍵發現：用商品名稱 search 能找回同一商品，且提供「正常價」基準
- 取 goldbox 前 5 個商品，以其 `productName` 呼叫 search：**5/5 都在結果中找到相同 `productId`**。
- 同一商品在兩端點的價格不同，search 價格多半較高，可當正常價基準：

| 商品 | goldbox 價 | search 價 |
|---|---|---|
| J'SOOP 角蛋白洗髮精 1000g | 375 | 435 |
| LionHeim 玉米澱粉垃圾袋 | 165 | 330 |
| HOUSE 折疊椅 | 75 | 146 |
| comet 菜瓜布 | 166 | 277 |
| CAPTAIN 旅行箱 2 件組 | 2952 | 2624（反而較低，疑似規格/組合/賣家不同） |

- 結論：撒網（榜單+goldbox）→ 用名稱 search 鎖定追蹤，可在**第一天就取得特價商品的平常價**，不必等累積。
- 風險：樣本僅 5 筆；名稱太通用時目標商品可能不在前 10 筆；不同端點價格可能對應不同規格/賣家，**必須記錄價格來源（goldbox / hot / search / event）**，不要混成同一條歷史線。

## 5. 核心限制與設計挑戰

1. **沒有價格歷史**：歷史低點只能自己每天快照累積；無法回補過去；剛開始無法判斷，至少 30 天才有說服力、90 天更可信。→ **越早開始記錄越好，網頁可以晚點做**。
2. **歷史有缺口**：商品只在上榜/特價/被搜到時才有記錄，所以對外只能稱「**本站記錄以來最低**」，不能說「史上最低」（避免誇大宣傳與信任問題）。
3. **倖存者偏差**：熱銷/特價商品本來就常在促銷，觀察到的低點可能只是促銷週期的一部分。
4. **史低定義需設計**：單純「低於過去最低價」易被小波動或賣家誤標觸發。建議：低於過去 N 天最低價，且比中位價低一定幅度（如 ≥10%）。
5. **商品比對**：同名商品的規格、組合、賣家變動，會導致價格不可比；`productId` 是否能穩定對應單一規格未驗證。
6. **價格時效**：每日一次快照，使用者點進去時價格可能已變動；網頁要標示更新時間。
7. **search 不能翻頁、每次 10 筆**：廣度要靠「大量不同關鍵字」而非單一關鍵字深挖。
8. **無法列舉全商品**：沒有「列出所有商品」端點，全站掃描不可行。

## 6. 擴大廣度的方案（構想）

1. **自我擴張關鍵字**：從已抓商品名稱抽取品牌/品類詞，作為下一輪 search 關鍵字。
2. **補足分類 ID**：取得酷澎完整分類 ID（未驗證來源），逐一呼叫 `hotcategories/{id}`。
3. **納入活動與自有品牌**：`events`、`coupangPL` 本身就是促銷商品。
4. **兩階段追蹤**：撒網（榜單/goldbox/活動每日全記錄）→ 鎖定（出現 ≥N 次的商品加入追蹤清單，每日以名稱 search 追價）。

## 7. 合規與風險（待確認）

- 開放 API 頁面**未載明**使用條款對「價格快取、顯示方式、大量或自動化呼叫」的限制，**未驗證**。計畫寫信詢問 partnertw@coupang.com。
- 在得到答覆前，暫定每日呼叫量控制在合理範圍（例如 ≤1000 次/天）。
- 網頁需有分潤揭露聲明。
- 是否有帳號層級風控（高頻呼叫被停權）未知。
- 金鑰曾貼在聊天中，之後應重新產生。

## 8. 建議的初步架構（供討論）

- 排程（GitHub Actions cron 或雲端 cron / 本機排程）每天：撈熱銷 + goldbox + 活動 + 自有品牌 → 寫入資料庫 → 對追蹤清單做名稱 search → 判斷史低 → 輸出候選清單與靜態網頁。
- 資料庫：SQLite 起步。表：`products`（productId、名稱、分類、首次/最後出現日）、`prices`（productId、日期、價格、來源、isRocket）、`watchlist`。
- 前端：靜態網頁（Cloudflare Pages / GitHub Pages），每日重新產生；點擊時使用當下取得的 `productUrl`（分潤連結）。
- 推播：人工從候選清單挑選，手動發送。
- 成本：幾乎為零（無需自架伺服器）。

## 9. 待討論 / 待驗證事項

1. 是否需要先寫信確認條款與呼叫量上限。
2. 如何取得完整的酷澎分類 ID；`bestcategories` 的 ID 從哪來。
3. `productId` 與規格/賣家的對應穩定度；search 名稱比對的命中率（需大樣本統計）。
4. 分潤連結內動態參數（token/requestId）是否會過期；網頁該即時取連結，還是定期更新。
5. 史低判斷演算法（時間窗、降幅門檻、最少觀察天數、異常值過濾）。
6. 追蹤品類取捨：全品類，或先挑 3C / 嬰幼兒 / 保健食品等單一品類深耕（較易找到固定受眾）。
7. 導流管道（LINE 官方帳號 / Telegram / Threads / Dcard / PTT / SEO）才是商業成敗關鍵，需另行規劃。
8. 競品調查：市面上是否已有酷澎價格追蹤工具（未查）。
