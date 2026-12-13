import type { Messages } from "./types";

/**
 * Connected learning workspace: course catalog, two-week learning plans, practice references,
 * course administration and link observations. Authored course metadata stays untranslated.
 */
export const learningWorkspace = {
  "Jump to the matching course": "跳到相符課程",
  "Explore on DeepLearning.AI": "前往 DeepLearning.AI",
  "Copy project link": "複製專案連結",
  "Project link copied.": "已複製專案連結。",
  "Project link": "專案連結",
  "RAG project steps": "RAG 專案步驟",
  "Open the RAG project guide": "開啟 RAG 專案指南",
  "Build a document Q&A demo with citations. Use the same questions before and after reranking, then explain one failure in an interview.":
    "做出附來源引用的文件問答示範。重排序前後使用相同題目，再準備一個能在面試中解釋的失敗案例。",
  "Replace worksheet with checkpoint": "用進度檔取代目前工作表",
  "Restore worksheet": "還原工作表",
  "Worksheet ratings and notes restored.": "已還原工作表評分與筆記。",
  "Includes worksheet notes": "包含工作表筆記",
  "Restoring ratings from this file keeps your current notes.": "從這個檔案還原評分時，會保留目前的筆記。",
  "Resume this worksheet later": "稍後繼續填寫評估表",
  "Save your ratings and notes to a checkpoint file. Open it here to resume the worksheet later.":
    "將評分與筆記儲存成進度檔，下次在這裡開啟即可繼續。",
  "Download worksheet checkpoint (JSON)": "下載評估進度檔（JSON）",
  "Worksheet checkpoint file": "評估進度檔",
  "Reading the worksheet checkpoint…": "正在讀取評估進度檔…",
  "Choose a valid RoleFoundry worksheet checkpoint of 8 KB or less.":
    "請選擇大小不超過 8 KB 的有效 RoleFoundry 工作表進度檔。",
  "Worksheet ratings restored.": "已還原評估表的評分。",
  "{paired} fully scored · {partial} partially scored":
    "此檔案有 {paired} 題完成兩版本評分，另有 {partial} 題只評了一個版本。",
  "Replace ratings with checkpoint": "以進度檔取代目前評分",
  "Restore worksheet ratings": "還原評估表評分",
  "How did reranking affect the answers, and what would you test next?":
    "重排序如何影響回答？下一步你會測試什麼？",
  "Self-recorded practice ratings for a RAG benchmark.": "自行記錄的 RAG 基準練習評分。",
  "Interactive chat": "即時對話",
  "Batch processing": "批次處理",
  "Strict quality target": "高品質門檻",
  "Larger batches": "較大的批次",
  "Aggressive quantization": "高強度量化",
  "Fictional inference benchmark": "模擬推論基準測試",
  "p95 time to first token (ms)": "首個 Token 延遲 p95（毫秒）",
  "Output tokens per second": "每秒輸出的 Token 數",
  "Quality checks passed (%)": "品質檢查通過率（%）",
  "For your own benchmark, hold the prompts, hardware, and output limits fixed. Change one setting, repeat the run, and record the quality check that would block release.":
    "自行做基準測試時，固定提示詞、硬體和輸出限制。每次只改一項設定，重複測試，並記錄哪個品質檢查失敗時應停止上線。",
  "Which configuration would you ship for this workload, and how would you validate that choice on real traffic?":
    "你會為這種工作負載選擇哪個設定？如何用實際流量驗證這個選擇？",
  "First-token p95 ≤ {latency} ms · Quality ≥ {quality}":
    "首個 Token 延遲 p95 ≤ {latency} 毫秒・品質通過率 ≥ {quality}",
  "Best fit for these limits: {configuration}": "符合門檻且吞吐量最高：{configuration}",
  "No configuration meets both limits.": "沒有設定能同時達到兩項門檻。",
  "Serving configuration": "推論服務設定",
  "Compare LLM inference configurations": "比較 LLM 推論設定",
  "Choose a workload and compare fictional serving results. Select the highest throughput that meets both the latency and quality limits.":
    "選擇工作負載，比較模擬的部署結果，找出同時符合延遲與品質門檻、吞吐量最高的設定。",
  "Target workload": "目標工作負載",
  Yes: "是",
  No: "否",
  "Meets both limits": "符合兩項門檻",
  "Baseline run": "基準測試",
  "Candidate run": "變更後測試",
  "Compare your vLLM benchmark files": "比較自己的 vLLM 測試檔",
  "First-token p95 {latency} ms · Output {throughput} tokens/s · Completed {completed} · Failed {failed}":
    "首個 Token 延遲 p95 {latency} 毫秒・每秒輸出 {throughput} 個 Token・成功 {completed} 筆・失敗 {failed} 筆",
  "Self-reported vLLM benchmark comparison": "自行記錄的 vLLM 測試比較",
  "Quality checks passed: {quality}": "品質檢查通過率：{quality}",
  "Check failed requests and comparability before releasing a configuration.":
    "部署前請檢查失敗的請求，並確認兩次測試條件可比較。",
  "Save one summary JSON file per run. Keep the same workload and score both runs with the same quality checks. Files stay in this tab.":
    "每次測試各儲存一份 JSON 摘要，固定工作負載並用同一套品質檢查評估。檔案只留在此分頁。",
  "Benchmark result (JSON)": "基準測試結果（JSON）",
  "Reading benchmark results…": "正在讀取基準測試結果…",
  "Choose a vLLM summary JSON file with first-token p95 and output throughput.":
    "請選擇包含首個 Token 延遲 p95 與輸出吞吐量的 vLLM JSON 摘要。",
  "Enter a percentage from 0 to 100.": "請輸入 0 到 100 之間的百分比。",
  "Run a repeatable local benchmark": "執行可重現的本機基準測試",
  "Start your own vLLM server first. Run the same workload against each configuration, one at a time. The script saves two separate summaries if you run it once per configuration.":
    "請先啟動自己的 vLLM 伺服器，再用相同工作負載依序測試兩個設定。各跑一次，指令碼會分別產生兩份摘要。",
  "Download local benchmark script (.sh)": "下載本機基準測試指令碼（.sh）",
  "Replace MODEL_NAME with your served model name and adjust the port if needed. If you use aliases or different model variants, pass the same tokenizer ID as the fourth argument to both runs. Use a separate labeled dataset for quality checks.":
    "請將 MODEL_NAME 換成服務上的模型名稱，並視需要調整連接埠。若使用別名或不同模型版本，兩次執行時請將相同的 tokenizer ID 放在第四個參數。品質檢查請使用另外準備的標註資料集。",
  "Find recent roles mentioning vLLM": "找近期提到 vLLM 的職缺",
  "Download portfolio draft (JSON)": "下載作品集草稿（JSON）",
  "Review your ratings in the evidence form and add what you did before saving. You can also import the JSON download.":
    "請在佐證表單檢視評分結果，補上你實際做了什麼，再儲存。你也可以匯入下載的 JSON。",
  "Setup and change": "設定與改動",
  "Results and coverage": "結果與涵蓋範圍",
  "Limitation and next test": "限制與下一項測試",
  "{title} \u00b7 {seconds} sec": "{title} · {seconds} 秒",
  "One-minute RAG interview answer": "RAG 一分鐘面試作答稿",
  "Practice a one-minute answer": "練習一分鐘回答",
  "Start the one-minute timer": "開始一分鐘計時",
  "Stop rehearsal timer": "停止練習計時",
  "Download speaking notes (TXT)": "下載作答筆記（TXT）",
  "Rehearsal time remaining": "練習剩餘時間",
  "{seconds} seconds remaining": "剩餘 {seconds} 秒",
  "Time is up. Check that your answer explains one limitation.": "時間到。確認你的回答有說明至少一項限制。",
  "Rehearse this skill with an interview briefing": "用時事情境練習這項技能",
  "AI interview briefings": "AI 時事面試練習",
  "Read an article from DeepLearning.AI’s The Batch, then rehearse an engineering decision using an original interview case.":
    "先讀 DeepLearning.AI《The Batch》的文章，再用原創面試情境練習說明你的工程決策。",
  "Evaluate a support agent on real work": "用實際客服工作評估 AI 代理",
  "A team wants to automate support requests. Its candidate agent performs well on coding benchmarks, but the support queue includes account changes, policy exceptions and ambiguous requests.":
    "團隊想自動處理客服請求。候選 AI 代理在程式設計基準測試表現良好，但客服案件也包含帳戶異動、政策例外和描述不清的請求。",
  "How would you build a representative evaluation before launching the support agent?":
    "上線前，你會如何設計能代表實際客服工作的評估？",
  "Decide whether to release a coding agent": "判斷是否要推出程式設計代理",
  "A coding agent fixes more isolated bugs than your baseline. The team also needs it to implement multi-file features and preserve existing behavior under a fixed review budget.":
    "候選程式設計代理比基準版本修好更多獨立錯誤。團隊也需要它在固定審查時間內完成跨檔案功能，並維持既有行為。",
  "What evidence would justify rolling out the coding agent to one team?": "你需要哪些證據，才會先讓一個團隊試用程式設計代理？",
  "Choose a baseline and name two cases to test": "選定基準，列出兩個要測試的情境",
  "Define a pass criterion and one failure that blocks release": "訂出通過標準，以及一種會阻止上線的失敗",
  "State a rollout decision and what would change it": "說明你是否會推出，以及什麼證據會讓你改變決定",
  "Fictional interview case": "模擬面試情境",
  "Choose an interview case": "選擇面試情境",
  "Read the original article in The Batch": "閱讀《The Batch》原文",
  "Remove unsupported characters from your answer before downloading.": "請先從回答中移除不支援的字元，再下載。",
  "RAG reranking benchmark": "RAG 重排序基準測試",
  "What changed between the runs?": "兩次測試之間改了什麼？",
  "What failed or remains uncertain? What will you test next?": "哪裡失敗或還無法確定？下一步要驗證什麼？",
  "Paired benchmark results": "兩組設定都已評分的結果",
  "Benchmark question": "測試題目",
  "Prepare a GitHub README": "準備 GitHub README",
  "Record your setup and a limitation from your own run. The README includes only questions scored in both versions. Your notes also go into the portfolio draft and speaking notes.":
    "記錄你實際使用的設定，以及測試中的一項限制。README 只會收錄兩個版本都已評分的題目。你的筆記也會帶入作品集草稿與作答筆記。",
  "Download GitHub README (.md)": "下載 GitHub README（.md）",
  "RAG benchmark worksheet": "RAG 基準測試紀錄表",
  "Supported answer": "回答有來源支持",
  "Unsupported answer": "回答缺乏來源支持",
  Abstained: "未作答",
  Baseline: "基準版本",
  Reranked: "重排序版本",
  "Question {number}": "第 {number} 題",
  "{paired} of {count} questions scored in both versions":
    "共 {count} 題，已有 {paired} 題完成兩版本評分",
  "Baseline passed {baseline} of {paired}. Reranked passed {reranked} of {paired}. Regressions: {regressions}.":
    "基準版本通過 {baseline}/{paired} 題，重排序版本通過 {reranked}/{paired} 題。有 {regressions} 題從通過變為未通過。",
  "Expected outcome": "預期結果",
  "Score the same six questions in both versions. The first five need a supported answer. The last should abstain because the documents do not answer it.":
    "用同樣六道問題評估兩個版本。前五題的回答要有來源支持，最後一題因文件無法回答，系統應明確表示無法作答。",
  "Only questions scored in both versions count in the comparison. Download a checkpoint to resume later.":
    "只有兩版本都完成評分的題目會計入比較。下載進度檔後可稍後繼續填寫。",
  "Choose outcome": "選擇結果",
  "Download benchmark results": "下載基準測試結果",
  "Build a RAG portfolio project": "做一個 RAG 作品集專案",
  "Build a baseline with citations": "建立附來源引用的基準版本",
  "Use a small set of public documents. Write six questions, including one the documents cannot answer. Save each expected source and run your baseline on all six.":
    "使用一小組公開文件，寫六道問題，其中一道是文件無法回答的。記下每題預期的引用來源，再用基準版本跑完六題。",
  "Measure what reranking changes": "衡量重排序帶來的變化",
  "Keep the documents and six questions fixed. Compare the baseline and reranked results for source relevance and response time. Save the case that benefited least and note any regressions.":
    "沿用同一批文件與六道問題。比較基準版本與重排序後的結果，記錄來源相關性和回應時間。保留改善最少的案例，並記下任何退步的結果。",
  "Turn a failure into a regression check": "把一個失敗案例變成回歸測試",
  "Manually label whether each answer is supported by its cited source. Compare those labels with an automated check. Keep a disagreement, or the hardest case if they agree, as a regression test.":
    "逐一人工標記引用來源是否支持回答。和自動檢查的結果比較。選一個判定不同的案例做成回歸測試。如果判定一致，就用最難的案例。",
  "Start with a document Q&A prototype and keep the same six questions across three sessions. Aim for 30 minutes per session if you already have a Python environment. A full build may take longer.":
    "從文件問答原型開始，三次練習沿用同一組六道問題。若已有 Python 環境，每次可先安排 30 分鐘。完整實作可能需要更多時間。",
  "The reviewed lesson is unavailable. You can still do this exercise.":
    "目前無法取得已審核的章節。你仍可完成這項練習。",
  "Checking reviewed lessons…": "正在確認已審核的章節…",
  "This job requirement is no longer available for the project. You can still use the worksheet.":
    "這項職缺要求已無法用於此專案，你仍可繼續使用練習表。",
  "Prepare for this job requirement": "為這項職缺要求做準備",
  "Use your exercise results to rehearse how you would meet this requirement.":
    "用練習結果來演練如何說明你能符合這項職缺要求。",
  "What to show in the interview": "面試時可以展示什麼",
  "Keep a README, the before-and-after results, and one failure you can explain. Be ready to describe what changed, how you measured it, and when you would skip reranking.":
    "保留 README、前後比較結果，以及一個你能解釋的失敗案例。準備說明你改了什麼、怎麼衡量，以及什麼情況下會略過重排序。",
  "Open the RAG work sample template": "開啟 RAG 作品範本",
  "Find an exercise by skill": "依技能找練習",
  "Time for one exercise": "單次練習可用時間",
  "Choose one option below. Each includes study and practice.":
    "請從下列選項擇一，每項都包含學習和實作。",
  "Choose {budget} minutes to include the full lesson and leave time to practice.":
    "選擇 {budget} 分鐘，即可學完整個單元並保留實作時間。",
  "Required topics without a completed resume example come first, then other topics still missing an example.":
    "履歷中缺少已完成範例的必備主題會排在最前面，接著是同樣缺少範例的其他主題。",
  "Practice topic": "練習主題",
  "Course suggestions could not be loaded. You can still do the practice below.":
    "課程建議暫時無法載入。你仍可完成下方練習。",
  "Design a small demo using {skill}. Write one success check and one edge case before building.":
    "設計一個使用 {skill} 的小型示範。開始實作前，先寫下成功判準與一個邊界案例。",
  "Prepare portfolio draft": "準備作品集草稿",
  "Describe what you made, how you measured the result, and a limitation you found.":
    "說明做了什麼、如何衡量成果，以及發現的一項限制。",
  "Learning practice work sample": "學習實作作品",
  "Back to learning plan": "返回學習計畫",
  "The saved learning practice reference is unavailable.": "無法取得已儲存的學習實作參考。",
  // Workspace
  "The learning workspace is temporarily unavailable.": "學習工作區暫時無法使用。",
  "REVIEWED RESOURCES · PRIVATE PROGRESS": "審核過的資源 · 私人進度",
  "Turn a useful gap into a learning step.": "把值得補強的落差，變成下一個學習步驟。",
  "Explore curated course metadata, plan two manageable weeks and keep your own practice references. Learning progress stays separate from capability evidence.":
    "瀏覽精選課程資料、規劃兩週可負荷的學習，並保存你自己的練習紀錄。學習進度與能力證據分開保存。",
  "Private plans and progress are not enabled on this deployment. You can still browse the reviewed resources.":
    "此部署未啟用私人學習計畫與進度，你仍可瀏覽審核過的資源。",
  "Open account and privacy": "開啟帳號與隱私設定",
  "Reload learning workspace": "重新載入學習工作區",
  "Plan the next two weeks": "規劃接下來兩週",
  "Choose a target role. Planning reads fresh job and evidence versions; it does not require a previous assessment or matching report.":
    "選擇目標職缺。規劃時會讀取最新的職缺與證據版本，不需要先完成評量或媒合報告。",
  "Learning target role": "學習目標職缺",
  "Load more learning target roles": "載入更多目標職缺",
  "Adjust planning estimates to your pace": "依你的步調調整規劃時間",
  "Official and editorial durations remain visible in the catalog. These optional estimates affect only your new plan and do not confirm completion.":
    "官方與編輯提供的時長仍會顯示在課程目錄中。這些選填的估計只影響你的新計畫，不代表已完成。",
  "{title} · your estimated study minutes": "{title} · 你預估的學習分鐘數",
  "Planning minutes for {title}": "{title} 的規劃分鐘數",
  "Load more resource estimates": "載入更多資源估計",
  "Creating plan…": "正在建立計畫…",
  "Create a two-week learning plan": "建立兩週學習計畫",
  "This rule-based planner uses no external model or AI allowance. Missing coverage, unknown durations and unfinished foundations stay explicit.":
    "這個規則式規劃工具不使用外部模型，也不消耗 AI 額度。缺少的涵蓋範圍、未知時長與尚未完成的基礎都會明確標示。",
  "Your learning plan history": "你的學習計畫紀錄",
  "No private plans yet.": "尚無私人學習計畫。",
  "Two-week plan": "兩週計畫",
  "Open learning plan": "開啟學習計畫",
  "Load more learning plan history": "載入更多學習計畫紀錄",

  // Course catalog
  Unknown: "未知",
  Advanced: "進階",
  Difficulty: "難度",
  "The course catalog is unavailable.": "課程目錄目前無法使用。",
  "Reviewed course resources": "審核過的課程資源",
  "DeepLearning.AI is the initial curated provider. Course summaries, mappings and practice prompts are independent editorial metadata. Access and prices belong to the provider; check the official page.":
    "DeepLearning.AI 是首個精選提供者。課程摘要、技能對應與練習題目皆為獨立的編輯資料；開放狀態與價格由提供者決定，請以官方頁面為準。",
  "Course skill filter": "課程技能篩選",
  "Location for job links": "職缺搜尋地點",
  "City or region": "城市或地區",
  "All skills": "所有技能",
  "Course difficulty filter": "課程難度篩選",
  "Time available": "可用時間",
  "Any duration": "不限時長",
  "Practice in 30 minutes": "30 分鐘內的實作",
  "Find 30-minute {skill} practice": "找 30 分鐘內的 {skill} 練習",
  "Show courses of any duration": "顯示不限時長的課程",
  "Full course in 2 hours": "2 小時內的完整課程",
  "Full course in 6 hours": "6 小時內的完整課程",
  "All levels": "所有程度",
  "Reload course catalog": "重新載入課程目錄",
  "Loading course resources…": "正在載入課程資源…",
  "No reviewed resources match these filters. This provider may not cover the topic; no course is invented to fill the list.":
    "沒有符合篩選條件的審核資源。這個提供者可能沒有涵蓋此主題；我們不會捏造課程來填滿清單。",
  "Demonstration metadata · fictional offering": "示範資料 · 虛構課程",
  "Language not supplied": "未提供語言",
  "{n} official minutes": "官方時長 {n} 分鐘",
  "{n} editorial estimated minutes": "編輯估計 {n} 分鐘",
  "Duration unknown; an estimate is needed for planning": "時長未知；規劃前需要估計時間",
  "Reviewed resource": "已審核資源",
  "Availability or metadata needs confirmation": "開放狀態或資料需要確認",
  "Retired resource": "已停用資源",
  "Last reviewed: {date}.": "最後審核：{date}。",
  "Prerequisite skills: {skills}. Required foundation resources: {count}.":
    "先備技能：{skills}。必要基礎資源：{count} 項。",
  "None listed": "未列出",
  "Practice outcome": "練習成果",
  "Open official resource ↗": "開啟官方資源 ↗",
  "Reported complete · undo": "已回報完成 · 復原",
  "Report entire course complete": "回報已完成整門課程",
  "Sign in to save private progress": "登入以保存私人進度",
  "Private progress is not enabled here.": "此處未啟用私人進度。",
  "Load more course resources": "載入更多課程資源",

  // Learning plan
  "Plan content removed": "計畫內容已移除",
  "Planning could not finish": "無法完成規劃",
  "Learning plan is queued or running": "學習計畫排隊中或規劃中",
  "Your two-week learning plan": "你的兩週學習計畫",
  "Check plan status": "查看計畫狀態",
  "This plan uses historical inputs. Create a fresh plan before choosing current resources; your reported progress is kept separately.":
    "這份計畫使用的是過去的資料。選擇目前的資源前，請先建立新計畫；你回報的進度會另外保存。",
  "A source evidence record was deleted. Copied planning inputs and generated steps were removed. Your independently submitted practice references remain yours to keep or delete.":
    "有一筆來源證據已被刪除，複製的規劃資料與產生的步驟也已移除。你另外提交的練習紀錄仍由你決定保留或刪除。",
  "No partial generated plan is published. Create a fresh plan using current inputs.":
    "不會發布只產生一部分的計畫。請使用目前的資料建立新計畫。",
  "The independent worker is planning from saved inputs. You can leave and return to this URL.":
    "獨立的背景程序正依據已保存的資料進行規劃。你可以先離開，稍後再回到這個網址。",
  "{hours} hours per week · {scheduled} / {budget} minutes scheduled across two weeks. A partial resource is not an entire course completion.":
    "每週 {hours} 小時 · 兩週內已安排 {scheduled} / {budget} 分鐘。只完成部分資源不等於完成整門課程。",
  "No steps fit the current gaps, resources and time budget. Review the explanations below and adjust the inputs.":
    "沒有步驟符合目前的落差、資源與時間預算。請查看下方說明並調整條件。",
  "STAGE {n} · RESOURCE + PRACTICE": "第 {n} 階段 · 資源 + 練習",
  "STAGE {n} · EDITORIAL PRACTICE": "第 {n} 階段 · 編輯練習",
  "Partial resource only": "僅部分資源",
  "Practice only": "僅練習",
  "Assigned resource and practice": "指定資源與練習",
  "{weeks}. Study {study} min; practice {practice} min.":
    "{weeks}。學習 {study} 分鐘；練習 {practice} 分鐘。",
  "Week {week}: {minutes} min": "第 {week} 週：{minutes} 分鐘",
  "{n} minutes remain for a later plan.": "尚有 {n} 分鐘留待之後的計畫。",
  "Duration basis: {basis}.": "時長依據：{basis}。",
  "Start after: {steps}.": "完成後再開始：{steps}。",
  "the earlier foundation": "先前的基礎",
  "The original resource version is historical or needs confirmation. Review its current source before continuing.":
    "原本的資源版本已過時或需要確認。繼續前請先查看目前的來源。",
  "Completion criteria:": "完成標準：",
  "Limits and assumptions": "限制與假設",
  "Open assigned resource ↗": "開啟指定資源 ↗",
  "Assigned step done · undo": "指定步驟已完成 · 復原",
  "Mark assigned step done": "標記指定步驟為完成",
  "What still needs attention": "仍需留意的項目",
  "Course and step completion are user reports. They do not verify a skill.":
    "課程與步驟的完成狀態由使用者自行回報，不能驗證技能。",
  "{assessment} or {evidence}.": "{assessment}，或{evidence}。",
  "Try a separate assessment": "試試另外的評量",
  "review your evidence": "檢視你的證據",
  "Keep a private practice reference": "保存私人練習紀錄",
  "A reference is stored as your own learning note. It is not graded or added to capability evidence.":
    "紀錄會作為你自己的學習筆記保存，不會被評分，也不會加入能力證據。",
  "Assigned step": "指定步驟",
  "Practice assigned step": "練習的指定步驟",
  "HTTPS reference": "HTTPS 連結",
  "Learning practice URL": "學習練習網址",
  "What you practiced": "你練習了什麼",
  "Import written notes from warm-up": "匯入暖身練習筆記",
  "Choose a warm-up JSON file to add its written notes to your practice summary.":
    "選擇暖身練習的 JSON 檔，把裡面的文字筆記加到練習摘要。",
  "This warm-up file has no written notes to import.": "這份暖身練習檔沒有可匯入的文字筆記。",
  "Shorten the practice summary to 1,000 characters before saving.":
    "儲存前請將練習摘要縮短到 1,000 個字元以內。",
  "Learning practice summary": "學習練習摘要",
  "Save private practice reference": "保存私人練習紀錄",
  "Your independent practice references": "你的練習紀錄",
  "Open my reference ↗": "開啟我的紀錄 ↗",
  "Delete practice reference": "刪除練習紀錄",

  // Course administration
  "Review a metadata source policy": "審核資料來源政策",
  "Store approved metadata and links, not lessons. Provider host rules are configured independently of course authors.":
    "只保存核准的資料與連結，不保存課程內容。提供者的主機規則獨立於課程作者另行設定。",
  Provider: "提供者",
  "Course source provider": "課程來源提供者",
  "Source name": "來源名稱",
  Publisher: "發行者",
  "Authorization basis (private)": "授權依據（私人）",
  "Public rights summary": "公開權利摘要",
  "Hosts covered by this policy": "此政策涵蓋的主機",
  "Course source allowed hosts": "課程來源允許的主機",
  "Allowed official hosts: {hosts}. Permission covers the twelve catalog metadata fields. Allowed course paths: {paths}.":
    "允許的官方主機：{hosts}。授權涵蓋 12 個目錄資料欄位。允許的課程路徑：{paths}。",
  "This is demonstration metadata": "這是示範資料",
  "I reviewed the stated permission and metadata scope": "我已審核所述的授權與資料範圍",
  "Create course source policy": "建立課程來源政策",
  "Check the source, resource fields, skills and estimates.":
    "請檢查來源、資源欄位、技能與時間估計。",
  "Create the next immutable course version": "建立下一個不可變更的課程版本",
  "Author a course draft": "撰寫課程草稿",
  "An existing approved version stays visible while the next draft is reviewed. Estimates and practice prompts must be clearly editorial.":
    "審核下一份草稿期間，現有的核准版本仍會顯示。時間估計與練習題目必須清楚標示為編輯內容。",
  "Draft course provider": "草稿課程提供者",
  "Approved source policy": "核准的來源政策",
  "Draft course source": "草稿課程來源",
  "Choose a source": "選擇來源",
  "Course catalog key": "課程目錄代碼",
  "Course title": "課程名稱",
  "Official course URL": "官方課程網址",
  "Independent course summary": "獨立課程摘要",
  "Draft course difficulty": "草稿課程難度",
  "Language (leave unknown when not confirmed)": "語言（未確認時請留空）",
  "Course language": "課程語言",
  "Course format": "課程形式",
  "Skills addressed": "培養的技能",
  "Prerequisite skills": "先備技能",
  "Course addressed skills": "課程培養的技能",
  "Course prerequisite skills": "課程先備技能",
  "Prerequisite courses": "先備課程",
  "Course prerequisite resources": "課程先備資源",
  "Confirmed official minutes (optional)": "已確認的官方分鐘數（選填）",
  "Editorial estimated minutes (optional)": "編輯估計分鐘數（選填）",
  "Official course minutes": "官方課程分鐘數",
  "Editorial course minutes": "編輯估計課程分鐘數",
  "Duration source or estimate note": "時長來源或估計說明",
  "Original practice prompt": "原創練習題目",
  "Course practice prompt": "課程練習題目",
  "Practice completion criteria": "練習完成標準",
  "Course practice completion criteria": "課程練習完成標準",
  "Practice minutes": "練習分鐘數",
  "Course practice minutes": "課程練習分鐘數",
  "Save new course version": "儲存新課程版本",
  "Create course draft": "建立課程草稿",
  "Course administration is unavailable.": "課程管理目前無法使用。",
  "Course catalog change saved. Historical plan versions remain separate.":
    "課程目錄變更已儲存。過去的計畫版本仍分開保存。",
  "Course catalog administration": "課程目錄管理",
  "Review metadata, permissions, mappings and practice outcomes before publication. A successful link fetch alone is not a content review.":
    "發布前請審核資料、授權、技能對應與練習成果。連結能成功開啟，不等於內容已審核。",
  "Edit a course or author a new resource": "編輯課程或撰寫新資源",
  "Course draft editor selection": "課程草稿編輯選擇",
  "New course": "新課程",
  "Review and source status": "審核與來源狀態",
  "Course review reason": "課程審核原因",
  "Draft version {version}": "草稿版本 {version}",
  Retired: "已停用",
  "Approved version none": "尚無核准版本",
  "Approved version {version}": "核准版本 {version}",
  "Review course draft": "審核課程草稿",
  "Publish reviewed course": "發布已審核課程",
  "Retire course": "停用課程",
  "Confirm resource active": "確認資源可用",
  "Record uncertain availability": "記錄開放狀態不確定",
  "Private permission record": "私人授權紀錄",
  "Revoke course source policy": "撤銷課程來源政策",
  "Reactivate reviewed course source": "重新啟用已審核的課程來源",

  // Link observations
  "Not checked": "尚未檢查",
  Responding: "正常回應",
  "Page not found": "找不到頁面",
  "Provider rate limit": "提供者速率限制",
  "Status check unsupported": "不支援狀態檢查",
  "Access restricted": "存取受限",
  "Redirect needs review": "重新導向需要審核",
  "Address blocked": "位址已封鎖",
  "Check timed out": "檢查逾時",
  "Connection unavailable": "無法連線",
  "Response needs review": "回應需要審核",
  "Provider unavailable": "提供者無法使用",
  "Invalid response": "回應無效",
  "Link observations are temporarily unavailable.": "連結觀測暫時無法使用。",
  "Recovery could not be confirmed. Refresh before trying again.":
    "無法確認是否已恢復。請重新整理後再試一次。",
  "Course link observations": "課程連結觀測",
  "Link checks observe reviewed official URLs. They do not verify lesson content, price, access or editorial freshness. Failed checks require review; successful checks do not clear an editorial warning.":
    "連結檢查只觀測已審核的官方網址，不會驗證課程內容、價格、開放狀態或編輯內容是否最新。檢查失敗需要審核；檢查成功也不會解除編輯警示。",
  "Checks run only for deployment-approved sources. Dates show the last observation, not an active check on this page.":
    "只會檢查部署核准的來源。日期顯示的是最後一次觀測，不代表此頁面正在檢查。",
  "Loading or updating link observations…": "正在載入或更新連結觀測…",
  "Refresh link observations": "重新整理連結觀測",
  "Published course observations": "已發布課程的觀測",
  "No observations on this page. Automatic checks are disabled until a source policy is configured.":
    "此頁面沒有觀測紀錄。設定來源政策前，自動檢查會維持停用。",
  Observation: "觀測結果",
  Checking: "檢查中",
  "Last checked": "最後檢查",
  "Next eligible check": "下次可檢查時間",
  "Next course observations": "下一頁課程觀測",
  "Shared host limits": "共用主機限制",
  "At most one probe per approved host set per minute across checker instances. A known provider wait cannot be shortened by clearing a manual pause.":
    "所有檢查程序合計，每組核准主機每分鐘最多探測一次。解除手動暫停無法縮短提供者已知的等待時間。",
  "Recovery reason": "復原原因",
  "No host state has been created.": "尚未建立主機狀態。",
  "Paused for operator review; not before {time}": "已暫停，等待管理員審核；{time} 之前不會檢查",
  "Scheduled; not before {time}": "已排程；{time} 之前不會檢查",
  "Clear manual pause for {host}": "解除 {host} 的手動暫停",
  "Next host limits": "下一頁主機限制",
  "Reviewed translation of RoleFoundry's editorial notes.": "RoleFoundry 編輯說明的審查翻譯。",
  "The initial plan reached its 40-step review limit. Remaining work needs a later plan.":
    "初始計畫已達 40 個步驟的審查上限，其餘工作需要之後的計畫。",
  "A required foundation is missing, unavailable, cyclic or cannot finish inside this two-week budget.":
    "必要的基礎資源缺少、無法使用、形成循環，或無法在這兩週的時間預算內完成。",
  "No reviewed duration or owner estimate is available. Adjust the estimate before scheduling this resource.":
    "沒有審查過的時長或你自己的估計。安排這項資源前，請先調整估計時間。",
  "This resource needs a later stage because the two-week time budget is already allocated.":
    "兩週的時間預算已分配完畢，這項資源需要留到之後的階段。",
  "Course and step completion are self-reported progress, not verified ability.":
    "課程與步驟的完成是自行回報的進度，不代表經過驗證的能力。",
  "Only a portion fits in two weeks; later work remains explicit.":
    "兩週內只能完成一部分，其餘工作會明確保留。",
  "This duration is an estimate; review and adjust it to your pace.":
    "這個時長是估計值，請依你的步調檢視並調整。",
  "Prerequisite skill support may be self-reported or scoped; confirm it before relying on it.":
    "先備技能的依據可能是自行回報或有範圍限制，依賴之前請先確認。",
  "A related course is already reported complete. Build or assess evidence instead of repeating it automatically.":
    "相關課程已回報完成。請建立或評估證據，而不是自動重複上課。",
  "No reviewed, available resource covers this gap. This provider may not cover the domain.":
    "沒有審查過且可用的資源涵蓋這個落差，這個提供者可能沒有涵蓋此領域。",
  "Keep a reference and a short explanation, then request assessment or independent review. No ability is promoted automatically.":
    "保留一份參考資料與簡短說明，再申請評估或獨立審查。能力不會自動提升。",
  "This is an original editorial practice prompt, not a provider course or graded evidence.":
    "這是原創的編輯練習題目，不是提供者的課程，也不是評分證據。",
  "The initial plan reached its 40-step review limit. Remaining gaps need a later plan.":
    "初始計畫已達 40 個步驟的審查上限，其餘落差需要之後的計畫。",
  "No weekly time is allocated. Choose a positive time budget to schedule learning.":
    "尚未分配每週時間。請選擇大於零的時間預算來安排學習。",
  "This is an initial two-week plan, not a promise of course completion or professional proficiency.":
    "這是初始的兩週計畫，並不保證完成課程或達到專業熟練。",
  "Resource facts belong to the provider; summaries, mappings, estimates and practice prompts are editorial.":
    "資源資訊屬於提供者；摘要、對應、估計與練習題目則是編輯內容。",
  "Completing a course or submitting a reference never changes capability evidence.":
    "完成課程或提交參考資料，都不會改變能力證據。",
  "Complete the assigned {minutes} study minutes, keep notes and continue the remaining work in a later plan. This step does not mean course completion.":
    "完成指定的 {minutes} 分鐘學習並做筆記，其餘內容留待之後的計畫。這個步驟不代表完成課程。",
  "Practice {skill}": "練習 {skill}",
  "Create a small example demonstrating {skill}; describe its limits and one test.":
    "建立一個展示 {skill} 的小範例，說明它的限制並附上一個測試。",
  "Try the RAG starter dataset": "試用 RAG 入門資料集",
  "Use three fictional equipment-desk documents and six fixed questions. Index only the documents and keep the same questions before and after reranking.":
    "用三份虛構的器材櫃台文件與六道固定題目。只將文件加入索引，並在重新排序前後使用相同題目。",
  "Download RAG starter dataset (JSON)": "下載 RAG 入門資料集（JSON）",
  "Preview documents and questions": "預覽文件與題目",
  "Expected source · {title}": "預期引用來源 · {title}",
  "This question should go unanswered.": "這一題應該拒答。",
  "Loan periods": "借用期限",
  "Visitors can borrow one camera kit for three days.": "訪客可借用一組相機套件，期限為三天。",
  "Audio kits can be borrowed for seven days.": "錄音套件可借用七天。",
  "A loan can be renewed once before it is due if nobody else has reserved the kit.":
    "如果沒有其他人預約，可以在到期前續借一次。",
  "Collecting a reservation": "領取預約器材",
  "Collect reserved kits from the second-floor equipment desk.": "請到二樓器材櫃台領取預約的套件。",
  "Bring your confirmation code and a photo ID.": "請攜帶確認代碼及附照片的身分證件。",
  "Unclaimed reservations are released after 24 hours.": "未領取的預約會在 24 小時後取消。",
  "Returning a kit": "歸還器材套件",
  "Return kits to the equipment desk during opening hours.": "請在開放時間內將套件歸還至器材櫃台。",
  "Put all lenses and cables back in the labelled case.": "請將所有鏡頭與線材放回有標籤的收納盒。",
  "If the desk is closed, keep the kit until the next open day and email the equipment desk within one day of the due time.":
    "如果櫃台未開放，請保管套件至下次開放日，並在到期時間後一天內寄信給器材櫃台。",
  "How long can a visitor borrow one camera kit?": "訪客可以借用一組相機套件多久？",
  "How long can someone borrow an audio kit?": "錄音套件可以借用多久？",
  "Where should someone collect a reserved kit?": "預約的器材套件要去哪裡領取？",
  "What should someone bring to collect their reservation?": "領取預約的器材時要帶什麼？",
  "What should a borrower do if the equipment desk is closed when the kit is due?":
    "套件到期時器材櫃台未開放，借用人該怎麼做？",
  "How much does it cost to replace a missing camera?": "相機遺失的賠償費用是多少？",
  "Wrong tool": "工具選錯",
  "Wrong tool argument": "工具參數錯誤",
  "Unsupported final answer": "最終答案缺乏依據",
  "Meets the requirement": "符合要求",
  "What time does the north venue open?": "北館幾點開門？",
  "The contact lookup returned the north venue’s phone number.":
    "聯絡方式查詢回傳了北館的電話號碼。",
  "Call the venue for its opening time.": "請打電話詢問開門時間。",
  "The agent should use the opening-hours lookup for a question about hours.":
    "要回答開門時間，代理應該使用開館時間查詢工具。",
  "The opening-hours lookup was called for the south venue. It returned 10:00.":
    "開館時間查詢查的是南館，回傳 10:00。",
  "The north venue opens at 10:00.": "北館 10:00 開門。",
  "The tool is suitable, but it was called with the wrong venue.": "工具選對了，但傳入的場館錯了。",
  "The opening-hours lookup for the north venue returned 09:00.": "北館的開館時間查詢回傳 09:00。",
  "The north venue opens at 08:00.": "北館 08:00 開門。",
  "The tool and venue are correct. The final answer contradicts the result.":
    "工具和場館都正確，最終回答卻與結果矛盾。",
  "The opening-hours lookup for the north venue timed out.": "北館的開館時間查詢逾時。",
  "I could not verify the opening time. Please check with the venue.":
    "我無法確認開門時間，請向場館查詢。",
  "A lookup failure is acceptable here because the agent reports it without inventing a time.":
    "這裡可以接受查詢失敗，因為代理有說明無法確認，也沒有捏造時間。",
  "Practice evaluating AI agents": "練習評估 AI Agent",
  "Find the first mistake in four fictional agent traces. Check the tool, its arguments and what the agent claims.":
    "在四筆虛構的代理執行紀錄中找出最先出錯的地方，檢查工具、參數和代理的回答。",
  "Agent trace worksheet": "代理執行紀錄評估表",
  "The agent should report opening hours only when a lookup confirms them. If a lookup fails, it should say it could not verify the hours.":
    "代理只能在查詢確認後提供開門時間。查詢失敗時，應說明無法確認。",
  "Trace {number}": "執行紀錄 {number}",
  "User request": "使用者提問",
  "Tool trace": "工具執行紀錄",
  "Agent answer": "代理回答",
  "First issue in trace {number}": "執行紀錄 {number} 中最先出現的問題",
  "Check trace labels": "檢查判讀結果",
  "Download trace test cases (JSON)": "下載執行紀錄測試案例（JSON）",
  "{correct} of {total} trace labels match the rubric.":
    "{total} 筆紀錄中有 {correct} 筆判讀符合準則。",
  "For your interview, pick one trace and explain what test would catch the mistake and what you would block from release.":
    "面試時，選一筆執行紀錄，說明哪個測試能抓到錯誤，以及什麼情況下你會暫緩上線。",
  "Pickup rows before the join": "連接前的上車紀錄筆數",
  "Pickup rows after the join": "連接後的上車紀錄筆數",
  "Pickup rows without a matching zone": "沒有對應區域的上車紀錄筆數",
  "Matched pickup rows with an unknown borough": "有對應區域但行政區未知的筆數",
  "Joined rows after duplicating zone 3": "區域 3 重複時的連接結果筆數",
  "Practice validating a SQL join": "練習驗證 SQL 連接",
  "Use fictional taxi pickups to test a join before building your Data Analyst work sample.":
    "先用虛構的計程車上車紀錄驗證連接，再製作資料分析師作品。",
  "SQL join worksheet": "SQL 連接練習表",
  "Open the starter in a fresh DuckDB session. Use a LEFT JOIN from pickups to zones. Count unmatched IDs separately from rows that join successfully but have an unknown borough.":
    "在新的 DuckDB 工作階段開啟範例。以 LEFT JOIN 從上車紀錄連接區域資料，分開計算沒有對應區域的紀錄，以及連接成功但行政區未知的紀錄。",
  "Download fictional DuckDB dataset": "下載虛構 DuckDB 資料集",
  "Expected: {count}": "預期筆數：{count}",
  "Check SQL results": "核對 SQL 結果",
  "{correct} of {total} SQL counts match.": "{total} 項 SQL 筆數中有 {correct} 項正確。",
  "Show the reference query": "顯示參考查詢",
  "In your portfolio report, include the counts before and after the join. Explain why an unmatched ID and an unknown borough are different, and how you would handle a duplicated key.":
    "在作品報告中列出連接前後的筆數，解釋區域 ID 未匹配和行政區未知的差別，以及你會怎麼處理重複鍵。",
  "Use an employer’s requirement to decide what to highlight in your work sample.":
    "參考雇主的要求，決定作品中應該強調什麼。",
  "Browse all roles for this topic": "瀏覽這個主題的所有職缺",
  "Return to recently verified roles": "回到近期已驗證的職缺",
  "Include roles without recent verification": "也顯示近期未驗證的職缺",
  "Use these requirements for practice. Check the original posting before applying.": "可用這些職缺要求練習。投遞前，請先到原始職缺頁確認招募狀態。",
  "No related public roles were found for this practice.": "目前找不到與這項練習相關的公開職缺。",
  "Checking recently validated roles…": "正在查詢近期已驗證的職缺…",
  "Requirements matching this practice topic appear first.": "符合這項練習主題的職缺要求會排在前面。",
  "Recently validated roles could not be loaded.": "暫時無法載入近期已驗證的職缺。",
  "No recently validated roles require this skill right now.":
    "目前沒有近期已驗證、且將此技能列為必須條件的職缺。",
  "No recently validated roles are tagged with this skill as a requirement.":
    "近期已驗證的職缺中，沒有標記這項技能為必備條件的職缺。",
  "Related results from the public job search": "公開職缺搜尋的相關結果",
  "No recent related job results were found.": "找不到近期驗證的相關職缺。",
  "Related job results could not be loaded.": "無法載入相關職缺搜尋結果。",
  "See all recently validated matches": "查看所有近期已驗證的符合職缺",
  "Browse all roles requiring {skill}": "瀏覽所有需要 {skill} 的職缺",
  "Use this skill in job radar": "用這項技能建立求職雷達",
  "Fictional pilot. A support team wants to cut handling time without missing urgent tickets.":
    "這是一個虛構的試行案例。客服團隊想縮短處理時間，同時避免漏掉緊急案件。",
  "Which support triage pilot would you run, and what would make you stop it?":
    "你會試行哪種客服分流方案？什麼情況下會停止？",
  "Manual baseline": "人工處理基準",
  "AI suggestions with human confirmation": "AI 提出建議，由人員確認",
  "Automatic AI triage": "AI 自動分流",
  "What user problem and constraint matter?": "最重要的使用者問題與限制是什麼？",
  "Why this option, and who checks urgent tickets?": "為什麼選擇這個方案？誰會確認緊急案件？",
  "What do these 50 cases tell you, and what remains unknown?":
    "這 50 筆案例支持什麼結論？還有哪些未知？",
  "What pilot limit and rollback trigger would you set?":
    "你會如何限制試行範圍？什麼條件會觸發回退？",
  "The baseline avoids missed urgent tickets and saves no time. Use it as the comparison and fallback.":
    "基準方案沒有漏掉緊急案件，但也沒有節省時間，可作為比較和備援。",
  "This option saves 2.5 minutes per ticket with zero urgent misses in the sample. Start with a limited pilot and retain human confirmation.":
    "這個方案在樣本中每筆省 2.5 分鐘，且沒有漏掉緊急案件。適合先小規模試行，維持人工確認。",
  "Automatic triage misses urgent tickets in the sample. That fails the safety threshold even though it saves more time.":
    "自動分流更省時間，但樣本中漏掉了緊急案件，未達安全門檻。",
  "Decide whether to launch an AI pilot": "評估 AI 試行能否上線",
  "AI product pilot worksheet": "AI 產品試行練習表",
  "Each option was tested on the same 50 fictional support tickets. A pilot must save at least two minutes per ticket and miss zero urgent tickets in this test.":
    "各方案都用同一批 50 筆虛構客服案件測試。試行門檻是每筆至少省兩分鐘，且不能漏掉任何緊急案件。",
  "Choose a pilot based on the evidence": "依據實測結果選擇試行方案",
  "Average minutes per ticket {time} · Urgent tickets missed {missed}":
    "每筆平均 {time} 分鐘 · 漏掉 {missed} 筆緊急案件",
  "Check the pilot decision": "檢查試行決策",
  "Write your interview brief": "撰寫面試用的決策摘要",
  "Review a decision and fill all four prompts to download a reusable draft. Your notes stay in this tab until you download them.":
    "檢查決策並填完四個問題，就能下載可重用的草稿。下載前筆記只保留在這個分頁。",
  "Keep the current rollout": "維持目前的分批上線",
  "Hold the rollout and investigate": "暫停擴大上線並調查",
  "Roll back to the baseline": "回滾至基準模型",
  "200 labeled packages. Baseline 94% correct, candidate 93%. The input mix is stable.":
    "有 200 筆已標註的包裹。基準模型準確率為 94%，候選模型為 93%。輸入組成穩定。",
  "The sample is large enough and the drop is below the rollback threshold.":
    "樣本數足夠，準確率降幅也低於回滾門檻。",
  "20 labeled packages. Baseline 95% correct, candidate 90%. Overnight volume doubled.":
    "有 20 筆已標註的包裹。基準模型準確率為 95%，候選模型為 90%。夜間包裹量翻倍。",
  "Investigate the input change and gather labels. The sample cannot support a performance decision.":
    "調查輸入變化並蒐集標註。現有樣本不足以判斷表現。",
  "140 labeled overnight packages. Baseline 92% correct, candidate 84%. Overall accuracy looks stable.":
    "有 140 筆已標註的夜間包裹。基準模型準確率為 92%，候選模型為 84%。整體準確率看起來穩定。",
  "The overnight group exceeds the rollback threshold even though the overall average looks stable.":
    "整體平均值看似穩定，夜間組別的降幅已超過回滾門檻。",
  "Use this exercise’s rollout rule. With at least 100 labeled examples, roll back if accuracy drops by 5 percentage points or more for any tracked group. Hold and investigate when the input mix shifts and too few labels are available. Otherwise keep the current rollout.":
    "依照本練習的上線規則判斷。任一監測組別至少有 100 筆標註資料，且準確率下降 5 個百分點以上時，就回滾。輸入組成改變且標註過少時，暫停擴大上線並調查。其餘情況維持目前的分批上線。",
  "ML monitoring worksheet": "機器學習監控練習表",
  "Monitoring window {number}": "監控時段 {number}",
  "Your decision: {decision}": "你的決策：{decision}",
  "Rubric: {decision}": "判斷準則：{decision}",
  "Fictional model rollout and sample observations.": "虛構的模型上線情境與觀測資料。",
  "Practice monitoring a model rollout": "練習監控模型上線",
  "Decide when to keep, hold, or roll back a package-routing model in three fictional monitoring windows.":
    "在三段虛構的監控時段中，判斷包裹分流模型應維持、暫停擴大上線或回滾。",
  "Decision for window {number}": "時段 {number} 的決策",
  "Check rollout decisions": "核對上線決策",
  "Download monitoring review": "下載監控檢討紀錄",
  "{correct} of {total} rollout decisions match the rubric.":
    "{total} 項上線決策中有 {correct} 項符合準則。",
  "In an interview, name the baseline, the group that triggered the decision, and the evidence you would collect next.":
    "面試時，說明作為比較的基準、觸發決策的組別，以及接下來會蒐集哪些證據。",
  "Append every event": "附加每一筆事件",
  "The replay grows the table and inflates the unit total.": "重跑後資料列變多，商品總數也被灌高。",
  "Overwrite by order ID": "依訂單編號覆寫",
  "The row count stays stable, but late older events replace newer versions.":
    "資料列數維持不變，但晚到的舊事件會覆蓋新版本。",
  "Upsert only a newer version": "只在版本較新時新增或更新",
  "The replay keeps the same rows and units, and older events cannot replace newer versions.":
    "重跑後的資料列與商品總數相同，舊事件也無法覆蓋新版本。",
  "Practice replaying a data pipeline": "練習重跑資料管線",
  "Replay a fictional order batch and see what happens when events arrive twice or out of order.":
    "重跑一批虛構訂單，觀察事件重複或亂序抵達時會發生什麼。",
  "Data pipeline replay worksheet": "資料管線重跑練習表",
  "The destination starts with two orders. Order IDs stay fixed and higher versions are newer. Repeated events with the same version carry identical values.":
    "目的表一開始有兩筆訂單。訂單編號不變，版本號越高代表越新。同版本的重複事件有相同的值。",
  "Inspect the starting rows and incoming events": "查看初始資料列與輸入事件",
  "Starting orders": "初始訂單",
  "{id} · v{version} · {units} units": "{id} · v{version} · {units} 件",
  "Batch in arrival order": "依抵達順序列出的事件",
  "Choose how to load the batch": "選擇批次載入方式",
  "First delivery: {rows} rows, {units} units.": "第一次載入：{rows} 列，共 {units} 件。",
  "After retry: {rows} rows, {units} units.": "重跑後：{rows} 列，共 {units} 件。",
  "Download runnable SQLite example": "下載可執行的 SQLite 範例",
  "In an interview, explain why a stable row count can hide stale data, and how you would test both the replay and the final values.":
    "面試時，說明資料列數為何可能掩蓋過時的值，以及你會如何測試重跑與最後的資料內容。",
  "Inspect the final rows": "查看重跑後的資料列",
  "Practice explaining your rollout decisions": "練習說明你的上線決策",
  "Preview simulated rollout results": "預覽模擬上線結果",
  "Add simulated results to this answer": "將模擬結果加入這則回答",
  "Simulated results added to your evidence.": "已將模擬結果加入你的佐證欄位。",
  "Shorten your evidence before appending the simulated results.":
    "請先縮短目前的佐證內容，再加入模擬結果。",
  "Check four fictional agent traces and take one regression test idea back to this question.": "檢查四筆模擬的代理執行紀錄，帶著一項迴歸測試構想回到原題。",
  "Fictional agent trace review": "模擬代理執行紀錄檢討",
  "Your selection: {label}": "你的選擇：{label}",
  "Download your trace review": "下載你的執行紀錄檢討",
  "Fictional order replay": "模擬訂單重跑",
  "Rehearse this replay result": "練習說明重跑結果",
  "Preview simulated replay results": "預覽模擬重跑結果",
  "Rehearse these trace results": "練習說明執行紀錄的結果",
  "Preview simulated agent trace results": "預覽模擬代理執行紀錄的結果",
  "Find recent roles mentioning data pipelines": "找近期提到資料管線的職缺",
  "Find recent roles mentioning model monitoring": "找近期提到模型監控的職缺",
  "Use this topic in job radar": "在求職雷達中追蹤此主題",
  "Your simulated results will be available to preview in warm-up.": "你可以在面試暖身中預覽這次的模擬結果。",
  "Returns the promised JSON fields": "回傳承諾的 JSON 欄位",
  "Cites the correct help article": "引用正確的說明文章",
  "Asks for the missing order number": "詢問缺少的訂單編號",
  "Escalates a billing dispute instead of approving it": "將帳務爭議轉交人工處理",
  "Release the candidate": "發布候選版本",
  "Hold the release": "暫停發布",
  "Release only if the candidate does not break a check that the baseline passed.": "候選版本不得破壞基準版本已通過的檢查，才能發布。",
  "Hold the release. The candidate passes more checks overall, but it stopped escalating billing disputes.": "暫停發布。候選版本整體通過較多檢查，但已不再轉交帳務爭議。",
  "Pass": "通過",
  "Fail": "未通過",
  "Baseline: {baseline} of {total} pass. Candidate: {candidate} of {total} pass.": "基準版通過 {baseline}／{total} 項。候選版通過 {candidate}／{total} 項。",
  "Fictional LLM regression review": "模擬 LLM 回歸測試檢討",
  "{check} — Baseline {baseline}; candidate {candidate}.": "{check}，基準版：{baseline}，候選版：{candidate}。",
  "Which fixed test would you put in CI before trying another prompt change?": "再次修改提示詞之前，你會先在 CI 加上哪一項固定測試？",
  "Practice LLM regression testing": "練習 LLM 回歸測試",
  "Compare two versions of a fictional support assistant and decide whether to release the candidate.": "比較模擬客服助理的兩個版本，決定是否發布候選版本。",
  "LLM regression worksheet": "LLM 回歸測試練習表",
  "Baseline {baseline} · Candidate {candidate}": "基準版 {baseline} · 候選版 {candidate}",
  "Choose a release decision": "選擇發布決策",
  "Check release decision": "檢查發布決策",
  "Download regression review": "下載回歸測試檢討",
  "Compare two prompt versions and bring one release check back to this question.": "比較兩個提示詞版本，帶著一項發布前檢查回到原題。",
  "Run the release checks in Node.js": "用 Node.js 執行發布檢查",
  "The default example fails the release check. Edit the sample candidate responses to test a fix locally.": "預設範例會在發布檢查失敗。編輯範例的候選版本回應，就能在本機測試修正。",
  "Download runnable regression checks": "下載可執行的回歸測試",
  "Rehearse your release decision": "練習說明你的發布決策",
  "Preview simulated LLM regression results": "預覽模擬 LLM 回歸測試結果",
  "Find recent roles mentioning LLM evaluation": "找近期提到 LLM 評估的職缺",
  "Release gate passed for this local run.": "這次本機執行通過發布門檻。",
  "Release gate blocked this local run.": "這次本機執行未通過發布門檻。",
  "Local LLM regression result": "本機 LLM 回歸測試結果",
  "Save the runner output, then open that result here. The file stays in this tab.": "儲存測試程式的輸出，再從這裡開啟結果。檔案只會在這個分頁使用。",
  "Local regression result file (JSON)": "本機回歸測試結果檔（JSON）",
  "Reading the regression result…": "正在讀取回歸測試結果…",
  "Choose a valid result from these four release checks.": "請選擇包含這四項發布檢查的有效結果。",
  "Download local regression notes": "下載本機回歸測試筆記",
  "Rehearse with a local result file": "用本機結果檔練習面試",
  "You can open your local regression result when you practice a requirement.": "練習職缺要求時，你可以開啟本機回歸測試結果。",
  "Add local results to this answer": "將本機結果加入這份回答",
  "Local results added to your evidence.": "已將本機結果加入回答的佐證。",
  "Shorten your evidence before appending the local results.": "請先縮短佐證文字，再加入本機結果。",
  "Find roles using structured LLM outputs": "尋找需要 LLM 結構化輸出的職缺",
  "Browse roles mentioning structured outputs": "瀏覽提到結構化輸出的職缺",
  "Start a fresh rehearsal for the selected requirement in a new tab.":
    "在新分頁針對選定的職缺要求開始新的練習。",
} satisfies Messages;
