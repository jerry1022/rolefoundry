import type { Messages } from "./types";

/** Role discovery, job cards/details and the career path browser. */
export const catalog = {
  "Required skill": "必備技能",
  "Any required skill": "不限必備技能",
  "Find roles requiring {skill}": "查看需要 {skill} 的職缺",
  "Required skill search is temporarily unavailable.": "目前暫時無法依必備技能搜尋。",
  "Recently verified roles requiring the selected skill": "近期已驗證且需要這項技能的職缺",
  "This search link is invalid. Showing all published roles.":
    "搜尋連結無效，目前顯示所有已刊登職缺。",
  "Your search link contains public filters, not saved roles or private matching results.":
    "搜尋連結僅包含公開篩選條件，不含私人收藏或個人匹配結果。",
  "Role comparison cards": "職缺比較卡片",
  "Swipe or scroll horizontally to compare roles.": "左右滑動或水平捲動，比較不同職缺。",
  "Not stated by the source": "來源未提供",
  "Role comparison selection": "職缺比較選擇",
  "Choose two or three published roles": "選擇兩到三份已刊登職缺",
  "Compare source facts before choosing where to spend your preparation time.":
    "先比較來源條件，再決定把準備時間投入哪份申請。",
  "{n} of 3 roles selected": "已選擇 {n} 份，最多 3 份",
  "Remove {title} from comparison": "從比較中移除 {title}",
  "Compare selected roles": "比較已選職缺",
  "Compare {title}": "比較 {title}",
  "Add to comparison": "加入比較",
  "Compare before you apply.": "比較之後，再決定投遞。",
  "Review source facts side by side. Missing details stay unknown; this is not an eligibility assessment or a ranking.":
    "並排核對來源資訊，未提供的條件仍標示未知；這不是資格評估或排名。",
  "Back to published roles": "返回已刊登職缺",
  "Compare salary only in the same currency and pay period. Remote does not establish worldwide eligibility or work authorization.":
    "薪資僅適合在相同幣別與計薪期間下比較。遠端不代表全球皆可應徵，也不代表具備工作許可。",
  "Return to the catalog and select roles to compare. No account is needed.":
    "返回職缺列表，選擇想比較的工作，不需要帳號。",
  "Selected role {n}": "已選職缺 {n}",
  "This role is no longer publicly available.": "這份職缺目前未公開。",
  "This role could not load. Please try again.": "無法載入這份職缺，請再試一次。",
  "Check this role again": "再次查看這份職缺",
  "Minimum experience": "最低年資",
  "{n} years": "{n} 年",
  "Mandatory requirements": "必要條件",
  "Preferred requirements": "加分條件",
  "Showing {shown} of {total}; open the full role for every requirement.":
    "顯示 {total} 項中的 {shown} 項；完整條件請開啟職缺詳情。",
  Sources: "資訊來源",
  "POSSIBILITY LOOKS GOOD ON YOU": "可能性很適合你",
  "Find your kind of next.": "找到屬於你的下一步。",
  "Explore AI roles at the intersection of what you know and where you want to go.":
    "在你已具備的能力與想前往的方向之間，探索 AI 職缺。",
  "Explore the demo.": "探索示範內容。",
  "All employers, openings and salaries are fictional. Your saved roles stay in this browser.":
    "所有雇主、職缺與薪資皆為虛構；你收藏的職缺只會保存在這個瀏覽器中。",
  "Search jobs": "搜尋職缺",
  "Role, company, or a skill you're curious about": "職稱、公司，或你感興趣的技能",
  "Clear search": "清除搜尋",
  "Career track": "職涯方向",
  "All tracks": "所有方向",
  Workplace: "工作型態",
  "Saved only": "只看已收藏",
  Reset: "重設",
  "possibilities to explore": "個可探索的機會",
  "Sorted by skill overlap": "依技能重疊度排序",
  "No roles in this corner yet.": "這裡暫時還沒有職缺。",
  "No sample roles match this specialization and your current filters. Its career guide stays available above; try All specializations or reset your filters.":
    "沒有符合這個專業方向與目前篩選條件的範例職缺。上方仍可查看職涯指南；可改選「所有專業方向」或重設篩選。",
  "Try another keyword, workplace, or career track.": "試試其他關鍵字、工作型態或職涯方向。",
  "ILLUSTRATIVE OPENING": "示意職缺",
  "What you would work on": "你會負責的工作",
  "Your starting point": "你的起點",
  "{n}% skill overlap": "技能重疊 {n}%",
  "Based on your self-reported skills, not hiring probability.":
    "依據你自評的技能計算，並非錄取機率。",
  "Explore {skills} next.": "接下來可以探索{skills}。",
  "Add scenario evidence to strengthen your profile.": "加入情境檢測證據，讓你的檔案更有說服力。",
  "In your tracker": "已在追蹤清單",
  "Add to tracker": "加入追蹤",
  "Find learning resources": "尋找學習資源",
  "This company, opening and salary are sample data. No application is sent. Live job sources are part of the production roadmap.":
    "此公司、職缺與薪資皆為範例資料，不會送出任何應徵。即時職缺來源列在正式版的開發藍圖中。",
  "{n}% overlap": "重疊 {n}%",
  "Unsave {title}": "取消收藏 {title}",
  "Save {title}": "收藏 {title}",
  "Explore AI career paths": "探索 AI 職涯路徑",
  "The original nine career directions, plus design & content. Choose one to see its guide and roles.":
    "最初的九個職涯方向，再加上設計與內容。選擇一個以查看它的指南與職缺。",
  "All specializations": "所有專業方向",
  "AI career specializations": "AI 職涯專業方向",
  "{n} sample role": "{n} 個範例職缺",
  "{n} sample roles": "{n} 個範例職缺",
  "{n} published role": "{n} 個已發布職缺",
  "{n} published roles": "{n} 個已發布職缺",
  "CAREER PATH GUIDE": "職涯路徑指南",
  "Browse the course catalog": "瀏覽課程目錄",
  "Learning sequence": "學習順序",
  "Evidence to build": "可累積的證據",
  "A project to explore": "可嘗試的專案",
  "A starting framework from the career playbook. Actual job requirements and learning time vary; course completion alone does not verify ability.":
    "這是取自職涯手冊的入門架構。實際職缺要求與學習時間因人而異；僅完成課程並不能證明能力。",
  "Reviewed translation of the published listing · {date}": "已發布職缺的審查翻譯 · {date}",
} satisfies Messages;
