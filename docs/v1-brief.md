# Mosswake v1 brief

Agreed with Daniel in the setup interview on 2026-11-23. Items marked *assumed* were not asked and are open to change.

## What it is

A side-scrolling platformer in a conventional fantasy setting. The feel to aim for is the weighty, momentum-carrying, secret-filled platforming of the mid-90s pre-rendered jungle platformers: rolling off ledges into jumps, bouncing along chains of enemies, one clear idea per level that escalates. That is a reference for feel and technique only. Characters, art, music, level layouts and names are all original.

## Heroes

Two heroes travel together and can both finish all the same content.

| | Knight (main character) | Mage |
|---|---|---|
| Weight | Heavy, fast on the ground, shorter jump | Light and floaty, higher and slower jump |
| Default | Bare-handed | Bare-handed |
| Weapon pickup | Sword: breaks after two strikes | Staff: fires two ranged bolts, then burns out |
| Defence pickup | Shield: soaks two hits, then breaks | Ward bubble: soaks two hits, then breaks |

- Unarmed, both can stomp enemies and roll. *Assumed.*
- A pickup turns into the active hero's version (sword or staff, shield or ward). *Assumed.*

## Tag team

- Both heroes are on screen; the partner follows the lead.
- A button swaps which hero leads.
- A hit with no shield or ward loses the lead hero, and the partner takes over.
- A hit with no partner left costs a life and returns you to the last checkpoint. *Assumed.*
- The lost hero is freed from a cage or shrine later in the level.

## Scope

One complete, polished level plus everything around it:

- **Level:** enchanted forest. Giant trees, canopy platforms, vines to swing on, light shafts and fog. One central idea introduced, escalated and twisted; at least two hidden bonus rooms. *Bonus room count assumed.*
- **Main menu:** start, settings, quit to title.
- **Settings:** music and effects volume, keyboard and gamepad remapping, fullscreen.
- **Pause menu.** *Assumed.*
- **Audio:** music and sound effects throughout.

Not in v1: a world map, a boss, mounts, more levels, saves beyond settings, touch controls.

## Look

- Real 3D models and lighting on a 2D gameplay plane, viewed side-on with a narrow field of view so depth layers give real parallax.
- Tone is moody storybook: rich, atmospheric, a little melancholy, with expressive, slightly comic characters.

## Sound

- Ambient, melodic music to match the tone.
- Professional royalty-free or CC0 audio downloaded from the web is approved by Daniel. Every file's source and licence is recorded in `assets/audio/CREDITS.md` before it is committed, and nothing is used whose licence forbids it.

## Controls

Keyboard and gamepad from the start, both remappable. No touch in v1.

## Technical setup

- Plain static site, no build step, three.js r170 vendored in `vendor/`.
- Local: `node serve.mjs`, port 5980, preview name `mosswake`.
- Game rules live in `src/sim.js`: fixed-step, seeded, no DOM, separate from drawing, so movement and feel can be tested by stepping the sim. Same convention as Goldhollow and Lastlight.
- Repo: private `draphael123/mosswake`, branch `main`.

## Done means

Daniel can open the live URL, watch the intro, start from the menu, play the forest level from start to finish as either hero with a pad or keyboard, swap heroes, use every pickup, find the bonus rooms, change settings, and hear music and effects the whole way.

## Changes Daniel asked for during the build (2026-11-23)

- **Enemies are bandits, human or goblin**, not forest creatures: goblin footpad (stomp or roll through), human bruiser with spiked helm and spiked shield (only a blade or bolt stops him), goblin drifter under a patched canopy (bounce on it), hooded human crossbowman (stationary, shoots bolts).
- **Victory dance:** when the lantern is lit both heroes turn to the camera and dance; the camera pushes in and the results appear over it.
- **Livelier animation:** two-segment limbs, poses eased rather than snapped, cape, scarf, plume and hat that trail the body, idle look-arounds, skid, apex tuck, bandits that react as you approach.
- **Lighting and visuals:** soft glow pass with colour grade and vignette, backlit canopy gaps, a warm light that travels with the heroes, bushes, flowers, hanging moss, drifting pollen.
- **More settings:** Sound (master, music, effects), Display (fullscreen, graphics quality, glow, camera distance, screen shake), Gameplay (lives 3 / 5 / unlimited, hints, run timer, controller rumble), keyboard and gamepad remapping, restore defaults.

## Testing

- `node tools/sim-test.mjs` checks jump metrics, pickup and tag-team rules, and has a bot cross each stretch of the level as each hero.
- In the page: `mosswake.debug.freeze = true`, then `mosswake.warp(x, y)`, `mosswake.step(n, input)` and `mosswake.draw()` stage any moment without the real-time loop.

## After Daniel's first playthrough (2026-11-24)

- **Story intro removed** at his request ("not really relevant"): Begin goes straight into the level.
- Fixed limbs that were drawn far too short, which left heroes' and bandits' arms and legs looking detached, most visibly in the dance.
- **Run, roll and lift on one button** (asked for 11-24): hold it to run (knight 9.8, mage 8.2, against 7.5 and 6.3 walking), tap it on the move to roll, hold it beside a keg to lift the keg and let go to throw. Up lobs the keg, down sets it down. A thrown keg fells anything including bruisers and breaks brambles; one that lands rolling bowls through up to five small bandits.
- **World map** (asked for 11-24): a road of five lanterns. Only The Lantern Road is built; the other four stops are drawn dark and say so when selected. Progress (lantern lit, best time, most motes, moonstones) is saved in the browser, and found moonstones stay found.
- **Title screen** rebuilt (asked for 11-24): close camera on the heroes by a campfire at the forest edge, with a proper logo; Continue / Start over appear once there is progress.
- Footstep sounds and running dust.

## Second round of play notes (2026-11-24)

- **Every level ends in a mini-boss before its lantern** (Daniel's rule). The Lantern Road has the Toll-Keeper: an antlered bandit chief with a hammer, 4 health, in a clearing with two low branches, a runestone and a fire flask. He stalks, slams (jump the shockwaves; stomp him while the hammer is stuck) or charges (he stuns himself on the far end). Blades, bolts and thrown things hurt him whenever he is not reeling; a flask does 2. A barricade bars the lantern until he falls. A second return lantern stands just before the clearing.
- **Throwables are fantasy objects, not barrels** (his request): runestones (land rolling and bowl through small bandits) and fire flasks (burst and catch everything within about 2.4).
- **Duck, look and a real partner:** hold down to duck under crossbow bolts; stand still holding up or down to look that way; the partner is its own body that runs and jumps after you, hangs on below on vines and sails back when stranded. Enemies ignore it.
- **Distinct stretches** along the level, each dressed and lit differently: glade, lantern-mushroom grove, bandit camp, waterfall ravine, autumn reach, ruins.
- **Animation** joints are sprung rather than eased, so stances flow and settle.
- **Hit feedback:** starburst where a blow lands, hero pop on a stomp or roll kill, red edge flash when hurt, chain counter popups (eight kills without landing earns a life), slow motion on the boss's last blow.
- Removed the goblin drifter that sat in the swing line between two ravine vines (reported as hard to avoid).

## Level 1 polish pass (2026-11-24)

- Walking bandits notice you on their own stretch of ground, turn and come on about a third faster, with a start of surprise.
- Crossbowmen only shoot at what is on screen with them (range 11.5, was 17), never the instant you arrive, and the bolt tip sparks before each shot.
- Two new secrets: a walled-up hollow under the overhang before the low road that only a fire flask opens (a life charm inside), and a high branch only the mage's jump reaches.
- Struck bandits flash white for an instant before they fall; an iris closes and opens on entering a level and on death; the level's name shows on arrival; mote and life counters bump when they change.

## Third round of play notes (2026-11-24)

- **Goblins only in this level** (Daniel's rule for level 1): footpad, brute (spiked helm and shield), drifter, crossbow, and the Toll-Keeper is a goblin chief.
- **Dash, not roll:** the tap move is a shoulder-first dash for the knight and a low glide for the mage. Same rules as before; armour does not tumble.
- **Longer level with slopes:** a hillside stretch (up, over, a dip with a gap, up again, a long run down) before the boss. Downhill is faster; a rolling runestone gathers speed.
- **Boss clearing rebuilt:** two low branches and a high one reached from them. Third attack: he lobs fire-pots at every branch and at you, with rings marking where they land, so the branches that save you from shockwaves and charges become the dangerous place. Health 5.
- **Opening scene** (he asked for a proper intro in the spirit of a classic staged opener): press any key, a goblin creeps up on the first lantern, the knight dashes in and sends him flying, the mage floats down and lights it, the name drops in letter by letter. Any key skips; a setting turns it off. Original staging, characters and music.
- **Polish:** wind through grass, leaves and blossom; butterflies; tall blooms and coloured toadstools; stones and roots in the cut face of the ground; stronger colour; idle fidgets; a cheer on picking something up; goblins jeer when a hero is lost.
- **Settings added:** colour (soft / vivid / storybook), brightness, particles, flashes, HUD size, hold-to-run or always-run, opening scene on or off.

## Rigged model trial (2026-11-24)

- `src/rigs.js` loads authored glTF characters (three's GLTFLoader and SkeletonUtils are vendored under `vendor/three/examples/jsm`). Each rig is normalised to a standing height and to face +x, with a table mapping the file's clips to walk, run, idle, death, hit and attack.
- Trial: goblin footpads (and the opening scene's goblin) use `assets/models/goblin.glb` (Quaternius, CC0). Display > Characters switches between Modelled and Simple; if a file is missing the built-in model is used.
- `knight.glb` and `mage.glb` (KayKit Adventurers, CC0, 76 shared clips) are downloaded but not used yet. All their weapon and shield props show at once and must be hidden by node name. Sources and licences are in `assets/models/CREDITS.md`.
- **Heroes rigged (11-24):** the knight and mage use the KayKit models with clips for idle, run, walk (carrying), air, dash, attack, duck (sitting), cheer (pickups and the victory dance) and death. Sword, shield and staff show only while held; the slash arc and the ward bubble are kept from the built models. `mosswake.rigInfo()` in the console lists every clip and part name.
- **Tree bases** (he found the dirt mounds ugly): the plain cones are replaced by a flared trunk with roots running out and moss clumps.

## Levels two to five (2026-11-24, built overnight at Daniel's request)

Each level has one mechanic of its own, its own look and light, a new enemy, and a mini-boss with his own mix of attacks. All are in `src/levels.js`; `node tools/level-test.mjs` runs a bot through each as both heroes.

| Level | Mechanic | New enemy | Mini-boss (attacks) |
|---|---|---|---|
| Bandit Camp (dusk) | rope hoists that carry you; spikes; cook-fire jets | goblin rogue: crouches, then lunges | Skrag the Quartermaster: fire-pots, summons rogues, charge |
| The Hollow Oak (amber interior) | bark ledges that crumble; a steady climb | spider on a thread | Grubnash the Climber: leap, slam, fire-pots |
| Withered Reach (grey marsh) | wind: tailwinds over wide gaps, headwinds over short ones; sinking lily pads; withering vines | marsh frog: sits, then hops | Mirefang the Hexer: fire-pots, summons frogs, leap |
| Lantern Keep (night, moon) | timed fire jets plus everything earlier | goblin knight: shield blocks everything from the front | The Bandit King: all five attacks, 7 health |

- New boss attacks: leap (lands on your position with shockwaves) and summon (two of the gang).
- Three moonstones per level, placed in the level; no bonus hollows in levels 2 to 5.
- Vine tips catch from a little further away (kinder to near misses).
- Settings > Gameplay > All levels open unlocks every stop on the map for testing.

## Cohesion and "our own" touches (2026-11-24)

- Every goblin type that walks on two legs uses the same rigged goblin at its own size and tint (footpad, rogue, brute, crossbow, knight); spiders, frogs, the drifter and the bosses are built from shapes.
- The gang's mark: every goblin wears a red mask with a knotted tail and glowing yellow eyes. Rogues add a hood and daggers, the crossbow goblin a hood, the brute bone spikes and a spiked shield, the knight an iron helm with a red crest.
- The lantern-lighters' mark: both heroes carry a small lit lantern at the hip. The knight has a red cape, a red plume and a gold badge; the mage has a teal cape and a familiar spark that circles her.
- One palette: gold for rewards (motes are now gold), blue for magic, orange for danger. Menus use one storybook typeface.
- **Follow-up fixes (11-24):** each boss now has his own build, headgear and weapon (Skrag: pot helm, apron, cleaver; Grubnash: leaf hood, thorned club; Mirefang: tall hood, bone charms, witch-light staff; the Bandit King: larger, jewelled crown, gilded hammer). Spiders and frogs use rigged Quaternius models (CC0); the drifter uses the rigged goblin under his canopy. `tools/level-test.mjs` also fights every boss (all fall to stomps; every attack state is reached). A careless-run probe led to two softenings: one crossbow goblin removed beside the Bandit Camp hoists, and the first goblin knight in Lantern Keep moved back from the top of the step.
- **Rigged chiefs (11-24):** all five bosses are now the rigged goblin grown large, each with his own colour, proportions, headgear and weapon (`CHIEFS` and `makeBossRig` in `src/render.js`); the weapon is swung by code, the body uses the goblin's clips. Display > Characters > Simple still shows the hand-built bosses. A `macro` camera zoom exists for inspecting models: `mosswake.view.setOptions({ zoom: 'macro' })`.

## De-prototyping pass (2026-11-24)

- **Modelled scenery:** 63 CC0 props (KayKit and Quaternius) in `assets/models/props/`, listed by category in `props.json`, loaded by `src/props.js` and placed with instancing by `put()` in `src/render.js`: trees, rocks, bushes, tents, crates, torches, banners, walls, pillars, arches, towers, gravestones. Display > Characters > Simple falls back to the built-in shapes.
- **Bosses** use a rigged orc (`assets/models/chief.glb`, Quaternius, CC0) tinted per chief, with each chief's headgear fitted to its head bone; the goblin-based chief remains the fallback.
- **Lighting:** sky-coloured image-based light per level, a lens-side fill light, a stronger rim, a per-level sun direction, and soft contact shadows under every character and throwable.
- **Ground:** rounded mossy lips, a shade gradient down each cut face, hanging grass and moss clumps along every edge.
- **Interface:** framed double-rule panels, hero portrait icons, mote and heart icons, and a parchment world map with a picture per stop, mountains, a river and a compass.

## Visuals and feel session (2026-11-24, evening)

Asked for as a visuals-and-feel pass. Daniel played during it and added requests, marked (asked).

- **Frame rate.** Scenery was instanced once per shape for the whole level and never culled: about 900k triangles a frame in the forest, twice with shadows. It is now cut into 28-unit stretches with real bounds (`Batch` in `src/render.js`); loose dressing meshes that share a shape and a look are instanced; enemies more than 34 units from the camera leave the scene. Display > Steady frame rate (on by default) lowers the drawing size when frames are missed and tries full size again later. `tools/perf-probe.js` measures it in the preview. Before and after are in the session report.
- **Scenery styles.** `props.json` splits trees into `tree` (leafy), `autumnTree` and `conifer`; the forest uses the leafy family only, turning in the autumn stretch. Textured bushes and block grass are out of use (`leafyBush`, `blockGrass`). Every prop is flat-shaded. Per-level `look` can now set `leaves`, `bark`, `bush`, `rock`, `vine`, `giants`, `flutter`, `bushes`, `water`, `inside`.
- **Grounded props** (asked: a table hung over a gap, and a rock he could walk through). `put()` only sets a prop down where level ground runs under its whole footprint (`HALF`). Stones nearer than 3.5 to the path stay pebbles.
- **The Hollow Oak.** Ground above y 20 was mistaken for a wall and left bare and unlit, boss clearing included: a wall is now ground outside its zone. (asked: it did not look like the inside of a tree.) It has an inner wall of ribbed bark with bracket fungus and glowing knot-holes (`look.inside`), no outdoor trees, no sky.
- **Withered Reach** (asked: water you can swim in under the lily pads, and fish). The low-banked gaps are `pools`. Falling in is a swim, not a loss: slow sink, jump strokes up, leap out at the surface. The high gap at x 196 is still a fall. Fish are harmless scenery; my call, not asked. Withered palette, dead trees receding, no butterflies.
- **Lantern Keep** (asked: much longer, inside a goblin tower you climb, boss at the top). Rebuilt in `buildKeep`: gatehouse, guardroom, great stair and kitchens, barracks, armoury, last ramp, lift to the roof, x 0 to 442 and y 0 to 40. Stone interior with moonlit windows; the roof is open to the night. Lifts run flush to the wall they climb. `fallDepth` (keep and oak): a fall 11 below the last safe footing counts as a pit.
- **Bosses** (asked: they looked identical). Each chief has his own hide, cloth and hair colour, his own build from resized bones, and his own weapon in his fist (`CHIEFS`). Headgear checked close up in idle, attack and run poses.
- **Hero animation.** Sword swings use the two slice clips from past their wind-up, timed so the strike falls in the rules' hit window, then follow through. Overhead carry by bone posing; the load comes up off the ground. Vine: the body hangs nearer plumb and lags the rope, legs trail. Take-off, landing, squash and stretch.
- **Rules changed** (all asked): the dash is a dodge (slips through spiked brutes, shields, a boss's body and bolts; shockwaves, fire and spikes still hurt). Hold down on a slope to slide; a slide bowls over what a dash would. Vines hold a wider swing (1.12 to 1.32 rad, was 0.85 to 1.05) and a let-go keeps 18% more speed.
- **What's new** (asked): a changelog on the title screen, `CHANGES` in `src/main.js`. Add to the top with each deploy.
- **Test bot**: waits for a hoist to come level before jumping to it, and strokes when swimming.

Not done from the original list, still open: the item-by-item feel review (camera look-ahead and dead zone, hit-stop and knockback tuning, pickup and throw anticipation, partner movement and tag swap), far background layers and parallax per level, a readability pass on enemies and hazards, and the particle review. Store and a less generic map were asked about and are suggestions only so far.

### Boss fights made different (same session; asked: "all the boss arenas are the same and they all have the same attacks")

`arena(k, X, Y, boss, kind)` in `src/levels.js` now takes a footing, and each chief has one attack of his own in `updateBoss`:

| Chief | Arena | His own attack |
|---|---|---|
| The Toll-Keeper | three boughs (unchanged) | none added: slam, fire-pots, charge are the baseline |
| Skrag | `hoists`: two rope hoists out of step, a cook-fire in the middle | `volley`: three cleavers, low, high, low (jump, duck, jump), then he is winded and open |
| Grubnash | `ledges`: the three perches are old bark that crumbles | `rain`: thorn-pods fall the length of the floor; the ledges are clear |
| Mirefang | `caps`: a red cap at each end, one high bough | `hex`: two slow witch-lights that weave; go through the gap |
| The Bandit King | `roof`: two merlons, a hoist sweeping above, fire at both ends | `quake`: two hammer-blows and two sets of shockwaves; open after the second |

The boss test reaches every new state and every chief still falls to stomps. None of this has been played by hand.

### Feel review (same day, night; asked for by Daniel after the session report)

Judged in the forest, verified by stepping the rules (numbers below) and by both test suites. Not yet played by hand.

- **Jump.** Was symmetric and a little slow to come down (knight: 0.33 s up, 0.37 s down). Now a held jump eases at the top (`hang`) and falls harder (`fall`): knight 0.37 s up, 0.33 s down; mage 0.50 up, 0.48 down, still drifting at her low top fall speed. Height and running-jump length are unchanged (knight 2.80 high and 5.38 long, mage 3.66 and 6.30) because every gap is built to them. The hang is earned on the way up and lasts through the top whether or not jump is still held, so reach does not depend on when you let go. Coyote time (0.10 s), buffering (0.12 s) and the tap jump (0.78 / 0.95 high) were already right and are untouched. Landing squash and take-off stretch are on the rigs; landings give the camera a small downward kick.
- **Run and dash.** Reversing now uses `turn` instead of full acceleration: knight 0.30 s to turn round (was 0.25), mage 0.37 (was 0.33), with dug-in heels, dust and a scuff. Getting up to speed (0.13 / 0.17 s) and stopping are unchanged. The dash start nudges the camera forward.
- **Hits.** Hit-stop is one frame longer for the knight on stomps (4) and dash kills (3); the mage keeps 3 and 2. Blows push the camera the way they land (down on a stomp, along the swing for a blade), in addition to the shake. Both obey Screen shake.
- **Camera.** Lead follows motion, not facing, so turning on the spot no longer swings the view; Display > Camera lead sets Off / Normal / Far. On a vine the view rides the anchor and stays level. In a boss fight the height is fixed on the clearing.
- **Tag swap.** The two heroes leapfrog into each other's place over about 0.18 s, the one coming forward over the top, instead of blinking there.
- Left as they were after looking: pickup cheer and sparks, throw arc and speeds, enemy death arcs, flash length, partner following distance.

### Store, map and a camera button (same day, late; Daniel said "Yes, both" to my suggestions, and asked for the button)

- **The Lantern-Keeper's Stall** is a stop on the map between the first two levels, open once the first lantern is lit. Motes carried to a level's lantern go into a purse (`progress.purse`); replaying a level adds to it again. `WARES` in `src/main.js`: spare heart 40 (carry up to 3), packed blade 30, packed shield 30, all used up by the next level entered from the map; whetstone 150 (blades last three blows), stout strap 150 (shields soak three), lodestone charm 200 (motes come from 1.6 further), all kept for good. Prices are my guess against roughly 100 motes a level and have not been played.
- **Map** redrawn (he called the old one "AI-ish"): each stop is a drawing of the place, the country round it is that place's own, the road is one inked path, and everything past the lit and open lanterns lies under a dark wash that lifts as you progress.
- **Camera distance button** (asked): B or Q, Select on a pad, remappable; steps close, normal, far.

### Depth, readability and particles (2026-11-25; the last three items of the original list, asked for by Daniel)

- **Far planes.** `look.far` names two skylines (`ridgeTexture`: peaks, hills, trees, pines, dead) drawn at z -78 and -104, each paler than the one in front, following the camera's height. Forest: hills and a tree-line. Camp: peaks and pines. Reach: hills and dead trees. Keep: peaks, seen from the roof. The Hollow Oak and the inside of the keep have their wall instead.
- **Near plane.** Dark growth along the lip of the ground between the path and the lens (`look.fore` sets its colour, `false` turns it off). It is rooted below the walking line so it never covers feet.
- **Bandit Camp** lost its giant trunks (`giants: false`) so it has an open dusk sky: it no longer shares the forest's backdrop.
- **Readability.** Every live enemy has a soft warm glow behind it, and every bed of spikes a red one. Display > Enemy glow turns the enemy glow off. Judged from screenshots in four levels; subtle by design.
- **Particles.** Each kind has its own shape (`SHAPES`): leaves, four-pointed stars for sparks and magic, chips for bone and shards, slips for confetti, droplets, bubble rings; the edged ones tumble. Ambient by level (`look.ambient`): falling leaves in the forest (they turn in the autumn stretch), embers rising in the camp and keep, warm motes in the oak, mist wisps over the marsh. All go through `burst`, so the Particles setting scales them.

### Closing the gap to the reference game, batch 1 (2026-11-25; Daniel: "Can we do all of these please")

He asked what was still missing against Donkey Kong Country in look and play, then asked for all of it. Two things cannot be met literally and I said so: about forty levels, and art and animation authored by one hand. The rest is being done in batches, gameplay first.

- **Goblin catapults** (the set piece; our own take on a launch-barrel chain). `cannons` in a level: a slung tub with a cup a jump above the path, so the low road is still there. Step or fall in and it flings you along one fixed arc (`SHOT_G`, the same for both heroes, no steering until you land), sometimes into the next tub. `auto` ones fire themselves; others wait for jump. Being flung bowls over what a dash would. `node tools/catapult-test.mjs` drops both heroes into every cup and checks where the chain sets them down. Forest: two on the hillside. Camp: a chain of two over the bruiser. Oak, Reach: one each. Keep: two.
- **M-O-S-S letters**: four tokens in every level, all four in one run earns a life and marks the level on the map. One early and easy, the rest on catapult arcs, over a red cap, or (in the Reach) under water.

### Batch 2 (2026-11-25)

- **Ground of its own.** `look.cap` and `look.body` pick the floor and the cut face: flagstones over coursed stone in Lantern Keep (`grass: false` stops anything growing on it), bark under the Hollow Oak's moss. The other three keep earth and moss in their own tints.
- **Weather.** `look.weather: 'rain'` on Withered Reach: slanting rain and, every 9 to 23 seconds, far-off sheet lightning (off with Display > Flashes).
- **Title cards.** `ui.card`: a level's name and one line about it as you walk in; a chief's name in red with a word on how to beat him as he wakes (`tag` on the level and on its boss).

Still to do from the list he approved: a mount; real secrets (a bonus room per level, breakable walls, blind drops); levels rebuilt round one escalating idea each and round the dash-jump; landmarks in the far planes; enemy idles and reactions as far as the rigs allow; more levels.

### Portals, not catapults (2026-11-25; Daniel: "I am not sure barrels make sense. What about portals?")

The set piece keeps its rules and tested placements but is now a portal: a floating ring of carved stone with lit runes and a whirl of light. You enter as yourself and travel as a streak of light with a tail, then step out with a burst where it sets you down or into the next ring. Sparks drift out of each ring along the line it sends you. The data is still called `cannons`; the check is `node tools/portal-test.mjs`. Standing rule, now twice stated by him: set pieces and props are fantasy things (runestones, flasks, portals), never barrels or tubs.

### Batch 3: a mount, hidden hollows, a real opening (2026-11-25, evening)

- **The toad** (the mount). `mounts` in a level; the marsh frog's rig grown large, russet, saddled in red. Land on its back to ride. Riding (`RIDE` in `src/sim.js`): taller, quicker, leaps about 4.5 high against 2.8 or 3.7 on foot, and its weight flattens spiked brutes. It cannot climb vines or lift things. A hit frightens it off instead of costing a hero; it bolts and can be caught again for four seconds. The swap button climbs down and it waits. Forest (before the gang of five and the hill), Bandit Camp (before the gang and the cook-fires), Withered Reach.
- **Hidden hollows** in levels 2 to 5 (`hollow()` in `src/levels.js`): a timed mote sweep with a life charm for clearing it, the same room each time for now. Finding the door is the secret: Camp, up on the scaffold only Tansy's jump reaches; Oak, left of the start behind thorns; Reach, on the bed of the long pool (doors open to a swimmer); Keep, a ledge above the ledge above the crumbling bridge.
- **The opening** (Daniel: "We don't have a proper intro, it just shows the first level"). The old one was eight seconds of a static shot. Now, under letterbox bars with a directed camera and three captions: the lantern burns; three goblins creep in, one leaps and takes its flame, and the forest goes dark as they run; the knight arrives a moment too late; the mage comes down and relights it; they set out and the name drops. 12.6 seconds, any key skips, Gameplay > Opening scene turns it off. Captions are one line each; he had the earlier story cards removed, so this stays short.
- **What's new** was cut off: it now shows the three newest entries in a smaller, scrolling panel.
- `node tools/extras-test.mjs` checks the toad (mount, leap, flatten, frightened off, climb down) and that every hollow's door opens and leads back.

### The stall remade, skins, and fixes from play (2026-11-25, night)

Daniel asked what the reference series sells and for ours to work more like it, then specifically like Tropical Freeze, entered, with a shopkeeper; and for buyable colour skins.

- **Lantern coins.** A separate, rarer currency: about one mote in nineteen is a coin (`finish()` and the forest's return), banked the moment it is picked up. A chief pays 3, a cleared hollow 2, all four letters 3. Motes no longer buy anything; the old mote purse and the three permanent upgrades are gone from sale (already-bought upgrades still work).
- **Wares** (`WARES`), all used up: life charm 3, three for 7, oak heart 4, packed blade 4, feather charm 5 (lifts you out of one pit), companion's whistle 6 (a lost companion comes straight back, once), finder wisp 6 (the hint line says which way the nearest letter, moonstone or hidden door lies), ember draught 9 (the first three blows do nothing). Prices are untested guesses against 2 to 7 coins a level.
- **Carrying.** Before each level, if the pack holds anything, you choose up to three things to carry (`packMenu`).
- **The shop is a place.** Selecting the stall on the map takes you inside: Old Wick behind his counter (drawn in the map's inked style, bobbing and blinking), the wares on a board, and a line from him about whatever is selected, bought, or unaffordable.
- **Skins** (`SKINS`): three sets of colours each for Corwin and Tansy, 8 or 14 coins, bought once and worn or not. A skin is a cloak colour plus a cast over the rest of the model.
- **Fixes he reported:** the Camp's hollow could not be entered as Corwin (its scaffold was 3.3 high, above his jump: now 2.4); a fence hung off a ledge (the footprint check now uses each built model's real width); heads spun under water (a bone posed by hand each frame with no clip track accumulated its turn: hand-posing is now undone before each frame's animation, in `rigs.js`); and swimming had no feel (hold up or down to rise or dive on top of the jump stroke, a breaststroke pull, frog kick, and treading water when still).
- A patch of mine cut the start-up section out of `src/main.js` while replacing the stall code; it was caught before commit by the preview failing to load and restored from the last commit. Block swaps in that file must name an end marker inside the block being replaced.

### Five different fights (2026-11-26; Daniel: "The bosses still are basically the same as each other")

A different arena and one extra attack each had left the fight itself the same: he walks at you, attacks, gets stuck, you stomp him. Each chief now has his own `style` (set by the arena kind in `src/levels.js`, acted on in `updateBoss` and `bossHit`):

| Chief | Style | How he is beaten |
|---|---|---|
| The Toll-Keeper | brawler | Stomp him while his hammer is stuck or after his charge. The baseline. |
| Skrag | `perch` | He never leaves a stack 2.4 high at the far end. Stomps glance off his pot helm. Thrown runestones and flasks hurt him; the hoists give the height to throw from. His cleavers still skim the floor. |
| Grubnash | `hang` | He hangs 6.6 up, shadowing you, raining pods and fire. He only comes into reach when he drops on you; stomp him before he climbs back. |
| Mirefang | `ward` | He floats behind a ward. Three witch-lamps (two on the ground, one on the high bough, reached off a red cap) hold it up; snuff all three by stomp, dash or blade and he drops, open, for about four seconds. Lamps relight after ten. |
| The Bandit King | `phases` | As before until half health, then enraged: faster, and a harder set of attacks (`attacks2`). |

The boss test in `tools/level-test.mjs` beats each one the intended way and checks the wrong blows do nothing. Skrag's stack was first 3.2 high, which the knight could not climb to reach the lantern afterwards: 2.4 now. Not played by hand; Skrag's fight was not seen in the preview.
