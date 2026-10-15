// Rummy rules engine and computer player. No DOM access, so it also runs in Node.
const Rummy = (() => {
  const COLORS = 4, MAX_N = 13, JOKER_MIN = 104, TILE_COUNT = 106;
  const HAND_SIZE = 14, OPENING_MIN = 40, JOKER_PENALTY = 20;

  // ── Tiles: 0-103 numbered (2 decks × 13 numbers × 4 colors), 104-105 jokers ──
  const isJoker = id => id >= JOKER_MIN;
  const color = id => id % 4;
  const num = id => (id >> 2) % MAX_N + 1;
  const penalty = id => isJoker(id) ? JOKER_PENALTY : num(id);

  // ── Melds ──
  function groupValue(m) {
    if (m.length < 3 || m.length > 4) return 0;
    const real = m.filter(id => !isJoker(id));
    const n = num(real[0]);
    if (real.some(id => num(id) !== n)) return 0;
    if (new Set(real.map(color)).size !== real.length) return 0;
    return n * m.length;
  }
  function runValue(m) {
    if (m.length < 3) return 0;
    const i0 = m.findIndex(id => !isJoker(id));
    const start = num(m[i0]) - i0, c = color(m[i0]);
    if (start < 1 || start + m.length - 1 > MAX_N) return 0;
    if (m.some((id, i) => !isJoker(id) && (color(id) !== c || num(id) !== start + i))) return 0;
    return m.length * (2 * start + m.length - 1) / 2;
  }
  // 0 = invalid. There are only 2 jokers, so any 3 tiles include a numbered one.
  const meldValue = m => m.length < 3 ? 0 : Math.max(groupValue(m), runValue(m));

  // Sorts a run and fills its gaps with jokers; returns the meld unchanged if that does not make it valid.
  function arrange(m) {
    if (meldValue(m)) return m;
    const real = m.filter(id => !isJoker(id)).sort((a, b) => num(a) - num(b));
    const jokers = m.filter(isJoker);
    if (!real.length) return m;
    const out = [real[0]];
    for (const id of real.slice(1)) {
      let gap = num(id) - num(out.findLast(x => !isJoker(x))) - 1;
      while (gap-- > 0 && jokers.length) out.push(jokers.pop());
      out.push(id);
    }
    let end = num(real[real.length - 1]);
    while (jokers.length) {
      if (end < MAX_N) { out.push(jokers.pop()); end++; } else out.unshift(jokers.pop());
    }
    return meldValue(out) ? out : m;
  }

  // ── Game state ──
  function newGame({ bots = 1, level = "hard" } = {}) {
    const stock = Array.from({ length: TILE_COUNT }, (_, i) => i);
    for (let i = stock.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [stock[i], stock[j]] = [stock[j], stock[i]];
    }
    const players = [{ name: "You", bot: false }];
    for (let i = 1; i <= bots; i++) players.push({ name: bots > 1 ? `Computer ${i}` : "Computer", bot: true });
    for (const p of players) { p.hand = stock.splice(0, HAND_SIZE); p.out = false; }
    const G = {
      players, stock, level, table: [], passes: 0, over: null,
      turn: Math.floor(Math.random() * players.length),
    };
    beginTurn(G);
    return G;
  }
  const current = G => G.players[G.turn];
  function beginTurn(G) {
    G.snap = { hand: [...current(G).hand], table: G.table.map(m => [...m]) };
    G.openLock = null; // tiles of the opening, once the player has also touched the old table
  }
  const oldTiles = G => new Set(G.snap.table.flat());
  const placed = G => { const h = new Set(current(G).hand); return G.snap.hand.filter(id => !h.has(id)); };

  function openingValue(G) {
    const old = oldTiles(G);
    return G.table.filter(m => !m.some(id => old.has(id))).reduce((s, m) => s + meldValue(m), 0);
  }

  // target: {type:"rack",index} | {type:"new"} | {type:"meld",meld,index}. Returns an error message, or null on success.
  function move(G, ids, target) {
    const p = current(G), old = oldTiles(G);
    const fromHand = ids.every(id => p.hand.includes(id));
    if (target.type === "rack") {
      if (ids.some(id => old.has(id))) return "You can't pick up a tile that was already on the table.";
      if (!fromHand && G.openLock && ids.some(id => G.openLock.includes(id)))
        return "Your opening tiles stay on the table now. (Restart turn takes everything back.)";
    }
    const dest = target.type === "meld" ? G.table[target.meld] : target.type === "rack" ? p.hand : null;
    const touchesOld = ids.some(id => old.has(id)) || (target.type === "meld" && dest.some(id => old.has(id)));
    if (touchesOld && !p.out && !G.openLock) {
      if (openingValue(G) < OPENING_MIN)
        return `First lay down at least ${OPENING_MIN} points from your own tiles.`;
      G.openLock = placed(G);
    }
    const set = new Set(ids);
    let next = null;
    if (dest) {
      const before = dest.slice(0, target.index).filter(id => !set.has(id));
      const after = dest.slice(target.index).filter(id => !set.has(id));
      next = [...before, ...ids, ...after];
    }
    const strip = list => list.filter(id => !set.has(id));
    p.hand = target.type === "rack" ? next : strip(p.hand);
    G.table = G.table.map((m, i) => target.type === "meld" && i === target.meld ? arrange(next) : arrange(strip(m)));
    if (target.type === "new") G.table.push(arrange([...ids]));
    G.table = G.table.filter(m => m.length);
    return null;
  }

  function finishError(G) {
    if (!placed(G).length) return "Lay down at least one tile, or draw.";
    if (G.table.some(m => !meldValue(m))) return "There is an invalid meld on the table (red border).";
    if (!current(G).out && !G.openLock && openingValue(G) < OPENING_MIN)
      return `Your opening must be worth at least ${OPENING_MIN} points (now ${openingValue(G)}).`;
    return null;
  }
  function endGame(G) {
    const score = p => p.hand.reduce((s, id) => s + penalty(id), 0);
    const points = G.players.map(score);
    const empty = G.players.findIndex(p => !p.hand.length);
    const min = Math.min(...points);
    const winners = empty >= 0 ? [empty] : points.flatMap((x, i) => x === min ? [i] : []);
    G.over = { winners, points, blocked: empty < 0 };
  }
  function nextTurn(G) {
    if (!current(G).hand.length || G.passes >= G.players.length) return endGame(G);
    G.turn = (G.turn + 1) % G.players.length;
    beginTurn(G);
  }
  function finish(G) {
    const err = finishError(G);
    if (err) return err;
    current(G).out = true;
    G.passes = 0;
    nextTurn(G);
    return null;
  }
  // Restores the table from the start of the turn, but keeps the player's own rack order.
  function resetTurn(G) {
    current(G).hand.push(...placed(G));
    G.table = G.snap.table.map(m => [...m]);
    G.openLock = null;
  }
  // Drawing ends the turn. With an empty stock it is a pass. Returns the drawn tile or null.
  function draw(G) {
    resetTurn(G);
    const id = G.stock.length ? G.stock.pop() : null;
    if (id === null) G.passes++;
    else { current(G).hand.push(id); G.passes = 0; }
    nextTurn(G);
    return id;
  }
  // Time is up: valid melds stay, all other tiles go to the player's rack.
  function timeout(G) {
    if (!finishError(G)) { finish(G); return { type: "finish" }; }
    const bad = G.table.filter(m => !meldValue(m)).flat();
    const opened = current(G).out || G.openLock || openingValue(G) >= OPENING_MIN;
    if (!bad.length || !opened) return { type: "draw", id: draw(G) };
    current(G).hand.push(...bad);
    G.table = G.table.filter(meldValue);
    current(G).out = true;
    G.passes = 0;
    nextTurn(G);
    return { type: "pickup", count: bad.length };
  }

  // ── Solver ──
  // Dynamic programming over the numbers 1-13. The state is the length of the two open runs per
  // color (capped at 3) and the number of jokers used. All required tiles are used, plus the
  // heaviest selection of the optional ones. Two very rare cases are not covered (3 parallel equal
  // runs or groups, with jokers); the result is then null and the caller picks a simpler move.
  const J = 52;
  const kind = id => isJoker(id) ? J : color(id) * MAX_N + num(id) - 1;
  const closed = x => x === 0 || x === 3;
  const TRANS = Array.from({ length: 16 }, (_, code) => {
    const a = code >> 2, b = code & 3, up = x => Math.min(3, x + 1);
    const t = (x, y, e0, e1) => ({ code: x > y ? y << 2 | x : x << 2 | y, e0, e1 });
    const one = [];
    if (closed(a)) one.push(t(0, up(b), false, true));
    if (closed(b) && a !== b) one.push(t(up(a), 0, true, false));
    return [closed(a) && closed(b) ? [t(0, 0, false, false)] : [], one, [t(up(a), up(b), true, true)]];
  });
  function groupFits(g, jokers) {
    const total = g[0] + g[1] + g[2] + g[3] + jokers;
    if (total === 0) return true;
    if (total === jokers) return false;
    return Math.max(...g) <= 1 && total <= 4 ? total >= 3 : total >= 6 && total <= 8;
  }

  function solve(required, optional, tileW, jokerW, budgetMs = 2500) {
    const deadline = Date.now() + budgetMs;
    const req = new Array(53).fill(0), opt = new Array(53).fill(0);
    required.forEach(id => req[kind(id)]++);
    optional.forEach(id => opt[kind(id)]++);
    const maxJ = req[J] + opt[J];
    const levels = [new Map([[0, { s: 0 }]])];
    for (let n = 1; n <= MAX_N; n++) {
      const q = [], o = [], groups = [], next = new Map();
      for (let c = 0; c < COLORS; c++) { q.push(req[c * MAX_N + n - 1]); o.push(opt[c * MAX_N + n - 1]); }
      const top = c => q[c] + o[c];
      for (let a = 0; a <= top(0); a++) for (let b = 0; b <= top(1); b++)
        for (let c = 0; c <= top(2); c++) for (let d = 0; d <= top(3); d++)
          for (let j = 0; j <= maxJ; j++) if (groupFits([a, b, c, d], j)) groups.push({ g: [a, b, c, d], j });
      const wt = tileW(n), wj = jokerW(n);
      let steps = 0;
      for (const [key, node] of levels[n - 1]) {
        if ((++steps & 63) === 0 && Date.now() > deadline) return null;
        const usedJ = key >> 16;
        for (const grp of groups) {
          if (usedJ + grp.j > maxJ) continue;
          const pick = new Array(COLORS);
          const rec = (c, jUsed, code, s) => {
            if (c === COLORS) {
              const k = jUsed << 16 | code, prev = next.get(k);
              if (!prev || s > prev.s) next.set(k, { s, from: key, grp, pick: [...pick] });
              return;
            }
            const g = grp.g[c], trans = TRANS[key >> (4 * c) & 15];
            for (let r = Math.max(0, q[c] - g); r <= top(c) - g && r <= 2; r++)
              for (let jr = 0; r + jr <= 2 && jUsed + jr <= maxJ; jr++)
                for (const t of trans[r + jr]) {
                  pick[c] = { r, jr, t };
                  rec(c + 1, jUsed + jr, code | t.code << (4 * c), s + (g + r - q[c]) * wt + jr * wj);
                }
          };
          rec(0, usedJ + grp.j, 0, node.s + grp.j * wj);
        }
      }
      levels.push(next);
    }
    let best = null;
    for (const [key, node] of levels[MAX_N]) {
      if (key >> 16 < req[J]) continue;
      if (![0, 1, 2, 3].every(c => closed(key >> (4 * c + 2) & 3) && closed(key >> (4 * c) & 3))) continue;
      if (!best || node.s > best.s) best = node;
    }
    return best && { score: best.s, melds: replay(levels, best) };
  }

  // Builds lists of tile kinds from the steps of the solution.
  function replay(levels, last) {
    const path = [];
    for (let n = MAX_N, node = last; n >= 1; n--) { path.unshift(node); node = levels[n - 1].get(node.from); }
    const melds = [], runs = Array.from({ length: COLORS }, () => [[], []]);
    path.forEach(({ grp, pick }, i) => {
      const total = grp.j + grp.g.reduce((a, b) => a + b, 0);
      if (total) {
        const sets = total > 4 ? [[], []] : [[]];
        const smallest = () => sets.reduce((a, b) => b.length < a.length ? b : a);
        grp.g.forEach((g, c) => { if (g === 2) sets.forEach(x => x.push(c * MAX_N + i)); });
        grp.g.forEach((g, c) => { if (g === 1) smallest().push(c * MAX_N + i); });
        for (let j = 0; j < grp.j; j++) smallest().push(J);
        melds.push(...sets);
      }
      pick.forEach(({ r, jr, t }, c) => {
        const tokens = [...Array(r).fill(c * MAX_N + i), ...Array(jr).fill(J)];
        const slots = runs[c].map((run, k) => {
          if (k ? t.e1 : t.e0) return [...run, tokens.pop()];
          if (run.length) melds.push(run);
          return [];
        });
        if (Math.min(3, slots[0].length) > Math.min(3, slots[1].length)) slots.reverse();
        runs[c] = slots;
      });
    });
    runs.flat().forEach(run => { if (run.length) melds.push(run); });
    return melds;
  }

  // Turns tile kinds into real tiles; unchanged melds keep their place on the table.
  function realize(melds, table, hand) {
    const sig = m => [...m].sort((a, b) => a - b).join();
    const left = melds.map(m => ({ m, s: sig(m) }));
    const kept = [], rest = [];
    for (const old of table) {
      const i = left.findIndex(x => x.s === sig(old.map(kind)));
      if (i >= 0) { kept.push(old); left.splice(i, 1); } else rest.push(...old);
    }
    const pool = [...rest, ...hand];
    const take = k => pool.splice(pool.findIndex(id => kind(id) === k), 1)[0];
    return [...kept, ...left.map(({ m }) => m.map(take))];
  }

  // ── Computer player ──
  const COUNT_W = n => 100 + n;
  function botPlan(G, jokerW = null) {
    const p = current(G);
    let table = G.table, hand = p.hand;
    const apply = t => { const on = new Set(t.flat()); table = t; hand = hand.filter(id => !on.has(id)); };

    if (!p.out) {
      const value = n => n;
      let best = solve([], hand.filter(id => !isJoker(id)), value, value);
      if (!best || best.score < OPENING_MIN) best = solve([], hand, value, value);
      if (!best || best.score < OPENING_MIN) return null;
      apply([...table, ...realize(best.melds, [], hand)]);
    }

    // Plays a joker only if it gets at least two other tiles out, or if an opponent is almost done.
    const danger = G.players.some(x => x !== p && x.hand.length <= 3);
    jokerW ??= () => danger ? 200 : -150;
    const base = { table, hand };

    const own = solve([], hand, COUNT_W, jokerW);
    if (own && own.melds.length) apply([...table, ...realize(own.melds, [], hand)]);
    for (let again = true; again;) {
      again = false;
      for (const id of hand) {
        if (isJoker(id) && !danger && hand.length > 1) continue;
        const i = table.findIndex(m => meldValue(arrange([...m, id])));
        if (i < 0) continue;
        apply(table.map((m, k) => k === i ? arrange([...m, id]) : m));
        again = true;
        break;
      }
    }

    if (G.level === "hard" && hand.length) {
      const fixed = base.table.flat();
      const all = solve([...fixed, ...base.hand], [], COUNT_W, () => 0);
      const best = all || solve(fixed, base.hand, COUNT_W, jokerW);
      if (best) {
        const t = realize(best.melds, base.table, base.hand);
        // On a tie the simple move wins, so the table is not rearranged for nothing.
        if (t.flat().length > table.flat().length) {
          table = t;
          const on = new Set(t.flat());
          hand = base.hand.filter(id => !on.has(id));
        }
      }
    }
    return hand.length < p.hand.length ? { table, hand } : null;
  }

  // Verified plan: {table, hand, ids}, where ids are the tiles played from the hand. Null if there is no move.
  function soundPlan(G, jokerW) {
    const plan = botPlan(G, jokerW);
    if (!plan) return null;
    const before = G.table.flat(), ids = current(G).hand.filter(id => !plan.hand.includes(id));
    const on = plan.table.flat(), set = new Set(on);
    if (plan.table.every(meldValue) && set.size === on.length
      && on.length === before.length + ids.length && [...before, ...ids].every(id => set.has(id))) return { ...plan, ids };
    console.error("Rummy: invalid plan skipped");
    return null;
  }

  // Full turn of the computer. {type:"play", ids} or {type:"draw"|"pass"}.
  function botTurn(G) {
    const plan = soundPlan(G);
    if (plan) {
      const p = current(G);
      p.hand = plan.hand;
      p.out = true;
      G.table = plan.table;
      G.passes = 0;
      nextTurn(G);
      return { type: "play", ids: plan.ids };
    }
    return { type: draw(G) === null ? "pass" : "draw" };
  }

  // ── Hint for the player ──
  // The move that plays the most tiles from the start of the turn, whatever the computer's level. Uses a joker only if that gets more tiles out.
  function hint(G) {
    const p = current(G), { hand, table } = G.snap;
    return soundPlan({ ...G, level: "hard", table, players: G.players.map(x => x === p ? { ...p, hand } : x) }, () => 1);
  }
  // Lays out the plan without ending the turn.
  function applyHint(G, plan) {
    const p = current(G), on = new Set(plan.ids);
    resetTurn(G);
    p.hand = p.hand.filter(id => !on.has(id));
    G.table = plan.table.map(m => [...m]);
    if (!p.out) G.openLock = [...plan.ids]; // the plan already opens with at least 40 points
  }

  return {
    HAND_SIZE, OPENING_MIN, isJoker, color, num, penalty, meldValue, arrange, newGame, current, placed,
    openingValue, move, finishError, finish, resetTurn, draw, timeout, solve, botTurn, hint, applyHint,
  };
})();
if (typeof module !== "undefined") module.exports = Rummy;
