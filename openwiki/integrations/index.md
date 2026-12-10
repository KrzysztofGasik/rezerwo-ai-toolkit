# Files

- [Claude Code CLI integration in CI scripts](claude-code-cli.md) - How the CI scripts run `claude -p` through runClaude, including flags, stream-json parsing, captured skill and denied-tool data, tool restrictions, the CLAUDE_BIN override, and the Claude Code version pinned in the workflows.
- [GitHub Integration: Checkouts, Labels, Artifacts, and Comments](github-actions-and-comments.md) - How the skill-check and app-check workflows use GitHub: trusted base versus untrusted PR checkouts, job-to-job artifacts and retention, the marker-based PR comment upsert, the run-eval label lifecycle, fork-PR behavior, and per-job token scopes.
- [Langfuse integration](langfuse-tracing.md) - Optional Langfuse integration: CI run traces from metrics files, the merged 1/0 score written when a PR closes, OpenWiki LangChain tracing through a preload module, and the LANGFUSE_* configuration variables and failure behavior.
