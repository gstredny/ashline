# Ashline

A 3D strategy game for phones, played sideways. Your base is there already: add troops and beat the attacks. The enemy has the same things as you, so it comes down to picking the right thing against theirs. Eight missions, one new thing in each, three difficulty levels. No energy bar, no ads, nothing to buy, works with no signal once the title screen says it is ready.

## Play

Open the page on a phone, then Share > Add to Home Screen. Progress stays on that phone.

- **Add troops**: tap a card. They walk to a place in front of the base and fight by themselves. Drag the card up instead to choose the place.
- **What beats what**: every card shows what it beats. The top of the screen shows exactly what comes next. Tap anything, yours or theirs, to see what it beats and what beats it.
- **Money**: beating an attack pays for the next one.
- **Orders**: tap a squad, then tap where to go or what to attack. Hold and drag to select several; tap twice for all of one kind.
- **Camera**: drag to move, pinch to zoom, tap the small map to jump.
- **Later**: upgrades after the first win, a general with a power from mission 4.

| | Beats | Loses to |
|---|---|---|
| Soldiers | Rocket team | Tank, Rocket truck, Heavy tank |
| Tank | Soldiers, Anti-air | Rocket team, Helicopter, Heavy tank |
| Rocket team | Tank, Helicopter, Heavy tank | Soldiers, Rocket truck |
| Helicopter | Tank, Heavy tank, Rocket truck | Rocket team, Anti-air |
| Anti-air | Helicopter | Tank, Heavy tank |
| Rocket truck | Soldiers, Rocket team | Helicopter |
| Heavy tank | Tank, Soldiers, Anti-air | Rocket team, Helicopter |

## Run it on a computer

```
npm start        # http://localhost:8795
npm test         # rules, saved progress, offline file list
node tests/balance.js 4              # win rates of simulated players, all missions
node tests/purse.js .3,.4 6          # the same with more or less money, to tune a mission
node tests/browser/campaign.cjs      # all eight battles in a real browser, needs Playwright
node tests/browser/touch.cjs         # real fingers: adding, orders, buttons, sound (add: http://localhost:8795/ all upright)
node tests/browser/offline.cjs       # no signal, bad signal, updates
```

There is no build step. `src/sim` holds the rules and knows nothing about graphics; every number that decides a battle is in `src/sim/data.js` and every mission is in `src/sim/missions.js`. `src/render` draws, `src/ui` is the interface. `tools/` is how the art and sound were made (Blender as a Python module, a small fluid solver, and an audio mixer); its output is already in `assets/`.

After changing anything the page loads, run `node tools/offline.mjs`. It writes the file list phones use to update themselves; `npm test` fails if you forget. On `localhost` the saved copy is switched off so you always see your changes; add `?sw` to the address to try offline play there.

See [CREDITS.md](CREDITS.md).
