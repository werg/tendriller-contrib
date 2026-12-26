import { captureScreenFrame, createAudioClip } from './capture.ts';
import type { SensorHost } from './capture.ts';
import { createObservationReview } from './observation.ts';
import type { CreateObservationReviewOptions } from './observation.ts';
import type { CapabilityReport } from '@tendriller/core/contract';

/**
 * Render a validated request in an authored element. Nothing starts on mount.
 * Keep one visible request card at a time; subsequent requests may wait/expire.
 */
export type CardRuntime = SensorHost & {
  capabilities(keys: string[]): Promise<Pick<CapabilityReport, 'capabilities'>>;
};

export interface MountObservationCardOptions {
  container: Element;
  tendril: CardRuntime;
  session: CreateObservationReviewOptions['session'];
  request: CreateObservationReviewOptions['request'] & { question: string };
  retainEvidence?: CreateObservationReviewOptions['retainEvidence'];
  document?: Document;
}

export function mountObservationCard({ container, tendril, session, request, retainEvidence, document = globalThis.document }: MountObservationCardOptions) {
  const element = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string): HTMLElementTagNameMap[K] => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  };
  const heading = element('h3', 'Observation requested'), question = element('p', request.question);
  const disclosure = element('p', 'Capture stays in this page until you review and Send. Application members can receive shared evidence.');
  const status = element('p', 'Choose a file, type a description, or start an optional capture.');
  status.setAttribute('role', 'status');
  const label = element('label', 'Your description '), text = element('textarea');
  text.maxLength = 2000;
  label.append(text);
  const fileLabel = element('label', 'Choose evidence '), file = element('input');
  file.type = 'file';
  file.accept = 'image/jpeg,image/png,image/webp,audio/webm,audio/mp4,audio/ogg,audio/wav';
  fileLabel.append(file);
  const screen = element('button', 'Capture screen frame'), record = element('button', 'Start audio clip'), finish = element('button', 'Finish clip');
  const discard = element('button', 'Discard'), send = element('button', 'Send reviewed response'), preview = element('div');
  const keepLabel = element('label', ' Retain this evidence in the application'), keep = element('input');
  keep.type = 'checkbox';
  keepLabel.prepend(keep);
  keepLabel.hidden = !retainEvidence;
  for (const button of [screen, record, finish, discard, send]) button.type = 'button';
  screen.hidden = record.hidden = true;
  finish.disabled = true;
  container.append(heading, question, disclosure, label, fileLabel, screen, record, finish, preview, keepLabel, discard, send, status);
  let url: string | null = null;
  let screenStop: AbortController | null = null;
  let disposed = false, revision = 0, capturing = false, sending = false;
  let capabilities: CapabilityReport['capabilities'] = {};
  const review = createObservationReview({
    session,
    request,
    retainEvidence,
    onStatus(value) {
      status.textContent = value.phase === 'uncertain'
        ? 'Delivery is uncertain. Inspect the original operation before sending again: ' + value.operationId
        : 'Response: ' + value.phase;
      updateControls();
    },
  });
  const audio = createAudioClip({
    tendril,
    document,
    onStatus(phase) {
      status.textContent = 'Audio: ' + phase;
      finish.disabled = phase !== 'recording';
    },
  });
  function updateControls(): void {
    const locked = disposed || sending || !['review', 'error'].includes(review.snapshot().phase);
    file.disabled = discard.disabled = keep.disabled = text.disabled = locked;
    send.disabled = locked || capturing;
    const routes: [HTMLButtonElement, string][] = [[screen, 'screen_capture'], [record, 'microphone']];
    for (const [button, key] of routes) {
      const input = capabilities[key];
      button.hidden = !input?.available;
      button.disabled = locked || capturing || !input?.available || input.permission === 'denied';
    }
    if (locked || !capturing) finish.disabled = true;
  }
  updateControls();
  const clearPreview = (): void => { if (url) URL.revokeObjectURL(url); url = null; preview.replaceChildren(); };
  const candidate = (blob: Blob, observedAt: number | null = null): void => {
    review.setCandidate(blob, { observedAt });
    clearPreview();
    url = URL.createObjectURL(blob);
    const node = element(blob.type.startsWith('audio/') ? 'audio' : 'img');
    node.src = url;
    if (node.tagName === 'AUDIO') (node as HTMLAudioElement).controls = true;
    else (node as HTMLImageElement).alt = 'Review the exact outgoing screen or image.';
    preview.append(node);
    status.textContent = 'Review this candidate, then Send or Discard. Nothing has been shared.';
  };
  const onError = (failure: Error): void => { if (!disposed && failure.name !== 'AbortError') status.textContent = failure.message; };
  const cancelCapture = (): void => { revision++; screenStop?.abort(); screenStop = null; audio.cancel(); capturing = false; updateControls(); };
  const run = (event: Event, capture: (event: Event) => Promise<Blob>): void => {
    if (capturing || sending || disposed) return;
    const ticket = ++revision;
    capturing = true;
    updateControls();
    // capture(event) executes now, not in a Promise callback, preserving activation.
    void capture(event)
      .then(blob => { if (!disposed && ticket === revision) candidate(blob, Date.now()); })
      .catch(failure => { if (ticket === revision) onError(failure as Error); })
      .finally(() => { if (ticket === revision) { capturing = false; updateControls(); } });
  };
  screen.addEventListener('click', event => run(event, localEvent => {
    screenStop = new AbortController();
    return captureScreenFrame(localEvent, { tendril, document, signal: screenStop.signal, onStatus: phase => { status.textContent = 'Screen: ' + phase; } });
  }));
  record.addEventListener('click', event => run(event, localEvent => audio.start(localEvent)));
  finish.addEventListener('click', () => audio.finish());
  file.addEventListener('change', () => {
    if (sending) return;
    cancelCapture();
    try { if (file.files?.[0]) candidate(file.files[0]); } catch (failure) { onError(failure as Error); }
  });
  discard.addEventListener('click', () => {
    if (sending) return;
    cancelCapture();
    void review.discard().then(() => { clearPreview(); text.value = ''; send.disabled = true; }, onError);
  });
  send.addEventListener('click', event => {
    if (capturing || sending || disposed) return;
    sending = true;
    updateControls();
    void review.send(event, { text: text.value, keep: keep.checked }).catch(onError).finally(() => {
      sending = false;
      updateControls();
    });
  });
  void tendril.capabilities(['screen_capture', 'microphone']).then(
    report => {
      if (disposed) return;
      capabilities = report.capabilities;
      updateControls();
    },
    () => { if (!disposed) status.textContent = 'Use a file or typed response; optional capture could not be checked.'; },
  );
  return {
    review,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      cancelCapture();
      audio.dispose();
      if (['review', 'preparing', 'error'].includes(review.snapshot().phase)) void review.discard().catch(() => {});
      clearPreview();
      container.replaceChildren();
    },
  };
}
