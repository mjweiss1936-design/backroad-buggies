# Backroad Buggies: decisions

Decided by the user on 2026-12-29:

- Realistic-looking cars that are forgiving to drive. Pure racing: no pickups or weapons.
- Buggies and trucks with springy suspension. A pink one must be possible.
- One trip around the mountain, about two and a half minutes. No laps: three took too long for the kids. Up to 8 real players.
- Trouble in every valley, so there is always something coming: an oil slick, a fallen tree you go off road for, a forest fire to weave through, a rockfall, a canyon to jump, a burning truck, a building site to go around or straight through. Cones there cost speed. `maps.js` sets where and what.
- A little mist that drifts low along the horizon.
- Off road is allowed, but some ranges can only be crossed on the road, so racers come together.
- Physics run on each phone; only positions and small events are sent.
- Real crashes with crumpling panels. Cars can be ripped to shreds at high speed. A damaged car is swapped for a new one after 5 seconds, sooner for little kids.
- The whole car can fly apart in random pieces: side panels, lost wheels, a smoking engine.
- Brakes are very strong (100 km/h to nothing in about 27 m) and leave the steering free, so a crash can be avoided. Brake lights warn whoever is behind.
- Each player picks their own driving help, and everybody can see it.
- The road should be a little bumpy (asked for after the first drive). `maps.js` sets how much.
- TV is optional. Camera behind the car only.
- A single player test mode for graphics and feel.
- Cars look rugged and used, in every colour, pink too: dust, chipped paint, bolts, bars, winches, race numbers. Never showroom clean.
- Water, road and rock should look real, but never at the cost of speed or smoothness.
- Other people's cars must move smoothly. Showing them slightly late is fine. Cars can crash into each other.

Decided on 2026-12-30:

- Four more maps, among them a city and winter. Forks in the road on each, so that even young drivers have to choose. Two passes through some mountains, one choppier than the other.
- Solo races can have 3 bots. They take a little driver into account in how they drive and how often they crash in flames, but a little driver still has to steer around them.
- Fog banks to drive through, with little to see for a moment.
- Only two driver modes, big and little; the middle one is gone. A little driver no longer goes around obstacles by itself: arrows show the way and the thumb has to follow.

My own calls, open to change:

- Small dents stay on the car and cost a little speed. Only a wreck brings a new car.
- The other maps are a desert and a volcano island. In a room anybody can change the map between races.
- Both ways at a fork take about the same time; the choppy one is a little faster if driven well.
- A little driver who does not follow the arrows slows down and bumps into the obstacle, and has to steer out.
- Bots drive for real, with the same cars and physics. They catch up a little when far behind.
- New car after 5 s (big driver), 2 s (little driver). Little drivers start at the front.
- Solo races are against a ghost of your best run.
- The canyon needs about 75 km/h. Fall in and a new car waits on the far side 3 s later. Little drivers get full gas and always make it.
- Going around the building site and going through it take about the same time. Knocked cones stand up again after 13 s.
- Fire hurts a car little by little. The results show everybody's longest jump.
- Every crash carries a random number, so no two wrecks match but all phones show the same pieces.
- Parts hang loose and flap before they blow off. The engine goes from steam to black smoke to fire.
- A lost wheel means a new car, but until it comes the car can limp along on what is left.
- The driver never gets hurt or thrown out.
- Cars far from you are shown about a tenth of a second late; close ones are predicted, so crashes feel right.
- Water and puddles reflect a small map of the land instead of drawing the world twice.

Not done yet: tested on a real iPhone, played by the family, music.
