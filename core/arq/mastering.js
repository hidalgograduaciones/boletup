const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-y', ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';

    p.stderr.on('data', (d) => (stderr += d.toString()));
    p.on('error', reject);
    p.on('close', (code) => {
      if (code !== 0) return reject(new Error(stderr || `ffmpeg exited ${code}`));
      resolve();
    });
  });
}

function chainForProfile(profile) {
  if (profile === 'god') {
    return 'loudnorm=I=-14:TP=-1.0:LRA=7,acompressor=threshold=-20dB:ratio=6:attack=3:release=120,alimiter=limit=0.93';
  }

  if (profile === 'pro') {
    return 'loudnorm=I=-15:TP=-1.2:LRA=8,acompressor=threshold=-18dB:ratio=4:attack=5:release=100,alimiter=limit=0.95';
  }

  return 'loudnorm=I=-16:TP=-1.5:LRA=10,acompressor=threshold=-16dB:ratio=2:attack=10:release=80,alimiter=limit=0.97';
}

async function masterAudio({ inputPath, workspace, profile }) {
  const outputPath = path.join(workspace, `master-${profile}-${crypto.randomUUID()}.wav`);

  await runFfmpeg([
    '-i',
    inputPath,
    '-af',
    chainForProfile(profile),
    '-ar',
    '48000',
    '-ac',
    '2',
    outputPath,
  ]);

  return { outputPath };
}

module.exports = { masterAudio };
