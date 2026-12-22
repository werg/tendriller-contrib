// The peer UI imports the deployment bootstrap that the packed run generates beside it.
import type { PageSession } from '@tendriller/core/page-session';
import type { BoundApplicationSession } from '@chronolog/peer-session';
export const applicationReady: Promise<PageSession<BoundApplicationSession>>;
