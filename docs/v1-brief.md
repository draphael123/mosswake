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
