const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const root = __dirname;
const port = Number(process.env.PORT || 4173);
const rooms = new Map();
const types = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml"
};

function send(socket, value) {
  if (socket.destroyed) return;
  const body = Buffer.from(JSON.stringify(value));
  let header;
  if (body.length < 126) {
    header = Buffer.from([0x81, body.length]);
  } else {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(body.length, 2);
  }
  socket.write(Buffer.concat([header, body]));
}

function sendError(socket, message) {
  send(socket, { type: "error", message });
}

function sanitizeConfig(config) {
  if (!config || typeof config !== "object") return null;
  const field = (name, limit, fallback) =>
    typeof config[name] === "string" ? config[name].slice(0, limit) : fallback;
  return {
    themeKey: field("themeKey", 20, "forest"),
    title: field("title", 80, "Moonlit Forest"),
    objective: field("objective", 100, "Collect the glowing seeds"),
    difficulty: field("difficulty", 24, "Balanced"),
    creature: field("creature", 30, "little explorer"),
    collectable: field("collectable", 50, "glowing orbs"),
    enemy: field("enemy", 50, "shadow creatures"),
    targetCount: Number.isInteger(config.targetCount) ? Math.min(20, Math.max(1, config.targetCount)) : 12,
    enemyCount: Number.isInteger(config.enemyCount) ? Math.min(20, Math.max(1, config.enemyCount)) : 3,
    timeLimit: Number.isInteger(config.timeLimit) ? Math.min(300, Math.max(30, config.timeLimit)) : 60,
    location: field("location", 60, "dreamlike world"),
    mechanics: config.mechanics && typeof config.mechanics === "object" ? config.mechanics : {},
    prompt: field("prompt", 500, ""),
    rule: field("rule", 12, "collect"),
    dimension: config.dimension === "3d" ? "3d" : "2d"
  };
}

function broadcast(room, value, except) {
  for (const client of room.clients) {
    if (client !== except) send(client.socket, value);
  }
}

function removeFromRoom(client) {
  const room = client.room;
  if (!room) return;
  room.clients.delete(client);
  client.room = null;
  broadcast(room, { type: "player-left", id: client.id });
  if (room.clients.size === 0) rooms.delete(room.code);
}

function joinRoom(client, message) {
  const code = String(message.room || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const name = String(message.name || "Player").trim().slice(0, 24) || "Player";
  if (!/^[A-Z0-9]{4,6}$/.test(code)) {
    sendError(client.socket, "Enter a room code with 4–6 letters or numbers.");
    return;
  }
  let room = rooms.get(code);
  if (!room) {
    if (!message.create) {
      sendError(client.socket, "That room was not found. Ask the host for a new code.");
      return;
    }
    room = { code, clients: new Set(), collected: new Set(), config: sanitizeConfig(message.config) };
    rooms.set(code, room);
  }
  if (room.clients.size >= 8) {
    sendError(client.socket, "This room is full (maximum 8 players).");
    return;
  }
  removeFromRoom(client);
  client.room = room;
  client.name = name;
  client.x = .5;
  client.y = .5;
  room.clients.add(client);
  send(client.socket, {
    type: "joined",
    room: code,
    id: client.id,
    players: [...room.clients].filter(peer => peer !== client).map(peer => ({
      id: peer.id, name: peer.name, x: peer.x, y: peer.y
    })),
    collected: [...room.collected],
    config: room.config
  });
  broadcast(room, { type: "player-joined", player: { id: client.id, name, x: .5, y: .5 } }, client);
}

function handleMessage(client, message) {
  if (!message || typeof message !== "object") return;
  if (message.type === "join") {
    joinRoom(client, message);
    return;
  }
  const room = client.room;
  if (!room) {
    sendError(client.socket, "Join a room before sending game updates.");
    return;
  }
  if (message.type === "position") {
    if (!Number.isFinite(message.x) || !Number.isFinite(message.y)) return;
    client.x = Math.max(0, Math.min(1, message.x));
    client.y = Math.max(0, Math.min(1, message.y));
    broadcast(room, { type: "position", id: client.id, x: client.x, y: client.y }, client);
  } else if (message.type === "collect") {
    const seed = Number(message.seed);
    if (!Number.isInteger(seed) || seed < 0 || seed > 100 || room.collected.has(seed)) return;
    room.collected.add(seed);
    broadcast(room, { type: "collect", seed, by: client.id });
  } else if (message.type === "start") {
    room.collected.clear();
    broadcast(room, { type: "start" });
  } else if (message.type === "config") {
    room.config = sanitizeConfig(message.config);
    if (room.config) broadcast(room, { type: "config", config: room.config }, client);
  }
}

function decodeFrames(client, chunk) {
  client.buffer = Buffer.concat([client.buffer, chunk]);
  while (client.buffer.length >= 2) {
    const first = client.buffer[0];
    const second = client.buffer[1];
    const opcode = first & 0x0f;
    let length = second & 0x7f;
    let offset = 2;
    if (length === 126) {
      if (client.buffer.length < 4) return;
      length = client.buffer.readUInt16BE(2);
      offset = 4;
    } else if (length === 127) {
      client.socket.destroy();
      return;
    }
    const masked = (second & 0x80) !== 0;
    if (!masked || length > 16_384) {
      client.socket.destroy();
      return;
    }
    if (client.buffer.length < offset + 4 + length) return;
    const mask = client.buffer.subarray(offset, offset + 4);
    const payload = Buffer.from(client.buffer.subarray(offset + 4, offset + 4 + length));
    for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
    client.buffer = client.buffer.subarray(offset + 4 + length);

    if (opcode === 0x8) {
      client.socket.end();
      return;
    }
    if (opcode === 0x9) {
      client.socket.write(Buffer.from([0x8a, 0x00]));
      continue;
    }
    if (opcode !== 0x1) continue;
    try {
      handleMessage(client, JSON.parse(payload.toString("utf8")));
    } catch {
      sendError(client.socket, "Could not read that game update.");
    }
  }
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  if (url.pathname === "/health") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ ok: true, rooms: rooms.size }));
    return;
  }

  const relativePath = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const filePath = path.resolve(root, `.${relativePath}`);
  if (!filePath.startsWith(root + path.sep)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }
  fs.readFile(filePath, (error, content) => {
    if (error) {
      response.writeHead(error.code === "ENOENT" ? 404 : 500);
      response.end("Not found");
      return;
    }
    response.writeHead(200, {
      "content-type": types[path.extname(filePath)] || "application/octet-stream",
      "x-content-type-options": "nosniff"
    });
    response.end(content);
  });
});

server.on("upgrade", (request, socket) => {
  if (request.url !== "/multiplayer" || typeof request.headers["sec-websocket-key"] !== "string") {
    socket.destroy();
    return;
  }
  const accept = crypto.createHash("sha1")
    .update(request.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
    .digest("base64");
  socket.write([
    "HTTP/1.1 101 Switching Protocols",
    "Upgrade: websocket",
    "Connection: Upgrade",
    `Sec-WebSocket-Accept: ${accept}`,
    "",
    ""
  ].join("\r\n"));

  const client = {
    id: crypto.randomUUID(),
    name: "Player",
    room: null,
    x: .5,
    y: .5,
    buffer: Buffer.alloc(0),
    socket
  };
  socket.on("data", chunk => decodeFrames(client, chunk));
  socket.on("close", () => removeFromRoom(client));
  socket.on("error", () => removeFromRoom(client));
});

server.listen(port, "0.0.0.0", () => {
  console.log(`PlayForm running at http://localhost:${port}`);
});
