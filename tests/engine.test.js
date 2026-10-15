// Run with: node --test tests/engine.test.js
const test = require("node:test");
const assert = require("node:assert");
const Rummy = require("../web/engine.js");

const tile = (color, num, deck = 0) => deck * 52 + (num - 1) * 4 + color;
const JOKER = 104;

test("groups and runs are valued, invalid melds are 0", () => {
  assert.equal(Rummy.meldValue([tile(0, 7), tile(1, 7), tile(2, 7)]), 21);
  assert.equal(Rummy.meldValue([tile(0, 7), tile(0, 7, 1), tile(2, 7)]), 0);
  assert.equal(Rummy.meldValue([tile(3, 4), tile(3, 5), tile(3, 6)]), 15);
  assert.equal(Rummy.meldValue([tile(3, 12), tile(3, 13), tile(3, 1)]), 0);
  assert.equal(Rummy.meldValue([tile(3, 4), JOKER, tile(3, 6)]), 15);
});

test("arrange sorts a run and fills the gap with a joker", () => {
  assert.deepEqual(Rummy.arrange([tile(1, 9), JOKER, tile(1, 7)]), [tile(1, 7), JOKER, tile(1, 9)]);
});

test("the table can't be touched before a 40 point opening", () => {
  const G = Rummy.newGame();
  G.turn = 0;
  G.table = [[tile(0, 1), tile(0, 2), tile(0, 3)]];
  G.snap = { hand: [...G.players[0].hand = [tile(0, 4), tile(1, 1)]], table: G.table.map(m => [...m]) };
  assert.match(Rummy.move(G, [tile(0, 4)], { type: "meld", meld: 0, index: 3 }), /at least 40 points/);
});

for (const level of ["easy", "hard"]) {
  test(`${level} computer players finish full games without breaking the rules`, () => {
    for (let game = 0; game < 10; game++) {
      const G = Rummy.newGame({ bots: 2, level });
      let turns = 0;
      while (!G.over) {
        assert.ok(++turns < 500, "game did not finish");
        Rummy.botTurn(G);
        const tiles = [...G.stock, ...G.table.flat(), ...G.players.flatMap(p => p.hand)];
        assert.equal(tiles.length, 106);
        assert.equal(new Set(tiles).size, 106);
        assert.ok(G.table.every(Rummy.meldValue));
      }
    }
  });
}
