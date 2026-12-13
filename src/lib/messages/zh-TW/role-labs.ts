import type { Messages } from "../zh-TW/types";
export const roleLabs = {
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
