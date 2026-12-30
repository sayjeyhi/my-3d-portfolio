// Makes the sounds of the traffic: ELEVENLABS_API_KEY=... node scripts/make-traffic.mjs
// It needs ffmpeg. Each file is a loop. The start of the loop comes once more after its end, see `loadLoop` in sound.js.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const key = process.env.ELEVENLABS_API_KEY?.trim()
if (!key) throw new Error('Set ELEVENLABS_API_KEY')

/** Seconds of the recording, of the soft change from its end to its start, and of the start that comes once more. */
const [SECONDS, FADE, MORE] = [20, 2, 0.5]
const SOUNDS = {
  traffic:
    'Distant city traffic ambience in a European city centre, soft steady rumble of many cars and tyres on asphalt, calm daytime, field recording, no horns, no sirens, no voices, no music',
  car: 'Inside a constant drive, close steady tyre roll and soft engine hum of one modern car on a paved city street, the car never passes by, same volume all the time, field recording, no horn, no voices, no music'
}

const folder = mkdtempSync(join(tmpdir(), 'traffic-'))
try {
  await Promise.all(
    Object.entries(SOUNDS).map(async ([name, text]) => {
      const answer = await fetch('https://api.elevenlabs.io/v1/sound-generation', {
        method: 'POST',
        headers: { 'xi-api-key': key, 'content-type': 'application/json' },
        body: JSON.stringify({
          ...{ text, duration_seconds: SECONDS, prompt_influence: 0.6 },
          ...{ model_id: 'eleven_text_to_sound_v2', loop: true }
        })
      })
      if (!answer.ok) throw new Error(`${name}: ${answer.status} ${await answer.text()}`)
      const source = join(folder, `${name}.mp3`)
      const loop = join(folder, `${name}.wav`)
      writeFileSync(source, Buffer.from(await answer.arrayBuffer()))
      const run = (...options) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...options])
      const mix =
        `[0]atrim=${FADE}:${
          SECONDS - 0.2
        },asetpts=N/SR/TB[a];[0]atrim=0:${FADE},asetpts=N/SR/TB[b];` +
        `[a][b]acrossfade=d=${FADE}:c1=qsin:c2=qsin,asplit[c][d];[d]atrim=0:${MORE}[e];[c][e]concat=v=0:a=1,` +
        'dynaudnorm=f=500:g=15:m=6,loudnorm=I=-22:TP=-3'
      run('-i', source, '-filter_complex', mix, '-ac', '1', '-ar', '44100', loop)
      run('-i', loop, '-b:a', '64k', '-map_metadata', '-1', `public/audio/${name}.mp3`)
    })
  )
} finally {
  rmSync(folder, { recursive: true, force: true })
}
