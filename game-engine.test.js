const assert = require("node:assert/strict");
const { compile } = require("./game-engine.js");

const fox = compile("A brave tiny fox collects 8 glowing seeds in a haunted snow forest while dodging 3 bats. Make it hard and finish in 2 minutes.");
assert.equal(fox.themeKey, "snow");
assert.match(fox.title, /Fox in Haunted Snow Forest/);
assert.match(fox.objective, /Collect 8 glowing seeds/);
assert.equal(fox.difficulty, "Challenging");
assert.equal(fox.timeLimit, 120);
assert.equal(fox.mechanics.avoid, true);
assert.match(fox.enemy, /3 bats/);

const robot = compile("Make a 3D game where you play as a neon robot racing through a cyberpunk city, collect 5 battery packs, and reach the finish line.");
assert.equal(robot.themeKey, "neon");
assert.match(robot.protagonist, /robot/);
assert.match(robot.collectable, /battery packs/);
assert.equal(robot.mechanics.race, true);
assert.match(robot.objective, /Race through cyberpunk city and collect 5 battery packs/);

const rescue = compile("Rescue three kittens from a flooded underwater city before time runs out.");
assert.equal(rescue.themeKey, "ocean");
assert.equal(rescue.mechanics.rescue, true);
assert.equal(rescue.targetCount, 3);
assert.match(rescue.collectable, /kittens/);
assert.match(rescue.objective, /Rescue 3 kittens/);

const combat = compile("Fight and defeat 4 ice monsters in an alien space cave.");
assert.equal(combat.themeKey, "space");
assert.equal(combat.mechanics.combat, true);
assert.match(combat.objective, /Defeat 4 ice monsters/);

const custom = compile("A detective explores an abandoned library and solves a maze to find the golden key.");
assert.equal(custom.protagonist, "detective");
assert.equal(custom.mechanics.puzzle, true);
assert.match(custom.collectable, /golden key/);
assert.match(custom.description, /abandoned library/);

const fallback = compile("Create a peaceful game");
assert.equal(fallback.themeKey, "forest");
assert.equal(fallback.difficulty, "Relaxed");
assert.equal(fallback.timeLimit, 60);

const delivery = compile("A robot delivers 5 batteries to the base in 8 seconds.");
assert.equal(delivery.rule, "delivery");
assert.equal(delivery.targetCount, 5);
assert.equal(delivery.timeLimit, 10);
assert.doesNotMatch(delivery.title, /Seconds/);
assert.match(delivery.objective, /Deliver batteries to the safe zone/);

console.log("Prompt compiler cases passed");
