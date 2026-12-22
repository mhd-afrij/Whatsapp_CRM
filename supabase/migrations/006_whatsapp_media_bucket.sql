-- Private WhatsApp Media Storage Bucket (Additive Migration)
-- Creates private bucket 'whatsapp-media' (public = false) with MIME & size limits.
-- Do not apply automatically to production without review.

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'whatsapp-media',
  'whatsapp-media',
  false,
  26214400, -- 25 MiB
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'video/mp4',
    'video/webm',
    'audio/ogg',
    'audio/mpeg',
    'audio/mp4',
    'audio/webm',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Restrict storage.objects in whatsapp-media to service_role only;
-- authenticated users receive short-lived signed URLs via backend authorization.
drop policy if exists whatsapp_media_no_public_access on storage.objects;
create policy whatsapp_media_no_public_access on storage.objects
  for all to service_role
  using (bucket_id = 'whatsapp-media')
  with check (bucket_id = 'whatsapp-media');

commit;
