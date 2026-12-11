# PlayForm

PlayForm is a browser game-making prototype with prompt-based world generation, a 2D mode, an isometric 3D mode, and small online co-op rooms.

## Public website

After the `Publish PlayForm` workflow succeeds, open [https://marcomsms.github.io/playform-ai-game-studio/](https://marcomsms.github.io/playform-ai-game-studio/). The responsive site can be installed from a supported mobile browser and its game creator works offline after its first load.

## Run it

Use Node.js 18 or newer:

```sh
node server.js
```

Open `http://localhost:4173`. To let another player join, both browsers must reach the same running server; enter the room code shown to the host. Rooms support up to eight players.

## Important prototype limits

- The on-device prompt compiler extracts the requested character, setting, items, enemies, actions, goals, difficulty, and time limit, then builds a playable game around them. It is deterministic and does not call a hosted language model; open-ended language generation needs a model API and a private server-side API key.
- Accounts are stored in the current browser. Passwords are salted and hashed with PBKDF2, but there is no server-side identity, account recovery, or cross-device sign-in. Do not use a real or reused password.
- The multiplayer server is a small prototype, not production-hardened. Internet play requires hosting it on a reachable HTTPS/WSS endpoint and adding production authentication, abuse protection, and operational safeguards.
- GitHub Pages serves static files only, so online co-op is disabled on the public Pages site until a separate WebSocket server is deployed.
- The 3D option renders an isometric 3D-style world in Canvas; it is not a full 3D engine/editor.
