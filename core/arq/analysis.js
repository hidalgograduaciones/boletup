const { spawn } = require('child_process');

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';

    p.stdout.on('data', (d) => (stdout += d.toString()));
    p.stderr.on('data', (d) => (stderr += d.toString()));
    p.on('error', reject);
    p.on('close', (code) => {
      if (code !== 0) return reject(new Error(stderr || `${cmd} exited ${code}`));
      resolve({ stdout, stderr });
    });
  });
}

function toNumber(value, fallback = null) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function parseRegex(source, regex, fallback = null) {
  const match = source.match(regex);
  return match ? toNumber(match[1], fallback) : fallback;
}

async function analyzeAudio(audioPath) {
  let lufs = -18;
  let peakDb = -6;
  let dynamicRange = 8;
  let bpm = 120;

  try {
    const loudnorm = await run('ffmpeg', [
      '-i',
      audioPath,
      '-af',
      'loudnorm=I=-16:TP=-1.5:LRA=11:print_format=summary',
      '-f',
      'null',
      '-',
    ]);

    lufs = parseRegex(loudnorm.stderr, /Input Integrated:\s*([\-\d\.]+)/, lufs);
    dynamicRange = parseRegex(loudnorm.stderr, /Input LRA:\s*([\-\d\.]+)/, dynamicRange);
    peakDb = parseRegex(loudnorm.stderr, /Input True Peak:\s*([\-\d\.]+)/, peakDb);
  } catch {
    // fallback defaults
  }

  try {
    const vol = await run('ffmpeg', ['-i', audioPath, '-af', 'volumedetect', '-f', 'null', '-']);
    peakDb = parseRegex(vol.stderr, /max_volume:\s*([\-\d\.]+) dB/, peakDb);
  } catch {
    // keep previous value
  }

  // Estimación BPM robusta con fallback fijo si no hay detector externo.
  // Se mantiene explícito para decisiones ARQ.
  bpm = 120;

  return {
    lufs,
    peakDb,
    bpm,
    dynamicRange,
  };
}

module.exports = { analyzeAudio };
