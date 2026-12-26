# Design and engineering notes

Short notes for anyone adding to Orange-tip. The playable stage today is one Orange-tip caterpillar in a spring woodland clearing. These are the decisions to keep, and the questions still open.

## Phone first, with room for a richer desktop picture

The game is meant to be played on a phone, in the browser, with one hand.

- The left half of the screen is the crawl control. The **Hide** button sits under the right thumb.
- Movement, eating, and hiding should stay smooth on a mid-range phone. If a visual effect makes the phone hitch, the phone wins.
- A desktop browser can later show more: finer models, and real shadows. That polish is optional. The same rules and the same level must still play on a phone.

Do not build a separate desktop-only control scheme. Keyboard support is a convenience for the same actions.

## Later movement: guided climbing and a more tactile ground

Keep Version 1 on the 2D ground plane so the first clearing ships cleanly and stays easy to control one-handed on a phone. The scripted pupation climb is the one exception.

A later feel pass can add macro-realism without changing that simple control:

- **Guided stem climbing.** Pushing into a tall host plant stalk, such as Cuckooflower, latches the caterpillar onto that stem's path. Push up to climb toward the tall flower heads and seedpods; push down to climb back to the soil. The camera tilts gently to frame the stalk. Free-form 3D climbing on arbitrary surfaces would tangle mobile cameras and thumbstick controls, so later climbing stays on a guided path.
- **Tactile ground obstacles and undulations.** Mossy twigs, pebbles, roots, and gentle soil contours let the player weave around small obstacles. The caterpillar's body segments drape naturally over bumps. The same one-handed thumbstick controls stay in place.

## The camera the player can swing

Adam's idea, built December 2026. The macro view is still the default. **View** (or C) goes up to a view from above and back. Dragging the right side of the screen swings the camera to any heading and any height between the two, and it stays where it is left.

What it is for: seeing over plants that block the way, planning a route, checking that the caterpillar is hidden, and finding the pupation stem.

Decisions to keep:

- **"Up" on the stick never changes part way.** The camera rises along its own heading. From above it stops turning to follow the caterpillar, so the view works like a map. At the woodland edge the macro view may still swing round once the camera is back down.
- **Covered is not lost.** From above, any part of the caterpillar under a leaf shows through as a flat shape: cream when exposed, green when hidden.
- **The stem is marked only from above.** A golden arrow points to it from the edge of the screen, then a golden ring marks the stem once it is in view. The macro view keeps only the glow at the stem. The camera also rises further once the caterpillar is fully grown.
- **The haze moves back as the camera rises.** Otherwise the ground fades out from above.

See `src/followCamera.ts` and `src/stemMarker.ts`.

## The year in the chrysalis

Adam's idea, built December 2026. It joins the two halves of the level, with no card or button in between: the caterpillar spins its silk and becomes a chrysalis, the seasons go by, and the butterfly climbs out into the flight.

- **One night for each change of season.** Dusk falls on summer and dawn breaks on autumn, then the same into winter and into spring. It takes about 24 seconds. **Skip** (or Escape) goes straight to the flight.
- **Slow nights.** The first version raced through thirteen days. Adam found that it looked like a strobe, and suggested fewer, more gradual nights even if they are more of a metaphor. Each fade now takes more than a second. That is gentle enough that people who ask for reduced motion no longer need a version of their own.
- **The plants really are next year's.** They die back in late autumn. In the dark of the second night the eaten ones are swapped for fresh ones, which grow in spring.
- **No cuts.** The days stop at the hour the game is always played at. The camera passes in front of the chrysalis and finishes exactly on the flight's first view.
- **True to the species.** The silk girdle, the change from green to brown and the ten-month wait are all real.
- **Nothing extra during play.** One set of numbers tints the whole scene (`src/seasonShade.ts`). They are zero in play. The butterfly is made ready during the winter, a piece at a time, so she appears without a pause.

The timing is in `src/game/seasons.ts`. The drawing is in `src/seasonsStage.ts`, `src/weather.ts` and `setSeason` in `src/world.ts` and `src/flora.ts`.

## The butterfly flight

Adam's idea, first playable version built December 2026. It is the second half of the level: the same clearing, a year on, flown by the egg-laying female.

- **One press, not drumming.** Adam wanted a mechanic that recreates fluttering without repeated tapping. Side winds drift across her path. One press of the matching wing, as the wind arrives, catches it. She is carried faster and higher, saves energy, and a run of catches climbs a small scale. A missed wind only nudges her. Pressing at nothing costs a little energy.
- **Playtest, 24 December 2026.** Adam found the wing presses satisfying and landing easy and intuitive, and asked for energy to drain faster. `flapCost` went from 3.2 to 4.8, half as fast again, which he chose from simulated results: 39% of flights finish catching no winds, 75% catching half and 98% catching nearly all. Before, it was 93%, 97% and 98%. Catching the wind now matters.
- **Left is always left.** The camera always comes round behind her, so her left wing stays on the left of the screen.
- **Let go to land.** Releasing the stick above a flower lands her. A pale ring marks the flower she can reach. Easing off the stick also spills the wind, or a fast glide would circle the flower for ever.
- **The search.** Every host plant but three already carries another female's orange egg, which can be seen from the air. She lays one egg on each free plant. After 45 seconds or five plants without success, a gold arrow points to the nearest free one.
- **Why three eggs.** The first plan was one ideal plant. Simulated players found it in about 17 seconds. Laying one egg on each of several flower heads is also what real females do.
- **Energy.** It drains in flight, and nectar from the host plants refills it. At zero she has ten seconds to reach a flower. Buttercup gives none: no source was found for Orange-tips feeding on it.
- **Males are company.** Three patrol the edge and turn aside to look at her. They never affect the outcome. The first to come close brings up a field note on how the sexes differ.

The rules are in `src/game/flight.ts`, `gusts.ts` and `males.ts`. The numbers to tune are in `adult` in `src/data/species.ts`. Simulated players take about 30 seconds knowing roughly where to look, and about a minute landing on every plant. It has no predator and no weather yet.

## Later levels: other UK species and places

A level is one species, the place it lives, and the words that go with them. They are all listed in `src/data/levels.ts`. The menus, the messages, the Field Guide, the journal and the list of models to download all read from that entry, so a new level begins there.

[The species list](species-list.md) has 42 to choose from, each with real food plants, sources, and one new rule it could teach.

- Each new level should bring its own host plants, shelter and predator, and a place that is recognisable from the plants and the light.
- Keep the layout generator and the simulation general. Put the natural-history facts in `src/data/species.ts`, not in scattered `if` statements inside the renderer.
- A level only downloads its own models. A test fails if a model in the manifest belongs to no level, because it would never be fetched and nothing would say so.
- Choosing another level loads the page afresh with `?level=…`. That gives a phone back all the memory the last one used, and models it has already fetched come from its cache.
- Never change a level's `id`. Players' journals are saved under it.

## The Emperor Moth level

A rough second level, built on 25 December 2026 to test the most at once: a new place, a day flight with no feeding, and following a scent. It need not stay second in the finished order.

**The caterpillar half** follows the same rules as the Orange-tip, on a moor. In 400 simulated crawls on each level, the time taken and the hits from the wasp were almost the same.

**The flight** is new:

- A resting female sends a stream of scent down the wind (`src/game/scent.ts`). It is narrow beside her, spreads as it goes, and wavers. The player sees it as five glowing strands, violet far off and gold near her, with pulses running down the wind from her. They fade as he leaves the stream, and a soft chord fades with them.
- Four females, one after another, 34 to 72 units apart. Another male has reached the first three already. Each time the wind turns and brings a new trail. The first trail blows straight to the player, to show what it is.
- On the scent the winds come close together, and each one caught in a row carries him a little faster. That is the longer wind chain Adam asked for. Off the scent they are rare.
- Nothing gives strength back. He cannot feed, so landing on flowers is no use and is not offered.
- After four seconds without the scent on the first trail, or ten on the others, an arrow points back to it.
- He always settles on the same side of her, facing the wind, and the camera draws back to show the group.

Sixty simulated flights each, 25 December 2026: following the stream wins every time, even without catching one wind (34% of his strength left). Players who steer by smell alone and zigzag when they lose it win 60 of 60 catching most winds, 55 of 60 catching half, and 24 of 60 catching none. Adam's first flight, the same day: three of the four females in 3 minutes 4 seconds, with 24 winds caught and 11 in a row, before his strength ran out. He found the scent clear, a little tricky once lost, and right for a harder level.

The grass and heather used to spring up a short way ahead of him, which Adam noticed. On the moor they now fade in grain by grain, further off (`src/fadeIn.ts`).

**Models:** the caterpillar, cocoon, plants, birch and both moths have models of their own ([how they were made](../art/orange-tip/README.md)). The boulders and the heather carpet are built in code.

**Not certain:**

- No source names a predator for this species. The wasp is our inference.
- Whether a female stops giving off scent once she has paired. The game does not claim it: another male is simply there already.
- The adults cannot feed. [A UK breeder's care page](https://bugsandbutterflies.uk/pages/emperor-moth-care) says they have no working mouthparts, which agrees with the sources in the species list. Butterfly Conservation does not say either way.
- The falling leaves in autumn are the woodland's oak leaves.

## The Marbled White level

Level three, built on 25 December 2026. Its one new idea is the climb: up a tall grass stem to feed in the dark, and back down before the sun rises. Adam wondered whether climbing should be in the first level. It is here instead, so that the first level stays the simplest one, and because this caterpillar really does live like that.

**What it does in life**, and so in the game ([UK Butterflies](https://www.ukbutterflies.co.uk/species.php?species=galathea), [Butterfly Conservation](https://butterfly-conservation.org/butterflies/marbled-white)):

- It hatches in summer, sleeps until spring without eating, and hides at the foot of the grass by day once it is large.
- When disturbed it lets go, falls and rolls into a ring.
- The chrysalis lies loose on the ground in moss for about three weeks. The butterfly then climbs a dry stalk to spread her wings.
- She scatters her eggs over the grass, from a perch or on the wing.

**The night.** The rules are in `src/game/nightSimulation.ts`. The other levels do not use it.

- Pushing into a tuft takes hold of its stem. Up climbs and down turns round and comes back. It stops at each leaf until the leaf is eaten.
- A night is 38 seconds. The birds start to sing 11 seconds before sunrise. A dial under the goal shows the moon crossing.
- Anywhere above the foot of the stem, **Hide** becomes **Let go**. The fall is the quick way down, and it lies in a ring for a moment afterwards.
- A Violet Ground Beetle hunts on the ground, so the safe place from one danger is the wrong place for the other.
- After sunrise a small brown bird comes for anything still in the open. Holding Hide at the foot of a tuft sleeps through the day, and puts one wound right.

Forty simulated crawls for each kind of player, 25 December 2026:

| Player | Time | Nights | Hits |
| --- | --- | --- | --- |
| Climbs down | 70 s | 2.0 | 0 |
| Lets go | 67 s | 2.0 | 0 |
| Slow hands | 77 s | 2.4 | 0 |
| Ignores the beetle | 70 s | 2.1 | 0.7 |
| Ignores the dawn | 57 s, but the bird catches 13 of 40 | 1.0 | 2.1 |

**The flight.** She drops 18 eggs over ten patches of red grass, three to a patch. An egg keeps some of her speed, so she has to let go early. In 300 simulated flights each, players who catch nearly every wind always finish, in 75 seconds. Those who catch half finish 99% of the time in 117 seconds. Those who catch none finish 42% of the time in 148 seconds.

**The downs** (`src/downland.ts`, `src/downlandPlants.ts`, `src/downlandSky.ts`) are a carpet of clumps cut from one painted sheet. Only those near the camera and in front of it are drawn, so the level is lighter than the moor. The night sky is drawn from the time on the clock.

**Not certain:**

- No source gives the number of skins it sheds. The game uses five stages, as for the other species.
- No source names its predators. The beetle and the bird are our inference, from [what the beetle eats](https://www.wildlifetrusts.org/wildlife-explorer/invertebrates/beetles/violet-ground-beetle) and from birds that feed in open grassland. The bird is not named in the game.
- No source describes this species climbing a stalk to dry its wings. Butterflies in general do.
- The leaves are drawn wider than fescue leaves, so that they can be seen at night.
- How dark the night should be. It has been judged only on a computer screen, and needs a real phone, outdoors too.

## The Swallowtail level

Level four, begun on 25 December 2026. Its new idea is a change of skin that changes the rules. A small caterpillar is safe when it lies still, because it looks like a bird dropping. After its third moult it is bright green and hides from nobody, but it has a horn.

**What it does in life**, and so in the game ([UK Butterflies](https://www.ukbutterflies.co.uk/species.php?species=machaon), [Butterfly Conservation](https://butterfly-conservation.org/butterflies/swallowtail)):

- In Britain it breeds only in the Norfolk Broads, and its caterpillar eats only Milk-parsley.
- The young caterpillar looks like a bird dropping. After the third moult it has bright warning colours.
- When alarmed it pushes out a forked orange horn behind its head, which smells like rotting pineapple. In swallowtails generally this horn [works against ants and small spiders](https://en.wikipedia.org/wiki/Osmeterium).
- The chrysalis is low on a stem, held by a silk girdle.
- The female picks plants that stand in the open, and lays her eggs one at a time. She likes pink flowers such as Ragged-Robin, and goes on beating her wings while she drinks.

**The crawl.** The rules are in `src/game/spiders.ts`, `src/game/horn.ts` and `src/game/showers.ts`. The other levels do not use them.

- Eight stretch-spiders each lie along a stem and feel for footsteps. Walking wakes one quickly and eating wakes it slowly. Keeping still lets it settle again.
- The ring on the ground is as far as a spider feels, and also as far as it chases.
- Up to the third moult, **Hide** makes the caterpillar lie still. After it, the same button is **Horn**. It works only on a spider that is already close, stays out for a second, and then has to rest.
- Rain drums on the leaves, so the spiders feel nothing until it stops. It is the time to cross open ground.

Sixty simulated crawls for each kind of player, 25 December 2026:

| Player | Time | Hits | Caught |
| --- | --- | --- | --- |
| Careful | 71 s | 0 | 0 |
| Quick | 64 s | 0 | 0 |
| Slow hands | 65 s | 0 | 0 |
| Runs away and never uses the horn | 72 s | 0.6 | 1 |
| Raises the horn too early | 64 s | 2.4 | 30 |
| Takes no notice of the spiders | 59 s | 2.9 | 52 |

**The flight.** She lays five eggs, one to a plant, and only on the tallest Milk-parsley. A low one is refused with a reason. Nectar comes slowly when she sits still and quickly when she keeps her wings beating, so **Left** and **Right** in turn fill her up. Flying in the rain costs more strength.

A hundred simulated flights for each kind of player, 25 December 2026. The first settings were far too long (200 seconds for an average player), so the fen was made a little smaller, with more tall plants:

| Player | Lays all five | Time |
| --- | --- | --- |
| Catches most winds | 100% | 73 s |
| Catches half | 98% | 118 s |
| Catches half, and cannot tell tall plants from low | 97% | 155 s |
| Catches none, and beats her wings to drink | 86% | 147 s |
| Catches none, and sits still to drink | 76% | 171 s |
| Catches none, and waits on a flower while it rains | 92% | 148 s |
| Catches half, and never drinks | 48% | 74 s |
| Catches none, and never drinks | 9% | 66 s |

**Not certain:**

- No source we found says that stretch-spiders eat this caterpillar. They are common in damp places and [catch insects in a loose web](https://en.wikipedia.org/wiki/Tetragnatha_extensa). Hunting on foot by feeling for steps is the game's own idea.
- Rain hiding footsteps is the game's own idea too.
- How long the chrysalis can stay under water. [One article](https://www.discoverwildlife.com/animal-facts/insects-invertebrates/facts-about-swallowtail-butterfly/) says long periods, and a newspaper report about the floods of 2024 says short ones. The game says only "a spell".
- She lays on the flower head here, where she and her egg can be seen. In life the egg is stuck [under a leaf](https://www.ukbutterflies.co.uk/species.php?species=machaon). It is round and yellow, as in the game.
- The game lets her refuse a low plant. The sources say she prefers plants in the open, not that she never uses others.

## Weather, seasons, and wet levels

Later levels can follow the real UK season and weather for that species, the way this first clearing is a spring woodland. A Small Heath day on the hills wants bright upland light. A high-summer Cinnabar verge wants a warmer sky of its own.

Adult flight might pick up a little of that weather too. A windy day could add light gusts that nudge the butterfly as it flies, the way a breeze moves through a real meadow. Keep any gust gentle, so the flight stays lush and enjoyable. This is an idea to explore beside the pacing question below, and it should stay in that calm spirit.

Wet levels are a high-priority picture, and a very British one:

- A level in light rain, or in the quiet just after a summer downpour.
- Translucent raindrops clinging to plant stems.
- Golden hour after morning rain: heavy dew on the flowers, and butterflies glistening in the warm light like little jewels.

Build the drops and dew where the player can actually see them, on stems, petals, and wings. Keep the effect light enough that a phone still runs smoothly.

## More sound

Adam's note, 24 December 2026: the game probably needs more sound. That could be a gentle melodic soundtrack, more sound effects such as quiet background birdsong, or both.

**Birdsong** came first. Seven woodland birds, all real UK recordings free for any use ([where they came from](../public/sounds/birds/README.md)). `src/game/birds.ts` decides who sings and when, and `src/birdsong.ts` plays them.

- Spring has all six day birds. Summer thins to wren and chiffchaff, and only the robin sings through autumn and winter. A tawny owl calls on the first two nights of the year in the chrysalis.
- Each bird keeps one perch, so its song stays in one place as the camera turns.
- They fall silent as the wasp comes near and start again once it has gone. That keeps the hum clear, and the hush is a warning too.
- Since 25 December 2026 each place has its own birds. The moor has curlew, skylark, meadow pipit and cuckoo. The downs have skylark, yellowhammer and meadow pipit, with blackbird and song thrush joining in at dawn. The fen has reed and sedge warblers, reed bunting, cuckoo and Cetti's warbler. Only the birds of the level being played are fetched.
- A nightjar would suit a night level.
- The new recordings were chosen from pictures of their sound. Nobody has listened to them in the game yet.

**Rain** is made in code (`src/rainSound.ts`), and is set a little quieter than the birds.
- The mix has been measured but not yet judged by ear.

**Music** is still to do. The breeze, hum and effects are made in code in `src/audio.ts`. A few soft notes at big moments may suit the calm better than a constant loop. Any recording must allow use in a game that might one day be sold, and nothing may cover the wasp's hum.

## Night-flying moths

Alongside day-flying moths like the Cinnabar, explore a **night-flying UK moth** level.

- **Visual mood.** Dark, lush, and moody: limited visibility, with plants bathed in soft moonlight. The darker picture is also naturally friendly to mobile GPUs.
- **Gameplay.** The moon could help with navigation or guidance, echoing how real moths orient themselves by moonlight.

- **Two steps up in challenge.** Adam's idea, 24 December 2026, for a full game. First a day-flying moth that cannot feed: landing on flowers gives nothing back, so it is a race against the clock. Later a night-flying one: the same race, in the dark, finding the way by the moon. Each level adds one new thing to what the player already knows.
- **The Emperor moth covers the first step** ([see above](#the-emperor-moth-level)). The males fly by day and the females by night, so a female could one day be the second.
- **An Elephant Hawk-moth could be the second step,** or sit beside it. See [below](#later-elephant-hawk-moth-level).

This is an idea to explore beside the other later levels. Version 1 stays the spring woodland clearing.

## Later: Elephant Hawk-moth level

Adam's note, 24–25 December 2026. He has strong reference photographs of both the caterpillars and the adult moths, and finds them beautiful.

The caterpillar's defence is to pull its head in and swell its false eyespots, so that it looks like a small snake. That could be an alternative defensive verb to Hide: puff up and hold still until the hunter backs away. The [species list](species-list.md) already has this as “Puff up and bluff”.

The Swallowtail's horn in level four turned out to be a similar idea. Adam is happy for levels to share a mechanic when there are enough of them, as long as each one's new element comes from somewhere else. Here that could be the moonlit flight.

Host plants include Rosebay Willowherb and bedstraws. A stand of willowherb on rough ground would look unlike the woodland clearing or the moor.

The pink-and-olive adults feed at dusk, notably on honeysuckle, so this level could pair with [the night-flying moth notes](#night-flying-moths), or be that moonlit level itself.

This is parked beside the other later levels. Version 1 stays the spring woodland clearing.

## Later: Hummingbird Hawk-moth level

Adam's idea, 25 December 2026. The level mechanic is hover-to-feed, which adds a little challenge.

Unlike butterflies, which land to drink, the adult hovers in mid-air with its long proboscis in the flower. The player holds steady inside a small sweet spot in front of the flower while breezes nudge them. Hovering drains energy quickly, so it must feed often. The [species list](species-list.md) already has this as “Hover to feed”.

It is a day-flying summer migrant to the UK, so it suits a sunny garden or coastal level, a contrast with the dusk [Elephant Hawk-moth](#later-elephant-hawk-moth-level). Caterpillars feed on bedstraws. A Wall Brown could share that coastal setting. See [below](#the-wall-brown-level).

This is parked beside the other later levels. Version 1 stays the spring woodland clearing.

## The Wall Brown level

**Level five**, on sea cliffs. First playable on 25 December 2026. The grasses, tussocks, rocks, hawkweed, chrysalis and Stonechat got their Blender models the night after, and the sea and the wind their sounds (`src/seaSound.ts`): the sea is louder on the side where it lies, and further from the edge it fades into the air. The low scenery (thrift, straw and gorse) is still drawn in code.

**What it does in life**, and so in the game ([UK Butterflies](https://www.ukbutterflies.co.uk/species.php?species=megera), [Wildlife Gardening Forum](https://wlgf.org/wildlife/arthropods/insects/butterflies-and-moths/butterflies/browns/wall/), [Butterfly Conservation](https://butterfly-conservation.org/butterflies/wall), [Butterfly Conservation Yorkshire](https://www.yorkshirebutterflies.org.uk/yorkshire-species/wall)):

- The caterpillar moults only three times. It passes the winter in its third skin, about 13 mm long, and feeds whenever the weather is mild.
- By day it rests in a straight line along the grass.
- The chrysalis hangs head down from a pad of silk for about two weeks. The first butterflies fly in May and June.
- In cool weather a male basks on bare ground, paths and walls, and flies up at rivals and passing females. Two males spiral up together, and drop back a few seconds later.
- In hot weather he gives up basking, and flies "fast and low over the ground, seeking out females". This is the line that gave Adam the idea for the flight.
- He has a dark band of scent scales across each front wing. She has not.
- It has gone from much of inland Britain. One idea is that [warm autumns bring on an extra brood](https://www.butterfly-conservation.org/news-and-blog/has-warming-weather-wrong-footed-the-wall) that runs out of time before winter. It is not proven, so the game only says that nobody is quite sure why.

**The caterpillar's rule: a winter awake.** Every other caterpillar so far skips the winter.

1. **Autumn:** wide pools of sun drift over the cliff. The warmth bar only has to be noticed.
2. **Winter:** mild spells to eat in, then a warning as the sun goes in, then a frost. It must be curled up in a tussock by then. Each frost bites only once, so staying out for one is never the end.
3. **Spring:** the cold is over, and a bird is watching instead. Stopping beside grass hides it.

**The flight's rule: warmth beside energy.** Three rivals come one after another. Cold wings cannot keep up with them, so he has to bask on a sunny rock first, and each climb costs him some of the warmth. After the third the clouds clear, the bar goes away, and he flies faster and lower to find a female by the flash of her wings. After 18 seconds an arrow shows the way.

**What is the game's own idea, and not a fact:**

- Sheltering in a tussock. No source says where the caterpillar goes in a frost.
- The Stonechat. No source names a predator of this caterpillar. It is a fair guess: it lives [on the coast in winter](https://www.bto.org/understanding-birds/birdfacts/stonechat), drops on insects from a perch, and [feeds its chicks many caterpillars](https://link.springer.com/article/10.1007/s10336-007-0269-3).
- Needing to be warm to win. Butterflies do need warm muscles to fly well, but nobody was found to have tested it in rival Walls.
- It eats mostly at night in life, and by day in the game, where the sun is the point.

**How long it takes:** a make-believe player who does as the screen says is done in about 3½ minutes, with about 2 for the caterpillar. One who takes no notice of the frosts is usually caught by the third.

**Still to do:** the numbers, once Adam has played it.

## Later: adult stage — flight energy and finding the host plant

Adam's idea, 24 December 2026. Parked for Version 2 and later, beside adult flight. Keep Version 1 small and finishable.

The adult butterfly stage has an energy meter that depletes while the insect is flying. The level goal is to locate the one ideal host plant for egg laying. For the Orange-tip, that is Cuckooflower or garlic mustard.

Flight mechanics stay simple and phone-friendly. Alternating left and right taps could flap the wings. Wind currents and gusts could help, or push the butterfly off course, in the same gentle spirit as the weather notes above.

Energy depletes as the player searches. Landing on a nectar flower to feed refills the meter. That gives a natural rest beat, and a reason to explore the flowers.

For species that do not feed as adults, the field notes explain that they have no functional feeding mouthparts and live on energy stored as a caterpillar. Those levels become a gentle race against the clock, with no refills.

Among UK species, adults that cannot feed are moths: Emperor moth, Oak Eggar, Vapourer, and Ghost moth, for example. That variant pairs naturally with the night-flying moth level above. UK butterflies all feed as adults, though some, such as Purple Emperor and Speckled Wood, take honeydew, sap, or rotting fruit rather than nectar. That is possible flavour for later levels.

## The camera and the Field Journal

Adam's idea, from the playtest review on 24 December 2026. Built on 25 December 2026.

Every player's photos are their own, rather than the same butterfly on the same final flower. Each species has room for two: one as a caterpillar and one as an adult, taken at any moment the player chooses. In a full game of 25 to 50 levels, the journal becomes the collection. It joins two outside pitches that Adam felt duplicated each other: a field-postcard ending, in the spirit of New Pokémon Snap or Alba, and a self-filling journal, in the spirit of the Animal Crossing museum.

- **The moment freezes.** The camera button stops everything. The player drags to look round the animal, moves closer, and presses the shutter. The square on the screen is exactly what the photo holds.
- **Keep It or Take Another.** Nothing goes into the journal unless the player says so, and it warns before replacing an earlier photo. A stray tap can never lose a good one.
- **A soft requirement.** One prompt a visit for each stage, in a calm moment, and only while that space is empty. A missed photo never fails anything.
- **The macro look is only in the photo.** Background blur and darker corners are worked out once, when the shutter is pressed (`src/lens.ts`), so play costs nothing extra. The scene is drawn for the photo as if for a headset. That sounds odd, but it reuses the shaders that play has already built. Without it the phone would stop to build them all again.
- **The journal is also the level menu.** One page for each species, with **Play** on it. There is no separate level screen to learn. Every finished level is open; nothing is locked.
- **Photos stay on the player's own device,** in the browser's database (`src/photos.ts`). Nothing is uploaded. Clearing the browser's data clears them, and an iPhone may do that itself if the game goes unopened for a while in Safari, so each photo can be saved to the device or shared, as a postcard with its name and date.
- **A book beside the other buttons opens it.** It was only on the menus at first, and in the Field Guide behind the **?**. Adam had not guessed that it was there. The book also glows after a photo is kept.

A possible extra: the first time the player touches a plant, the field-note card could show one of Adam's reference photos.

## Later: flight as a strength — longer wind-chain flights

From the same playtest review, 24 December 2026. First tried in [the Emperor Moth level](#the-emperor-moth-level).

Playtesters, including Adam, found flight the most fun part of the level. They sometimes landed by accident, or forgot to land and drink. Treat that as a strength. Later levels can have longer, more complex flights: catching a set number of air currents in succession to reach a distant destination or host plant. That adds variety and a sense of progression, without changing the calm first clearing.

If those wind-chain flights get hard, an assist mode can be revisited then. It is not needed yet.

## Far future: daily clearing as an endgame

Adam's idea, 24–25 December 2026.

The game already gives a fresh layout every play: if the address has no `seed`, `src/main.ts` uses `Date.now()`. A date-based daily seed therefore adds sharing, so that everyone plays the same clearing that day. The earlier playtest note called a daily seed a cheap maybe for that sharing.

If the game ever reaches a full species collection, the daily could be a large, challenging, rewarding level. That would give replay value to players who have already collected every species. It is a natural home for the longer wind-chain flights above.

Species could rotate from those the player has already finished, or follow what is on the wing in the UK at that time of year.

This is far future. Version 1 stays a fresh clearing each play.

## To revisit: how safe is a half-hidden caterpillar?

From the playtest review of 24 December 2026. The message is fixed. The odds are not decided.

Only the head has to be under a fern or leaf for Hide to work. A grown caterpillar could stop at the rim with its whole body in the open and still be told “Well hidden!”. Since 25 December 2026 a small leaf on the Hide button fills as more of the body goes under, and the words match it (`src/game/cover.ts`). Below `WELL_COVERED` they say “partly covered”.

The rules themselves have not changed: 400 identical games played out the same before and after. Adam's intended design is that hiding while partly covered gives a chance of not being spotted, not a guarantee. Now that the player can see how covered they are, that could be fair. Try it with real players before deciding.

## Small notes from the 24 December 2026 playtest

The first two are done. The rest are parked beside the later ideas above.

- **Left and Right in flight.** Raised by 20 px on 25 December 2026, clear of Android's gesture bar. Not yet tried on a phone.
- **Vibration.** Added on 25 December 2026 for a bite, a noticed wasp, a wind catch and an egg laid (`src/vibration.ts`). Adam felt nothing on his phone, even after the buzzes were made two to three times longer and the phone was taken off silent. The likely reason is that [Android counts any vibration of up to a second](https://raw.githubusercontent.com/aosp-mirror/platform_frameworks_base/master/core/java/android/os/VibrationEffect.java) as touch feedback, and drops it if that is turned off for the whole phone. The setting in the Field Guide is now Off, On or **Strong**. Strong starts a longer vibration and cuts it short. It has to be chosen, because it goes round a choice the player made for their phone. **Settled on 25 December 2026:** touch vibration was indeed off on Adam's phone, and with it on Adam feels the buzzes. The Field Guide now says to check that setting. Whether Strong alone gets round it is still not known. iPhones do not offer it to web pages, so the switch is not shown there.
- **Daily seed.** The same layout for everyone each day is a cheap maybe, since the layouts are already seeded. A later endgame use is in [Far future: daily clearing as an endgame](#far-future-daily-clearing-as-an-endgame).
- **Assist mode.** Not needed yet. Revisit if the longer wind-chain flights get hard.
- **Buttercups from a distance.** They look good close up, but should be checked from the overhead View and from far away.

## Open question: should later levels get harder?

This is not decided.

One direction is a gentle rise in difficulty: a wider patrol, less shelter, a predator that commits faster.

The other is to stay calming, lush, and meditative. The satisfaction is finishing the life cycle and collecting every species, not surviving a tougher challenge.

Adam's thinking on 24 December 2026 leans towards a slight, gradual rise. A full game might have 25 to 50 levels, which need enough variety to justify the number. The moth levels above are his example: the challenge comes from a new rule or setting, not only from a harsher predator. This is for if there is ever time to make the full game.

How many levels a full game should have is a separate open question, [below](#open-question-how-many-levels).

Whichever way it goes, Version 1 should remain a fair, readable first clearing. Do not ramp this level while the question is open.

**How long should a level be?** On 25 December 2026 Adam noticed that every level is being built to last about two minutes. Adam is happy for that to vary a little, with some levels playing longer for an extra challenge. Simulated players, for a start (crawl and flight added together, without the months in the chrysalis):

| Level | Catches most winds | Catches half |
| --- | --- | --- |
| 3, Marbled White | 2 min 25 s | 3 min 7 s |
| 4, Swallowtail | 2 min 24 s | 3 min 2 s |

**Decided the same evening:** there is no fixed rule. Judge each level's length when it is planned. Adam's two leanings are that later levels could take a little longer as the difficulty rises, and that a level whose challenge comes from a new way to play may still be best at about three minutes.

A long level should be longer because more happens in it, such as more nights, a second place or a migration, and not because the same thing is farther apart. It would need a resting point part of the way through, so that one mistake does not cost it all.

## Open question: how many levels

This is not decided. Adam's thinking, 24–25 December 2026.

Adding moths lifts the possible count well beyond the roughly 60 UK butterflies: 58 resident species plus 2 regular migrants. The more moth levels there are, the more the game becomes a butterfly and moth game, and a butterfly count alone no longer sets the size of the collection.

Adam has been thinking of a full game around 50 levels, with possibly another 50 in a later update. Earlier notes spoke of 25 to 50. For a calm mobile game, 50 is already generous: many launch with 20 to 40.

One shape to consider is a curated launch set across varied habitats, then themed packs later, such as “Night moths” or “Upland browns”.

If there is ever time for the full game, finish Version 1 first. Then build two contrasting levels, for example Small Heath and Cinnabar, to prove that the code can be reused, and to measure the time each species takes, before committing to a number. Reuse a base model for each butterfly family, with new wing patterns, and share host plants and predators. Phones load one level at a time, so the size budget is per level.

This is still open, to talk through later. Version 1 stays the spring woodland clearing.

## Keep the brain separate from the body

`src/game/simulation.ts` is the brain. It holds movement, eating, growth, shelter, and pupation. The flight has its own brain in `src/game/flight.ts`. The predator has its own file beside it, `src/game/wasp.ts`: it reports what happened, and the simulation decides what that costs. Neither may import Three.js or touch the page.

The body is the rendering: `src/caterpillar.ts`, `src/flora.ts`, `src/wasp.ts`, `src/world.ts`, and the HUD. They read the simulation and draw it. They do not decide whether a bite landed or whether the wasp hit.

Keep that split. New species and levels should arrive as data plus, where needed, a new mesh. The automated tests in `src/game/simulation.test.ts` can then play whole runs quickly, with no graphics card and no browser. If a rule changes, add or update a test there.

## Play-feel decisions already made

These three fixes are easy to undo by accident. The tests cover them.

**Pupation starts at the trunk, then climbs in one curve.** The old trigger radius was 1.5, so the larva rose while still well away from the stem and looked as if it were floating. The trigger is now body-to-bark contact plus `PUPATION_TRIGGER_SLACK` (0.25), about 0.70 for the Orange-tip. For a while it then walked round to one fixed side and turned straight up. Adam's screenshots from 24 December 2026 showed the body creased in two at that corner. Now it goes up whichever side it reached, along a curve with no corner, with its belly to the bark (`src/game/climb.ts`). The body also bridges the bend (`alongBody` in `src/caterpillar.ts`). The chrysalis, the camera and the butterfly all take their side from `pupationStem.side`. The one side it avoids is where the twig grows.

**Hide pauses a bite.** Holding Hide used to set `munchProgress` back to 0 inside `updateFeeding`. A short defensive duck now freezes the current bite. Progress continues when Hide is released, as long as the caterpillar is still on that plant. Walking off the plant still cancels the bite. The goal line shows “Bite paused…” while this is happening.

**The caterpillar and the chrysalis do not share a frame.** The climb ends at `PUPATION_CLIMB_END` (0.38). The caterpillar then draws itself in and spins its girdle until `PUPATION_CHRYSALIS` (0.71), when it hides and the chrysalis appears. `isLarvaVisible` and `isChrysalisVisible` are the checks both meshes use. An early version showed both for about a third of a second. The chrysalis starts out about as big as the caterpillar, and where it was, so the change does not jump.

**The first bite meets a low pod.** Cuckooflower and garlic mustard keep their tall recognising flowers, and add three bowed fruiting stems whose pods sit near hatchling mouth height. While munching, the front segments lift toward the active pod, the jaws close, and that stem recoils. Host feeding radius is `HOST_FEED_RADIUS` (0.95), down from 1.2, so the bite starts inside a short lean rather than a body-length stretch. Hide still pauses the bite and eases out of the pose; walking away cancels both at once.

**Full screen comes with the first tap.** Browsers only allow it from a tap, so Begin and Try the Butterfly Flight ask for it on a phone (`src/fullscreen.ts`). It asks once a visit, so leaving full screen is respected, and turning it off in the Field Guide is remembered. iPhones do not offer it to web pages. There the Field Guide explains Add to Home Screen, which opens the game with no address bar. The icon is drawn in `art/orange-tip/app-icon.svg`.

**A first-time player is never left guessing.** From the review of 25 December 2026, where each problem had to be reproduced before it was fixed.

- View answers to the touch, not the click. Browsers send no click for a second finger while the first is on the stick, so View seemed broken just when it was needed.
- On a sideways phone the cards use the width, so their buttons are always on screen.
- A faint stick rests at the bottom left until it is first used. “Push the stick” used to ask for something that was not there.
- The goal line says when a plant has been eaten. The Field Guide lists the controls.
- A hatchling that goes 14 seconds without food is shown the View button, once a visit.
- A failed model download is tried once more. If the game's own script never arrives, the loading screen says so and offers another try (`index.html`).

**Messages stay off the middle of the view.** In portrait the status line lifts above the Hide button. It used to do the same on a phone held sideways, but Adam found on 24 December 2026 that the messages then sat in the centre and hid the view, more so with a browser address bar taking height. Sideways, field notes now fill the gap in the top row and the status line sits at the bottom beside the buttons. Phones under 700 px wide have no such gap, so there the notes go under the goal on the left.

**The camera swings beside the caterpillar at the woodland edge.** The camera has to stay inside the clearing. It used to do that by sliding in towards the caterpillar, which ended almost directly overhead and could not be undone while the player held that direction. It now keeps its distance and swings round to the side. See `swingInsideEdge` in `src/followCamera.ts`. The view from above is something the player asks for.

**Butterflies download after the title.** The two adults are the largest models, and nothing flies until the second half. They are marked `later` in the manifest and fetched once the title is up. Tapping **Butterfly Flight** before they arrive waits for them, for up to 15 seconds, then flies with the plain ones.

**Loading never leaves an empty page.** `index.html` holds a loading screen that stays until the first frame is drawn. If nothing at all arrives for 15 seconds, the unfinished models fall back to the built-in ones. A slow connection that keeps moving is left alone, including models still waiting their turn. The ground stays plain green until its texture arrives.

**The wasp hunts like a wasp.** It replaced the robin in December 2026, following [the predator research](predator-research.md).

- It flies at flower height from plant to plant, pausing to search each one. It favours nibbled plants, because real wasps learn to.
- The warning is a closing, side-to-side hover with a rising hum, 2.65 seconds long. That length is a fairness choice carried over from the robin.
- Cover plus Hide ends a hunt. Holding still beside a host plant's pods roughly halves the chance of being noticed, and does nothing once the hunt has begun.
- Its pressure was tuned against the robin over 400 simulated games: about 2.0 hunts a minute against 2.3, and 1.0 hits against 1.1 for a player who never hides. Players who linger are hunted less than before. Compare again after changing anything in `COMMON_WASP`.
- When it wins, it drifts off. Nothing gruesome is shown.

## Messages over the view, and messages at the edge

In a playtest in December 2026, Adam and another player both looked past the messages at the top of the screen. The other player then did not know why the caterpillar would not eat the buttercups. Earlier, Adam had also found that messages blocked the view. So the rule is a balance:

- **Over the view, near the animal: only what matters at that moment.** These are the words that open a crawl or a flight, and the reason a plant is turned down. They are see-through like the buttons, take a few words with the right plant picked out in yellow, and go by themselves (6.5 seconds for an opening, 3 for a plant).
- **At the top: facts and progress**, such as what a moult means. Nobody has to read them to go on.
- **One message at a time**, in one place or the other. A warning still goes first.
- **They never lie over the animal.** They sit just above it. With the phone on its side the wings of a butterfly fill the top half, so there the caption goes under them.
- **The world says it too.** At the wrong plant the caterpillar stops and shakes its head, with a low "uh-uh" and a small buzz, and the nearest right plant sways. After three explanations in one life the words stop, and the head shake goes on.
- **None of this happens while something is hunting it.** Then the danger matters more.

Still open: whether other urgent moments (freeze, let go to land) should move to the same place. First see how a newcomer gets on with these.

## Arriving, and what an upload does

From Adam's playtest of 25 December 2026. Just after an upload, the game twice came up as a moving picture with no buttons. It was also slower to start.

- **The page is whole or not there at all.** A page without its style file looks exactly like that, and an upload removes the old one at once. The styles are now written into `index.html` when the game is built (`vite.config.ts`).
- **A page that asks for a script that has gone** fetches itself afresh, once, and only then shows the message and **Try again**.
- **Files stay on the player's device until they change.** GitHub Pages marks every file as new with each upload, so phones fetched all of them again, about 5 MB. `src/assets/files.ts` keeps them under a code made from their contents. In a test on a slowed-down computer, the first start after an upload went from about 3.7 to 1.7 seconds. A first visit ever is no faster.

## Watchlist

Things to look at again as the clearing and the art grow. None of these are bugs to fix before the next art pass.

- **The wasp's hum.** Adam found it loud enough but slightly unpleasant up close, so it is now softer near the ear. That change has not been judged by ear yet.
- **The faster energy drain needs a play.** Check that running out feels fair for someone still learning to catch the wind.
- **Length of the level.** On target. The aim is 2 to 5 minutes for both halves together. By 24 December 2026, after several runs and with the controls familiar, Adam's full playthroughs took 2 to 3 minutes. He could rush, but finds it more rewarding to do it properly, hiding and staying stealthy. Keep that: do not add anything that makes hurrying the best way to play.
- **Spring or early summer.** Wasp workers appear in late May or June, near the end of the Orange-tip larva's season. The clearing still calls itself spring.
- **The smoother climb needs watching on a phone.** Adam found the first one blocky. See the pupation note above.
- **The sounds of the seasons have not been judged by ear.** Adam has watched the scene on the live site and likes how the slower nights look.
- **Finding the stem.** In the same playtest, on a phone, the stem was found in about 1 of the 4 runs that reached the final instar. The view from above and its marker are the answer to that. In his first run with it, Adam found the stem.
- **Phone performance.** The live First Light build felt very smooth on Adam's phone. The view from above draws more at once and has not been tried on a phone yet. First Light adds local shadows on High and Ultra. Compare frame pacing during movement under a fern, biting a pod and dodging a threat on a real phone. Check first load on mobile data separately. Performance drops the shadow pass and dew, draws less distant detail and caps the pixel ratio at 1. Food and cover stay in place on all three settings.
