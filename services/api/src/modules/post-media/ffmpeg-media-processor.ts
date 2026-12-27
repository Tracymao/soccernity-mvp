import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { execFile } from 'child_process';
import { rm } from 'fs/promises';
import type SharpFactory from 'sharp';
import {
  MediaProcessor,
  ProcessingTimeoutError,
  SanitizableImageType,
  SanitizedImage,
  UnprocessableMediaError,
  VideoProbe,
} from './media-processor';
import { PostMediaConfig } from './post-media.config';
import { PostMediaContentType } from './media-signature.util';

// sharp 0.35 ships ESM-style typings (`export default`) but a CommonJS runtime whose module IS the factory
// function, and this project compiles to CommonJS without esModuleInterop, so it is loaded with require().
// eslint-disable-next-line @typescript-eslint/no-require-imports
const sharp = require('sharp') as typeof SharpFactory;
// Every file sharp reads here is a temp file deleted right afterwards; libvips' file cache would keep it open
// (and locked on Windows), and nothing is ever decoded twice, so the cache buys nothing.
sharp.cache(false);

// The real MediaProcessor: sharp for images, the ffmpeg and ffprobe binaries for video. Neither binary is
// bundled: they must exist on the host (FFMPEG_PATH / FFPROBE_PATH, default `ffmpeg` / `ffprobe` on PATH).
// When they do not, EVERY video operation fails closed with a 503 and nothing is stored.

const PIXEL_LIMIT = 100_000_000; // 100 megapixels: refuses a decompression bomb before sharp decodes it.
const TOOL_TIMEOUT_MS = 120_000;
const FRAME_TIMEOUT_MS = 30_000;
const VIDEO_UNAVAILABLE_MESSAGE = "Video uploads aren't available right now. Please try again later.";

type ErrnoError = Error & { code?: string; timedOut?: boolean };

interface RunResult {
  stdout: Buffer;
}

@Injectable()
export class FfmpegMediaProcessor extends MediaProcessor {
  private readonly logger = new Logger(FfmpegMediaProcessor.name);
  private toolsOk: boolean | null = null;

  constructor(private readonly config: PostMediaConfig) {
    super();
  }

  // ---- video tools ------------------------------------------------------------------------------

  async assertVideoToolsAvailable(): Promise<void> {
    // Cache only a success: a missing tool must be re-checked so installing it takes effect without a restart.
    if (this.toolsOk) return;
    try {
      await this.run(this.config.ffmpegPath, ['-version'], 10_000);
      await this.run(this.config.ffprobePath, ['-version'], 10_000);
      this.toolsOk = true;
    } catch (err) {
      this.logger.error(
        `Video tools unavailable (ffmpeg="${this.config.ffmpegPath}", ffprobe="${this.config.ffprobePath}"): ${
          err instanceof Error ? err.message : String(err)
        }. Video uploads are refused (fail closed).`,
      );
      throw new ServiceUnavailableException(VIDEO_UNAVAILABLE_MESSAGE);
    }
  }

  private run(bin: string, args: string[], timeoutMs: number, encoding: 'buffer' = 'buffer'): Promise<RunResult> {
    return new Promise((resolve, reject) => {
      execFile(
        bin,
        args,
        // SIGKILL, not the default SIGTERM: a run that has hit its time limit must really stop.
        { timeout: timeoutMs, killSignal: 'SIGKILL', maxBuffer: 64 * 1024 * 1024, encoding, windowsHide: true },
        (error, stdout, stderr) => {
          if (error) {
            const code = (error as ErrnoError).code;
            const timedOut = (error as { killed?: boolean }).killed === true;
            const detail = Buffer.isBuffer(stderr) ? stderr.toString('utf8').slice(-400) : '';
            // ENOENT/EACCES = the tool is not there / not runnable: a host problem, not a bad file.
            const e = new Error(`${code ?? 'EXEC_FAILED'}: ${error.message}${detail ? ` | ${detail}` : ''}`);
            (e as ErrnoError).code = code === undefined ? undefined : String(code);
            (e as ErrnoError).timedOut = timedOut;
            reject(e);
            return;
          }
          resolve({ stdout: Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout) });
        },
      );
    });
  }

  private isToolMissing(err: unknown): boolean {
    const code = (err as ErrnoError | undefined)?.code;
    return code === 'ENOENT' || code === 'EACCES';
  }

  async probeVideo(inputPath: string): Promise<VideoProbe> {
    try {
      const { stdout } = await this.run(
        this.config.ffprobePath,
        ['-v', 'error', '-print_format', 'json', '-show_entries', 'format=duration:stream=codec_type', inputPath],
        TOOL_TIMEOUT_MS,
      );
      const parsed = JSON.parse(stdout.toString('utf8')) as {
        format?: { duration?: string };
        streams?: { codec_type?: string }[];
      };
      const duration = Number(parsed.format?.duration);
      return {
        durationSeconds: Number.isFinite(duration) ? duration : 0,
        hasVideoStream: (parsed.streams ?? []).some((s) => s.codec_type === 'video'),
      };
    } catch (err) {
      if (this.isToolMissing(err)) throw new ServiceUnavailableException(VIDEO_UNAVAILABLE_MESSAGE);
      throw new UnprocessableMediaError('The video could not be read.');
    }
  }

  async stripVideo(inputPath: string, outputPath: string, contentType: PostMediaContentType): Promise<void> {
    const format = contentType === 'video/webm' ? 'webm' : contentType === 'video/quicktime' ? 'mov' : 'mp4';
    const args = [
      '-nostdin',
      '-y',
      '-v',
      'error',
      '-i',
      inputPath,
      // Only the first video and first audio stream: drops data, subtitle and attachment tracks.
      '-map',
      '0:v:0',
      '-map',
      '0:a:0?',
      '-sn',
      '-dn',
      '-map_metadata',
      '-1',
      '-map_metadata:s:v',
      '-1',
      '-map_metadata:s:a',
      '-1',
      '-map_chapters',
      '-1',
      // A full re-encode, never a stream copy: a copy would carry the source bitstream's own embedded user data
      // (SEI messages and similar) into the published file. Same size and frame rate as the source; only the
      // dimensions are rounded down to even numbers, which the encoder requires.
      '-vf',
      'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-pix_fmt',
      'yuv420p',
      ...(format === 'webm'
        ? ['-c:v', 'libvpx-vp9', '-crf', '30', '-b:v', '0', '-deadline', 'good', '-cpu-used', '5', '-row-mt', '1', '-c:a', 'libopus', '-b:a', '128k']
        : [
            '-c:v',
            'libx264',
            '-preset',
            'veryfast',
            '-crf',
            '21',
            // No SEI messages at all in the output (the encoder's own settings message, and any user data or
            // caption data), and no closed-caption data lifted from the source.
            '-bsf:v',
            'filter_units=remove_types=6',
            '-a53cc',
            '0',
            '-c:a',
            'aac',
            '-b:a',
            '160k',
          ]),
      '-fflags',
      '+bitexact',
      '-flags:v',
      '+bitexact',
      '-flags:a',
      '+bitexact',
      ...(format === 'webm' ? [] : ['-movflags', '+faststart']),
      '-f',
      format,
      outputPath,
    ];
    try {
      await this.run(this.config.ffmpegPath, args, this.config.ffmpegTimeoutMs);
    } catch (err) {
      // Whatever the reason the run stopped, what it wrote is not a finished file.
      await rm(outputPath, { force: true }).catch(() => undefined);
      if (this.isToolMissing(err)) throw new ServiceUnavailableException(VIDEO_UNAVAILABLE_MESSAGE);
      if ((err as ErrnoError).timedOut) throw new ProcessingTimeoutError();
      throw new UnprocessableMediaError('The video could not be processed.');
    }
  }

  async measureDecodedDuration(inputPath: string): Promise<number> {
    try {
      // Decodes the first video stream to nowhere and reads how far the decoder got from the progress report.
      const { stdout } = await this.run(
        this.config.ffmpegPath,
        ['-nostdin', '-v', 'error', '-nostats', '-i', inputPath, '-map', '0:v:0', '-an', '-sn', '-dn', '-f', 'null', '-progress', 'pipe:1', '-'],
        this.config.ffmpegTimeoutMs,
      );
      let micros = Number.NaN;
      for (const line of stdout.toString('utf8').split('\n')) {
        if (line.startsWith('out_time_us=')) micros = Number(line.slice('out_time_us='.length).trim());
      }
      const seconds = micros / 1_000_000;
      if (!Number.isFinite(seconds) || seconds <= 0) throw new UnprocessableMediaError('No video could be decoded.');
      return seconds;
    } catch (err) {
      if (err instanceof UnprocessableMediaError) throw err;
      if (this.isToolMissing(err)) throw new ServiceUnavailableException(VIDEO_UNAVAILABLE_MESSAGE);
      if ((err as ErrnoError).timedOut) throw new ProcessingTimeoutError();
      throw new UnprocessableMediaError('The video could not be read.');
    }
  }

  async extractFrames(inputPath: string, timesSeconds: readonly number[]): Promise<Buffer[]> {
    const frames: Buffer[] = [];
    for (const t of timesSeconds) {
      let frame = await this.frameAt(inputPath, t);
      // A time at the very end of a clip can land past its last decodable frame: look a little earlier once.
      if (frame.length === 0 && t > 0) frame = await this.frameAt(inputPath, Math.max(0, t - 1));
      if (frame.length === 0) throw new Error(`No frame could be extracted at ${t}s`);
      frames.push(frame);
    }
    return frames;
  }

  private async frameAt(inputPath: string, t: number): Promise<Buffer> {
    const { stdout } = await this.run(
      this.config.ffmpegPath,
      [
        '-nostdin',
        '-v',
        'error',
        '-ss',
        String(t),
        '-i',
        inputPath,
        '-frames:v',
        '1',
        '-vf',
        "scale='min(1280,iw)':-2",
        '-f',
        'image2pipe',
        '-vcodec',
        'mjpeg',
        '-q:v',
        '4',
        'pipe:1',
      ],
      FRAME_TIMEOUT_MS,
    );
    return stdout;
  }

  // ---- images -----------------------------------------------------------------------------------

  async sanitizeImage(inputPath: string, contentType: SanitizableImageType): Promise<SanitizedImage> {
    try {
      if (contentType === 'image/gif') {
        // The staff media library accepts GIF. Re-encoded frame by frame, which drops comment and application
        // extension blocks along with every other piece of metadata.
        const { data, info } = await sharp(inputPath, { limitInputPixels: PIXEL_LIMIT, failOn: 'error', animated: true })
          .gif()
          .toBuffer({ resolveWithObject: true });
        return { buffer: data, contentType, width: info.width, height: info.height };
      }
      // rotate() applies EXIF orientation to the pixels; sharp then drops ALL metadata by default (no
      // withMetadata()), so the output carries no EXIF/GPS/XMP/IPTC. limitInputPixels bounds the decode.
      const pipeline = sharp(inputPath, { limitInputPixels: PIXEL_LIMIT, failOn: 'error' }).rotate();
      const encoded =
        contentType === 'image/png'
          ? pipeline.png()
          : contentType === 'image/webp'
            ? pipeline.webp({ quality: 90 })
            : pipeline.jpeg({ quality: 90, mozjpeg: true });
      const { data, info } = await encoded.toBuffer({ resolveWithObject: true });
      return { buffer: data, contentType, width: info.width, height: info.height };
    } catch {
      throw new UnprocessableMediaError('The image could not be read.');
    }
  }

  async shrinkForModeration(image: Buffer, maxBytes: number): Promise<Buffer> {
    if (image.length <= maxBytes) return image;
    let edge = 2048;
    let quality = 80;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const out = await sharp(image, { limitInputPixels: PIXEL_LIMIT })
        .rotate()
        .resize({ width: edge, height: edge, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality })
        .toBuffer();
      if (out.length <= maxBytes) return out;
      edge = Math.floor(edge * 0.7);
      quality = Math.max(40, quality - 10);
    }
    throw new Error('The image could not be reduced to the moderation size limit.');
  }
}
