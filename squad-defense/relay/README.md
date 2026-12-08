# Squad Defense relay (Cloudflare Worker)

What it does: the host's exe opens ONE outgoing connection to this Worker. Friends open
`https://<relay>/h/<hostid>/` and the page plus the game socket are passed through that connection.
Nothing to install for the host, no router settings, no download that antivirus can block.
The host id comes from a secret key stored on the host PC, so the friend link stays the same every time.

Deploy once (free plan is enough; needs a Cloudflare account):
    cd squad-defense/relay && npx wrangler login && npx wrangler deploy
It prints `https://squad-defense-relay.<your-name>.workers.dev`. Put that in `server/relay-config.mjs`
(DEFAULT_RELAY) and rebuild the exe, or drop a one-line `relay.txt` with the address next to the exe.

Local test: `npx wrangler dev --local --port 8787`, then `SD_RELAY=http://localhost:8787 npm run host`.

Limits: the game page is cached in the relay per host; friends' input is relayed as text frames (small).
All traffic of all hosts goes through one Durable Object (fine for friends, see DIRECTORY.md for growth).
