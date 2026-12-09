# Online deployment checklist

This repository contains the realm API, MySQL backend, and optional live world-server process. The source and CI configuration do not provision a public host, database, DNS name, TLS certificate, or production credentials. Complete this checklist before advertising public online worlds as live.

## 1. Prepare secrets and environment

1. Copy `.env.online.example` to `.env` on the deployment host.
2. Replace every `REPLACE_...` value with independently generated secrets. Keep `.env` out of Git.
3. Set `GBQ_WORLD_SECRET` to the same random value for the realm backend and every world-server process. Use at least 32 characters; a 48-byte random hex value is recommended.
4. Set `GBQ_WORLD_PUBLIC_URL` to the externally reachable WebSocket URL for the world server. Production clients require `wss://` behind a TLS reverse proxy.
5. Configure the frontend build with `VITE_REALM_URL=https://<your-realm-api-host>` so static hosting does not send API requests to its own HTML origin.

## 2. Start and verify services

The root `docker-compose.yml` defines MySQL and the realm backend, with the world server behind the `worlds` profile. On the host, validate configuration before starting:

```sh
docker compose --profile worlds config --quiet
docker compose --profile worlds up -d --build
docker compose ps
```

Check the backend health endpoint at `/api/health` and the world process health endpoint at `/health`. The realm reports world-server registrations only after authenticated heartbeats arrive. A world with no fresh heartbeat is not joinable.

## 3. Reverse proxy and networking

- Publish the realm API over HTTPS and proxy WebSocket upgrades for `/ws`.
- Publish each world server over HTTPS/WSS and proxy WebSocket upgrades to its internal listener.
- Keep MySQL and internal service ports private; do not expose the database to the public internet.
- Set each world server's `GBQ_WORLD_PUBLIC_URL` to its own public WSS endpoint, not its Docker-only hostname.
- Use a stable world-server ID and distinct world IDs for each process. Do not let multiple processes claim the same world.

## 4. TLS reverse proxy

An example Nginx configuration for the realm API and world WebSocket endpoint is provided at [`deploy/nginx/lanterns.conf.example`](../deploy/nginx/lanterns.conf.example). Replace both hostnames and certificate paths, obtain valid certificates, install the file under `/etc/nginx/conf.d/`, then validate with `nginx -t` and reload Nginx. The example assumes Compose publishes backend and world ports only on loopback on the same host. Keep the MySQL port private.

## 5. Frontend deployment

Build the game with the public realm API origin configured:

```sh
VITE_REALM_URL=https://<your-realm-api-host> npm run build:itch
```

Deploy the generated itch.io package or GitHub Pages build using the repository workflows. A successful static-site deployment does not prove that the realm API or world servers are publicly reachable.

## 6. Production smoke test

1. Open the deployed game and confirm the realm health indicator reports online.
2. Register or sign in with a test account.
3. Confirm the world directory shows a world as online only after its heartbeat is accepted.
4. Join the world from two separate browsers/accounts and verify both players appear and can exchange chat.
5. Stop the world process and verify the world becomes unavailable after heartbeat expiry; restart it and verify it returns.
6. Check backend and world logs for authentication failures, rejected tickets, capacity errors, and repeated disconnects.

## Security and operational notes

- World join tickets are short-lived and one-use. The client now retries a dropped world connection with a newly issued ticket, using bounded exponential backoff (1, 2, 4, 8, then 15 seconds). Manual disconnect cancels retries; repeated failures stop after five attempts. A reconnect never reuses a consumed ticket.
- Use separate strong database credentials and a strong world HMAC secret. Rotate them if exposed.
- Configure backups for the MySQL data volume and test restores.
- Add monitoring and alerting for backend health, world heartbeats, CPU, memory, disk, and database availability.
- The world server currently relays player messages and positions; authoritative combat, quest, and loot simulation are not moved to the server by this deployment guide.

## Current limitations

No public production host or credentials are configured by this repository change. Public online play remains dependent on the operator provisioning DNS, TLS, backend hosting, MySQL, world-server hosting, and the matching frontend `VITE_REALM_URL`.
