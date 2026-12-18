import type { Messages } from "../zh-TW/types";
export const rolePractice = {
  "Find jobs for this topic and see what to practice next": "関連する求人と次の練習問題を探す",
  "Sources were checked in the past 7 days. Matches use topic terms only. Your answers and score stay here.": "過去7日間に掲載元を確認した求人です。照合にはテーマの用語だけを使い、回答と点数はこのページに残ります。",
  "One practiced topic per job": "練習済みのテーマが1つ該当する求人",
  "Two or more practiced topics in separate requirements": "異なる要件で練習済みのテーマが2つ以上該当する求人",
  "No job here matches two practiced topics. These jobs mention one. Look for another requirement to practice next.": "2つのテーマに該当する求人がないため、1つに該当する求人を表示しています。他の要件から次の問題を選べます。",
  "No recent requirement in this sample mentions a practiced topic. Try your own keyword in the search below.": "今回確認した求人には練習したテーマの記載がありません。下の検索欄にキーワードを入力してみてください。",
  "Another requirement in this job": "この求人の別の要件",
  "Pin this requirement and try {topic}": "この要件を固定して「{topic}」を練習する",
  "Keep my pinned notes and try {topic}": "固定済みのメモを残して「{topic}」を練習する",
  "Find jobs that use several topics I practiced": "練習した複数のテーマに関連する求人を探す",
  "Show more matching jobs": "該当する求人をもっと見る",
  "Apply the same skill to a new scenario": "別の事例で同じスキルを試す",
  "Choose a topic to revisit": "復習するテーマを選ぶ",
  "Topics you missed come first. Your latest choice here is separate from your original score.": "初回に間違えたテーマを先に表示します。ここでの最新の選択は元のスコアに影響しません。",
  "New scenario · latest choice": "新しい事例での最後の選択",
  "Practice with DeepLearning.AI": "DeepLearning.AI の講座で練習",
  "See how a mock interview report reviews a written answer. This example opens separately and receives none of your responses.": "模擬面接レポートによる記述回答の講評を確認できます。別のタブで開き、あなたの回答は送信されません。",
  "New scenario": "新しい事例",
  "This choice fits the new facts.": "この選択は新しい事例の事実と一致します。",
  "Recheck the evidence in the new scenario.": "新しい事例の根拠をもう一度確認しましょう。",
  "A batch contains 60 IDs. A retry brings 12 rows, including 9 IDs already stored and 3 distinct new IDs. How many IDs should remain after deduplication?": "保存済みの ID は 60 種類です。再試行で届いた 12 行のうち 9 件は既存の ID、3 件は互いに異なる新しい ID です。重複を除くと ID は何種類になりますか？",
  "63 distinct IDs": "63 種類",
  "72 distinct IDs": "72 種類",
  "Only three IDs are new. Count distinct IDs after the retry and compare the result with 60 + 3.": "新しい ID は 3 種類だけです。再試行後の一意な ID 数が 60 + 3 と一致するか確認します。",
  "You need one row per order. A $40 order has two shipment records. After joining, the report sums it as $80. Which change preserves the order total?": "注文ごとに 1 行の集計が必要です。40 ドルの注文に発送記録が 2 件あり、結合後の集計が 80 ドルになりました。どの修正で正しい金額を保てますか？",
  "Divide every order total by two": "すべての注文金額を 2 で割る",
  "Group shipments by order before joining": "注文ごとに発送記録をまとめてから結合する",
  "Shipment counts vary. A single shipment summary per order prevents repeating its price. Verify the total against the orders table.": "発送回数は注文によって違います。注文単位にまとめると金額の重複を防げます。注文テーブルの合計と照合しましょう。",
  "A queue starts with 90 tasks. Every minute 40 arrive and 55 finish. At constant rates, how long until the queue clears?": "待ちタスクが 90 件あります。毎分 40 件増え、55 件完了します。このペースで待ち行列が空になるまで何分かかりますか？",
  "6 minutes": "6 分",
  "Less than 2 minutes": "2 分未満",
  "The queue shrinks by 15 tasks per minute. Divide 90 by 15 and check that the arrival rate stays stable.": "毎分の純減は 15 件です。90 を 15 で割り、到着ペースが安定しているか確認します。",
  "You sampled 20 unflagged requests and found two missed violations. Your teammate calls this a 10% miss rate across all requests. What can you report?": "未検知のリクエスト 20 件を抽出すると、違反が 2 件ありました。同僚は全件の見逃し率が 10% だと言います。どこまで報告できますか？",
  "Exactly 10% of all requests were missed": "全件のちょうど 10% が見逃された",
  "Two misses in the 20 reviewed requests": "調べた 20 件中に見逃しが 2 件あった",
  "The sample excludes flagged requests. State the group and sample size before discussing a wider estimate.": "検知済みのリクエストは抽出対象外です。全体を推定する前に対象と標本数を明示します。",
  "Last week 6 of 60 tickets reopened. This week 8 of 160 reopened. What happened to the reopen rate?": "先週の再オープンは 60 件中 6 件、今週は 160 件中 8 件でした。再オープン率はどう変わりましたか？",
  "It rose because two more tickets reopened": "2 件増えたので上昇した",
  "It fell from 10% to 5%": "10% から 5% に下がった",
  "Divide by each week’s ticket count. The rate fell by five percentage points even though the count rose.": "それぞれの週の総件数で割ります。件数は増えても、率は 5 ポイント下がりました。",
  "A handbook has expired and its replacement is awaiting approval. Only current approved rules may be quoted. How should the assistant respond?": "手引きは失効し、新版は承認待ちです。有効な承認済み規則だけを引用できます。アシスタントはどう答えるべきですか？",
  "Flag the missing authority and request a review": "有効な根拠がないことを伝えて確認を依頼する",
  "Quote the expired handbook until the draft is approved": "新版の承認までは失効した手引きを引用する",
  "Neither source meets both conditions. Record the missing approval or effective date and ask the policy owner.": "どちらの資料も二つの条件を満たしません。未承認か期限切れかを記録し、規則の担当者に確認します。",
  "Everyone finds Undo. In 4 of 10 trials it restores the text but loses the original image. What should you investigate first?": "全員が「元に戻す」を見つけました。10 回中 4 回、文章は戻りましたが元の画像が消えました。まず何を調べますか？",
  "Whether the saved state includes the image": "保存した状態に画像が含まれているか",
  "Whether the button needs a brighter color": "ボタンの色をもっと目立たせるべきか",
  "The failure occurs after activation. Compare the image reference before the edit and after restoring.": "問題は操作後に起きています。編集前と復元後の画像参照を比較します。",
  "A launch requires captions in every export. The preview shows captions, but the downloaded vertical video has none. Which check decides readiness?": "公開する全形式で字幕が必須です。プレビューでは字幕が出ますが、書き出した縦型動画にはありません。何を基準に公開を判断しますか？",
  "Review the editor preview again": "編集画面のプレビューをもう一度確認する",
  "Play each exported file on its target device": "各出力ファイルを対象端末で再生する",
  "Viewers receive the exports. Fix the vertical version and verify captions on the delivered files.": "視聴者が見るのは出力ファイルです。縦型版を修正し、納品する各ファイルの字幕を確認します。",
  "Everyone saw version A first and B second. More people preferred A. How would you test whether order affected the result?": "全員が A、B の順で見て、A を好む人が多くなりました。順番の影響をどう調べますか？",
  "Randomly assign viewers to A–B or B–A": "A→B と B→A に無作為に振り分ける",
  "Repeat the same order with more viewers": "人数を増やして同じ順番で見せる",
  "Vary the order while keeping the versions and question fixed. Compare preferences across the two groups.": "内容と質問を同じにして順番を変え、二つのグループの好みを比較します。",
  "Challenge a friend with this question": "この問題を友達に出す",
  "Only the scenario, both options and a link are included. Your answers and report stay private.": "共有するのは問題文、二つの選択肢、リンクだけです。回答やレポートは共有されません。",
  "Challenge preview": "共有内容のプレビュー",
  "Share challenge": "問題を共有",
  "Copy question and choices": "問題と選択肢をコピー",
  "Question and choices copied.": "問題と選択肢をコピーしました。",
  "Select and copy the challenge preview above.": "上のプレビューを選択してコピーしてください。",
  "9 interview questions for AI careers": "AI 職種の面接練習 9 問",
  "Practice data engineering, AI operations and design interviews. Answer one question, then open your report to find related jobs and DeepLearning.AI courses.":
    "データエンジニアリング、AI 運用、デザインの面接練習です。1問答えると解説が表示され、振り返りから関連する求人や DeepLearning.AI の講座を探せます。",
  "Try 9 interview questions and get a practice report":
    "面接 9 問に挑戦して復習レポートを受け取る",
  "Practice with an employer example": "求人例で面接を練習",
  "AI interviews": "AI 面接練習",
  "Data engineering interviews": "データエンジニア面接",
  "AI operations interviews": "AI 運用の面接",
  "AI design interviews": "AI デザインの面接",
  "Choose a practice track": "練習する職種を選ぶ",
  "Choose an interview scenario": "面接の場面を選ぶ",
  "These questions were written by RoleFoundry and are independent of the employers.":
    "設問は職務を参考に RoleFoundry が作成したもので、企業が提供した面接問題ではありません。",
  "Explain your first step": "判断の理由を書く",
  "What would you do first, and why?": "最初に何をしますか。なぜですか。",
  "Reveal a follow-up question": "追加質問を見る",
  "How would you respond?": "追加質問にどう答えますか。",
  "Check your answer against this example": "考え方の例と照らし合わせる",
  "I explained my first step and why it matters.": "最初の一手とその理由を説明した。",
  "I named a way to verify the result.": "結果を確かめる方法を挙げた。",
  "I addressed the change in the follow-up.": "追加質問で変わった条件に対応した。",
  "Add one decision and the reason behind it.": "具体的な判断とその理由を一つ加えましょう。",
  "Add a metric or observation that would change your mind.":
    "判断を見直すきっかけになる数値や観察結果を加えましょう。",
  "Explain what changes under the new constraint.":
    "新しい制約によって何を変えるか説明しましょう。",
  "Try the same decision with the sample data, then compare your results.":
    "サンプルデータでも判断し、結果を比べてみましょう。",
  "Your next revision": "次に見直す点",
  "These notes stay on this page. Changing the question or language keeps a separate draft. Download before leaving.":
    "下書きは問題と言語ごとにこのページ内だけに残ります。移動前に保存してください。",
  "Download this answer and review": "この回答と振り返りを保存",
  "Copy question link only": "問題のリンクだけをコピー",
  "Question link copied without your answers.": "回答を含まない問題のリンクをコピーしました。",
  "Select and copy this question link": "この問題のリンクを選択してコピー",
  "Open the sample project": "サンプル演習を開く",
  "Check the external source": "掲載元を確認",
  "Links checked on 13 December 2026. Check the employer’s page for current availability and eligibility.":
    "リンクは 2026 年 12 月 13 日に確認しました。最新の募集状況と応募条件は企業のページでご確認ください。",
  "Read the employer’s page": "企業の掲載ページを見る",
  "Review a tracking draft": "応募管理の下書きを確認",
  "Only the company, job title and source link go into the draft. Review it before saving.":
    "下書きには企業名、職種名、掲載元リンクだけを入力します。確認してから保存してください。",
  "Search this career path": "この職種の求人を探す",
  "Opens separately": "新しいタブで開く",
  "Answer review checklist": "回答の振り返りリスト",
  "My first answer": "最初の回答",
  "My follow-up answer": "追加質問への回答",
  "Interview practice notes": "面接練習メモ",
  "Late data": "遅れて届くデータ",
  "An event arrives a day late. How would you update yesterday’s recommendation features without counting it twice?":
    "イベントが一日遅れで届きました。重複計上せずに昨日の推薦用の特徴量を更新するにはどうしますか？",
  "The same batch is delivered again. What should stay unchanged?":
    "同じバッチが再送されました。変わってはいけない結果は何ですか？",
  "Name a stable event key. Compare the unique event count and feature values before and after a second replay.":
    "イベントを一意に識別するキーを挙げ、再実行の前後で一意なイベント数と特徴量の値を比べます。",
  "Two totals": "集計値のずれ",
  "Two dashboards report different numbers of active policies. Where do you start?":
    "二つの画面で有効な保険契約の件数が違います。どこから調べますか？",
  "Both teams use the same definition. How would you isolate the first difference?":
    "両チームの定義は同じです。最初に差が出た箇所をどう特定しますか？",
  "Align the cutoff time and status rules. Trace a mismatched policy ID through each join and check for duplicate keys.":
    "集計時点と状態の定義をそろえ、差が出た契約 ID を結合ごとに追ってキーの重複を調べます。",
  "Traffic spike": "処理量の急増",
  "Event traffic rises tenfold. How would you find the bottleneck and check for missing records?":
    "イベント数が十倍になりました。処理の詰まりやレコードの欠落をどう調べますか？",
  "You can increase capacity at only one stage. What evidence guides that choice?":
    "一か所しか増強できません。どのデータを根拠に決めますか？",
  "Compare backlog growth at each stage. Reconcile input and output by time window, accounting for retries.":
    "各工程の処理待ち件数の増え方を比較し、再試行による重複を考慮して時間帯別の入出力を照合します。",
  "Human review": "人による確認",
  "A model flags fewer harmless cases but misses more real issues. Which cases would you send to a reviewer?":
    "誤検知は減りましたが、見逃しが増えました。どのケースを人の確認に回しますか？",
  "You have only 20 reviews per day. How will you detect new types of misses?":
    "一日に確認できるのは 20 件です。新しい見逃しパターンをどう発見しますか？",
  "Reserve part of the review budget for random samples. Compare miss rates by impact before changing the threshold.":
    "一部を無作為抽出に割り当て、影響の大きさ別に見逃し率を比べてから閾値を見直します。",
  "Support tickets": "繰り返される問い合わせ",
  "The same support question arrives every day. Which steps could an agent handle, and when should a person take over?":
    "毎日同じ問い合わせが届きます。どこを AI エージェントに任せ、どこで人に引き継ぎますか？",
  "The same person reopens the ticket tomorrow. What did your success measure miss?":
    "翌日、同じ人が問い合わせを再開しました。成功指標に何が足りませんでしたか？",
  "Separate routine guidance from changes requiring approval. Track reopened tickets as well as time saved.":
    "定型案内と承認が必要な変更を分け、削減時間と再問い合わせ率の両方を確認します。",
  "Conflicting sources": "矛盾する文書",
  "Two internal guides disagree. What should an assistant show the employee, and who resolves the conflict?":
    "二つの社内手順書が矛盾しています。アシスタントは社員に何を示し、誰に判断を求めますか？",
  "The newer document is still a draft. How would that change your answer?":
    "新しい文書はまだ下書きです。回答をどう変えますか？",
  "Check approval status and scope. Cite the conflict, pause any affected action and route it to the document owner.":
    "承認状況と対象範囲を確認し、矛盾点を示して該当する処理を保留し、文書管理者に確認します。",
  "Undo an AI edit": "AI 編集の取り消し",
  "An AI suggestion looks plausible but changes a fact. How would you help someone compare, correct and undo it?":
    "自然な AI の提案が事実を変えてしまいました。比較、修正、取り消しをどう設計しますか？",
  "How would you test the design on a narrow phone screen?":
    "幅の狭いスマートフォンでどう検証しますか？",
  "Show the changed phrase and preserve the original. Test whether people spot a changed number and can restore it.":
    "変更箇所を示して原文を残し、利用者が数値の変更に気づいて元に戻せるかを試します。",
  "Three formats": "三つの画面比率",
  "Adapt a short video to three screen formats. How would you preserve the message and brand identity?":
    "短い動画を三つの画面比率に合わせます。伝えたい内容とブランドらしさをどう保ちますか？",
  "The vertical cut hides the offer terms. What do you change before release?":
    "縦長にすると特典の条件が隠れます。公開前に何を直しますか？",
  "Identify text that must remain visible. Test each crop with playback controls visible and compare recognition with the original.":
    "常に見せる文言を決め、再生コントロールを表示した状態で各比率を確認し、元の動画と認識しやすさを比較します。",
  "Brand voice": "ブランドの語り口",
  "Generated visuals use the right colors but feel off-brand. How would you help reviewers agree on what to keep?":
    "生成した素材の色は合っていますが、ブランドらしさに欠けます。採用基準をどう共有しますか？",
  "Two reviewers still disagree. Which audience test could settle the decision?":
    "二人の意見が割れました。どんな受け手のテストが判断に役立ちますか？",
  "Contrast two approved examples with one rejected example. Define the intended audience reaction and test it without revealing the author.":
    "採用例二つと不採用例一つを比べ、期待する反応を決めて制作者を伏せた状態で検証します。",
  "Try a decision with sample data": "架空のデータで判断してみる",
  "Supported by the data": "データに裏付けられています",
  "Take another look": "もう一度考えてみましょう",
  "Your choice": "選んだ答え",
  "Try another scenario": "別の問題を試す",
  "Rewrite with the evidence": "データを使って書き直す",
  "Your earlier answers": "最初の回答",
  "My revised answer": "書き直した回答",
  "Make one clear recommendation. Cite a figure or rule from the case and say what you would check next.":
    "提案を一つに絞り、問題文の数値やルールを根拠にして、次に何を確認するかを書きましょう。",
  "Compare both takes": "二つの回答を比較する",
  "Draft the next version here. Your earlier answers stay above.":
    "ここに次の回答を書きます。元の回答は上に残ります。",
  "Use a lesson in your next answer": "次の回答に講座の内容を生かす",
  "Trace one record through ingestion, storage and retrieval. Mark the stage where you would check your answer.":
    "データの取り込みから保存、取得まで 1 件を追い、どの段階で回答を検証するか示しましょう。",
  "Explore how a workflow uses human feedback. Come back and name the step where a person should intervene.":
    "ワークフローに人のフィードバックを取り入れる方法を学び、どの段階で人が介入するか答えてみましょう。",
  "Use the text transformation exercise to test two versions of your copy. Check which facts survive the rewrite.":
    "文章変換の演習でコピーを 2 案作り、書き換えた後も事実が正しく伝わるか確認しましょう。",
  "After a replay, rows rise from 100 to 104. There are still 100 distinct event IDs. What changed?":
    "再処理後に行数が 100 から 104 に増えました。イベント ID の種類は 100 のままです。何が分かりますか？",
  "Four new event IDs arrived": "新しいイベント ID が 4 件増えた",
  "Four rows now repeat an ID": "ID の重複分が 4 行ある",
  "104 rows minus 100 distinct IDs leaves four extra rows. Check whether they changed the feature values before trusting the replay.":
    "104 行から ID の種類数 100 を引くと余分な行は 4 行です。再処理の結果を採用する前に、特徴量への影響を確認しましょう。",
  "Both reports start with the same 80 policies. After a join, one has 86 rows and still just 80 policy IDs. What should you check first?":
    "同じ 80 件の契約から作った一方のレポートだけ、結合後に 86 行になりました。契約 ID は 80 種類です。まず何を調べますか？",
  "Multiple matches per policy": "契約ごとの結合先の件数",
  "Six newly issued policies": "新規契約 6 件の発行日",
  "The join added rows without increasing the ID count. Group by policy ID and inspect the matches before changing the business definition.":
    "結合後も ID の種類数は変わりません。業務上の定義を変える前に、契約 ID ごとに結合先が何件あるか確認します。",
  "In one minute the parser handles all 900 arrivals. The writer receives 900 and saves 600. Where did a queue grow?":
    "1 分間に届いた 900 件をすべて解析しました。書き込み側は 900 件を受け取り、600 件を保存しました。どこに処理待ちが生じましたか？",
  "Before parsing": "解析前",
  "Before storage": "保存前",
  "The writer fell behind by 300 records. Check its queue and retries before calling any records lost.":
    "書き込みが 300 件遅れています。欠損と判断する前に、待ち行列と再試行の記録を確認します。",
  "You have 20 reviews. You must cover all 15 high-risk flags and check for missed cases among unflagged items. Which plan fits?":
    "確認できるのは 20 件です。高リスク判定の全 15 件に加え、未検出の事例も調べたいとき、どう割り振りますか？",
  "15 high-risk and 5 random unflagged": "高リスク 15 件と判定対象外から無作為に 5 件",
  "15 high-risk and 5 lower-risk flags": "高リスク 15 件と低リスク判定 5 件",
  "Reviewing only flags leaves misses invisible. Five random checks can uncover a missed case, but one day is too little to estimate a reliable rate.":
    "判定済みの案件だけでは見逃しを発見できません。無作為の 5 件から見つかる可能性はありますが、1 日分で見逃し率を判断するのは早計です。",
  "Out of 100 comparable tickets each week, next-day reopens rose from 4 to 12. Median handling time fell from 8 to 5 minutes. Which claim holds?":
    "毎週同種の問い合わせ 100 件を比較すると、翌日の再開は 4 件から 12 件に増え、対応時間の中央値は 8 分から 5 分に減りました。何が言えますか？",
  "Faster handling, more reopens": "対応は速くなり、再開も増えた",
  "More problems resolved for good": "解決済みの問題が増えた",
  "Reopens rose by eight percentage points. Read a sample of reopened tickets before attributing the change to automation.":
    "再開率は 8 ポイント上がりました。自動化が原因かを判断する前に、再開した問い合わせの内容を調べます。",
  "Only approved guidance may be used. A June draft says 10 days. An approved May guide says 7. What can you cite as current policy?":
    "承認済みの資料だけを使うルールです。6 月の草案は 10 日、5 月の承認版は 7 日です。現行規定として引用できるのは？",
  "10 days from the newer draft": "新しい草案の 10 日",
  "7 days from the approved guide": "承認版の 7 日",
  "A later date does not establish approval. Cite the approved version and ask the owner when the draft takes effect.":
    "日付だけでは承認の有無は分かりません。承認版を引用し、草案の適用時期を担当者に確認します。",
  "Eight people noticed an incorrect price. Only three restored the original without help. Which problem did you observe?":
    "8 人全員が価格の誤りに気付きましたが、自力で元に戻せたのは 3 人でした。何が問題でしたか？",
  "Five missed the price change": "5 人が変更を見落とした",
  "Five could not undo it alone": "5 人が自力で元に戻せなかった",
  "Detection worked for all eight. Watch where the other five look for undo and retest the control on a phone.":
    "8 人とも誤りには気付きました。残る 5 人がどこで取り消し操作を探すか観察し、スマートフォンで再度試します。",
  "Terms must be readable in all three cuts. The square and wide versions pass. Playback controls cover the text in portrait. What can you ship now?":
    "どの動画でも条件を読めることが必須です。正方形と横長は合格し、縦長だけ再生ボタンで文字が隠れます。今公開できるのは？",
  "Square and wide only": "正方形と横長のみ",
  "All three with the same caption": "同じ説明文で 3 種類すべて",
  "A caption cannot fix obscured text inside the video. Move the terms, then retest portrait with controls visible.":
    "説明文を付けても映像内の文字は隠れたままです。条件を移動し、操作ボタンを表示した状態で縦長を再確認します。",
  "The goal is to feel welcoming. In a blind test, 7 of 10 viewers called A welcoming and 4 of 10 said the same of B. What can you defend?":
    "目標は親しみやすさです。制作者を伏せたテストで、10 人中 7 人が A に、4 人が B に親しみを感じました。何が言えますか？",
  "A will win with every audience": "どの層でも A が勝つ",
  "A led on this trait in this group": "このグループでは A の方が親しみやすい",
  "The gap is three responses in a small group. Repeat with the target audience and vary the order before changing brand guidelines.":
    "少人数での 3 票差です。ブランド指針を変える前に、対象層に対して提示順も変えて再度試します。",
  "Decision review": "判断の振り返り",
  "First choices supported by the data": "初回にデータに基づいて選べた問題",
  "This report covers your first picks in this language. Written answers are private and ungraded.":
    "この言語で最初に選んだ答えを集計します。記述回答はこのページ内にのみ保持し、採点しません。",
  "Review these cases first": "まず復習したい問題",
  "Every first choice so far fits the data. Explain one of them in your own words.":
    "ここまでの初回の選択はすべてデータに沿っています。1 問選び、自分の言葉で理由を説明しましょう。",
  "First choice": "最初の選択",
  "Best supported choice": "データに基づく選択",
  "Download decision report": "振り返りをダウンロード",
  "View decision report": "判断の振り返りを見る",
  Tried: "挑戦済み",
  "Find job requirements for this exercise": "この問題に関連する求人要件を探す",
  "Remove from my answer notes": "回答メモから外す",
  "Replace the pinned requirement": "この要件に差し替える",
  "Pin to my answer notes": "この回答のメモに追加",
  "Search requirements in batches of 50 postings, newest first. A mention alone cannot establish eligibility.": "新着順に 50 件ずつ応募要件を検索します。応募資格は募集要項全体でご確認ください。",
  "The employer no longer lists this opening. Check again before using it.": "前回の確認時に企業の募集ページにこの求人はありませんでした。再度ご確認ください。",
  "This saved requirement is outside the current results. Open the job to check its latest version.": "回答メモに追加した要件は現在の検索結果にありません。求人を開いて最新版をご確認ください。",
  "The catalog changed. Refresh postings to start again. Your notes are still here.": "求人一覧が更新されました。一覧を再読み込みしてください。メモは残ります。",
  "Could not load the next postings. You can retry without losing your results.": "次の求人を読み込めませんでした。現在の結果を残したまま再試行できます。",
  "Postings searched · {count}": "検索済みの求人 {count} 件",
  "Search the next 50 postings": "次の 50 件を検索",
  "You reached the 300-posting limit. Browse all jobs to search beyond this sample.": "300 件の検索上限に達しました。続きは求人一覧で検索してください。",
  "No matches yet. Search more postings or try another term.": "該当する求人はまだありません。次の求人を検索するか、キーワードを変えてください。",
  "Loading job requirements…": "求人要件を読み込んでいます…",
  "Could not refresh job requirements. Your practice notes are still here.":
    "求人要件を更新できませんでした。練習メモはこのページに残っています。",
  "Retry job lookup": "求人を再検索",
  "Terms for this question": "この問題の検索語",
  "Replace these terms with a keyword": "別のキーワードで探す",
  "Try SQL or Python": "例 SQL、Python",
  "Your keyword and answers stay on this page.": "キーワードと回答はこのページ内だけで扱います。",
  "Use the exercise terms again": "この問題の検索語に戻す",
  "{count} postings with a matching requirement": "要件が一致した求人は {count} 件です",
  "Refresh postings": "求人を更新",
  "No matches in this sample. Try another term or browse the full catalog.":
    "今回の求人には該当する要件がありません。別の語句を試すか、求人一覧をご覧ください。",
  "Browse all jobs": "すべての求人を見る",
  "Show more requirements": "ほかの求人要件を表示",
  "Requirement for this answer": "この回答で取り上げる求人要件",
  "Connect this requirement to one thing you actually did. Describe your part and how you checked the outcome. Keep the sample data separate.":
    "この要件に関連して自分が実際に取り組んだことを一つ挙げ、担当範囲と結果の確認方法を述べましょう。演習の架空データとは区別してください。",
  "Save, resume or schedule practice": "進捗の保存・再開・復習の予定",
  "Keep a private progress file": "自分の端末に進捗を保存",
  "The JSON file contains this language’s answers, choices and pinned job references in plain text. Keep it private. Open it here next time.":
    "この言語の回答、選択内容、求人への参照を平文で JSON ファイルに保存します。大切に保管し、次回ここで開いてください。",
  "Save progress (JSON)": "進捗を保存（JSON）",
  "Open a progress file on this device": "端末の進捗ファイルを開く",
  "Reading on this device…": "端末で読み込んでいます…",
  "Choose a RoleFoundry interview progress file up to 700 KB. Nothing was imported.":
    "700 KB 以下の RoleFoundry 面接進捗ファイルを選んでください。データは取り込まれていません。",
  "This file is in {lang}. Switch languages and select the file again.":
    "ファイルの言語は {lang} です。言語を切り替えて、もう一度ファイルを選択してください。",
  "{count} to import. {kept} already in progress will stay unchanged.":
    "{count} 問を取り込めます。練習中の {kept} 問は変更されません。",
  "Resumed {count} questions on this device.": "この端末で {count} 問の進捗を復元しました。",
  "Resume these questions": "この問題を再開",
  "Discard preview": "プレビューを閉じる",
  "Plan a return visit": "次の復習を予定する",
  "Review up to three missed questions, or the current question if none were missed. Your calendar file includes public question and course links only.":
    "間違えた問題を最大 3 問復習します。なければ今の問題を選びます。予定には公開の問題と講座のリンクだけを含めます。",
  "Import the file into your calendar to add the session.":
    "予定を追加するには、ファイルをカレンダーに取り込んでください。",
  "Previously pinned requirement": "前回追加した求人要件",
  "Open the saved link to check whether the same posting is still available.":
    "保存したリンクを開き、元の求人がまだ掲載されているか確認してください。",
} satisfies Messages;
