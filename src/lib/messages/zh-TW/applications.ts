import type { Messages } from "./types";

/** Manual application tracker (local demo). */
export const applications = {
  "Rehearse from the saved role": "用已儲存的職缺做面試暖身",
  "Mock interview from the saved role": "用已儲存的職缺做模擬面試",
  "Practice from a saved role": "用已儲存的職缺練習",
  "This uses the title and employer from your saved application. Practice with examples you can explain.": "這裡使用你已儲存的職稱和雇主名稱。練習時請使用你能說明的實例。",
  "This follow-up is unavailable. Review the current tasks for this application.":
    "這筆跟進已無法開啟。請查看這份申請目前的任務。",
  "ONE PLACE FOR YOUR NEXT MOVES": "集中管理你的下一步",
  "Keep your possibilities moving.": "讓你的機會持續前進。",
  "A simple, manual tracker. Visiting a job link never counts as an application.":
    "簡單的手動追蹤工具。開啟職缺連結不會被視為已應徵。",
  "Track a role": "追蹤職缺",
  "roles in your pipeline": "個職缺在你的清單中",
  "Small follow-ups make a difference.": "小小的後續追蹤也能帶來改變。",
  "Add a note about your next step.": "為你的下一步加個備註吧。",
  "Remove {title} from tracker": "從追蹤清單移除 {title}",
  "Stage for {title}": "{title} 的階段",
  "Note for {title}": "{title} 的備註",
  "Next step or a note…": "下一步或備註…",
  "Sample role · manual status": "範例職缺 · 手動狀態",
  "Room for your next move.": "為你的下一步保留空間。",
  "Track a sample role": "追蹤範例職缺",
  "Keep a possibility in view.": "把機會留在視線內。",
  "Add a sample role to your local tracker. This does not send an application.":
    "將範例職缺加入本機追蹤清單，這不會送出任何應徵。",
  "A personal job-search follow-up, not an employer meeting invitation.":
    "個人的求職追蹤提醒，並非雇主的會議邀請。",
  "Download an open reminder to import into your calendar. The file includes its title, company and due time; later edits do not sync.":
    "下載未完成的提醒並匯入行事曆。檔案包含提醒標題、公司與到期時間；之後的修改不會同步。",
  "Download calendar reminder": "下載行事曆提醒",
  "Recruiter message draft": "招募聯絡訊息草稿",
  Role: "職缺",
  "Application cycle": "申請輪次",
  "Date added (UTC)": "加入時間（UTC）",
  "Next follow-up time (UTC)": "下一項待辦時間（UTC）",
  "Download tracked roles (CSV)": "下載追蹤職缺（CSV）",
  "Preparing application CSV…": "正在準備求職追蹤 CSV…",
  "The CSV includes all matches for your applied filters, with stages and next follow-ups. Private notes and links are omitted.":
    "CSV 包含符合目前篩選的所有職缺、申請階段及下一項待辦。私人筆記和連結保留在追蹤器內。",
  "The tracker changed during the export. Try downloading again.":
    "匯出期間追蹤器有變更，請重新下載。",
  "The application CSV could not be downloaded. Try again.":
    "求職追蹤 CSV 下載失敗，請再試一次。",
  "Create an editable inquiry or follow-up from the saved role and your reported stage. Notes and resume content are excluded. Copy or download before reloading or switching records; drafts are not saved automatically.":
    "依已儲存的職缺與你回報的階段，建立可編輯的詢問或跟進訊息。私人筆記與履歷內容不會帶入；重新整理或切換紀錄前，請先複製或下載；草稿不會自動儲存。",
  "Message language": "訊息語言",
  "Message purpose": "訊息用途",
  "Ask about next steps": "詢問後續安排",
  "Confirm the interview time": "確認面試時間",
  "Ask to reschedule the interview": "請求調整面試時間",
  "Interview time and time zone": "面試時間與時區",
  "Available times and time zone": "可配合的時段與時區",
  "Thank them after the interview": "面試後致謝",
  "Include the saved work sample link": "附上已儲存的作品連結",
  "The saved work sample link changed. Review the link in your draft before sending.":
    "已儲存的作品連結已變更。送出前請核對草稿中的連結。",
  "Creating a new draft replaces the edited subject and message below.":
    "建立新草稿會替換下方已編輯的主旨與訊息。",
  "Discard your edits to this recruiter message?": "要捨棄招募訊息中未儲存的修改嗎？",
  "Replace message draft": "替換訊息草稿",
  "Create message draft": "建立訊息草稿",
  "New message drafts are available for preparation, applied and interview stages.":
    "準備中、已投遞與面試中階段可建立新訊息草稿。",
  "The reported application stage changed. Review this message before using it; your edits were retained.":
    "回報的申請階段已變更，使用前請重新核對訊息；你的編輯已保留。",
  "Verify the names, facts and recipient before using this draft.":
    "使用草稿前，請核對姓名、事實與收件對象。",
  "Message subject": "訊息主旨",
  "Recruiter message": "招募聯絡訊息",
  "Replace the name placeholder in the message before using it.":
    "使用前，請替換訊息中的姓名佔位文字。",
  "Copy message": "複製訊息",
  "Download message draft": "下載訊息草稿",
  "Clear message draft": "清除訊息草稿",
  "Message copied. Review the recipient and text before sending it yourself.":
    "已複製訊息。自行送出前，請核對收件對象與文字。",
  "Could not copy. Select the message text and copy it manually.":
    "無法複製。請選取訊息文字後手動複製。",
  "Track a role from elsewhere": "追蹤站外職缺",
  "Privately record a role from a company website, referral or another job board. This creates preparation only. The listing and link are not independently checked or published to the catalog.":
    "私人記錄公司官網、人脈推薦或其他求職網站的職缺。新增後僅為準備中；職缺與連結未經獨立查核，也不會發布到公開目錄。",
  "Review the role details from this link before saving.": "請先確認連結帶入的職缺資料，再儲存。",
  "Enter a role title, company and an optional valid HTTPS link without embedded credentials.":
    "請填寫職稱與公司；選填連結須為有效的 HTTPS 網址，且不得包含帳號密碼。",
  "External role title": "站外職缺職稱",
  "External company": "站外職缺公司",
  "External role link (optional)": "站外職缺連結（選填）",
  "Save private external role": "儲存私人站外職缺",
  "Private external target, entered by you. Availability has not been checked.":
    "你自行輸入的私人站外職缺，目前是否仍開放尚未查核。",
  "Open your provided link ↗": "開啟你提供的連結 ↗",
} satisfies Messages;
