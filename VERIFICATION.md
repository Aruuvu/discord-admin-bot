# Verification report

## Automated (run in this build environment)

| Check | Result |
|---|---|
| `npm install` | PASS — 132 packages added, Node v24.22.1 / npm 10.9.4 |
| `npm run build` (`tsc`) | PASS — no errors (after fixing builder-type and Role/Channel lookup errors found in the first build) |
| `npm test` (vitest) | PASS — 4 files, 13/13 tests (duration, embed/URL validation, webhook-token encryption + redaction, Honey Pot counts). One Honey Pot test initially failed (reset-window `>` vs `>=`); fixed in `honeypot-service.ts` and re-ran green. |
| Command registry (`node -e require('./dist/core/command-loader.js')`) | PASS — 26 top-level commands, 26 unique names, no duplicates. Verified subcommands: `/staff setup` + `/staff permissions view|set|remove`, `/honeypot setup|remove|list|status|configure|count|reset|dryrun`, `/embed` and `/components create|edit|preview|send`, `/webhook create|edit|delete|send|list`. No presence command — presence is variables-only. |
| Secret scan | PASS — no real token/secret patterns in source, `.env.example` (placeholders only), README, or VERIFICATION.md; no `.env` file was created. |

## Live Discord verification — NOT yet run

Per spec §13, a feature is verified only after a successful test in a
Discord test server. That requires a real bot token, a test guild, and
staff test accounts, none of which were available in this build
environment. The following must be run by the operator before claiming
full verification:

- B: access levels (Bot Owner / Server Owner / Administrator / Moderator /
  Regular Member / no-role) — try each command and old buttons.
- C: ban/kick/warn/timeout success + invalid duration/reason, missing bot
  permissions, hierarchy-equal target, DM enabled vs disabled, duplicate
  Confirm clicks, case/history retrieval, warning remove/clear.
- D: embed create/validate/preview/edit/send, Components V2 send, webhook
  create/edit/send/list/delete + secret redaction, role add/remove.
- E: Honey Pot each punishment mode, exemptions, bot/webhook exclusion,
  count expiry, duplicate-message prevention, dry-run, missing permissions,
  restart persistence. `/honeypot setup` must post the "Honey Pot Active"
  embed in the selected channel, and must still save the setup if the
  embed cannot be sent.
- F: presence is now variables-only (no presence command): verify each
  DEFAULT_STATUS / DEFAULT_ACTIVITY_TYPE / DEFAULT_ACTIVITY_TEXT /
  DEFAULT_STREAMING_URL value applies on restart, and streaming without
  a URL shows no activity. (Old Bot Owner-only presence-command test no
  longer applies.)
- G: DB restart/recovery, concurrent Honey Pot events, migration, reconnect,
  rate-limit handling.

Suggested test-server checklist: create a test guild, invite the bot with
the permissions in README, set `DISCORD_GUILD_ID` to the test guild,
`npm run deploy-commands`, then walk the list above and record
pass/fail per item in this file.
