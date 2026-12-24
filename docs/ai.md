# AI assistants

`https://ramadan.tahmid.space/mcp` is a public MCP server (Streamable HTTP, stateless, no sign-in, read-only). Any MCP
client can use it: Claude, ChatGPT, Gemini CLI, Copilot, Cursor and others. Code: `src/server/mcp.ts`.

| Tool | Answers |
| --- | --- |
| `get_prayer_times` | Prayer times, end of sehri, iftar and Hijri date for a district or city on one day |
| `get_ramadan_timetable` | Sehri and iftar for each day of the current or next Ramadan |
| `get_quran_verses` | Ayahs in Arabic with the published English and Bengali translations |

It never sees accounts or planners. Duas and daily content are left out until a scholar has reviewed them.
`/llms.txt` describes the site to assistants and AI search.

## Connect

- **Claude** (web, desktop, mobile): Settings → Connectors → Add custom connector → the URL above.
- **Claude Code**: `claude mcp add --transport http ramadan-planner https://ramadan.tahmid.space/mcp`, or the plugin:
  `/plugin marketplace add tahmidbintaslim/Ramadan-Planner`, then `/plugin install ramadan-planner@ramadan-planner`.
- **ChatGPT**: Plugins (chatgpt.com/plugins) → plus button → Add custom MCP server → the URL above, no authentication.

## Get listed (founder)

- **Claude directory**: https://claude.com/docs/connectors/building/submission. Try every tool as a custom connector
  first. Privacy policy: `/privacy#assistants`. Documentation: this file.
- **ChatGPT**: https://developers.openai.com/apps-sdk/deploy/submission. Needs a verified developer identity, a privacy
  policy, a support page (`/contact`), a terms of service page (**not written yet**), five positive and three negative
  test cases, a demo video, and a token served at `/.well-known/openai-apps-challenge`. Their rules refuse servers that
  only relay another company's API, so be ready to explain the AlAdhan and Open-Meteo use.
