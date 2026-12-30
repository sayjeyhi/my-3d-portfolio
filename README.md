# My new 3D portfolio
>  Built with React, Three.js [Live Demo](https://sayjeyhi.com/)

The page is a small game: ride a bike through the real streets of Amsterdam, from
Singel to Central Station and the Dam, collect 12 tulips and visit the four shops with my projects,
talks, books and contact details.

| Key | Action |
| --- | --- |
| W A S D or arrows | Ride and steer |
| Scroll | Walk, or roll the bike |
| Space | Brake |
| B | Bell |
| C | Change the camera |
| N, or a click on the small map | Open the large map. A click there goes to that place |
| Enter | Open a shop |

`/?lightweight=true` shows the same content without 3D.

## Installation
You need to have bunjs installed, if you don't have it, install it [bun.sh](https://bun.sh)
Then run the following command to install the dependencies

```bash
bun i
```

## Development
You can run the following command to start the development server
```bash
bun dev
```

## License
[MIT](https://choosealicense.com/licenses/mit/)

The people on the street are avatars of the [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox), MIT licence, Copyright (c) Microsoft Corporation. `node scripts/bake-people.mjs <folder>` makes the files in `public/models/people` from the original FBX and TGA files. Run `npm i --no-save meshoptimizer` once before it.

The voices of the people in `public/audio/talks` are made with [ElevenLabs](https://elevenlabs.io). The words and the voice of each person are in `src/components/3D/city/talks.js`, and the answers of the visitor in `replies.js` next to it. After a change, delete the old files in `en`, `nl`, `fa` (Persian) and `phone` and run `ELEVENLABS_API_KEY=... node scripts/make-voices.mjs`, which makes the files that do not exist.


## Tests

- `npm test` checks the rules of the ride and the camera on the street plan.
- `npm run test:browser` plays a build in Chromium. Run `npx playwright install chromium` once before it. `GPU=1` draws the pictures with the graphics card, and `SHOTS=folder` then saves them.
- `npm run check-size` checks the size of the files in `dist` after a build.
- `npm run check-transfer -- <url>` measures the first load of a public site. The limit is 12.5 MB, and scripts and styles must be compressed.

The sound of the trams, `public/audio/tram.mp3`, is a loop of 11.5 seconds from [this recording](https://www.youtube.com/watch?v=uxwJbuJ9_1g).

The streets, the water and the shops come from [OpenStreetMap](https://www.openstreetmap.org/copyright), © OpenStreetMap contributors, ODbL. The famous buildings and the shapes of the blocks come from [3DBAG](https://3dbag.nl/en/copyright) by 3D geoinformation research group and 3DGI, CC BY 4.0, simplified. `node scripts/bake-city.mjs <folder>` makes `public/city/amsterdam.dat` from them. It downloads the data one time and keeps it in the folder. `node scripts/bake-around.mjs <folder>` makes `public/city/around.dat` in the same way: the real city around the ride, which the flight from space shows.

The businesses on Damrak and Dam square have their real names and addresses from OpenStreetMap. Their logos come from [Wikimedia Commons](https://commons.wikimedia.org), and the letters of the other signs from Google Fonts. The names and the logos are trademarks of their owners, and this site has no connection with them. `node scripts/bake-shops.mjs <folder>` makes `public/city/shops.webp` and `public/city/shops.json`. Run it after each run of `bake-city.mjs`, and with an empty folder to get new businesses. `scripts/shop-styles.mjs` has the colours of the signs.

The picture that shows while the ride loads, `src/assets/globe.webp`, is the first view of the ride. After a change of the city or the globe, run `npm run dev` and then `node scripts/globe-picture.mjs` to take it again.
