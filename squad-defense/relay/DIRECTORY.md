# Open-sessions directory (design only, not built)

Goal: the ship's scan screen lists open multiplayer sessions. The relay Hub already knows every online host,
so the directory lives in the same Worker. No new server.

1. Host side: when a room is created or changes, the exe sends the relay one message
   `{t:'rooms', list:[{code, name, players, max, started, mission, listed}]}` (new, tiny). `listed` is the host's
   "Show in scan list" toggle, default OFF (friends-only by link) so a private room never appears by accident.
2. Relay side: Hub keeps `hostId -> rooms` in memory (it is rebuilt when hosts reconnect, nothing stored).
   `GET /api/sessions` returns listed, not-started rooms: `[{hostId, code, hostName, players, max, mission, level, ageSec}]`
   with CORS open. Capped at 50, newest first.
3. Join: the scan screen opens `https://<relay>/h/<hostId>/#join=<code>` (same link a friend would use).
4. Game side: the scan (15 s cooldown, no cost) calls `/api/sessions` and shows the rows next to generated planets.
   The relay address comes from the page the player loaded; the offline/solo build hides the list.
5. Safety: names are text only (escaped), 16 chars; a host may list at most 1 room; rate limit 1 request/s per IP;
   a host that disconnects disappears at once. No accounts, no logins.
6. Growth: one Durable Object is enough for hundreds of hosts. Past that, shard Hubs by host id and keep a small
   directory object. Cost on the free plan: requests only, no storage.
Open question for Doc: should the scan list show only rooms of players at a similar level, or everyone?
