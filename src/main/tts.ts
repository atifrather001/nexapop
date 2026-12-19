/* Nexapop - offline text-to-speech (sherpa-onnx + Piper voices) for languages Windows has no voice for */
import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

/** Voice folders shipped in resources/voices (see scripts/get-voices.mjs). */
const VOICES: Record<string, string> = {
  ar: "ar/ar_JO-kareem-medium.onnx",
  ur: "ur/ur_PK-fasih-medium.onnx",
};

/** Unload a voice after this long without use (each one holds ~100 MB of RAM). */
const IDLE_MS = 30 * 60 * 1000;

type Engine = { tts: Promise<any | null>; timer: NodeJS.Timeout | null };
const engines = new Map<string, Engine>();

/** Recently spoken words, so pressing play again is instant. */
const wavCache = new Map<string, Uint8Array>();
const WAV_CACHE_MAX = 100;
let sherpa: any | null | undefined;

function voicesDir(): string {
  return app.isPackaged ? path.join(process.resourcesPath, "voices") : path.join(app.getAppPath(), "voices");
}

function loadSherpa(): any | null {
  if (sherpa !== undefined) return sherpa;
  try {
    sherpa = require("sherpa-onnx-node");
  } catch (err) {
    console.error("[Nexapop] sherpa-onnx-node not available:", err);
    sherpa = null;
  }
  return sherpa;
}

/** Languages with a bundled offline voice on disk. */
export function offlineVoices(): string[] {
  return Object.keys(VOICES).filter((l) => fs.existsSync(path.join(voicesDir(), VOICES[l]!)));
}

function engineFor(lang: string): Promise<any | null> | null {
  const rel = VOICES[lang];
  if (!rel) return null;
  let e = engines.get(lang);
  if (!e) {
    const lib = loadSherpa();
    const dir = voicesDir();
    const model = path.join(dir, rel);
    if (!lib || !fs.existsSync(model)) return null;
    const config = {
      model: {
        vits: {
          model,
          tokens: path.join(path.dirname(model), "tokens.txt"),
          dataDir: path.join(dir, "espeak-ng-data"),
        },
        numThreads: 4,
        provider: "cpu",
        debug: false,
      },
      maxNumSentences: 1,
    };
    // Load the model off the main thread when this sherpa-onnx build supports it
    const tts: Promise<any | null> = (
      typeof lib.OfflineTts.createAsync === "function"
        ? lib.OfflineTts.createAsync(config)
        : Promise.resolve().then(() => new lib.OfflineTts(config))
    ).catch((err: unknown) => {
      console.error(`[Nexapop] could not load the ${lang} voice:`, err);
      engines.delete(lang);
      return null;
    });
    e = { tts, timer: null };
    engines.set(lang, e);
  }
  if (e.timer) clearTimeout(e.timer);
  e.timer = setTimeout(() => engines.delete(lang), IDLE_MS);
  return e.tts;
}

/** 16-bit PCM mono WAV from float samples. */
function toWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + samples.length * 2, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]!));
    buf.writeInt16LE(Math.round(s < 0 ? s * 0x8000 : s * 0x7fff), 44 + i * 2);
  }
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.length);
}

/** Speak text with the bundled voice; returns a WAV file, or null if there is no voice for it. */
export async function synthesize(text: string, lang: string): Promise<Uint8Array | null> {
  const t = text.trim().slice(0, 1000);
  if (!t) return null;
  const key = `${lang}|${t}`;
  const hit = wavCache.get(key);
  if (hit) return hit;
  const tts = await engineFor(lang);
  if (!tts) return null;
  // Electron forbids native "external" buffers: ask sherpa-onnx to copy the samples instead
  const req = { text: t, sid: 0, speed: 0.9, enableExternalBuffer: false };
  const audio = typeof tts.generateAsync === "function" ? await tts.generateAsync(req) : tts.generate(req);
  if (!audio?.samples?.length) return null;
  const wav = toWav(audio.samples as Float32Array, audio.sampleRate as number);
  if (wavCache.size >= WAV_CACHE_MAX) wavCache.delete(wavCache.keys().next().value!);
  wavCache.set(key, wav);
  return wav;
}

/** Load a voice in the background (e.g. at startup) so the first play doesn't wait for it. */
export function warmUp(lang: string): void {
  void engineFor(lang);
}
