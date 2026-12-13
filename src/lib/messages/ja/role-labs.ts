import type { Messages } from "../zh-TW/types";
export const roleLabs = {
  "Lead a study group": "勉強会を開く",
  "10 timed cases with QR codes. Print the questions or save the slides for offline use.":
    "QR コード付きの演習 10 問とタイマー。問題を印刷したり、スライドをオフライン用に保存したりできます。",

  "What if you changed one thing?": "条件を 1 つ変えたら？",
  Original: "元の結果",
  "New result": "変更後",
  "Explain it in an interview": "面接で説明してみる",
  "Download the comparison": "比較結果を保存",
  "Practice on fictional data": "架空データでの演習",
  "What I would test next": "次に検証したいこと",
  "Correct just one retrieved passage. Leave the answer unchanged.":
    "検索結果を 1 件だけ修正し、回答はそのままにします。",
  "Fix Q3": "Q3 を修正",
  "Fix Q5": "Q5 を修正",
  "Correct passages": "正しい引用の数",
  "Supported correct answers": "根拠のある正答数",
  "Why does fixing Q5 improve retrieval without increasing the number of supported answers?":
    "Q5 の検索結果を直しても、根拠のある正答が増えないのはなぜですか？",
  "Move the alert threshold from 0.50.": "警告のしきい値を 0.50 から変更します。",
  "Missed churn cases": "見逃した解約",
  "False alarms": "誤警告数",
  "Which threshold would you choose if missing a customer costs more than an unnecessary call?":
    "余分な電話より解約の見逃しのほうが高くつくなら、どのしきい値を選びますか？",
  "Add one conversion event to B. Choose who converted.":
    "B にコンバージョンを 1 件追加します。訪問者を選んでください。",
  "V4 again": "再び V4",
  "V5 for the first time": "V5 の初回",
  "B per event (%)": "B のイベント単位の率（%）",
  "B per visitor (%)": "B の訪問者単位の率（%）",
  "How would you show the team that repeated conversions and new customers tell different stories?":
    "再度のコンバージョンと新たに転換した顧客の違いをチームにどう説明しますか？",
  "Insert a conflicting shop order O2 with revision 2 and 9 units. The first row wins ties.":
    "shop の注文 O2 にバージョン 2、数量 9 の競合行を加えます。同じバージョンなら先着順です。",
  "Insert last": "末尾に追加",
  "Insert first": "先頭に追加",
  "Distinct orders": "重複を除いた注文数",
  "Total units": "合計数量",
  "If order counts stay the same, what else would you check before trusting a replay?":
    "注文数が一致しても、再処理の結果を信用する前に何を確認しますか？",
  "Move one candidate request between latency buckets.":
    "候補版のリクエスト 1 件の処理時間を変えます。",
  "360 → 60 ms": "360 → 60 ミリ秒",
  "60 → 360 ms": "60 → 360 ミリ秒",
  "Mean (ms)": "平均（ミリ秒）",
  "p95 (ms)": "p95（ミリ秒）",
  "Would you launch if a single request could change the decision? What larger sample would you collect?":
    "1 件で判断が変わるならリリースしますか。追加でどんなデータを集めますか？",
  "Move the defect threshold from 0.50 for all frames.":
    "全フレームの欠陥判定のしきい値を 0.50 から変えます。",
  "Missed defects": "見逃した欠陥",
  "Which frames would you inspect before choosing a threshold for dim light?":
    "暗い環境のしきい値を決める前に、どのフレームを確認しますか？",
  "Include all five tickets. The original estimate assumes zero time for rework.":
    "全 5 件が対象です。元の見積もりでは手直し時間をゼロとします。",
  "6 min per rework": "手直し 1 件 6 分",
  "12 min per rework": "手直し 1 件 12 分",
  "Rework (min)": "手直し時間（分）",
  "Net time saved (min)": "差し引き短縮時間（分）",
  "How much rework per urgent ticket would erase all time savings?":
    "緊急案件 1 件あたり何分の手直しで短縮分がなくなりますか？",
  "Change the 0.90 confidence threshold. Remove duplicates and require an amount.":
    "信頼度のしきい値を 0.90 から変えます。重複を除外し、金額は必須とします。",
  "Ready for routine review": "通常の確認へ",
  "Needs manual review": "個別の確認へ",
  "Which document always needs a person, even at the lower threshold? Why?":
    "しきい値を下げても人の確認が必要な書類はどれですか。理由も説明してください。",
  "Supply a hypothetical accuracy for seed 44 without context.":
    "シード 44 の文脈なしの正解率を仮定します。",
  "Paired seeds": "ペア数",
  "Mean gain with context (percentage points)": "文脈による平均改善幅（ポイント）",
  "Can the sign of the average change? What should you report about the missing run?":
    "平均の符号は変わりますか。欠けている実験について何を報告しますか？",
  "Start with all six rewrites. Inspect three from one version.":
    "元の結果は全 6 件です。片方の版の 3 件に絞ります。",
  "Version A": "A 版",
  "Version B": "B 版",
  "Changed deadlines": "期限の変更件数",
  "Changed tones": "語調の変更件数",
  "When is a change in tone acceptable, and which facts must stay fixed?":
    "どんなときに語調を変えてよく、どの事実は変えてはいけませんか？",
  "10 AI portfolio projects to try in your browser":
    "ブラウザーで試せる AI ポートフォリオ課題 10 選",
  "Read a small dataset, make a decision and see the reasoning. Take the CSV or Python notebook and study the skill on DeepLearning.AI.":
    "小さなデータを読んで判断し、根拠を確認しましょう。CSV や Python ノートブックを持ち帰り、DeepLearning.AI で関連スキルを学べます。",
  "Explore 10 projects without writing code": "コード不要で 10 の課題を試す",
  "Portfolio practice": "ポートフォリオ演習",
  "Choose a case": "課題を選ぶ",
  "That matches the data.": "データと一致しています。",
  "Check the evidence again.": "根拠をもう一度確認しましょう。",
  "Turn this into a project": "作品に発展させる",
  "Study this skill on DeepLearning.AI": "DeepLearning.AI でこのスキルを学ぶ",
  "See the career guide": "職種ガイドを見る",
  "Copy a link to this case": "課題のリンクをコピー",
  "Case link copied without your answer.": "回答を含まない課題のリンクをコピーしました。",
  "Share this case": "課題を共有",
  "Try another case": "次の課題を試す",
  "Count only answers that match the policy and cite a matching passage. How many pass?":
    "回答の日数と引用した文章の日数が両方とも規定に合うのは何件ですか？",
  "Only Q2 and Q6 match in all three columns. Q3 gives the right number without a passage. Check retrieval and answer quality separately.":
    "3 列が一致するのは Q2 と Q6 です。Q3 は日数が正しくても根拠がありません。検索と回答の品質を別々に評価しましょう。",
  "A score of 0.50 or higher triggers an alert. Which customer left without an alert?":
    "スコアが 0.50 以上で警告が出ます。警告なしで解約した顧客は誰ですか？",
  "C5 left with a score of 0.44. Lowering the threshold to 0.40 catches C5 but still gives a false alarm for C2.":
    "解約した C5 は 0.44 です。しきい値を 0.40 に下げれば C5 を検出できますが、C2 の誤警告は残ります。",
  "Count each visitor once. Which version converts a larger share of visitors?":
    "訪問者を 1 人 1 回だけ数えます。訪問者のコンバージョン率が高いのはどちらですか？",
  Equal: "同じ",
  "Both convert one of three visitors. B looks better per event because V4 converts twice. Decide what you are counting before comparing rates.":
    "どちらも 3 人中 1 人です。イベント単位では V4 が 2 回コンバージョンしたため B が高く見えます。比較の前に集計単位を決めましょう。",
  "Keep the newest revision of each order per source. How many units remain after loading this batch twice?":
    "注文ごとに同一ソースの最新版だけを残します。このデータを 2 回読み込んだ後の合計数量はいくつですか？",
  "O1 contributes 3, the newer O2 contributes 4 and O3 contributes 1. Replaying the batch must keep the total at 8.":
    "O1 は 3 個、最新版の O2 は 4 個、O3 は 1 個です。再実行しても合計は 8 個です。",
  "For the candidate, what is the 19th fastest of 20 requests in milliseconds (nearest-rank p95)?":
    "候補版の 20 件を速い順に並べると、19 番目は何ミリ秒ですか（最近順位法の p95）？",
  "18 requests take 60 ms and two take 360 ms. The 19th takes 360 ms, over the 250 ms budget despite a 90 ms average.":
    "18 件は 60 ミリ秒、残り 2 件は 360 ミリ秒です。平均は 90 ミリ秒ですが、19 番目は 360 ミリ秒で上限の 250 ミリ秒を超えます。",
  "A score of at least 0.50 flags a defect. Which frame contains a defect the model misses?":
    "スコアが 0.50 以上で欠陥と判定します。欠陥があるのに見逃したフレームはどれですか？",
  "F6 has a defect but scores 0.42 in dim light. At 0.40 it is caught, but F4 and F7 become false alarms.":
    "暗い場面の F6 は欠陥があっても 0.42 です。0.40 に下げると検出できますが、F4 と F7 が誤検出になります。",
  "For routine tickets only, how many minutes does assistance save after human review?":
    "通常案件（routine）だけで、人による確認を含めて何分短縮できましたか？",
  "T1 saves 5 minutes, T2 saves 4 and T4 saves 2. The total is 11. Check urgent cases separately because both require rework.":
    "T1 は 5 分、T2 は 4 分、T4 は 2 分で計 11 分です。緊急案件はどちらも手直しが必要なため別に評価しましょう。",
  "Which event has the highest confidence yet needs review because its amount is missing?":
    "信頼度が最も高くても、金額が欠けていて確認が必要なイベントはどれですか？",
  "E2 scores 0.99 but amount_present is 0. Check required fields before confidence. E4 repeats D1 and needs a duplicate check.":
    "E2 は 0.99 でも amount_present が 0 です。信頼度より先に必須項目を確認します。E4 は D1 の再送なので重複も調べます。",
  "Match runs by seed. Which seed cannot be used for a paired comparison yet?":
    "同じ乱数シードの実験を組にします。まだ比較できないシードはどれですか？",
  "Seed 44 lacks a run without context. Including its 0.92 only on the full side would mix a change in seeds with the effect of context.":
    "シード 44 には文脈なしの実験がありません。完全版だけに 0.92 を含めると、シードの違いと文脈の効果が混ざります。",
  "Which rewrite changes a deadline even though the tone stays the same?":
    "語調は同じでも期限が変わった書き換えはどれですか？",
  "B1 version B changes 14 days to 30. B2 version A changes tone instead. Check facts and tone separately, then read for meaning.":
    "B1 の B 版は 14 日を 30 日に変えました。B2 の A 版で変わったのは語調です。事実と語調を別々に確認し、意味も読み直しましょう。",
  "Try a smaller version with sample data": "サンプルデータで小さく試す",
  "These rows are fictional. Label your results as practice and explain what you changed.":
    "このデータは架空です。結果は練習として明記し、自分で変更した点を説明しましょう。",
  "Download sample CSV": "サンプル CSV を保存",
  "Download Python notebook": "Python ノートブックを保存",
  "Use the CSV in a spreadsheet, or run the notebook in Jupyter with Python 3. It includes the same data and uses only the standard library.":
    "CSV を表計算ソフトで開くか、Jupyter で Python 3 のノートブックを実行できます。同じデータを内蔵し、標準ライブラリだけを使います。",
  "Run the example and its checks": "サンプルと検証を実行",
  "Change one thing": "条件を一つ変える",
  "Keep the original result. Add your experiment below, then describe the difference, one limitation and the next test.":
    "元の結果を残し、下に自分の実験を追加します。結果の差と限界を一つ、次に行う検証を記しましょう。",
  "Flag unsupported answers": "根拠のない回答を見つける",
  "Check whether a correct-looking answer actually had supporting text. Add one case where the assistant refuses despite having the right passage.":
    "正しい答えにも根拠となる文章があったか確認します。正しい箇所があっても回答を拒む例を追加しましょう。",
  "Compare churn alerts": "解約予測の通知を比べる",
  "Compare a model with a baseline that never predicts churn. Try a threshold of 0.40 and explain the trade-off between misses and false alarms.":
    "解約しないと常に予測する基準と比べます。しきい値を0.40にして、見逃しと誤報のバランスを説明しましょう。",
  "Audit conversion rates": "コンバージョン率を検証する",
  "Compare events and unique visitors as denominators. Add a repeat conversion and explain why the ranking might change.":
    "イベント数とユニーク訪問者数の両方を分母にして比べます。重複した転換を1件加え、順位が変わる理由を考えましょう。",
  "Replay an order import": "注文の取り込みを再実行する",
  "Load a batch twice and keep the latest revision per source and order. Add two conflicting rows with the same revision. How should you handle them?":
    "同じデータを2回取り込み、ソースと注文ごとに最新版を残します。同じ版で数量が異なる2行を加えたら、どう扱いますか？",
  "Check a latency budget": "遅延の上限を検証する",
  "Use nearest-rank p95 with a 250 ms limit. Move one slow request to the fastest bucket and explain how sample size affects the decision.":
    "最近順位法で p95 を求め、上限を250ミリ秒とします。遅いリクエストを1件だけ最速の区間に移し、標本数の影響を考えましょう。",
  "Inspect missed defects": "不良品の見逃しを調べる",
  "Compare bright and dim scenes. Try 0.40 instead of 0.50 and report missed defects, false alarms and the slowest frame.":
    "明るい場面と暗い場面を比較します。しきい値を0.50から0.40に変えて、見逃し、誤報、最も遅いフレームの処理時間を記録しましょう。",
  "Scope a support pilot": "サポートの試験導入範囲を決める",
  "Include human review time. Assume each rework adds six minutes. Would you include urgent requests in the pilot?":
    "人の確認時間も含め、手戻り1件につきさらに6分必要だとします。緊急案件を対象に含めますか？",
  "Route invoice exceptions": "請求書の例外を振り分ける",
  "Trace a missing amount and a duplicate. Add a corrected document and design a rule for reopening a review.":
    "金額がない書類と重複書類を追跡します。訂正済みの書類を加え、再確認のルールを作りましょう。",
  "Pair experiment runs": "実験結果をペアで比較する",
  "Compare runs sharing a random seed and report the unpaired one. Add its missing result and see whether your conclusion changes.":
    "乱数シードが同じ実験を比較し、ペアのない結果も報告します。不足分を加えると結論は変わりますか？",
  "Review AI rewrites": "AI の書き換えを確認する",
  "Compare two versions for changed facts or tone. Add a rewrite that passes both checks but still changes the meaning.":
    "2つの版で事実や口調が変わっていないか比べます。両方の確認を通っても意味が変わる書き換えを加えてみましょう。",
} satisfies Messages;
