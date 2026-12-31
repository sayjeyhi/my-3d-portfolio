// Makes the voice files that do not exist yet: ELEVENLABS_API_KEY=... node scripts/make-voices.mjs
// It needs ffmpeg, and an ElevenLabs plan that can use the voices of the library.
// JAFAR_VOICE_ID=... gives the lines of Jafar in the office (`visit/jafar-*`) another voice, for example a clone of yours.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { allFiles } from '../src/components/3D/city/talks.js'
import { JAFAR_VOICE } from '../src/components/3D/visit/talk.js'

const FOLDER = 'public/audio/talks'
/** Loudness of every file in dB. */
const LEVEL = -19
/** How many voices speak at the same time. ElevenLabs cannot add one voice of the library twice at once. */
const AT_ONCE = 3

const key = process.env.ELEVENLABS_API_KEY?.trim()
if (!key) throw new Error('Set ELEVENLABS_API_KEY')

const jafarVoice = process.env.JAFAR_VOICE_ID?.trim()
const files = allFiles().map(file =>
  jafarVoice && file.voice === JAFAR_VOICE && file.id.startsWith('visit/jafar-')
    ? { ...file, voice: jafarVoice }
    : file
)
const unused = readdirSync(FOLDER, { recursive: true }).filter(
  file => file.endsWith('.mp3') && !files.some(({ id }) => `${id}.mp3` === file)
)
if (unused.length)
  console.log(`No line uses these files, so you can delete them: ${unused.join(' ')}`)

for (const { id } of files) mkdirSync(join(FOLDER, dirname(id)), { recursive: true })
const folder = mkdtempSync(join(tmpdir(), 'voices-'))
const jobs = files.filter(({ id }) => !existsSync(join(FOLDER, `${id}.mp3`)))
const voices = [...new Set(jobs.map(({ voice }) => voice))]
let made = 0
try {
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      while (voices.length) {
        const voice = voices.shift()
        for (const job of jobs) if (job.voice === voice) await make(job)
      }
    })
  )
} finally {
  console.log(`${made} of ${jobs.length} new files`)
  rmSync(folder, { recursive: true, force: true })
}

async function make({ id, voice, language, text, isPhone }) {
  const answer = await speak(voice, { text, language_code: language })
  const source = join(folder, `${id.replace('/', '-')}.mp3`)
  writeFileSync(source, Buffer.from(await answer.arrayBuffer()))
  level(source, join(FOLDER, `${id}.mp3`), isPhone)
  made++
}

async function speak(voice, body) {
  for (let i = 0; ; i++) {
    const answer = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`,
      {
        method: 'POST',
        headers: { 'xi-api-key': key, 'content-type': 'application/json' },
        body: JSON.stringify({
          ...body,
          model_id: 'eleven_v4',
          voice_settings: { stability: 0.5 }
        })
      }
    )
    if (answer.ok) return answer
    if (![409, 429].includes(answer.status) || i === 5) {
      voices.length = 0
      throw new Error(`${voice}: ${answer.status} ${await answer.text()}`)
    }
    await wait(2000 * (i + 1))
  }
}

/**
 * Cuts the silence at both ends, but not the soft first sound, and gives all files the same loudness. A phone line has
 * no low and no high tones. Its file repeats, so it ends with a pause.
 */
function level(source, target, isPhone) {
  const cut =
    'silenceremove=start_periods=1:start_threshold=-60dB:start_silence=0.08,areverse,' +
    'silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.12,areverse' +
    (isPhone ? ',highpass=f=300,lowpass=f=3400' : '')
  const run = (...options) =>
    execFileSync('sh', ['-c', 'exec ffmpeg -hide_banner -y "$@" 2>&1', 'sh', ...options], {
      encoding: 'utf8'
    })
  const report = run('-i', source, '-af', `${cut},volumedetect`, '-f', 'null', '-')
  const gain = LEVEL - Number(report.match(/mean_volume: ([-\d.]+)/)[1])
  const filter = `${cut},volume=${gain}dB,alimiter=limit=0.89:level=false${
    isPhone ? ',apad=pad_dur=2' : ''
  }`
  run('-i', source, '-af', filter, '-ac', '1', '-b:a', '48k', '-map_metadata', '-1', target)
}
