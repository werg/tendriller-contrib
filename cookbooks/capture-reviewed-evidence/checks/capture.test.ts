import test from 'node:test';
import assert from 'node:assert/strict';
import { captureScreenFrame, createAudioClip } from '../snippets/capture.ts';
import { createObservationReview, validateObservationRequest, observeRequests } from '../snippets/observation.ts';
import type { ReviewSession } from '../snippets/observation.ts';
import type { Signals } from '@tendriller/core/signals';
import type { ContentUpload } from '@chronolog/peer-session';
import { runtimeFixture, pageFixture, trackFixture, gesture, deferred, tick, standIn } from '../../../test/sensor-fixtures.ts';

const streamOf = (track: unknown): MediaStream => standIn<MediaStream>({ getTracks: () => [track] });

function screenDocument(track: { readyState: string }) {
  const document = pageFixture();
  document.createElement = ((tag: string) =>
    tag === 'video'
      ? { muted: false, videoWidth: 1920, videoHeight: 1080, play: async () => {}, pause() {} }
      : {
          getContext: () => ({ drawImage() {} }),
          toBlob(callback: BlobCallback) {
            assert.equal(track.readyState, 'ended');
            callback(new Blob(['frame'], { type: 'image/jpeg' }));
          },
        }) as unknown as Document['createElement'];
  return document;
}

test('screen capture requires a gesture, bounds its frame and stops before encoding/review', async () => {
  const track = trackFixture(), runtime = runtimeFixture(), document = screenDocument(track);
  let acquisitions = 0;
  const options = {
    tendril: runtime,
    document,
    mediaDevices: {
      getDisplayMedia(opts?: DisplayMediaStreamOptions) {
        acquisitions++;
        assert.equal(opts?.audio, false);
        return Promise.resolve(streamOf(track));
      },
    },
  };
  await assert.rejects(captureScreenFrame({ isTrusted: false }, options), /trusted/);
  assert.equal(acquisitions, 0);
  const blob = await captureScreenFrame(gesture, options);
  assert.equal(blob.type, 'image/jpeg');
  assert.equal(track.stops, 1);
  assert.equal(runtime.resources.size, 0);
});

test('Stop rejects a pending screen chooser and closes a late stream', async () => {
  const runtime = runtimeFixture(), grant = deferred<MediaStream>(), track = trackFixture();
  const pending = captureScreenFrame(gesture, {
    tendril: runtime,
    document: screenDocument(track),
    mediaDevices: { getDisplayMedia: () => grant.promise },
  });
  assert.deepEqual(runtime.sensors.status().pending, ['screen_capture']);
  runtime.sensors.stopAll();
  await assert.rejects(pending, { name: 'AbortError' });
  grant.resolve(streamOf(track));
  await tick();
  assert.equal(track.stops, 1);
});

class Recorder extends EventTarget {
  static instances: Recorder[] = [];
  static isTypeSupported = (type: string): boolean => type === 'audio/webm';
  mimeType: string;
  state: RecordingState;

  constructor(_stream: MediaStream, { mimeType = '' }: MediaRecorderOptions) {
    super();
    this.mimeType = mimeType + ';codecs=opus';
    this.state = 'inactive';
    Recorder.instances.push(this);
  }
  start(ms: number): void {
    assert.equal(ms, 250);
    this.state = 'recording';
  }
  emit(bytes: number): void {
    const event = new Event('dataavailable') as Event & { data?: Blob };
    event.data = new Blob([new Uint8Array(bytes)]);
    this.dispatchEvent(event);
  }
  stop(): void {
    if (this.state === 'inactive') return;
    this.state = 'inactive';
    queueMicrotask(() => this.dispatchEvent(new Event('stop')));
  }
}

function latestRecorder(): Recorder {
  const recorder = Recorder.instances.at(-1);
  assert(recorder, 'No recorder was created.');
  return recorder;
}

test('audio auto-finishes at the duration cap, returns reviewed bytes and releases its track', async () => {
  const runtime = runtimeFixture(), track = trackFixture();
  let timer: () => void = () => { assert.fail('No timer was scheduled.'); };
  let duration: number | undefined;
  const audio = createAudioClip({
    tendril: runtime,
    document: pageFixture(),
    Recorder,
    mediaDevices: { getUserMedia: async () => streamOf(track) },
    maxDurationMs: 1234,
    schedule(fn, ms) { timer = fn; duration = ms; },
    cancel() {},
  });
  const pending = audio.start(gesture);
  await tick();
  latestRecorder().emit(10);
  timer();
  const blob = await pending;
  assert.equal(duration, 1234);
  assert.equal(blob.size, 10);
  assert.equal(blob.type, 'audio/webm;codecs=opus');
  assert.equal(track.stops, 1);
  audio.dispose();
});

test('audio byte overflow and visibility cancellation never yield a candidate', async () => {
  const runtime = runtimeFixture(), document = pageFixture(), track = trackFixture();
  const options = { tendril: runtime, document, Recorder, mediaDevices: { getUserMedia: async () => streamOf(track) }, maxBytes: 5 };
  const audio = createAudioClip(options), pending = audio.start(gesture);
  await tick();
  latestRecorder().emit(6);
  await assert.rejects(pending, /byte budget/);
  audio.dispose();
  const second = createAudioClip({ ...options, document: pageFixture() }), cancelled = second.start(gesture);
  await tick();
  runtime.sensors.stopAll();
  await assert.rejects(cancelled, { name: 'AbortError' });
  second.dispose();
});

test('audio late grant after cancellation is closed without creating a recorder', async () => {
  const runtime = runtimeFixture(), grant = deferred<MediaStream>(), track = trackFixture(), before = Recorder.instances.length;
  const audio = createAudioClip({ tendril: runtime, document: pageFixture(), Recorder, mediaDevices: { getUserMedia: () => grant.promise } });
  const pending = audio.start(gesture);
  audio.cancel();
  await assert.rejects(pending, { name: 'AbortError' });
  grant.resolve(streamOf(track));
  await tick();
  assert.equal(track.stops, 1);
  assert.equal(Recorder.instances.length, before);
  audio.dispose();
});

const nativeId = '11'.repeat(1952), pageId = '22'.repeat(1952);
const request = { requestId: 'ask-1', requester: nativeId, recipient: pageId, question: 'Show the instrument reading.', expiresAt: 20000 };

function sessionFixture() {
  const writes: { index: number; size: number }[] = [];
  const sends: { topic: string; payload: unknown }[] = [];
  const discards: string[] = [];
  let reference = { profile: 'authored-content-v1', applicationId: 'ab'.repeat(32), id: 'cd'.repeat(32), epoch: 0, bytes: 70000, mediaType: 'image/jpeg' };
  const upload = standIn<ContentUpload>({
    async write(index: number, bytes: Uint8Array) { writes.push({ index, size: bytes.length }); },
    async commit() { return reference; },
    async discard() { discards.push('upload'); },
  });
  return {
    applicationId: 'ab'.repeat(32),
    identity: { publicKey: pageId },
    writes,
    sends,
    discards,
    upload,
    content: standIn<ReviewSession['content']>({
      async stage({ bytes, mediaType }: { bytes: number; mediaType: string }) {
        reference = { ...reference, bytes, mediaType };
        return upload;
      },
      async discard(ref: { id: string }) { discards.push(ref.id); },
    }),
    signals: standIn<Pick<Signals, 'send' | 'subscribe'>>({
      async send(topic: string, payload: unknown) { sends.push({ topic, payload }); },
      async *subscribe() {},
    }),
  };
}

test('agent requests are bounded, addressed, expiring, authenticated and only render a card', async () => {
  const session = sessionFixture(), payload = { ...request, requester: undefined }, base = { authorId: nativeId, scope: session.applicationId, expiresAtMs: 20000, payload };
  assert.ok(validateObservationRequest(base, { session, requester: nativeId, now: 1000 }));
  assert.ok(validateObservationRequest({ ...base, payload: { ...payload, question: '\u754c'.repeat(1000) } }, { session, requester: nativeId, now: 1000 }));
  for (const event of [
    { ...base, authorId: 'stranger' }, { ...base, scope: 'other' }, { ...base, expiresAtMs: 1 },
    { ...base, payload: { ...payload, recipient: 'other' } }, { ...base, payload: { ...payload, question: 'x'.repeat(1001) } },
    { ...base, authorId: nativeId.slice(0, -2) + '33' }, { ...base, authorId: nativeId.slice(0, 64) },
    { ...base, payload: { ...payload, recipient: pageId.slice(0, -2) + '33' } },
    { ...base, payload: { ...payload, recipient: pageId.slice(0, 64) } },
    { ...base, payload: { ...payload, extra: 'x'.repeat(8192) } },
  ]) {
    assert.equal(validateObservationRequest(event, { session, requester: nativeId, now: 1000 }), null);
  }
  session.signals.subscribe = () => standIn((async function* () { yield base; yield base; })());
  const cards: unknown[] = [];
  await observeRequests({ session, requester: nativeId, now: () => 1000, onRequest: card => cards.push(card) });
  assert.equal(cards.length, 1);
  assert.equal(session.sends.length, 0);
  assert.equal(session.writes.length, 0);
});

test('agent requests accept a matching 64-hex principal ID when session.identity.id is present', () => {
  const principalId = 'aa'.repeat(32);
  const requesterId = 'bb'.repeat(32);
  const session = { ...sessionFixture(), identity: { id: principalId, publicKey: pageId } };
  const payload = { requestId: 'ask-principal', recipient: principalId, question: 'Read the gauge.', expiresAt: 20000 };
  const base = { authorId: requesterId, scope: session.applicationId, expiresAtMs: 20000, payload };
  const accepted = validateObservationRequest(base, { session, requester: requesterId, now: 1000 });
  assert.ok(accepted);
  assert.equal(accepted.recipient, principalId);
  assert.ok(validateObservationRequest({ ...base, payload: { ...payload, recipient: pageId } }, { session, requester: requesterId, now: 1000 }));
  assert.equal(validateObservationRequest({ ...base, payload: { ...payload, recipient: 'cc'.repeat(32) } }, { session, requester: requesterId, now: 1000 }), null);
  assert.equal(validateObservationRequest({ ...base, payload: { ...payload, recipient: pageId.slice(0, 64) } }, { session, requester: requesterId, now: 1000 }), null);
});

test('review sends exact bounded chunks only after trusted Send and preserves sample time', async () => {
  const session = sessionFixture();
  let now = 1000;
  const review = createObservationReview({ session, request, now: () => now });
  review.setCandidate(new Blob([new Uint8Array(70000)], { type: 'image/jpeg' }), { observedAt: now });
  assert.equal(session.writes.length, 0);
  await assert.rejects(review.send({ isTrusted: false }, { text: 'reading' }), /trusted/);
  now = 2000;
  const response = await review.send(gesture, { text: 'reading' });
  assert.deepEqual(session.writes, [{ index: 0, size: 65536 }, { index: 1, size: 4464 }]);
  const sentReference = response.reference;
  assert(sentReference);
  assert.equal(Object.isFrozen(response), true);
  assert.equal(Object.isFrozen(sentReference), true);
  assert.throws(() => Object.assign(sentReference, { bytes: 1 }), TypeError);
  assert.equal(sentReference.profile, 'authored-content-v1');
  assert.equal(sentReference.applicationId, session.applicationId);
  assert.equal(sentReference.bytes, 70000);
  assert.equal(response.observedAt, 1000);
  assert.equal(response.requestId, 'ask-1');
  assert.equal(response.recipient, nativeId);
  assert.equal(session.discards.length, 0);
  await review.releaseAfterReceipt();
  assert.deepEqual(session.discards, ['cd'.repeat(32)]);
});

test('discard during an in-flight write never sends and explicitly discards staged bytes', async () => {
  const session = sessionFixture(), writing = deferred<void>();
  session.upload.write = () => writing.promise;
  const review = createObservationReview({ session, request, now: () => 1000 });
  review.setCandidate(new Blob(['photo'], { type: 'image/jpeg' }));
  const pending = review.send(gesture);
  await tick();
  await review.discard();
  writing.resolve();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(session.sends.length, 0);
  assert.deepEqual(session.discards, ['upload']);
});

test('retention is an explicit declared callback with stable operation identity; uncertain sends cannot silently duplicate', async () => {
  const session = sessionFixture();
  const retained: { operationId: string }[] = [];
  const review = createObservationReview({ session, request, now: () => 1000, retainEvidence: async value => retained.push(value) });
  session.signals.send = async () => { throw Error('lost route'); };
  await assert.rejects(review.send(gesture, { text: 'typed alternative', keep: true }), /lost route/);
  assert.equal(retained.length, 1);
  assert.equal(retained[0].operationId, review.snapshot().operationId);
  assert.equal(review.snapshot().phase, 'uncertain');
  assert.equal(review.snapshot().retained, true);
  await assert.rejects(review.send(gesture, { text: 'duplicate', keep: true }), /dispatched/);
  await assert.rejects(review.discard(), /dispatched/);
});

test('complete signing identities and multibyte descriptions fit together before retention or signal dispatch', async () => {
  const session = sessionFixture();
  const retained: { operationId: string }[] = [];
  const review = createObservationReview({ session, request, now: () => 1000, retainEvidence: async value => retained.push(value) });
  review.setCandidate(new Blob(['reviewed image'], { type: 'image/jpeg' }));
  await assert.rejects(review.send(gesture, { text: '漢'.repeat(2000), keep: true }), /Shorten the reviewed description/);
  assert.equal(session.sends.length, 0);
  assert.equal(retained.length, 0);
  assert.equal(review.snapshot().retained, false);
  assert.equal(review.snapshot().phase, 'error');
  assert.deepEqual(session.discards, ['cd'.repeat(32)]);
  const text = '漢'.repeat(1500), response = await review.send(gesture, { text, keep: true });
  assert.equal(response.text, text, 'The reviewed description must never be silently truncated.');
  assert.equal(response.recipient, nativeId);
  assert.equal(retained.length, 1);
  assert.equal(session.sends.length, 1);
  assert(new TextEncoder().encode(JSON.stringify(response)).length <= 10_000);
});

test('MediaRecorder codec parameters are normalized for the public content reference', async () => {
  const session = sessionFixture();
  let mediaType: string | undefined;
  session.content.stage = async options => { mediaType = options.mediaType; return session.upload; };
  const review = createObservationReview({ session, request, now: () => 1000 });
  review.setCandidate(new Blob(['audio'], { type: 'audio/webm;codecs=opus' }));
  await review.send(gesture);
  assert.equal(mediaType, 'audio/webm');
});
