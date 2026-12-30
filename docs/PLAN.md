# Backroad Buggies: decisions

Decided by the user on 2026-12-29:

- Realistic-looking cars that are forgiving to drive. Pure racing: no pickups or weapons.
- Buggies and trucks with springy suspension. A pink one must be possible.
- A long loop, three laps, up to 8 real players, no computer cars.
- Off road is allowed, but some ranges can only be crossed on the road, so racers come together.
- Physics run on each phone; only positions and small events are sent.
- Real crashes with crumpling panels. Cars can be ripped to shreds at high speed. A damaged car is swapped for a new one after 5 seconds, sooner for little kids.
- The whole car can fly apart in random pieces: side panels, lost wheels, a smoking engine.
- Brakes are very strong (100 km/h to nothing in about 27 m) and leave the steering free, so a crash can be avoided. Brake lights warn whoever is behind.
- Each player picks their own driving help, and everybody can see it.
- The road should be a little bumpy (asked for after the first drive). `ROUGH` in `world.js` sets how much.
- TV is optional. Camera behind the car only. Autumn mountains.
- A single player test mode for graphics and feel.
- Cars look rugged and used, in every colour, pink too: dust, chipped paint, bolts, bars, winches, race numbers. Never showroom clean.
- Water, road and rock should look real, but never at the cost of speed or smoothness.
- Other people's cars must move smoothly. Showing them slightly late is fine. Cars can crash into each other.

My own calls, open to change:

- Small dents stay on the car and cost a little speed. Only a wreck brings a new car.
- New car after 5 s (no help), 4 s (some help), 2 s (little driver). Little drivers start at the front.
- Solo races are against a ghost of your best lap.
- Every crash carries a random number, so no two wrecks match but all phones show the same pieces.
- Parts hang loose and flap before they blow off. The engine goes from steam to black smoke to fire.
- A lost wheel means a new car, but until it comes the car can limp along on what is left.
- The driver never gets hurt or thrown out.
- Cars far from you are shown about a tenth of a second late; close ones are predicted, so crashes feel right.
- Water and puddles reflect a small map of the land instead of drawing the world twice.

Not done yet: tested on a real iPhone, played by the family, music.
