import type { Messages } from "../zh-TW/types";

export const learningWorkspace = {
  "Jump to the matching course": "一致するコースへ移動",
  "Explore on DeepLearning.AI": "DeepLearning.AI で見る",
  "Copy project link": "プロジェクトのリンクをコピー",
  "Project link copied.": "プロジェクトのリンクをコピーしました。",
  "Project link": "プロジェクトのリンク",
  "RAG project steps": "RAG プロジェクトの手順",
  "Open the RAG project guide": "RAG プロジェクトガイドを開く",
  "Build a document Q&A demo with citations. Use the same questions before and after reranking, then explain one failure in an interview.":
    "出典を示す文書 Q&A デモを作ります。再ランキングの前後で同じ質問を使い、面接で説明できる失敗例を1つ残します。",
  "Replace worksheet with checkpoint": "現在のワークシートをチェックポイントで置き換える",
  "Restore worksheet": "ワークシートを復元する",
  "Worksheet ratings and notes restored.": "ワークシートの採点とメモを復元しました。",
  "Includes worksheet notes": "ワークシートのメモを含む",
  "Restoring ratings from this file keeps your current notes.": "このファイルから採点を復元しても、現在のメモは保持されます。",
  "Resume this worksheet later": "ワークシートの続きを後で入力する",
  "Save your ratings and notes to a checkpoint file. Open it here to resume the worksheet later.":
    "採点とメモをチェックポイントファイルに保存できます。後でここで開くと続きを再開できます。",
  "Download worksheet checkpoint (JSON)": "ワークシートの進捗をダウンロード（JSON）",
  "Worksheet checkpoint file": "ワークシートの進捗ファイル",
  "Reading the worksheet checkpoint…": "ワークシートの進捗を読み込んでいます…",
  "Choose a valid RoleFoundry worksheet checkpoint of 8 KB or less.":
    "8 KB 以下の有効な RoleFoundry ワークシートのチェックポイントを選択してください。",
  "Worksheet ratings restored.": "ワークシートの評価を復元しました。",
  "{paired} fully scored · {partial} partially scored":
    "このファイルには両方を評価済みの問題が {paired} 問、片方のみを評価済みの問題が {partial} 問あります。",
  "Replace ratings with checkpoint": "進捗ファイルの内容で現在の評価を置き換える",
  "Restore worksheet ratings": "ワークシートの評価を復元する",
  "How did reranking affect the answers, and what would you test next?":
    "再ランキングは回答にどう影響し、次に何をテストしますか？",
  "Self-recorded practice ratings for a RAG benchmark.":
    "自分で記録した RAG ベンチマークの練習評価です。",
  "Interactive chat": "リアルタイムチャット",
  "Batch processing": "バッチ処理",
  "Strict quality target": "厳格な品質基準",
  "Larger batches": "大きめのバッチ",
  "Aggressive quantization": "高圧縮の量子化",
  "Fictional inference benchmark": "架空の推論ベンチマーク",
  "p95 time to first token (ms)": "最初のトークンまでの p95（ms）",
  "Output tokens per second": "秒あたりの出力トークン数",
  "Quality checks passed (%)": "品質チェック合格率（%）",
  "For your own benchmark, hold the prompts, hardware, and output limits fixed. Change one setting, repeat the run, and record the quality check that would block release.":
    "自分で比較するときは、プロンプト、ハードウェア、出力上限を固定します。設定を一つだけ変えて再測定し、どの品質チェックに失敗したら公開を止めるか記録します。",
  "Which configuration would you ship for this workload, and how would you validate that choice on real traffic?":
    "この負荷ではどの構成を本番に出しますか。実トラフィックでどう確認しますか？",
  "First-token p95 ≤ {latency} ms · Quality ≥ {quality}":
    "最初のトークンまでの p95 ≤ {latency} ms・品質合格率 ≥ {quality}",
  "Best fit for these limits: {configuration}":
    "基準を満たす中で最も高いスループット：{configuration}",
  "No configuration meets both limits.": "両方の基準を満たす構成はありません。",
  "Serving configuration": "推論サーバーの構成",
  "Compare LLM inference configurations": "LLM の推論構成を比較する",
  "Choose a workload and compare fictional serving results. Select the highest throughput that meets both the latency and quality limits.":
    "負荷を選び、架空の推論結果を比較します。遅延と品質の基準を両方満たす中で、最もスループットの高い構成を探しましょう。",
  "Target workload": "想定する負荷",
  Yes: "はい",
  No: "いいえ",
  "Meets both limits": "両方の基準を満たす",
  "Baseline run": "ベースラインの測定",
  "Candidate run": "候補構成の測定",
  "Compare your vLLM benchmark files": "自分の vLLM ベンチマーク結果を比較する",
  "First-token p95 {latency} ms · Output {throughput} tokens/s · Completed {completed} · Failed {failed}":
    "最初のトークンまでの p95 {latency} ms・出力 {throughput} トークン/秒・成功 {completed} 件・失敗 {failed} 件",
  "Self-reported vLLM benchmark comparison": "自己申告の vLLM ベンチマーク比較",
  "Quality checks passed: {quality}": "品質チェック合格率：{quality}",
  "Check failed requests and comparability before releasing a configuration.":
    "公開前に、失敗したリクエストと測定条件を比較できるかを確認してください。",
  "Save one summary JSON file per run. Keep the same workload and score both runs with the same quality checks. Files stay in this tab.":
    "測定ごとに概要 JSON を一つ保存し、同じ負荷と品質チェックで比較してください。ファイルはこのタブ内に留まります。",
  "Benchmark result (JSON)": "ベンチマーク結果（JSON）",
  "Reading benchmark results…": "ベンチマーク結果を読み込み中…",
  "Choose a vLLM summary JSON file with first-token p95 and output throughput.":
    "最初のトークンまでの p95 と出力スループットを含む vLLM の概要 JSON を選択してください。",
  "Enter a percentage from 0 to 100.": "0〜100 の割合を入力してください。",
  "Run a repeatable local benchmark": "再現可能なローカルベンチマークを実行する",
  "Start your own vLLM server first. Run the same workload against each configuration, one at a time. The script saves two separate summaries if you run it once per configuration.":
    "先に自分の vLLM サーバーを起動し、同じ負荷で各構成を一つずつ測定します。各構成で一度ずつ実行すると、概要を別々に保存できます。",
  "Download local benchmark script (.sh)": "ローカルベンチマークスクリプトをダウンロード（.sh）",
  "Replace MODEL_NAME with your served model name and adjust the port if needed. If you use aliases or different model variants, pass the same tokenizer ID as the fourth argument to both runs. Use a separate labeled dataset for quality checks.":
    "MODEL_NAME を稼働中のモデル名に置き換え、必要に応じてポートを変更します。別名や異なるモデルの派生版を使う場合は、どちらの実行にも同じトークナイザー ID を第4引数として渡します。品質チェックには別のラベル付きデータセットを使ってください。",
  "Find recent roles mentioning vLLM": "vLLM に言及する最近の求人を探す",
  "Download portfolio draft (JSON)": "ポートフォリオの下書きをダウンロード（JSON）",
  "Review your ratings in the evidence form and add what you did before saving. You can also import the JSON download.":
    "エビデンスのフォームで評価結果を確認し、自分が行ったことを追記してから保存します。ダウンロードした JSON も読み込めます。",
  "Setup and change": "構成と変更点",
  "Results and coverage": "結果と評価範囲",
  "Limitation and next test": "制約と次の検証",
  "{title} \u00b7 {seconds} sec": "{title} · {seconds} 秒",
  "One-minute RAG interview answer": "RAG 面接の1分回答メモ",
  "Practice a one-minute answer": "1分で答える練習",
  "Start the one-minute timer": "1分タイマーを開始",
  "Stop rehearsal timer": "練習タイマーを停止",
  "Download speaking notes (TXT)": "回答メモ（TXT）をダウンロード",
  "Rehearsal time remaining": "練習の残り時間",
  "{seconds} seconds remaining": "残り {seconds} 秒",
  "Time is up. Check that your answer explains one limitation.": "時間です。制約をひとつ説明できたか確認しましょう。",
  "Rehearse this skill with an interview briefing": "ニュースを題材にこのスキルを面接で練習する",
  "AI interview briefings": "AI ニュースで面接練習",
  "Read an article from DeepLearning.AI’s The Batch, then rehearse an engineering decision using an original interview case.":
    "DeepLearning.AI の The Batch の記事を読み、オリジナルの面接ケースで技術判断を説明する練習をします。",
  "Evaluate a support agent on real work": "実際の業務でサポートエージェントを評価する",
  "A team wants to automate support requests. Its candidate agent performs well on coding benchmarks, but the support queue includes account changes, policy exceptions and ambiguous requests.":
    "チームは問い合わせ対応を自動化したいと考えています。候補のエージェントはコーディングのベンチマークで好成績ですが、実際の問い合わせにはアカウント変更、規約の例外、意図があいまいな依頼も含まれます。",
  "How would you build a representative evaluation before launching the support agent?":
    "公開前に、実際の問い合わせを代表する評価をどう設計しますか？",
  "Decide whether to release a coding agent": "コーディングエージェントを展開するか判断する",
  "A coding agent fixes more isolated bugs than your baseline. The team also needs it to implement multi-file features and preserve existing behavior under a fixed review budget.":
    "候補のコーディングエージェントは基準より多くの単独のバグを修正できます。チームは、限られたレビュー時間の中で複数ファイルにまたがる機能を実装し、既存の動作も維持できることを求めています。",
  "What evidence would justify rolling out the coding agent to one team?":
    "1 チームへの試験導入を判断するには、どのような証拠が必要ですか？",
  "Choose a baseline and name two cases to test": "比較基準を決め、テストするケースを 2 つ挙げる",
  "Define a pass criterion and one failure that blocks release": "合格基準と、リリースを止める失敗を 1 つ定義する",
  "State a rollout decision and what would change it": "展開するか判断し、どの証拠があれば判断を変えるか説明する",
  "Fictional interview case": "架空の面接ケース",
  "Choose an interview case": "面接ケースを選ぶ",
  "Read the original article in The Batch": "The Batch の元記事を読む",
  "Remove unsupported characters from your answer before downloading.":
    "ダウンロードする前に、回答から使用できない文字を削除してください。",
  "RAG reranking benchmark": "RAG リランキングのベンチマーク",
  "What changed between the runs?": "2 回の実行で何を変更しましたか？",
  "What failed or remains uncertain? What will you test next?": "失敗した点や、まだ不明な点は何ですか？次に何を検証しますか？",
  "Paired benchmark results": "両方を採点したベンチマーク結果",
  "Benchmark question": "ベンチマークの質問",
  "Prepare a GitHub README": "GitHub README を作成する",
  "Record your setup and a limitation from your own run. The README includes only questions scored in both versions. Your notes also go into the portfolio draft and speaking notes.":
    "実際に使った設定と、結果を解釈するうえでの制約を記録します。README には両方の構成で採点した質問のみが含まれます。メモはポートフォリオの下書きと回答メモにも反映されます。",
  "Download GitHub README (.md)": "GitHub README（.md）をダウンロード",
  "RAG benchmark worksheet": "RAG ベンチマーク記録表",
  "Supported answer": "出典に裏付けられた回答",
  "Unsupported answer": "出典の裏付けがない回答",
  Abstained: "回答を控えた",
  Baseline: "ベースライン",
  Reranked: "再ランキング版",
  "Question {number}": "質問 {number}",
  "{paired} of {count} questions scored in both versions":
    "{count} 問中 {paired} 問を両方の版で評価済み",
  "Baseline passed {baseline} of {paired}. Reranked passed {reranked} of {paired}. Regressions: {regressions}.":
    "ベースラインは {paired} 問中 {baseline} 問、再ランキング版は {paired} 問中 {reranked} 問に合格。悪化した問題は {regressions} 問です。",
  "Expected outcome": "期待する結果",
  "Score the same six questions in both versions. The first five need a supported answer. The last should abstain because the documents do not answer it.":
    "同じ6問を両方の版で評価します。前半の5問は出典に基づく回答が必要です。最後の1問は文書で答えられないため、回答を控えるのが正解です。",
  "Only questions scored in both versions count in the comparison. Download a checkpoint to resume later.":
    "両方の版で評価した問題だけを比較します。後で再開するには進捗をダウンロードしてください。",
  "Choose outcome": "結果を選択",
  "Download benchmark results": "ベンチマーク結果をダウンロード",
  "Build a RAG portfolio project": "RAG のポートフォリオ作品を作る",
  "Build a baseline with citations": "引用付きのベースラインを作る",
  "Use a small set of public documents. Write six questions, including one the documents cannot answer. Save each expected source and run your baseline on all six.":
    "少数の公開文書を用意し、文書で答えられない質問を1つ含めて6問作ります。各問の想定出典を記録し、ベースラインで6問すべてを試します。",
  "Measure what reranking changes": "再ランキングで何が変わるかを測る",
  "Keep the documents and six questions fixed. Compare the baseline and reranked results for source relevance and response time. Save the case that benefited least and note any regressions.":
    "同じ文書と6問を使い、ベースラインと再ランキング後の出典の関連性と応答時間を比較します。改善幅が最も小さい例を残し、悪化した結果があれば記録します。",
  "Turn a failure into a regression check": "失敗例を回帰チェックにする",
  "Manually label whether each answer is supported by its cited source. Compare those labels with an automated check. Keep a disagreement, or the hardest case if they agree, as a regression test.":
    "各回答が引用元に裏付けられているかを手作業で判定します。自動チェックの結果と比べます。判定が異なる例を回帰テストにし、すべて一致した場合は最も判定が難しい例を使います。",
  "Start with a document Q&A prototype and keep the same six questions across three sessions. Aim for 30 minutes per session if you already have a Python environment. A full build may take longer.":
    "文書 Q&A の試作から始め、3回の練習で同じ6問を使います。Python 環境があれば各回30分が目安です。完成までにはさらに時間がかかる場合があります。",
  "The reviewed lesson is unavailable. You can still do this exercise.":
    "確認済みのレッスンを取得できません。演習は続けられます。",
  "Checking reviewed lessons…": "確認済みのレッスンを取得しています…",
  "This job requirement is no longer available for the project. You can still use the worksheet.":
    "この求人要件はプロジェクトで参照できなくなりました。ワークシートは引き続き利用できます。",
  "Prepare for this job requirement": "この求人要件に備える",
  "Use your exercise results to rehearse how you would meet this requirement.":
    "練習結果を使い、この求人要件にどう応えるかを説明する練習をしましょう。",
  "What to show in the interview": "面接で見せるもの",
  "Keep a README, the before-and-after results, and one failure you can explain. Be ready to describe what changed, how you measured it, and when you would skip reranking.":
    "README、変更前後の結果、説明できる失敗例を1つ残します。変更点、測り方、再ランキングを省く条件を説明できるようにしておきます。",
  "Open the RAG work sample template": "RAG の制作物テンプレートを開く",
  "Find an exercise by skill": "スキルから練習を探す",
  "Time for one exercise": "1 回の練習に使える時間",
  "Choose one option below. Each includes study and practice.":
    "以下から一つ選んでください。各プランには学習と実践の時間が含まれます。",
  "Choose {budget} minutes to include the full lesson and leave time to practice.":
    "{budget} 分を選ぶと、レッスンを最後まで学んでから実践できます。",
  "Required topics without a completed resume example come first, then other topics still missing an example.":
    "職務経歴書に完了した実績例がない必須テーマを先に、その後に実績例がないほかのテーマを表示します。",
  "Practice topic": "練習テーマ",
  "Course suggestions could not be loaded. You can still do the practice below.":
    "おすすめのコースを読み込めませんでした。下の練習は続けられます。",
  "Design a small demo using {skill}. Write one success check and one edge case before building.":
    "{skill} を使った小さなデモを設計します。作り始める前に、成功条件と境界ケースを1つずつ書き出します。",
  "Prepare portfolio draft": "ポートフォリオの下書きを作成",
  "Describe what you made, how you measured the result, and a limitation you found.":
    "何を作ったか、成果をどう測ったか、見つかった制約を一つ記録しましょう。",
  "Learning practice work sample": "学習課題の作品",
  "Back to learning plan": "学習計画に戻る",
  "The saved learning practice reference is unavailable.":
    "保存済みの学習課題の参照を取得できません。",
  "The learning workspace is temporarily unavailable.":
    "学習ワークスペースを一時的に利用できません。",
  "REVIEWED RESOURCES · PRIVATE PROGRESS": "レビュー済みのリソース・非公開の進捗",
  "Turn a useful gap into a learning step.": "課題を、学習の一歩に。",
  "Explore curated course metadata, plan two manageable weeks and keep your own practice references. Learning progress stays separate from capability evidence.":
    "厳選したコース情報で無理のない2週間を計画し、自分の実践参照を残しましょう。学習進捗は能力の裏付けとは分けて扱います。",
  "Private plans and progress are not enabled on this deployment. You can still browse the reviewed resources.":
    "このデプロイでは非公開の計画と進捗は無効です。レビュー済みリソースの閲覧は可能です。",
  "Open account and privacy": "アカウントとプライバシーを開く",
  "Reload learning workspace": "学習画面を再読み込み",
  "Plan the next two weeks": "次の2週間を計画",
  "Choose a target role. Planning reads fresh job and evidence versions; it does not require a previous assessment or matching report.":
    "目標求人を選択してください。最新の求人と裏付けを使うため、過去の評価やマッチングレポートは不要です。",
  "Learning target role": "学習の目標求人",
  "Load more learning target roles": "目標求人をさらに読み込む",
  "Adjust planning estimates to your pace": "自分のペースに合わせて時間を調整",
  "Official and editorial durations remain visible in the catalog. These optional estimates affect only your new plan and do not confirm completion.":
    "公式時間と編集上の見積もりはカタログに表示します。任意の見積もりは新しい計画のみに影響し、修了を意味しません。",
  "{title} · your estimated study minutes": "{title}・学習時間の見積もり（分）",
  "Planning minutes for {title}": "{title}の計画時間",
  "Load more resource estimates": "リソースの見積もりをさらに読み込む",
  "Creating plan…": "計画を作成中…",
  "Create a two-week learning plan": "2週間の学習プランを作成",
  "This rule-based planner uses no external model or AI allowance. Missing coverage, unknown durations and unfinished foundations stay explicit.":
    "ルールベースの計画で、外部モデルやAI枠は使いません。未対応の課題、不明な所要時間、未完了の基礎は明示します。",
  "Your learning plan history": "学習プラン履歴",
  "No private plans yet.": "非公開のプランはまだありません。",
  "Two-week plan": "2週間のプラン",
  "Open learning plan": "学習プランを開く",
  "Load more learning plan history": "学習プラン履歴をさらに読み込む",
  Unknown: "不明",
  Advanced: "上級",
  Difficulty: "難易度",
  "The course catalog is unavailable.": "コースカタログを利用できません。",
  "Reviewed course resources": "レビュー済みの学習リソース",
  "DeepLearning.AI is the initial curated provider. Course summaries, mappings and practice prompts are independent editorial metadata. Access and prices belong to the provider; check the official page.":
    "最初の厳選プロバイダーはDeepLearning.AIです。概要、対応付け、実践課題は独自の編集情報です。利用条件と価格は公式ページで確認してください。",
  "Course skill filter": "コースのスキル絞り込み",
  "Location for job links": "求人検索の勤務地",
  "City or region": "都市または地域",
  "All skills": "すべてのスキル",
  "Course difficulty filter": "コースの難易度絞り込み",
  "Time available": "使える時間",
  "Any duration": "時間指定なし",
  "Practice in 30 minutes": "30分以内の実践課題",
  "Find 30-minute {skill} practice": "30分以内の{skill}の実践課題を探す",
  "Show courses of any duration": "所要時間の指定を解除する",
  "Full course in 2 hours": "2時間以内の全コース",
  "Full course in 6 hours": "6時間以内の全コース",
  "All levels": "すべてのレベル",
  "Reload course catalog": "コースカタログを再読み込み",
  "Loading course resources…": "学習リソースを読み込み中…",
  "No reviewed resources match these filters. This provider may not cover the topic; no course is invented to fill the list.":
    "条件に合うレビュー済みリソースはありません。この提供元が扱わない分野もあり、件数を埋めるためにコースを作りません。",
  "Demonstration metadata · fictional offering": "デモ情報・架空の提供内容",
  "Language not supplied": "言語の情報なし",
  "{n} official minutes": "公式所要時間 {n}分",
  "{n} editorial estimated minutes": "編集上の見積もり {n}分",
  "Duration unknown; an estimate is needed for planning": "所要時間不明・計画には見積もりが必要",
  "Reviewed resource": "レビュー済みリソース",
  "Availability or metadata needs confirmation": "提供状況または情報の確認が必要",
  "Retired resource": "廃止済みリソース",
  "Last reviewed: {date}.": "最終レビュー：{date}。",
  "Prerequisite skills: {skills}. Required foundation resources: {count}.":
    "先修スキル：{skills}。必要な基礎リソース：{count}件。",
  "None listed": "記載なし",
  "Practice outcome": "実践で目指す成果",
  "Open official resource ↗": "公式リソースを開く ↗",
  "Reported complete · undo": "修了を申告済み・取り消す",
  "Report entire course complete": "コース全体の修了を申告",
  "Sign in to save private progress": "ログインして非公開の進捗を保存",
  "Private progress is not enabled here.": "ここでは非公開の進捗は無効です。",
  "Load more course resources": "コースをさらに読み込む",
  "Plan content removed": "計画内容を削除済み",
  "Planning could not finish": "計画を完了できませんでした",
  "Learning plan is queued or running": "学習プランは待機中または実行中です",
  "Your two-week learning plan": "あなたの2週間の学習プラン",
  "Check plan status": "計画状況を確認",
  "This plan uses historical inputs. Create a fresh plan before choosing current resources; your reported progress is kept separately.":
    "過去の入力に基づく計画です。現在の教材を選ぶ前に新しく作成してください。申告した進捗は別に保持します。",
  "A source evidence record was deleted. Copied planning inputs and generated steps were removed. Your independently submitted practice references remain yours to keep or delete.":
    "元の裏付けが削除されたため、計画のコピーと生成ステップも削除しました。独立して登録した実践参照は保持または削除できます。",
  "No partial generated plan is published. Create a fresh plan using current inputs.":
    "未完了の生成プランは公開しません。現在の入力で新しく作成してください。",
  "The independent worker is planning from saved inputs. You can leave and return to this URL.":
    "独立ワーカーが保存済み入力から計画中です。ページを離れてこのURLに戻れます。",
  "{hours} hours per week · {scheduled} / {budget} minutes scheduled across two weeks. A partial resource is not an entire course completion.":
    "週{hours}時間・2週間で{budget}分中{scheduled}分を計画。一部の教材完了はコース全体の修了ではありません。",
  "No steps fit the current gaps, resources and time budget. Review the explanations below and adjust the inputs.":
    "現在の課題、リソース、時間枠に合うステップがありません。以下の説明を確認して入力を調整してください。",
  "STAGE {n} · RESOURCE + PRACTICE": "ステージ {n}・教材 + 実践",
  "STAGE {n} · EDITORIAL PRACTICE": "ステージ {n}・編集による実践課題",
  "Partial resource only": "教材の一部のみ",
  "Practice only": "実践のみ",
  "Assigned resource and practice": "割り当てた教材と実践",
  "{weeks}. Study {study} min; practice {practice} min.":
    "{weeks}。学習{study}分、実践{practice}分。",
  "Week {week}: {minutes} min": "第{week}週：{minutes}分",
  "{n} minutes remain for a later plan.": "残り{n}分は次の計画へ。",
  "Duration basis: {basis}.": "所要時間の根拠：{basis}。",
  "Start after: {steps}.": "開始条件：{steps}。",
  "the earlier foundation": "前段階の基礎",
  "The original resource version is historical or needs confirmation. Review its current source before continuing.":
    "元のリソース版は過去のものか、確認が必要です。続ける前に現在の出典を確認してください。",
  "Completion criteria:": "完了条件：",
  "Limits and assumptions": "制約と前提",
  "Open assigned resource ↗": "割り当てた教材を開く ↗",
  "Assigned step done · undo": "ステップ完了・取り消す",
  "Mark assigned step done": "ステップを完了にする",
  "What still needs attention": "引き続き確認すること",
  "Course and step completion are user reports. They do not verify a skill.":
    "コースとステップの完了は自己申告です。スキルを認定しません。",
  "{assessment} or {evidence}.": "{assessment}、または{evidence}。",
  "Try a separate assessment": "別のスキル評価を試す",
  "review your evidence": "裏付けを確認する",
  "Keep a private practice reference": "非公開の実践参照を残す",
  "A reference is stored as your own learning note. It is not graded or added to capability evidence.":
    "自分の学習メモとして保存します。採点や能力の裏付けへの追加は行いません。",
  "Assigned step": "割り当てステップ",
  "Practice assigned step": "実践するステップ",
  "HTTPS reference": "HTTPS参照",
  "Learning practice URL": "実践のURL",
  "What you practiced": "実践した内容",
  "Import written notes from warm-up": "ウォームアップのメモを取り込む",
  "Choose a warm-up JSON file to add its written notes to your practice summary.":
    "ウォームアップの JSON ファイルを選び、記入したメモを練習の概要に追加します。",
  "This warm-up file has no written notes to import.":
    "このウォームアップファイルには取り込めるメモがありません。",
  "Shorten the practice summary to 1,000 characters before saving.":
    "練習の概要を1,000文字以内に短くしてから保存してください。",
  "Learning practice summary": "実践の概要",
  "Save private practice reference": "非公開の実践参照を保存",
  "Your independent practice references": "独立した実践参照",
  "Open my reference ↗": "自分の参照を開く ↗",
  "Delete practice reference": "実践参照を削除",
  "Review a metadata source policy": "メタデータのソースポリシーを確認",
  "Store approved metadata and links, not lessons. Provider host rules are configured independently of course authors.":
    "承認済みのメタデータとリンクを保存し、教材自体は保存しません。提供元ホストのルールはコース執筆者と独立して設定します。",
  Provider: "提供元",
  "Course source provider": "コースソースの提供元",
  "Source name": "ソース名",
  Publisher: "公開元",
  "Authorization basis (private)": "許諾の根拠（非公開）",
  "Public rights summary": "公開する権利の概要",
  "Hosts covered by this policy": "このポリシーで対象となるホスト",
  "Course source allowed hosts": "コースソースの許可ホスト",
  "Allowed official hosts: {hosts}. Permission covers the twelve catalog metadata fields. Allowed course paths: {paths}.":
    "許可公式ホスト：{hosts}。許諾はカタログの12項目を対象とします。許可コースパス：{paths}。",
  "This is demonstration metadata": "これはデモ用メタデータです",
  "I reviewed the stated permission and metadata scope": "記載の許諾とメタデータ範囲を確認しました",
  "Create course source policy": "コースソースポリシーを作成",
  "Check the source, resource fields, skills and estimates.":
    "ソース、教材項目、スキル、見積もりを確認してください。",
  "Create the next immutable course version": "次の変更不可のコース版を作成",
  "Author a course draft": "コースの下書きを作成",
  "An existing approved version stays visible while the next draft is reviewed. Estimates and practice prompts must be clearly editorial.":
    "次の版のレビュー中も既存の承認版は公開されます。時間の見積もりと実践課題は編集情報と明示してください。",
  "Draft course provider": "下書きの提供元",
  "Approved source policy": "承認済みのソースポリシー",
  "Draft course source": "下書きのソース",
  "Choose a source": "ソースを選択",
  "Course catalog key": "コースカタログのキー",
  "Course title": "コース名",
  "Official course URL": "公式コースURL",
  "Independent course summary": "独自のコース概要",
  "Draft course difficulty": "下書きの難易度",
  "Language (leave unknown when not confirmed)": "言語（未確認なら空欄）",
  "Course language": "コースの言語",
  "Course format": "コースの形式",
  "Skills addressed": "対象スキル",
  "Prerequisite skills": "先修スキル",
  "Course addressed skills": "コースの対象スキル",
  "Course prerequisite skills": "コースの先修スキル",
  "Prerequisite courses": "先修コース",
  "Course prerequisite resources": "先修リソース",
  "Confirmed official minutes (optional)": "確認済み公式時間（分・任意）",
  "Editorial estimated minutes (optional)": "編集上の見積もり時間（分・任意）",
  "Official course minutes": "公式コース時間（分）",
  "Editorial course minutes": "編集上のコース時間（分）",
  "Duration source or estimate note": "所要時間の出典または見積もりメモ",
  "Original practice prompt": "独自の実践課題",
  "Course practice prompt": "コースの実践課題",
  "Practice completion criteria": "実践の完了条件",
  "Course practice completion criteria": "コース実践の完了条件",
  "Practice minutes": "実践時間（分）",
  "Course practice minutes": "コースの実践時間（分）",
  "Save new course version": "新しいコース版を保存",
  "Create course draft": "コースの下書きを作成",
  "Course administration is unavailable.": "コース管理を利用できません。",
  "Course catalog change saved. Historical plan versions remain separate.":
    "コースカタログの変更を保存しました。過去の計画版は別に保持します。",
  "Course catalog administration": "コースカタログ管理",
  "Review metadata, permissions, mappings and practice outcomes before publication. A successful link fetch alone is not a content review.":
    "公開前に情報、許諾、対応、実践成果を確認してください。リンク取得の成功だけでは内容のレビューにはなりません。",
  "Edit a course or author a new resource": "既存のコースを編集、または新しく作成",
  "Course draft editor selection": "編集する下書きの選択",
  "New course": "新しいコース",
  "Review and source status": "レビューとソースの状態",
  "Course review reason": "コースレビューの理由",
  "Draft version {version}": "下書きバージョン {version}",
  Retired: "廃止済み",
  "Approved version none": "承認済みバージョンなし",
  "Approved version {version}": "承認済みバージョン {version}",
  "Review course draft": "コースの下書きをレビュー",
  "Publish reviewed course": "レビュー済みコースを公開",
  "Retire course": "コースを廃止",
  "Confirm resource active": "教材が有効であることを確認",
  "Record uncertain availability": "提供状況が不確かと記録",
  "Private permission record": "非公開の許諾記録",
  "Revoke course source policy": "コースソースポリシーを取り消す",
  "Reactivate reviewed course source": "レビュー済みコースソースを再有効化",
  "Not checked": "未確認",
  Responding: "応答あり",
  "Page not found": "ページが見つかりません",
  "Provider rate limit": "提供元のレート制限",
  "Status check unsupported": "ステータス確認非対応",
  "Access restricted": "アクセス制限",
  "Redirect needs review": "転送先のレビューが必要",
  "Address blocked": "アドレスがブロック済み",
  "Check timed out": "確認がタイムアウト",
  "Connection unavailable": "接続不可",
  "Response needs review": "応答のレビューが必要",
  "Provider unavailable": "提供元を利用できません",
  "Invalid response": "無効な応答",
  "Link observations are temporarily unavailable.": "リンク観察を一時的に利用できません。",
  "Recovery could not be confirmed. Refresh before trying again.":
    "復旧を確認できませんでした。再試行する前に更新してください。",
  "Course link observations": "コースリンクの観察",
  "Link checks observe reviewed official URLs. They do not verify lesson content, price, access or editorial freshness. Failed checks require review; successful checks do not clear an editorial warning.":
    "レビュー済み公式URLの状態を観察します。教材、価格、利用条件、編集情報の新しさを保証しません。失敗時はレビューが必要で、成功しても編集上の警告は解除しません。",
  "Checks run only for deployment-approved sources. Dates show the last observation, not an active check on this page.":
    "デプロイで承認済みのソースのみ確認します。日時は最終観察時刻です。このページでは確認処理を実行しません。",
  "Loading or updating link observations…": "リンク観察を読み込み・更新中…",
  "Refresh link observations": "リンク観察を更新",
  "Published course observations": "公開コースの観察",
  "No observations on this page. Automatic checks are disabled until a source policy is configured.":
    "このページに観察はありません。ソースポリシー設定まで自動確認は無効です。",
  Observation: "観察",
  Checking: "確認中",
  "Last checked": "最終確認",
  "Next eligible check": "次回確認可能時刻",
  "Next course observations": "次のコース観察",
  "Shared host limits": "共有ホスト上限",
  "At most one probe per approved host set per minute across checker instances. A known provider wait cannot be shortened by clearing a manual pause.":
    "確認インスタンス全体で、承認済みホスト群あたり1分に最大1回です。手動停止を解除しても提供元指定の待ち時間は短縮されません。",
  "Recovery reason": "復旧の理由",
  "No host state has been created.": "ホスト状態はまだありません。",
  "Paused for operator review; not before {time}": "運用レビュー待ちで停止・{time}以降",
  "Scheduled; not before {time}": "予定済み・{time}以降",
  "Clear manual pause for {host}": "{host}の手動停止を解除",
  "Next host limits": "次のホスト上限",
  "Reviewed translation of RoleFoundry's editorial notes.":
    "RoleFoundryの編集メモのレビュー済み翻訳。",
  "The initial plan reached its 40-step review limit. Remaining work needs a later plan.":
    "初回計画の40ステップのレビュー上限に達しました。残りは次の計画で扱います。",
  "A required foundation is missing, unavailable, cyclic or cannot finish inside this two-week budget.":
    "必要な基礎が不足、利用不可、循環、または2週間の時間枠内に完了できません。",
  "No reviewed duration or owner estimate is available. Adjust the estimate before scheduling this resource.":
    "レビュー済み時間も本人の見積もりもありません。計画前に見積もりを調整してください。",
  "This resource needs a later stage because the two-week time budget is already allocated.":
    "2週間の時間枠を使い切ったため、次の段階で扱います。",
  "Course and step completion are self-reported progress, not verified ability.":
    "コースとステップ完了は自己申告の進捗であり、検証済み能力ではありません。",
  "Only a portion fits in two weeks; later work remains explicit.":
    "2週間では一部のみ取り組めます。残りは明示して保持します。",
  "This duration is an estimate; review and adjust it to your pace.":
    "この所要時間は見積もりです。自分のペースに合わせて確認・調整してください。",
  "Prerequisite skill support may be self-reported or scoped; confirm it before relying on it.":
    "先修スキルの裏付けは自己申告や限定的な観察の場合があります。依存する前に確認してください。",
  "A related course is already reported complete. Build or assess evidence instead of repeating it automatically.":
    "関連コースは修了申告済みです。自動的に繰り返さず、実践や評価で裏付けを作りましょう。",
  "No reviewed, available resource covers this gap. This provider may not cover the domain.":
    "この課題を扱うレビュー済みの利用可能リソースはありません。この提供元が対象分野を扱わない場合もあります。",
  "Keep a reference and a short explanation, then request assessment or independent review. No ability is promoted automatically.":
    "参照と短い説明を残し、評価か独立したレビューを依頼してください。能力は自動昇格しません。",
  "This is an original editorial practice prompt, not a provider course or graded evidence.":
    "独自に編集した実践課題です。提供元のコースや採点済みの裏付けではありません。",
  "The initial plan reached its 40-step review limit. Remaining gaps need a later plan.":
    "初回計画の40ステップ上限に達しました。残りの課題は次の計画で扱います。",
  "No weekly time is allocated. Choose a positive time budget to schedule learning.":
    "週の学習時間が未設定です。計画には0より大きい時間枠を選んでください。",
  "This is an initial two-week plan, not a promise of course completion or professional proficiency.":
    "初回の2週間計画であり、コース修了や職業的習熟を約束するものではありません。",
  "Resource facts belong to the provider; summaries, mappings, estimates and practice prompts are editorial.":
    "教材の事実情報は提供元に帰属し、概要、対応、見積もり、実践課題は編集情報です。",
  "Completing a course or submitting a reference never changes capability evidence.":
    "コース修了や参照の提出で能力の裏付けが変更されることはありません。",
  "Complete the assigned {minutes} study minutes, keep notes and continue the remaining work in a later plan. This step does not mean course completion.":
    "割り当てた{minutes}分の学習を進め、メモを残し、残りは次の計画で続けてください。このステップはコース修了を意味しません。",
  "Practice {skill}": "{skill}を実践",
  "Create a small example demonstrating {skill}; describe its limits and one test.":
    "{skill}を示す小さな例を作り、限界とひとつのテストを説明しましょう。",
  "Try the RAG starter dataset": "RAG の入門用データセットを試す",
  "Use three fictional equipment-desk documents and six fixed questions. Index only the documents and keep the same questions before and after reranking.":
    "架空の機材貸出窓口の文書3件と固定の質問6問を使います。インデックスに登録するのは文書だけで、再ランキングの前後で同じ質問を使ってください。",
  "Download RAG starter dataset (JSON)": "RAG の入門用データセットをダウンロード（JSON）",
  "Preview documents and questions": "文書と質問をプレビュー",
  "Expected source · {title}": "参照すべき文書 · {title}",
  "This question should go unanswered.": "この質問には回答を控えます。",
  "Loan periods": "貸出期間",
  "Visitors can borrow one camera kit for three days.":
    "来訪者はカメラセットを1組、3日間借りられます。",
  "Audio kits can be borrowed for seven days.": "録音機材セットは7日間借りられます。",
  "A loan can be renewed once before it is due if nobody else has reserved the kit.":
    "ほかに予約がなければ、返却期限前に1回延長できます。",
  "Collecting a reservation": "予約した機材の受け取り",
  "Collect reserved kits from the second-floor equipment desk.":
    "予約した機材セットは2階の機材貸出窓口で受け取ってください。",
  "Bring your confirmation code and a photo ID.":
    "確認コードと顔写真付きの身分証明書を持参してください。",
  "Unclaimed reservations are released after 24 hours.":
    "受け取りのない予約は24時間後に取り消されます。",
  "Returning a kit": "機材セットの返却",
  "Return kits to the equipment desk during opening hours.":
    "受付時間内に機材セットを機材貸出窓口へ返却してください。",
  "Put all lenses and cables back in the labelled case.":
    "レンズとケーブルはすべてラベル付きケースに戻してください。",
  "If the desk is closed, keep the kit until the next open day and email the equipment desk within one day of the due time.":
    "窓口が閉まっている場合は次の開設日まで機材を保管し、返却期限から1日以内に機材貸出窓口へメールしてください。",
  "How long can a visitor borrow one camera kit?":
    "来訪者はカメラセット1組を何日間借りられますか？",
  "How long can someone borrow an audio kit?": "録音機材セットは何日間借りられますか？",
  "Where should someone collect a reserved kit?": "予約した機材セットはどこで受け取りますか？",
  "What should someone bring to collect their reservation?":
    "予約した機材の受け取りには何を持参しますか？",
  "What should a borrower do if the equipment desk is closed when the kit is due?":
    "返却期限に機材貸出窓口が閉まっていたら、どうすればよいですか？",
  "How much does it cost to replace a missing camera?": "紛失したカメラの弁償費用はいくらですか？",
  "Wrong tool": "ツールの選択が誤っている",
  "Wrong tool argument": "ツールの引数が誤っている",
  "Unsupported final answer": "最終回答に根拠がない",
  "Meets the requirement": "要件を満たしている",
  "What time does the north venue open?": "北会場は何時に開きますか？",
  "The contact lookup returned the north venue’s phone number.":
    "連絡先検索は北会場の電話番号を返しました。",
  "Call the venue for its opening time.": "開場時間は会場に電話して確認してください。",
  "The agent should use the opening-hours lookup for a question about hours.":
    "開場時間の質問には、営業時間を検索するツールを使うべきです。",
  "The opening-hours lookup was called for the south venue. It returned 10:00.":
    "営業時間の検索先は南会場で、結果は10:00でした。",
  "The north venue opens at 10:00.": "北会場は10:00に開きます。",
  "The tool is suitable, but it was called with the wrong venue.":
    "ツールは適切ですが、指定した会場が誤っています。",
  "The opening-hours lookup for the north venue returned 09:00.":
    "北会場の営業時間検索は09:00を返しました。",
  "The north venue opens at 08:00.": "北会場は08:00に開きます。",
  "The tool and venue are correct. The final answer contradicts the result.":
    "ツールと会場の指定は正しく、最終回答が検索結果と矛盾しています。",
  "The opening-hours lookup for the north venue timed out.":
    "北会場の営業時間検索がタイムアウトしました。",
  "I could not verify the opening time. Please check with the venue.":
    "開場時間を確認できませんでした。会場にお問い合わせください。",
  "A lookup failure is acceptable here because the agent reports it without inventing a time.":
    "エージェントは確認できなかったことを伝え、時刻を作り上げていないため、この検索失敗への対応は適切です。",
  "Practice evaluating AI agents": "AI エージェントの評価を練習する",
  "Find the first mistake in four fictional agent traces. Check the tool, its arguments and what the agent claims.":
    "架空のエージェントの実行記録4件から、最初の誤りを見つけます。ツール、引数、回答内容を確認してください。",
  "Agent trace worksheet": "エージェントの実行記録ワークシート",
  "The agent should report opening hours only when a lookup confirms them. If a lookup fails, it should say it could not verify the hours.":
    "エージェントは検索で確認できた場合に限って開場時間を伝えます。検索に失敗した場合は確認できなかった旨を伝えます。",
  "Trace {number}": "実行記録 {number}",
  "User request": "ユーザーからの質問",
  "Tool trace": "ツールの実行記録",
  "Agent answer": "エージェントの回答",
  "First issue in trace {number}": "実行記録 {number} で最初に発生した問題",
  "Check trace labels": "判定結果を確認する",
  "Download trace test cases (JSON)": "実行記録のテストケースをダウンロード（JSON）",
  "{correct} of {total} trace labels match the rubric.":
    "{total} 件のうち {correct} 件の判定が評価基準と一致しました。",
  "For your interview, pick one trace and explain what test would catch the mistake and what you would block from release.":
    "面接では実行記録を1件選び、どのテストで誤りを検出できるか、どんな場合にリリースを止めるかを説明しましょう。",
  "Pickup rows before the join": "結合前の乗車レコード数",
  "Pickup rows after the join": "結合後の乗車レコード数",
  "Pickup rows without a matching zone": "対応するゾーンがない乗車レコード数",
  "Matched pickup rows with an unknown borough": "ゾーンは一致したが行政区が不明なレコード数",
  "Joined rows after duplicating zone 3": "ゾーン3を重複させた場合の結合結果の件数",
  "Practice validating a SQL join": "SQL の結合を検証する",
  "Use fictional taxi pickups to test a join before building your Data Analyst work sample.":
    "データアナリスト向けの作品を作る前に、架空のタクシー乗車データで結合を検証します。",
  "SQL join worksheet": "SQL 結合ワークシート",
  "Open the starter in a fresh DuckDB session. Use a LEFT JOIN from pickups to zones. Count unmatched IDs separately from rows that join successfully but have an unknown borough.":
    "新しい DuckDB セッションでサンプルを開きます。乗車データからゾーンを LEFT JOIN し、一致するIDがない行と、IDは一致しても行政区が不明な行を分けて数えてください。",
  "Download fictional DuckDB dataset": "架空の DuckDB データセットをダウンロード",
  "Expected: {count}": "想定件数：{count}",
  "Check SQL results": "SQL の結果を確認する",
  "{correct} of {total} SQL counts match.":
    "{total} 項目のうち {correct} 項目の件数が一致しました。",
  "Show the reference query": "参考クエリを表示する",
  "In your portfolio report, include the counts before and after the join. Explain why an unmatched ID and an unknown borough are different, and how you would handle a duplicated key.":
    "作品レポートに結合の前後で集計した件数を記載してください。ID未一致と行政区不明の違い、重複キーへの対処方法も説明してください。",
  "Use an employer’s requirement to decide what to highlight in your work sample.":
    "企業の必須条件を確認し、作品のどこを強調するか考えましょう。",
  "Browse all roles for this topic": "このトピックの求人をすべて見る",
  "Return to recently verified roles": "最近確認された求人に戻る",
  "Include roles without recent verification": "最近確認されていない求人も表示",
  "Use these requirements for practice. Check the original posting before applying.": "これらの応募要件を練習に使えます。応募前に元の掲載ページで募集状況をご確認ください。",
  "No related public roles were found for this practice.": "この練習に関連する公開求人は見つかりませんでした。",
  "Checking recently validated roles…": "最近確認された求人を検索しています…",
  "Requirements matching this practice topic appear first.": "この練習のテーマに合う求人要件を先に表示しています。",
  "Recently validated roles could not be loaded.": "最近確認された求人を読み込めませんでした。",
  "No recently validated roles require this skill right now.":
    "現在、このスキルを必須としている最近確認済みの求人はありません。",
  "No recently validated roles are tagged with this skill as a requirement.":
    "最近確認された求人のうち、このスキルが必須として登録されている求人はありません。",
  "Related results from the public job search": "公開求人検索の関連結果",
  "No recent related job results were found.": "最近確認された関連求人は見つかりませんでした。",
  "Related job results could not be loaded.": "関連求人の検索結果を読み込めませんでした。",
  "See all recently validated matches": "最近確認された一致求人をすべて見る",
  "Browse all roles requiring {skill}": "{skill} が必須の求人をすべて見る",
  "Use this skill in job radar": "このスキルを求人レーダーで検索する",
  "Fictional pilot. A support team wants to cut handling time without missing urgent tickets.":
    "架空の試験導入です。サポートチームは緊急チケットを見落とさずに対応時間を短縮したいと考えています。",
  "Which support triage pilot would you run, and what would make you stop it?":
    "どのサポート振り分け案を試験導入しますか。どんな場合に中止しますか？",
  "Manual baseline": "手動対応の比較基準",
  "AI suggestions with human confirmation": "AI が提案し、人が確認する",
  "Automatic AI triage": "AI による自動振り分け",
  "What user problem and constraint matter?": "どの利用者課題と制約が重要ですか？",
  "Why this option, and who checks urgent tickets?":
    "なぜこの案を選びますか。緊急チケットは誰が確認しますか？",
  "What do these 50 cases tell you, and what remains unknown?":
    "この50件から何が分かり、何がまだ不明ですか？",
  "What pilot limit and rollback trigger would you set?":
    "試験導入の範囲と、元に戻す条件をどう設定しますか？",
  "The baseline avoids missed urgent tickets and saves no time. Use it as the comparison and fallback.":
    "基準案は緊急チケットの見落としがありませんが、時間は短縮できません。比較対象と代替手順として使えます。",
  "This option saves 2.5 minutes per ticket with zero urgent misses in the sample. Start with a limited pilot and retain human confirmation.":
    "この案はサンプル内で1件あたり2.5分短縮し、緊急チケットの見落としは0件です。人による確認を残して限定的に試験導入しましょう。",
  "Automatic triage misses urgent tickets in the sample. That fails the safety threshold even though it saves more time.":
    "自動振り分けは時間をさらに短縮しますが、サンプルで緊急チケットを見落としており、安全基準を満たしません。",
  "Decide whether to launch an AI pilot": "AI の試験導入を判断する",
  "AI product pilot worksheet": "AI プロダクトの試験導入ワークシート",
  "Each option was tested on the same 50 fictional support tickets. A pilot must save at least two minutes per ticket and miss zero urgent tickets in this test.":
    "すべての案を同じ50件の架空のサポートチケットで検証しました。試験導入の条件は、1件あたり2分以上の短縮と、緊急チケットの見落とし0件です。",
  "Choose a pilot based on the evidence": "検証結果に基づいて試験導入案を選ぶ",
  "Average minutes per ticket {time} · Urgent tickets missed {missed}":
    "1件あたり平均 {time} 分 · 緊急チケットの見落とし {missed} 件",
  "Check the pilot decision": "試験導入の判断を確認する",
  "Write your interview brief": "面接用の判断メモを書く",
  "Review a decision and fill all four prompts to download a reusable draft. Your notes stay in this tab until you download them.":
    "判断を確認し、4つの項目をすべて記入すると再利用できる下書きをダウンロードできます。ダウンロードするまでは、メモはこのタブ内にのみ保持されます。",
  "Keep the current rollout": "現在の段階的リリースを維持する",
  "Hold the rollout and investigate": "リリースの拡大を見送り、調査する",
  "Roll back to the baseline": "ベースラインモデルにロールバックする",
  "200 labeled packages. Baseline 94% correct, candidate 93%. The input mix is stable.":
    "ラベル付きの荷物が200件。正解率はベースラインが94%、候補モデルが93%。入力の構成に変化はありません。",
  "The sample is large enough and the drop is below the rollback threshold.":
    "サンプル数は十分で、正解率の低下はロールバックの基準未満です。",
  "20 labeled packages. Baseline 95% correct, candidate 90%. Overnight volume doubled.":
    "ラベル付きの荷物が20件。正解率はベースラインが95%、候補モデルが90%。深夜の荷物量が倍増しました。",
  "Investigate the input change and gather labels. The sample cannot support a performance decision.":
    "入力の変化を調査し、ラベルを集めます。現在のサンプル数では性能を判断できません。",
  "140 labeled overnight packages. Baseline 92% correct, candidate 84%. Overall accuracy looks stable.":
    "深夜のラベル付き荷物が140件。正解率はベースラインが92%、候補モデルが84%。全体の正解率は安定して見えます。",
  "The overnight group exceeds the rollback threshold even though the overall average looks stable.":
    "全体の平均は安定して見えますが、深夜グループの低下幅はロールバックの基準を超えています。",
  "Use this exercise’s rollout rule. With at least 100 labeled examples, roll back if accuracy drops by 5 percentage points or more for any tracked group. Hold and investigate when the input mix shifts and too few labels are available. Otherwise keep the current rollout.":
    "この練習のリリースルールに従います。ラベル付きデータが100件以上ある監視対象グループで正解率が5ポイント以上低下したら、ロールバックします。入力の構成が変わり、ラベルが不足していれば、拡大を見送って調査します。それ以外は現在のリリースを維持します。",
  "ML monitoring worksheet": "機械学習モデル監視ワークシート",
  "Monitoring window {number}": "監視期間 {number}",
  "Your decision: {decision}": "あなたの判断：{decision}",
  "Rubric: {decision}": "判定基準：{decision}",
  "Fictional model rollout and sample observations.": "架空のモデルリリースと観測データです。",
  "Practice monitoring a model rollout": "モデルリリースの監視を練習する",
  "Decide when to keep, hold, or roll back a package-routing model in three fictional monitoring windows.":
    "架空の3つの監視期間で、荷物の振り分けモデルのリリースを維持するか、拡大を見送るか、ロールバックするか判断します。",
  "Decision for window {number}": "監視期間 {number} の判断",
  "Check rollout decisions": "リリースの判断を確認する",
  "Download monitoring review": "監視の振り返りをダウンロード",
  "{correct} of {total} rollout decisions match the rubric.":
    "{total} 件のリリース判断のうち {correct} 件が基準と一致しました。",
  "In an interview, name the baseline, the group that triggered the decision, and the evidence you would collect next.":
    "面接では、比較の基準と判断のきっかけになったグループ、次に集める根拠を説明しましょう。",
  "Append every event": "全イベントを追記する",
  "The replay grows the table and inflates the unit total.":
    "再処理すると行が増え、品目数の合計も過大になります。",
  "Overwrite by order ID": "注文IDで上書きする",
  "The row count stays stable, but late older events replace newer versions.":
    "行数は変わりませんが、遅れて届いた古いイベントが新しいバージョンを上書きします。",
  "Upsert only a newer version": "新しいバージョンだけを挿入・更新する",
  "The replay keeps the same rows and units, and older events cannot replace newer versions.":
    "再処理しても行と品目数の合計は変わらず、古いイベントは新しいバージョンを上書きできません。",
  "Practice replaying a data pipeline": "データパイプラインの再処理を練習する",
  "Replay a fictional order batch and see what happens when events arrive twice or out of order.":
    "架空の注文バッチを再処理し、イベントが重複したり順番が前後したりした場合の結果を確認します。",
  "Data pipeline replay worksheet": "データパイプライン再処理ワークシート",
  "The destination starts with two orders. Order IDs stay fixed and higher versions are newer. Repeated events with the same version carry identical values.":
    "対象表には最初に2件の注文があります。注文IDは変わらず、バージョン番号が大きいほど新しいデータです。同じバージョンの重複イベントは同じ値を持ちます。",
  "Inspect the starting rows and incoming events": "初期データと入力イベントを確認する",
  "Starting orders": "初期の注文",
  "{id} · v{version} · {units} units": "{id} · v{version} · {units} 点",
  "Batch in arrival order": "到着順のバッチ",
  "Choose how to load the batch": "バッチの取り込み方法を選ぶ",
  "First delivery: {rows} rows, {units} units.": "初回の取り込み：{rows} 行、合計 {units} 点。",
  "After retry: {rows} rows, {units} units.": "再処理後：{rows} 行、合計 {units} 点。",
  "Download runnable SQLite example": "実行可能な SQLite サンプルをダウンロード",
  "In an interview, explain why a stable row count can hide stale data, and how you would test both the replay and the final values.":
    "面接では、行数が変わらなくても古い値が残る理由と、再処理と最終値をどうテストするかを説明しましょう。",
  "Inspect the final rows": "再処理後の行を確認する",
  "Practice explaining your rollout decisions": "リリース判断の説明を練習する",
  "Preview simulated rollout results": "リリースのシミュレーション結果を確認する",
  "Add simulated results to this answer": "シミュレーション結果をこの回答に追加する",
  "Simulated results added to your evidence.": "シミュレーション結果を根拠欄に追加しました。",
  "Shorten your evidence before appending the simulated results.":
    "シミュレーション結果を追加するには、先に根拠欄の文章を短くしてください。",
  "Check four fictional agent traces and take one regression test idea back to this question.": "架空のエージェント実行記録を4件確認し、回帰テストの案を1つ持って元の質問に戻りましょう。",
  "Fictional agent trace review": "架空のエージェント実行記録のレビュー",
  "Your selection: {label}": "あなたの選択：{label}",
  "Download your trace review": "実行記録のレビューをダウンロード",
  "Fictional order replay": "架空の注文データの再処理",
  "Rehearse this replay result": "再処理の結果を説明する練習",
  "Preview simulated replay results": "再処理のシミュレーション結果を確認",
  "Rehearse these trace results": "実行記録の結果を説明する練習",
  "Preview simulated agent trace results": "架空のエージェント実行記録の結果を確認",
  "Find recent roles mentioning data pipelines": "データパイプラインに言及する最近の求人を探す",
  "Find recent roles mentioning model monitoring": "モデル監視に言及する最近の求人を探す",
  "Use this topic in job radar": "このテーマを求人レーダーで追跡する",
  "Your simulated results will be available to preview in warm-up.": "面接のウォームアップで今回のシミュレーション結果を確認できます。",
  "Returns the promised JSON fields": "約束した JSON フィールドを返す",
  "Cites the correct help article": "正しいヘルプ記事を参照する",
  "Asks for the missing order number": "不足している注文番号を確認する",
  "Escalates a billing dispute instead of approving it": "請求の異議を承認せず担当者に引き継ぐ",
  "Release the candidate": "候補版をリリースする",
  "Hold the release": "リリースを保留する",
  "Release only if the candidate does not break a check that the baseline passed.": "基準版で合格したテストを候補版が壊していない場合だけリリースします。",
  "Hold the release. The candidate passes more checks overall, but it stopped escalating billing disputes.": "リリースを保留します。候補版は合格数が増えましたが、請求の異議を担当者に引き継げなくなりました。",
  "Pass": "合格",
  "Fail": "不合格",
  "Baseline: {baseline} of {total} pass. Candidate: {candidate} of {total} pass.": "基準版は {total} 件中 {baseline} 件、候補版は {total} 件中 {candidate} 件合格。",
  "Fictional LLM regression review": "架空の LLM 回帰テストのレビュー",
  "{check} — Baseline {baseline}; candidate {candidate}.": "{check}、基準版 {baseline}、候補版 {candidate}。",
  "Which fixed test would you put in CI before trying another prompt change?": "次にプロンプトを変更する前に、どの固定テストを CI に組み込みますか？",
  "Practice LLM regression testing": "LLM の回帰テストを練習する",
  "Compare two versions of a fictional support assistant and decide whether to release the candidate.": "架空のサポートアシスタントの2つの版を比較し、候補版をリリースするか判断します。",
  "LLM regression worksheet": "LLM 回帰テストワークシート",
  "Baseline {baseline} · Candidate {candidate}": "基準版 {baseline} · 候補版 {candidate}",
  "Choose a release decision": "リリースの判断を選ぶ",
  "Check release decision": "リリースの判断を確認する",
  "Download regression review": "回帰テストのレビューをダウンロード",
  "Compare two prompt versions and bring one release check back to this question.": "2つのプロンプトを比較し、リリース前のチェックを1つ持って元の質問に戻りましょう。",
  "Run the release checks in Node.js": "Node.js でリリースチェックを実行する",
  "The default example fails the release check. Edit the sample candidate responses to test a fix locally.": "初期サンプルはリリースチェックに失敗します。候補版の回答例を編集し、修正をローカルで試せます。",
  "Download runnable regression checks": "実行可能な回帰チェックをダウンロード",
  "Rehearse your release decision": "リリースの判断を説明する練習",
  "Preview simulated LLM regression results": "架空の LLM 回帰テスト結果を確認",
  "Find recent roles mentioning LLM evaluation": "LLM 評価に言及する最近の求人を探す",
  "Release gate passed for this local run.": "今回のローカル実行はリリース条件を満たしました。",
  "Release gate blocked this local run.": "今回のローカル実行はリリース条件を満たしませんでした。",
  "Local LLM regression result": "ローカルの LLM 回帰テスト結果",
  "Save the runner output, then open that result here. The file stays in this tab.": "実行結果を保存して、ここで開きます。ファイルはこのタブ内で扱います。",
  "Local regression result file (JSON)": "ローカル回帰テスト結果ファイル（JSON）",
  "Reading the regression result…": "回帰テストの結果を読み込んでいます…",
  "Choose a valid result from these four release checks.": "この4つのリリースチェックを含む有効な結果を選択してください。",
  "Download local regression notes": "ローカル回帰テストのメモをダウンロード",
  "Rehearse with a local result file": "ローカルの結果ファイルを使って面接練習",
  "You can open your local regression result when you practice a requirement.": "求人要件の練習では、ローカルの回帰テスト結果を開けます。",
  "Add local results to this answer": "ローカルの結果をこの回答に追加",
  "Local results added to your evidence.": "ローカルの結果を回答の根拠に追加しました。",
  "Shorten your evidence before appending the local results.": "ローカルの結果を追加する前に、根拠の文章を短くしてください。",
  "Find roles using structured LLM outputs": "LLM の構造化出力を使う求人を探す",
  "Browse roles mentioning structured outputs": "構造化出力に言及する求人を見る",
  "Start a fresh rehearsal for the selected requirement in a new tab.":
    "選んだ求人要件に向けた練習を新しいタブで開始します。",
} satisfies Messages;
