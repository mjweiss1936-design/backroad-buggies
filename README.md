# Backroad Buggies

A 3D dirt road race for 1 to 8 phones. Buggies and trucks with springy suspension race once around one of five maps: autumn mountains, a city at sunset, a snowy winter, a desert and a volcano island. Every valley has trouble in it, such as oil, ice, a fallen tree, a fire, a rockfall, a canyon to jump or a burning truck. The road forks, so drivers choose their way, and thick fog banks hide it for a moment. Alone, you can race three computer drivers. Off road is allowed, but the road's pass is the only way through each mountain range. Crashes crumple panels and rip cars apart, and a wrecked car is replaced a few seconds later.

- `public/index.html`: the phone page. `public/tv.html`: an optional TV page that shows the race like a sports broadcast.
- Everything (land, trees, cars, sounds) is made in code. three.js comes from a CDN. There is no build step.

## How it fits together

| File in `public/js` | Job |
|---|---|
| `maps.js` | the five maps: road, forks, trouble, fog banks, colours, plants. Start here to change or add one |
| `world.js` | the land, road, streams, trees and rocks, as numbers. Every phone builds the same one |
| `look.js`, `land.js`, `wood.js`, `houses.js`, `trouble.js`, `fx.js`, `stage.js` | drawing it, and drawing less on slow phones |
| `water.js` | streams and ponds, wheel rings, and the cheap mirror that water and puddles share |
| `specs.js` | the four cars, paints, the two driver modes and panels |
| `car.js` | driving physics, crashes and driving help |
| `shapes.js`, `cars.js` | what cars look like (built from panels, tubes and bolts, with shading baked in and a simpler version for far away), dents, and parts flying off |
| `net.js` | connection, shared clock, and other people's cars |
| `bot.js` | computer drivers for solo races, gentler against a little driver |
| `run.js` | one race: progress, jumps, wrecks, camera |
| `main.js`, `tv.js`, `ui.js`, `test-drive.js`, `sound.js` | the pages |

Each phone computes only its own car and sends 38 bytes, 20 times a second. `server/worker.js` (Cloudflare) passes them on and never computes a car. In a crash the first phone to notice tells the other one the push it got.

## Testing

`python tools/dev_server.py`, then http://localhost:8780. It speaks the same protocol as `server/worker.js`; change both together.

- `/?m=city` opens a map: `autumn`, `city`, `winter`, `desert` or `volcano`. All the test pages take `m` too.
- `/?as=2` is a second pretend phone.
- On the phone page: `await import('/test/bots.js'); botRace(1)` runs a whole race of a little driver against three bots without drawing, `botRace(0)` a big driver.
- `/test/drive.html`: `await import('/test/tour.js')`, then `tour()` sends every car along every road of the map and `forks()` compares the times of the two ways.
- `/test/party.html` runs two phones and a TV in one race: `pump(); bots(); watch(); report()`, and `lag(80,35)` for slow internet. `ram('rear')`, `'head'`, `'side'` or `'swipe'` crashes the two cars and says what each phone felt.
- `/test/drive.html`: `await import('/test/brake.js'); stops()` says how far each car needs to stop, straight and while swerving.
- `/test/cars.html`: `await import('/test/carspeed.js'); await carSpeed()` times drawing four cars up close and far away, denting them and building them.
- `/test/smooth.html`: `test(net, options)` measures how smoothly another car moves on a bad connection.
- `/test/drive.html`: `await import('/test/jump.js'); jumps()` sends every car over every ramp at several speeds. `lap(car, help)` drives a lap without drawing and says how bumpy it was; `rough(roll, dip, fine)` tries other bumps. `/test/view.html`, `/test/cars.html` and `/test/map.html` are for looking. In `view.html`, `await import('/test/speed.js'); await speed()` gives the graphics card's time for five views: run it before and after any change to the graphics.
- `game.step(seconds)` runs the phone page by hand.
