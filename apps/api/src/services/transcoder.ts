import { spawn } from 'node:child_process';
import { mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { env } from '../env';
import { VIDEO_RENDITIONS, type RenditionSpec } from '@sorai/shared';

export interface MediaProbe {
  durationSec: number;
  width: number;
  height: number;
  bitrate: number;
  hasAudio: boolean;
  videoCodec: string | null;
}

interface RunOptions {
  onProgress?: (seconds: number) => void;
  durationSec?: number;
}

const runProcess = (bin: string, args: string[], options: RunOptions = {}) =>
  new Promise<string>((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    let progressBuffer = '';

    child.stderr.on('data', (chunk: Buffer) => {
      const text = chunk.toString();
      stderr = (stderr + text).slice(-8000);
      if (!options.onProgress || !options.durationSec) return;
      progressBuffer += text;
      const matches = progressBuffer.match(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g);
      if (matches?.length) {
        const last = matches[matches.length - 1]!;
        const [, h, m, s] = last.match(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/) ?? [];
        if (h && m && s) {
          const seconds = Number(h) * 3600 + Number(m) * 60 + Number(s);
          options.onProgress(Math.min(seconds, options.durationSec));
        }
        progressBuffer = progressBuffer.slice(-200);
      }
    });

    child.on('error', (error) => reject(error));
    child.on('close', (code) => {
      if (code === 0) resolve(stderr);
      else reject(new Error(`${path.basename(bin)} gagal (exit ${code}): ${stderr.slice(-1200)}`));
    });
  });

export const probeMedia = async (filePath: string): Promise<MediaProbe> => {
  const output = await new Promise<string>((resolve, reject) => {
    const child = spawn(
      env.FFPROBE_PATH,
      [
        '-v',
        'error',
        '-print_format',
        'json',
        '-show_format',
        '-show_streams',
        filePath,
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
    child.on('error', reject);
    child.on('close', (code) =>
      code === 0 ? resolve(stdout) : reject(new Error(`ffprobe gagal: ${stderr.slice(-800)}`)),
    );
  });

  const parsed = JSON.parse(output) as {
    format?: { duration?: string; bit_rate?: string };
    streams?: Array<{
      codec_type?: string;
      codec_name?: string;
      width?: number;
      height?: number;
      duration?: string;
    }>;
  };

  const video = parsed.streams?.find((stream) => stream.codec_type === 'video');
  if (!video) throw new Error('File tidak memiliki stream video yang valid');

  return {
    durationSec: Number(parsed.format?.duration ?? video.duration ?? 0),
    width: video.width ?? 0,
    height: video.height ?? 0,
    bitrate: Number(parsed.format?.bit_rate ?? 0),
    hasAudio: Boolean(parsed.streams?.some((stream) => stream.codec_type === 'audio')),
    videoCodec: video.codec_name ?? null,
  };
};

export const selectRenditions = (sourceHeight: number): RenditionSpec[] => {
  const selected = VIDEO_RENDITIONS.filter(
    (rendition) => rendition.height <= Math.max(sourceHeight, 360) + 1,
  );
  return selected.length ? selected : [VIDEO_RENDITIONS[0]!];
};

export interface TranscodeResult {
  probe: MediaProbe;
  renditions: Array<RenditionSpec & { playlistPath: string }>;
  masterPath: string;
  thumbnailPath: string;
}

export const transcodeVideoToHls = async (input: {
  inputPath: string;
  outputDir: string;
  onProgress?: (percent: number) => void;
}): Promise<TranscodeResult> => {
  const probe = await probeMedia(input.inputPath);
  const renditions = selectRenditions(probe.height);
  await mkdir(input.outputDir, { recursive: true });

  const results: Array<RenditionSpec & { playlistPath: string }> = [];

  for (const rendition of renditions) {
    const variantDir = path.join(input.outputDir, rendition.resolution);
    await mkdir(variantDir, { recursive: true });
    const playlistPath = path.join(variantDir, 'index.m3u8');
    const args = [
      '-y',
      '-i',
      input.inputPath,
      '-map',
      '0:v:0',
      ...(probe.hasAudio ? ['-map', '0:a:0'] : []),
      '-vf',
      `scale=-2:${rendition.height}:flags=lanczos`,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-profile:v',
      'main',
      '-crf',
      '23',
      '-maxrate',
      `${rendition.bitrateKbps}k`,
      '-bufsize',
      `${rendition.bitrateKbps * 2}k`,
      ...(probe.hasAudio
        ? ['-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-ar', '48000']
        : ['-an']),
      '-g',
      '48',
      '-keyint_min',
      '48',
      '-sc_threshold',
      '0',
      '-hls_time',
      '4',
      '-hls_playlist_type',
      'vod',
      '-hls_flags',
      'independent_segments',
      '-hls_segment_filename',
      path.join(variantDir, 'seg_%03d.ts'),
      playlistPath,
    ];
    await runProcess(env.FFMPEG_PATH, args, {
      durationSec: probe.durationSec,
      onProgress: input.onProgress
        ? (seconds) => {
            const percent = Math.min(99, Math.round((seconds / Math.max(1, probe.durationSec)) * 100));
            input.onProgress?.(percent);
          }
        : undefined,
    });
    results.push({ ...rendition, playlistPath });
  }

  const masterLines = [
    '#EXTM3U',
    '#EXT-X-VERSION:3',
    '#EXT-X-INDEPENDENT-SEGMENTS',
    ...results.flatMap((rendition) => [
      `#EXT-X-STREAM-INF:BANDWIDTH=${rendition.bitrateKbps * 1000},RESOLUTION=${rendition.width}x${rendition.height},CODECS="avc1.4d401f${probe.hasAudio ? ',mp4a.40.2' : ''}"`,
      `${rendition.resolution}/index.m3u8`,
    ]),
  ];
  const masterPath = path.join(input.outputDir, 'master.m3u8');
  await writeFile(masterPath, `${masterLines.join('\n')}\n`, 'utf8');

  const thumbnailPath = path.join(input.outputDir, 'poster.jpg');
  const thumbnailAt = Math.max(0, Math.min(1, probe.durationSec / 2));
  await runProcess(env.FFMPEG_PATH, [
    '-y',
    '-ss',
    thumbnailAt.toFixed(2),
    '-i',
    input.inputPath,
    '-frames:v',
    '1',
    '-vf',
    'scale=1280:-2:flags=lanczos',
    '-q:v',
    '3',
    thumbnailPath,
  ]);

  return { probe, renditions: results, masterPath, thumbnailPath };
};

export interface ImageResult {
  width: number;
  height: number;
  mainPath: string;
  thumbnailPath: string;
}

export const processImage = async (input: {
  inputPath: string;
  outputDir: string;
  mimeType: string;
}): Promise<ImageResult> => {
  await mkdir(input.outputDir, { recursive: true });
  const metadata = await sharp(input.inputPath).metadata();
  const isAnimated = (metadata.pages ?? 1) > 1;

  const mainPath = path.join(input.outputDir, isAnimated ? 'original.gif' : 'image.jpg');
  const thumbnailPath = path.join(input.outputDir, 'thumb.jpg');

  if (isAnimated) {
    const { copyFile } = await import('node:fs/promises');
    await copyFile(input.inputPath, mainPath);
  } else {
    await sharp(input.inputPath)
      .rotate()
      .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 88, progressive: true, mozjpeg: true })
      .toFile(mainPath);
  }

  await sharp(input.inputPath, { page: 0 })
    .rotate()
    .resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 80, progressive: true })
    .toFile(thumbnailPath);

  const mainMeta = await sharp(mainPath).metadata();
  return {
    width: mainMeta.width ?? metadata.width ?? 0,
    height: mainMeta.height ?? metadata.height ?? 0,
    mainPath,
    thumbnailPath,
  };
};

export const directorySize = async (dir: string): Promise<number> => {
  let total = 0;
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += await directorySize(full);
    else total += (await stat(full)).size;
  }
  return total;
};
