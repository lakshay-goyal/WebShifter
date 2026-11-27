# Workflow — hotfix

1. Reproduce on staging; capture logs and the affected URL/route.
2. Identify whether the cause is a service module, theme, WordPress/Woo update or host.
3. Apply the smallest change in the owning layer.
4. Do not combine a hotfix with a refactor.
5. Run the focused check plus the health endpoint.
6. Deploy the code; do not run an unplanned database migration.
7. Verify the user-facing path and monitor logs.
8. Write a short incident note: cause, fix, follow-up, prevention.
