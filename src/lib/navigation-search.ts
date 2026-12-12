/** Additional task words, independent of the language used to render the shell. */
const aliases: Record<string, string> = {
  "/jobs/": "jobs job search openings 職缺 工作 求職 找工作 求人 仕事探し",
  "/radar/": "alerts 通知 追蹤職缺 求人アラート",
  "/resume/": "cv résumé 履歷 履歴書 職務経歴書 レジュメ",
  "/prepare/": "jd cover letter job description 求職信 應徵準備 職缺描述 応募準備 志望動機",
  "/applications/": "tracker 投遞 應徵記錄 応募管理",
  "/interviews/": "mock interview 模擬面試 面接 模擬面接",
  "/warmup/": "rehearsal 口說 暖身 面接練習 ウォームアップ",
  "/feedback/": "feedback 面試回饋 フィードバック",
  "/skills/": "skill profile 技能檔案 スキルプロフィール",
  "/projects/": "portfolio projects 作品集 專案 ポートフォリオ",
  "/courses/": "deeplearning.ai learning 課程 學習 コース 講座",
  "/learning/": "study plan 學習計畫 学習計画",
  "/account/": "sign in login privacy 登入 帳號 隱私 ログイン アカウント",
};
const normalize = (value: string) => value.normalize("NFKC").toLowerCase().trim();

export function navigationSearch(query: string) {
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  return (href: string, label: string, localized: string, keywords = "") => {
    const terms = normalize([label, localized, aliases[href], keywords].join(" "));
    return tokens.every((token) => terms.includes(token));
  };
}
