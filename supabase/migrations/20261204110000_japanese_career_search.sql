-- Career-category synonyms aid discovery; they do not translate employer requirements.
-- Search semantics change, so coordinate with writers and expire old pagination snapshots.
select pg_advisory_xact_lock(hashtextextended('catalog:write',0));
with additions(id,aliases) as (values
('ai-llm-applications',array['AIエンジニア','LLMエンジニア','生成AIエンジニア']::text[]),
('machine-learning',array['機械学習エンジニア','機械学習']::text[]),
('data-analytics-science',array['データアナリスト','データサイエンティスト','データ分析']::text[]),
('data-engineering',array['データエンジニア','データ基盤']::text[]),
('mlops-platform',array['AIプラットフォームエンジニア','モデル運用']::text[]),
('computer-vision-edge',array['コンピュータビジョン','画像認識','エッジAI']::text[]),
('ai-product-consulting',array['AIプロダクトマネージャー','AI導入コンサルタント']::text[]),
('ai-automation-operations',array['業務自動化','AI運用']::text[]),
('ai-research',array['AI研究者','リサーチエンジニア']::text[]),
('ai-design-content',array['AIデザイン','生成AIコンテンツ']::text[])
)
update public.job_specializations s set aliases=(
 select array_agg(alias order by ordinal) from (
  select alias,min(ordinal) as ordinal from unnest(s.aliases||a.aliases) with ordinality as t(alias,ordinal) group by alias
 ) unique_aliases
) from additions a where s.id=a.id;
update public.catalog_state set revision=revision+1 where singleton;
