# Headless Rune Workspace on VPS

This setup integrates [Rune (`unstablebuild/rune`)](https://github.com/unstablebuild/rune) into the Contabo VPS infrastructure.

## What Rune Provides

1. **GPU-Accelerated Remote Workspace**: Replaces SSH + tmux with zero-latency native rendering on macOS (Metal) and Linux (OpenGL).
2. **Encrypted Peer Network**: Powered by Headscale, allowing direct connection from your laptop to the VPS without public IP exposure or complex VPN setups.
3. **Automated AI Agent Harness**: Allows AI coding agents to run commands and file edits directly on the server without local-to-remote rsync loops.

## Deployment on VPS

```bash
cd /opt/sphpnp/tools/rune  # or infra/vps/tools/rune
docker compose up -d
docker compose logs -f rune
```

Copy the sign-in code printed in the logs.

## Connecting from macOS / Linux

From your local Rune client:
```text
workspace open rune://sphpnp-vps/home/rune/app
```

Once connected, you have full terminal multiplexing, file editing, and direct access to `/opt/sphpnp/app` and `/var/log/sphpnp`.
