-- AI-assisted localization of RoleFoundry's editorial notes in data/courses.
-- This one-time backfill only adds missing translations for exact published text.
-- Keep official titles, course versions, availability, manual reviews and removals intact.
with criteria as (
  select * from jsonb_to_recordset($criteria$
[
  {"id":0,"zh":"保留測試輸入、觀察結果和一項限制。這是你自行記錄的練習，不能作為課程提供者的認證。","ja":"テスト入力、観察結果、制約を1つ記録しましょう。これは自主練習の自己記録であり、講座提供者の認定を示すものではありません。"},
  {"id":1,"zh":"用一頁寫出專案簡報，列出一個成效指標、一個衡量負面影響的指標，以及決定試辦或放棄方案的準則。","ja":"企画を1ページにまとめ、成果の指標と悪影響の指標を1つずつ挙げ、試験導入するか見送るかの判断基準を示しましょう。"},
  {"id":2,"zh":"記錄儲存了哪些資訊、哪些回答有所改善，以及新偏好如何取代舊偏好。再加一個助理應忽略過時資訊的測試。","ja":"保存した情報、改善した回答、古い設定を新しい希望で置き換えた方法を記録し、エージェントが古い文脈を無視すべきテストを1件加えましょう。"},
  {"id":3,"zh":"保留預期與實際結果，以及一次失敗的執行軌跡。說明修正方法，再補一個能偵測相同問題的回歸測試。","ja":"期待した結果と実際の結果、失敗例1件の実行トレースを保存しましょう。修正方法を説明し、同じ不具合を検出できる回帰テストを加えましょう。"},
  {"id":4,"zh":"記下修改前後的流程、兩項測試任務和一項值得繼續投入的成果，並說明測試後做了哪些調整。","ja":"変更前後の流れ、テスト課題2つ、継続の根拠となる結果1つを記録し、テスト後に何を変えたか説明しましょう。"},
  {"id":5,"zh":"保留查詢集、排序指標和兩筆有變化的結果。說明改善幅度是否值得多花這些檢索時間。","ja":"クエリ集、ランキング指標、変化のあった結果2件を保存し、検索時間が延びても改善に見合うかを説明しましょう。"},
  {"id":6,"zh":"保留簡單的示範或錄影、模擬測試輸入和實測回應延遲。說明使用者打斷對話或工具逾時時，助理如何恢復運作。","ja":"簡単なデモか録画、合成したテスト入力、実測の応答遅延を残し、ユーザーの割り込みやツールのタイムアウトからどう復帰するか説明しましょう。"},
  {"id":7,"zh":"保留每次查詢的前三筆結果和預期相符的項目。挑一筆有變化的結果，說明變化為何重要。","ja":"各クエリの上位3件と期待した一致項目を保存し、変化した結果を1つ挙げて、その変化が重要な理由を説明しましょう。"},
  {"id":8,"zh":"記錄兩組設定、p95 延遲、吞吐量和一項品質指標。說明面對延遲敏感的工作負載時，你會選哪組設定及其原因。","ja":"両方の設定、p95レイテンシ、スループット、品質指標1つを記録し、遅延に敏感な処理にはどちらを選ぶか、理由とともに説明しましょう。"},
  {"id":9,"zh":"保留輸入清單、附來源的擷取結果、一個失敗案例，以及一條決定重試或轉交人工審查的規則。","ja":"入力一覧、出典を示した抽出結果、失敗例1件、再試行か人による確認かを決めるルール1つを保存しましょう。"},
  {"id":10,"zh":"保留 SQL、一次資料品質檢查和兩次執行的資料列數，並簡述失敗後如何復原。","ja":"SQL、データ品質の確認結果、2回の実行それぞれの行数を残し、失敗時の復旧方法を簡潔に説明しましょう。"},
  {"id":11,"zh":"列出你的選擇、支持這項選擇的證據，以及一個讓你改變決定的驗收案例。說明你會如何向隊友傳達這項決定。","ja":"選んだ案とその根拠、判断を変えるきっかけになった受け入れテストの例を1つ示し、チーム員にどう伝えるか説明しましょう。"},
  {"id":12,"zh":"保留執行說明、資料切分方式、評估指標、兩種方法的分數和三筆誤分類範例，並說明下一步該調查什麼。","ja":"実行手順、データの分割方法、評価指標、両手法のスコア、誤分類例3件を保存し、次に何を調べるか説明しましょう。"},
  {"id":13,"zh":"保留比較結果，至少包含一次評分器與人工審查意見不一致的案例，並示範測試如何偵測效能退步。","ja":"採点器と人の評価が食い違った例を含めて比較結果を保存し、テストで性能の悪化をどう検出するか示しましょう。"},
  {"id":14,"zh":"列出資料結構定義、預期與實際結果，以及一筆回應遭拒時採用的備用處理方式。","ja":"スキーマ、期待した結果と実際の結果、拒否された応答1件に対して選んだ代替処理を示しましょう。"}
]
$criteria$::jsonb) as c(id integer, zh text, ja text)
), notes as (
  select * from jsonb_to_recordset($notes$
[
  {"url":"https://www.deeplearning.ai/courses/agentic-ai","sha":"fc6a9b92108e033e987a70f290e476eb709de80838b7be048403b402617b6d2d","criteria":0,"zh":["探索多步驟 AI 工作流程，明確設計評估方式和失敗後的復原流程。","建立兩步驟的工作流程，加入一個人工核准點和一次失敗測試。"],"ja":["複数のステップからなるAIワークフローで、評価方法と失敗時の復旧手順を明確にする方法を学びます。","2段階のワークフローを作り、人が承認する段階と失敗時のテストを1つずつ設けましょう。"]},
  {"url":"https://www.deeplearning.ai/specializations/ai-for-good","sha":"320a3db778f4b3fc49f6ae53999759e15893a6b723c881515b1149318f74718d","criteria":1,"zh":["從 AI 應用案例練習界定問題、選擇可衡量的成果，並評估提案是否符合受影響者的需要。","用虛構情境為社區組織規劃小型 AI 服務。列出受益對象、可低成本比較的基準方案和一個可能失敗的情境。"],"ja":["AIの活用事例から、課題の設定、測定可能な成果の選び方、影響を受ける人にとって有益な企画かを評価する方法を学びます。","架空の地域団体向けに小規模なAIサービスを企画し、受益者、低コストの比較案、想定される失敗例を挙げましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/jupyter-ai-coding-in-notebooks","sha":"4a83ac4435683f944ef96eae9ba6ce3173b7e4b9fad9479dcfefd4a157092b60","criteria":0,"zh":["在 Jupyter 筆記本裡用 Jupyter AI 產生程式碼、取得解說並分析資料。","分別在有、沒有 AI 協助的情況下重做同一份分析，比較哪些程式碼值得保留。"],"ja":["Jupyter AIを使い、ノートブック内でコードを生成し、解説を得てデータを分析します。","AIを使う場合と使わない場合で同じ分析を再現し、残したいコードを比較しましょう。"]},
  {"url":"https://www.deeplearning.ai/specializations/generative-ai-for-software-development","sha":"2549fee2cb6dca03f2452c4d0d6b99180713c3c6684ee32af47c0f825bdccea5","criteria":0,"zh":["學習實用的提示設計技巧，與大型語言模型結對編程，撰寫、測試和改進程式碼。","請大型語言模型為一個函式寫測試，刻意加入一個錯誤，檢查哪些測試能找出它。"],"ja":["実践的なプロンプト設計とLLMとのペアプログラミングを通じて、コードの作成、テスト、改善を学びます。","関数1つのテストをLLMに作ってもらい、意図的に入れたバグをどのテストが検出できるか調べましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/agent-memory-building-memory-aware-agents","sha":"ee2941b51e483c40962c4c4aff87b9031b4edd5a2e9c04aeef717142a585f9fb","criteria":2,"zh":["學習讓 AI 代理跨對話保留相關資訊，決定該寫入、取回或捨棄哪些內容。","用簡易助理和虛構的使用者偏好跑兩次對話。使用者改變偏好時，比較無記憶與選擇性記憶的結果。"],"ja":["エージェントが会話をまたいで必要な文脈を保ち、何を記録し、取り出し、破棄するかを判断する方法を学びます。","簡易アシスタントと架空のユーザー設定で2回対話しましょう。以前の希望が変わったときに、記憶なしと選択的な記憶で応答を比較しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/building-agentic-rag-with-llamaindex","sha":"58c8b2775c70d1310da632bf1c77518a1f03f43602a4cc50ba70f3a72b0824e8","criteria":0,"zh":["建立能分派問題、依文件回答和產生摘要的代理式 RAG 系統，學習如何找出推理錯誤。","建立一個把問題分派給兩組文件的路由器，記錄每個被分錯組的問題。"],"ja":["質問の振り分け、文書に基づく回答、要約を行うエージェント型RAGを構築し、推論の不具合を調べる方法を学びます。","質問を2つの文書群に振り分けるルーターを作り、誤った文書群に送った質問をすべて記録しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/nvidia-nat-making-agents-reliable","sha":"89b1d248c906f951f180c6da4fbdbfbabfcb6e2913f337eb2a05e8294e142244","criteria":3,"zh":["追蹤並評估使用工具的 AI 代理，在部署前診斷失敗原因並重新測試。","提供簡易代理一個唯讀的本機工具和六個模擬請求，涵蓋查無結果、工具逾時和正常成功的情況。"],"ja":["ツールを使うエージェントを追跡・評価し、デプロイ前に失敗の原因を特定して再テストする方法を学びます。","簡易エージェントに読み取り専用のローカルツールを与え、結果なし、タイムアウト、正常終了を含む架空のリクエスト6件を試しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/safe-and-reliable-ai-via-guardrails","sha":"66b1d598a96d72e5d51f06a4e2674cbdf5ad7dd7b03762592b4d487ec71755b4","criteria":0,"zh":["為大型語言模型應用程式加入防護機制，檢查並修正輸出，提高安全性與可靠性。","列出同一個助理可能出錯的三種情況，為每一種寫一個防護機制測試。"],"ja":["LLMアプリの出力を検査・修正するガードレールを加え、安全性と信頼性を高めます。","1つのアシスタントで起こり得る失敗を3つ挙げ、それぞれにガードレールのテストを書きましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/build-with-andrew","sha":"ce2aafb469bacff2be4552cddfd5b498cecebcf319af6eefd26aca00d70b7cb9","criteria":4,"zh":["用日常語言下提示，製作並改良簡單的網頁應用，再把這套原型設計流程用在具體的產品構想上。","挑一件求職時的例行工作，用虛構資料做出支援單一操作的小原型，測試後改進一處互動。"],"ja":["日常の言葉で指示して簡単なウェブアプリを作り、改善する流れを具体的な製品アイデアに応用します。","求職活動の手間を1つ選び、架空のデータで1つの操作を試せる試作品を作りましょう。テスト後に操作を1か所改善しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/advanced-retrieval-for-ai","sha":"27c87be4e802547c4e942a0e6f33717cf977630b74bfe3de4cdafe33a731d460","criteria":5,"zh":["探索改寫查詢、重新排序結果和改善文件表示方式等檢索技巧。","用開放授權的文件建立小型搜尋語料庫。以相同的十道問題，比較基準向量檢索與加入重排或查詢擴展後的結果。"],"ja":["クエリの書き換え、結果の再ランキング、文書表現の選択など、検索を改善する方法を学びます。","オープンライセンスの文書で小規模な検索用データを作り、同じ10問で通常のベクトル検索と、再ランキングかクエリ拡張を加えた検索を比較しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/multi-ai-agent-systems-with-crewai","sha":"1897a4ada2bf84a9738ace6082765846a21baf05614ea86cef88c3e9bc85c238","criteria":0,"zh":["用自然語言設計多個 AI 代理的分工與提示，讓團隊協作完成業務流程。","為兩個代理分配不同角色，記下兩者輸出互相矛盾的地方。"],"ja":["自然言語でAIエージェントのチームを設計し、指示を与えて業務を自動化します。","2つのエージェントに異なる役割を与え、出力が矛盾した箇所を記録しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/building-live-voice-agents-with-googles-adk","sha":"906514a4944afc84bfe0a09f7f549b4d4205b276594bd73e363199419e1ec126","criteria":6,"zh":["建立即時語音助理，在同一段對話中處理音訊和工具回傳的結果。","建立能唯讀查詢行程的簡易語音助理。用模擬行事曆資料測試正常請求、使用者插話和工具逾時。"],"ja":["リアルタイムの音声エージェントを構築し、同じ会話の中で音声とツールの実行結果を扱います。","予定を読み取るだけのツールで簡単な音声アシスタントを作り、模擬カレンダーで通常の依頼、割り込み、タイムアウトを試しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/preprocessing-unstructured-data-for-llm-applications","sha":"500924d53392e5fc9c2ef8803a78a7381f5e47ea514c581de21fe82a098b745b","criteria":0,"zh":["從 PDF、投影片和 HTML 擷取內容並統一格式，讓 RAG 系統能檢索多種文件。","把三種格式的文件轉換成同一套清楚的資料結構，列出各自遺失的資訊。"],"ja":["PDF、スライド、HTMLから内容を抽出して形式をそろえ、RAGで多様な文書を検索できるようにします。","3形式の文書を共通のスキーマに変換し、形式ごとに失われた情報を列挙しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/prompt-engineering-for-vision-models","sha":"e063e88841b2b41a0a0da6d83fc5bb5e39bec5d72bca46f33348fa55955bdff3","criteria":0,"zh":["透過 Stable Diffusion 學習視覺模型的提示設計，涵蓋物件偵測與局部重繪。","固定隨機種子產生一組圖片，記錄每次修改提示後的變化。"],"ja":["Stable Diffusionを通じて、物体検出やインペインティングを含む視覚モデル向けのプロンプト設計を学びます。","乱数シードを固定して一連の画像を生成し、プロンプトの変更ごとに画像がどう変わったか記録しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/building-multimodal-search-and-rag","sha":"04dcca31762a72e3a76483a809e6b9a55495208a1549c6653a08722fa373b0be","criteria":0,"zh":["建立跨文字和圖片檢索與生成內容的搜尋及 RAG 應用。","在小型搜尋索引加入圖片說明，測試五個結合文字和圖片的查詢。"],"ja":["テキストと画像を横断して検索・生成できる検索アプリやRAGアプリを作ります。","小規模な検索インデックスに画像の説明を追加し、テキストと画像を組み合わせたクエリを5件試しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/ai-python-for-beginners","sha":"d9dfc946fbe2ece0d35bc1cab89da73c9f24281fbfe16493b2e69c386b1a3917","criteria":0,"zh":["在 AI 協助下掌握 Python 基礎，並用它自動處理日常任務。","自動化一項重複的檔案處理工作，記錄一週省下的時間。"],"ja":["AIの助けを借りてPythonの基礎を学び、身近な作業を自動化します。","繰り返し行うファイル操作を1つ自動化し、1週間で短縮できた時間を記録しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/building-your-own-database-agent","sha":"fc84d0d933bb22d0402736f18b1949139a42518eb410bd67ae28449896df808f","criteria":0,"zh":["用自然語言查詢表格資料和 SQL 資料庫，讓資料分析更容易上手、更有效率。","把十個產生的 SQL 查詢與手寫版本逐一比較，記下所有差異。"],"ja":["自然言語で表形式のデータやSQLデータベースを操作し、分析を手軽かつ効率的に進めます。","生成されたSQLクエリ10件を手書きのクエリと照合し、すべての相違点を記録しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/chatgpt-prompt-eng","sha":"6999f1edba0e16f37829ca39489998ad051fe10cafd56bdc9512240a99c1268a","criteria":0,"zh":["建立可重複使用的提示設計流程，並在實際應用中測試。","用固定的十個範例比較三種提示，記錄失敗案例。"],"ja":["繰り返し使えるプロンプト設計の手順を作り、実際のアプリで検証します。","同じ10例を使って3種類のプロンプトを比較し、失敗例を記録しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/embedding-models-from-architecture-to-implementation","sha":"81977792de9bf21da293d54788672ae3624b7346bc6b1d454e90a95b59a39143","criteria":7,"zh":["比較詞元與句子的向量表示，了解如何選擇嵌入模型會影響檢索結果。","為一小組模擬文件建立索引。用五個已知預期結果的查詢，比較關鍵字搜尋和向量搜尋。"],"ja":["トークンと文の埋め込みを比較し、埋め込みの選択が検索に与える影響を学びます。","少量の架空文書に索引を作り、正解が分かっている5件のクエリでキーワード検索と埋め込み検索を比較しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/evaluating-and-improving-agentic-applications","sha":"604042f9eeec615a3ebe7cdec586697a9adb52ed7e4f03657e0940ef5f549dab","criteria":0,"zh":["用測試找出代理的弱點，透過程式與經過驗證的語言模型自動評分，檢查每次修改是否真的改善結果。","採用大型語言模型評分前，先用十筆人工評分的輸出驗證它。"],"ja":["テストでエージェントの弱点を見つけ、コードと検証済みのLLM評価器で採点を自動化し、変更のたびに改善したかを確かめます。","LLMによる採点を採用する前に、人が採点した出力10件で評価器を検証しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/fast-and-efficient-llm-inference-with-vllm","sha":"ba0d28673df4edc80b52c44818cc6c15c04d3adf0e8040f7a612ed4f808e83b8","criteria":8,"zh":["衡量模型壓縮和推論服務的設定對品質、延遲與吞吐量的影響。","在提示和並行請求數相同的情況下比較兩組服務設定。沒有 GPU 時，可使用公開的基準測試並記錄其執行環境。"],"ja":["モデル圧縮や推論サービスの設定が品質、遅延、スループットに与える影響を測ります。","プロンプトと同時実行数をそろえて2つの配信設定を比較しましょう。GPUがなければ公開ベンチマークを使い、実行環境を記録しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/ai-for-everyone","sha":"c43aa1ace6f1eac5be2e0b4bc692e962fab6ea853f7e79d1ca0897aa639083d6","criteria":0,"zh":["了解 AI 能幫上什麼忙、有哪些限制，以及如何規劃有用的專案。","用一頁說明應用機會，涵蓋比較基準、風險與成功標準。"],"ja":["AIが役立つ場面と限界を把握し、実用的なプロジェクトの立て方を学びます。","活用案を1ページにまとめ、比較基準、リスク、成功の判定基準を示しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/microsoft-semantic-kernel","sha":"397909fc538c78d4f849be05aa8e942917f8213eefc0f80c6e3cbe133dd15be8","criteria":0,"zh":["使用微軟開源的 Semantic Kernel 協調工具，結合記憶、連接器、處理鏈和規劃器等大型語言模型元件。","為團隊的一項工作流程畫出外掛程式草圖，列出所需資料。"],"ja":["MicrosoftのオープンソースツールSemantic Kernelと、メモリ、コネクタ、チェーン、プランナーなどのLLM向け部品を使います。","チームの業務に使うプラグインを1つ設計し、必要なデータを列挙しましょう。"]},
  {"url":"https://www.deeplearning.ai/specializations/machine-learning","sha":"3afd42728b005ffb030f9501a6349ae6fabe8ce755460959ba0a814eb14c96e6","criteria":0,"zh":["打好機器學習實作、建模與評估的基礎。","使用預先保留、未參與訓練的資料，比較基準方法與訓練後的模型。"],"ja":["モデル構築と評価、実践的な機械学習の基礎を身につけます。","訓練に使わず取り分けたデータで、ベースラインと学習済みモデルを比較しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/building-and-evaluating-data-agents","sha":"a43fc04ad6d04e7b9128ee8ae6322d3d502efdb49e13e02b621be93a5fbee35d","criteria":0,"zh":["建立、評估並改良能規劃步驟、連接資料來源和提出分析結果的多代理系統。","用三種說法詢問同一個資料問題，比較代理寫出的查詢。"],"ja":["手順を計画し、データソースに接続して知見を引き出すマルチエージェントシステムを構築・評価・改善します。","同じデータについて3通りの聞き方で質問し、エージェントが作るクエリを比較しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/chatgpt-building-system","sha":"d84281f988cfc836f4d836274a8674f2f20875f980963916ea6b728a0e9c65e7","criteria":0,"zh":["拆解複雜任務、串連大型語言模型呼叫並自動化工作流程，評估輸入和輸出是否安全且切題。","把一項任務拆成三次相連的呼叫，在每個步驟後加一道檢查。"],"ja":["複雑な作業を分解し、LLMの呼び出しをつないで処理を自動化しながら、入出力の安全性と関連性を評価します。","作業を3つの連続した呼び出しに分け、各段階の後に確認処理を加えましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/ai-agents-for-image-and-video-generation","sha":"34c5400253b166cc50888b3e6d12d2b43d19532fd8a887d5953b13b76a879f25","criteria":0,"zh":["建立能產生圖片和影片的 AI 代理，自動評估輸出並反覆調整，直到符合品質標準。","為生成圖片設定三項可量測的品質指標，用來檢查十筆輸出。"],"ja":["画像や動画を生成し、出力を自動評価して品質基準を満たすまで改善を繰り返すエージェントを作ります。","生成画像の品質を測る指標を3つ定め、10件の出力に適用しましょう。"]},
  {"url":"https://www.deeplearning.ai/specializations/data-analytics","sha":"b3193cec0d9c74450cc42f54915b343e55e0092f880f14b0754ba49b96f791d4","criteria":0,"zh":["利用業界常用工具與 AI 打好資料分析基礎，從資料找出洞見、做決策並解決業務問題。","用一個查詢和一張圖表回答一個業務問題，並清楚指出一項限制。"],"ja":["業界標準のツールとAIを使ってデータ分析の基礎を固め、知見の発見、意思決定、業務課題の解決につなげます。","業務上の問いにクエリ1つとグラフ1つで答え、制約を1つ明示しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/machine-learning-in-production","sha":"c63d6eca48f6d4ee2b566fd3e8ed5a464a5fe0feebf4f9e6b37c143e51c23833","criteria":0,"zh":["學習如何設計、部署及監控正式環境的機器學習系統。","寫一份監控計畫，列出兩項資料檢查和一個觸發版本回復的條件。"],"ja":["本番環境で機械学習システムを設計、デプロイ、監視する方法を学びます。","データのチェック項目2つとロールバックの発動条件1つを含む監視計画を作りましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/ai-prompting-for-everyone","sha":"7c6a804fbf000a4e6728fb4a49685fc960dadd4b3a52ff4a0fc49af8b99f94b3","criteria":0,"zh":["從查找資訊到製作應用程式，練習設計提示，讓現有的 AI 模型產生實用結果。","將同一個提示改寫三次，逐次記錄輸出的變化。"],"ja":["情報収集からアプリ開発まで、現在のAIモデルから役立つ結果を引き出すプロンプト設計を学びます。","同じプロンプトを3回書き換え、出力がどう変化したか毎回記録しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/building-applications-vector-databases","sha":"670178cec0b7369e0c3c126cf714cf1abcd95b339388f2d76fcbd1a3fa071649","criteria":0,"zh":["使用向量資料庫製作語意搜尋、檢索增強生成和異常偵測等應用。","為二十份文件建立索引，測量正確文件出現在前三筆結果的比例。"],"ja":["ベクトルデータベースを使い、意味検索、検索拡張生成、異常検知などのアプリを構築します。","20件の文書に索引を作り、正しい文書が検索結果の上位3件に入る割合を測りましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/building-multimodal-data-pipelines","sha":"c60f334765371b0a98e6fca92091a416248335b6f6f21b6a2a58e767ece0fae0","criteria":9,"zh":["從多種媒體擷取可用文字，整理成適合後續 AI 處理的資料。","用可分享的範例文件與圖片建立可重複執行的文字擷取流程，記錄每個項目使用的擷取方法。"],"ja":["さまざまなメディアから使えるテキストを抽出し、後続のAI処理に適した形に整えます。","共有できる文書や画像のサンプルからテキストを抽出する小さな処理手順を作り、繰り返し実行できるようにしましょう。各項目に使った抽出方法を記録しましょう。"]},
  {"url":"https://www.deeplearning.ai/specializations/data-engineering","sha":"b168543ed9ccc917dc843d46230ac9bda971fe976a82350bd9e67e92700364fb","criteria":10,"zh":["從擷取、轉換資料到提供資料服務與監控，學習設計和維運資料管線。","將一小份公開資料載入本機 SQL 資料庫。寫出可重複執行的轉換流程，加入一筆重複資料和一個無效值後重新執行。"],"ja":["取り込み、変換、データ提供、監視まで、データパイプラインの設計と運用を学びます。","小規模な公開データをローカルのSQLデータベースに読み込み、再実行できる変換処理を書きましょう。重複データと無効な値を1つずつ加えて再実行しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/generative-ai-for-everyone","sha":"cf6931194aca6dec2bd43a4b361cc0a515a64e1853b1fe79dc24b096f5fb4ca2","criteria":0,"zh":["探索不同職務如何運用生成式 AI，並設計負責任的工作流程。","設計一套內容製作流程，附上審查清單並記錄各項限制。"],"ja":["さまざまな職種での生成AIの活用例と、責任ある利用のための業務手順を学びます。","コンテンツ制作の流れを作り、確認用のチェックリストと制約事項を文書にまとめましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/spec-driven-development-with-coding-agents","sha":"259cb038c8ac36ddc6c8c4d0bbbe3099ca2d83d6516dd8eadfe0ce81c20dc9f2","criteria":11,"zh":["用功能規格和規劃、實作、驗證的循環引導程式開發代理，對照原始需求檢查結果。","為一項 AI 功能寫一頁規格，提出兩種可行的實作方案，加入驗收案例與一個必須做取捨的限制。"],"ja":["機能仕様と計画・実装・検証のサイクルでコーディングエージェントに指示し、意図した機能が実現できたか確かめます。","AI機能の仕様を1ページにまとめ、現実的な実装案を2つ示しましょう。受け入れテストの例と、トレードオフが生じる制約を1つ加えましょう。"]},
  {"url":"https://www.deeplearning.ai/specializations/pytorch-for-deep-learning-professional-certificate","sha":"1a5308a36f967c159ec5e6bab21f4ebed7e5d70d1fc636de98de83575f3cd2eb","criteria":12,"zh":["用 PyTorch 訓練與評估模型，再練習最佳化模型並封裝成可用於推論的形式。","使用開放資料集訓練小型 PyTorch 分類器，並以同一批保留的測試樣本和簡單的基準方法比較。"],"ja":["PyTorchでモデルの訓練と評価を行い、推論向けの最適化とパッケージ化を練習します。","オープンデータで小型のPyTorch分類器を訓練し、同じ検証用サンプルでシンプルなベースラインと比較しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/automated-testing-llmops","sha":"201389681a8512d8ae3def5b498ee50e54e027d7b095e9f2c71aa53d27cc7977","criteria":13,"zh":["為大型語言模型應用設計規則檢查與模型評分機制，在程式碼變更時執行測試。","準備五筆模擬回答，在修改一次提示的前後，使用相同的評分標準進行評估。"],"ja":["LLMアプリにルールによる検査とモデルによる採点を導入し、コードの変更時に実行します。","架空の回答例を5件作り、プロンプトを1か所変更する前後で同じ採点基準を適用しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/event-driven-agentic-document-workflows","sha":"f98fced31c61893f5e4e2acd0937c6fe41712fd642589e5275129e327b60ef96","criteria":0,"zh":["建立事件驅動的代理工作流程，結合 RAG 與人工回饋處理文件和填寫表單。","處理五份表單，記錄每個需要人工更正的欄位。"],"ja":["RAGと人によるフィードバックを使って文書を処理し、フォームに記入するイベント駆動型のエージェントワークフローを構築します。","フォームを5件処理し、人が修正する必要のあった項目をすべて記録しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/generative-ai-with-llms","sha":"05433d06678f59bcb0548c98dc3eaca0800f3ba9ebf1a725756688aa98f6ab6c","criteria":0,"zh":["了解大型語言模型如何運作，從提示設計到微調，學習調整和應用模型。","針對同一項任務，比較提示設計和模型微調兩種做法的成本與準確率。"],"ja":["大規模言語モデルの仕組みを理解し、プロンプト設計からファインチューニングまで、モデルの調整と活用方法を学びます。","1つのタスクでプロンプト設計とファインチューニングを試し、コストと正解率を比較しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/pydantic-for-llm-workflows","sha":"8fd8d0fccaa8d2f266d0a2105489dd669a8e57ed7891867560dca023229f1e47","criteria":14,"zh":["使用 Pydantic 模型驗證大型語言模型的輸出，讓工作流程的各個步驟遵守一致的資料型別規範。","用同一批虛構的客服工單回覆，分別測試 JSON 解析和嚴格驗證。加入一個含有非預期欄位的案例。"],"ja":["PydanticモデルでLLMの出力を検証し、処理ステップ間でデータ型の取り決めを守る方法を練習します。","同じ架空の問い合わせへの回答に、JSONの解析と厳密な検証をそれぞれ試しましょう。想定外のフィールドを含む例を1件加えましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/building-evaluating-advanced-rag","sha":"4ff72b71962ef53077072f4a88b890e006ca57bf75c297ad7284e013372ec323","criteria":0,"zh":["學習句子視窗檢索、自動合併檢索等進階技巧，再評估並反覆改進 RAG 流程。","用相同的十個問題比較兩組檢索設定，記錄哪些回答失去了來源依據。"],"ja":["文単位のウィンドウ検索や自動マージ検索などを学び、RAGパイプラインを評価して改善を重ねます。","同じ10問で2種類の検索設定を比較し、どの回答で出典が失われたか記録しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/context-engineering","sha":"3edf61341a6457d76db8189dfa0f19df0e9f42d8276209c8eac78e6d217b4caf","criteria":0,"zh":["學習在適當的時機，以適當的格式向 AI 代理提供所需資訊。","將代理的上下文長度減半，測試五項任務是否仍能成功完成。"],"ja":["AIエージェントが必要とする情報を、適切な形式とタイミングで渡す方法を学びます。","エージェントに渡す文脈の量を半分に減らし、5つのタスクを引き続き完了できるか確認しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/evaluating-ai-agents","sha":"715f3c0fa6df67f466be993a4027e69623820b3f2bc374cb9829a8f154b6a8f3","criteria":0,"zh":["透過結構化的評估方法，系統性地檢驗並反覆改進 AI 代理。","為代理的某一個步驟寫五個測試案例，追蹤兩個提示版本的通過率。"],"ja":["構造化された評価手法を使い、AIエージェントを体系的に検証して改善を重ねます。","エージェントの処理の1ステップに対してテストケースを5件作り、2つのプロンプトで合格率を比較しましょう。"]},
  {"url":"https://www.deeplearning.ai/courses/retrieval-augmented-generation","sha":"f387e8a29fb75e1597497fd580a18fe89ec1f443b5f97b3aa8762c0d48d94a7f","criteria":0,"zh":["將檢索知識應用到文件助理，讓回答可以追溯到來源。","建立小型文件助理，用十個問題測試回答的來源涵蓋率。"],"ja":["検索の知識を生かし、回答の出典をたどれる文書アシスタントを作ります。","小規模な文書アシスタントを作り、10問で回答の出典がどの程度網羅されているか検証しましょう。"]}
]
$notes$::jsonb) as n(url text, sha text, criteria integer, zh jsonb, ja jsonb)
), eligible as materialized (
  select c.id as course_id,v.id as version_id,n.zh,n.ja,k.zh as zh_check,k.ja as ja_check
  from public.courses c
  join public.course_versions v on v.course_id=c.id and v.version=c.published_version
  join public.sources s on s.id=v.source_id
  join notes n on n.url=v.metadata->>'url'
  join criteria k on k.id=n.criteria
  where c.provider_id='deeplearning-ai' and c.availability='available' and not s.is_demo
    and public.learning_course_visible(c.id)
    and encode(sha256(convert_to(array_to_string(array[
      v.metadata->>'title',v.metadata->>'summary',v.metadata#>>'{practice,prompt}',
      v.metadata#>>'{practice,completionCriteria}',v.metadata#>>'{practice,minutes}'
    ],chr(31)),'UTF8')),'hex')=n.sha
    and not exists (select from public.course_audit a
      where a.resource_id=c.id and a.action='course.translation_removed')
), added as (
  insert into public.course_version_translations
    (course_version_id,locale,summary,practice_prompt,completion_criteria,review_note)
  select e.version_id, t.locale, t.summary, t.prompt, t.checks,
    'AI-assisted translation of RoleFoundry editorial text. Source matched by URL and content hash. Migration 20261218181000.'
  from eligible e cross join lateral (values
    ('zh-TW',e.zh->>0,e.zh->>1,e.zh_check),
    ('ja',e.ja->>0,e.ja->>1,e.ja_check)
  ) t(locale,summary,prompt,checks)
  on conflict (course_version_id,locale) do nothing
  returning course_version_id,locale,review_note
)
insert into public.course_audit(action,resource_id,reason)
select 'course.translated',e.course_id,a.review_note||' '||a.locale||' '||a.course_version_id::text
from added a join eligible e on e.version_id=a.course_version_id;
