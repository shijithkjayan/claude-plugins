# claude-plugins

My Claude Code plugins, mods, skills and commands, published as one plugin marketplace.

| Folder | What goes there |
| --- | --- |
| `mods/` | Mods: hooks modules that change Claude Code's interface or behaviour (panes, bands, themes) |
| `plugins/` | Full plugins (agents, MCP servers, hooks, or several of these together) |
| `skills/` | Skills, each in its own folder with a `SKILL.md`, packaged as a plugin |
| `commands/` | Slash commands, packaged as a plugin |

Every installable entry is a folder with its own `.claude-plugin/plugin.json`, listed in
[`.claude-plugin/marketplace.json`](.claude-plugin/marketplace.json) with its folder as `source`.

## What's here

| Name | Kind | What it does |
| --- | --- | --- |
| [session-status](mods/session-status) | mod | Sessions pane grouped by state, with summaries, archive suggestions and a roast. Desktop app only. |
| [blog-writing-style](skills/blog-writing-style) | skill | Writes and edits blog posts in my style: casual, honest, funny, with real numbers and GIFs. |

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install session-status --marketplace shijithkjayan/claude-plugins
```

Answer `y` to add the marketplace, then pick a scope.

From a shell:

```bash
claude plugin install session-status --marketplace shijithkjayan/claude-plugins
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then
Plugins, Add marketplace with `shijithkjayan/claude-plugins`, then Add plugin.

## Add a new entry

1. Put it in the right folder, with a `.claude-plugin/plugin.json`.
2. Add it to `plugins` in `.claude-plugin/marketplace.json`.
3. Run `claude plugin validate <folder>` (and `claude plugin test <folder>` for a mod).
