# Discord Administration Bot

Secure, modular Discord bot for server moderation, administrative utilities,
Honey Pot protection, staff access control, audit logging, and global
bot-presence management. Slash commands only — no prefix commands.

Stack: TypeScript, discord.js v14 (current stable), SQLite (`better-sqlite3`,
single-instance), environment variables for secrets.

## Commands (all slash commands)

| Group | Commands |
|---|---|
| Moderation (Moderator+) | `/ban`, `/kick`, `/warn`, `/timeout`, `/purge`, `/slowmode`, `/lock`, `/unlock` |
| Warnings / cases (Moderator+) | `/warnings view|remove|clear`, `/modhistory`, `/case view` |
| Audit / staff (Admin / Server Owner) | `/logs setup|disable|view`, `/staff setup`, `/staff permissions view|set|remove` |
| Admin utilities (Admin+) | `/embed create|edit|preview|send`, `/components create|edit|preview|send`, `/serverinfo`, `/userinfo`, `/roleinfo`, `/channelinfo`, `/avatar`, `/botinfo`, `/ping`, `/role add|remove` |
| Webhooks (Admin+) | `/webhook create|edit|delete|send|list` |
| Honey Pot (Admin+) | `/honeypot setup|remove|list|status|configure|count|reset|dryrun` |
| Moderator DM (Moderator+) | `/dm send` |

Access hierarchy: Bot Owner > Server Owner > Administrator > Moderator >
Regular Member. Every command **and** every button/modal revalidates
server-side. Unauthorized reply (ephemeral, exact):
> You do not have permission to use this command. This bot is restricted to authorized server staff.

High-impact actions (ban/kick/warn/timeout, warning clear, purge >20,
webhook delete, Honey Pot KICK/BAN, DM send) require an ephemeral
Confirm/Cancel button. Confirmations expire after `CONFIRM_EXPIRY_MS`
(default 5 min), are single-use, and revalidate permissions, hierarchy,
and target state when clicked.

## Quick start

```bash
cp .env.example .env   # fill in DISCORD_TOKEN, DISCORD_CLIENT_ID, BOT_OWNER_ID
npm install
npm run build
# Register slash commands (guild = instant, for testing; global = up to ~1h to propagate)
npm run deploy-commands
npm start
```

For development, set `DISCORD_GUILD_ID` to your test server ID before
`npm run deploy-commands`, then remove it for a global deploy.

## Bot setup in Discord

1. https://discord.com/developers/applications → New Application →
   Bot → Reset Token (copy it into `.env` as `DISCORD_TOKEN` — never share it).
2. Enable **Privileged Gateway Intents**: Server Members, Message Content.
   - Server Members is needed for role-hierarchy checks.
   - Message Content is requested for future automod; Honey Pot itself only
     needs the message's channel/author, which `GuildMessages` provides.
3. OAuth2 → URL Generator: scope `bot` + `applications.commands`, permissions:
   Ban Members, Kick Members, Timeout Members, Manage Messages, Manage
   Channels, Manage Roles, Manage Webhooks, Send Messages, Embed Links,
   Read Message History, View Channel. Use least privilege for your server.
4. Invite the bot, then in Server Settings → Roles drag the bot's role
   **above** the roles it must moderate (Discord hierarchy rule).
5. In your server: `/staff setup moderator_role:<role>` (Server Owner only),
   `/logs setup channel:#mod-logs`, `/honeypot setup channel:#honeypot`.

## Configuration (.env)

See `.env.example`. Required: `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`,
`BOT_OWNER_ID`. Optional: `DISCORD_GUILD_ID`, `DATABASE_PATH`
(default `./data/bot.db`), `WEBHOOK_ENCRYPTION_KEY` (64 hex chars — required
in production to encrypt stored webhook tokens), `DEFAULT_STATUS`,
`DEFAULT_ACTIVITY_TYPE`, `DEFAULT_ACTIVITY_TEXT`, `DEFAULT_STREAMING_URL`, `CONFIRM_EXPIRY_MS`,
`DM_COOLDOWN_SECONDS`, `SUPPORT_SERVER_URL` (invite link to the main/support
server, shown as the "Join Main Server" button in `/botinfo`; leave empty
to hide that button).

`/botinfo` shows the bot's avatar, server count, total member count,
uptime, bot ID and discord.js version, plus "Join Main Server" (only when
`SUPPORT_SERVER_URL` is set) and "Invite Bot" link buttons.

## Honey Pot

`/honeypot setup channel:#trap` then `/honeypot configure`:
`enabled`, `punishment` (TIMEOUT/KICK/BAN — KICK/BAN need button confirmation),
`timeout_duration` (e.g. `10m`, max 28d), `threshold` (default 3),
`escalation` (`none`|`escalate`), `reset_period` (e.g. `24h`),
`custom_reason`, `warn_first` (default true — below threshold is a warning
only), `dm_notify`, `dry_run`, `exempt_role_add`, `exempt_user_add`.
`/honeypot setup` also posts a public "Honey Pot Active" embed in the
selected channel showing status, punishment, timeout, threshold,
first-violation, DM notification and dry-run settings. If the bot cannot
send it (missing Send Messages / Embed Links permission), the setup is
still saved and the admin is told the embed could not be sent.
Counts are per guild+channel+user, atomic (transaction), and reset after
`reset_period` of inactivity. Each message ID is processed once
(`honeypot_events` primary key). Bots, webhooks, and the Server Owner are
never punished. Message edits are **not** violations (spec §6).

## Presence (variables only — no presence command)

Presence is set ONLY via variables: `DEFAULT_STATUS`
(`online|idle|dnd|invisible`), `DEFAULT_ACTIVITY_TYPE`
(`playing|streaming|listening|watching|competing|none`),
`DEFAULT_ACTIVITY_TEXT`, and `DEFAULT_STREAMING_URL` (Twitch/YouTube URL,
required for streaming). Status and activity are separate fields.
Change the variables in Railway and redeploy/restart the bot to apply.
There is no command to change presence from Discord.

## Database

SQLite, WAL mode, schema versioned with `PRAGMA user_version` (v1).
Migrations: `src/database/migrations.ts` (authoritative, applied on start)
and `src/database/migrations/001_init.sql` (same schema as SQL).
Tables: `guild_config`, `staff_roles`, `cases`, `honeypot_config`,
`honeypot_counts`, `honeypot_events`, `audit_logs`, `lock_states`,
`webhook_records` (token AES-256-GCM encrypted), `presence_config`,
`dm_cooldowns`. Back up `data/bot.db` (copy it while the bot is stopped, or
use SQLite's `.backup`); restore by replacing the file.

## Security notes

- No token/secret is hardcoded or logged. Webhook tokens are encrypted at
  rest and never displayed or logged; only webhook IDs/names appear in output.
- DM contents are never written to public/server logs — only metadata
  (sender, recipient, guild, timestamp, delivery result).
- `/lock` saves the prior @everyone `SendMessages` state; `/unlock` restores
  it and refuses to guess if no saved state exists.
- Rate limits: Discord API errors are caught per-command; `/dm` has a
  per-moderator cooldown (`DM_COOLDOWN_SECONDS`, default 30s).

## Troubleshooting

| Symptom | Fix |
|---|---|
| Commands don't appear | Re-run `npm run deploy-commands`; guild deploy is instant, global takes up to ~1h; check `DISCORD_GUILD_ID`. |
| "Missing Permissions" | Check bot role position (must be above targets) and the permissions listed above. |
| Bot can't DM a user | User has DMs disabled — the action still completes and the DM status (`blocked`/`failed`) is reported to the moderator and stored on the case. |
| Honey Pot does nothing | Check the channel is configured (`/honeypot list`), enabled, user isn't exempt/owner/bot, and the bot can see the channel. |
| `WEBHOOK_ENCRYPTION_KEY` error | Set a 64-hex-char key in `.env` (generate with the command in `.env.example`). |

## Limitations (spec deviations, documented not silent)

1. **Components V2 builder is partial.** It uses the real `IsComponentsV2`
   flag with `ContainerBuilder`/`TextDisplayBuilder`/`SeparatorBuilder`
   (text + separator blocks). String/User/Role/Mentionable/Channel selects
   and Media Gallery are **not** implemented in the builder — the command
   says so instead of substituting embeds. Adding them requires select
   builders + interaction handlers in `src/components/`.
2. **`/embed edit` loads title/description/color/fields** from the target
   message; author/footer/thumbnail/image/URL are not reloaded into the
   session (they are preserved only if re-entered). The modal edits
   title/description/color and adds fields.
3. **`/components edit`** loads the message into a session; sending creates
   the draft as the message's new components only via the Send button in
   the originating channel — `/components send` always sends a new message.
4. **Honey Pot escalation `escalate`** is stored and audited but does not
   silently upgrade TIMEOUT→KICK→BAN; the configured punishment is applied
   at threshold, per spec §6 ("do not silently escalate").
5. **Message Content intent** is requested but Honey Pot does not read
   message text; it is reserved for future automod.
6. **Tests are unit tests only** (see below). Live Discord verification
   (Section 13 B–G of the spec) requires a test server + bot token and has
   **not** been run here — see `VERIFICATION.md`.

## Tests

```bash
npm test   # vitest: duration parsing, embed validation, URL validation,
           # webhook-token encryption round-trip + redaction, Honey Pot counts
```

## Project structure

```
src/
  core/        config, command-loader, types (pending confirmations)
  commands/    moderation, warnings, cases, utilities, embed, components,
               webhook, honeypot, dm, logs, staff, roles
  services/    permission, moderation, notification, audit, honeypot, presence
  database/    connection, migrations (+ migrations/001_init.sql), repositories
  events/      ready, interaction-create, message-create, message-update
  components/  buttons, modals, select-menus, sessions (embed/V2 drafts)
  utils/       duration, validation, formatting, errors, crypto, confirm
  tests/       vitest unit tests
  index.ts     entry point
  deploy-commands.ts  slash-command registration
```
