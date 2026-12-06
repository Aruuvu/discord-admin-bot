# Deploy to Railway

Railway keeps the bot online 24/7. It deploys from GitHub, so push this
project to GitHub first, then connect it in Railway.

## 1. Push to GitHub

Create a repo (for example `Aruuvu/discord-admin-bot`, private is fine)
and push this folder. Do NOT commit `.env` — it is in `.gitignore`.
Only `.env.example` is committed.

## 2. Create a Railway project

1. Go to https://railway.app — sign in with GitHub.
2. New Project → Deploy from GitHub repo → pick `discord-admin-bot`.
3. Railway detects Node, installs, builds (`npm install && npm run build`)
   and starts (`npm start`) from `railway.json`.

## 3. Set variables in Railway

Service → Variables → add these (Raw Editor):

```
DISCORD_TOKEN=<your Bot Token from Discord Developer Portal > Bot > Reset Token>
DISCORD_CLIENT_ID=<your Application / Client ID>
DISCORD_GUILD_ID=<your test server Guild ID>
BOT_OWNER_ID=<your Discord User ID>
DATABASE_PATH=./data/bot.db
WEBHOOK_ENCRYPTION_KEY=<64 hex chars — generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))">
DEFAULT_STATUS=online
DEFAULT_ACTIVITY_TYPE=playing
DEFAULT_ACTIVITY_TEXT=
DEFAULT_STREAMING_URL=<Twitch/YouTube URL, only for streaming — leave empty otherwise>
SUPPORT_SERVER_URL=<invite link to your main/support server, e.g. https://discord.gg/your-invite-code — leave empty to hide the "Join Main Server" button in /botinfo>
CONFIRM_EXPIRY_MS=300000
DM_COOLDOWN_SECONDS=30
NODE_ENV=production
```

Never paste the token in chat or commit it. Put it only in Railway
Variables.

## 4. Persist the database (important)

Railway's filesystem is ephemeral — `data/bot.db` is lost on redeploy
unless you add a Volume.

1. Service → Settings → Volumes → Add Volume, mount path `/app/data`.
2. Set `DATABASE_PATH=/app/data/bot.db` in Variables.
3. Redeploy.

Without a volume, warnings, cases and Honey Pot counts reset on every
deploy. Presence is set by variables, so it is not affected.

## 5. Presence (variables only)

There is no presence command. Set these Railway Variables and redeploy
to change what the bot is playing / its status:

```
DEFAULT_STATUS=online
DEFAULT_ACTIVITY_TYPE=playing
DEFAULT_ACTIVITY_TEXT=
DEFAULT_STREAMING_URL=
```

`DEFAULT_STATUS`: `online` | `idle` | `dnd` | `invisible`.
`DEFAULT_ACTIVITY_TYPE`: `playing` | `streaming` | `listening` |
`watching` | `competing` | `none`.
`DEFAULT_STREAMING_URL` is required for `streaming` (Twitch/YouTube).

## 6. Register the slash commands

The bot now registers its slash commands automatically on startup
(`src/events/ready.ts`), so a Railway-only deploy is enough. Guild
registration is instant if `DISCORD_GUILD_ID` is set.

If you deployed before this fix, just redeploy in Railway — the
commands should appear in your test server within a minute or two.
You can also run the deploy step once manually from your computer
with the same variables in a local `.env`:

```
npm run deploy-commands
```

Guild deploy is instant. Then check Discord — the bot should be
online in your test server. Try `/ping` and `/botinfo`.

If commands do not appear, check the Railway logs for login errors
(401 = wrong token, check the Bot Token matches this Client ID)
and that the bot was invited with `bot` + `applications.commands`
scopes and Server Members + Message Content intents enabled.

## 7. After it is online

In Discord, as Server Owner:

```
/staff setup moderator_role:<your moderator role>
/logs setup channel:#mod-logs
/honeypot setup channel:#honeypot
```
