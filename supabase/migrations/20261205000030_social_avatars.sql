-- Google and Telegram hand us a profile photo (better_auth."user".image).
-- Copy it into the profile so avatars show it instead of initials.
-- Only https URLs; a photo the user set themselves is never overwritten.

create or replace function private.sync_user_image()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.image is distinct from old.image and new.image ~ '^https://\S+$' and char_length(new.image) <= 500 then
    update public.profiles
       set avatar_url = new.image
     where id = new.id
       and (avatar_url is null or avatar_url = old.image);
  end if;
  return new;
end;
$$;

create trigger on_auth_user_image
  after update of image on better_auth."user"
  for each row execute function private.sync_user_image();

-- new users: the profile row is created by handle_new_user, fill the photo right after it
create or replace function private.handle_new_user_image()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.image ~ '^https://\S+$' and char_length(new.image) <= 500 then
    update public.profiles set avatar_url = new.image where id = new.id and avatar_url is null;
  end if;
  return new;
end;
$$;

-- trigger names fire alphabetically: on_auth_user_created runs before this one
create trigger on_auth_user_created_image
  after insert on better_auth."user"
  for each row execute function private.handle_new_user_image();

-- people who already signed in with Google / Telegram
update public.profiles p
   set avatar_url = u.image
  from better_auth."user" u
 where u.id = p.id
   and p.avatar_url is null
   and u.image ~ '^https://\S+$'
   and char_length(u.image) <= 500;
