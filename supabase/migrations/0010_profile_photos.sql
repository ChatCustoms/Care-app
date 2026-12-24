-- Profile photos: each caregiver can add, replace or remove their own.
--
-- Safe to apply before or after the app update. Without it the app hides the
-- photo controls and keeps showing initials.
--
-- The image files live in a private Storage bucket. The database only holds
-- the file's path, never image data.

-- On the membership, like display_name, so a photo is only ever visible to the
-- household it was added for.
alter table household_members add column photo_path text;

-- Private: files are only reachable with a short-lived signed link, and
-- Storage only creates one for someone the policies below let read the file.
-- The app sends a small JPEG; the limits here stop anything else.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-photos', 'profile-photos', false, 524288, array['image/jpeg']);

-- Files are named <user id>/<random>.jpg, so the first folder says whose it is.

create policy profile_photos_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'profile-photos'
    and name ~ ('^' || auth.uid()::text || '/[a-z0-9-]{8,64}\.jpg$')
    and exists (
      select 1 from public.household_members m
      where m.user_id = auth.uid() and m.status = 'active'
    )
  );

-- Your own files, plus the photo currently in use by someone in your
-- household: the caregiver list already shows those people's names and email
-- addresses to you. household_members has its own row policy, so this subquery
-- can only ever see the caller's own household.
create policy profile_photos_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'profile-photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (
        select 1 from public.household_members m
        where m.photo_path = objects.name and m.status = 'active'
      )
    )
  );

-- Your own files, but never the one in use. Clean-up can therefore run at any
-- time, even while another device is saving, without breaking a photo.
create policy profile_photos_delete_own_unused on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'profile-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
    and not exists (
      select 1 from public.household_members m where m.photo_path = objects.name
    )
  );

-- There is deliberately no update policy: a file is never overwritten, a new
-- photo is always a new file.

-- household_members still has no update policy (see 0009). This changes one
-- column of the caller's own row, and only to a file they really uploaded.
-- Null removes the photo.
create or replace function set_my_photo(target_household_id uuid, new_photo_path text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if new_photo_path is not null and not (
    starts_with(new_photo_path, auth.uid()::text || '/')
    and exists (
      select 1 from storage.objects o
      where o.bucket_id = 'profile-photos' and o.name = new_photo_path
    )
  ) then
    raise exception 'photo not found';
  end if;

  update household_members
    set photo_path = new_photo_path
    where household_id = target_household_id
      and user_id = auth.uid()
      and status = 'active';

  if not found then
    raise exception 'not a member of this household';
  end if;
end;
$$;

revoke all on function set_my_photo(uuid, text) from public, anon;
grant execute on function set_my_photo(uuid, text) to authenticated;

-- Adds photo_path. A function's result columns can't be changed in place, so
-- it is dropped and recreated together with its permissions.
drop function list_household_caregivers(uuid);

create function list_household_caregivers(target_household_id uuid)
returns table (
  user_id uuid,
  email text,
  role text,
  joined_at timestamptz,
  display_name text,
  photo_path text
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
    select hm.user_id, u.email::text, hm.role, hm.created_at, hm.display_name, hm.photo_path
    from household_members hm
    join auth.users u on u.id = hm.user_id
    where hm.household_id = target_household_id
      and hm.status = 'active'
    order by hm.created_at asc;
end;
$$;

revoke all on function list_household_caregivers(uuid) from public, anon;
grant execute on function list_household_caregivers(uuid) to authenticated;
