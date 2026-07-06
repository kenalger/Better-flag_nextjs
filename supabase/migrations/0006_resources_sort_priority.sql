-- 0006_resources_sort_priority.sql
-- Adds an optional pin/sort-priority lever to the resources list.
-- listResources() orders by sort_priority DESC (nulls last), then published_at DESC.
-- Higher value = higher on /resources; NULL = unpinned (falls back to date order).
ALTER TABLE public.resources ADD COLUMN IF NOT EXISTS sort_priority integer;

COMMENT ON COLUMN public.resources.sort_priority IS
  'Manual pin for the /resources list. Higher = higher on the page; NULL = unpinned (date-ordered).';
