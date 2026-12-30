# Real Amsterdam design

Status: approved in chat on 2026-12-29.

## Intent

The ride goes through the real centre of Amsterdam at its true size. One metre in the city is one metre in the ride. The shops, the people and the game of the old streets stay.

## The part of the city

A turned rectangle of about 610 by 840 metres, with Central Station at the top and the Dam at the bottom. It holds Singel, Damrak, Nieuwendijk with the office just north of the Dam, Nieuwezijds Voorburgwal, Warmoesstraat and the streets around the Oude Kerk. Fences close the streets around it, and the bike turns around there.

## Data

- [3DBAG](https://3dbag.nl) gives the ground shapes of all buildings, and the walls and roofs of the famous ones, CC BY 4.0.
- [OpenStreetMap](https://www.openstreetmap.org) gives streets, water, bridges, tram lines, trees and shops, ODbL.
- `scripts/bake-city.mjs` joins both in `public/city/amsterdam.dat` (0.9 MB). The large map shows the credits.

## How it works

- **Coordinates.** The front of the office is at 0, 0 and looks to +z. A small square, which is not in the real city, lies in front of it. All places are in metres.
- **What is free.** The file has a grid that says where the ground is street, water, building or object. The bike, the people and the camera read it.
- **Ground.** One picture of the city says which stones each place has: asphalt, bricks, red bike lane or pavement.
- **Blocks.** `scripts/city-blocks.mjs` joins the measured buildings to blocks, fills the yards, and moves the walls up to 6 metres to the street. It keeps free space for the trams, the cars and the bike. So the streets are narrower than in the real city.
- **Houses.** The sides of the blocks have invented canal houses from `houses.js`, about 4600 in all. Far houses are simple shapes with the same colour and gable. The Beurs van Berlage and the Oude Kerk keep the measured shape.
- **Historical buildings.** `scripts/city-landmarks.mjs` models Central Station, the Royal Palace, the front of the Nieuwe Kerk, the National Monument, and the buildings around the Dam: the Bijenkorf, Krasnapolsky, Industria and the store at the corner of the Rokin. The outlines and most heights are measured. The fronts follow photos, with simple shapes for statues and ornaments. The open data has no towers for the station, so their height comes from photos. The bake writes the models into the city file, and `Landmarks.jsx` draws them. `STATION_SQUARE` and `VIEWS` in `city-plan.mjs` keep houses and trees away from the fronts.
- **Talks.** 72 groups stand in the streets, at least 22 metres from each other. When the visitor comes closer than 9 metres, somebody says hello, and the same person then asks a question with answers. Only after that the group goes on with its own talk.
- **People.** 44 walkers and 14 cyclists always live within 88 metres of the bike. A person who is too far away comes back at another place that the visitor does not see. A phone has 30 and 10. Nobody walks on the rails or in the middle of a wide street with cars.
- **Traffic.** 16 trams drive on the 4 real lines and wait for people. 45 cars drive on three closed rounds, which `scripts/city-cars.mjs` finds in the network of streets. A car waits for the bike, for people, for trams and for other cars. Before the ride no car comes to the door. About 260 cars are parked. About 350 boats lie at the quays, and 3 boats sail.
- **Changes to the real map.** The water and the square before Central Station are 55 metres shorter than in the real city. The bake moves all points in this band, and each building as a whole. Rows of trees, lamps and benches make the open squares smaller. The office is on Nieuwendijk, just north of the Dam.
- **Lanes.** A front with a wall less than 10 metres in front of it has no stairs.
- **Edge.** A row of simple houses closes the map on all sides, also across the canals. Only the river behind the station stays open. From the air this row is hidden, because it would be a line around the map.
- **From the air.** `scripts/bake-around.mjs` makes `public/city/around.dat` (0.2 MB) from OpenStreetMap: the real canals, the IJ, parks, streets and blocks up to about 1.8 km from the office. Only the flight from space shows it, in `FarCity.jsx`. Fields lie around it, and their edge is invented. After a change here, run `scripts/globe-picture.mjs` for a new loading picture.
- **Haze.** The haze takes at most half of the colour of a building, so far houses are not white shapes.
- **Border.** `scripts/city-border.mjs` finds the cheapest closed line around the rectangle, up to 40 metres outside of it. The line goes through houses and water where it can, so a fence crosses a street and never runs along it.
- **Maps.** Both maps show the city around the ride too. It gets less sharp there and fades out, and red dashes lie on the streets that are closed. The small map turns with the bike. It draws the shortest way to the closest shop that the visitor did not visit yet, with the name and the metres next to it. A click on it, or the N key, opens the large map. A click there moves the bike to the closest street.

## Not real

- The ground is flat, and only the bridges are higher.
- The fronts of the houses, the parked bikes and the lamps are invented. So are the names of the shops, but not on Damrak and Dam square, see `2026-12-30-real-shops-design.md`. Famous buildings have their real shape, but not their real windows and stones.
- Around the rectangle the streets, water and blocks are real, but the heights and roofs of the blocks are invented.
