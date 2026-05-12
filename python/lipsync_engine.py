#!/usr/bin/env python3
import argparse
import json
import os
import subprocess
import sys
import tempfile


def run(cmd):
    return subprocess.run(cmd, check=True, capture_output=True, text=True)


def has_file(path):
    return bool(path) and os.path.isfile(path)


def ffmpeg_render_vertical(input_video, audio, output):
    cmd = [
        'ffmpeg', '-y',
        '-i', input_video,
        '-i', audio,
        '-vf', 'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,format=yuv420p',
        '-c:v', 'libx264', '-preset', 'slow', '-crf', '18',
        '-c:a', 'aac', '-b:a', '256k', '-ar', '48000',
        '-shortest', output,
    ]
    run(cmd)


def ffmpeg_fallback(image, audio, output):
    if image and has_file(image):
        cmd = [
            'ffmpeg', '-y', '-loop', '1', '-i', image, '-i', audio,
            '-vf', 'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,format=yuv420p',
            '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-tune', 'stillimage',
            '-c:a', 'aac', '-b:a', '256k', '-shortest', output,
        ]
    else:
        cmd = [
            'ffmpeg', '-y', '-f', 'lavfi', '-i', 'color=c=black:s=1080x1920:r=30:d=10', '-i', audio,
            '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p',
            '-c:a', 'aac', '-b:a', '256k', '-shortest', output,
        ]
    run(cmd)


def run_wav2lip(image, audio, output):
    repo = os.getenv('WAV2LIP_DIR', 'Wav2Lip')
    checkpoint = os.getenv('WAV2LIP_CHECKPOINT', os.path.join(repo, 'checkpoints', 'wav2lip_gan.pth'))
    inference = os.path.join(repo, 'inference.py')

    if not (has_file(inference) and has_file(checkpoint) and image and has_file(image)):
        return False

    with tempfile.TemporaryDirectory(prefix='arkhe_w2l_') as tmp:
        raw = os.path.join(tmp, 'wav2lip_raw.mp4')

        cmd = [
            sys.executable,
            inference,
            '--checkpoint_path', checkpoint,
            '--face', image,
            '--audio', audio,
            '--outfile', raw,
            '--pads', '0', '20', '0', '0',
            '--resize_factor', '1',
            '--nosmooth',
        ]
        run(cmd)

        if not has_file(raw):
            return False

        ffmpeg_render_vertical(raw, audio, output)
        return True


def run_sadtalker(image, audio, output):
    repo = os.getenv('SADTALKER_DIR', 'SadTalker')
    infer = os.path.join(repo, 'inference.py')

    if not (has_file(infer) and image and has_file(image)):
        return False

    with tempfile.TemporaryDirectory(prefix='arkhe_st_') as tmp:
        cmd = [
            sys.executable,
            infer,
            '--driven_audio', audio,
            '--source_image', image,
            '--result_dir', tmp,
            '--still',
            '--enhancer', 'gfpgan',
        ]
        run(cmd)

        generated = None
        for name in os.listdir(tmp):
            if name.lower().endswith('.mp4'):
                generated = os.path.join(tmp, name)
                break

        if not generated:
            return False

        ffmpeg_render_vertical(generated, audio, output)
        return True


def generate(image, audio, output):
    os.makedirs(os.path.dirname(output) or '.', exist_ok=True)

    if not has_file(audio):
        return {'ok': False, 'reason': 'audio_missing', 'message': 'Audio no encontrado'}

    try:
        if run_wav2lip(image, audio, output):
            return {'ok': True, 'mode': 'wav2lip', 'video_path': output}

        if run_sadtalker(image, audio, output):
            return {'ok': True, 'mode': 'sadtalker', 'video_path': output}

        ffmpeg_fallback(image, audio, output)
        return {'ok': True, 'mode': 'ffmpeg_fallback', 'video_path': output}
    except subprocess.CalledProcessError as e:
        ffmpeg_fallback(image if has_file(image) else None, audio, output)
        return {
            'ok': True,
            'mode': 'ffmpeg_fallback_after_error',
            'video_path': output,
            'warning': e.stderr.strip()[:500],
        }


def main():
    parser = argparse.ArgumentParser(description='Arkhe lipsync engine (Wav2Lip/SadTalker + FFmpeg fallback)')
    parser.add_argument('--image', required=False, help='Imagen de rostro')
    parser.add_argument('--audio', required=True, help='Audio .wav o .mp3')
    parser.add_argument('--output', default='output.mp4', help='Ruta de salida')
    args = parser.parse_args()

    result = generate(args.image, args.audio, args.output)
    print(json.dumps(result))
    return 0 if result.get('ok') else 1


if __name__ == '__main__':
    raise SystemExit(main())
