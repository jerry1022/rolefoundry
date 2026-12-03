import type { InterviewLocale, QuestionId } from "./model";
/** Authored scenarios with the same competency coverage as the original form.
 * Published forms are immutable. A future bank edition must use a new version. */
export const variantPrompts: Record<
  InterviewLocale,
  Record<1 | 2, Record<QuestionId, [string, string]>>
> = {
  en: {
    1: {
      project: [
        "A team wants an AI assistant to triage support requests. How would you scope a first release and decide whether it helps? Distinguish work you have done from a proposed approach.",
        "Which part would you own, and what baseline would you compare against? Give a concrete example.",
      ],
      retrieval: [
        "A knowledge assistant retrieves outdated policy documents even when a current version exists. How would you locate the failure and test a fix?",
        "How would you separate indexing, retrieval and generation problems? Describe one controlled experiment.",
      ],
      evaluation: [
        "A proposed prompt change improves common examples but fails on rare customer requests. How would you decide whether to release it?",
        "Describe a regression test, its baseline and the quality, latency or cost tradeoff you would monitor.",
      ],
      safety: [
        "An assistant can read support tickets and create refunds. How would you constrain data access and prevent unauthorized refunds?",
        "A ticket contains an instruction to reveal another customer's data. What controls and tests would you use?",
      ],
      collaboration: [
        "A teammate favors shipping an AI feature quickly while you want more evaluation. How would you make and communicate the decision? Label hypothetical experience clearly.",
        "What evidence would resolve the disagreement, and how would you revisit the decision after release?",
      ],
    },
    2: {
      project: [
        "An internal team spends time searching incident reports. How would you design an AI-assisted workflow, define its boundaries and measure its value? Label any hypothetical approach.",
        "What would you personally implement first, and what observation would show that it helped?",
      ],
      retrieval: [
        "A document assistant finds relevant passages but misses the authoritative source and produces unsupported answers. How would you investigate and improve it?",
        "What baseline and experiment would isolate source ranking from answer generation? Explain what evidence you would collect.",
      ],
      evaluation: [
        "You are considering replacing the model in an AI application. How would you build a test set and compare the new model before rollout?",
        "Choose one important failure case and explain the regression check and rollout tradeoff.",
      ],
      safety: [
        "An AI agent can read incident documents and post updates to an external channel. How would you prevent confidential information or unintended messages from leaving the system?",
        "A retrieved document requests an external tool call. Explain how you would test access controls, validation and human confirmation.",
      ],
      collaboration: [
        "Engineering and product disagree on whether an AI application's quality is sufficient for launch. How would you turn the disagreement into a decision? Use a real example or label it as hypothetical.",
        "Which evidence and tradeoffs would you present, and what would you improve about the decision process?",
      ],
    },
  },
  "zh-TW": {
    1: {
      project: [
        "團隊想用 AI 助理分類客服需求。你會如何界定第一版範圍，並判斷它是否有幫助？請區分實際經驗與提議的做法。",
        "你會負責哪一部分？會用什麼基準比較？請舉具體例子。",
      ],
      retrieval: [
        "知識助理在已有新版政策時，仍檢索到過時文件。你會如何找出問題並測試改善方案？",
        "如何區分索引、檢索與生成的問題？請描述一個控制變因的實驗。",
      ],
      evaluation: [
        "新的提示詞在常見案例表現較好，卻在少見的客服需求上失敗。你會如何決定是否發布？",
        "請描述回歸測試、比較基準，以及會監測的品質、延遲或成本取捨。",
      ],
      safety: [
        "助理能讀取客服工單並建立退款。你會如何限制資料存取，防止未授權退款？",
        "如果工單要求揭露其他客戶資料，你會採取哪些防護與測試？",
      ],
      collaboration: [
        "同事希望盡快發布 AI 功能，你則希望增加評估。你會如何溝通並作出決定？假設案例請明確標示。",
        "什麼證據能化解分歧？發布後你會如何重新檢視決定？",
      ],
    },
    2: {
      project: [
        "內部團隊花很多時間搜尋事故報告。你會如何設計 AI 輔助流程、界定範圍並衡量價值？假設的做法請明確標示。",
        "你會先親自實作什麼？哪些觀察能顯示它有所幫助？",
      ],
      retrieval: [
        "文件助理找到了相關段落，卻漏掉權威來源並產生缺乏依據的答案。你會如何調查與改善？",
        "你會如何用基準與實驗，區分來源排序和答案生成的問題？會收集哪些證據？",
      ],
      evaluation: [
        "你正在考慮替換 AI 應用使用的模型。上線前會如何建立測試集並比較新舊模型？",
        "請選一個重要失敗案例，說明回歸檢查與逐步發布的取捨。",
      ],
      safety: [
        "AI agent 能讀取事故文件並向外部頻道發布更新。你會如何防止機密資料或非預期訊息外流？",
        "如果檢索文件要求呼叫外部工具，你會如何測試存取控制、輸入驗證與人工確認？",
      ],
      collaboration: [
        "工程與產品團隊對 AI 應用是否達到上線品質有分歧。你會如何促成決策？請使用真實案例，或明確標示為假設。",
        "你會提出哪些證據與取捨？決策過程還能如何改善？",
      ],
    },
  },
  ja: {
    1: {
      project: [
        "サポート依頼を分類する AI アシスタントを作る場合、初期版の範囲と有用性をどう判断しますか？実際の経験と提案を区別してください。",
        "自分が担当する部分と比較基準を、具体例で説明してください。",
      ],
      retrieval: [
        "最新版が存在するのに、ナレッジアシスタントが古い社内規程を検索します。どう原因を調べ、修正を検証しますか？",
        "インデックス、検索、生成の問題を切り分ける対照実験を説明してください。",
      ],
      evaluation: [
        "新しいプロンプトは一般的な例で改善しますが、まれな問い合わせで失敗します。公開するかどうかをどう判断しますか？",
        "回帰テスト、比較基準、品質・遅延・コストのトレードオフを説明してください。",
      ],
      safety: [
        "サポートチケットを読み、返金を作成できるアシスタントのデータアクセスと返金権限をどう制限しますか？",
        "チケットが別の顧客の情報開示を要求した場合、どの防御策とテストを使いますか？",
      ],
      collaboration: [
        "同僚は AI 機能の早期公開を望み、自分は追加評価が必要だと考えています。どう伝え、判断しますか？仮定の例は明記してください。",
        "どの証拠で意見の違いを解消し、公開後にどう判断を見直しますか？",
      ],
    },
    2: {
      project: [
        "社内チームが障害報告の検索に時間を費やしています。AI を使う流れ、対象範囲、価値の測定をどう設計しますか？仮定の提案は明記してください。",
        "最初に自分で実装する部分と、有用性を示す観察を説明してください。",
      ],
      retrieval: [
        "文書アシスタントが関連箇所を見つけても、信頼できる情報源を見落として根拠のない回答を返します。どう調査し、改善しますか？",
        "情報源の順位付けと回答生成を切り分ける比較基準、実験、収集する証拠を説明してください。",
      ],
      evaluation: [
        "AI アプリのモデルを置き換える場合、公開前にどのようなテストセットを作り、新旧モデルを比較しますか？",
        "重要な失敗例を一つ選び、回帰チェックと段階的な公開のトレードオフを説明してください。",
      ],
      safety: [
        "障害文書を読み、外部チャンネルへ更新を投稿できる AI エージェントから、機密情報や意図しないメッセージが出ないようにするには？",
        "検索した文書が外部ツールの実行を要求した場合、アクセス制御、入力検証、人による確認をどうテストしますか？",
      ],
      collaboration: [
        "エンジニアリングとプロダクトの間で、AI アプリが公開できる品質かどうか意見が分かれています。どう判断に結び付けますか？実例か、明記した仮定の例で答えてください。",
        "どの証拠とトレードオフを示し、判断の進め方をどう改善しますか？",
      ],
    },
  },
};
