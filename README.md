# Arkhe Video Engine

Generador local de video con lipsync realista usando **Wav2Lip** (preferido), **SadTalker** (opcional) y fallback automático con **FFmpeg**.

## Requisitos

- Python 3.10+
- Node.js 18+
- FFmpeg instalado y disponible en PATH
- (Opcional) CUDA para inferencia acelerada

## Instalación backend web

```bash
npm install
npm run dev
```

Abre: `http://localhost:3000`

## Instalación de Wav2Lip (calidad)

1. Clona Wav2Lip:
   ```bash
   git clone https://github.com/Rudrabha/Wav2Lip.git
   ```
2. Instala dependencias de Wav2Lip según su repositorio.
3. Descarga el checkpoint `wav2lip_gan.pth` y colócalo en:
   `Wav2Lip/checkpoints/wav2lip_gan.pth`
4. (Opcional recomendado) exporta variables:
   ```bash
   export WAV2LIP_DIR=/ruta/Wav2Lip
   export WAV2LIP_CHECKPOINT=/ruta/Wav2Lip/checkpoints/wav2lip_gan.pth
   ```

## Uso por script CLI

```bash
python generate.py --image face.jpg --audio voice.wav --output video.mp4
```

- Salida en formato vertical **1080x1920**.
- Si no hay modelo disponible o falla inferencia, genera video con fallback FFmpeg automáticamente.
- Si falta imagen, usa `default.png` (si existe) o modo audio-only.

## Uso por API

Endpoint: `POST /api/video`

Form-data:
- `audio` (obligatorio)
- `avatar` (opcional)

Respuesta:
- `videoUrl` con ruta pública del MP4 generado.
