import type { Messages } from "./types";
export const warmup = {
  "This requirement link could not be matched. Use the current role and choose a requirement to practice.":
    "無法比對連結中的要求。你可以使用目前的職缺版本，再選擇要練習的要求。",
  "Opens in a new tab": "在新分頁開啟",
  "Learn for this requirement": "針對這項要求補強",
  "These topics come from the published requirement, not an assessment of your ability. Explore reviewed resources in a new tab while keeping this answer open.":
    "這些主題來自公開職缺要求，並非對你能力的評估。在新分頁探索經審閱的資源，繼續保留目前的回答。",
  "Explore {skill} courses": "探索「{skill}」課程",
  "This requirement has no mapped skill topics. Browse the catalog to choose your own.":
    "這項要求尚未對應技能主題，請瀏覽課程目錄自行選擇。",
  "Browse all reviewed resources": "瀏覽所有經審閱的資源",
  "After learning, build one small example. Record what you did, an observable result and a limitation, then use that evidence to improve this answer.":
    "學習後，做一個小型實作。記下你的行動、可觀察的結果與一項限制，再用這些證據改善目前的回答。",
  "Minimum experience (years)": "最低年資（年）",
  "Loading public role context…": "正在載入公開職缺背景…",
  "The linked public role is unavailable. Your answers and current practice context are unchanged.":
    "無法載入連結的公開職缺。你的回答與目前練習背景維持原樣。",
  "A role to practice for": "以職缺為目標練習",
  "Using a role keeps your current answers. Review their relevance when changing the role or requirement.":
    "套用職缺會保留目前回答。更換職缺或要求時，請重新確認回答是否切題。",
  "Use this role for practice": "以這份職缺練習",
  "Keep general practice": "維持一般練習",
  "Role practice context": "職缺練習背景",
  "Published requirements are practice context, not an eligibility assessment. These prompts are independently authored, not employer questions.":
    "公開要求只作為練習背景，不代表資格評估。這些練習題為獨立編寫，並非雇主提供的題目。",
  "RoleFoundry version: {version}": "RoleFoundry 版本：{version}",
  "View published role details": "查看公開職缺詳情",
  "Focus on one published requirement": "選一項公開要求作為練習重點",
  "No requirement selected": "尚未選擇要求",
  "Relate your example to the selected requirement. Explain what your evidence supports and what you still need to learn.":
    "將自己的例子連結到所選要求，說明證據能支持哪些部分，以及還需要學習什麼。",
  "Your answers stay unchanged when you change this context. Review them before downloading.":
    "變更背景不會修改你的回答，下載前請重新檢查。",
  "Remove role context": "移除職缺背景",
  "Practice for this role": "為這份職缺練習",

  "Practice without an account": "免登入，先練習",
  "A local written rehearsal with self-review and download. No account or AI request is needed.":
    "在此頁面練習文字回答、自我檢查並下載，不需帳號，也不會呼叫 AI。",
  "Open interview warm-up": "開始面試暖身",

  "Not recorded": "尚未記錄",
  "Interview warm-up": "面試暖身",
  "PRACTICE BEFORE YOU APPLY": "申請前，先練習",
  "Turn one experience into a clearer interview answer. No account required.":
    "把一段經驗整理成更清楚的面試回答，不需登入。",
  "Answers stay in this open page and are not sent to AI or saved automatically. Download before reloading or leaving. Avoid confidential details.":
    "回答只保留在目前開啟的頁面，不會傳給 AI 或自動儲存。重新整理或離開前請先下載，並避免填入機密資訊。",
  "Choose a practice question": "選擇練習題目",
  "These are original practice prompts, not questions supplied by an employer. Switching questions keeps each draft until you leave this page.":
    "這些是原創練習題，並非雇主提供的題目。切換題目會保留各題草稿，直到離開頁面。",
  "Describe a project where your own contribution changed the outcome. What did you do, and what evidence supports the result?":
    "描述一個因你的貢獻而改變結果的專案。你做了什麼？有哪些證據支持這個結果？",
  "Explain a technical trade-off you made. Which alternatives did you consider, what constraints mattered, and how did you check the decision?":
    "說明你做過的一項技術取捨。考慮過哪些替代方案？關鍵限制是什麼？如何驗證決策？",
  "Describe a setback in your work. How did you diagnose it, what did you change, and what would you do differently now?":
    "描述工作中遇過的挫折。你如何找出問題、做了哪些調整？現在會如何改進？",
  "Context and constraints": "背景與限制",
  "What was the goal, your role and the constraint that mattered?":
    "目標、你的角色，以及重要限制分別是什麼？",
  "Your own actions and reasoning": "你採取的行動與理由",
  "Separate your contribution from the team's work. Explain why you chose this approach.":
    "區分個人貢獻與團隊成果，說明為什麼選擇這個做法。",
  "Outcome and supporting evidence": "結果與支持證據",
  "Use only results you can explain. If a number is unavailable, describe an observable outcome or what remains unknown.":
    "只寫能說明的成果。沒有數字時，描述可觀察的結果，或清楚註明仍未知的部分。",
  "One improvement for the next attempt": "下次練習要改進的一件事",
  "Name a specific detail to clarify, evidence to collect or explanation to rehearse.":
    "寫下一項要釐清的細節、要補上的證據，或需要重新練習的說明。",
  "Your self-review": "你的自我檢查",
  "Self-review only. This is not an AI assessment, employer feedback or proof of skill.":
    "這是自我檢查，並非 AI 評估、雇主回饋或技能證明。",
  "Check each point yourself": "逐項自行確認",
  "I explained my own contribution clearly.": "我清楚說明了自己的貢獻。",
  "I connected my decision to a real constraint or alternative.":
    "我說明了決策與實際限制或替代方案的關聯。",
  "I can support the outcome without inventing facts or numbers.":
    "我能支持這個結果，沒有編造事實或數字。",
  "I chose a concrete improvement for my next attempt.": "我選定了下次練習的具體改善事項。",
  "Download this practice": "下載這次練習",
  "Clear this answer": "清除這題回答",
  "Confirm clearing this answer": "確認清除這題回答",
  "Clear the answer and self-review for this question? Other questions are kept.":
    "要清除這題的回答與自我檢查嗎？其他題目會保留。",
  "Confirm clear": "確認清除",
  "Keep this answer": "保留這題回答",
  "Continue your preparation": "繼續準備",
  "AI mock interview · sign in required": "AI 模擬面試・需登入",
  "Record real interview feedback · sign in required": "記錄實際面試回饋・需登入",
  "Practice an answer from your own experience and download your next improvement. No account required.":
    "用自己的經驗練習回答，下載待改善事項，不需登入。",
} satisfies Messages;
