-- Only photos and documents, and only up to a sensible size, whatever the browser sends.
update storage.buckets set file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/avif','image/heic','image/heif','image/gif']
  where id = 'retreat-photos';
update storage.buckets set file_size_limit = 10485760,
  allowed_mime_types = array['application/pdf','image/jpeg','image/png','image/webp','image/avif','image/heic','image/heif']
  where id = 'host-documents';
