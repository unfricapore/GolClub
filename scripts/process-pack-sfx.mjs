#!/usr/bin/env node
/**
 * ============================================================================
 * FOOTBITO — PACK OPENING SFX CLEANER & LOUDNESS NORMALIZER
 * ============================================================================
 * Processes every `.mp3` inside `public/sfx/packs/`:
 * 1. Measures original duration & EBU R128 loudness (LUFS / True Peak dBTP).
 * 2. Precisely trims dead leading/trailing silence using PCM envelope analysis
 *    with per-clip protection (preserving soft risers & instant impact attacks)
 *    plus clean micro fade-in / fade-out (40–80 ms) to prevent digital clicks.
 * 3. Normalizes volume uniformly via 2-pass ffmpeg `loudnorm` (-16 LUFS, -1.5 dBTP).
 * 4. Exports transparent web-ready MP3 at 192 kbps (verifying integrity before
 *    deleting temporary backups).
 *
 * Usage:
 *   node scripts/process-pack-sfx.mjs
 *   node scripts/process-pack-sfx.mjs reveal-bronze.mp3 reveal-silver.mp3
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static');

if (!ffmpegPath) {
  console.error('Error: ffmpeg-static binary not found. Run `npm install` first.');
  process.exit(1);
}

const PACKS_SFX_DIR = path.resolve('public/sfx/packs');
const TARGET_I = -16;
const TARGET_TP = -1.5;
const TARGET_LRA = 11;

/**
 * Per-file precision trim profiles (with a safe default for future files like
 * `reveal-bronze.mp3` and `reveal-silver.mp3`).
 */
const DEFAULT_PROFILE = {
  startDb: -44,
  endDb: -44,
  preRollMs: 12,
  postRollMs: 45,
  fadeInMs: 10,
  fadeOutMs: 65,
};

const FILE_PROFILES = {
  // Soft musical riser: protect the gentle swell starting around -44 dB, cut 5.8s dead tail
  'pack-charge.mp3': {
    startDb: -44,
    endDb: -42,
    preRollMs: 25,
    postRollMs: 40,
    fadeInMs: 20,
    fadeOutMs: 65,
  },
  // Foil rip + burst: trim faint -44 dB lead-in so tear launches immediately on frame 0
  'pack-tear.mp3': {
    startDb: -39,
    endDb: -42,
    preRollMs: 15,
    postRollMs: 40,
    fadeInMs: 10,
    fadeOutMs: 60,
  },
  // Trailer walkout boom: lock start tightly onto the -18 dB main hit (-60ms pre-roll)
  // so every walkout beat slams in exact sync with the visual step
  'walkout-hit.mp3': {
    startDb: -18,
    endDb: -42,
    preRollMs: 60,
    postRollMs: 60,
    fadeInMs: 15,
    fadeOutMs: 80,
  },
  // Diamond cyan upgrade spark: remove dead ~95ms start & ~750ms tail for 0ms attack sync
  'diamond-upgrade.mp3': {
    startDb: -32,
    endDb: -44,
    preRollMs: 8,
    postRollMs: 40,
    fadeInMs: 6,
    fadeOutMs: 60,
  },
  // Bronze reveal: instant 0ms hit; trim long trailing silence cleanly
  'reveal-bronze.mp3': {
    startDb: -44,
    endDb: -44,
    preRollMs: 0,
    postRollMs: 45,
    fadeInMs: 0,
    fadeOutMs: 65,
  },
  // Silver reveal: trim tiny ~40ms dead start and trailing silence after ~3.25s
  'reveal-silver.mp3': {
    startDb: -42,
    endDb: -44,
    preRollMs: 8,
    postRollMs: 55,
    fadeInMs: 6,
    fadeOutMs: 75,
  },
  // Gold fanfare: already attacks strongly at 0ms; trim only trailing silence
  'reveal-gold.mp3': {
    startDb: -45,
    endDb: -44,
    preRollMs: 10,
    postRollMs: 60,
    fadeInMs: 0,
    fadeOutMs: 80,
  },
  // Diamond fanfare: remove initial ~650ms inaudible rumble (-84..-47 dB) & dead tail
  'reveal-diamond.mp3': {
    startDb: -43,
    endDb: -44,
    preRollMs: 25,
    postRollMs: 70,
    fadeInMs: 20,
    fadeOutMs: 80,
  },
};

function measureLoudness(filePath) {
  const res = spawnSync(
    ffmpegPath,
    [
      '-hide_banner',
      '-i',
      filePath,
      '-af',
      `loudnorm=I=${TARGET_I}:TP=${TARGET_TP}:LRA=${TARGET_LRA}:print_format=json`,
      '-f',
      'null',
      '-',
    ],
    { encoding: 'utf8' }
  );
  const stderr = res.stderr ?? '';
  const start = stderr.lastIndexOf('{');
  const end = stderr.lastIndexOf('}');
  if (start < 0 || end <= start) {
    throw new Error(`Could not parse loudnorm JSON for ${filePath}`);
  }
  return JSON.parse(stderr.slice(start, end + 1));
}

function decodeMonoPcm(filePath, sampleRate = 24000) {
  const res = spawnSync(ffmpegPath, [
    '-hide_banner',
    '-loglevel',
    'error',
    '-i',
    filePath,
    '-ac',
    '1',
    '-ar',
    String(sampleRate),
    '-f',
    's16le',
    'pipe:1',
  ]);
  if (res.status !== 0 || !res.stdout || res.stdout.length < 4) {
    throw new Error(`Failed to decode PCM for ${filePath}`);
  }
  return { buf: res.stdout, sampleRate, totalSamples: res.stdout.length / 2 };
}

function findTrimBoundsMs(filePath, profile) {
  const { buf, sampleRate, totalSamples } = decodeMonoPcm(filePath, 24000);
  const totalMs = Math.round((totalSamples / sampleRate) * 1000);
  const windowSamples = Math.max(1, Math.round((sampleRate * 10) / 1000)); // 10ms sliding window

  const startThreshold = Math.pow(10, profile.startDb / 20);
  const endThreshold = Math.pow(10, profile.endDb / 20);

  let firstActiveSample = 0;
  for (let off = 0; off < totalSamples; off += windowSamples) {
    const end = Math.min(totalSamples, off + windowSamples);
    let peak = 0;
    for (let i = off; i < end; i++) {
      const a = Math.abs(buf.readInt16LE(i * 2) / 32768);
      if (a > peak) peak = a;
    }
    if (peak >= startThreshold) {
      firstActiveSample = off;
      break;
    }
  }

  let lastActiveSample = totalSamples;
  for (let off = totalSamples; off > 0; off -= windowSamples) {
    const start = Math.max(0, off - windowSamples);
    let peak = 0;
    for (let i = start; i < off; i++) {
      const a = Math.abs(buf.readInt16LE(i * 2) / 32768);
      if (a > peak) peak = a;
    }
    if (peak >= endThreshold) {
      lastActiveSample = off;
      break;
    }
  }

  const startMs = Math.max(0, Math.round((firstActiveSample / sampleRate) * 1000) - profile.preRollMs);
  const endMs = Math.min(
    totalMs,
    Math.round((lastActiveSample / sampleRate) * 1000) + profile.postRollMs
  );

  // Safety guard: never allow an empty or ultra-short accidental crop
  if (endMs - startMs < 180) {
    return { totalMs, startMs: 0, endMs: totalMs };
  }
  return { totalMs, startMs, endMs };
}

function processSingleFile(fileName, backupDir) {
  const fullPath = path.join(PACKS_SFX_DIR, fileName);
  const backupPath = path.join(backupDir, fileName);
  const tempTrimmedWav = path.join(backupDir, `${fileName}.trimmed.wav`);
  const tempOutMp3 = path.join(backupDir, `${fileName}.out.mp3`);

  fs.copyFileSync(fullPath, backupPath);

  const profile = FILE_PROFILES[fileName] ?? DEFAULT_PROFILE;
  const origLoud = measureLoudness(backupPath);
  const { totalMs, startMs, endMs } = findTrimBoundsMs(backupPath, profile);
  const trimmedDurSec = Math.max(0.2, (endMs - startMs) / 1000);

  // Step 1: Trim to lossless intermediate WAV with clean micro fade-in/fade-out
  const trimFilters = [];
  trimFilters.push(`atrim=start=${(startMs / 1000).toFixed(4)}:end=${(endMs / 1000).toFixed(4)}`);
  trimFilters.push('asetpts=PTS-STARTPTS');
  if (startMs > 0 && profile.fadeInMs > 0) {
    trimFilters.push(`afade=t=in:st=0:d=${(profile.fadeInMs / 1000).toFixed(4)}`);
  }
  const fadeOutSec = Math.min(profile.fadeOutMs / 1000, trimmedDurSec * 0.25);
  if (fadeOutSec > 0.005) {
    const fadeStart = Math.max(0, trimmedDurSec - fadeOutSec);
    trimFilters.push(
      `afade=t=out:st=${fadeStart.toFixed(4)}:d=${fadeOutSec.toFixed(4)}`
    );
  }

  const trimRes = spawnSync(
    ffmpegPath,
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      backupPath,
      '-af',
      trimFilters.join(','),
      '-ar',
      '44100',
      '-c:a',
      'pcm_s16le',
      tempTrimmedWav,
    ],
    { encoding: 'utf8' }
  );
  if (trimRes.status !== 0) {
    throw new Error(`Trim failed for ${fileName}: ${trimRes.stderr}`);
  }

  // Step 2: Measure loudness of the trimmed clip for accurate 2-pass linear loudnorm
  const pass1 = measureLoudness(tempTrimmedWav);
  const loudnormFilter = [
    `loudnorm=I=${TARGET_I}:TP=${TARGET_TP}:LRA=${TARGET_LRA}`,
    `measured_I=${pass1.input_i}`,
    `measured_TP=${pass1.input_tp}`,
    `measured_LRA=${pass1.input_lra}`,
    `measured_thresh=${pass1.input_thresh}`,
    `offset=${pass1.target_offset}`,
    'linear=true',
  ].join(':');

  // Step 3: Normalize & encode to transparent 192 kbps MP3 (trimming tiny encoder padding cleanly)
  const encRes = spawnSync(
    ffmpegPath,
    [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      tempTrimmedWav,
      '-af',
      loudnormFilter,
      '-ar',
      '44100',
      '-c:a',
      'libmp3lame',
      '-b:a',
      '192k',
      tempOutMp3,
    ],
    { encoding: 'utf8' }
  );
  if (encRes.status !== 0) {
    throw new Error(`Encode failed for ${fileName}: ${encRes.stderr}`);
  }

  // Step 4: Verify output integrity before replacing original
  const stat = fs.statSync(tempOutMp3);
  if (stat.size < 4096) {
    throw new Error(`Processed file too small (${stat.size} B) for ${fileName}`);
  }
  const finalPcm = decodeMonoPcm(tempOutMp3, 24000);
  const finalMs = Math.round((finalPcm.totalSamples / finalPcm.sampleRate) * 1000);
  if (finalMs < 180) {
    throw new Error(`Processed file too short (${finalMs} ms) for ${fileName}`);
  }
  const finalLoud = measureLoudness(tempOutMp3);

  fs.copyFileSync(tempOutMp3, fullPath);

  return {
    fileName,
    beforeMs: totalMs,
    afterMs: finalMs,
    trimmedStartMs: startMs,
    beforeLufs: Number(origLoud.input_i).toFixed(1),
    beforeTp: Number(origLoud.input_tp).toFixed(1),
    afterLufs: Number(finalLoud.input_i).toFixed(1),
    afterTp: Number(finalLoud.input_tp).toFixed(1),
    bytes: stat.size,
  };
}

function main() {
  if (!fs.existsSync(PACKS_SFX_DIR)) {
    console.error(`Directory not found: ${PACKS_SFX_DIR}`);
    process.exit(1);
  }

  const cliArgs = process.argv.slice(2).filter((a) => a.endsWith('.mp3'));
  const targetFiles =
    cliArgs.length > 0
      ? cliArgs
      : fs
          .readdirSync(PACKS_SFX_DIR)
          .filter((f) => f.endsWith('.mp3'))
          .sort();

  if (targetFiles.length === 0) {
    console.log('No .mp3 files found in public/sfx/packs/.');
    return;
  }

  const backupDir = fs.mkdtempSync(path.join(os.tmpdir(), 'footbito-sfx-backup-'));
  const results = [];

  try {
    for (const fileName of targetFiles) {
      const res = processSingleFile(fileName, backupDir);
      results.push(res);
    }

    console.log('\nProcessed pack SFX successfully:\n');
    console.log(
      '| Archivo | Duración antes | Duración después | Recorte inicio | Volumen antes | Volumen después | Tamaño |'
    );
    console.log('|---|---:|---:|---:|---:|---:|---:|');
    for (const r of results) {
      console.log(
        `| ${r.fileName} | ${(r.beforeMs / 1000).toFixed(2)}s (${r.beforeMs}ms) | ${(r.afterMs / 1000).toFixed(2)}s (${r.afterMs}ms) | -${r.trimmedStartMs}ms | ${r.beforeLufs} LUFS (${r.beforeTp} dBTP) | ${r.afterLufs} LUFS (${r.afterTp} dBTP) | ${(r.bytes / 1024).toFixed(1)} KB |`
      );
    }
    console.log('');
  } catch (err) {
    console.error('Audio processing failed; restoring backups:', err);
    for (const fileName of targetFiles) {
      const bak = path.join(backupDir, fileName);
      if (fs.existsSync(bak)) {
        fs.copyFileSync(bak, path.join(PACKS_SFX_DIR, fileName));
      }
    }
    process.exitCode = 1;
  } finally {
    fs.rmSync(backupDir, { recursive: true, force: true });
  }
}

main();
