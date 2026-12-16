# session-status

A Claude Code mod that shows where each of your Claude Code sessions stands.

- **Sessions pane**: sessions grouped and color-coded by state (needs you, failed, working, unread, idle), each as a card with its repo, branch, last activity, PR, and a one-line Haiku summary (More/Less for long ones).
- **Archive suggestions**: sessions with a merged or closed PR, or no recent activity, get a "Can archive" hint and an Archive button.
- **Roast**: a savage, Haiku-written roast of your open sessions at the top of the pane.
- **Band above the prompt**: counts per state, with an Open button for the pane.

Refreshes every 60 seconds. `/sessions` reopens the pane.

## Develop

```bash
claude plugin validate .
claude plugin test .
```
