const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const stage = document.getElementById("gameStage");
const prompt = document.getElementById("prompt");
const promptCount = document.getElementById("promptCount");
const startOverlay = document.getElementById("startOverlay");
const endOverlay = document.getElementById("endOverlay");
const scoreValue = document.getElementById("scoreValue");
const timeValue = document.getElementById("timeValue");
const authForm = document.getElementById("authForm");
const authError = document.getElementById("authError");
const onlineToggle = document.getElementById("onlineToggle");
const onlinePanel = document.getElementById("onlinePanel");
const roomStatus = document.getElementById("roomStatus");

const worlds = {
  forest: {
    title: "Moonlit Forest",
    action: "Dash",
    palette: ["#9aaa86", "#718b62", "#4d684a", "#dfe8b2"],
    player: "#5a6d55",
    accent: "#dceca0"
  },
  neon: {
    title: "Neon Drift",
    action: "Boost",
    palette: ["#302d56", "#58477a", "#222d4c", "#b2e6dc"],
    player: "#58d7c3",
    accent: "#ff87b7"
  },
  space: {
    title: "Garden Nine",
    action: "Jump",
    palette: ["#78969b", "#506e75", "#374e55", "#e1c9a5"],
    player: "#d8d29f",
    accent: "#d59dc5"
  },
  ocean: {
    title: "Blue Tide",
    action: "Swim",
    palette: ["#68b2b5", "#3b858d", "#245a68", "#c5f3d9"],
    player: "#fae7ad",
    accent: "#d2f3a5"
  },
  desert: {
    title: "Dune Dash",
    action: "Roll",
    palette: ["#e7c68e", "#c99061", "#805b4d", "#ffedb4"],
    player: "#585453",
    accent: "#fff1a7"
  },
  snow: {
    title: "Frostlight",
    action: "Slide",
    palette: ["#c2dbe4", "#86b6c4", "#547f91", "#f7f4df"],
    player: "#4b6873",
    accent: "#fff9c9"
  },
  magma: {
    title: "Ember Run",
    action: "Leap",
    palette: ["#cf8064", "#954e50", "#563847", "#ffd889"],
    player: "#f5d492",
    accent: "#ffcf74"
  },
  candy: {
    title: "Sugar Grove",
    action: "Skip",
    palette: ["#e5a5bd", "#af84ae", "#6e658d", "#fff0bc"],
    player: "#fbefd0",
    accent: "#f8d3e2"
  },
  spooky: {
    title: "Whisper Hollow",
    action: "Sneak",
    palette: ["#85809e", "#565570", "#363749", "#d6d5aa"],
    player: "#d5d5b4",
    accent: "#d2e8a4"
  }
};

const accountKey = "playform.accounts.v1";
const sessionKey = "playform.user";
const dimensions = document.querySelectorAll("[data-dimension]");
const peers = new Map();
let signupMode = false;
let currentWorld = {
  ...worlds.forest,
  themeKey: "forest",
  objective: "Collect the glowing seeds",
  rule: "collect",
  difficulty: "Balanced",
  creature: "little explorer",
  collectable: "seeds",
  enemy: "shadow creatures",
  targetCount: 12,
  timeLimit: 60,
  mechanics: { collect: true }
};
let currentDimension = "2d";
let running = false;
let score = 0;
let timeLeft = 60;
let lastTime = 0;
let timerId = null;
let positionSyncId = null;
let keys = {};
let seeds = [];
let particles = [];
let enemies = [];
let pendingSeeds = new Set();
let mazeWalls = [];
let player = { x: 480, y: 270, r: 16, vx: 0, vy: 0 };
let jumpTimeRemaining = 0;
let jumpHeight = 0;
let deliveryReady = false;
let gameRule = "collect";
let online = false;
let roomCode = "";
let socket = null;
let myPeerId = "";
let accountName = "";
let generationTimer = null;
let soundEnabled = false;
let audioContext = null;
let gameWon = false;
const staticPagesHost = location.hostname.endsWith(".github.io");

if (staticPagesHost && !window.PLAYFORM_MULTIPLAYER_URL) {
  onlineToggle.disabled = true;
  document.getElementById("onlineLabelText").textContent = "Co-op server not configured";
}

function resizeCanvas() {
  const rect = stage.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  canvas.style.width = rect.width + "px";
  canvas.style.height = rect.height + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (gameRule === "puzzle" && mazeWalls.length) buildMaze(rect.width, rect.height);
}

function readAccounts() {
  const serialized = localStorage.getItem(accountKey);
  return serialized ? JSON.parse(serialized) : {};
}

function bytesToHex(bytes) {
  return [...bytes].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

async function passwordHash(password, salt) {
  if (!crypto.subtle) throw new Error("Password sign-in needs a secure browser context (localhost or HTTPS).");
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    salt: Uint8Array.from(salt.match(/.{2}/g), byte => parseInt(byte, 16)),
    iterations: 210000,
    hash: "SHA-256"
  }, material, 256);
  return bytesToHex(new Uint8Array(bits));
}

function setAuthMode(createAccount) {
  signupMode = createAccount;
  document.getElementById("authTitle").textContent = createAccount ? "Create your account" : "Welcome back";
  document.getElementById("authIntro").textContent = createAccount
    ? "One username, then a whole universe of worlds."
    : "Sign in and jump back into your worlds.";
  document.getElementById("authSubmit").innerHTML = createAccount ? "Create account <span>→</span>" : "Sign in <span>→</span>";
  document.getElementById("authSwitchText").textContent = createAccount ? "Already have an account?" : "New here?";
  document.getElementById("authSwitch").textContent = createAccount ? "Sign in" : "Create an account";
  document.getElementById("password").autocomplete = createAccount ? "new-password" : "current-password";
  authError.textContent = "";
}

authForm.addEventListener("submit", async event => {
  event.preventDefault();
  authError.textContent = "";
  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value;
  if (!/^[a-zA-Z0-9._-]{3,24}$/.test(username)) {
    authError.textContent = "Use 3–24 letters, numbers, dots, underscores, or hyphens for your username.";
    return;
  }
  if (password.length < 8) {
    authError.textContent = "Your password needs at least 8 characters.";
    return;
  }

  try {
    const accounts = readAccounts();
    const normalized = username.toLowerCase();
    if (signupMode) {
      if (accounts[normalized]) {
        authError.textContent = "That username already exists on this browser.";
        return;
      }
      const salt = bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
      accounts[normalized] = { username, salt, hash: await passwordHash(password, salt) };
      localStorage.setItem(accountKey, JSON.stringify(accounts));
    } else {
      const account = accounts[normalized];
      if (!account || account.hash !== await passwordHash(password, account.salt)) {
        authError.textContent = "Username or password is incorrect.";
        return;
      }
    }
    sessionStorage.setItem(sessionKey, username);
    document.getElementById("password").value = "";
    signIn(username);
  } catch (error) {
    authError.textContent = error instanceof Error ? error.message : "Could not save your account in this browser.";
  }
});

document.getElementById("authSwitch").addEventListener("click", () => setAuthMode(!signupMode));

function signIn(username) {
  accountName = username;
  document.body.classList.remove("signed-out");
  const profileButton = document.getElementById("profileButton");
  profileButton.textContent = username.slice(0, 1).toUpperCase();
  profileButton.title = `Signed in as ${username} · click to sign out`;
  requestAnimationFrame(() => {
    resizeCanvas();
    drawGame(performance.now());
  });
}

document.getElementById("soundToggle").addEventListener("click", async event => {
  soundEnabled = !soundEnabled;
  const button = event.currentTarget;
  button.setAttribute("aria-pressed", String(soundEnabled));
  button.setAttribute("aria-label", soundEnabled ? "Disable sound" : "Enable sound");
  if (soundEnabled && window.AudioContext) {
    audioContext ||= new AudioContext();
    if (audioContext.state === "suspended") await audioContext.resume();
  }
});

document.querySelector(".library-heading button").addEventListener("click", () => {
  prompt.value = "";
  promptCount.textContent = "0 / 500";
  prompt.focus();
});

document.getElementById("profileButton").addEventListener("click", () => {
  disconnectRoom();
  sessionStorage.removeItem(sessionKey);
  accountName = "";
  document.body.classList.add("signed-out");
});

try {
  const savedUser = sessionStorage.getItem(sessionKey);
  if (savedUser) signIn(savedUser);
} catch (error) {
  authError.textContent = "Browser session storage is unavailable.";
}

function hashString(value) {
  let hash = 2166136261;
  for (const char of value) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

function randomGenerator(seed) {
  let state = seed || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function spawnSeeds(count = 18) {
  const rect = stage.getBoundingClientRect();
  const random = randomGenerator(roomCode ? hashString(roomCode) : Math.floor(Math.random() * 0xffffffff));
  seeds = [];
  for (let i = 0; i < Math.min(20, count); i++) {
    seeds.push({
      id: i,
      x: (0.08 + random() * 0.84) * rect.width,
      y: (0.14 + random() * 0.72) * rect.height,
      r: 7 + random() * 3,
      phase: random() * Math.PI * 2
    });
  }
}

function resetGame() {
  score = 0;
  gameWon = false;
  jumpTimeRemaining = 0;
  jumpHeight = 0;
  deliveryReady = false;
  timeLeft = currentWorld.timeLimit || 60;
  const rect = stage.getBoundingClientRect();
  player.x = rect.width / 2;
  player.y = rect.height / 2;
  player.vx = 0;
  player.vy = 0;
  particles = [];
  enemies = [];
  mazeWalls = [];
  pendingSeeds.clear();
  keys = {};
  scoreValue.textContent = "0";
  timeValue.textContent = String(timeLeft);
  if (currentWorld.rule === "puzzle") {
    player.x = rect.width * .08;
    player.y = rect.height * .08;
    buildMaze(rect.width, rect.height);
  }
  if (currentWorld.rule === "combat" || currentWorld.rule === "escape") seeds = [];
  else spawnSeeds(currentWorld.targetCount || 12);
  document.getElementById("scoreLabel").textContent = currentWorld.mechanics?.combat
    ? "DEFEATED"
    : currentWorld.mechanics?.rescue ? "RESCUED" : "COLLECTED";
}

function buildMaze(width, height) {
  mazeWalls = [
    { x: width * .25, y: 0, w: 13, h: height * .7 },
    { x: width * .5, y: height * .3, w: 13, h: height * .7 },
    { x: width * .75, y: 0, w: 13, h: height * .7 }
  ];
}

function polygon(points, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fill();
}

function project(x, y, z = 0, width, height) {
  return [
    width / 2 + (x - width / 2) * .79 - (y - height / 2) * .36,
    height / 2 + (x - width / 2) * .2 + (y - height / 2) * .66 - z
  ];
}

function drawIsometricBackground(t, width, height) {
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, currentWorld.palette[0]);
  gradient.addColorStop(1, currentWorld.palette[2]);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  const marginX = width * .13;
  const marginY = height * .12;
  const corners = [
    project(marginX, marginY, 0, width, height),
    project(width - marginX, marginY, 0, width, height),
    project(width - marginX, height - marginY, 0, width, height),
    project(marginX, height - marginY, 0, width, height)
  ];
  polygon(corners, currentWorld.palette[1]);
  ctx.strokeStyle = "rgba(255,255,255,.13)";
  ctx.lineWidth = 1;
  for (let x = marginX; x <= width - marginX; x += width / 10) {
    const a = project(x, marginY, 1, width, height);
    const b = project(x, height - marginY, 1, width, height);
    ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
  }
  for (let y = marginY; y <= height - marginY; y += height / 8) {
    const a = project(marginX, y, 1, width, height);
    const b = project(width - marginX, y, 1, width, height);
    ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
  }

  const random = randomGenerator(hashString(currentWorld.title));
  for (let i = 0; i < 13; i++) {
    const x = marginX * .2 + random() * (width - marginX * .4);
    const y = marginY * .15 + random() * (height - marginY * .3);
    const [sx, sy] = project(x, y, 0, width, height);
    ctx.fillStyle = "rgba(25,38,34,.18)";
    ctx.beginPath(); ctx.ellipse(sx, sy + 8, 15, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#735c4b";
    ctx.fillRect(sx - 3, sy - 17, 6, 24);
    ctx.fillStyle = currentWorld.palette[3];
    ctx.shadowColor = currentWorld.accent;
    ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(sx, sy - 24, 12 + random() * 6, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.fillStyle = `rgba(255,255,240,${.06 + Math.sin(t * .0005) * .025})`;
  ctx.fillRect(0, 0, width, height);
}

function drawBackground(t) {
  const rect = stage.getBoundingClientRect();
  const width = rect.width;
  const height = rect.height;
  if (currentDimension === "3d") {
    drawIsometricBackground(t, width, height);
    return;
  }

  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, currentWorld.palette[0]);
  gradient.addColorStop(1, currentWorld.palette[2]);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = .15;
  ctx.fillStyle = currentWorld.palette[3];
  for (let i = 0; i < 22; i++) {
    const x = ((i * 137 + 55) % (width + 80)) - 40;
    const y = ((i * 83 + 25) % (height + 100)) - 30;
    ctx.beginPath();
    ctx.arc(x, y, 2 + (i % 4), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (currentWorld.rule === "puzzle" && currentDimension === "2d") {
    mazeWalls.forEach(wall => {
      ctx.fillStyle = "#342f35";
      ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
      ctx.fillStyle = "rgba(255,255,255,.2)";
      ctx.fillRect(wall.x, wall.y, wall.w, 3);
    });
  }
  ctx.fillStyle = currentWorld.palette[1];
  if (currentWorld.themeKey === "neon") {
    for (let i = 0; i < 11; i++) {
      const buildingWidth = 30 + (i * 19) % 46;
      const buildingHeight = height * (.15 + ((i * 23) % 45) / 100);
      const x = i * width / 10 - buildingWidth / 2;
      ctx.globalAlpha = .25;
      ctx.fillRect(x, height - buildingHeight, buildingWidth, buildingHeight);
      ctx.globalAlpha = .55;
      ctx.fillStyle = currentWorld.accent;
      for (let y = height - buildingHeight + 10; y < height - 12; y += 18) {
        ctx.fillRect(x + 7, y, 3, 5);
        ctx.fillRect(x + 18, y, 3, 5);
      }
      ctx.fillStyle = currentWorld.palette[1];
    }
  } else if (currentWorld.themeKey === "ocean") {
    ctx.globalAlpha = .26;
    for (let row = 0; row < 7; row++) {
      ctx.beginPath();
      ctx.ellipse(width * .5, height * (.18 + row * .13), width * (.55 - row * .035), 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (["desert", "magma"].includes(currentWorld.themeKey)) {
    ctx.globalAlpha = .22;
    for (let row = 0; row < 4; row++) {
      ctx.beginPath();
      ctx.ellipse(width * (.15 + row * .28), height * (.3 + row * .2), width * .52, height * .12, 0, Math.PI, Math.PI * 2);
      ctx.fill();
    }
  } else if (currentWorld.themeKey === "space") {
    ctx.globalAlpha = .8;
    for (let i = 0; i < 70; i++) {
      const x = (i * 131 + 19) % width;
      const y = (i * 79 + 13) % height;
      ctx.beginPath();
      ctx.arc(x, y, i % 7 === 0 ? 2 : 1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = .3;
    ctx.beginPath();
    ctx.arc(width * .82, height * .22, Math.min(45, width * .09), 0, Math.PI * 2);
    ctx.fill();
  } else if (currentWorld.themeKey === "snow") {
    ctx.globalAlpha = .5;
    for (let i = 0; i < 24; i++) {
      const x = (i * 113 + 31) % width;
      const y = (i * 71 + 23) % height;
      ctx.beginPath();
      ctx.arc(x, y, 2 + i % 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    for (let i = 0; i < 12; i++) {
      const x = ((i * 173) % width);
      const y = ((i * 97 + 40) % height);
      ctx.beginPath();
      ctx.ellipse(x, y, 18 + (i % 3) * 7, 8 + (i % 4) * 3, i * .7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  const glow = ctx.createRadialGradient(width * .5, height * .5, 20, width * .5, height * .5, width * .65);
  glow.addColorStop(0, "rgba(255,255,220,.12)");
  glow.addColorStop(1, "rgba(20,30,20,.08)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
}

function drawSeed(seed, t, width, height) {
  const pulse = 1 + Math.sin(t * .003 + seed.phase) * .18;
  const [x, y] = currentDimension === "3d" ? project(seed.x, seed.y, 11, width, height) : [seed.x, seed.y];
  const itemName = currentWorld.collectable || "orb";
  const icons = [
    [/\bcoin|money\b/, "🪙"], [/\bgem|crystal|diamond\b/, "💎"], [/\bstar|checkpoint|flag\b/, "⭐"],
    [/\bseed|plant\b/, "🌱"], [/\bapple|fruit\b/, "🍎"], [/\bkey\b/, "🔑"], [/\bflower\b/, "🌼"],
    [/\bcandy|sweet|cookie|cake\b/, "🍬"], [/\bshell\b/, "🐚"], [/\bheart\b/, "❤️"],
    [/\bbattery|energy\b/, "🔋"], [/\bfish\b/, "🐟"], [/\bletter|book\b/, "✉️"],
    [/\btreasure|chest|artifact\b/, "🧰"], [/\bfriend|kitten|animal|person|people|villager\b/, "🧑"]
  ];
  const icon = icons.find(([pattern]) => pattern.test(itemName))?.[1];
  ctx.save();
  ctx.shadowBlur = 18;
  ctx.shadowColor = currentWorld.accent;
  if (icon) {
    ctx.font = `${Math.max(18, seed.r * 2.8 * pulse)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(icon, x, y);
  } else {
    ctx.fillStyle = currentWorld.accent;
    ctx.beginPath();
    ctx.arc(x, y, seed.r * pulse, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawAvatar(x, y, color, name, remote = false) {
  const rect = stage.getBoundingClientRect();
  const characterIcons = [
    [/\bfox|wolf|dog\b/i, "🦊"], [/\bcat|kitten\b/i, "🐱"], [/\brabbit|bunny\b/i, "🐰"],
    [/\brobot|android|machine\b/i, "🤖"], [/\bdragon\b/i, "🐉"], [/\bghost\b/i, "👻"],
    [/\bastronaut|space explorer\b/i, "👨‍🚀"], [/\bpirate\b/i, "🏴‍☠️"], [/\bknight\b/i, "🛡️"],
    [/\bshark\b/i, "🦈"], [/\bfrog\b/i, "🐸"], [/\bbear\b/i, "🐻"],
    [/\bprincess\b/i, "👸"], [/\bwizard\b/i, "🧙"], [/\bdinosaur\b/i, "🦖"],
    [/\bdetective\b/i, "🕵️"], [/\bbee\b/i, "🐝"], [/\bpenguin\b/i, "🐧"]
  ];
  const portrait = characterIcons.find(([pattern]) => pattern.test(currentWorld.creature || ""))?.[1];
  if (currentDimension === "3d") {
    const [sx, groundY] = project(x, y, 0, rect.width, rect.height);
    const sy = groundY - (remote ? 0 : jumpHeight);
    ctx.fillStyle = "rgba(27,39,34,.25)";
    ctx.beginPath(); ctx.ellipse(sx, groundY + 5, 15, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = color;
    if (/robot|android|machine/i.test(currentWorld.creature || "")) {
      ctx.fillRect(sx - 12, sy - 20, 24, 23);
      ctx.fillStyle = "#fff";
      ctx.fillRect(sx - 7, sy - 13, 4, 4);
      ctx.fillRect(sx + 3, sy - 13, 4, 4);
      ctx.fillStyle = currentWorld.accent;
      ctx.fillRect(sx - 2, sy - 25, 4, 6);
      ctx.beginPath(); ctx.arc(sx, sy - 26, 3, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.beginPath(); ctx.ellipse(sx, sy - 6, 13, 15, 0, 0, Math.PI * 2); ctx.fill();
      if (portrait) {
        ctx.font = "22px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(portrait, sx, sy - 8);
      } else {
        ctx.fillStyle = "rgba(255,255,255,.82)";
        ctx.beginPath(); ctx.arc(sx - 4, sy - 11, 3, 0, Math.PI * 2); ctx.arc(sx + 4, sy - 11, 3, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (name) drawPlayerName(sx, sy - 27, name);
    return;
  }
  if (!remote) y -= jumpHeight;
  ctx.save();
  ctx.shadowBlur = 18;
  ctx.shadowColor = "rgba(20,30,20,.35)";
  ctx.fillStyle = color;
  if (/robot|android|machine/i.test(currentWorld.creature || "")) {
    ctx.fillRect(x - 14, y - 14, 28, 27);
    ctx.fillStyle = currentWorld.accent;
    ctx.fillRect(x - 8, y - 6, 5, 5);
    ctx.fillRect(x + 3, y - 6, 5, 5);
  } else {
    ctx.beginPath();
    ctx.ellipse(x, y, player.r * (remote ? .9 : 1.15), player.r * (remote ? .9 : 1), 0, 0, Math.PI * 2);
    ctx.fill();
    if (portrait) {
      ctx.font = "23px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(portrait, x, y - 1);
    } else {
      ctx.fillStyle = "rgba(255,255,255,.82)";
      ctx.beginPath();
      ctx.arc(x - 5, y - 6, 3.2, 0, Math.PI * 2);
      ctx.arc(x + 5, y - 6, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  if (name) drawPlayerName(x, y - 23, name);
}

function drawPlayerName(x, y, name) {
  ctx.font = "11px sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(20,26,22,.75)";
  ctx.fillText(name, x, y);
}

function drawGame(t) {
  const rect = stage.getBoundingClientRect();
  drawBackground(t);
  if (currentWorld.rule === "puzzle" && currentDimension === "3d") {
    mazeWalls.forEach(wall => {
      const bottom = [
        project(wall.x, wall.y, 0, rect.width, rect.height),
        project(wall.x + wall.w, wall.y, 0, rect.width, rect.height),
        project(wall.x + wall.w, wall.y + wall.h, 0, rect.width, rect.height),
        project(wall.x, wall.y + wall.h, 0, rect.width, rect.height)
      ];
      const top = [
        project(wall.x, wall.y, 22, rect.width, rect.height),
        project(wall.x + wall.w, wall.y, 22, rect.width, rect.height),
        project(wall.x + wall.w, wall.y + wall.h, 22, rect.width, rect.height),
        project(wall.x, wall.y + wall.h, 22, rect.width, rect.height)
      ];
      polygon([bottom[0], bottom[1], top[1], top[0]], "#45404a");
      polygon([bottom[1], bottom[2], top[2], top[1]], "#38343e");
      polygon(top, "#625969");
    });
  }
  seeds.forEach(seed => drawSeed(seed, t, rect.width, rect.height));

  particles.forEach(p => {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;

  for (const peer of peers.values()) {
    drawAvatar(peer.x * rect.width, peer.y * rect.height, currentWorld.accent, peer.name, true);
  }
  enemies.forEach(enemy => {
    const enemyIcons = [[/shark|fish/, "🦈"], [/ghost|spirit/, "👻"], [/bat/, "🦇"], [/zombie/, "🧟"], [/robot|machine/, "🤖"], [/alien/, "👽"], [/spider/, "🕷️"], [/monster|creature/, "👾"]];
    const icon = enemyIcons.find(([pattern]) => pattern.test(currentWorld.enemy || ""))?.[1] || "👾";
    const [x, y] = currentDimension === "3d"
      ? project(enemy.x, enemy.y, 0, rect.width, rect.height)
      : [enemy.x, enemy.y];
    ctx.save();
    ctx.shadowBlur = 12;
    ctx.shadowColor = "#e79072";
    ctx.font = "28px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(icon, x, y);
    ctx.restore();
  });
  if (currentWorld.rule === "escape") {
    ctx.save();
    ctx.fillStyle = "#e5f4c7";
    ctx.shadowColor = "#e5f4c7";
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.arc(rect.width - 34, rect.height / 2, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (currentWorld.rule === "delivery" && deliveryReady) {
    ctx.save();
    ctx.fillStyle = "#e5f4c7";
    ctx.shadowColor = "#e5f4c7";
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.arc(rect.width - 40, 45, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#354332";
    ctx.font = "11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("DROP", rect.width - 40, 49);
    ctx.restore();
  }
  drawAvatar(player.x, player.y, currentWorld.player, "", false);
}

function sendPosition() {
  if (!socket || socket.readyState !== WebSocket.OPEN) return;
  const rect = stage.getBoundingClientRect();
  socket.send(JSON.stringify({ type: "position", x: player.x / rect.width, y: player.y / rect.height }));
}

function update(dt) {
  const rect = stage.getBoundingClientRect();
  let ax = 0;
  let ay = 0;
  if (keys.ArrowLeft || keys.KeyA) ax -= 1;
  if (keys.ArrowRight || keys.KeyD) ax += 1;
  if (keys.ArrowUp || keys.KeyW) ay -= 1;
  if (keys.ArrowDown || keys.KeyS) ay += 1;
  if (ax && ay) { ax *= .707; ay *= .707; }

  const speed = gameRule === "race" ? .0021 : .0016;
  player.vx += ax * dt * speed;
  player.vy += ay * dt * speed;
  player.vx *= .91;
  player.vy *= .91;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.x = Math.max(player.r, Math.min(rect.width - player.r, player.x));
  player.y = Math.max(player.r + 5, Math.min(rect.height - player.r, player.y));
  mazeWalls.forEach(wall => {
    const closestX = Math.max(wall.x, Math.min(player.x, wall.x + wall.w));
    const closestY = Math.max(wall.y, Math.min(player.y, wall.y + wall.h));
    if (Math.hypot(player.x - closestX, player.y - closestY) < player.r) {
      player.x = Math.max(player.r, Math.min(rect.width - player.r, player.x - player.vx * dt));
      player.y = Math.max(player.r + 5, Math.min(rect.height - player.r, player.y - player.vy * dt));
      player.vx = 0;
      player.vy = 0;
    }
  });

  jumpTimeRemaining = Math.max(0, jumpTimeRemaining - dt);
  jumpHeight = jumpTimeRemaining ? Math.sin((1 - jumpTimeRemaining / 650) * Math.PI) * 44 : 0;
  enemies.forEach(enemy => {
    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const distance = Math.hypot(dx, dy) || 1;
    const pursuitSpeed = currentWorld.difficulty === "Challenging" ? .05 : .035;
    enemy.x += dx / distance * dt * pursuitSpeed;
    enemy.y += dy / distance * dt * pursuitSpeed;
    if (distance < player.r + 13 && jumpHeight < 18 && gameRule !== "combat" && running) endGame();
  });

  seeds = seeds.filter(seed => {
    if (online && pendingSeeds.has(seed.id)) return true;
    const dx = player.x - seed.x;
    const dy = player.y - seed.y;
    if (dx * dx + dy * dy >= (player.r + seed.r) ** 2) return true;
    if (online && socket?.readyState === WebSocket.OPEN) {
      pendingSeeds.add(seed.id);
      socket.send(JSON.stringify({ type: "collect", seed: seed.id }));
    } else {
      applySeedCollection(seed.id, accountName);
    }
    return online;
  });

  particles.forEach(p => { p.x += p.vx; p.y += p.vy; p.life -= .025; });
  particles = particles.filter(p => p.life > 0);
  if (gameRule === "escape" && player.x >= rect.width - 56 && Math.abs(player.y - rect.height / 2) < 70) {
    endGame(true);
  }
  if (gameRule === "delivery" && deliveryReady && player.x >= rect.width - 72 && player.y <= 80) {
    endGame(true);
  }
}

function loop(t) {
  if (!running) return;
  const dt = Math.min(32, t - lastTime || 16);
  lastTime = t;
  update(dt);
  drawGame(t);
  requestAnimationFrame(loop);
}

function startGame(sendStart = true) {
  if (online && sendStart) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "start" }));
    else setRoomStatus("Join an online room before starting co-op.", true);
    return;
  }
  resetGame();
  if (currentWorld.mechanics?.avoid || currentWorld.mechanics?.combat) {
    const rect = stage.getBoundingClientRect();
    const seed = hashString(currentWorld.title) ^ (roomCode ? hashString(roomCode) : Date.now());
    const random = randomGenerator(seed);
    enemies = Array.from({ length: currentWorld.enemyCount || currentWorld.targetCount || 3 }, () => ({
      x: 40 + random() * Math.max(1, rect.width - 80),
      y: 40 + random() * Math.max(1, rect.height - 80)
    }));
  }
  resizeCanvas();
  startOverlay.hidden = true;
  endOverlay.hidden = true;
  running = true;
  lastTime = performance.now();
  clearInterval(timerId);
  timerId = setInterval(() => {
    if (!running) return;
    timeLeft--;
    timeValue.textContent = timeLeft;
    if (timeLeft <= 0) endGame();
  }, 1000);
  clearInterval(positionSyncId);
  if (online) positionSyncId = setInterval(sendPosition, 60);
  requestAnimationFrame(loop);
}

function endGame(completed = false) {
  running = false;
  gameWon = completed;
  clearInterval(timerId);
  clearInterval(positionSyncId);
  document.getElementById("endLabel").textContent = completed
    ? `${currentWorld.title.toUpperCase()} COMPLETE`
    : `${currentWorld.title.toUpperCase()} · TRY AGAIN`;
  const scoreNoun = currentWorld.mechanics?.combat ? " enemies defeated"
    : currentWorld.mechanics?.rescue ? " rescued"
      : ` ${currentWorld.collectable || "items"} collected`;
  document.getElementById("endScore").textContent = completed && currentWorld.rule === "delivery"
    ? `Delivered ${score} ${currentWorld.collectable || "items"}`
    : `${score}${scoreNoun}`;
  endOverlay.hidden = false;
}

function bindTouchButton(button, keyCode) {
  const press = event => {
    event.preventDefault();
    keys[keyCode] = true;
  };
  const release = event => {
    keys[keyCode] = false;
  };
  button.addEventListener("pointerdown", press);
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
}

document.querySelectorAll("[data-control]").forEach(button => bindTouchButton(button, button.dataset.control));
document.getElementById("mobileDash").addEventListener("pointerdown", event => {
  event.preventDefault();
  if (running) boostPlayer();
});

function applySeedCollection(id, collector) {
  pendingSeeds.delete(id);
  const seed = seeds.find(item => item.id === id);
  if (!seed) return;
  score++;
  scoreValue.textContent = String(score);
  for (let i = 0; i < 8; i++) {
    particles.push({
      x: seed.x, y: seed.y,
      vx: (Math.random() - .5) * 5,
      vy: (Math.random() - .5) * 5,
      r: 2 + Math.random() * 3,
      life: 1,
      color: currentWorld.accent
    });
  }
  if (soundEnabled && audioContext) {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(660, audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(990, audioContext.currentTime + .08);
    gain.gain.setValueAtTime(.055, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + .12);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + .12);
  }
  seeds = seeds.filter(item => item.id !== id);
  if (score >= (currentWorld.targetCount || 12)) {
    if (gameRule === "delivery") deliveryReady = true;
    else endGame(true);
  }
}

function updatePlayerCount() {
  const count = peers.size + (myPeerId ? 1 : 0);
  document.getElementById("playerCount").textContent = String(count);
  document.getElementById("playersHud").hidden = !online;
  document.getElementById("modeBadge").textContent =
    `${currentDimension.toUpperCase()} · ${online ? "CO-OP" : "SOLO"}`;
}

function setRoomStatus(message, isError = false) {
  roomStatus.textContent = message;
  roomStatus.classList.toggle("error", isError);
}

function getGameConfig() {
  return {
    themeKey: currentWorld.themeKey || "forest",
    title: currentWorld.title,
    objective: currentWorld.objective,
    difficulty: currentWorld.difficulty,
    creature: currentWorld.creature,
    rule: gameRule,
    dimension: currentDimension,
    collectable: currentWorld.collectable,
    enemy: currentWorld.enemy,
    targetCount: currentWorld.targetCount,
    enemyCount: currentWorld.enemyCount,
    timeLimit: currentWorld.timeLimit,
    location: currentWorld.location,
    mechanics: currentWorld.mechanics,
    prompt: currentWorld.prompt
  };
}

function applyRoomConfig(config) {
  if (!config || typeof config !== "object") return;
  const themeKey = Object.hasOwn(worlds, config.themeKey) ? config.themeKey : "forest";
  const theme = worlds[themeKey];
  const world = {
    ...theme,
    themeKey,
    title: typeof config.title === "string" ? config.title.slice(0, 80) : theme.title,
    objective: typeof config.objective === "string" ? config.objective.slice(0, 100) : "Collect the glowing seeds",
    difficulty: typeof config.difficulty === "string" ? config.difficulty.slice(0, 24) : "Balanced",
    creature: typeof config.creature === "string" ? config.creature.slice(0, 30) : "little explorer",
    collectable: typeof config.collectable === "string" ? config.collectable.slice(0, 50) : "glowing orbs",
    enemy: typeof config.enemy === "string" ? config.enemy.slice(0, 50) : "shadow creatures",
    targetCount: Number.isInteger(config.targetCount) ? Math.min(20, Math.max(1, config.targetCount)) : 12,
    enemyCount: Number.isInteger(config.enemyCount) ? Math.min(20, Math.max(1, config.enemyCount)) : 3,
    timeLimit: Number.isInteger(config.timeLimit) ? Math.min(300, Math.max(10, config.timeLimit)) : 60,
    location: typeof config.location === "string" ? config.location.slice(0, 60) : "dreamlike world",
    mechanics: config.mechanics && typeof config.mechanics === "object" ? config.mechanics : {},
    prompt: typeof config.prompt === "string" ? config.prompt.slice(0, 500) : "",
    description: typeof config.prompt === "string" ? config.prompt.slice(0, 500) : "A new adventure built from your idea",
    rule: ["collect", "race", "dodge", "combat", "rescue", "delivery", "escape", "jump", "puzzle"].includes(config.rule) ? config.rule : "collect"
  };
  currentDimension = config.dimension === "3d" ? "3d" : "2d";
  dimensions.forEach(button => button.classList.toggle("active", button.dataset.dimension === currentDimension));
  selectGeneratedWorld(world, false);
}

function handleRoomMessage(message) {
  if (message.type === "error") {
    setRoomStatus(message.message, true);
    return;
  }
  if (message.type === "joined") {
    roomCode = message.room;
    myPeerId = message.id;
    peers.clear();
    message.players.forEach(peer => peers.set(peer.id, peer));
    if (message.config) applyRoomConfig(message.config);
    spawnSeeds();
    message.collected.forEach(id => { seeds = seeds.filter(seed => seed.id !== id); });
    document.getElementById("roomCodeInput").value = roomCode;
    setRoomStatus(`Room ${roomCode} · ${peers.size + 1} player${peers.size ? "s" : ""} connected`);
    updatePlayerCount();
    drawGame(performance.now());
  } else if (message.type === "player-joined") {
    peers.set(message.player.id, message.player);
    updatePlayerCount();
    setRoomStatus(`Room ${roomCode} · ${peers.size + 1} players connected`);
  } else if (message.type === "position") {
    const peer = peers.get(message.id);
    if (peer) { peer.x = message.x; peer.y = message.y; }
    if (!running) drawGame(performance.now());
  } else if (message.type === "player-left") {
    peers.delete(message.id);
    updatePlayerCount();
    setRoomStatus(`Room ${roomCode} · ${peers.size + 1} player${peers.size ? "s" : ""} connected`);
  } else if (message.type === "collect") {
    applySeedCollection(message.seed, peers.get(message.by)?.name || accountName);
  } else if (message.type === "start") {
    startGame(false);
  } else if (message.type === "config") {
    applyRoomConfig(message.config);
  }
}

function connectRoom(create, code = "") {
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  const multiplayerUrl = window.PLAYFORM_MULTIPLAYER_URL ||
    (staticPagesHost ? "" : `${protocol}//${location.host}/multiplayer`);
  if (!multiplayerUrl) {
    setRoomStatus("Online rooms need a separately hosted Node/WebSocket server.", true);
    return;
  }
  online = true;
  updatePlayerCount();
  setRoomStatus("Connecting to the game server...");
  const cleanCode = (code || Math.random().toString(36).slice(2, 8)).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  if (cleanCode.length < 4) {
    setRoomStatus("Room codes need at least 4 characters.", true);
    return;
  }
  const join = () => socket.send(JSON.stringify({
    type: "join", room: cleanCode, name: accountName, create, config: getGameConfig()
  }));

  if (socket?.readyState === WebSocket.OPEN) {
    join();
    return;
  }
  if (socket?.readyState === WebSocket.CONNECTING) {
    socket.addEventListener("open", join, { once: true });
    return;
  }
  socket = new WebSocket(multiplayerUrl);
  socket.addEventListener("open", join, { once: true });
  socket.addEventListener("message", event => {
    try { handleRoomMessage(JSON.parse(event.data)); }
    catch { setRoomStatus("Received an unreadable game update.", true); }
  });
  socket.addEventListener("error", () => setRoomStatus("Couldn't reach the game server. Start server.js and try again.", true));
  socket.addEventListener("close", () => {
    online = false;
    roomCode = "";
    myPeerId = "";
    peers.clear();
    clearInterval(positionSyncId);
    updatePlayerCount();
    if (!document.body.classList.contains("signed-out")) setRoomStatus("Disconnected from the game server.", true);
  });
}

function disconnectRoom() {
  if (socket && socket.readyState < WebSocket.CLOSING) socket.close();
  socket = null;
  roomCode = "";
  myPeerId = "";
  peers.clear();
  online = false;
  running = false;
  clearInterval(timerId);
  clearInterval(positionSyncId);
  updatePlayerCount();

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("./service-worker.js")
      .catch(error => console.error("Could not enable offline app support:", error));
  }
}

window.addEventListener("keydown", event => {
  keys[event.code] = true;
  if (event.code === "Space" && !event.repeat) {
    event.preventDefault();
    if (running) {
      boostPlayer();
    }
  }
});
window.addEventListener("keyup", event => { keys[event.code] = false; });
window.addEventListener("blur", () => { keys = {}; });

function boostPlayer() {
  if (gameRule === "combat" && enemies.length) {
    let nearestIndex = -1;
    let nearestDistance = 76;
    enemies.forEach((enemy, index) => {
      const distance = Math.hypot(player.x - enemy.x, player.y - enemy.y);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestIndex = index;
      }
    });
    if (nearestIndex >= 0) {
      const [enemy] = enemies.splice(nearestIndex, 1);
      score++;
      scoreValue.textContent = String(score);
      particles.push({ x: enemy.x, y: enemy.y, vx: 0, vy: -2, r: 12, life: 1, color: currentWorld.accent });
      if (enemies.length === 0) endGame(true);
      return;
    }
  }
  if (currentWorld.mechanics?.jump) {
    jumpTimeRemaining = 650;
    return;
  }
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > .1) {
    player.vx *= 1.8;
    player.vy *= 1.8;
  } else {
    player.vy -= .45;
  }
}

document.getElementById("playButton").addEventListener("click", () => startGame());
document.getElementById("playAgainButton").addEventListener("click", () => startGame());
document.getElementById("restartButton").addEventListener("click", () => {
  startOverlay.hidden = true;
  endOverlay.hidden = true;
  startGame();
});

document.getElementById("fullscreenButton").addEventListener("click", () => {
  stage.classList.toggle("fullscreen");
  setTimeout(() => {
    resizeCanvas();
    if (!online) spawnSeeds();
  }, 50);
});

prompt.addEventListener("input", () => {
  promptCount.textContent = `${prompt.value.length} / 500`;
});

document.querySelectorAll(".suggestions button").forEach(button => {
  button.addEventListener("click", () => {
    prompt.value = button.dataset.prompt;
    promptCount.textContent = `${prompt.value.length} / 500`;
  });
});

function interpretPrompt(text) {
  return window.PlayFormGameEngine.compile(text);
}

function selectGeneratedWorld(world, broadcastConfig = true) {
  currentWorld = world;
  gameRule = world.rule;
  if (online && broadcastConfig && socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: "config", config: getGameConfig() }));
  }
  document.getElementById("gameTitle").textContent = world.title;
  document.getElementById("actionLabel").textContent = world.action;
  document.getElementById("mobileDash").textContent = world.action.toUpperCase();
  document.getElementById("startObjective").textContent = world.objective;
  document.getElementById("worldDifficulty").textContent = world.difficulty;
  document.getElementById("worldCaption").textContent = world.description;
  document.getElementById("scoreLabel").textContent = world.mechanics?.combat
    ? "DEFEATED"
    : world.mechanics?.rescue ? "RESCUED" : "COLLECTED";
  document.querySelectorAll(".world-card").forEach(card => {
    card.classList.toggle("active", Boolean(world.worldKey) && card.dataset.world === world.worldKey);
  });
  running = false;
  clearInterval(timerId);
  clearInterval(positionSyncId);
  resetGame();
  resizeCanvas();
  drawGame(performance.now());
  startOverlay.hidden = false;
  endOverlay.hidden = true;
  updatePlayerCount();
}

document.querySelectorAll(".world-card").forEach(card => {
  card.addEventListener("click", () => {
    const world = worlds[card.dataset.world];
    if (!world) return;
    document.querySelectorAll(".world-card").forEach(item => item.classList.toggle("active", item === card));
    selectGeneratedWorld({
      ...world,
      themeKey: card.dataset.world,
      worldKey: card.dataset.world,
      rule: "collect",
      objective: "Collect the glowing seeds",
      difficulty: "Balanced",
      creature: "little explorer",
      collectable: "seeds",
      targetCount: 12,
      timeLimit: 60,
      mechanics: { collect: true },
      description: `Explore ${world.title} and collect glowing seeds`
    });
  });
});

dimensions.forEach(button => {
  button.addEventListener("click", () => {
    dimensions.forEach(choice => choice.classList.toggle("active", choice === button));
    currentDimension = button.dataset.dimension;
    updatePlayerCount();
    drawGame(performance.now());
    if (online && socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "config", config: getGameConfig() }));
    }
  });
});

onlineToggle.addEventListener("change", () => {
  onlinePanel.hidden = !onlineToggle.checked;
  if (!onlineToggle.checked) {
    disconnectRoom();
    setRoomStatus("Not connected");
  } else {
    online = true;
    updatePlayerCount();
    setRoomStatus("Create a room or enter a friend's code.");
  }
});

document.getElementById("createRoom").addEventListener("click", () => {
  const code = Math.random().toString(36).slice(2, 8).toUpperCase();
  connectRoom(true, code);
});
document.getElementById("joinRoom").addEventListener("click", () => {
  connectRoom(false, document.getElementById("roomCodeInput").value);
});
document.getElementById("roomCodeInput").addEventListener("keydown", event => {
  if (event.key === "Enter") {
    event.preventDefault();
    connectRoom(false, event.currentTarget.value);
  }
});

document.getElementById("promptForm").addEventListener("submit", event => {
  event.preventDefault();
  const text = prompt.value.trim();
  if (!text) {
    prompt.focus();
    return;
  }
  if (generationTimer) clearInterval(generationTimer);
  const generating = document.getElementById("generating");
  const bar = document.getElementById("progressBar");
  const status = document.getElementById("generatorText");
  generating.hidden = false;
  bar.style.width = "0";
  const steps = [
    "Understanding your idea...",
    "Choosing a world and play style...",
    "Building the game rules...",
    "Tuning the challenge...",
    "Opening your game..."
  ];
  let step = 0;
  status.textContent = steps[step];
  generationTimer = setInterval(() => {
    step++;
    bar.style.width = `${Math.min(100, step * 25)}%`;
    if (step < steps.length) status.textContent = steps[step];
    if (step >= steps.length) {
      clearInterval(generationTimer);
      generationTimer = null;
      setTimeout(() => {
        generating.hidden = true;
        selectGeneratedWorld(interpretPrompt(text));
      }, 250);
    }
  }, 350);
});

window.addEventListener("resize", () => {
  resizeCanvas();
  if (!running) drawGame(performance.now());
});

resizeCanvas();
resetGame();
drawGame(performance.now());
updatePlayerCount();
