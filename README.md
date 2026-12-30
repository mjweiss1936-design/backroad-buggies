# Backroad Buggies

A 3D dirt road race for 1 to 8 phones. Buggies and trucks with springy suspension race once around a mountain, through six autumn valleys with trouble in each: oil, a fallen tree, a forest fire, a rockfall, a canyon to jump, a burning truck and a building site. Off road is allowed, but the road's pass is the only way through each mountain range. Crashes crumple panels and rip cars apart, and a wrecked car is replaced a few seconds later.

- `public/index.html`: the phone page. `public/tv.html`: an optional TV page that shows the race like a sports broadcast.
- Everything (land, trees, cars, sounds) is made in code. three.js comes from a CDN. There is no build step.

## How it fits together

| File in `public/js` | Job |
|---|---|
| `world.js` | the land, road, streams, trees and rocks, as numbers. Every phone builds the same one |
| `look.js`, `land.js`, `wood.js`, `trouble.js`, `fx.js`, `stage.js` | drawing it, and drawing less on slow phones |
| `water.js` | streams and ponds, wheel rings, and the cheap mirror that water and puddles share |
| `specs.js` | the four cars, paints, helper levels and panels |
| `car.js` | driving physics, crashes and driving help |
| `shapes.js`, `cars.js` | what cars look like (built from panels, tubes and bolts, with shading baked in and a simpler version for far away), dents, and parts flying off |
| `net.js` | connection, shared clock, and other people's cars |
| `run.js` | one race: progress, jumps, wrecks, camera |
| `main.js`, `tv.js`, `ui.js`, `test-drive.js`, `sound.js` | the pages |

Each phone computes only its own car and sends 38 bytes, 20 times a second. `server/worker.js` (Cloudflare) passes them on and never computes a car. In a crash the first phone to notice tells the other one the push it got.

## Testing

`python tools/dev_server.py`, then http://localhost:8780. It speaks the same protocol as `server/worker.js`; change both together.

- `/?as=2` is a second pretend phone.
- `/test/party.html` runs two phones and a TV in one race: `pump(); bots(); watch(); report()`, and `lag(80,35)` for slow internet. `ram('rear')`, `'head'`, `'side'` or `'swipe'` crashes the two cars and says what each phone felt.
- `/test/drive.html`: `await import('/test/brake.js'); stops()` says how far each car needs to stop, straight and while swerving.
- `/test/cars.html`: `await import('/test/carspeed.js'); await carSpeed()` times drawing four cars up close and far away, denting them and building them.
- `/test/smooth.html`: `test(net, options)` measures how smoothly another car moves on a bad connection.
- `/test/drive.html`: `await import('/test/jump.js'); jumps()` sends every car over every ramp at several speeds. `lap(car, help)` drives a lap without drawing and says how bumpy it was; `rough(roll, dip, fine)` tries other bumps. `/test/view.html`, `/test/cars.html` and `/test/map.html` are for looking. In `view.html`, `await import('/test/speed.js'); await speed()` gives the graphics card's time for five views: run it before and after any change to the graphics.
- `game.step(seconds)` runs the phone page by hand.
