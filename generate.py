#!/usr/bin/env python3
import argparse
import json
from python.lipsync_engine import generate


def main():
    parser = argparse.ArgumentParser(description='Generar video lipsync vertical 1080x1920')
    parser.add_argument('--image', required=False, help='Imagen con rostro (jpg/png)')
    parser.add_argument('--audio', required=True, help='Audio wav/mp3')
    parser.add_argument('--output', default='output.mp4', help='Archivo de salida MP4')
    args = parser.parse_args()

    result = generate(args.image, args.audio, args.output)
    print(json.dumps(result, ensure_ascii=False))
    return 0 if result.get('ok') else 1


if __name__ == '__main__':
    raise SystemExit(main())
