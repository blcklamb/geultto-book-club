-- The year review server uses the service role for cross-member aggregation
-- and recommendation writes. BYPASSRLS does not grant table privileges.
grant select on public.reading_log_books to service_role;
grant select, insert, update on public.year_in_review_recommendations to service_role;
grant select, insert, delete on public.year_in_review_generation_claims to service_role;
