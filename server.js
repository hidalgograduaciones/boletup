const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs/promises');
const { spawn } = require('child_process');
const crypto = require('crypto');
const { generateVideo } = require('./video');
const { runArqPipeline } = require('./core/arq');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT = process.cwd();
const UPLOAD_DIR = path.join(ROOT, 'uploads');
const OUTPUT_DIR = path.join(ROOT, 'outputs');

async function ensureDirs() {
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
}

async function resolveExistingPath(filePath) {
  if (!filePath) return null;
  try {
    await fs.access(filePath);
    return filePath;
  } catch {
    return null;
  }
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdir(UPLOAD_DIR, { recursive: true })
        .then(() => cb(null, UPLOAD_DIR))
        .catch((err) => cb(err));
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '');
      cb(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
    },
  }),
});

function parsePythonJson(stdout) {
  const lines = String(stdout || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  for (let i = lines.length - 1; i >= 0; i -= 1) {
    try {
      return JSON.parse(lines[i]);
    } catch {
      // continue
    }
  }

  throw new Error(`Invalid python response: ${stdout}`);
}

function runPythonLipsync({ imagePath, audioPath, outputPath }) {
  return new Promise((resolve, reject) => {
    const args = [path.join(ROOT, 'generate.py'), '--audio', audioPath, '--output', outputPath];

    if (imagePath) {
      args.push('--image', imagePath);
    }

    const py = spawn(process.env.PYTHON_BIN || 'python3', args, {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';

    py.stdout.on('data', (d) => {
      stdout += d.toString();
    });

    py.stderr.on('data', (d) => {
      stderr += d.toString();
    });

    py.on('error', reject);
    py.on('close', (code) => {
      if (code !== 0) {
        return reject(new Error(stderr || `python exited ${code}`));
      }

      try {
        return resolve(parsePythonJson(stdout));
      } catch (err) {
        return reject(err);
      }
    });
  });
}

app.use(express.json());
app.use('/outputs', express.static(OUTPUT_DIR));
app.use(express.static(ROOT));

app.get('/health', (_req, res) => {
  res.json({ ok: true, app: 'Arkhe Video Engine' });
});

app.post('/api/video', upload.fields([{ name: 'avatar', maxCount: 1 }, { name: 'audio', maxCount: 1 }]), async (req, res) => {
  await ensureDirs();

  const audioFile = req.files?.audio?.[0];
  const avatarFile = req.files?.avatar?.[0];

  if (!audioFile?.path) {
    return res.status(200).json({ ok: false, reason: 'audio_missing', message: 'Falta el audio' });
  }

  const arq = await runArqPipeline({
    audioPath: audioFile.path,
    workspace: OUTPUT_DIR,
  });

  if (!arq.ok) {
    return res.status(200).json({
      ok: false,
      reason: 'arq_validation_failed',
      stage: arq.stage,
      errors: arq.errors,
      analysis: arq.analysis,
      profile: arq.profile,
    });
  }

  const masteredAudioPath = arq.masteredAudioPath;

  const defaultAvatar = path.join(ROOT, 'default.png');
  const avatarPath =
    (await resolveExistingPath(avatarFile?.path)) ||
    (await resolveExistingPath(defaultAvatar));

  const outName = `video-${Date.now()}-${crypto.randomUUID()}.mp4`;
  const outputPath = path.join(OUTPUT_DIR, outName);

  try {
    const pythonResult = await runPythonLipsync({
      imagePath: avatarPath,
      audioPath: masteredAudioPath,
      outputPath,
    });

    return res.json({
      ok: true,
      mode: pythonResult.mode || 'python_pipeline',
      videoUrl: `/outputs/${outName}`,
      outputPath,
    });
  } catch (pyError) {
    try {
      const fallback = await generateVideo({
        audioPath: masteredAudioPath,
        avatarPath,
        outputPath,
      });

      if (!fallback.ok) {
        return res.status(200).json({ ok: false, reason: fallback.reason, message: fallback.message });
      }

      return res.json({
        ok: true,
        mode: 'node_ffmpeg_fallback',
        warning: pyError.message,
        videoUrl: `/outputs/${path.basename(fallback.outputPath)}`,
        outputPath: fallback.outputPath,
        arq: { profile: arq.profile, analysis: arq.analysis, metadataPath: arq.metadataPath },
      });
    } catch (fallbackError) {
      return res.status(200).json({
        ok: false,
        reason: 'generation_error',
        message: 'No se pudo generar el video',
        error: `${pyError.message} | ${fallbackError.message}`,
      });
    }
  }
});

app.use((err, _req, res, _next) => {
  return res.status(200).json({
    ok: false,
    reason: 'request_error',
    message: err?.message || 'Error en la petición',
  });
});

ensureDirs().then(() => {
  app.listen(PORT, () => {
    console.log(`Arkhe Video Engine corriendo en http://localhost:${PORT}`);
  });
});
