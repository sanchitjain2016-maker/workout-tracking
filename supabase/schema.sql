create table if not exists public.training_records (
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null,
  kind text not null check (kind in ('plan', 'session', 'draft')),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (owner, id)
);

alter table public.training_records enable row level security;
revoke all on public.training_records from anon, authenticated;
grant select, insert, update, delete on public.training_records to authenticated;

drop policy if exists "Own training records" on public.training_records;
create policy "Own training records" on public.training_records
  for all to authenticated using ((select auth.uid()) = owner)
  with check ((select auth.uid()) = owner);

-- Finish atomically so a failed save cannot clear a draft or create a partial session.
create or replace function public.finish_training_session(session_id text, session_payload jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.training_records (id, kind, payload)
  values (session_id, 'session', session_payload)
  on conflict (owner, id) do update set payload = excluded.payload, updated_at = now()
  where training_records.kind = 'session';
  delete from public.training_records
    where owner = (select auth.uid()) and id = 'active-draft'
      and kind = 'draft' and payload->>'id' = session_id;
end;
$$;
revoke all on function public.finish_training_session(text, jsonb) from public, anon;
grant execute on function public.finish_training_session(text, jsonb) to authenticated;
