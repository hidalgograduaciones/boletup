const fs = require('fs/promises');
const path = require('path');
const { spawn } = require('child_process');

const DEFAULT_VIDEO_DURATION = 10;
const DEFAULT_RESOLUTION = '1280x720';
const DEFAULT_FRAMERATE = 30;

async function fileExists(filePath) {
  if (!filePath) return false;
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

function normalizePath(rawPath) {
  if (!rawPath || typeof rawPath !== 'string') return null;
  return rawPath.replace(/^~\//, `${process.env.HOME || ''}/`).trim();
}

function candidatePaths(rawPath) {
  const clean = normalizePath(rawPath);
  if (!clean) return [];

  const absolute = path.isAbsolute(clean) ? [clean] : [];
  const withoutSlash = clean.replace(/^\/+/, '');

  return [
    ...absolute,
    path.resolve(process.cwd(), clean),
    path.resolve(process.cwd(), withoutSlash),
    path.resolve(process.cwd(), 'public', withoutSlash),
  ];
}

async function resolveFirstExisting(paths) {
  for (const filePath of paths.filter(Boolean)) {
    if (await fileExists(filePath)) {
      return filePath;
    }
  }
  return null;
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const ffmpeg = spawn('ffmpeg', ['-y', ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';

    ffmpeg.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    ffmpeg.on('error', (err) => reject(err));
    ffmpeg.on('close', (code) => {
      if (code === 0) return resolve();
      reject(new Error(`ffmpeg exited with code ${code}: ${stderr}`));
    });
  });
}

async function generateVideo({ audioPath, avatarPath, outputPath }) {
  const resolvedAudio = await resolveFirstExisting(candidatePaths(audioPath));
  if (!resolvedAudio) {
    return {
      ok: false,
      reason: 'audio_missing',
      message: 'No se encontró el archivo de audio. Se omite generación sin romper la API.',
    };
  }

  const defaultImage = path.resolve(process.cwd(), 'default.png');
  const resolvedAvatar = await resolveFirstExisting([
    ...candidatePaths(avatarPath),
    defaultImage,
  ]);

  const finalOutputPath = path.resolve(process.cwd(), outputPath || 'output.mp4');
  await fs.mkdir(path.dirname(finalOutputPath), { recursive: true });

  const args = resolvedAvatar
    ? [
        '-loop',
        '1',
        '-i',
        resolvedAvatar,
        '-i',
        resolvedAudio,
        '-vf',
        `scale=${DEFAULT_RESOLUTION}:force_original_aspect_ratio=decrease,pad=${DEFAULT_RESOLUTION}:(ow-iw)/2:(oh-ih)/2`,
        '-c:v',
        'libx264',
        '-tune',
        'stillimage',
        '-r',
        String(DEFAULT_FRAMERATE),
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-shortest',
        finalOutputPath,
      ]
    : [
        '-f',
        'lavfi',
        '-i',
        `color=c=black:s=${DEFAULT_RESOLUTION}:r=${DEFAULT_FRAMERATE}:d=${DEFAULT_VIDEO_DURATION}`,
        '-i',
        resolvedAudio,
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-shortest',
        finalOutputPath,
      ];

  await runFfmpeg(args);

  return {
    ok: true,
    outputPath: finalOutputPath,
    mode: resolvedAvatar ? 'image+audio' : 'audio_only',
  };
}

async function videoHandler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, message: 'Método no permitido' });
  }

  try {
    const body = req.body || {};

    const result = await generateVideo({
      audioPath: body.audioPath,
      avatarPath: body.avatarPath || body.artistAvatar,
      outputPath: body.outputPath,
    });

    if (!result.ok) {
      return res.status(200).json(result);
    }

    return res.status(200).json(result);
  } catch (error) {
    return res.status(200).json({
      ok: false,
      reason: 'generation_error',
      message: 'No se pudo generar el video, pero la API respondió sin romper el proceso.',
      error: error?.message || 'unknown_error',
    });
  }
}

module.exports = {
  fileExists,
  resolveFirstExisting,
  generateVideo,
  videoHandler,
  default: videoHandler,
};
