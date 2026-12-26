import type { BrowserOwnerAttachment, BrowserPageSession } from '@tendriller/core/browser-owner';
import type { MediaRoom } from '@tendriller/kit/ui/call-room';

/** What the call page hands a shared view (`facets/*.ts`) as `ctx.app`. */
export interface CallApp {
  session?: BrowserPageSession;
  rtc?: BrowserOwnerAttachment['rtc'];
  room?: MediaRoom;
  callId?: string;
}
