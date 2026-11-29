"""Process exit codes of the CLIs (`seo-agents local|fix|doctor|tasks`, `python -m seo_agents.<stage>`)."""

EXIT_OK = 0
EXIT_FAILURE = 1        # `raise SystemExit(message)`: Python prints the message to stderr and exits with 1
EXIT_INVALID_INPUT = 2  # invalid input or a failed precondition (missing path, unknown stage, configuration error)
EXIT_PENDING = 3        # harness tasks are waiting in context/seo/tasks/
EXIT_PARTIAL = 4       # seo-fix: some fixes applied, others in conflict or rolled back
