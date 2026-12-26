// Bounded page-owned capture. Neither function uploads or sends its candidate.
import type { RegisteredSensorHandle } from '@tendriller/core/contract';

const AUDIO_TYPES = Object.freeze(['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/wav'] as const);
export { AUDIO_TYPES };

/** What capture uses of `window.tendril`. */
export interface SensorHost {
  sensors: Pick<Window['tendril']['sensors'], 'register'>;
}

export type AudioRecorder = EventTarget & Pick<MediaRecorder, 'state' | 'mimeType' | 'start' | 'stop'>;

export interface AudioRecorderClass {
  new (stream: MediaStream, options: MediaRecorderOptions): AudioRecorder;
  isTypeSupported(type: string): boolean;
}

const cancelled = (): DOMException => new DOMException('Capture cancelled.', 'AbortError');
const trusted = (event: { isTrusted?: boolean } | null | undefined): void => {
  if (event?.isTrusted !== true) throw Error('Capture requires a trusted local action.');
};
const stopTracks = (stream: MediaStream | null | undefined): void => {
  for (const track of stream?.getTracks() ?? []) if (track.readyState !== 'ended') track.stop();
};
const bounded = (max: number): void => {
  if (!Number.isSafeInteger(max) || max < 1 || max > 8 * 1024 * 1024) throw RangeError('Choose an evidence limit up to 8 MiB.');
};

/** `promise`, rejected early when `signal` aborts. */
function owned<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => { signal.removeEventListener('abort', abort); reject(signal.reason ?? cancelled()); };
    signal.addEventListener('abort', abort, { once: true });
    promise.then(
      value => { signal.removeEventListener('abort', abort); resolve(value); },
      error => { signal.removeEventListener('abort', abort); reject(error); },
    );
    if (signal.aborted) abort();
  });
}

export interface CaptureScreenFrameOptions {
  tendril: SensorHost;
  mediaDevices?: Partial<Pick<MediaDevices, 'getDisplayMedia'>>;
  document?: Document;
  signal?: AbortSignal;
  maxBytes?: number;
  maxEdge?: number;
  onStatus?: (phase: string) => void;
}

export async function captureScreenFrame(
  event: { isTrusted: boolean },
  {
    tendril,
    mediaDevices = globalThis.navigator?.mediaDevices,
    document = globalThis.document,
    signal,
    maxBytes = 8 * 1024 * 1024,
    maxEdge = 1280,
    onStatus = () => {},
  }: CaptureScreenFrameOptions,
): Promise<Blob> {
  trusted(event);
  bounded(maxBytes);
  if (!Number.isSafeInteger(maxEdge) || maxEdge < 1 || maxEdge > 4096) throw RangeError('Invalid frame dimensions.');
  if (document?.visibilityState !== 'visible' || !mediaDevices?.getDisplayMedia) throw Error('Screen capture is unavailable here. Choose a file or text.');
  let stream: MediaStream | null | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let canvas: HTMLCanvasElement | undefined;
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  const release = (): void => { stopTracks(stream); stream = null; video.pause?.(); video.srcObject = null; };
  const handle = tendril.sensors.register({
    kind: 'screen_capture',
    label: 'One reviewed screen frame',
    state: 'pending',
    stop() { release(); onStatus('stopped'); },
  });
  const hidden = (): void => { if (document.visibilityState !== 'visible') handle.unregister(); };
  document.addEventListener('visibilitychange', hidden);
  const stop = (): void => handle.unregister();
  signal?.addEventListener('abort', stop, { once: true });
  if (signal?.aborted) stop();
  try {
    handle.signal.throwIfAborted();
    onStatus('requesting');
    // The chooser runs in this original trusted event stack.
    const acquisition = mediaDevices.getDisplayMedia({ video: true, audio: false });
    const granted = await owned(acquisition.then(value => {
      if (handle.signal.aborted) { stopTracks(value); throw cancelled(); }
      return value;
    }), handle.signal);
    stream = granted;
    handle.signal.throwIfAborted();
    handle.setState('active');
    video.srcObject = granted;
    const ready = new Promise<void>((resolve, reject) => {
      timer = setTimeout(() => reject(Error('The screen did not provide a frame. Try again or choose a file.')), 10_000);
      Promise.resolve(video.play()).then(resolve, reject);
    });
    await owned(ready, handle.signal);
    clearTimeout(timer);
    onStatus('capturing');
    if (!(video.videoWidth > 0 && video.videoHeight > 0)) throw Error('The selected screen has no frame yet.');
    const frame = canvas = document.createElement('canvas');
    const scale = Math.min(1, maxEdge / Math.max(video.videoWidth, video.videoHeight));
    frame.width = Math.max(1, Math.round(video.videoWidth * scale));
    frame.height = Math.max(1, Math.round(video.videoHeight * scale));
    const context = frame.getContext('2d');
    if (!context) throw Error('Frame encoding is unavailable.');
    context.drawImage(video, 0, 0, frame.width, frame.height);
    release(); // Capture has ended before encoding or review.
    const encoded = new Promise<Blob>((resolve, reject) => {
      timer = setTimeout(() => reject(Error('Frame encoding timed out.')), 10_000);
      frame.toBlob(blob => blob ? resolve(blob) : reject(Error('No screen frame was encoded.')), 'image/jpeg', 0.85);
    });
    const blob = await owned(encoded, handle.signal);
    handle.signal.throwIfAborted();
    if (!blob.size || blob.size > maxBytes || blob.type !== 'image/jpeg') throw Error('The screen frame exceeds the supported evidence budget.');
    onStatus('review');
    return blob;
  } finally {
    clearTimeout(timer);
    release();
    handle.unregister();
    document.removeEventListener('visibilitychange', hidden);
    signal?.removeEventListener('abort', stop);
    if (canvas) canvas.width = canvas.height = 0;
  }
}

export interface CreateAudioClipOptions {
  tendril: SensorHost;
  mediaDevices?: Partial<Pick<MediaDevices, 'getUserMedia'>>;
  Recorder?: AudioRecorderClass;
  document?: Document;
  maxBytes?: number;
  maxDurationMs?: number;
  onStatus?: (phase: string) => void;
  schedule?: (run: () => void, ms: number) => unknown;
  cancel?: (timer: unknown) => void;
}

export function createAudioClip({
  tendril,
  mediaDevices = globalThis.navigator?.mediaDevices,
  Recorder = globalThis.MediaRecorder,
  document = globalThis.document,
  maxBytes = 8 * 1024 * 1024,
  maxDurationMs = 15_000,
  onStatus = () => {},
  schedule = setTimeout,
  cancel = clearTimeout as (timer: unknown) => void,
}: CreateAudioClipOptions) {
  bounded(maxBytes);
  if (!Number.isSafeInteger(maxDurationMs) || maxDurationMs < 1 || maxDurationMs > 30_000) throw RangeError('Choose an audio duration up to 30 seconds.');
  let handle: RegisteredSensorHandle | null = null;
  let finishCurrent: (() => void) | null = null;
  let disposed = false;
  const stop = (): void => handle?.unregister();
  const hidden = (): void => { if (document?.visibilityState !== 'visible') stop(); };
  document?.addEventListener('visibilitychange', hidden);
  return {
    async start(event: { isTrusted: boolean }): Promise<Blob> {
      trusted(event);
      if (disposed || handle) throw Error('Finish or discard the current clip first.');
      if (document?.visibilityState !== 'visible' || !mediaDevices?.getUserMedia || !Recorder) throw Error('Audio capture is unavailable here. Choose a file or text.');
      const mimeType = AUDIO_TYPES.find(type => Recorder.isTypeSupported(type));
      if (!mimeType) throw Error('No supported bounded audio format. Choose a file or text.');
      let stream: MediaStream | undefined;
      let recorder: AudioRecorder | undefined;
      let timer: unknown;
      let chunks: Blob[] = [];
      let failure: Error | undefined;
      let total = 0, settled = false;
      let finish!: (blob: Blob) => void;
      let reject!: (reason: unknown) => void;
      const completed = new Promise<Blob>((yes, no) => { finish = yes; reject = no; });
      void completed.catch(() => {});
      const current = tendril.sensors.register({
        kind: 'microphone',
        label: 'Reviewed audio clip',
        state: 'pending',
        stop() {
          cancel(timer);
          if (!settled) { settled = true; chunks = []; reject(cancelled()); }
          if (recorder?.state !== 'inactive') recorder?.stop();
          stopTracks(stream);
          if (handle === current) { handle = null; finishCurrent = null; }
          onStatus('stopped');
        },
      });
      handle = current;
      onStatus('requesting');
      const end = (): void => {
        if (current.signal.aborted || !recorder || recorder.state === 'inactive') return;
        cancel(timer);
        recorder.stop();
        stopTracks(stream);
        onStatus('finishing');
      };
      finishCurrent = end;
      try {
        const acquisition = mediaDevices.getUserMedia({ audio: true, video: false });
        const granted = await owned(acquisition.then(value => {
          if (current.signal.aborted) { stopTracks(value); throw cancelled(); }
          return value;
        }), current.signal);
        stream = granted;
        current.signal.throwIfAborted();
        const active = recorder = new Recorder(granted, { mimeType, audioBitsPerSecond: 64_000 });
        active.addEventListener('dataavailable', received => {
          const blobEvent = received as BlobEvent;
          if (settled || current.signal.aborted || !blobEvent.data?.size) return;
          total += blobEvent.data.size;
          if (total > maxBytes) { failure = Error('The audio clip exceeds the evidence byte budget.'); chunks = []; end(); }
          else if (!failure) chunks.push(blobEvent.data);
        });
        active.addEventListener('error', () => {
          failure = Error('The audio recorder failed.');
          end();
          if (!settled) { settled = true; reject(failure); }
        });
        active.addEventListener('stop', () => {
          stopTracks(stream);
          if (settled) return;
          settled = true;
          const blob = new Blob(chunks, { type: active.mimeType || mimeType });
          chunks = [];
          if (failure || !blob.size || blob.size > maxBytes || !(AUDIO_TYPES as readonly string[]).includes(blob.type.split(';', 1)[0] ?? '')) {
            reject(failure ?? Error('No usable audio was captured.'));
          } else { onStatus('review'); finish(blob); }
        }, { once: true });
        active.start(250);
        current.setState('active');
        onStatus('recording');
        timer = schedule(end, maxDurationMs);
        return await owned(completed, current.signal);
      } finally {
        cancel(timer);
        current.unregister();
        stopTracks(stream);
      }
    },
    finish(): void { finishCurrent?.(); }, // Stops acquisition and produces a local candidate.
    cancel: stop, // Discards; Stop sensors and visibility changes take this path.
    dispose(): void {
      if (disposed) return;
      stop();
      disposed = true;
      document?.removeEventListener('visibilitychange', hidden);
    },
  };
}
