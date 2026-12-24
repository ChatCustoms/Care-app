-- Names: caregivers get a display name, and the care recipient can be renamed.
--
-- Safe to apply before or after the app update. Older app versions ignore the
-- new column; the new one falls back to email addresses without it.

-- On the membership rather than the account, so a name is only ever visible to
-- the household it was entered for.
alter table household_members
  add column display_name text
    check (char_length(display_name) between 1 and 40);

-- Trims, and turns line breaks and repeated spaces into single spaces. Blank
-- becomes null.
create or replace function clean_name(raw text)
returns text
language sql
immutable
set search_path = public
as $$
  select nullif(btrim(regexp_replace(raw, '\s+', ' ', 'g')), '');
$$;

-- household_members still has no update policy: that would also open up role
-- and status. This changes one column of the caller's own row.
create or replace function set_my_display_name(target_household_id uuid, new_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update household_members
    set display_name = clean_name(new_name)
    where household_id = target_household_id
      and user_id = auth.uid()
      and status = 'active';

  if not found then
    raise exception 'not a member of this household';
  end if;
end;
$$;

revoke all on function set_my_display_name(uuid, text) from public, anon;
grant execute on function set_my_display_name(uuid, text) to authenticated;

-- Any caregiver in the household can do this, as with the feed interval.
create or replace function rename_care_recipient(target_care_recipient_id uuid, new_name text)
returns care_recipients
language plpgsql
security definer
set search_path = public
as $$
declare
  cleaned text := clean_name(new_name);
  updated_row care_recipients;
begin
  if cleaned is null or char_length(cleaned) > 60 then
    raise exception 'name must be between 1 and 60 characters';
  end if;

  update care_recipients
    set name = cleaned
    where id = target_care_recipient_id
      and is_household_member(household_id)
  returning * into updated_row;

  if not found then
    raise exception 'care recipient not found';
  end if;

  return updated_row;
end;
$$;

revoke all on function rename_care_recipient(uuid, text) from public, anon;
grant execute on function rename_care_recipient(uuid, text) to authenticated;

-- Adds display_name. A function's result columns can't be changed in place, so
-- it is dropped and recreated together with its permissions.
drop function list_household_caregivers(uuid);

create function list_household_caregivers(target_household_id uuid)
returns table (
  user_id uuid,
  email text,
  role text,
  joined_at timestamptz,
  display_name text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not is_household_member(target_household_id) then
    raise exception 'not a member of this household';
  end if;

  return query
    select hm.user_id, u.email::text, hm.role, hm.created_at, hm.display_name
    from household_members hm
    join auth.users u on u.id = hm.user_id
    where hm.household_id = target_household_id
      and hm.status = 'active'
    order by hm.created_at asc;
end;
$$;

revoke all on function list_household_caregivers(uuid) from public;
grant execute on function list_household_caregivers(uuid) to authenticated;
