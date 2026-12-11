(function attachGameEngine(root) {
  const themes = {
    forest: {
      title: "Forest",
      action: "Dash",
      palette: ["#9aaa86", "#718b62", "#4d684a", "#dfe8b2"],
      player: "#5a6d55",
      accent: "#dceca0",
      aliases: ["forest", "woods", "woodland", "grove", "trees", "jungle", "garden", "meadow", "park", "farm"]
    },
    neon: {
      title: "Neon City",
      action: "Boost",
      palette: ["#302d56", "#58477a", "#222d4c", "#b2e6dc"],
      player: "#58d7c3",
      accent: "#ff87b7",
      aliases: ["neon", "cyberpunk", "cyber", "city", "street", "skyscraper", "arcade", "nightclub", "raceway"]
    },
    space: {
      title: "Space",
      action: "Jump",
      palette: ["#78969b", "#506e75", "#374e55", "#e1c9a5"],
      player: "#d8d29f",
      accent: "#d59dc5",
      aliases: ["space", "alien", "astronaut", "planet", "galaxy", "moon", "mars", "spaceship", "universe"]
    },
    ocean: {
      title: "Ocean",
      action: "Swim",
      palette: ["#68b2b5", "#3b858d", "#245a68", "#c5f3d9"],
      player: "#fae7ad",
      accent: "#d2f3a5",
      aliases: ["ocean", "underwater", "sea", "coral", "reef", "fish", "submarine", "beach", "island", "shipwreck"]
    },
    desert: {
      title: "Desert",
      action: "Roll",
      palette: ["#e7c68e", "#c99061", "#805b4d", "#ffedb4"],
      player: "#585453",
      accent: "#fff1a7",
      aliases: ["desert", "sand", "dune", "cactus", "pyramid", "sahara", "canyon", "temple"]
    },
    snow: {
      title: "Snowlands",
      action: "Slide",
      palette: ["#c2dbe4", "#86b6c4", "#547f91", "#f7f4df"],
      player: "#4b6873",
      accent: "#fff9c9",
      aliases: ["snow", "ice", "frost", "winter", "arctic", "glacier", "frozen", "tundra"]
    },
    magma: {
      title: "Volcano",
      action: "Leap",
      palette: ["#cf8064", "#954e50", "#563847", "#ffd889"],
      player: "#f5d492",
      accent: "#ffcf74",
      aliases: ["lava", "volcano", "magma", "fire", "ember", "inferno", "molten"]
    },
    candy: {
      title: "Candyland",
      action: "Skip",
      palette: ["#e5a5bd", "#af84ae", "#6e658d", "#fff0bc"],
      player: "#fbefd0",
      accent: "#f8d3e2",
      aliases: ["candy", "sweet", "cake", "sugar", "dessert", "chocolate", "gumdrop"]
    },
    spooky: {
      title: "Haunted Hollow",
      action: "Sneak",
      palette: ["#85809e", "#565570", "#363749", "#d6d5aa"],
      player: "#d5d5b4",
      accent: "#d2e8a4",
      aliases: ["ghost", "haunted", "spooky", "witch", "vampire", "graveyard", "haunting", "crypt", "castle"]
    }
  };

  const characterWords = [
    "astronaut", "princess", "knight", "pirate", "wizard", "dragon", "robot", "fox", "wolf",
    "bear", "rabbit", "bunny", "cat", "dog", "mouse", "frog", "penguin", "dinosaur", "mermaid",
    "ninja", "detective", "farmer", "racer", "explorer", "ghost", "monster", "alien", "knight",
    "child", "kid", "person", "hero", "player", "bird", "bee", "shark", "turtle", "monkey"
  ];
  const itemWords = [
    "coins", "coin", "gems", "gem", "crystals", "crystal", "stars", "star", "seeds", "seed",
    "apples", "apple", "keys", "key", "flowers", "flower", "treasure", "shells", "shell", "hearts",
    "heart", "letters", "letter", "candies", "candy", "eggs", "egg", "fish", "cookies", "cookie",
    "diamonds", "diamond", "rings", "ring", "orbs", "orb", "books", "book", "artifacts", "artifact",
    "treasures", "batteries", "battery", "flags", "flag", "checkpoints", "checkpoint", "treasure chests",
    "chests", "chest", "flowers", "crates", "crate", "water", "medicine", "supplies"
  ];
  const enemies = ["sharks", "shark", "ghosts", "ghost", "monsters", "monster", "zombies", "zombie", "robots", "robot", "aliens", "alien", "spiders", "spider", "snakes", "snake", "guards", "guard", "dragon", "dragons", "witch", "witches", "pirates", "pirate", "bats", "bat"];
  const numberWords = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const stopPhrase = /\b(?:while|before|after|then|and|but|as|from|through|around|inside|in|at|on|to|so|because|where|with|without)\b/i;

  function titleCase(text) {
    return text.replace(/\b[a-z]/g, character => character.toUpperCase());
  }

  function cleanPhrase(value, limit = 5) {
    return value
      .replace(/^[\s,.:;!?-]+|[\s,.:;!?-]+$/g, "")
      .replace(/^(?:(?:and|then|also|while|before|after)\s+)?(?:collect|gather|find|grab|catch|rescue|save|free|fight|defeat|attack|avoid|dodge|explore|solve|kill|beat)\w*\s+/i, "")
      .replace(/^(?:(?:all|the|a|an|some|many|your|my|our|their|his|her|little|few)\s+)+/i, "")
      .replace(/^(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+/i, "")
      .split(/\s+/)
      .slice(0, limit)
      .filter((word, index, words) => index === 0 || word.toLowerCase() !== words[index - 1].toLowerCase())
      .join(" ")
      .replace(/[\s,.:;!?-]+$/g, "");
  }

  function extractAfterVerb(text, verbs, maxWords = 5) {
    const pattern = new RegExp(`\\b(?:${verbs})\\s+(?:(?:all|the|a|an|some|many|your|my|our|their|his|her)\\s+)*(\\d+\\s+)?([a-z][a-z'’-]*(?:\\s+[a-z][a-z'’-]*){0,${maxWords - 1}})`, "i");
    const match = pattern.exec(text);
    if (!match) return "";
    const phrase = `${match[1] || ""}${match[2]}`.split(stopPhrase)[0];
    return cleanPhrase(phrase, maxWords);
  }

  function findKnownPhrase(text, words) {
    const ordered = [...words].sort((a, b) => b.length - a.length);
    for (const word of ordered) {
      const match = new RegExp(`\\b([\\w'-]*(?:\\s+[\\w'-]+){0,2}\\s+)?(${word.replace(/\s+/g, "\\s+")})\\b`, "i").exec(text);
      if (match) return cleanPhrase(`${match[1] || ""}${match[2]}`, 4);
    }
    return "";
  }

  function extractCharacter(text) {
    const explicit = /\b(?:you are|you play as|play as|playing as|control|controlling|become|as)\s+(?:a|an|the\s+)?((?:[\w'-]+\s+){0,2}[\w'-]+)/i.exec(text);
    const known = findKnownPhrase(text, characterWords);
    let candidate = explicit ? cleanPhrase(explicit[1], 3) : known;
    if (!candidate) {
      const opening = /^(?:make|create|build|design)\s+(?:me\s+)?(?:a|an|the)\s+((?:[\w'-]+\s+){0,2}[\w'-]+)/i.exec(text);
      if (opening) candidate = cleanPhrase(opening[1], 3);
    }
    if (!candidate) return "little explorer";
    const words = candidate.split(" ");
    const knownWord = words.find(word => characterWords.includes(word.toLowerCase()));
    const characterIndex = knownWord ? words.indexOf(knownWord) : -1;
    return knownWord ? words.slice(Math.max(0, characterIndex - 2), characterIndex + 1).join(" ") : candidate;
  }

  function extractLocation(text) {
    const placeText = text.replace(/\b(?:for|within|in)\s+\d{1,3}\s*(?:seconds?|secs?|minutes?|mins?)\b/gi, " ");
    const match = /\b(?:in|inside|through|across|around|at|on|under|over|within|throughout)\s+(?:(?:a|an|the)\s+)?((?:[\w'-]+\s+){0,3}[\w'-]+)/i.exec(placeText);
    if (match) {
      const phrase = cleanPhrase(match[1].split(stopPhrase)[0], 4);
      if (phrase && !/^(?:game|world|level|place|way|order)$/i.test(phrase)) return phrase;
    }
    const knownTheme = findKnownPhrase(placeText, Object.values(themes).flatMap(theme => theme.aliases));
    return knownTheme || "dreamlike world";
  }

  function scoreTheme(text) {
    const scores = Object.entries(themes).map(([key, theme]) => ({
      key,
      score: theme.aliases.reduce((sum, alias) => {
        const matches = text.match(new RegExp(`\\b${alias.replace(/\s+/g, "\\s+")}\\b`, "gi"));
        return sum + (matches ? matches.length * (alias.includes(" ") ? 2 : 1) : 0);
      }, 0)
    }));
    const localContext = [
      ["snow", /\b(?:snow|snowy|icy|frozen|winter|frosty)\s+(?:\w+\s+){0,2}(?:forest|woods|mountain|world|land)\b/],
      ["spooky", /\b(?:haunted|spooky|ghostly|cursed)\s+(?:\w+\s+){0,2}(?:forest|woods|house|castle|world|land)\b/],
      ["neon", /\b(?:neon|cyberpunk|futuristic)\s+(?:\w+\s+){0,2}(?:forest|woods|city|world|land)\b/],
      ["ocean", /\b(?:underwater|submerged|ocean|coral)\s+(?:\w+\s+){0,2}(?:city|forest|world|land|cave)\b/],
      ["space", /\b(?:alien|lunar|outer.space|space)\s+(?:\w+\s+){0,2}(?:forest|woods|city|world|land|cave)\b/]
    ];
    for (const [key, pattern] of localContext) {
      if (pattern.test(text)) scores.find(entry => entry.key === key).score += 3;
    }
    return scores.sort((a, b) => b.score - a.score)[0];
  }

  function parseCount(text, item) {
    const escaped = item.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = new RegExp(`\\b(\\d+|one|two|three|four|five|six|seven|eight|nine|ten)\\s+(?:\\w+\\s+){0,2}${escaped}\\b`, "i").exec(text);
    if (!match) return undefined;
    const parsed = Number(match[1]) || numberWords[match[1].toLowerCase()];
    return Math.max(1, Math.min(20, parsed));
  }

  function compile(promptText) {
    const prompt = String(promptText || "").trim().slice(0, 500);
    const text = prompt.toLowerCase().replace(/[’]/g, "'");
    const themeMatch = scoreTheme(text);
    const themeKey = themeMatch.score ? themeMatch.key : "forest";
    const theme = themes[themeKey];

    let collectable = extractAfterVerb(text, "collect(?:s|ed|ing)?|gather(?:s|ed|ing)?|pick(?:s|ed)? up|grab(?:s|bed|bing)?|catch(?:es|ing)?|find(?:s|ing)?|deliver(?:s|ed|ing)?|bring|take", 5)
      || findKnownPhrase(text, itemWords)
      || "glowing orbs";
    const enemy = findKnownPhrase(text, enemies)
      || extractAfterVerb(text, "avoid(?:s|ed|ing)?|dodge|dodges|dodged|dodging|fight(?:s|ing)?|defeat(?:s|ed|ing)?|attack(?:s|ed|ing)?|escape from|run from|hide from|chase(?:s|d|ing)?", 4)
      || "shadow creatures";
    const protagonist = extractCharacter(text);
    const location = extractLocation(text);

    const mechanics = {
      collect: /\b(collect(?:s|ed|ing)?|gather(?:s|ed|ing)?|pick(?:s|ed)? up|grab(?:s|bed|bing)?|catch(?:es|ing)?|find(?:s|ing)?)\b/.test(text),
      race: /\b(race|races|raced|racing|race against|checkpoint|finish line|laps?)\b/.test(text),
      avoid: /\b(avoid(?:s|ed|ing)?|dodge|dodges|dodged|dodging|surviv(?:e|es|ed|ing)|stay alive|run from|hide from|sneak past)\b/.test(text),
      combat: /\b(fight(?:s|ing)?|attack(?:s|ed|ing)?|defeat(?:s|ed|ing)?|slay|shoot|battle|destroy|combat)\b/.test(text),
      rescue: /\b(rescue|rescues|rescuing|save|saves|saving|free|frees|freeing|help|protect)\b/.test(text),
      jump: /\b(jump|hop|platformer|platforms?|leap)\b/.test(text),
      puzzle: /\b(puzzle|solve|maze|riddle|labyrinth|memory game)\b/.test(text),
      delivery: /\b(deliver(?:s|ed|ing)?|delivery|bring .* to|take .* to)\b/.test(text),
      escape: /\b(escape|break out|find the exit|reach the exit|get out)\b/.test(text),
      explore: /\b(explore|discover|adventure|journey)\b/.test(text)
    };

    const countTarget = mechanics.rescue
      ? extractAfterVerb(text, "rescue|rescues|rescuing|save|saves|saving|free|frees|freeing|help", 4) || "friends"
      : collectable;
    if (mechanics.rescue) collectable = countTarget;
    const enemyCount = parseCount(text, enemy) || 3;
    const targetCount = parseCount(text, mechanics.combat ? enemy : countTarget) || (mechanics.combat ? 3 : 12);
    const durationMatch = /\b(?:for|within|in)\s+(\d{1,3})\s*(seconds?|secs?|minutes?|mins?)\b/i.exec(text);
    const timeLimit = durationMatch
      ? Math.max(10, Math.min(300, Number(durationMatch[1]) * (/min/.test(durationMatch[2]) ? 60 : 1)))
      : 60;
    const difficulty = /\b(easy|easier|relax|relaxed|cozy|calm|gentle|peaceful|casual)\b/.test(text) ? "Relaxed"
      : /\b(hard|harder|difficult|challeng|expert|nightmare)\b/.test(text) ? "Challenging"
        : "Balanced";

    let objective;
    if (mechanics.combat) objective = `Defeat ${targetCount} ${enemy}`;
    else if (mechanics.rescue) objective = `Rescue ${targetCount} ${countTarget}`;
    else if (mechanics.delivery) objective = `Deliver ${collectable} to the safe zone`;
    else if (mechanics.escape) objective = "Find a way out and reach the exit";
    else if (mechanics.race) objective = `Race through ${location} and collect ${targetCount} ${collectable}`;
    else if (mechanics.puzzle) objective = `Solve the maze and find ${targetCount} ${collectable}`;
    else if (mechanics.avoid) objective = `Collect ${targetCount} ${collectable} while avoiding ${enemyCount} ${enemy}`;
    else if (mechanics.jump) objective = `Jump across ${location} and collect ${targetCount} ${collectable}`;
    else objective = `${mechanics.explore ? "Explore" : "Collect"} ${targetCount} ${collectable}`;

    const cleanLocation = location.replace(/^(?:a|an|the)\s+/i, "");
    const title = `${titleCase(protagonist)} in ${titleCase(cleanLocation)}`.slice(0, 68);
    const activeMechanics = Object.entries(mechanics).filter(([, active]) => active).map(([name]) => name);
    const description = prompt || `A ${protagonist} in ${cleanLocation}`;
    const action = mechanics.combat ? "Attack"
      : mechanics.rescue ? "Rescue"
        : mechanics.delivery ? "Deliver"
          : mechanics.escape ? "Escape"
            : mechanics.race ? "Boost"
              : mechanics.puzzle ? "Solve"
                : mechanics.avoid ? "Dodge"
                  : mechanics.jump ? "Jump"
                    : theme.action;

    return {
      ...theme,
      action,
      themeKey,
      title,
      location: cleanLocation,
      protagonist,
      creature: protagonist,
      collectable,
      enemy,
      enemyCount,
      objective,
      description,
      difficulty,
      mechanics,
      activeMechanics,
      rule: mechanics.combat ? "combat"
        : mechanics.rescue ? "rescue"
          : mechanics.delivery ? "delivery"
            : mechanics.escape ? "escape"
              : mechanics.race ? "race"
                : mechanics.puzzle ? "puzzle"
                  : mechanics.avoid ? "dodge"
                    : mechanics.jump ? "jump"
                      : "collect",
      targetCount,
      timeLimit,
      prompt
    };
  }

  const api = { compile, themes };
  root.PlayFormGameEngine = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
