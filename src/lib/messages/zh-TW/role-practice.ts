import type { Messages } from "../zh-TW/types";
export const rolePractice = {
  "Find jobs for this topic and see what to practice next": "找相關職缺，看看下一題可以練什麼",
  "Sources were checked in the past 7 days. Matches use topic terms only. Your answers and score stay here.": "來源已於過去 7 天內查核。比對只用主題關鍵字，作答和分數都留在此頁。",
  "One practiced topic per job": "各職缺符合一個已練習主題",
  "Two or more practiced topics in separate requirements": "不同要求符合兩個以上的練習主題",
  "No job here matches two practiced topics. These jobs mention one. Look for another requirement to practice next.": "這批職缺沒有同時符合兩個主題。以下職缺各符合一個主題，可以從其他要求挑選下一題。",
  "No recent requirement in this sample mentions a practiced topic. Try your own keyword in the search below.": "這批近期查核的職缺沒有提到練過的主題。可以在下方輸入關鍵字再找一次。",
  "Another requirement in this job": "這份職缺的另一項要求",
  "Pin this requirement and try {topic}": "釘選這項要求並練習「{topic}」",
  "Keep my pinned notes and try {topic}": "保留原本的釘選內容並練習「{topic}」",
  "Find jobs that use several topics I practiced": "找出同時用到多個練習主題的職缺",
  "Show more matching jobs": "顯示更多符合的職缺",
  "Apply the same skill to a new scenario": "換個情境，練習同一項能力",
  "Choose a topic to revisit": "選擇要複習的主題",
  "Topics you missed come first. Your latest choice here is separate from your original score.": "優先列出第一次答錯的主題。這裡記錄最近一次選擇，不會改變原分數。",
  "New scenario · latest choice": "新情境 · 最近一次選擇",
  "Practice with DeepLearning.AI": "搭配 DeepLearning.AI 課程練習",
  "See how a mock interview report reviews a written answer. This example opens separately and receives none of your responses.": "查看模擬面試報告如何分析文字回答。範例會在新分頁開啟，不會收到你的作答。",
  "New scenario": "新情境題",
  "This choice fits the new facts.": "這個選擇符合新情境中的事實。",
  "Recheck the evidence in the new scenario.": "再看一下新情境中的證據。",
  "A batch contains 60 IDs. A retry brings 12 rows, including 9 IDs already stored and 3 distinct new IDs. How many IDs should remain after deduplication?": "系統已有 60 個不同的 ID。重試時收到 12 筆資料，其中 9 個 ID 已存在，另有 3 個不同的新 ID。去除重複後應有幾個 ID？",
  "63 distinct IDs": "63 個不同的 ID",
  "72 distinct IDs": "72 個不同的 ID",
  "Only three IDs are new. Count distinct IDs after the retry and compare the result with 60 + 3.": "只有 3 個新 ID。重試後，確認不重複的 ID 總數是否等於 60 加 3。",
  "You need one row per order. A $40 order has two shipment records. After joining, the report sums it as $80. Which change preserves the order total?": "報表要讓每張訂單只出現一次。一張 40 美元的訂單有兩筆出貨紀錄，合併後變成 80 美元。怎麼做才能保留正確的訂單金額？",
  "Divide every order total by two": "把每張訂單的金額都除以二",
  "Group shipments by order before joining": "先依訂單彙整出貨資料，再合併",
  "Shipment counts vary. A single shipment summary per order prevents repeating its price. Verify the total against the orders table.": "每張訂單的出貨次數不同。先彙整成每張訂單一筆，避免重複計價，再與訂單表的總金額核對。",
  "A queue starts with 90 tasks. Every minute 40 arrive and 55 finish. At constant rates, how long until the queue clears?": "佇列中有 90 個工作，每分鐘新增 40 個、完成 55 個。速度固定時，需要多久才能清空佇列？",
  "6 minutes": "6 分鐘",
  "Less than 2 minutes": "不到 2 分鐘",
  "The queue shrinks by 15 tasks per minute. Divide 90 by 15 and check that the arrival rate stays stable.": "每分鐘淨減少 15 個工作。用 90 除以 15，並確認新增速度是否穩定。",
  "You sampled 20 unflagged requests and found two missed violations. Your teammate calls this a 10% miss rate across all requests. What can you report?": "你抽查 20 筆未標記的請求，找到 2 筆漏掉的違規。隊友認為全部請求的漏判率為 10%。你能確定什麼？",
  "Exactly 10% of all requests were missed": "所有請求有 10% 被漏判",
  "Two misses in the 20 reviewed requests": "抽查的 20 筆中有 2 筆漏判",
  "The sample excludes flagged requests. State the group and sample size before discussing a wider estimate.": "這次抽樣排除了已標記的請求。估計整體比例前，先交代抽樣對象和數量。",
  "Last week 6 of 60 tickets reopened. This week 8 of 160 reopened. What happened to the reopen rate?": "上週 60 張工單中有 6 張重開，本週 160 張中有 8 張重開。重開率怎麼變化？",
  "It rose because two more tickets reopened": "重開張數多了兩張，所以比率上升",
  "It fell from 10% to 5%": "從 10% 降到 5%",
  "Divide by each week’s ticket count. The rate fell by five percentage points even though the count rose.": "分別除以每週工單總數。雖然重開張數增加，比率卻下降了 5 個百分點。",
  "A handbook has expired and its replacement is awaiting approval. Only current approved rules may be quoted. How should the assistant respond?": "舊手冊已過期，新版還在等待核准。規定只能引用已核准且有效的條文。助理應如何回答？",
  "Flag the missing authority and request a review": "說明沒有有效依據，請負責人確認",
  "Quote the expired handbook until the draft is approved": "新版核准前繼續引用已過期的手冊",
  "Neither source meets both conditions. Record the missing approval or effective date and ask the policy owner.": "兩份文件都未同時滿足條件。註明缺少核准或已過有效期，再交由規範負責人確認。",
  "Everyone finds Undo. In 4 of 10 trials it restores the text but loses the original image. What should you investigate first?": "所有人都找到了復原按鈕。10 次測試中，有 4 次只恢復文字，原圖卻不見了。你會先調查什麼？",
  "Whether the saved state includes the image": "儲存的狀態是否包含圖片",
  "Whether the button needs a brighter color": "按鈕是否需要更鮮豔的顏色",
  "The failure occurs after activation. Compare the image reference before the edit and after restoring.": "問題發生在按下按鈕之後。比較編輯前與復原後指向的圖片是否一致。",
  "A launch requires captions in every export. The preview shows captions, but the downloaded vertical video has none. Which check decides readiness?": "每個輸出版本都必須有字幕。預覽看得到字幕，下載的直式影片卻沒有。應以什麼檢查決定能否上線？",
  "Review the editor preview again": "再次檢查編輯器預覽",
  "Play each exported file on its target device": "在目標裝置逐一播放輸出的檔案",
  "Viewers receive the exports. Fix the vertical version and verify captions on the delivered files.": "觀眾看到的是輸出檔。修正直式版本，再逐一確認交付檔案中的字幕。",
  "Everyone saw version A first and B second. More people preferred A. How would you test whether order affected the result?": "所有人都先看 A 再看 B，偏好 A 的人較多。如何測試觀看順序是否影響結果？",
  "Randomly assign viewers to A–B or B–A": "隨機分配觀眾先看 A 或先看 B",
  "Repeat the same order with more viewers": "讓更多人以相同順序觀看",
  "Vary the order while keeping the versions and question fixed. Compare preferences across the two groups.": "固定版本內容和提問，只改變順序，再比較兩組的偏好。",
  "Challenge a friend with this question": "邀請朋友挑戰這一題",
  "Only the scenario, both options and a link are included. Your answers and report stay private.": "分享內容只有情境、兩個選項和連結。你的答案和報告會保留在此裝置。",
  "Challenge preview": "挑戰內容預覽",
  "Share challenge": "分享這道題目",
  "Copy question and choices": "複製題目和選項",
  "Question and choices copied.": "已複製題目和選項。",
  "Select and copy the challenge preview above.": "請選取並複製上方的挑戰內容。",
  "9 interview questions for AI careers": "9 題 AI 求職面試練習",
  "Practice data engineering, AI operations and design interviews. Answer one question, then open your report to find related jobs and DeepLearning.AI courses.":
    "練習資料工程、AI 營運與設計面試。答完一題就能看解析，打開報告還能找相關職缺和 DeepLearning.AI 課程。",
  "Try 9 interview questions and get a practice report": "試答 9 道面試題，取得複習報告",
  "Practice with an employer example": "用職缺實例練面試",
  "AI interviews": "AI 面試練習",
  "Data engineering interviews": "資料工程面試",
  "AI operations interviews": "AI 營運面試",
  "AI design interviews": "AI 設計面試",
  "Choose a practice track": "選擇練習方向",
  "Choose an interview scenario": "選擇面試情境",
  "These questions were written by RoleFoundry and are independent of the employers.":
    "題目由 RoleFoundry 根據職務情境設計，並非雇主提供的考題。",
  "Explain your first step": "說明你的判斷",
  "What would you do first, and why?": "你會先做什麼？為什麼？",
  "Reveal a follow-up question": "查看面試追問",
  "How would you respond?": "你會如何回應追問？",
  "Check your answer against this example": "對照一種解題思路",
  "I explained my first step and why it matters.": "我說明了第一步，以及這一步為何重要。",
  "I named a way to verify the result.": "我提出了驗證結果的方法。",
  "I addressed the change in the follow-up.": "我說明了如何因應追問中的情況變化。",
  "Add one decision and the reason behind it.": "補上一個具體決定和背後的理由。",
  "Add a metric or observation that would change your mind.":
    "補上一個會讓你改變決定的數據或觀察。",
  "Explain what changes under the new constraint.": "補充新限制會讓你改變哪一步。",
  "Try the same decision with the sample data, then compare your results.":
    "用範例資料再做一次判斷，對照兩次結果。",
  "Your next revision": "下次修改方向",
  "These notes stay on this page. Changing the question or language keeps a separate draft. Download before leaving.":
    "每個題目和語言的草稿分開保留在本頁。離開前請下載筆記。",
  "Download this answer and review": "下載這題的回答與自評",
  "Copy question link only": "只複製題目連結",
  "Question link copied without your answers.": "已複製題目連結，不包含回答。",
  "Select and copy this question link": "請選取並複製題目連結",
  "Open the sample project": "開啟範例作品練習",
  "Check the external source": "確認外部職缺來源",
  "Links checked on 13 December 2026. Check the employer’s page for current availability and eligibility.":
    "連結查核日為 2026 年 12 月 13 日。請到雇主頁面確認是否仍在徵才及申請資格。",
  "Read the employer’s page": "查看雇主原始頁面",
  "Review a tracking draft": "檢查職缺追蹤草稿",
  "Only the company, job title and source link go into the draft. Review it before saving.":
    "追蹤草稿只帶入公司、職稱和來源連結。請核對後再儲存。",
  "Search this career path": "搜尋這個職涯方向",
  "Opens separately": "另開分頁",
  "Answer review checklist": "回答自評清單",
  "My first answer": "我的初次回答",
  "My follow-up answer": "我的追問回答",
  "Interview practice notes": "面試練習筆記",
  "Late data": "遲到的資料",
  "An event arrives a day late. How would you update yesterday’s recommendation features without counting it twice?":
    "一筆事件晚了一天才到。你會怎麼更新昨天的推薦特徵，又不會把事件算兩次？",
  "The same batch is delivered again. What should stay unchanged?":
    "同一批資料又送了一次。哪些結果應該保持不變？",
  "Name a stable event key. Compare the unique event count and feature values before and after a second replay.":
    "說明哪個欄位能穩定識別事件。第二次重跑前後，比較不重複事件數和特徵值。",
  "Two totals": "兩份報表對不上",
  "Two dashboards report different numbers of active policies. Where do you start?":
    "兩個儀表板的有效保單數不同，你會從哪裡開始查？",
  "Both teams use the same definition. How would you isolate the first difference?":
    "兩個團隊用的定義相同。你會怎麼找出第一個差異？",
  "Align the cutoff time and status rules. Trace a mismatched policy ID through each join and check for duplicate keys.":
    "對齊統計時間和狀態規則，再選一筆有落差的保單，逐步檢查資料表串接時是否有重複鍵值。",
  "Traffic spike": "流量暴增",
  "Event traffic rises tenfold. How would you find the bottleneck and check for missing records?":
    "事件量增加十倍，你會如何找出瓶頸並確認有沒有漏算？",
  "You can increase capacity at only one stage. What evidence guides that choice?":
    "只有一個環節能擴充容量。你會用什麼證據決定？",
  "Compare backlog growth at each stage. Reconcile input and output by time window, accounting for retries.":
    "比較各環節的待處理量如何變化，再依時間區間核對輸入和輸出，扣除重試造成的重複紀錄。",
  "Human review": "人工複核",
  "A model flags fewer harmless cases but misses more real issues. Which cases would you send to a reviewer?":
    "模型誤報變少，漏判卻變多。你會把哪些案例交給人工複核？",
  "You have only 20 reviews per day. How will you detect new types of misses?":
    "每天只能複核 20 筆。你會如何找出新型態的漏判？",
  "Reserve part of the review budget for random samples. Compare miss rates by impact before changing the threshold.":
    "留一部分名額隨機抽查，依影響程度比較漏判率，再決定是否調整門檻。",
  "Support tickets": "重複的支援請求",
  "The same support question arrives every day. Which steps could an agent handle, and when should a person take over?":
    "每天都收到相同的支援問題。哪些步驟能交給 AI 代理？何時要轉給真人？",
  "The same person reopens the ticket tomorrow. What did your success measure miss?":
    "同一位使用者隔天重開工單。原本的成效指標漏掉了什麼？",
  "Separate routine guidance from changes requiring approval. Track reopened tickets as well as time saved.":
    "區分例行說明和需要核准的變更。除了節省時間，也追蹤工單重開率。",
  "Conflicting sources": "文件互相矛盾",
  "Two internal guides disagree. What should an assistant show the employee, and who resolves the conflict?":
    "兩份內部指引互相矛盾。助理應該告訴員工什麼？由誰釐清差異？",
  "The newer document is still a draft. How would that change your answer?":
    "較新的文件仍是草稿。你會怎麼調整回答？",
  "Check approval status and scope. Cite the conflict, pause any affected action and route it to the document owner.":
    "查核核准狀態和適用範圍，說明矛盾之處，暫停受影響的操作，交由文件負責人確認。",
  "Undo an AI edit": "復原 AI 編輯",
  "An AI suggestion looks plausible but changes a fact. How would you help someone compare, correct and undo it?":
    "AI 建議看起來合理，卻改動了一項事實。你會如何讓人比較、修正與復原？",
  "How would you test the design on a narrow phone screen?": "如何在窄螢幕手機上測試這個設計？",
  "Show the changed phrase and preserve the original. Test whether people spot a changed number and can restore it.":
    "標出修改的片語並保留原文。測試使用者能否察覺數字變動，並還原原值。",
  "Three formats": "三種版型",
  "Adapt a short video to three screen formats. How would you preserve the message and brand identity?":
    "一支短影音要改成三種版型。你會如何保留關鍵訊息和品牌辨識度？",
  "The vertical cut hides the offer terms. What do you change before release?":
    "直式裁切遮住優惠條件。發布前你會怎麼修改？",
  "Identify text that must remain visible. Test each crop with playback controls visible and compare recognition with the original.":
    "列出必須看得到的文字。打開播放控制列測試每種裁切，再和原版比較辨識度。",
  "Brand voice": "品牌語氣",
  "Generated visuals use the right colors but feel off-brand. How would you help reviewers agree on what to keep?":
    "生成素材的配色正確，調性卻偏離品牌。你會如何讓審稿者對取捨達成共識？",
  "Two reviewers still disagree. Which audience test could settle the decision?":
    "兩位審稿者仍然意見不同。你會如何用受眾測試協助決定？",
  "Contrast two approved examples with one rejected example. Define the intended audience reaction and test it without revealing the author.":
    "對照兩個採用和一個淘汰的範例。先定義預期的受眾反應，再隱去作者資訊進行測試。",
  "Try a decision with sample data": "用模擬資料做個判斷",
  "Supported by the data": "資料支持這個判斷",
  "Take another look": "再想一下",
  "Your choice": "你的選擇",
  "Try another scenario": "換個情境練習",
  "Rewrite with the evidence": "用資料改寫回答",
  "Your earlier answers": "原本的回答",
  "My revised answer": "修改後的回答",
  "Make one clear recommendation. Cite a figure or rule from the case and say what you would check next.":
    "提出一個明確建議，引用題目中的數字或規則，再說明下一步要確認什麼。",
  "Compare both takes": "比較前後兩版",
  "Draft the next version here. Your earlier answers stay above.":
    "在這裡試寫第二版，原本的回答會保留在上方。",
  "Use a lesson in your next answer": "把課程內容用在下一次回答",
  "Trace one record through ingestion, storage and retrieval. Mark the stage where you would check your answer.":
    "跟著課程追蹤一筆資料如何匯入、儲存與讀取，再標出你會在哪一步驗證答案。",
  "Explore how a workflow uses human feedback. Come back and name the step where a person should intervene.":
    "看看工作流程如何運用人工回饋，再回來指出哪一步需要人員介入。",
  "Use the text transformation exercise to test two versions of your copy. Check which facts survive the rewrite.":
    "用課程的文字轉換練習試寫兩版文案，再檢查哪些事實在改寫後仍然正確。",
  "After a replay, rows rise from 100 to 104. There are still 100 distinct event IDs. What changed?":
    "重跑後，資料從 100 筆增加到 104 筆，不重複的事件 ID 仍有 100 個。發生了什麼事？",
  "Four new event IDs arrived": "新增了 4 個事件 ID",
  "Four rows now repeat an ID": "現在有 4 筆多出的重複紀錄",
  "104 rows minus 100 distinct IDs leaves four extra rows. Check whether they changed the feature values before trusting the replay.":
    "104 筆減掉 100 個不同的 ID，多了 4 筆。先確認這些重複紀錄是否影響特徵值，再判斷能否採用重跑結果。",
  "Both reports start with the same 80 policies. After a join, one has 86 rows and still just 80 policy IDs. What should you check first?":
    "兩份報表起初都有相同的 80 張保單。合併資料後，其中一份有 86 筆，但仍只有 80 個保單 ID。你會先查什麼？",
  "Multiple matches per policy": "同一張保單是否對應多筆資料",
  "Six newly issued policies": "新簽發的 6 張保單",
  "The join added rows without increasing the ID count. Group by policy ID and inspect the matches before changing the business definition.":
    "合併後筆數增加，ID 數量卻沒變。先按保單 ID 分組，檢查每組對應幾筆，再考慮是否需要修改業務定義。",
  "In one minute the parser handles all 900 arrivals. The writer receives 900 and saves 600. Where did a queue grow?":
    "一分鐘內，解析器處理完所有 900 筆輸入。寫入端收到 900 筆，存了 600 筆。哪裡出現積壓？",
  "Before parsing": "解析之前",
  "Before storage": "寫入儲存空間之前",
  "The writer fell behind by 300 records. Check its queue and retries before calling any records lost.":
    "寫入端落後 300 筆。先查待寫入佇列和重試紀錄，才知道資料有沒有遺失。",
  "You have 20 reviews. You must cover all 15 high-risk flags and check for missed cases among unflagged items. Which plan fits?":
    "你有 20 個複核名額，必須查完 15 個高風險標記，也要檢查沒被標記的漏網案例。該怎麼分配？",
  "15 high-risk and 5 random unflagged": "15 件高風險，另隨機抽 5 件未標記",
  "15 high-risk and 5 lower-risk flags": "15 件高風險，加 5 件較低風險的標記",
  "Reviewing only flags leaves misses invisible. Five random checks can uncover a missed case, but one day is too little to estimate a reliable rate.":
    "只複核有標記的案件就看不到漏判。隨機抽查 5 件有機會發現漏判，但只看一天很難估出可靠的漏判率。",
  "Out of 100 comparable tickets each week, next-day reopens rose from 4 to 12. Median handling time fell from 8 to 5 minutes. Which claim holds?":
    "每週各取 100 件同類工單，隔天重開的件數從 4 增至 12，處理時間中位數從 8 分鐘降到 5 分鐘。哪個結論成立？",
  "Faster handling, more reopens": "處理變快，重開的工單也變多",
  "More problems resolved for good": "徹底解決的問題變多了",
  "Reopens rose by eight percentage points. Read a sample of reopened tickets before attributing the change to automation.":
    "重開率增加了 8 個百分點。抽幾張重開的工單看原因，再判斷是否和自動化有關。",
  "Only approved guidance may be used. A June draft says 10 days. An approved May guide says 7. What can you cite as current policy?":
    "規定只能使用已核准的指引。六月草稿寫 10 天，五月核准版寫 7 天。哪一項可以當作現行規定引用？",
  "10 days from the newer draft": "較新草稿的 10 天",
  "7 days from the approved guide": "核准版的 7 天",
  "A later date does not establish approval. Cite the approved version and ask the owner when the draft takes effect.":
    "日期較新不代表已核准。引用核准版本，並向負責人確認草稿預計何時生效。",
  "Eight people noticed an incorrect price. Only three restored the original without help. Which problem did you observe?":
    "8 人都注意到價格錯了，只有 3 人能自行還原。你觀察到哪個問題？",
  "Five missed the price change": "5 人沒發現價格變動",
  "Five could not undo it alone": "5 人無法自行還原",
  "Detection worked for all eight. Watch where the other five look for undo and retest the control on a phone.":
    "8 人都看出了錯誤。觀察其餘 5 人去哪裡找還原功能，改完後再用手機測一次。",
  "Terms must be readable in all three cuts. The square and wide versions pass. Playback controls cover the text in portrait. What can you ship now?":
    "三種比例的條款都必須看得清楚。方形和橫版合格，直版的文字被播放控制列擋住。現在可以發布哪些版本？",
  "Square and wide only": "只有方形和橫版",
  "All three with the same caption": "三版都發布，附上同一段說明",
  "A caption cannot fix obscured text inside the video. Move the terms, then retest portrait with controls visible.":
    "加上說明文字仍無法解決影片裡的遮擋。移動條款的位置，再打開播放控制列重測直版。",
  "The goal is to feel welcoming. In a blind test, 7 of 10 viewers called A welcoming and 4 of 10 said the same of B. What can you defend?":
    "目標是讓人感到親切。盲測中，10 人裡有 7 人覺得 A 親切，4 人覺得 B 親切。你能支持哪個結論？",
  "A will win with every audience": "A 在所有受眾中都會勝出",
  "A led on this trait in this group": "這一組人較常認為 A 親切",
  "The gap is three responses in a small group. Repeat with the target audience and vary the order before changing brand guidelines.":
    "這個小組只差 3 票。修改品牌規範前，先找目標受眾重測，並交錯兩個版本的出場順序。",
  "Decision review": "情境判斷報告",
  "First choices supported by the data": "首次就選出有資料支持的答案",
  "This report covers your first picks in this language. Written answers are private and ungraded.":
    "這份報告只記錄此語言的首次選擇。文字回答保留在本頁，不列入評分。",
  "Review these cases first": "優先複習這幾題",
  "Every first choice so far fits the data. Explain one of them in your own words.":
    "目前的首次選擇都有資料支持。試著挑一題，用自己的話解釋原因。",
  "First choice": "第一次選擇",
  "Best supported choice": "資料最支持的選擇",
  "Download decision report": "下載情境判斷報告",
  "View decision report": "查看情境判斷報告",
  Tried: "已練習",
  "Find job requirements for this exercise": "找出與這題相關的職缺條件",
  "Remove from my answer notes": "從回答筆記移除",
  "Replace the pinned requirement": "改用這條條件",
  "Pin to my answer notes": "加入這題的回答筆記",
  "Search requirements in batches of 50 postings, newest first. A mention alone cannot establish eligibility.": "從最新職缺開始，每次搜尋 50 筆職缺的條件。是否符合資格，仍需看完整的職缺說明。",
  "The employer no longer lists this opening. Check again before using it.": "上次查詢時，雇主已未列出這個職缺。使用前請重新查核。",
  "This saved requirement is outside the current results. Open the job to check its latest version.": "目前結果中找不到這條已加入筆記的職缺條件。請打開職缺確認最新版本。",
  "The catalog changed. Refresh postings to start again. Your notes are still here.": "職缺目錄已更新。請重新整理職缺再搜尋，筆記會保留。",
  "Could not load the next postings. You can retry without losing your results.": "無法載入下一批職缺。可以再試一次，已找到的結果會保留。",
  "Postings searched · {count}": "已搜尋 {count} 筆職缺",
  "Search the next 50 postings": "搜尋接下來 50 筆職缺",
  "You reached the 300-posting limit. Browse all jobs to search beyond this sample.": "已達 300 筆搜尋上限。請到所有職缺頁繼續搜尋。",
  "No matches yet. Search more postings or try another term.": "目前尚無符合條件的職缺。請搜尋下一批或換個關鍵字。",
  "Loading job requirements…": "正在讀取職缺條件…",
  "Could not refresh job requirements. Your practice notes are still here.":
    "無法更新職缺條件。你的練習筆記仍保留在本頁。",
  "Retry job lookup": "重新查詢職缺",
  "Terms for this question": "這題的比對詞",
  "Replace these terms with a keyword": "改用自己的關鍵字查找",
  "Try SQL or Python": "例如 SQL 或 Python",
  "Your keyword and answers stay on this page.": "關鍵字和回答只留在本頁。",
  "Use the exercise terms again": "恢復這題的比對詞",
  "{count} postings with a matching requirement": "有 {count} 筆職缺提到關鍵字",
  "Refresh postings": "更新職缺",
  "No matches in this sample. Try another term or browse the full catalog.":
    "這批職缺沒有符合的條件。換個關鍵字，或到職缺總覽看看。",
  "Browse all jobs": "查看所有職缺",
  "Show more requirements": "顯示更多職缺條件",
  "Requirement for this answer": "這題要對照的職缺條件",
  "Connect this requirement to one thing you actually did. Describe your part and how you checked the outcome. Keep the sample data separate.":
    "用一個真實經驗回應這條條件。說明你負責的部分和驗證成效的方法，並將練習用的模擬數據分開。",
  "Save, resume or schedule practice": "儲存進度、繼續練習或安排複習",
  "Keep a private progress file": "把個人進度存到裝置",
  "The JSON file contains this language’s answers, choices and pinned job references in plain text. Keep it private. Open it here next time.":
    "JSON 檔會以明文儲存這個語言的回答、選項與職缺參照。請妥善保管，下次回到這裡開啟。",
  "Save progress (JSON)": "儲存進度（JSON）",
  "Open a progress file on this device": "開啟裝置裡的進度檔",
  "Reading on this device…": "正在這部裝置上讀取…",
  "Choose a RoleFoundry interview progress file up to 700 KB. Nothing was imported.":
    "請選擇不超過 700 KB 的 RoleFoundry 面試進度檔。這次沒有匯入資料。",
  "This file is in {lang}. Switch languages and select the file again.":
    "這份檔案的語言是 {lang}。請切換至對應語言後重新選取檔案。",
  "{count} to import. {kept} already in progress will stay unchanged.":
    "可匯入 {count} 題。已有進度的 {kept} 題會保留原狀。",
  "Resumed {count} questions on this device.": "已在這部裝置上復原 {count} 題。",
  "Resume these questions": "接續這些題目",
  "Discard preview": "關閉預覽",
  "Plan a return visit": "安排下一次複習",
  "Review up to three missed questions, or the current question if none were missed. Your calendar file includes public question and course links only.":
    "優先複習最多 3 道答錯的題目。沒有錯題時，安排目前這題。行事曆檔只附上公開題目和課程連結。",
  "Import the file into your calendar to add the session.":
    "將檔案匯入自己的行事曆，就能加入這次複習。",
  "Previously pinned requirement": "上次加入的職缺條件",
  "Open the saved link to check whether the same posting is still available.":
    "請開啟上次的連結，確認原職缺是否仍在刊登。",
} satisfies Messages;
