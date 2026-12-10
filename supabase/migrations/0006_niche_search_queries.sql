-- Tapline Finder searches Instagram bios with these phrases. Add "@ca" / "@gb" to search from a country.
alter table niches add column if not exists search_queries text[] not null default '{}';
