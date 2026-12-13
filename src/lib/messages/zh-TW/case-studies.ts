import type { Messages } from "../zh-TW/types";
export const caseStudies = {
  "Build a case study from this comparison": "把這次比較寫成作品",
  "Write a decision, a limitation and a next test. Save a printable page to discuss in interviews.":
    "寫下判斷、限制和下一步驗證方式，存成可列印的面試作品頁。",
  "Check your reasoning": "對照解題思路",
  "What would you recommend?": "你會怎麼建議？",
  "Use a number above to explain your choice.": "引用上方一個數字，說明選擇的理由。",
  "What is still uncertain?": "還有哪些不確定的地方？",
  "Name one thing this sample cannot tell you.": "指出一件靠這份樣本無法判斷的事。",
  "Describe a check that could change your mind.": "哪個驗證結果會讓你改變判斷？",
  "My recommendation": "我的建議",
  "Limits of this sample": "樣本限制",
  "Drafts stay on this page and disappear when you leave or reload it. Leave out personal details.":
    "草稿只留在這一頁，離開或重新整理就會清除。請勿填入個資。",
  "{done} of 3 sections written": "已填寫 {done} / 3 項",
  "Open print preview": "開啟列印預覽",
  "Save offline page (.html)": "儲存離線作品頁（.html）",
  "Only this comparison and your three notes go into the case study. To save a PDF, open the preview and choose Print in your browser.":
    "作品只收錄本次比較和你的三段筆記。若要另存為 PDF，請開啟預覽並使用瀏覽器的列印功能。",
  "Try this case on RoleFoundry": "到 RoleFoundry 試做這一題",
  "Further study on DeepLearning.AI": "前往 DeepLearning.AI 延伸學習",
  "Why does Q3 now count as supported even though its answer stayed the same?":
    "為什麼 Q3 的回答沒改，現在卻能算有依據的正確答案？",
  "Q3 already said 7 days. The new passage backs it up, so both counts rise.":
    "Q3 原本就回答 7 天。補回的段落提供了依據，所以兩項計數都增加。",
  "Q5 still says 14 days. The passage now says 7, so check the answer generation step next.":
    "Q5 仍回答 14 天，引用已更正為 7 天。下一步應檢查答案生成過程。",
  "At 0.40 you catch C5. C2 still triggers a false alarm. Estimate the cost of calling C2.":
    "門檻降到 0.40 後能抓到 C5，但 C2 仍是誤報。試著估計聯絡 C2 的成本。",
  "At 0.65 you avoid calling C2 but still miss C5. Compare this with the lower threshold.":
    "門檻升到 0.65 可以少聯絡 C2，但還是漏掉 C5。請和較低門檻的結果比較。",
  "V4 already converted. The event rate rises to 60% while just one of three visitors converted.":
    "V4 先前已轉換，事件轉換率升到 60%，但三名訪客中仍只有一人轉換。",
  "V5 adds a second converting visitor. Compare two of three visitors with three of five events.":
    "V5 讓轉換人數增為兩人。比較三人中的兩人和五次事件中的三次。",
  "The existing 4 units win the tie. Reversing the input would expose a conflict hidden by the unchanged total.":
    "原本的 4 件先出現，因此被保留。總量沒變，反轉順序才能看出這筆衝突。",
  "The new 9 units win the tie. The extra 5 units come from row order alone. Decide how to flag conflicting revisions.":
    "新資料的 9 件先出現而被採用。光是順序就多出 5 件，想想怎麼標示同版本衝突。",
  "The 19th of 20 requests now takes 60 ms. One slower request remains beyond p95.":
    "排序後第 19 筆降到 60 毫秒，但 p95 以外還有一筆較慢的請求。",
  "Three requests now take 360 ms. The mean rises even though p95 stays above the 250 ms limit.":
    "現在有三筆請求耗時 360 毫秒。平均值上升，p95 仍超過 250 毫秒的限制。",
  "You catch F6, but F4 and F7 become false alarms. Compare bright and dim frames separately.":
    "這次抓到 F6，但 F4、F7 變成誤報。把明亮和昏暗的影格分開比較。",
  "Both dim defects, F5 and F6, are missed. Zero false alarms alone cannot establish reliability.":
    "暗光下的 F5 和 F6 都漏檢了。僅憑零誤報無法判斷系統是否可靠。",
  "Two fixes take 12 of the 14 minutes saved. One more minute per fix would erase the gain.":
    "兩次返工用掉原本省下的 14 分鐘中的 12 分鐘。每次再多一分鐘就沒有節省了。",
  "Rework takes 24 minutes, so the pilot costs 10 extra minutes. The break-even point is 7 minutes per urgent ticket.":
    "返工花了 24 分鐘，試行結果反而多花 10 分鐘。每件急件返工 7 分鐘時剛好打平。",
  "D3 passes at 0.60. D2 lacks an amount even with 0.99 confidence, so a person must check it.":
    "門檻降到 0.60 後 D3 通過。D2 信心分數雖有 0.99，卻缺少金額，仍須人工檢查。",
  "Only D1 passes. D4 falls below 0.95, and the missing amount still blocks D2.":
    "只有 D1 通過。D4 低於 0.95，D2 仍因缺少金額而無法通過。",
  "The hypothetical fourth pair adds 6 percentage points to the sum. Keep that estimate separate from observed results.":
    "假設的第四組對總和貢獻 6 個百分點。請把假設值與實測結果分開呈現。",
  "The assumed fourth difference is −7 percentage points. It flips the mean below zero. Only three pairs were observed.":
    "假設的第四組相差 −7 個百分點，讓平均轉為負值。實際觀察到的只有三組。",
  "A keeps every deadline. B2 shifts from warm to formal, so check the intended audience.":
    "A 版保留所有期限。B2 從親切轉為正式，請確認是否符合讀者期待。",
  "B keeps the tones but changes B1 from 14 to 30 days. Check the deadline against the brief before publishing.":
    "B 版保留語氣，卻把 B1 從 14 天改成 30 天。發布前要核對原始期限。",
  "Six answers were checked against a policy. One retrieved passage was corrected while the generated answers stayed fixed.":
    "比對六筆回答和政策原文，只修正一筆檢索段落，保留所有生成的回答。",
  "The same eight customer scores were used to compare a churn alert threshold of 0.50 with an alternative.":
    "用同一組八位顧客的分數，比較流失警示門檻 0.50 和另一個門檻。",
  "Variant B had four events from three visitors. One extra conversion was counted by event and by unique visitor.":
    "B 版原有三位訪客、四次事件。新增一次轉換後，分別按事件和不重複訪客計算轉換率。",
  "Two rows report different quantities for revision 2 of order O2. The import keeps the first row when revisions tie.":
    "訂單 O2 的兩筆第 2 版資料數量不同。匯入時版本相同就保留先出現的那一筆。",
  "One of 20 request times was changed to test whether p95 still met a 250 ms latency budget.":
    "在 20 筆請求中變更一筆耗時，檢查第 95 百分位數是否符合 250 毫秒的限制。",
  "The defect threshold was moved from 0.50 on four bright and four dim frames.":
    "用四張明亮和四張暗光影格，比較瑕疵檢測門檻從 0.50 調整後的結果。",
  "Five support tickets saved 14 minutes before rework. Two urgent tickets required another pass.":
    "五件客服工單在返工前共節省 14 分鐘，其中兩件急件需要重做。",
  "Four distinct invoices were routed after removing a duplicate. The test changed the 0.90 threshold while still requiring an amount.":
    "去重後剩下四份發票。調整原本 0.90 的分流門檻，所有發票仍須檢查金額欄位。",
  "Three paired runs measured the gain from context. The fourth run uses a hypothetical accuracy without context.":
    "以三組配對實驗衡量加入上下文的增益。第四組未加入上下文的準確率是假設值。",
  "Six rewrites were checked against their briefs, then one version was examined across all three briefs.":
    "先核對六則改寫與原始需求，再針對其中一個版本檢查三份需求的結果。",
} satisfies Messages;
