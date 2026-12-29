-- The marketplace is called Tibeb Art, on tibebart.com.
-- Both stay editable in the dashboard under Admin → Marketplace settings.
ALTER TABLE platform_settings ALTER COLUMN marketplace_name SET DEFAULT 'Tibeb Art';
ALTER TABLE platform_settings ALTER COLUMN marketplace_domain SET DEFAULT 'tibebart.com';

UPDATE platform_settings SET marketplace_name = 'Tibeb Art' WHERE marketplace_name = 'Art Marketplace';
UPDATE platform_settings SET marketplace_domain = 'tibebart.com' WHERE marketplace_domain = '';
