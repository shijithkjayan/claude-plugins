# session-status

A Claude Code mod that shows where each of your Claude Code sessions stands.

> **Desktop app only.** It reads your sessions from the Claude desktop app, so it works in the app's Code tab. In a `claude` session started from a terminal it stays switched off: no pane, no band, and `/sessions` says it needs the desktop app.

![The Sessions pane beside a chat, with the roast at the top, session cards grouped by state, and the counts band above the prompt](assets/screenshot.png)

- **Sessions pane**: sessions grouped and color-coded by state (needs you, failed, working, unread, idle), each as a card with its repo, branch, last activity, PR, and a one-line Haiku summary (More/Less for long ones).
- **Archive suggestions**: sessions with a merged or closed PR, or no recent activity, get a "Can archive" hint and an Archive button.
- **Hide**: hide a session (say, a chat for random questions) from the list, the counts, the roast and the summaries; it stays hidden across sessions, and the Hidden section at the bottom unhides it.
- **Roast**: a savage, Haiku-written roast of your open sessions at the top of the pane.
- **Band above the prompt**: counts per state, with an Open button for the pane.

Refreshes every 60 seconds. `/sessions` reopens the pane.

## Develop

```bash
claude plugin validate .
claude plugin test .
```
