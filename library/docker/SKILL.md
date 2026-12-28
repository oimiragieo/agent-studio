---
name: docker
description: Use when writing or fixing a Dockerfile or a Compose file, running an app with its database locally, shrinking or hardening an image, or when a container will not start, loses data, is unhealthy or cannot reach another service. Covers stale volumes, start order, secrets, signals, Windows and Apple Silicon traps, and Compose on one server.
from: ecc/docker-patterns, ecc/deployment-patterns, agent-studio/docker-compose, agent-studio/container-expert
---

# Docker

The image that works on the developer's machine often works because a bind mount hides what is really in it. Test the production target with no mounts before you call it done.

## Image

- Order the layers: base, system packages, lockfile, install, source, build. Copying the source before the install reinstalls everything on each edit.
- Choose the base by dependencies. Prebuilt Python wheels and native Node modules are mostly glibc, so `slim` is the default. Use `alpine` when everything is pure or static. Never copy `node_modules` or a virtualenv between a glibc stage and a musl stage.
- Ship production dependencies only. Copying `node_modules` from the install stage brings the dev tools along. Run `npm prune --omit=dev` after the build, or install again with `--omit=dev`.
- `COPY` writes files as root even after `USER`. Use `--chown`, and create the folders the app writes to before you switch user. Symptom: `EACCES` in production only.
- Use a numeric `USER` such as `10001`. Kubernetes `runAsNonRoot` rejects an image whose user is a name.
- Use the array form of `CMD` and start the program itself, not `npm start` or a shell line. Otherwise SIGTERM may not reach the app: every stop takes 10 seconds, ends with exit code 137 and drops requests. Add `init: true` if the app spawns children.
- Pin at least the minor version. Pin the digest too if a bot will keep it fresh. A digest nobody updates is an unpatched image.
- `.dockerignore` needs `.git`, `.env*`, `node_modules` and build output. Without it, `COPY . .` bakes secrets in and replaces the installed modules with the host's.

## Secrets

- `ARG` and `ENV` stay readable in the image. For a build credential use `RUN --mount=type=secret,id=npm_token ...` and pass it with `--secret`.
- Browser variables (`VITE_*`, `NEXT_PUBLIC_*`) are fixed at build time. Setting them at run time does nothing, and the same image cannot serve staging and production with different values. Serve such settings from an endpoint or a small config file.
- Compose file-based `secrets:` work without Swarm. They mount at `/run/secrets/<name>`. Official database images accept `*_FILE` variables that point there.
- `.env` next to the Compose file fills in `${VAR}` in the YAML. It does not enter the container. `env_file:` does that. Write a literal `$` as `$$`.
- `docker compose config` and `docker inspect` print secrets in clear text. Do not paste their output into a log or a ticket.

## Compose for development

- `depends_on` alone waits for the process to start, not for it to be ready. Use `condition: service_healthy` with a healthcheck, and `service_completed_successfully` for a migration job. The app must still reconnect when the database restarts later.
- A source mount over `/app` hides the image's `node_modules`. The usual fix is an anonymous volume on `/app/node_modules`, and that volume survives rebuilds. Symptom: "module not found" right after adding a package and rebuilding. Fix: `docker compose up --build -V`.
- Scripts in `/docker-entrypoint-initdb.d` and variables such as `POSTGRES_PASSWORD` apply only when the data folder is empty. Editing them later changes nothing. Alter the database, or wipe a development volume on purpose.
- The Postgres image from version 18 keeps data under `/var/lib/postgresql/<major>`. Mount the volume at `/var/lib/postgresql`, not at the old `/data` path. No major version can read the files of another: dump and restore, or use `pg_upgrade`.
- `docker compose restart` keeps the old settings. After changing environment, ports or image, run `docker compose up -d`.
- `docker-compose.override.yml` loads by itself, and lists such as `ports` are added to, not replaced. Keep development ports and mounts out of the base file, or production publishes them.
- The project name comes from the folder name. Two folders with the same name share containers and volumes. A second checkout with another name gets an empty database and then fights for the same host ports. Set `-p` on purpose.
- Inside a container, `localhost` is that container. Use the service name and the container port. The app must listen on `0.0.0.0`.
- Publish a development database as `127.0.0.1:5432:5432`. Published ports bypass common host firewalls such as ufw.

## Healthchecks

- The tool must exist in the image. Slim images often have no `curl` or `wget`, and the container then stays unhealthy while the app is fine.
- Use `127.0.0.1`, not `localhost`. On Alpine, `localhost` can resolve to IPv6 while the app listens only on IPv4.
- Plain Docker marks a container unhealthy but does not restart it. Only an exit triggers the restart policy.

## Windows and Mac

- "exec /entrypoint.sh: no such file or directory" for a file that is there usually means CRLF line endings. Add `*.sh text eol=lf` to `.gitattributes` and check the file out again. The other cause is a first line that names a missing shell, such as Bash on Alpine.
- Mounting a Windows folder into a Linux container is slow and often sends no file-change events. Keep the repository inside the WSL file system, or use `develop.watch` with `docker compose watch`.
- "exec format error" means the wrong processor. Images built on Apple Silicon need `--platform linux/amd64` for most servers.
- A Linux container proves nothing about Windows or macOS behaviour. Test those on native runners.

## Compose on one server

Fine for one host where a few seconds of downtime per deploy is acceptable. Move on when you need a second host or no downtime.

- Set `restart: unless-stopped` and a memory limit. `deploy.resources.limits` works without Swarm.
- Set log rotation. The default `json-file` driver has no size limit and fills the disk. Use `max-size: 10m` and `max-file: "3"`.
- Update with `docker compose pull`, then `docker compose up -d`. Running `down` first only adds downtime.
- A named volume is not a backup. Schedule a dump to another machine and restore it once.
- `down -v`, `docker volume rm` and `docker system prune --volumes` delete data. Name the volumes and ask first.

## Prove it

- `docker compose config --quiet` parses. `docker compose up -d --wait` exits 0 when every healthcheck passes. A service without one counts as fine as soon as it runs, so give each one a check.
- Run the production target with no source mount and as its real user. Add `--read-only --tmpfs /tmp` to find hidden writes. Load a page that uses the database.
- `docker compose down` then `up -d`: the data is still there.
- `docker stop <name>` returns in well under 10 seconds.
- `docker history --no-trunc <image>` shows no secret, and `docker run --rm <image> id` is not root.
- False pass: "Up" in `docker ps`. It says the process has not exited, not that it answers.
