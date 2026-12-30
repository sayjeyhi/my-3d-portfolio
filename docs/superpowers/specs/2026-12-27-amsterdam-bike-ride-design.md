# Amsterdam bike ride design

Status: approved in chat on 2026-12-27. The [real map](2026-12-29-real-amsterdam-design.md) replaces the invented streets of this design.

## Intent

The portfolio plays like the NYC bike game (https://bikenyc.netlify.app). Visitors remember it, and they still find the work and the contact details.

## What the visitor gets

1. **Load.** The globe turns. The camera dives once to the Netherlands, the canal and the window of the house, and stops at the desk. A Skip button ends the dive. With reduced motion, the visit starts in the office.
2. **Scroll.** The avatar stands up. The camera moves behind the shoulder, then to the eyes. The avatar walks, a hand opens the door, and the street appears. Scrolling back reverses this.
3. **Bike.** The avatar gets on a Dutch bike. The view is over the handlebars, with hands, a bell and a speed display.
4. **Ride.** W/A/S/D or the arrow keys steer. Scrolling also moves the bike forward. The bike cannot enter walls or canals.
5. **City.** A loop of 6 to 8 streets with brick canal houses, different gables, bridges, water, boats, trees, red bike lanes, parked bikes, a tram, shops, walkers and cyclists.
6. **Content.** Projects, talks and contact are places on the loop. The menu goes directly to each one.
7. **Look.** Photographed textures and sky, sun shadows and light haze. Quality drops automatically on slow computers. Phones keep the lightweight page.

## Decisions by the user

- The house stands on an Amsterdam canal, not in Assendelft.
- The camera never zooms out after the dive.

## Approaches

- **House on the canal (chosen).** The door opens directly to the ride. The home is no longer the real town.
- **House in Assendelft.** It needs a hidden cut or a long country road.

## Constraints

- Do not copy models, textures or code of the game. Its credits page says that everything not named there was made for the game, and no licence for reuse was found.
- Third-party assets come from their original authors under CC0 or CC BY, and the site credits them.
- The site stays a static Vite build.

## Not included

- The whole of Amsterdam, real map data, and 3D on phones.
