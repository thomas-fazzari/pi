<h1 align="center">Pi configuration</h1>

<p align="center">
  My <a href="https://pi.dev">Pi</a> configuration, mainly tuned for running DeepSeek.
</p>

<p align="center">
  <img src="images/pi.png" alt="Pi's start screen" width="800">
</p>

## Extensions

| Extension     | Purpose                                                                       |
| ------------- | ----------------------------------------------------------------------------- |
| `ask-user`    | Lets the model ask multiple-choice questions in the TUI                       |
| `jobs`        | Runs servers, watchers, and long builds in the background                     |
| `large-paste` | Moves large pasted content to a file                                          |
| `powerline`   | Shows the git state, context, cost, and TPS on one line                       |
| `prompt`      | Draws the input box with the model and thinking level                         |
| `research`    | Indexes public sources for offline search across Pi sessions with SQLite FTS5 |
| `subagents`   | Runs independent tasks in parallel, each with its own context                 |
| `header`      | Draws the start screen                                                        |

The configuration also uses these tools:

- [pi-web-access](https://www.npmjs.com/package/pi-web-access) for web search
- [pi-fff](https://www.npmjs.com/package/@ff-labs/pi-fff) for file search
- [Cua Driver](https://cua.ai/cua-driver) for Computer Use
- [Context7](https://context7.com), [grep.app](https://grep.app), and [DeepWiki](https://deepwiki.com) for public library docs, code examples, and repository maps. These hosted services receive the queries.

## License

[MIT](LICENSE)
