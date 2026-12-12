import type { Messages } from "./types";

/** Learning path. */
export const learning = {
  "Other projects for this requirement": "符合這項要求的其他作品練習",
  "No errors in this split. Check for overlap with training images and evaluate a harder held-out set.": "這組資料全對。請確認與訓練圖片沒有重疊，再用難度更高的保留資料評估。",
  "Evaluate a PyTorch image classifier": "評估 PyTorch 圖片分類模型",
  "Train a small network on noisy images of horizontal and vertical stripes. Compare it with always predicting horizontal on the same 100 images.": "用帶有雜訊的橫條紋與直條紋圖片訓練小型神經網路。用同一批 100 張圖片，比較模型和一律猜橫條紋的結果。",
  "Record the seed, split, settings and both scores. Inspect three errors, try one change on validation data and reserve the test set for the final model.": "記錄亂數種子、資料切分方式、設定和兩組分數。檢視三筆誤判，用驗證集比較一項調整，測試集留給最終模型。",
  "Which stripe direction did the model miss more often, and how would you check whether your change helped on unseen images?": "模型較常誤判哪個方向的條紋？如何確認調整對沒看過的圖片也有效？",
  "Download PyTorch starter": "下載 PyTorch 範例程式",
  "With Python and PyTorch installed, run python rolefoundry-pytorch-classifier.py on CPU. Compare settings on validation data. Add --test only for the final run.": "安裝 Python 和 PyTorch 後，執行 python rolefoundry-pytorch-classifier.py，以 CPU 訓練。用驗證集比較設定，最後一次執行才加上 --test。",
  "Browse roles mentioning PyTorch": "瀏覽提及 PyTorch 的職缺",
  "Read the classifier results": "判讀分類結果",
  "Each split has 50 images per direction. Enter the top-left and bottom-right counts from the classifier matrix. These numbers stay on this page.": "驗證集和測試集各有 50 張橫條紋與 50 張直條紋圖片。請填入分類模型矩陣左上角和右下角的數字。數字只留在此頁。",
  "Try example counts (33 and 36)": "套用範例數字（33 和 36）",
  "Clear counts": "清除數字",
  "Horizontal correct": "橫條紋答對張數",
  "Vertical correct": "直條紋答對張數",
  "Classifier {score}/100 · Baseline 50/100": "分類模型 {score}/100 · 基準 50/100",
  "Missed {horizontal} horizontal and {vertical} vertical images.": "誤判了 {horizontal} 張橫條紋和 {vertical} 張直條紋。",
  "The model did not beat the baseline. Check the labels and compare training and validation errors before changing the network.": "模型表現未超過基準。調整網路前，先檢查標籤並比較訓練集與驗證集的錯誤。",
  "Both directions have the same error count. Look for another pattern, such as stripe position.": "兩個方向誤判的張數相同。試著找其他規律，例如條紋位置。",
  "Inspect errors in the weaker direction. Try one change, then compare both directions on the same validation set.": "檢查較常判錯的方向。試著調整一個設定，再用相同驗證集比較兩個方向的結果。",
  "Enter two whole numbers from 0 to 50.": "請輸入兩個 0 到 50 之間的整數。",
  "Rehearsal recorded": "已記錄面試練習",
  "This course was updated. Rehearse the current version.": "這門課已更新。請用目前版本再練習一次。",
  "Undo rehearsal for {course}": "撤銷「{course}」的練習紀錄",
  "Undo rehearsal": "撤銷練習紀錄",
  "Rehearsal recorded in this browser. Download your answer to keep it.": "練習狀態已記錄在此瀏覽器。請下載以保留你的回答。",
  "Rehearsal recorded in this tab. Download your answer to keep it.": "練習狀態已記錄在此分頁。請下載以保留你的回答。",
  "Record your rehearsal after writing what you did and one result you can discuss.": "寫下你做了什麼，以及一項能在面試中說明的結果，再記錄這次練習。",
  "Open course shortlist": "開啟課程清單",
  "Mark rehearsal complete": "標記練習完成",
  "Valid ticket": "有效工單",
  "Missing urgency": "缺少緊急欄位",
  "Urgency sent as text": "緊急欄位傳成文字",
  "Unknown queue": "未知的處理佇列",
  "Unexpected action field": "多出未允許的動作欄位",
  "Malformed JSON": "JSON 格式錯誤",
  "Correct the JSON syntax before validating.": "先修正 JSON 語法，再做欄位驗證。",
  "The payload must be one JSON object.": "輸入必須是一個 JSON 物件。",
  "ticket_id must contain T- followed by three digits.": "ticket_id 必須以 T- 開頭，後接三位數字。",
  "queue must be billing or technical.": "queue 必須是 billing 或 technical。",
  "urgent must be a Boolean value.": "urgent 必須是布林值。",
  "The object contains fields outside the ticket schema.": "工單含有結構規則未定義的欄位。",
  "JSON parsed": "JSON 解析成功",
  "JSON rejected": "JSON 解析失敗",
  "Eligible for routing": "可進入分流",
  "Hold for human review": "暫停分流，交由人工確認",
  "{parsed} of {total} parsed as JSON. {accepted} passed strict validation.":
    "{total} 筆中有 {parsed} 筆可解析為 JSON，只有 {accepted} 筆通過嚴格驗證。",
  "Compare JSON parsing and strict validation": "比較 JSON 解析與嚴格驗證",
  "Last check": "最後一次檢查",
  "Use fictional support tickets to see which replies pass the routing schema.":
    "用虛構客服工單測試哪些回覆符合分流規則。",
  "Sample ticket": "範例工單",
  "Synthetic JSON payload": "模擬 JSON 資料",
  "Check this payload": "檢查這筆資料",
  "Compare all six examples": "比較全部六個範例",
  "Download comparison results (TXT)": "下載比較結果（TXT）",
  "Browser simulation using fictional support tickets.": "使用虛構客服工單的瀏覽器模擬練習。",
  "Preview results in your portfolio": "在作品集預覽練習結果",
  "Andrew Ng’s guide to building an AI career": "Andrew Ng 的 AI 職涯指南",
  "Prepare a question for the community": "準備一個想請教社群的問題",
  "Fill in the template before posting. Use examples you can share publicly.":
    "發文前先填好範本，請使用可以公開分享的範例。",
  "Community question template": "社群提問範本",
  "Copy question template": "複製提問範本",
  "Select and copy the template text manually.": "請選取範本文字並手動複製。",
  "What I built and why [one sentence]\nHow I tested it [baseline, input and cases]\nWhat I observed [result and one failure]\nWhat I would like feedback on [one decision or tradeoff]":
    "我做了什麼、為什麼做［一句話］\n我是怎麼測的［比較基準、輸入與測試案例］\n我觀察到什麼［實測結果和一個失敗案例］\n我想請教什麼［一項決策或取捨］",
  "Video, lab and credential access": "影片、實驗與證書的使用條件",
  "Watch available course videos with a free DeepLearning.AI account.":
    "可用 DeepLearning.AI 免費帳號觀看開放的課程影片。",
  "Hosted labs and graded assignments require Pro where offered.":
    "若課程提供平台內的實驗或計分作業，須使用 Pro。",
  "Short courses offer a Pro Accomplishment after completion.":
    "Pro 會員完成短課程後可獲得學習成就紀錄（Accomplishment）。",
  "Certificates require Pro and completion where offered.":
    "有提供證書的課程，須使用 Pro 並完成課程才能領取。",
  "Check the official course page for its current terms. Partner platforms may differ.":
    "最新使用條件請見官方課程頁。合作平台的條件可能不同。",
  "DeepLearning.AI membership details": "DeepLearning.AI 會員方案說明",
  "View enrollment on Coursera": "查看 Coursera 選課資訊",
  "Course shortlist ({count}/{limit})": "候選課程（{count}/{limit}）",
  "Saved in this browser.": "已儲存在此瀏覽器。",
  "Browser storage is unavailable. This shortlist lasts until you reload.":
    "瀏覽器儲存空間無法使用，清單會保留到重新整理前。",
  "Checking shortlisted courses…": "正在確認候選課程…",
  "This course is no longer available.": "此課程目前已下架。",
  "This course could not be checked.": "目前無法確認此課程。",
  "Remove {course} from course shortlist": "從候選課程移除 {course}",
  "Remove course": "移除課程",
  "Course shortlist is full.": "候選課程清單已滿。",
  "Shortlist {course}": "將 {course} 加入候選清單",
  "Shortlist course": "加入候選課程",
  "Shortlisted in this browser": "已加入候選課程",
  "DeepLearning.AI career tracks": "DeepLearning.AI 求職學習路線",
  "Guided work samples": "求職作品實作指南",
  "Build an interview work sample": "製作面試作品",
  "Prepare interview talking points": "整理面試口述重點",
  "Use these notes to rehearse a one-minute answer. Say when you used simulated data, and explain one limitation.":
    "用這份筆記練習一分鐘回答。若用了模擬資料，請說明，並指出一項限制。",
  "Interview talking points": "面試口述重點",
  "Copy interview talking points": "複製面試口述重點",
  "Select and copy the talking points manually.": "請選取口述重點並手動複製。",
  "Record what you did and what you observed to build your notes.":
    "先記下你做了什麼，以及你觀察到的結果。",
  "Browse roles mentioning RAG evaluation": "瀏覽提到 RAG 評估的職缺",
  "Browse roles mentioning agent evaluation": "瀏覽提到 Agent 評估的職缺",
  "Browse roles mentioning SQL analytics": "瀏覽提到 SQL 分析的職缺",
  "Use this project to rehearse an answer for the selected requirement.": "用這個專案練習回答選定的職缺要求。",
  "Interview projects": "面試作品練習",
  "Browse interview projects": "瀏覽面試作品練習",
  "Find supporting course": "找這個作品的課程",
  "Find the supporting course for {project}": "查找「{project}」的配套課程",
  "Build a project for this requirement": "為這項要求做一個作品",
  "Practise the selected requirement": "練習選定的職缺要求",
  "The linked job requirement is unavailable. You can still use the project brief.": "連結中的職缺要求目前無法使用，你仍可練習這個作品。",
  "Independent course practice": "獨立編寫的課程練習",
  "Preview the interview project": "預覽面試作品練習",
  "Start the interview project": "開始面試作品練習",
  "Find the course in the catalog": "在課程目錄查找這門課",
  "Rehearse your work sample": "練習向面試官介紹你的作品",
  "Download project brief (Markdown)": "下載作品練習說明（Markdown）",
  "Project notes": "作品筆記",
  "How to reproduce your work": "如何重現你的實作",
  "Observed results and supporting evidence": "觀察結果與佐證",
  "One limitation and what you would test next": "一項限制與下一步要驗證的事項",
  "Build a RAG evaluation report": "製作 RAG 評估報告",
  "Use public documents to compare keyword retrieval and one alternative on the same ten questions. Include two questions the documents cannot answer.":
    "使用公開文件，針對相同的十道題目比較關鍵字檢索和另一種方法。其中兩題應無法從文件找到答案。",
  "Save a short report with the test questions, supporting citations, results for both methods, one failure case and a reproducible setup.":
    "保留一份簡短報告，包含測試題目、支持答案的引用、兩種方法的結果、一個失敗案例，以及重現測試的方式。",
  "When did your retrieval change help or hurt, and how did you check that the answer was supported by its citations?":
    "調整檢索方法在哪些情況改善或降低了表現？你如何確認引用資料確實支持答案？",
  "Build an LLM output validation work sample": "製作 LLM 輸出驗證作品",
  "Run the same synthetic support ticket responses through JSON parsing and strict validation. Add an unseen case that would be costly to route incorrectly.":
    "用相同的虛構客服工單回覆比較 JSON 解析與嚴格驗證。新增一筆分流錯誤會造成明顯影響的案例。",
  "Save the schema, test inputs, and observed decisions. Explain one rejected payload, the fallback, and when you would hand off to a person.":
    "保存結構定義、測試輸入與判定結果。說明一筆遭拒的回覆、替代方案，以及何時交由人工處理。",
  "Which response was valid JSON but unsafe to route, and how did your validation change that decision?":
    "哪筆回覆雖然是合法 JSON，卻無法安全分流？你的驗證如何改變判定？",
  "Download Python validation starter": "下載 Python 驗證範例",
  "Install Pydantic 2 in a Python environment, then run the starter. Add one synthetic failure and explain where you would stop the workflow.":
    "在 Python 環境安裝 Pydantic 2 後執行範例。新增一筆虛構失敗案例，說明什麼時候該停下流程。",
  "Build an agent evaluation report": "製作 AI Agent 評估報告",
  "Test a small agent on ten fixed tasks with a stubbed tool. Include a timeout and an invalid tool response. Compare two versions on the same tasks.":
    "用模擬工具測試一個小型 AI Agent，設定十項固定任務，包含工具逾時和回傳無效資料兩種情況。用相同的任務比較兩個版本。",
  "Save a short report with task success, latency, tool failures, one before-and-after trace and a reproducible setup.":
    "保留一份簡短報告，記錄任務成功情況、延遲、工具失敗、一組修改前後的執行紀錄，以及重現測試的方式。",
  "Which failure did you fix first, and what evidence showed that your change helped without introducing a regression?":
    "你優先修正了哪個失敗案例？哪些證據顯示修正有效，而且原本正常的功能依然正常？",
  "Build a Data Analyst SQL report": "製作資料分析師的 SQL 作品",
  "Download SQL starter": "下載 SQL 起手範本",
  "Save the January 2026 yellow taxi Parquet file and the taxi zone CSV in the same folder. Run the starter with DuckDB to check the join and export chart data.":
    "把 2026 年 1 月的黃色計程車 Parquet 檔和區域對照 CSV 放在同一個資料夾。用 DuckDB 執行範本，驗證 JOIN 並匯出圖表用的資料。",
  "Course 4, Module 4 · Preprocessing, validation, and joins with SQL":
    "第 4 門課，第 4 單元 · SQL 前處理、驗證與資料表連接",
  "NYC Taxi and Limousine Commission trip records and zone lookup":
    "紐約市計程車暨禮車委員會的行程資料與區域對照表",
  "Use one month of public yellow taxi trips. Join pickup zone IDs to the zone lookup, compare trip counts by borough and hour, and check for both unmatched IDs and zones labeled unknown.":
    "選用一個月的公開黃色計程車行程。用上車區域 ID 連接區域對照表，依行政區和小時比較行程數，並檢查無法對應的 ID 與標示為未知的區域。",
  "Save the SQL query and one chart. In a one-page brief, name the source month, document the join check, recommend one shift to investigate and explain one limitation.":
    "保留 SQL 查詢和一張圖表。用一頁摘要標明資料月份、記錄連接驗證、建議一個值得進一步研究的班次，並說明一項限制。",
  "How did you check that the join did not inflate trip counts, and what would you verify before acting on your recommendation?":
    "你如何確認資料表連接沒有高估行程數？採納你的建議之前，還需要驗證什麼？",
  "Choose a skill to find reviewed courses, then build a sample you can discuss in an interview.":
    "選擇一項技能，瀏覽已審閱的課程，做出一個面試時可以分享的作品。",
  "LLM application engineering": "LLM 應用工程",
  "Build a document Q&A demo with citations and document where it fails.":
    "做一個附引用來源的文件問答範例，並記錄哪些問題會答錯。",
  "Retrieval and RAG": "檢索與 RAG",
  "Data and workflow automation": "資料與流程自動化",
  "Automate a recurring report with sample data and document a manual fallback.":
    "用範例資料自動產生定期報表，並記下自動流程失敗時的手動處理方式。",
  "Python practice": "Python 實作",
  "SQL practice": "SQL 實作",
  "Workflow automation": "流程自動化",
  "AI product and content": "AI 產品與內容",
  "Prototype a content workflow and compare two outputs against your quality criteria.":
    "做一個內容工作流程原型，並用自訂的品質標準比較兩份產出。",
  "AI product decisions": "AI 產品決策",
  "Content workflows": "內容工作流程",
  "Explore resources for your next role.": "為下一份工作探索學習資源。",
  "Browse reviewed resources without an account. Start from a job description, choose a topic, then keep an example of what you build.":
    "免登入瀏覽已審閱資源。從職缺描述選擇主題，再保留自己完成的實作範例。",
  "This course filter is invalid. Showing all reviewed resources.":
    "課程篩選條件無效，目前顯示所有已審閱資源。",
  "LEARN WITH A LITTLE MORE DIRECTION": "帶著方向學習",
  "Less wandering. More becoming.": "少一點徘徊，多一點成長。",
  "Connect a role you want with the skills and practice that can help you get there.":
    "把你想要的職缺，與能帶你抵達的技能和練習連結起來。",
  "A PATH, NOT AN ENDLESS PLAYLIST": "一條路徑，而不是無止盡的播放清單",
  "Start with the role.": "從職缺出發，",
  "Work back to your next step.": "回推你的下一步。",
  "Curated DeepLearning.AI resources, paired with something you can actually build.":
    "精選 DeepLearning.AI 資源，搭配你真的能動手做的練習。",
  "I'm exploring": "我正在探索",
  "For my skill gaps": "針對我的技能落差",
  "All resources": "所有資源",
  "YOUR NEXT FOCUS": "下一個重點",
  "No missing self-reported skills. Add evidence through practice.":
    "自評技能沒有缺口，透過練習加入證據吧。",
  "Why this: builds {skills}.": "推薦原因：培養{skills}。",
  "A foundation resource to explore.": "可以探索的基礎資源。",
  "Start with {skills}.": "建議先從{skills}開始。",
  "MAKE IT TANGIBLE": "動手做出成果",
  "View official course": "查看官方課程",
  Completed: "已完成",
  "Mark complete": "標記為完成",
  "No course gaps from your self-report.": "依你的自評，沒有需要補足的課程。",
  "Explore all resources or validate your skills with a scenario check.":
    "瀏覽所有資源，或透過情境檢測驗證你的技能。",
  "Browse all resources": "瀏覽所有資源",
  "Independent editorial recommendations. Not affiliated with DeepLearning.AI. Availability and pricing are set by the provider. Completion is self-reported and does not verify ability.":
    "這些是獨立的編輯推薦，與 DeepLearning.AI 無隸屬關係。課程開放狀態與價格由提供者決定；完成狀態為自行回報，不能證明能力。",
  "Catalog details checked {date}": "課程資料查核於 {date}",
  "Showing the {shown} best matches of {total}.": "顯示 {total} 項中最相符的 {shown} 項。",
} satisfies Messages;
