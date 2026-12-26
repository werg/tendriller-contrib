import test from 'node:test';
import assert from 'node:assert/strict';
import { createObservationReview } from '../snippets/observation.ts';
import type { ReviewSession, SessionIdentity } from '../snippets/observation.ts';
import { gesture, deferred, tick, standIn } from '../../../test/sensor-fixtures.ts';

const reference = { profile: 'authored-content-v1', applicationId: 'ab'.repeat(32), id: 'cd'.repeat(32), epoch: 0, bytes: 5, mediaType: 'image/jpeg' };
const request = Object.freeze({ requestId: 'review-1', requester: '11'.repeat(1952), recipient: '22'.repeat(1952), expiresAt: 20000 });

test('cancellation while commit is in flight discards committed current-format content and never dispatches', async () => {
  const committed = deferred<typeof reference>();
  const discards: unknown[] = [];
  const sends: unknown[][] = [];
  const session = standIn<ReviewSession & SessionIdentity>({
    identity: { publicKey: request.recipient },
    applicationId: reference.applicationId,
    content: {
      async stage() {
        return {
          async write() {},
          commit: () => committed.promise,
          async discard() { throw Error('Committed content requires content.discard(reference)'); },
        };
      },
      async discard(value: unknown) { discards.push(value); },
    },
    signals: { async send(...args: unknown[]) { sends.push(args); } },
  });
  const review = createObservationReview({ session, request, now: () => 1000 });
  review.setCandidate(new Blob(['photo'], { type: 'image/jpeg' }));
  const pending = review.send(gesture);
  await tick();
  await review.discard();
  committed.resolve(reference);
  await assert.rejects(pending, { name: 'AbortError' });
  assert.deepEqual(discards, [reference]);
  assert.deepEqual(sends, []);
});
