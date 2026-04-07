# TrueNAS Container Deploy

Cross-platform desktop CLI + web UI tool for deploying containers to TrueNAS SCALE servers over SSH.

## Features

- **Multi-server management** — Configure and manage multiple TrueNAS servers
- **SSH connection layer** — Key-based and password auth with retry/timeout handling
- **GitHub integration** — Clone/pull repos, browse and select specific commits
- **Docker deployment** — Auto-detect docker-compose or Dockerfile, idempotent deploys
- **Real-time feedback** — Step-by-step progress indicator and live terminal output
- **Deployment history** — Per-server JSONL history with filtering
- **Security** — Encrypted config, OS keychain for secrets, shell command sanitization
- **Dry-run mode** — Simulate deployments without making changes
- **Rollback** — Automatic rollback on failed deployments
- **CLI + GUI** — Full CLI for scripting, Electron desktop app for visual control

## Tech Stack

- **Electron** + **React** + **TypeScript** + **Tailwind CSS**
- **ssh2** for SSH/SFTP, **keytar** for OS keychain, **Zod** for validation
- **Zustand** for state, **Commander** for CLI

## Setup

```bash
# Install dependencies
npm install

# Development mode (with hot reload)
npm run dev

# Build for production
npm run build

# Package as executable
npm run package
```

## CLI Usage

```bash
# Add a server
truenas-deploy servers add -n "MyNAS" -H 10.0.0.116 -u truenas_admin -k ~/.ssh/id_ed25519

# Test connection
truenas-deploy servers test MyNAS

# Check server status
truenas-deploy status MyNAS

# Deploy a repository
truenas-deploy deploy MyNAS https://github.com/user/app.git

# Deploy specific commit with dry run
truenas-deploy deploy MyNAS https://github.com/user/app.git --commit abc1234 --dry-run

# Deploy with options
truenas-deploy deploy MyNAS https://github.com/user/app.git \
  -b develop \
  --sub-dir backend \
  --env DB_HOST=localhost \
  --health-url http://localhost:8080/health \
  --force-rebuild

# View deployment history
truenas-deploy logs MyNAS
```

## Deployment Pipeline

1. **Validate Connection** — SSH connect to target server
2. **Detect Environment** — Identify TrueNAS SCALE version
3. **Check Dependencies** — Verify Docker, Docker Compose, Git
4. **Clone or Pull** — Git operations on remote server
5. **Checkout Commit** — Pin specific version (if selected)
6. **Detect Deploy Method** — docker-compose.yml or Dockerfile
7. **Build Image** — `docker compose build` or `docker build`
8. **Stop Existing** — Gracefully stop running containers
9. **Start Containers** — `docker compose up -d` or `docker run`
10. **Health Check** — HTTP poll or container status verification
11. **Record History** — Append to deployment log

On failure after step 5, automatic rollback to previous commit + restart.

## Security

- Server configs encrypted at rest (machine-id derived key)
- Passwords, passphrases, and tokens stored in OS keychain (Windows Credential Manager / macOS Keychain / Linux libsecret)
- All shell commands sanitized via single-quote escaping
- Remote paths validated against allowlist pattern
- Sensitive tokens redacted from all logs
- Dry-run mode for safe simulation

## Project Structure

```
src/
├── shared/          # Types, validators, errors, constants
├── main/            # Electron main process
│   ├── services/    # SSH, Git, Deploy, Config, History, Log
│   ├── ipc/         # IPC handlers
│   └── util/        # Shell escape, keychain
├── preload/         # Context bridge
├── renderer/        # React UI
│   ├── pages/       # Dashboard, Servers, Deploy, Logs, Settings
│   ├── components/  # Layout, server, deploy, logs, common
│   ├── stores/      # Zustand state management
│   └── hooks/       # IPC event hooks
└── cli/             # CLI entry point + commands
```
