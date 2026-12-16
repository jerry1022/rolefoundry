import type { Messages } from "./types";

export const courseTrails = {
  "The citation is right. Why is the answer wrong?": "引文是對的。為什麼答案是錯的？",
  "A RAG assistant quotes the right page and still names the wrong refund window. Study the official lesson, then decide which step failed.":
    "RAG 助理引用了正確頁面，退貨天數卻答錯。先到官方課程看這一課，再判斷是哪一步出錯。",
  "After the lesson, trace one unsupported claim from retrieval to the final answer.":
    "上完這一課，你應該能從檢索追到最終回答，指出一個沒有依據的說法。",
  "Five examples pass. Is the prompt ready?": "五個例子都過了。提示詞可以上線了嗎？",
  "A revised prompt works on the demo set. Study how to iterate, then pick a test that can show a regression.":
    "改過的提示詞在示範資料上全對。先學怎麼迭代，再選一個能抓出退步的測試。",
  "After the lesson, explain why repeating the same five examples is not enough evidence.":
    "上完這一課，你應該能說明為什麼把同樣五題再跑一次，還不足以當證據。",
  "Throughput doubled. Would you ship?": "吞吐量翻倍了。你會讓它上線嗎？",
  "Tokens per second went up, and people wait longer for the first token. Study the benchmarking lesson, then defend the release with two metrics.":
    "每秒產出的 token 變多，使用者卻等更久才看到第一個 token。先學怎麼做基準測試，再用兩個指標決定要不要上線。",
  "After the lesson, name which number improved and which limit the release still missed.":
    "上完這一課，你應該能說出哪個數字變好，以及上線門檻還差在哪裡。",
  "The agent finished. Did it do the right work?": "Agent 做完了。它做的是對的事嗎？",
  "A tool trace can look complete and still miss the task. Study how to structure an evaluation, then find the first wrong step.":
    "工具執行紀錄看起來很完整，任務卻可能已經走錯。先學怎麼把評估結構化，再自己找出第一個錯誤步驟。",
  "After the lesson, point to the first failed step instead of judging only the final message.":
    "上完這一課，你應該能指出第一個失敗的步驟，而不是只看最後那則訊息。",
  "The query returned rows. Are they the right rows?": "查詢有回傳資料。那些列是對的嗎？",
  "A join can double-count customers and still look tidy. Study the database-agent lesson, then catch the duplicate rows.":
    "JOIN 可能把顧客算成兩倍，結果看起來卻很整齊。先上資料庫 Agent 的課，再抓出重複的列。",
  "After the lesson, explain which key failed to match and what the count should have been.":
    "上完這一課，你應該能說明哪個鍵沒有對上，以及人數本來應該是多少。",
  "Three bugs are fixed. What got worse?": "三個 bug 修好了。哪裡變差了？",
  "A change looks better on the cases you watched. Study model-graded evals, then check for a regression you did not expect.":
    "你盯著的案例變好了，其他案例可能退步。先學模型評分的評估，再檢查一個你沒預期到的退步。",
  "After the lesson, name one case that got worse and how you would catch the next one.":
    "上完這一課，你應該能舉出一個變差的案例，以及下次要怎麼抓住它。",
  "Study trail": "學習路線",
  "Try the one-minute question": "試試一分鐘的題目",
  "What you can say afterward": "上完課可以怎麼說",
  "Watch the {minutes}-minute lesson": "看 {minutes} 分鐘的官方單元",
  "Come back after the lesson and try the question. No account, and the answer stays in this browser.":
    "上完課再回到這一頁作答。不用註冊，答案只留在這個瀏覽器。",
  "RoleFoundry is independent. DeepLearning.AI hosts the lesson. The question on this page is original.":
    "RoleFoundry 與 DeepLearning.AI 各自獨立。課程在 DeepLearning.AI，這一頁的題目是 RoleFoundry 原創。",
  "Send the course link to open DeepLearning.AI directly. Send this page so someone can study there and practice here.":
    "傳課程連結會直接打開 DeepLearning.AI。傳這一頁，對方可以先去那裡上課，再回來這裡練習。",
  "Copy the official course link": "複製官方課程連結",
  "Invite someone to study": "邀人一起學",
  "Official course link copied. It opens on DeepLearning.AI.":
    "已複製官方課程連結。開啟後會到 DeepLearning.AI。",
  "Invitation copied. It includes this public page only.": "已複製邀請。裡面只有這個公開頁面。",
  "Copy this official course link": "複製這則官方課程連結",
  "Copy this study invitation": "複製這則學習邀請",
  "Back to study trails": "回到所有學習路線",
  "Study the lesson on DeepLearning.AI, then try the question on RoleFoundry.":
    "先到 DeepLearning.AI 上這一課，再來 RoleFoundry 試題。",
  "Page language": "頁面語言",
  "Other study trails": "其他學習路線",
  "Open the study trail": "看這門課的學習路線",
  "Start from the lesson instead": "想先從課程開始？",
  "Pick a DeepLearning.AI lesson, study it there, then practice the decision here.":
    "選一堂 DeepLearning.AI 的課，到官方網站學習，再回到這裡練習怎麼做決定。",
} satisfies Messages;
