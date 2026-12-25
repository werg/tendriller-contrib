// Shared browser (?view=browser): everyone in the call runs their own live copy of one website and can act
// in it. It loads through one person's computer and goes to the others over the call's direct links; what
// people do is kept in the call's log. The view and topic come from the public @chronolog/browser package.
import { mountSharedBrowser } from '@chronolog/browser/viewer';
import { BROWSER_TOPIC } from '@chronolog/browser/domain';

/**
 * What the call page hands a shared view as `ctx.app`.
 * @typedef {object} CallApp
 * @property {import('@tendriller/core/browser-owner').BrowserPageSession} [session]
 * @property {import('@tendriller/core/browser-owner').BrowserOwnerAttachment['rtc']} [rtc]
 * @property {import('@tendriller/kit/ui/call-room').MediaRoom} [room]
 */

/**
 * @param {HTMLElement | ShadowRoot} root
 * @param {import('@tendriller/core/contract').SlotContext<CallApp>} ctx
 */
export function mount(root, ctx) {
  const { session, rtc, room } = ctx.app ?? {};
  const place = document.createElement('div');
  place.style.height = 'min(76vh, 760px)';
  root.append(place);
  if (!session?.submit) { place.textContent = 'Join from the call page to use the shared browser.'; return () => {}; }
  const snapshot = () => room?.snapshot?.();
  const view = mountSharedBrowser(place, /** @type {Parameters<typeof mountSharedBrowser>[1]} */ ({
    session,
    links: rtc ?? null,
    topic: BROWSER_TOPIC,
    label: snapshot()?.displayName ?? '',
    nameOf: (/** @type {string} */ device) => (snapshot()?.humans ?? []).find(p => p.peerId === device)?.displayName,
    command: 'tendril share https://example.com',
  }));
  const off = room?.subscribe?.(() => view.update()) ?? (() => {});
  return () => { off(); view.destroy(); };
}
