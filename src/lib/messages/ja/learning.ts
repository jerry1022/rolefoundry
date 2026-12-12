import type { Messages } from "../zh-TW/types";

export const learning = {
  "Other projects for this requirement": "この要件に合うほかのプロジェクト",
  "No errors in this split. Check for overlap with training images and evaluate a harder held-out set.": "このデータでは全問正解です。訓練画像との重複を確認し、より難しい未使用のデータで評価しましょう。",
  "Evaluate a PyTorch image classifier": "PyTorch の画像分類モデルを評価する",
  "Train a small network on noisy images of horizontal and vertical stripes. Compare it with always predicting horizontal on the same 100 images.": "ノイズのある横縞と縦縞の画像で小さなニューラルネットワークを訓練します。同じ100枚の画像で、常に横縞と予測する場合と比べます。",
  "Record the seed, split, settings and both scores. Inspect three errors, try one change on validation data and reserve the test set for the final model.": "乱数シード、データ分割、設定と両方のスコアを記録します。誤分類を3件調べ、検証データで変更を1つ試し、テストデータは最終モデルにだけ使います。",
  "Which stripe direction did the model miss more often, and how would you check whether your change helped on unseen images?": "どちらの向きの縞をより多く誤分類しましたか。未知の画像でも改善するか、どう確かめますか。",
  "Download PyTorch starter": "PyTorch のサンプルコードをダウンロード",
  "With Python and PyTorch installed, run python rolefoundry-pytorch-classifier.py on CPU. Compare settings on validation data. Add --test only for the final run.": "Python と PyTorch をインストール後、python rolefoundry-pytorch-classifier.py を実行し、CPU で訓練します。検証データで設定を比較し、最後の実行時だけ --test を付けます。",
  "Browse roles mentioning PyTorch": "PyTorch に言及した求人を見る",
  "Read the classifier results": "分類結果を読み解く",
  "Each split has 50 images per direction. Enter the top-left and bottom-right counts from the classifier matrix. These numbers stay on this page.": "検証用とテスト用には、どちらも各方向の画像が50枚ずつあります。分類モデルの行列の左上と右下の数を入力してください。入力値はこのページ内でのみ使用します。",
  "Try example counts (33 and 36)": "例の数値（33と36）を試す",
  "Clear counts": "数値を消去",
  "Horizontal correct": "横縞の正解数",
  "Vertical correct": "縦縞の正解数",
  "Classifier {score}/100 · Baseline 50/100": "分類モデル {score}/100 · ベースライン 50/100",
  "Missed {horizontal} horizontal and {vertical} vertical images.": "横縞を{horizontal}枚、縦縞を{vertical}枚誤分類しました。",
  "The model did not beat the baseline. Check the labels and compare training and validation errors before changing the network.": "ベースラインを上回りませんでした。ネットワークを変える前にラベルを確認し、訓練時と検証時の誤りを比較しましょう。",
  "Both directions have the same error count. Look for another pattern, such as stripe position.": "両方向の誤分類数は同じです。縞の位置など、別の傾向を探しましょう。",
  "Inspect errors in the weaker direction. Try one change, then compare both directions on the same validation set.": "誤りが多い方向の画像を調べます。設定を1つ変え、同じ検証データで両方向の結果を比較しましょう。",
  "Enter two whole numbers from 0 to 50.": "0から50までの整数を2つ入力してください。",
  "Rehearsal recorded": "面接練習を記録済み",
  "This course was updated. Rehearse the current version.": "このコースは更新されました。最新バージョンで練習してください。",
  "Undo rehearsal for {course}": "「{course}」の練習記録を取り消す",
  "Undo rehearsal": "練習記録を取り消す",
  "Rehearsal recorded in this browser. Download your answer to keep it.": "練習の状態をこのブラウザーに記録しました。回答を残すにはダウンロードしてください。",
  "Rehearsal recorded in this tab. Download your answer to keep it.": "練習の状態をこのタブに記録しました。回答を残すにはダウンロードしてください。",
  "Record your rehearsal after writing what you did and one result you can discuss.": "自分が行ったことと面接で説明できる結果を1つ書いてから、練習を記録してください。",
  "Open course shortlist": "コース候補リストを開く",
  "Mark rehearsal complete": "練習を完了として記録する",
  "Valid ticket": "有効なチケット",
  "Missing urgency": "緊急フラグなし",
  "Urgency sent as text": "緊急フラグが文字列",
  "Unknown queue": "未定義の振り分け先",
  "Unexpected action field": "想定外のアクション項目",
  "Malformed JSON": "構文が無効な JSON",
  "Correct the JSON syntax before validating.": "検証の前に JSON の構文を修正してください。",
  "The payload must be one JSON object.": "入力には JSON オブジェクトを 1 つ指定してください。",
  "ticket_id must contain T- followed by three digits.":
    "ticket_id は T- の後に 3 桁の数字を続けてください。",
  "queue must be billing or technical.": "queue には billing または technical を指定してください。",
  "urgent must be a Boolean value.": "urgent には真偽値を指定してください。",
  "The object contains fields outside the ticket schema.":
    "チケットのスキーマにない項目が含まれています。",
  "JSON parsed": "JSON の解析に成功",
  "JSON rejected": "JSON の解析に失敗",
  "Eligible for routing": "振り分け可能",
  "Hold for human review": "振り分けを保留して人が確認",
  "{parsed} of {total} parsed as JSON. {accepted} passed strict validation.":
    "{total} 件中 {parsed} 件の JSON を解析でき、厳格な検証に合格したのは {accepted} 件でした。",
  "Compare JSON parsing and strict validation": "JSON の解析と厳格な検証を比較",
  "Last check": "最後のチェック",
  "Use fictional support tickets to see which replies pass the routing schema.":
    "架空のサポートチケットを使い、振り分けのスキーマに合う応答を確認します。",
  "Sample ticket": "サンプルチケット",
  "Synthetic JSON payload": "練習用の JSON データ",
  "Check this payload": "このデータをチェック",
  "Compare all six examples": "6 件のサンプルを比較",
  "Download comparison results (TXT)": "比較結果をダウンロード（TXT）",
  "Browser simulation using fictional support tickets.":
    "架空のサポートチケットを使ったブラウザー上のシミュレーション。",
  "Preview results in your portfolio": "練習結果をポートフォリオでプレビュー",
  "Andrew Ng’s guide to building an AI career": "Andrew NgのAIキャリアガイド",
  "Prepare a question for the community": "コミュニティへの質問を準備する",
  "Fill in the template before posting. Use examples you can share publicly.":
    "テンプレートを記入してから投稿してください。公開できる例を使ってください。",
  "Community question template": "コミュニティへの質問テンプレート",
  "Copy question template": "質問テンプレートをコピー",
  "Select and copy the template text manually.":
    "テンプレートの文章を選択して手動でコピーしてください。",
  "What I built and why [one sentence]\nHow I tested it [baseline, input and cases]\nWhat I observed [result and one failure]\nWhat I would like feedback on [one decision or tradeoff]":
    "作ったものとその理由［1文］\nテスト方法［比較基準、入力、テストケース］\n観察したこと［結果と失敗例1件］\n意見がほしいこと［判断やトレードオフを1つ］",
  "Video, lab and credential access": "動画・実習・修了証の利用条件",
  "Watch available course videos with a free DeepLearning.AI account.":
    "公開されている講座動画は、DeepLearning.AIの無料アカウントで視聴できます。",
  "Hosted labs and graded assignments require Pro where offered.":
    "提供されているオンライン実習や採点付き課題の利用にはProが必要です。",
  "Short courses offer a Pro Accomplishment after completion.":
    "Pro会員が短期講座を修了すると、修了実績（Accomplishment）が付与されます。",
  "Certificates require Pro and completion where offered.":
    "修了証を発行する講座では、Proへの加入と講座の修了が必要です。",
  "Check the official course page for its current terms. Partner platforms may differ.":
    "最新の利用条件は公式講座ページで確認できます。提携先では条件が異なる場合があります。",
  "DeepLearning.AI membership details": "DeepLearning.AIの会員プラン詳細",
  "View enrollment on Coursera": "Courseraで受講案内を見る",
  "Course shortlist ({count}/{limit})": "コース候補（{count}/{limit}）",
  "Saved in this browser.": "このブラウザーに保存しました。",
  "Browser storage is unavailable. This shortlist lasts until you reload.":
    "ブラウザーに保存できません。候補リストは再読み込みまで表示されます。",
  "Checking shortlisted courses…": "候補のコースを確認しています…",
  "This course is no longer available.": "このコースは現在利用できません。",
  "This course could not be checked.": "このコースを確認できませんでした。",
  "Remove {course} from course shortlist": "{course} をコース候補から外す",
  "Remove course": "コースを外す",
  "Course shortlist is full.": "コース候補リストは上限に達しました。",
  "Shortlist {course}": "{course} を候補に追加する",
  "Shortlist course": "コースを候補に追加する",
  "Shortlisted in this browser": "候補に追加済み",
  "DeepLearning.AI career tracks": "DeepLearning.AI キャリア別学習コース",
  "Guided work samples": "ポートフォリオ制作ガイド",
  "Build an interview work sample": "面接で紹介する制作物を作る",
  "Prepare interview talking points": "面接で話す要点をまとめる",
  "Use these notes to rehearse a one-minute answer. Say when you used simulated data, and explain one limitation.":
    "このメモを使って、1分で答える練習をします。模擬データを使った場合はそのことを伝え、限界を1つ説明しましょう。",
  "Interview talking points": "面接で話す要点",
  "Copy interview talking points": "面接で話す要点をコピー",
  "Select and copy the talking points manually.": "要点を選択して、手動でコピーしてください。",
  "Record what you did and what you observed to build your notes.":
    "自分が行ったことと観察した結果を記録して、メモを作りましょう。",
  "Browse roles mentioning RAG evaluation": "RAG 評価に言及する求人を見る",
  "Browse roles mentioning agent evaluation": "エージェント評価に言及する求人を見る",
  "Browse roles mentioning SQL analytics": "SQL 分析に言及する求人を見る",
  "Use this project to rehearse an answer for the selected requirement.": "このプロジェクトを使って、選んだ求人要件への回答を練習します。",
  "Interview projects": "面接用プロジェクト",
  "Browse interview projects": "面接用プロジェクトを見る",
  "Find supporting course": "関連コースを探す",
  "Find the supporting course for {project}": "「{project}」の関連コースを探す",
  "Build a project for this requirement": "この要件に合うプロジェクトを作る",
  "Practise the selected requirement": "選んだ求人要件を練習する",
  "The linked job requirement is unavailable. You can still use the project brief.": "リンク先の求人要件は現在利用できません。プロジェクトの課題は引き続き利用できます。",
  "Independent course practice": "独自に作成したコース演習",
  "Preview the interview project": "面接用プロジェクトをプレビュー",
  "Start the interview project": "面接用プロジェクトを始める",
  "Find the course in the catalog": "カタログでコースを探す",
  "Rehearse your work sample": "制作物を面接で説明する練習",
  "Download project brief (Markdown)": "課題ガイドをダウンロード（Markdown）",
  "Project notes": "プロジェクトメモ",
  "How to reproduce your work": "作業を再現する手順",
  "Observed results and supporting evidence": "観察結果とその根拠",
  "One limitation and what you would test next": "制約を一つと次に検証すること",
  "Build a RAG evaluation report": "RAG の評価レポートを作る",
  "Use public documents to compare keyword retrieval and one alternative on the same ten questions. Include two questions the documents cannot answer.":
    "公開資料を使い、同じ10問でキーワード検索と別の検索方式を比較します。資料からは回答できない質問を2問含めましょう。",
  "Save a short report with the test questions, supporting citations, results for both methods, one failure case and a reproducible setup.":
    "テストに使った質問、回答を裏付ける引用、両方式の結果、失敗例1件、再現手順を短いレポートにまとめます。",
  "When did your retrieval change help or hurt, and how did you check that the answer was supported by its citations?":
    "検索方式の変更で、どのような場合に結果が改善し、どのような場合に悪化しましたか。引用が回答を裏付けていることはどう確認しましたか。",
  "Build an LLM output validation work sample": "LLM 出力検証の実務サンプルを作る",
  "Run the same synthetic support ticket responses through JSON parsing and strict validation. Add an unseen case that would be costly to route incorrectly.":
    "同じ架空のサポートチケットの応答を JSON パーサーと厳格な検証にかけましょう。誤って振り分けると影響が大きい新規ケースを一つ追加してください。",
  "Save the schema, test inputs, and observed decisions. Explain one rejected payload, the fallback, and when you would hand off to a person.":
    "スキーマ、テスト入力、判定結果を保存しましょう。拒否した応答を一つ挙げ、代替処理と人に引き継ぐ条件を説明してください。",
  "Which response was valid JSON but unsafe to route, and how did your validation change that decision?":
    "どの応答が有効な JSON でも安全に振り分けられず、検証によって判定はどう変わりましたか？",
  "Download Python validation starter": "Python 検証用スターターをダウンロード",
  "Install Pydantic 2 in a Python environment, then run the starter. Add one synthetic failure and explain where you would stop the workflow.":
    "Python 環境に Pydantic 2 をインストールしてスターターを実行しましょう。架空の失敗ケースを一つ追加し、処理を止める条件を説明してください。",
  "Build an agent evaluation report": "AI エージェントの評価レポートを作る",
  "Test a small agent on ten fixed tasks with a stubbed tool. Include a timeout and an invalid tool response. Compare two versions on the same tasks.":
    "模擬ツールを使って小規模な AI エージェントを10件の固定タスクでテストします。タイムアウトと不正なツール応答を含め、同じタスクで2つのバージョンを比較しましょう。",
  "Save a short report with task success, latency, tool failures, one before-and-after trace and a reproducible setup.":
    "タスクの成否、応答時間、ツールの失敗、変更前後の実行ログ1組、再現手順を短いレポートにまとめます。",
  "Which failure did you fix first, and what evidence showed that your change helped without introducing a regression?":
    "どの失敗を最初に修正しましたか。変更が有効で、以前できていた処理も引き続き成功することを示す根拠は何ですか。",
  "Build a Data Analyst SQL report": "データアナリスト向けの SQL レポートを作る",
  "Download SQL starter": "SQL テンプレートをダウンロード",
  "Save the January 2026 yellow taxi Parquet file and the taxi zone CSV in the same folder. Run the starter with DuckDB to check the join and export chart data.":
    "2026年1月のイエローキャブの Parquet ファイルとゾーン対応表の CSV を同じフォルダーに保存します。DuckDB でテンプレートを実行すると、結合の検証結果とグラフ用データを出力できます。",
  "Course 4, Module 4 · Preprocessing, validation, and joins with SQL":
    "第4コース、第4章 · SQL による前処理、検証、結合",
  "NYC Taxi and Limousine Commission trip records and zone lookup":
    "ニューヨーク市タクシー・リムジン委員会の乗車記録とゾーン対応表",
  "Use one month of public yellow taxi trips. Join pickup zone IDs to the zone lookup, compare trip counts by borough and hour, and check for both unmatched IDs and zones labeled unknown.":
    "イエローキャブの公開データを1か月分使います。乗車ゾーン ID を対応表と結合し、行政区と時間帯別に乗車件数を比較して、対応表にない ID と不明と記載されたゾーンの両方を確認しましょう。",
  "Save the SQL query and one chart. In a one-page brief, name the source month, document the join check, recommend one shift to investigate and explain one limitation.":
    "SQL クエリとグラフ1枚を保存します。1ページの概要に対象月、結合の検証、詳しく調べるべきシフト1つと分析上の制約1つを記載します。",
  "How did you check that the join did not inflate trip counts, and what would you verify before acting on your recommendation?":
    "結合によって乗車件数が水増しされていないことをどう確認しましたか。提案を実行する前に何を検証しますか。",
  "Choose a skill to find reviewed courses, then build a sample you can discuss in an interview.":
    "スキルを選んでレビュー済みのコースを探し、面接で説明できる実例を作りましょう。",
  "LLM application engineering": "LLM アプリケーション開発",
  "Build a document Q&A demo with citations and document where it fails.":
    "出典付きの文書 Q&A デモを作り、正しく回答できないケースを記録しましょう。",
  "Retrieval and RAG": "情報検索と RAG",
  "Data and workflow automation": "データと業務の自動化",
  "Automate a recurring report with sample data and document a manual fallback.":
    "サンプルデータで定期レポートを自動化し、失敗した場合の手動手順をまとめましょう。",
  "Python practice": "Python の実践",
  "SQL practice": "SQL の実践",
  "Workflow automation": "ワークフローの自動化",
  "AI product and content": "AI プロダクトとコンテンツ",
  "Prototype a content workflow and compare two outputs against your quality criteria.":
    "コンテンツ作成フローを試作し、自分で決めた品質基準で 2 つの成果物を比較しましょう。",
  "AI product decisions": "AI プロダクトの意思決定",
  "Content workflows": "コンテンツ作成フロー",
  "Explore resources for your next role.": "次の仕事に向けて学習リソースを探しましょう。",
  "Browse reviewed resources without an account. Start from a job description, choose a topic, then keep an example of what you build.":
    "アカウントなしでレビュー済みリソースを閲覧できます。求人票からテーマを選び、作成した実例を残しましょう。",
  "This course filter is invalid. Showing all reviewed resources.":
    "コースの絞り込み条件が無効なため、レビュー済みリソースをすべて表示しています。",
  "LEARN WITH A LITTLE MORE DIRECTION": "目的のある学びを",
  "Less wandering. More becoming.": "迷う時間を、育つ時間に。",
  "Connect a role you want with the skills and practice that can help you get there.":
    "目指す仕事に必要なスキルと実践をつなげましょう。",
  "A PATH, NOT AN ENDLESS PLAYLIST": "動画のリストではなく、進む道を",
  "Start with the role.": "目指す仕事から、",
  "Work back to your next step.": "次の一歩を逆算しよう。",
  "Curated DeepLearning.AI resources, paired with something you can actually build.":
    "厳選したDeepLearning.AIの学習リソースと、手を動かす課題を組み合わせています。",
  "I'm exploring": "探索する分野",
  "For my skill gaps": "スキルの課題に合わせる",
  "All resources": "すべてのリソース",
  "YOUR NEXT FOCUS": "次の重点スキル",
  "No missing self-reported skills. Add evidence through practice.":
    "自己申告のスキルに不足はありません。実践で裏付けを増やしましょう。",
  "Why this: builds {skills}.": "おすすめの理由：{skills}を伸ばせます。",
  "A foundation resource to explore.": "基礎を学べるリソースです。",
  "Start with {skills}.": "まずは{skills}から。",
  "MAKE IT TANGIBLE": "形にしてみよう",
  "View official course": "公式コースを見る",
  Completed: "完了",
  "Mark complete": "完了にする",
  "No course gaps from your self-report.": "自己申告では、補うべきコースはありません。",
  "Explore all resources or validate your skills with a scenario check.":
    "すべてのリソースを見るか、シナリオ問題でスキルを確認しましょう。",
  "Browse all resources": "すべてのリソースを見る",
  "Independent editorial recommendations. Not affiliated with DeepLearning.AI. Availability and pricing are set by the provider. Completion is self-reported and does not verify ability.":
    "独自の編集に基づく推薦であり、DeepLearning.AIとの提携はありません。提供状況と価格は提供元が決定します。修了は自己申告であり、能力を認定するものではありません。",
  "Catalog details checked {date}": "コース情報の確認日：{date}",
  "Showing the {shown} best matches of {total}.":
    "全{total}件のうち、関連性の高い{shown}件を表示。",
} satisfies Messages;
