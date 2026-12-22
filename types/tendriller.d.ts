// Ambient declarations for the @tendriller/* modules this repository imports. Neither package is on
// the npm registry, so these state the part of each public surface that is used here, written from
// the sources at TENDRILLER_SOURCE. Option names are closed, so a misspelt option is an error;
// results the callers only pass on are `any`. Update them together with TENDRILLER_SOURCE.

declare module '@tendriller/core/signals' {
  export type SignalPayload = null | boolean | number | string | readonly SignalPayload[] | { readonly [key: string]: SignalPayload };
  export interface SignalStream { readonly streamId: string; readonly endpointId?: string; readonly endpointIncarnation?: string; readonly target?: string }
  export interface EphemeralSignal {
    readonly scope: string; readonly authorId: string; readonly sessionId: string; readonly sequence: number;
    readonly topic: string; readonly payload: SignalPayload; readonly issuedAtMs: number; readonly expiresAtMs: number;
    readonly stream?: SignalStream;
  }
  export interface Signals {
    readonly delivery?: 'neighbors' | 'application';
    send(topic: string, payload: SignalPayload, options?: { readonly ttlMs?: number; readonly signal?: AbortSignal; readonly stream?: SignalStream }): Promise<EphemeralSignal>;
    subscribe(options?: {
      readonly topics?: readonly string[];
      readonly streams?: readonly { readonly authorId?: string; readonly sessionId?: string; readonly streamId?: string; readonly endpointId?: string; readonly endpointIncarnation?: string; readonly target?: string }[];
      readonly mode?: 'all' | 'latest';
      readonly signal?: AbortSignal;
    }): AsyncIterable<EphemeralSignal>;
  }
  export interface SignalBinding extends Signals {
    readonly available: boolean;
    ready(): Promise<Signals>;
    install(signals: Signals): void;
  }
  export class SignalError extends Error { readonly code: string; constructor(code: string, message: string) }
  export function createSignalBinding(initial?: Signals): SignalBinding;
}

declare module '@tendriller/core/contract' {
  /** The parts of `window.tendril` this repository uses. */
  export interface RuntimeApi {
    signals: import('@tendriller/core/signals').SignalBinding;
    onEvent(listener: (event: any) => void): () => void;
    [key: string]: any;
  }
}

declare module '@tendriller/core/browser-owner' {
  export function openBrowserOwner(options: {
    workerUrl?: string | URL;
    profileId: string;
    applicationId: string;
    context?: { viewId?: string; documentPath?: string; publicationId?: string; runId?: string };
    configuration?: unknown;
    definition?: unknown;
    createPeerConnection?: (configuration: RTCConfiguration) => unknown;
    signal?: AbortSignal;
    timeoutMs?: number;
    onProgress?: (progress: { readonly elapsedMs: number; readonly stage?: string }) => void;
    retry?: boolean;
    onRetry?: (retry: { readonly attempt: number; readonly delayMs: number; readonly error: unknown }) => void;
    runtime?: unknown;
  }): Promise<any>;
}

declare module '@tendriller/core/log-page' {
  export function bindPageTopics(app: any, options: {
    readonly cas: any;
    readonly imports?: Readonly<Record<string, string>>;
    readonly topics?: Readonly<Record<string, unknown>>;
  }): Promise<number>;
}

declare module '@tendriller/core/os-bridge' {
  export function createOsBridge(options?: {
    session?: unknown; store?: unknown; runtime?: unknown; limits?: unknown; scope?: string;
    deliveryCapability?: unknown; mintPageMount?: unknown; authorizeAgentBranch?: unknown;
  }): any;
}

declare module '@tendriller/core/view-protocol' {
  export function validateChronologView(doc: unknown): { ok: boolean; error?: string };
}

declare module '@tendriller/tools/workspace' {
  export function attachPage(state: any, client: any, ref: any, options?: { handle?: string; bio?: string; signal?: AbortSignal }): Promise<any>;
}

declare module '@tendriller/kit/local' {
  export function slugOf(moduleUrl: string | URL): string;
  export function workspace(): Promise<any>;
}

declare module '@tendriller/kit/native-page' {
  export function openNativePage(context: any, options?: {
    deferInitialBindings?: boolean; deferHandover?: boolean; definition?: unknown; imports?: Readonly<Record<string, string>>;
    topics?: Readonly<Record<string, unknown>>; privateLog?: boolean; groups?: unknown; derive?: unknown; builders?: unknown;
    compute?: unknown; settlement?: unknown; syncIntervalMs?: number; prefetch?: unknown; checkpoints?: { publishEvery: number };
    observations?: unknown;
  }): Promise<any>;
}

declare module '@tendriller/kit/media/call-agent' {
  export function followCall(session: any, options?: {
    callId?: string; handle?: string; bio?: string; mode?: 'transcript' | 'audio'; roster?: unknown; rtc?: unknown;
    decodeOpus?: unknown; defaultSampleRate?: number;
    onUtterance?: (utterance: any) => unknown; onAudioTrack?: (track: any) => unknown; onRosterChange?: (roster: any) => unknown;
    onDataStream?: (stream: any) => unknown; signal?: AbortSignal;
  }): any;
}

declare module '@tendriller/kit/helpers/agent-pipe' {
  export function agentPipe(options?: { module?: string; topic?: string; domain?: unknown }): any;
}

declare module '@tendriller/kit/helpers/boot-fetch' {
  export function loadPublicConfiguration(options?: { url?: URL; [key: string]: unknown }): Promise<any>;
}

declare module '@tendriller/kit/helpers/browser-profile' {
  export function browserProfileId(applicationId: string): string;
}

declare module '@tendriller/kit/helpers/call-domain' {
  export const callCommands: Readonly<Record<'callTranscriptAppend' | 'callNoteAdd', import('@chronolog/peer-session/browser').ApplicationCommand<any>>>;
  export const callQueries: Readonly<Record<'callState' | 'callTranscript', import('@chronolog/peer-session/browser').ApplicationQuery<any, unknown, unknown>>>;
  export const callImports: Readonly<Record<string, string>>;
  export const callBindings: Readonly<{ call: Readonly<{ module: string }> }>;
  export const CALL_REDUCER_SOURCE: string;
}

declare module '@tendriller/kit/helpers/dev-telemetry' {
  export function mountDevTelemetry(options?: { session?: unknown; runtime?: unknown; topic?: string; captureConsoleError?: boolean; maxPerMinute?: number }): any;
}

declare module '@tendriller/kit/helpers/devices-view' {
  export function mountDevices(options: {
    root: Element; session: any; storage?: any; pageUrl?: string; configuration?: any;
    onAttention?: (...args: any[]) => unknown; onAttentionEnd?: (...args: any[]) => unknown; onHomeRecovery?: (...args: any[]) => unknown;
  }): any;
}

declare module '@tendriller/kit/helpers/diagnostics-panel' {
  export function mountDiagnosticsPanel(container: Element, options?: { appName?: string }): any;
  export function registerLifecycleFlush(onFlush: () => unknown, options?: { onError?: (error: unknown) => void; runtime?: unknown }): () => void;
}

declare module '@tendriller/kit/helpers/forks-view' {
  export function mountPageForks(options: {
    root: Element; session: any; configuration?: any; storage?: any;
    onFork?: (...args: any[]) => unknown; onBlueprintExport?: (...args: any[]) => unknown;
  }): any;
}

declare module '@tendriller/kit/helpers/governance' {
  export function mountGovernanceBanner(options: {
    root: Element; session: any; runtime?: unknown; getHostedMcpCount?: () => number; showDefault?: boolean;
  }): any;
}

declare module '@tendriller/kit/helpers/hosted-mcp' {
  export function enableHostedMcp(options: { label: string; signal?: AbortSignal; runtime?: unknown; session?: unknown; fetchImpl?: typeof fetch }): any;
}

declare module '@tendriller/kit/helpers/hybrid-memory' {
  export const DEFAULT_EMBED_DIMS: number;
  export const HYBRID_MEMORY_REDUCER_SOURCE: string;
}

declare module '@tendriller/kit/helpers/operation-view' {
  export function createOperationView(session: any, options?: {
    operationId?: string; onChange?: (state: any) => void; onError?: (error: any) => void; signal?: AbortSignal; observeSessionChanges?: boolean;
  }): any;
}

declare module '@tendriller/kit/helpers/page-element' {
  export function pageElement(selector: string, options?: { root?: ParentNode; runtime?: unknown }): PageElement;
  export function untilLocalOpen(options?: { runtime?: unknown }): Promise<void>;
}

declare module '@tendriller/kit/helpers/page-storage' {
  export function openPageStorage(options?: { profileId?: string; runtime?: unknown }): any;
}

declare module '@tendriller/kit/helpers/persisted-view' {
  export function liveViewKey(name: string): string;
  export function liveViewStorage(profileId: string, options?: { runtime?: unknown }): any;
  export function persistedSnapshot(key: string, profileId: string): Promise<{ revision: any; value: any; stale: boolean }>;
  export function currentSnapshotReads(session: any): any;
  export function syncState(status: any, options?: { stale?: boolean }): any;
  export function zeroRecordState(history: any, options?: { empty?: string; status?: any }): any;
}

declare module '@tendriller/kit/helpers/pinned-interface' {
  export function pinApplicationInterface(source: string, options: {
    topic: string; commands?: Readonly<Record<string, unknown>>; queries?: Readonly<Record<string, unknown>>; diagnosticQuery?: boolean;
  }): string;
}

declare module '@tendriller/kit/helpers/private-rows' {
  export const PRIVATE_GROUPS_TOPIC: string;
  export const privateGroupsTopic: Readonly<{ module: string; export: string }>;
  export function listPrivateGroups(session: any): Promise<any[]>;
  export function createPrivateGroup(session: any, options?: { members?: string[]; admins?: string[] }): Promise<any>;
  export function addPrivateGroupMember(session: any, groupId: string, publicKey: string): Promise<void>;
  export function sealForGroup(session: any, groupId: string, text: string): Promise<string>;
  export function isSealedCell(value: unknown): boolean;
  export function sealedGroupOf(value: string): string;
  export function unsealRows(session: any, rows: any): Promise<any>;
}

declare module '@tendriller/kit/helpers/proposals' {
  export function sqlProposals(options?: {
    sqlTopic?: string; workflowTopic?: string; module?: string; programModule?: string; sqlConfig?: object; workflowConfig?: object;
  }): any;
  export function listPendingProposals(session: any, workflowTopic?: string): Promise<any>;
}

declare module '@tendriller/kit/helpers/submission-state' {
  export function createSubmissionState(onChange?: () => void): any;
}

declare module '@tendriller/kit/helpers/visibility' {
  export function visibilityLabel(visibility: unknown, options?: { names?: object; maxNames?: number }): any;
}

declare module '@tendriller/kit/helpers/wasm-os-setup' {
  export function importWasmOs(file?: string, options?: object): Promise<any>;
}

declare module '@tendriller/kit/ui/call-room' {
  export function mountCallRoom(options?: {
    runtime?: unknown; session?: unknown; attachment?: unknown; container?: Element; callId?: string; title?: string;
    transcription?: string; persistTranscript?: boolean; agentAudio?: string; allowSyntheticGesture?: boolean;
    stage?: unknown; notes?: unknown; loadVoice?: () => Promise<any>;
  }): Promise<any>;
}

declare module '@tendriller/kit/ui/finality' {
  export function listUnresolvedConflicts(session: any, sqlTopic?: string): Promise<any>;
  export function resolveConflictEntry(session: any, options: { sqlTopic?: string; opId: string; resolution?: string }): Promise<any>;
}

declare module '@tendriller/kit/ui/proposal-card' {
  export function renderProposalCard(session: any, item: any, options?: { workflowTopic?: string; onResolved?: (...args: any[]) => unknown }): HTMLElement;
}

declare module '@tendriller/kit/ui/trusted-contacts' {
  export function mountPageRecovery(container: Element, call: any, options?: { onRecovered?: (...args: any[]) => unknown }): Promise<void>;
}

declare module '@tendriller/kit/ui/design' {
  export function adoptDesign(doc?: Document, options?: { accent?: string; theme?: string; page?: boolean }): any;
  export function mountAppShell(container?: HTMLElement, options?: {
    icon?: string; title?: string; subtitle?: string; menu?: any[]; actions?: any[]; menuLabel?: string;
  }): any;
  export function mountSheet(options?: {
    path?: string; title?: string | ((id: string) => string); label?: string;
    render?: (...args: any[]) => unknown; onClose?: (...args: any[]) => unknown;
  }): any;
  export function emptyState(options?: {
    icon?: string; title?: string; body?: string | Node; action?: any; suggestions?: any[]; tone?: string;
  }): HTMLElement;
  export function el(spec: string, props?: any, ...children: any[]): any;
  export function icon(name: string, options?: { label?: string }): SVGSVGElement;
  export function mountCollection(container: Element, options?: {
    items?: any[]; href?: (item: any) => string; toCard?: (item: any) => any; search?: object; filters?: any[]; sorts?: any[];
    layout?: string; empty?: object; noun?: string[]; pageSize?: number; loading?: boolean; label?: string; selected?: unknown;
    onOpen?: (...args: any[]) => unknown;
  }): any;
  export function mountFieldEditor(container: Element, options?: {
    fields?: any; schema?: any; value?: object; agent?: any; context?: (values: any) => any;
    onChange?: (values: any, state: any) => unknown; onSubmit?: (values: any) => unknown;
    submitLabel?: string; cancel?: any; draft?: any; layout?: string;
  }): any;
  export function badge(text: string | number, tone?: string, options?: { dot?: boolean }): HTMLElement;
  export function confirmInPlace(trigger: Element, options?: { message?: string; confirmLabel?: string; cancelLabel?: string; tone?: string }): Promise<boolean>;
  export function toast(message: string, options?: { undo?: () => unknown; action?: any; tone?: string; icon?: string; duration?: number }): any;
  export function mountSmartInput(container: Element, options?: {
    label?: string; hint?: string; help?: string; value?: string; placeholder?: string; multiline?: boolean; options?: any[];
    strict?: boolean; providers?: any[]; context?: any; field?: any; chips?: string; draft?: any;
    onInput?: (...args: any[]) => unknown; onPick?: (...args: any[]) => unknown; onSubmit?: (...args: any[]) => unknown;
    required?: boolean; maxlength?: number; id?: string; compact?: boolean; type?: string; inputmode?: string; autocomplete?: string;
  }): any;
  export function chip(label: string | Node, options?: {
    onClick?: (...args: any[]) => unknown; pressed?: boolean; onRemove?: (...args: any[]) => unknown; tone?: string;
    icon?: string; title?: string; count?: number;
  }): HTMLElement;
  export function localSuggestions(source: any, options?: { pick?: (row: any) => any; limit?: number; recent?: unknown; detail?: unknown }): any;
  export function identityChip(key: string, options?: { name?: string; kind?: string; you?: unknown; roster?: unknown }): HTMLElement;
  export function setIdentityResolver(resolve: (key: string) => any): void;
  export function whatsThis(text: string, options?: { title?: string; label?: string }): HTMLElement;
  export function renderValue(value: unknown, options?: {
    schema?: any; labels?: any; key?: string; roster?: any; hide?: RegExp; developer?: boolean; depth?: number;
  }): HTMLElement;
  export function createAgentSuggestions(session: any, options?: {
    timeoutMs?: number; prefer?: string; fromHandle?: string; room?: string; presence?: boolean;
  }): any;
  export function timeAgo(value: unknown, options?: { prefix?: string }): HTMLElement;
}
