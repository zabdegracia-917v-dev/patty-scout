# Putting Scout online: AgentBase hosts the agent, Render hosts the website

- **AgentBase** hosts Scout's agent (imported from this repository as `patty-scout`, card name
  `scout`) and runs its AI on the company's AgentBase account.
- **Render** hosts the website so colleagues can open Scout. It calls the agent through the
  AgentBase proxy, signed in as the project's AgentBase Application.
- The database is the Postgres instance AgentBase provisioned.

See ADR-003 in [ADRS.md](ADRS.md).

## What runs where

| Piece                     | Where                                                                      | Reachable by                                                                  |
| ------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Scout's agent             | AgentBase (`patty-scout-a4888d78`, imported 2026-12-01)                    | Subscribed AgentBase Applications only                                        |
| AI                        | AgentBase LLM gateway                                                      | The hosted agent                                                              |
| `scout-web` — the website | Render web service, Singapore                                              | Anyone with the link; only `@917ventures.com` addresses can create an account |
| Database                  | AgentBase-provisioned Postgres (today shared with Envoy, separate schemas) | The agent and the website                                                     |
| Search                    | SerpApi, SearchApi as backup                                               | The agent and the website                                                     |

While AgentBase's credit balance is below zero, the proxy refuses calls (HTTP 402): **Run
discovery** and **Who's there** fall back to keyword matching (labelled), and Ask Scout and
playbook reviews do not answer. Topping up the credit switches the AI on; nothing needs
redeploying.

## Steps

Accounts are created by a person; nothing here signs up for anything on your behalf.

1. **AgentBase Variables.** In Studio, **Variables**, the namespace attached to the import,
   **Production**: besides `DATABASE_URL`, add `SERPAPI_API_KEY` and `SEARCHAPI_API_KEY`
   (values from `.env`). Without them the hosted agent searches sample events. Then
   **Pull latest & redeploy** on the agent's page.
2. **GitHub.** Done: private repository `patriciarecto/patty-scout`.
3. **Render.** At render.com, sign in with GitHub, install the Render GitHub app on the
   repository (github.com/apps/render/installations/new), then **New → Blueprint** and pick
   `patty-scout`. Render reads `render.yaml` and asks for the `sync: false` values, all in
   Scout's `.env`: `AGENTBASE_URL`, `AGENTBASE_TOKEN_URL`, `AGENTBASE_CLIENT_ID`,
   `AGENTBASE_CLIENT_SECRET`, `DATABASE_URL`, `SERPAPI_API_KEY`, `SEARCHAPI_API_KEY`.
   `BETTER_AUTH_SECRET` is generated. One service at the smallest paid size (`0.5c-512mb`);
   it can be switched to Render's free plan, which sleeps after 15 minutes idle.
4. **First check.** Open the address Render shows (`https://scout-web….onrender.com`), create
   an account with a `@917ventures.com` address, run discovery, and look up who is at an event.
5. **AgentBase credit.** Someone with access tops it up; Scout's AI then answers on the next call.

New code is not deployed on its own: after pushing, click **Pull latest & redeploy** on the
agent's page in Studio (Render redeploys the website from GitHub automatically).

## Settings reference (Render)

| Variable                                         | Purpose                                                              |
| ------------------------------------------------ | -------------------------------------------------------------------- |
| `PRECAST_LOCAL_AGENTS=0`                         | Reach Scout through the AgentBase proxy.                             |
| `AGENTBASE_URL`, `AGENTBASE_TOKEN_URL`           | The AgentBase API and its token endpoint.                            |
| `AGENTBASE_CLIENT_ID`, `AGENTBASE_CLIENT_SECRET` | The AgentBase Application (subscribed to the `patty-scout` listing). |
| `BETTER_AUTH_SECRET`                             | Signs sign-in sessions.                                              |
| `SIGNUP_ALLOWED_DOMAINS`                         | `917ventures.com`: only these addresses can create an account.       |
| `DATABASE_URL`                                   | The Postgres connection string.                                      |
| `SERPAPI_API_KEY`, `SEARCHAPI_API_KEY`           | Event and web search for the keyword fallbacks.                      |

The public address for sign-in comes from Render's `RENDER_EXTERNAL_HOSTNAME`; set
`BETTER_AUTH_URL` only when using your own domain.

## Other ways it can run

- **Agent on Render too:** a private Render service running `apps/agents/Dockerfile`, with the
  website calling it directly (`PRECAST_LOCAL_AGENTS=1`, `SCOUT_AGENTS_HOSTPORT`, a shared
  `AGENT_API_TOKEN`). Superseded by AgentBase hosting on 2026-12-01.
- **Claude directly:** `ANTHROPIC_API_KEY` on the agent, billed to whoever owns the key.

## Before inviting the team

- Close the DNS re-resolution gap in Scout's page reader (`apps/agents/src/mastra/lib/read-page.ts`):
  pin the address it checked when connecting.
- Replace the sample input sheet with the team's real targets.
- Once AgentBase credit is back, give Scout its own database (`pnpm db:provision`) instead of
  sharing Envoy's.
