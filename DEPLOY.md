# HTTPS deployment for a single Docker host

This alternate build is for a synthetic competition portal on a VPS with an existing DNS name. No hosting purchase is necessary for running the local submission.

1. Install Docker with Compose on a host and point a DNS name at it. Permit inbound TCP ports 80 and 443. Only the Caddy service publishes ports.
2. Copy .env.example to .env. Set DOMAIN to the hostname without a protocol or trailing slash. Choose separate private ADMIN_PASSWORD and STUDENT_PASSWORD values (16 to 150 characters, for example two independently generated 32-character alphanumeric strings). These replace the local README passwords for this hosted demo. Keep .env private.
3. Run `docker compose up -d --build` in this folder. Check `docker compose ps` and `docker compose logs --tail 50`. Caddy manages HTTPS. Check https://YOUR-DOMAIN/api/health and sign in using ADMIN or SP26-BCS-002 with your chosen password.
4. Only the first startup initializes an empty database. Subsequent restarts keep records in the campus volume. Password environment changes do not rotate existing hashes. Do not delete volumes or manually seed a live database.
5. Back up with `docker compose exec portal node backend/backup.js /data/snapshot-01.db` then `docker compose cp portal:/data/snapshot-01.db ./snapshot-01.db`. Use fresh names and store copies privately away from the server. Test restoring the copy on a separate host before replacing any live database.

Use one portal instance, local disk and the bundled proxy. The configured proxy overwrites the client address header. Do not publish the portal port or use TRUST_CADDY behind a proxy that does not overwrite it. Restarting the server invalidates local sessions. This exercise uses shared synthetic student credentials and simulated payments. Real student data would require individual account provisioning, privacy review, security review, operations monitoring and a capacity test.
