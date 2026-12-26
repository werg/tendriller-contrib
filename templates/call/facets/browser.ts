// Shared browser (?view=browser): everyone in the call runs their own live copy of one website and can act
// in it. It loads through one person's computer and goes to the others over the call's direct links; what
// people do is kept in the call's log. The view and topic come from the public @chronolog/browser package.
import { mountSharedBrowser } from '@chronolog/browser/viewer';
import { BROWSER_TOPIC } from '@chronolog/browser/domain';
import type { BrowserOwnerAttachment, BrowserPageSession } from '@tendriller/core/browser-owner';
import type { SlotContext } from '@tendriller/core/contract';
import type { MediaRoom } from '@tendriller/kit/ui/call-room';

/** What the call page hands a shared view as `ctx.app`. */
export interface CallApp {
  session?: BrowserPageSession;
  rtc?: BrowserOwnerAttachment['rtc'];
  room?: MediaRoom;
}

export function mount(root: HTMLElement | ShadowRoot, ctx: SlotContext<CallApp>): () => void {
  const { session, rtc, room } = ctx.app ?? {};
  const place = document.createElement('div');
  place.style.height = 'min(76vh, 760px)';
  root.append(place);
  if (!session?.submit) { place.textContent = 'Join from the call page to use the shared browser.'; return () => {}; }
  const snapshot = () => room?.snapshot?.();
  const view = mountSharedBrowser(place, {
    session,
    links: rtc ?? null,
    topic: BROWSER_TOPIC,
    label: snapshot()?.displayName ?? '',
    nameOf: (device: string) => (snapshot()?.humans ?? []).find(p => p.peerId === device)?.displayName,
    command: 'tendril share https://example.com',
  } as Parameters<typeof mountSharedBrowser>[1]);
  const off = room?.subscribe?.(() => view.update()) ?? (() => {});
  return () => { off(); view.destroy(); };
}
