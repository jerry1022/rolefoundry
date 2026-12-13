import type { Messages } from "../zh-TW/types";
export const roleLabs = {
  "Lead a study group": "帶一場讀書會",
  "10 timed cases with QR codes. Print the questions or save the slides for offline use.":
    "10 題計時練習附 QR Code，可列印題本或儲存離線投影片。",

  "What if you changed one thing?": "如果只改一個條件呢？",
  Original: "原始結果",
  "New result": "調整後",
  "Explain it in an interview": "試著在面試中說明",
  "Download the comparison": "下載比較結果",
  "Practice on fictional data": "模擬資料練習",
  "What I would test next": "我會再驗證什麼",
  "Correct just one retrieved passage. Leave the answer unchanged.":
    "只修正一筆檢索結果，保留原本的回答。",
  "Fix Q3": "修正 Q3",
  "Fix Q5": "修正 Q5",
  "Correct passages": "正確的引用段落數",
  "Supported correct answers": "有依據的正確答案數",
  "Why does fixing Q5 improve retrieval without increasing the number of supported answers?":
    "修正 Q5 後，為什麼檢索變準了，有依據的正確答案卻沒增加？",
  "Move the alert threshold from 0.50.": "把警示門檻從 0.50 調高或調低。",
  "Missed churn cases": "漏掉的流失客戶",
  "False alarms": "誤報數",
  "Which threshold would you choose if missing a customer costs more than an unnecessary call?":
    "如果錯過一名流失客戶的成本比多打一通電話更高，你會選哪個門檻？",
  "Add one conversion event to B. Choose who converted.":
    "在 B 版多加一次轉換，指定是哪位訪客完成的。",
  "V4 again": "V4 再轉換",
  "V5 for the first time": "V5 首次轉換",
  "B per event (%)": "B 的事件轉換率（%）",
  "B per visitor (%)": "B 的訪客轉換率（%）",
  "How would you show the team that repeated conversions and new customers tell different stories?":
    "你會怎麼讓團隊看懂，重複轉換和新增轉換客戶的意義有何不同？",
  "Insert a conflicting shop order O2 with revision 2 and 9 units. The first row wins ties.":
    "加入有衝突的 shop 訂單 O2，版本 2、數量 9。遇到相同版本時，保留先到的資料。",
  "Insert last": "放在最後",
  "Insert first": "放在最前",
  "Distinct orders": "不重複訂單數",
  "Total units": "商品總件數",
  "If order counts stay the same, what else would you check before trusting a replay?":
    "即使訂單數沒變，還要檢查什麼才敢採用重跑結果？",
  "Move one candidate request between latency buckets.": "將候選版本的一筆請求移到另一個延遲區間。",
  "360 → 60 ms": "360 → 60 毫秒",
  "60 → 360 ms": "60 → 360 毫秒",
  "Mean (ms)": "平均值（毫秒）",
  "p95 (ms)": "p95（毫秒）",
  "Would you launch if a single request could change the decision? What larger sample would you collect?":
    "如果一筆請求就能改變結論，你會上線嗎？還會怎麼擴大樣本？",
  "Move the defect threshold from 0.50 for all frames.":
    "調整所有影格的瑕疵判定門檻，原本為 0.50。",
  "Missed defects": "漏檢數",
  "Which frames would you inspect before choosing a threshold for dim light?":
    "在決定昏暗環境的判定門檻之前，你會先檢查哪些影格？",
  "Include all five tickets. The original estimate assumes zero time for rework.":
    "計入全部五件案件。原始估計假設重做不花時間。",
  "6 min per rework": "每件重做 6 分鐘",
  "12 min per rework": "每件重做 12 分鐘",
  "Rework (min)": "重做時間（分鐘）",
  "Net time saved (min)": "淨節省時間（分鐘）",
  "How much rework per urgent ticket would erase all time savings?":
    "每件急件重做幾分鐘，就會用掉全部省下的時間？",
  "Change the 0.90 confidence threshold. Remove duplicates and require an amount.":
    "調整原本為 0.90 的信心門檻。排除重複文件，金額仍為必填。",
  "Ready for routine review": "一般審核件數",
  "Needs manual review": "人工審核件數",
  "Which document always needs a person, even at the lower threshold? Why?":
    "即使調低門檻，哪份文件仍需要人工審核？為什麼？",
  "Supply a hypothetical accuracy for seed 44 without context.":
    "假設隨機種子 44 在沒有上下文時得到一個準確率。",
  "Paired seeds": "配對種子數",
  "Mean gain with context (percentage points)": "加入上下文的平均增幅（百分點）",
  "Can the sign of the average change? What should you report about the missing run?":
    "平均增幅會由正轉負嗎？應該怎麼交代缺少的那次實驗？",
  "Start with all six rewrites. Inspect three from one version.":
    "原始結果包含六筆改寫。一次只看一個版本的三筆。",
  "Version A": "A 版",
  "Version B": "B 版",
  "Changed deadlines": "期限變更數",
  "Changed tones": "語氣變更數",
  "When is a change in tone acceptable, and which facts must stay fixed?":
    "什麼情況下可以改變語氣？哪些事實絕對不能改？",
  "10 AI portfolio projects to try in your browser": "用瀏覽器試做 10 個 AI 作品題",
  "Read a small dataset, make a decision and see the reasoning. Take the CSV or Python notebook and study the skill on DeepLearning.AI.":
    "讀一小份資料，做出判斷並核對推理。帶走 CSV 或 Python 筆記本，到 DeepLearning.AI 補強相關技能。",
  "Explore 10 projects without writing code": "不用寫程式，直接試做 10 個作品題",
  "Portfolio practice": "作品集練習",
  "Choose a case": "選一個案例",
  "That matches the data.": "答對了，資料支持這個判斷。",
  "Check the evidence again.": "再看一次資料中的線索。",
  "Turn this into a project": "延伸成作品",
  "Study this skill on DeepLearning.AI": "到 DeepLearning.AI 補強這項技能",
  "See the career guide": "看職涯指南",
  "Copy a link to this case": "複製這題的連結",
  "Case link copied without your answer.": "已複製題目連結，不含你的答案。",
  "Share this case": "分享這個案例",
  "Try another case": "再試一題",
  "Count only answers that match the policy and cite a matching passage. How many pass?":
    "回答天數和引用段落的天數都要符合規定，才算通過。共有幾題通過？",
  "Only Q2 and Q6 match in all three columns. Q3 gives the right number without a passage. Check retrieval and answer quality separately.":
    "只有 Q2 和 Q6 的三欄都一致。Q3 的數字正確，卻沒有引用依據。評估時應分開檢查檢索結果和回答品質。",
  "A score of 0.50 or higher triggers an alert. Which customer left without an alert?":
    "分數達 0.50 就會發出警示。哪位客戶已流失，卻沒觸發警示？",
  "C5 left with a score of 0.44. Lowering the threshold to 0.40 catches C5 but still gives a false alarm for C2.":
    "流失的 C5 只有 0.44 分。把門檻降到 0.40 能找出 C5，但 C2 的誤報依然存在。",
  "Count each visitor once. Which version converts a larger share of visitors?":
    "每位訪客只算一次。哪個版本的訪客轉換率較高？",
  Equal: "一樣高",
  "Both convert one of three visitors. B looks better per event because V4 converts twice. Decide what you are counting before comparing rates.":
    "兩組都是 3 人中有 1 人轉換。按事件計算時 B 較好，是因為 V4 轉換了兩次。比較比率前先定義計算單位。",
  "Keep the newest revision of each order per source. How many units remain after loading this batch twice?":
    "每個來源的每筆訂單只保留最新版。同一批資料匯入兩次後，共有幾件商品？",
  "O1 contributes 3, the newer O2 contributes 4 and O3 contributes 1. Replaying the batch must keep the total at 8.":
    "O1 有 3 件，最新版 O2 有 4 件，O3 有 1 件。重跑後總數仍應為 8。",
  "For the candidate, what is the 19th fastest of 20 requests in milliseconds (nearest-rank p95)?":
    "候選版本的 20 筆請求由快到慢排序，第 19 筆要幾毫秒（最近秩法 p95）？",
  "18 requests take 60 ms and two take 360 ms. The 19th takes 360 ms, over the 250 ms budget despite a 90 ms average.":
    "18 筆要 60 毫秒，另兩筆要 360 毫秒。平均雖然只有 90 毫秒，第 19 筆卻要 360 毫秒，超過 250 毫秒的上限。",
  "A score of at least 0.50 flags a defect. Which frame contains a defect the model misses?":
    "分數達 0.50 就標示瑕疵。哪一幀有瑕疵卻被漏掉？",
  "F6 has a defect but scores 0.42 in dim light. At 0.40 it is caught, but F4 and F7 become false alarms.":
    "F6 在昏暗環境下有瑕疵，分數只有 0.42。降到 0.40 就能抓到，但 F4 和 F7 會變成誤報。",
  "For routine tickets only, how many minutes does assistance save after human review?":
    "只看一般案件（routine），扣掉人工審核時間後，輔助工具共省下幾分鐘？",
  "T1 saves 5 minutes, T2 saves 4 and T4 saves 2. The total is 11. Check urgent cases separately because both require rework.":
    "T1 省 5 分鐘、T2 省 4 分鐘、T4 省 2 分鐘，共 11 分鐘。兩件急件都需要重做，應分開評估。",
  "Which event has the highest confidence yet needs review because its amount is missing?":
    "哪筆事件的信心分數最高，卻因缺少金額而需要人工審核？",
  "E2 scores 0.99 but amount_present is 0. Check required fields before confidence. E4 repeats D1 and needs a duplicate check.":
    "E2 的分數是 0.99，但 amount_present 為 0。先查必填欄位，再看信心分數。E4 重複送出 D1，還要檢查重複資料。",
  "Match runs by seed. Which seed cannot be used for a paired comparison yet?":
    "依隨機種子配對實驗。哪個種子還不能做成對比較？",
  "Seed 44 lacks a run without context. Including its 0.92 only on the full side would mix a change in seeds with the effect of context.":
    "種子 44 少了移除上下文的實驗。只在完整組納入 0.92，會把種子差異和上下文的效果混在一起。",
  "Which rewrite changes a deadline even though the tone stays the same?":
    "哪個改寫版本保留了語氣，卻更動了期限？",
  "B1 version B changes 14 days to 30. B2 version A changes tone instead. Check facts and tone separately, then read for meaning.":
    "B1 的 B 版把 14 天改成 30 天。B2 的 A 版則改變了語氣。分開核對事實與語氣後，再讀一次確認語意。",
  "Try a smaller version with sample data": "先用範例資料做小型實驗",
  "These rows are fictional. Label your results as practice and explain what you changed.":
    "下方資料皆為虛構。請把結果標示為練習，說明自己做了哪些調整。",
  "Download sample CSV": "下載範例 CSV",
  "Download Python notebook": "下載 Python 筆記本",
  "Use the CSV in a spreadsheet, or run the notebook in Jupyter with Python 3. It includes the same data and uses only the standard library.":
    "用試算表開啟 CSV，或在 Jupyter 用 Python 3 執行筆記本。筆記本內附相同資料，只使用標準函式庫。",
  "Run the example and its checks": "執行範例和檢查",
  "Change one thing": "改一個條件",
  "Keep the original result. Add your experiment below, then describe the difference, one limitation and the next test.":
    "保留原始結果。在下方加入自己的實驗，再說明結果差異、一項限制，以及下一個測試。",
  "Flag unsupported answers": "辨識缺乏依據的回答",
  "Check whether a correct-looking answer actually had supporting text. Add one case where the assistant refuses despite having the right passage.":
    "檢查答對的內容是否真的有原文支持。新增一個助理拿到正確段落卻拒答的案例。",
  "Compare churn alerts": "比較顧客流失警示",
  "Compare a model with a baseline that never predicts churn. Try a threshold of 0.40 and explain the trade-off between misses and false alarms.":
    "把模型和一律預測不會流失的基準做比較。試試 0.40 的門檻，說明漏報和誤報的取捨。",
  "Audit conversion rates": "檢查轉換率",
  "Compare events and unique visitors as denominators. Add a repeat conversion and explain why the ranking might change.":
    "分別用事件數和不重複訪客數當分母。加入一筆重複轉換，說明排名為何可能改變。",
  "Replay an order import": "重跑訂單匯入",
  "Load a batch twice and keep the latest revision per source and order. Add two conflicting rows with the same revision. How should you handle them?":
    "同一批資料匯入兩次，只保留各來源每筆訂單的最新版本。再加兩筆版本相同、數量不同的資料，你會怎麼處理？",
  "Check a latency budget": "檢查延遲上限",
  "Use nearest-rank p95 with a 250 ms limit. Move one slow request to the fastest bucket and explain how sample size affects the decision.":
    "用最接近名次法算 p95，上限為 250 毫秒。把一筆慢請求移到最快的區間，說明樣本大小如何影響決策。",
  "Inspect missed defects": "檢查漏掉的瑕疵",
  "Compare bright and dim scenes. Try 0.40 instead of 0.50 and report missed defects, false alarms and the slowest frame.":
    "比較明亮與昏暗的場景。把門檻從 0.50 改為 0.40，記錄漏檢、誤報及最慢一幀的時間。",
  "Scope a support pilot": "界定客服試行範圍",
  "Include human review time. Assume each rework adds six minutes. Would you include urgent requests in the pilot?":
    "計入人工審核時間，假設每次返工還要再花六分鐘。你會把急件也納入試行嗎？",
  "Route invoice exceptions": "分流發票例外",
  "Trace a missing amount and a duplicate. Add a corrected document and design a rule for reopening a review.":
    "追蹤金額缺漏與重複文件。加入一份更正文件，設計重新審核的規則。",
  "Pair experiment runs": "配對實驗結果",
  "Compare runs sharing a random seed and report the unpaired one. Add its missing result and see whether your conclusion changes.":
    "比較隨機種子相同的兩次實驗，列出缺少配對的資料。補上缺漏結果，再看結論有沒有改變。",
  "Review AI rewrites": "審查 AI 改寫結果",
  "Compare two versions for changed facts or tone. Add a rewrite that passes both checks but still changes the meaning.":
    "比較兩版文字的事實和語氣變化。再舉一個兩項檢查都過關、意思卻改變的例子。",
} satisfies Messages;
