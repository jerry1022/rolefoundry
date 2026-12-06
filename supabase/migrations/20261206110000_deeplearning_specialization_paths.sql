-- Match DeepLearning.AI's published course and professional certificate catalog.
update public.course_providers
set path_prefixes = array_append(path_prefixes, '/specializations/')
where id = 'deeplearning-ai'
  and not ('/specializations/' = any(path_prefixes));
