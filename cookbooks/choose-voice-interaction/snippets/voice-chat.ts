// Adaptable full-duplex voice + text chat controller with session/auto consent,
// barge-in over spoken TTS replies, and typed fallback.
import type { VoiceAdapter } from '@tendriller/core/voice';

export type ChatVoice = Pick<
  VoiceAdapter,
  'muted' | 'speaking' | 'stop' | 'startCapture' | 'finishCapture' | 'enableOutput' | 'mute' | 'speak'
>;

export interface VoiceChatSnapshot {
  consentMode: string;
  autoSend: boolean;
  speakEnabled: boolean;
  loopArmed: boolean;
  speaking: boolean;
  recording: boolean;
  muted: boolean;
}

export interface CreateVoiceChatControllerOptions {
  voice?: ChatVoice;
  consentMode?: string;
  autoSend?: boolean;
  autoSpeak?: boolean;
  handsFreeLoop?: boolean;
  onSend?: (message: { text: string; via: string }) => unknown;
  onDraft?: (text: string) => unknown;
  onStatus?: (snapshot: VoiceChatSnapshot) => void;
}

export function createVoiceChatController({
  voice,
  consentMode = 'auto',
  autoSend = true,
  autoSpeak = false,
  handsFreeLoop = false,
  onSend,
  onDraft,
  onStatus = () => {},
}: CreateVoiceChatControllerOptions = {}) {
  if (!voice || typeof onSend !== 'function') {
    throw new TypeError('createVoiceChatController requires a voice adapter and onSend callback');
  }

  let speaking = false;
  let recording = false;
  let loopArmed = Boolean(handsFreeLoop);
  let speakEnabled = Boolean(autoSpeak);
  let disposed = false;

  const snapshot = (): VoiceChatSnapshot => ({
    consentMode,
    autoSend,
    speakEnabled,
    loopArmed,
    speaking,
    recording,
    muted: voice.muted,
  });
  const notify = (): void => { if (!disposed) onStatus(snapshot()); };

  return Object.freeze({
    snapshot,
    /** Start or finish a voice turn; interrupts active TTS playback immediately (barge-in). */
    async toggleMic(): Promise<void> {
      if (disposed) return;
      if (voice.speaking) {
        voice.stop();
        speaking = false;
      }
      if (recording) {
        voice.finishCapture();
        recording = false;
        notify();
        return;
      }
      recording = true;
      notify();
      try {
        await voice.startCapture();
      } catch (error) {
        recording = false;
        notify();
        throw error;
      }
    },
    /** Handle a finalized transcript according to autoSend vs draft-review mode. */
    async handleTranscript(text: unknown): Promise<void> {
      recording = false;
      const trimmed = (typeof text === 'string' ? text : typeof text === 'number' || typeof text === 'boolean' ? String(text) : '').trim();
      notify();
      if (!trimmed) return;
      if (autoSend) await onSend({ text: trimmed, via: 'voice' });
      else onDraft?.(trimmed);
    },
    /** Speak an incoming agent reply when voice output is enabled. */
    async handleAgentReply(text: unknown, { engine = 'browser' }: { engine?: 'browser' | 'neural' } = {}): Promise<void> {
      const trimmed = (typeof text === 'string' ? text : typeof text === 'number' || typeof text === 'boolean' ? String(text) : '').trim();
      if (disposed || !speakEnabled || !trimmed) return;
      if (voice.muted) {
        const ok = await voice.enableOutput(engine);
        if (!ok || disposed) return;
      }
      speaking = true;
      notify();
      voice.speak(trimmed);
    },
    /** Called when TTS playback finishes; optionally re-opens listening in hands-free mode. */
    async onOutputEnded(): Promise<void> {
      speaking = false;
      notify();
      if (!disposed && loopArmed && !recording) {
        await this.toggleMic();
      }
    },
    stopSpeaking(): void {
      voice.stop();
      speaking = false;
      notify();
    },
    setSpeakEnabled(value: boolean): void {
      speakEnabled = Boolean(value);
      if (!speakEnabled) {
        loopArmed = false;
        voice.mute();
        speaking = false;
      }
      notify();
    },
    setHandsFreeLoop(value: boolean): void {
      loopArmed = Boolean(value);
      if (loopArmed) speakEnabled = true;
      notify();
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      voice.stop();
    },
  });
}
