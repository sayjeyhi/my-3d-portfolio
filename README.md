# My new 3D portfolio
>  Built with React, Three.js [Live Demo](https://sayjeyhi.com/)

The page is a small game: ride a bike through Amsterdam, collect 12 tulips and visit the three shops
with my projects, talks and contact details.

| Key | Action |
| --- | --- |
| W A S D or arrows | Ride and steer |
| Scroll | Walk, or roll the bike |
| Space | Brake |
| B | Bell |
| C | Change the camera |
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

The voices of the people in `public/audio/talks` are made with [ElevenLabs](https://elevenlabs.io). The words and the voice of each person are in `src/components/3D/city/talks.js`, and the answers of the visitor in `replies.js` next to it. After a change, delete the old files in `en` and `nl` and run `ELEVENLABS_API_KEY=... node scripts/make-voices.mjs`, which makes the files that do not exist.


## Tests

- `npm test` checks the rules of the ride and the camera on the street plan.
- `npm run test:browser` plays a build in Chromium. Run `npx playwright install chromium` once before it. `GPU=1` draws the pictures with the graphics card, and `SHOTS=folder` then saves them.
- `npm run check-size` checks the size of the files in `dist` after a build.
- `npm run check-transfer -- <url>` measures the first load of a public site. The limit is 12.5 MB, and scripts and styles must be compressed.
