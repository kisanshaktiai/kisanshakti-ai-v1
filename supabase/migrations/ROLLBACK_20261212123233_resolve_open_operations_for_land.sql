-- Rollback for resolve_open_operations_for_land: the function is kept (never deleted) and closed to callers.
REVOKE ALL ON FUNCTION public.resolve_open_operations_for_land(uuid, date) FROM PUBLIC, anon, authenticated, service_role;
