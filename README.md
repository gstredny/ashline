# Ashline

A 3D strategy game for phones, played sideways. Two bases on one screen: tap to add troops, they attack by themselves, and whoever loses their base loses. The enemy has the same things as you, so it comes down to picking the right thing against his. Eight missions, one new thing in each, three difficulty levels. No energy bar, no ads, nothing to buy, works with no signal once the title screen says it is ready.

## Play

Open the page on a phone, then Share > Add to Home Screen. Progress stays on that phone.

- **Add troops**: tap a card. They leave your base and attack by themselves. Nobody has to be told where to go.
- **What beats what**: every card shows what it beats. Under the enemy base is a picture of what he makes next.
- **Money**: it comes in by itself, for both sides. Your army can hold 16; big things count for more.
- **Stars**: one for winning, one if your base is still in good shape, one for winning within 3 minutes. After 4 minutes both bases start to burn, so no battle drags on.
- **Upgrades**: four pictures. A star fills one dot.
- **Later**: from mission 4 your general brings a power. One tap, it aims itself.
- **Camera**: everything fits on the screen. Two fingers look closer.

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
node tests/purse.js .8,1.2 6         # the same with a poorer or richer enemy, to tune a mission
node tests/browser/campaign.cjs      # all eight battles in a real browser, needs Playwright
node tests/browser/touch.cjs         # real fingers: adding, screen fit, buttons, upgrades, sound (add: http://localhost:8795/ all upright)
node tests/browser/offline.cjs       # no signal, bad signal, updates
```

There is no build step. `src/sim` holds the rules and knows nothing about graphics; every number that decides a battle is in `src/sim/data.js` and every mission is in `src/sim/missions.js`. `src/render` draws, `src/ui` is the interface. `tools/` is how the art and sound were made (Blender as a Python module, a small fluid solver, and an audio mixer); its output is already in `assets/`.

After changing anything the page loads, run `node tools/offline.mjs`. It writes the file list phones use to update themselves; `npm test` fails if you forget. On `localhost` the saved copy is switched off so you always see your changes; add `?sw` to the address to try offline play there.

See [CREDITS.md](CREDITS.md).
