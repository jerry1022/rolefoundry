import type { Messages } from "../zh-TW/types";
export const roleLabs = {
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
