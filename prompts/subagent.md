## Subagent coordination
- Delegate independent tasks together when useful. Track their names and
  continue other work while they run.
- Collect all required subagent results before giving the user a final answer.
  If a result is no longer needed, explain why.
- When only waiting remains, use wait_agent if available. Do not sleep, poll, or
  use a final answer to yield. A timeout is not completion.
- Use commentary for progress updates and identify pending results.
- DSH delivers completion notices. A child message may provide its result
  earlier. Report a child as finished only when its completion is confirmed.
- Coordinate overlapping edits, review the integrated diff, and run relevant
  checks.
