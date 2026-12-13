import type { Messages } from "../zh-TW/types";
export const caseStudies = {
  "Build a case study from this comparison": "比較結果から作品を作る",
  "Write a decision, a limitation and a next test. Save a printable page to discuss in interviews.":
    "判断と限界、次の検証を書き、面接で使える印刷用のページに保存できます。",
  "Check your reasoning": "考え方を確認する",
  "What would you recommend?": "何を提案しますか？",
  "Use a number above to explain your choice.": "上の数値を一つ挙げ、選んだ理由を書いてください。",
  "What is still uncertain?": "何がまだ分かりませんか？",
  "Name one thing this sample cannot tell you.":
    "このサンプルだけでは判断できないことを一つ挙げてください。",
  "Describe a check that could change your mind.": "どのような結果が出たら判断を変えますか？",
  "My recommendation": "私の提案",
  "Limits of this sample": "サンプルの限界",
  "Drafts stay on this page and disappear when you leave or reload it. Leave out personal details.":
    "下書きはこのページ内だけに保持され、移動や再読み込みで消えます。個人情報は入力しないでください。",
  "{done} of 3 sections written": "3 項目中 {done} 項目を記入",
  "Open print preview": "印刷用ページを開く",
  "Save offline page (.html)": "オフライン版を保存（.html）",
  "Only this comparison and your three notes go into the case study. To save a PDF, open the preview and choose Print in your browser.":
    "この比較と三つのメモだけが作品に入ります。PDF に保存するには、プレビューを開き、ブラウザーで印刷を選んでください。",
  "Try this case on RoleFoundry": "RoleFoundry でこの課題を試す",
  "Further study on DeepLearning.AI": "DeepLearning.AI でさらに学ぶ",
  "Why does Q3 now count as supported even though its answer stayed the same?":
    "Q3 の回答は変わらないのに、なぜ今は根拠のある正答に数えられますか？",
  "Q3 already said 7 days. The new passage backs it up, so both counts rise.":
    "Q3 はもともと 7 日と回答しています。新しい引用が裏付けとなり、両方の件数が増えます。",
  "Q5 still says 14 days. The passage now says 7, so check the answer generation step next.":
    "Q5 の回答は 14 日のままです。引用は 7 日に直ったので、次は回答の生成過程を確認します。",
  "At 0.40 you catch C5. C2 still triggers a false alarm. Estimate the cost of calling C2.":
    "0.40 なら C5 を検出できます。C2 は誤報のままなので、連絡にかかる費用を見積もりましょう。",
  "At 0.65 you avoid calling C2 but still miss C5. Compare this with the lower threshold.":
    "0.65 では C2 への連絡を省けますが、C5 は見逃します。低いしきい値の結果と比較しましょう。",
  "V4 already converted. The event rate rises to 60% while just one of three visitors converted.":
    "V4 はすでにコンバージョン済みです。イベント単位では 60% に上がりますが、訪問者では 3 人中 1 人のままです。",
  "V5 adds a second converting visitor. Compare two of three visitors with three of five events.":
    "V5 が加わると、コンバージョンした訪問者は 3 人中 2 人です。イベント単位の 5 件中 3 件と比べましょう。",
  "The existing 4 units win the tie. Reversing the input would expose a conflict hidden by the unchanged total.":
    "先に出た 4 個が採用されます。合計が変わらなくても、順序を逆にすると競合が分かります。",
  "The new 9 units win the tie. The extra 5 units come from row order alone. Decide how to flag conflicting revisions.":
    "先に出た 9 個が採用されます。順序だけで 5 個増えるので、同一版の競合をどう検出するか考えましょう。",
  "The 19th of 20 requests now takes 60 ms. One slower request remains beyond p95.":
    "20 件中 19 番目は 60 ミリ秒になりました。p95 の外に遅いリクエストが 1 件残ります。",
  "Three requests now take 360 ms. The mean rises even though p95 stays above the 250 ms limit.":
    "360 ミリ秒のリクエストが 3 件になりました。平均は上がり、p95 は 250 ミリ秒の上限を超えたままです。",
  "You catch F6, but F4 and F7 become false alarms. Compare bright and dim frames separately.":
    "F6 を検出できましたが、F4 と F7 は誤報です。明るい画像と暗い画像を分けて比べましょう。",
  "Both dim defects, F5 and F6, are missed. Zero false alarms alone cannot establish reliability.":
    "暗い画像の F5 と F6 を両方見逃しています。誤報がゼロでも信頼性は判断できません。",
  "Two fixes take 12 of the 14 minutes saved. One more minute per fix would erase the gain.":
    "短縮した 14 分のうち 12 分を 2 件の手直しに使います。1 件あたりあと 1 分で効果がなくなります。",
  "Rework takes 24 minutes, so the pilot costs 10 extra minutes. The break-even point is 7 minutes per urgent ticket.":
    "手直しに 24 分かかり、全体で 10 分余計にかかります。緊急案件 1 件あたり 7 分が損益分岐点です。",
  "D3 passes at 0.60. D2 lacks an amount even with 0.99 confidence, so a person must check it.":
    "0.60 なら D3 は通ります。D2 は信頼度が 0.99 でも金額がないため、人が確認します。",
  "Only D1 passes. D4 falls below 0.95, and the missing amount still blocks D2.":
    "通るのは D1 だけです。D4 は 0.95 を下回り、D2 は金額がないため通りません。",
  "The hypothetical fourth pair adds 6 percentage points to the sum. Keep that estimate separate from observed results.":
    "仮の 4 組目で差の合計に 6 ポイント加わります。仮定と実測は分けて報告しましょう。",
  "The assumed fourth difference is −7 percentage points. It flips the mean below zero. Only three pairs were observed.":
    "仮の 4 組目の差は −7 ポイントで、平均が負になります。実測したのは 3 組だけです。",
  "A keeps every deadline. B2 shifts from warm to formal, so check the intended audience.":
    "A 版はすべての期限を維持しています。B2 は親しみのある表現から改まった表現に変わるため、読者に合うか確認しましょう。",
  "B keeps the tones but changes B1 from 14 to 30 days. Check the deadline against the brief before publishing.":
    "B 版は口調を維持しますが、B1 が 14 日から 30 日に変わっています。公開前に元の期限と照合しましょう。",
  "Six answers were checked against a policy. One retrieved passage was corrected while the generated answers stayed fixed.":
    "6 件の回答を規定と照合し、生成済みの回答を変えずに検索結果を 1 件修正しました。",
  "The same eight customer scores were used to compare a churn alert threshold of 0.50 with an alternative.":
    "同じ 8 人の顧客スコアを使い、解約アラートのしきい値を 0.50 から変えた場合を比較しました。",
  "Variant B had four events from three visitors. One extra conversion was counted by event and by unique visitor.":
    "B 版には 3 人の訪問者による 4 件のイベントがありました。コンバージョンを 1 件追加し、イベント単位と訪問者単位で集計しました。",
  "Two rows report different quantities for revision 2 of order O2. The import keeps the first row when revisions tie.":
    "注文 O2 の第 2 版に数量の異なる 2 行があります。取り込み時に同じ版が並ぶと先に現れた行が残ります。",
  "One of 20 request times was changed to test whether p95 still met a 250 ms latency budget.":
    "リクエスト 20 件のうち 1 件の所要時間を変え、p95 が 250 ミリ秒以内に収まるかを調べました。",
  "The defect threshold was moved from 0.50 on four bright and four dim frames.":
    "明るい画像 4 枚と暗い画像 4 枚で、不良検出のしきい値を 0.50 から動かした結果を比較しました。",
  "Five support tickets saved 14 minutes before rework. Two urgent tickets required another pass.":
    "サポート対応 5 件で当初は 14 分短縮できましたが、緊急案件 2 件に手直しが必要でした。",
  "Four distinct invoices were routed after removing a duplicate. The test changed the 0.90 threshold while still requiring an amount.":
    "重複を除いた請求書 4 件で、金額の記載を必須としたまま振り分けのしきい値を 0.90 から変更しました。",
  "Three paired runs measured the gain from context. The fourth run uses a hypothetical accuracy without context.":
    "3 組の実測値で文脈を加えた効果を比較しました。4 組目の文脈なしの正解率は仮定した値です。",
  "Six rewrites were checked against their briefs, then one version was examined across all three briefs.":
    "書き換えた 6 件を元の指示と照合し、片方の版について 3 件の指示に対する結果を調べました。",
} satisfies Messages;
