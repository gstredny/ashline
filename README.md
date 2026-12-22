# Ashline

A 3D strategy game for phones, played sideways. Hold the line against the Karn Legion: place guns, command troops, call in fire support, survive the waves, upgrade, move on. Eight missions, three difficulty levels. No energy bar, no ads, nothing to buy, works with no signal once the title screen says it is ready.

## Play

Open the page on a phone, then Share > Add to Home Screen. Progress stays on that phone.

- **Build**: drag a card from the right onto the ground, or tap the card and then the ground. Supply depots go on gold rings.
- **Troops**: tap a card to train. Tap a squad, then tap where to go or what to attack. Hold and drag to select several; tap twice for all of one kind.
- **Emplacements**: tap one to upgrade, repair or sell it.
- **Camera**: drag to move, pinch to zoom, tap the small map to jump.
- **Clock**: 1x, 2x or 3x at any time. Send the next wave early for bonus supplies.

## Run it on a computer

```
npm start        # http://localhost:8795
npm test         # rules, saved progress, offline file list
node tests/balance.js 3              # win rates of simulated players, all missions
node tests/browser/campaign.cjs      # all eight battles in a real browser, needs Playwright
node tests/browser/touch.cjs         # real fingers: placing, orders, buttons, sound (add: http://localhost:8795/ all upright)
node tests/browser/offline.cjs       # no signal, bad signal, updates
```

There is no build step. `src/sim` holds the rules and knows nothing about graphics; every number that decides a battle is in `src/sim/data.js` and every mission is in `src/sim/missions.js`. `src/render` draws, `src/ui` is the interface. `tools/` is how the art and sound were made (Blender as a Python module, a small fluid solver, and an audio mixer); its output is already in `assets/`.

After changing anything the page loads, run `node tools/offline.mjs`. It writes the file list phones use to update themselves; `npm test` fails if you forget. On `localhost` the saved copy is switched off so you always see your changes; add `?sw` to the address to try offline play there.

See [CREDITS.md](CREDITS.md).
