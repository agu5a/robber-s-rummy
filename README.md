# Robber's Rummy

Robber's Rummy is a Rummy variant where you can take melds on the table apart and reuse their tiles. This repository has two versions that you can play against the computer:

- **Browser version** (`web/`): the full game, with a strong computer player
- **Terminal version** (`app/`): the original, simpler Python game

![The browser version during a game](web/screenshot.png)

## Browser Version

Open `web/index.html` in a browser. There is nothing to install or build.

- Drag and drop with mouse or touch, with undo and an optional time limit
- 106 tiles: two decks of 1–13 in four colors, plus two jokers
- The opening must be worth at least 40 points; after that you can rearrange the whole table
- Two computer levels: Easy only adds to the table, Hard also rearranges it
- **Hint** shows what you could play, and can play it for you
- **Previous table** shows the table before the computer's move

### How the Computer Plays

The rules engine and the computer player are in `web/engine.js`, in plain JavaScript without dependencies.

Rearranging the table is a search problem: every tile already on the table must stay in a valid meld, while as many tiles as possible leave the hand. Instead of trying combinations of melds, the solver goes through the numbers from 1 to 13 with dynamic programming. It only tracks how long the open runs are in each color and how many jokers are used, which keeps the search small. Each plan is checked against the rules before it is played.

## Terminal Version

Requires Python 3.8 or higher.

```bash
git clone https://github.com/agu5a/robber-s-rummy.git
cd robber-s-rummy
pip install -r requirements.txt
python run_game.py
```

It uses simpler rules: 104 cards without jokers, no minimum for the opening, and a basic rule-based opponent. Choose actions by number, and select cards by index, e.g. `1,2,3` or `1-3`.

## Tests

```bash
# Browser version (Node.js 18 or higher)
node --test tests/engine.test.js

# Terminal version
pip install pytest
python -m pytest
```

## License

Licensed under the Apache License 2.0 – see [LICENSE](LICENSE) for details.
