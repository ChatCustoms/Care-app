-- Lets caregivers fix their own mis-logged feeds, diaper changes and doses.
--
-- Apply this BEFORE releasing app code that reads removed_at: without the
-- column, those queries fail. The previous app version keeps working after it
-- is applied, but still shows removed records.

-- Removing hides a record instead of deleting it. That keeps a trace of what
-- was logged, and reaches other devices as an UPDATE: Realtime can't filter
-- DELETE events by care recipient.
alter table feeds
  add column edited_at timestamptz,
  add column removed_at timestamptz;
alter table diapers
  add column edited_at timestamptz,
  add column removed_at timestamptz;
alter table medication_events
  add column edited_at timestamptz,
  add column removed_at timestamptz;

comment on column feeds.removed_at is
  'Set when the author removes a mis-logged record. Every read must skip these.';
comment on column diapers.removed_at is
  'Set when the author removes a mis-logged record. Every read must skip these.';
comment on column medication_events.removed_at is
  'Set when the author removes a mis-logged record. Every read must skip these.';

-- Both times come from the database, so a wrong device clock can't affect them.
create or replace function stamp_record_correction()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.removed_at is not null then
    new.removed_at = now();
  end if;

  if (to_jsonb(new) - 'removed_at' - 'edited_at')
     is distinct from (to_jsonb(old) - 'removed_at' - 'edited_at') then
    new.edited_at = now();
  end if;

  return new;
end;
$$;

create trigger feeds_stamp_correction
  before update on feeds
  for each row execute function stamp_record_correction();
create trigger diapers_stamp_correction
  before update on diapers
  for each row execute function stamp_record_correction();
create trigger medication_events_stamp_correction
  before update on medication_events
  for each row execute function stamp_record_correction();

-- Row policies decide whose records can change; these grants decide which
-- columns. Who logged a record, who it is about, and which dose it answers
-- stay fixed.
revoke update on feeds, diapers, medication_events from anon, authenticated;
grant update (amount, unit, fed_at, removed_at) on feeds to authenticated;
grant update (type, changed_at, removed_at) on diapers to authenticated;
grant update (status, given_at, removed_at) on medication_events to authenticated;

-- Same rule as care_notes: the author, while still in the household. A removed
-- record can't be changed again.
create policy feeds_update on feeds
  for update
  using (
    removed_at is null
    and created_by = auth.uid()
    and is_household_member(
      (select household_id from care_recipients where id = feeds.care_recipient_id)
    )
  )
  with check (created_by = auth.uid());

create policy diapers_update on diapers
  for update
  using (
    removed_at is null
    and created_by = auth.uid()
    and is_household_member(
      (select household_id from care_recipients where id = diapers.care_recipient_id)
    )
  )
  with check (created_by = auth.uid());

create policy medication_events_update on medication_events
  for update
  using (
    removed_at is null
    and created_by = auth.uid()
    and is_household_member(
      (select cr.household_id
         from medications m
         join care_recipients cr on cr.id = m.care_recipient_id
        where m.id = medication_events.medication_id)
    )
  )
  with check (created_by = auth.uid());
