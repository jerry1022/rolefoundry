import type { Messages } from "../zh-TW/types";

export const courseTrails = {
  "The citation is right. Why is the answer wrong?": "引用は正しい。なぜ答えは違う？",
  "A RAG assistant quotes the right page and still names the wrong refund window. Study the official lesson, then decide which step failed.":
    "RAG アシスタントは正しいページを引用しているのに、返品期限を間違えています。公式レッスンを学んでから、どの手順で失敗したか判断しましょう。",
  "After the lesson, trace one unsupported claim from retrieval to the final answer.":
    "レッスンのあと、検索から最終回答まで追って、根拠のない主張を1つ指摘できるようになります。",
  "Five examples pass. Is the prompt ready?": "5件は合格。プロンプトは公開できる？",
  "A revised prompt works on the demo set. Study how to iterate, then pick a test that can show a regression.":
    "改訂したプロンプトはデモではすべて正解です。反復の仕方を学んでから、退行を見つけられるテストを選びましょう。",
  "After the lesson, explain why repeating the same five examples is not enough evidence.":
    "レッスンのあと、同じ5件を繰り返すだけでは証拠にならない理由を説明できるようになります。",
  "Throughput doubled. Would you ship?": "処理量は2倍。公開しますか？",
  "Tokens per second went up, and people wait longer for the first token. Study the benchmarking lesson, then defend the release with two metrics.":
    "1秒あたりのトークンは増えたのに、最初のトークンまでの待ち時間は長くなっています。ベンチマークのレッスンを学んでから、2つの指標で公開を判断しましょう。",
  "After the lesson, name which number improved and which limit the release still missed.":
    "レッスンのあと、どの数値が改善し、公開基準のどこをまだ満たしていないか言えるようになります。",
  "The agent finished. Did it do the right work?": "エージェントは完了した。仕事は正しかった？",
  "A tool trace can look complete and still miss the task. Study how to structure an evaluation, then find the first wrong step.":
    "ツールの実行記録は完全に見えても、タスクを外していることがあります。評価の組み立て方を学んでから、最初の誤りを見つけましょう。",
  "After the lesson, point to the first failed step instead of judging only the final message.":
    "レッスンのあと、最後のメッセージだけでなく、最初に失敗した手順を指摘できるようになります。",
  "The query returned rows. Are they the right rows?": "クエリは行を返した。その行は正しい？",
  "A join can double-count customers and still look tidy. Study the database-agent lesson, then catch the duplicate rows.":
    "結合は顧客を二重に数えても、結果は整って見えることがあります。データベースエージェントのレッスンを学んでから、重複行を見つけましょう。",
  "After the lesson, explain which key failed to match and what the count should have been.":
    "レッスンのあと、どのキーが一致せず、件数はいくつであるべきだったか説明できるようになります。",
  "Three bugs are fixed. What got worse?": "3件のバグは直った。どこが悪化した？",
  "A change looks better on the cases you watched. Study model-graded evals, then check for a regression you did not expect.":
    "見ていた事例は良くなっても、別の事例は悪化していることがあります。モデル採点の評価を学んでから、想定外の退行を確認しましょう。",
  "After the lesson, name one case that got worse and how you would catch the next one.":
    "レッスンのあと、悪化した事例を1つ挙げ、次をどう捕まえるか説明できるようになります。",
  "Study trail": "学習ルート",
  "Try the one-minute question": "1分で答える問題を試す",
  "What you can say afterward": "学んだあとに説明できること",
  "Watch the {minutes}-minute lesson": "{minutes} 分の公式レッスンを見る",
  "Come back after the lesson and try the question. No account, and the answer stays in this browser.":
    "レッスンのあと、このページに戻って解答してください。アカウントは不要で、回答はこのブラウザに残ります。",
  "RoleFoundry is independent. DeepLearning.AI hosts the lesson. The question on this page is original.":
    "RoleFoundry は DeepLearning.AI とは独立しています。レッスンは DeepLearning.AI が提供し、このページの問題は RoleFoundry のオリジナルです。",
  "Send the course link to open DeepLearning.AI directly. Send this page so someone can study there and practice here.":
    "講座リンクを送ると DeepLearning.AI が直接開きます。このページを送ると、そこで学んでからここで練習できます。",
  "Copy the official course link": "公式講座のリンクをコピー",
  "Invite someone to study": "一緒に学ぶ人を誘う",
  "Official course link copied. It opens on DeepLearning.AI.":
    "公式講座のリンクをコピーしました。DeepLearning.AI で開きます。",
  "Invitation copied. It includes this public page only.":
    "招待をコピーしました。この公開ページだけが含まれます。",
  "Copy this official course link": "この公式講座リンクをコピー",
  "Copy this study invitation": "この学習の招待をコピー",
  "Back to study trails": "学習ルート一覧へ戻る",
  "Study the lesson on DeepLearning.AI, then try the question on RoleFoundry.":
    "DeepLearning.AI でレッスンを学び、RoleFoundry で問題に挑戦しましょう。",
  "Page language": "ページの言語",
  "Other study trails": "ほかの学習ルート",
  "Open the study trail": "この講座の学習ルートを見る",
  "Start from the lesson instead": "先に講座から始めますか？",
  "Pick a DeepLearning.AI lesson, study it there, then practice the decision here.":
    "DeepLearning.AI のレッスンを選び、公式サイトで学んでから、こちらで判断を練習します。",
} satisfies Messages;
