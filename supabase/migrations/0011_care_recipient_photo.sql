-- A photo of the person being cared for, shown beside their name on Today.
--
-- Needs 0010. Safe to apply before or after the app update: without it the app
-- hides the control and keeps showing initials.

alter table care_recipients add column photo_path text;

-- Private, with the same limits as profile-photos. A bucket of its own, because
-- the whole household looks after this photo, while a profile photo belongs to
-- one person.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('care-recipient-photos', 'care-recipient-photos', false, 524288, array['image/jpeg']);

-- Files are named <care recipient id>/<random>.jpg. care_recipients has its own
-- row policy, so these subqueries only ever find a care recipient in the
-- caller's own household. It also has a "name" column: always write
-- objects.name for the file's.

create policy care_recipient_photos_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'care-recipient-photos'
    and objects.name ~ '^[0-9a-f-]{36}/[a-z0-9-]{8,64}\.jpg$'
    and exists (
      select 1 from public.care_recipients c
      where c.id::text = (storage.foldername(objects.name))[1]
    )
  );

create policy care_recipient_photos_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'care-recipient-photos'
    and exists (
      select 1 from public.care_recipients c
      where c.id::text = (storage.foldername(objects.name))[1]
    )
  );

-- Never the one in use, so clean-up can't break a photo.
create policy care_recipient_photos_delete_unused on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'care-recipient-photos'
    and exists (
      select 1 from public.care_recipients c
      where c.id::text = (storage.foldername(objects.name))[1]
        and c.photo_path is distinct from objects.name
    )
  );

-- Any caregiver in the household can do this, as with the name. Null removes
-- the photo.
create or replace function set_care_recipient_photo(
  target_care_recipient_id uuid,
  new_photo_path text
)
returns care_recipients
language plpgsql
security definer
set search_path = public
as $$
declare
  updated_row care_recipients;
begin
  if new_photo_path is not null and not (
    starts_with(new_photo_path, target_care_recipient_id::text || '/')
    and exists (
      select 1 from storage.objects o
      where o.bucket_id = 'care-recipient-photos' and o.name = new_photo_path
    )
  ) then
    raise exception 'photo not found';
  end if;

  update care_recipients
    set photo_path = new_photo_path
    where id = target_care_recipient_id
      and is_household_member(household_id)
  returning * into updated_row;

  if not found then
    raise exception 'care recipient not found';
  end if;

  return updated_row;
end;
$$;

revoke all on function set_care_recipient_photo(uuid, text) from public, anon;
grant execute on function set_care_recipient_photo(uuid, text) to authenticated;
