// Editable read-only adapters. Instrument commands/actuation are deliberately
// absent; adapt framing and validation to the actual documented device protocol.
// Web Serial and Web Bluetooth are Chromium-only and not in TypeScript's DOM types: what these readers use of them.
import type { RegisteredSensorHandle } from '@tendriller/core/contract';

export interface SerialPort {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
}

export interface Serial {
  requestPort(options: { filters: object[] }): Promise<SerialPort>;
}

export interface Characteristic extends EventTarget {
  value?: DataView;
  startNotifications(): Promise<unknown>;
  stopNotifications(): Promise<unknown>;
}

export interface GattServer {
  getPrimaryService(service: string | number): Promise<{ getCharacteristic(id: string | number): Promise<Characteristic> }>;
}

export interface BluetoothDevice extends EventTarget {
  gatt: { connected: boolean; connect(): Promise<GattServer>; disconnect(): void };
}

export interface Bluetooth {
  requestDevice(options: { filters: { services: (string | number)[] }[] }): Promise<BluetoothDevice>;
}

export interface SensorHost {
  sensors: Pick<Window['tendril']['sensors'], 'register'>;
}

const trusted = (event: { isTrusted?: boolean } | null | undefined): void => {
  if (event?.isTrusted !== true) throw Error('Connect from a trusted local action.');
};

export function createLineFramer(
  onLine: (line: string) => void,
  { maxFrameBytes = 2048, onReject = () => {} }: { maxFrameBytes?: number; onReject?: (reason: string) => void } = {},
) {
  if (!Number.isSafeInteger(maxFrameBytes) || maxFrameBytes < 1 || maxFrameBytes > 65536) throw RangeError('Invalid frame budget.');
  const carry = new Uint8Array(maxFrameBytes), decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0, dropping = false;
  return {
    get bufferedBytes(): number { return size; },
    reset(): void { size = 0; dropping = false; },
    push(chunk: Uint8Array): void {
      if (!(chunk instanceof Uint8Array)) throw TypeError('Supply bytes, not decoded stream chunks.');
      for (const byte of chunk) {
        if (byte === 10) {
          if (!dropping && size) {
            const end = carry[size - 1] === 13 ? size - 1 : size;
            let line: string | undefined;
            try { line = decoder.decode(carry.subarray(0, end)); }
            catch { onReject('invalid-utf8'); }
            if (line !== undefined) onLine(line);
          }
          size = 0;
          dropping = false;
        } else if (!dropping) {
          if (size === maxFrameBytes) { size = 0; dropping = true; onReject('oversized-frame'); }
          else carry[size++] = byte;
        }
      }
    },
  };
}

/** An example line payload; this is the bench app's schema, not a core envelope. */
export function parseReading(line: string): { value: number; unit: string } {
  let value: unknown;
  try { value = JSON.parse(line); } catch { throw TypeError('Malformed reading JSON.'); }
  const record = value as { value?: unknown; unit?: unknown } | null;
  if (!record || typeof record !== 'object' || !Number.isFinite(record.value)
    || typeof record.unit !== 'string' || !record.unit.length || record.unit.length > 16) throw TypeError('Invalid value or unit.');
  return { value: record.value as number, unit: record.unit };
}

export interface CreateSerialReaderOptions {
  tendril: SensorHost;
  serial?: Serial;
  document?: Document;
  filters?: object[];
  baudRate?: number;
  onFrame: (line: string) => void;
  onReject?: (reason: string) => void;
  onStatus?: (phase: string) => void;
}

export function createSerialReader({
  tendril,
  serial = globalThis.navigator?.serial as Serial | undefined,
  document = globalThis.document,
  filters = [],
  baudRate = 9600,
  onFrame,
  onReject = () => {},
  onStatus = () => {},
}: CreateSerialReaderOptions) {
  if (!Number.isSafeInteger(baudRate) || baudRate < 1 || baudRate > 4_000_000) throw RangeError('Invalid baud rate.');
  let handle: RegisteredSensorHandle | null = null;
  let closing = false, disposed = false;
  const stop = (): void => handle?.unregister();
  const hidden = (): void => { if (document?.visibilityState !== 'visible') stop(); };
  document?.addEventListener('visibilitychange', hidden);
  return {
    async start(event: { isTrusted: boolean }): Promise<void> {
      trusted(event);
      if (disposed || handle || closing) throw Error('Disconnect the current instrument before another connection.');
      if (document?.visibilityState !== 'visible' || !serial?.requestPort) throw Error('Serial is unavailable here. Use a recorded log.');
      let port: SerialPort | undefined;
      let reader: ReadableStreamDefaultReader<Uint8Array> | null | undefined;
      let opening: Promise<void> | undefined;
      let readTask: Promise<void> | undefined;
      let failure: unknown = null;
      let opened = false;
      const framer = createLineFramer(onFrame, { onReject });
      const current = tendril.sensors.register({
        kind: 'serial',
        label: 'Read-only serial instrument',
        state: 'pending',
        async stop() {
          closing = true;
          if (handle === current) handle = null;
          onStatus('stopping');
          try {
            await opening?.catch(() => {});
            if (reader) await reader.cancel();
            await readTask;
            if (opened) { opened = false; await port?.close(); }
            onStatus(failure ? 'failed' : 'stopped');
          } finally { closing = false; framer.reset(); }
        },
      });
      handle = current;
      onStatus('requesting');
      try {
        // requestPort is invoked in the gesture stack, before the first await.
        port = await serial.requestPort({ filters });
        current.signal.throwIfAborted();
        opening = port.open({ baudRate }).then(() => { opened = true; });
        await opening;
        current.signal.throwIfAborted();
        if (!port.readable) throw Error('The instrument has no readable stream.');
        const source = reader = port.readable.getReader();
        current.setState('active');
        onStatus('active');
        readTask = (async () => {
          try {
            while (!current.signal.aborted) {
              const result = await source.read();
              if (current.signal.aborted || result.done) break;
              framer.push(result.value);
            }
          } catch (error) { if (!current.signal.aborted) failure = error; }
          finally {
            source.releaseLock();
            reader = null;
            current.unregister(); // Idempotent; never await cleanup from its own read loop.
          }
        })();
      } catch (error) {
        if (!current.signal.aborted) failure = error;
        current.unregister();
        throw error;
      }
    },
    stop,
    dispose(): void {
      if (disposed) return;
      stop();
      disposed = true;
      document?.removeEventListener('visibilitychange', hidden);
    },
  };
}

export interface CreateBluetoothReaderOptions {
  tendril: SensorHost;
  bluetooth?: Bluetooth;
  document?: Document;
  service: string | number;
  characteristic: string | number;
  onFrame: (line: string) => void;
  onReject?: (reason: string) => void;
  onStatus?: (phase: string) => void;
}

export function createBluetoothReader({
  tendril,
  bluetooth = globalThis.navigator?.bluetooth as Bluetooth | undefined,
  document = globalThis.document,
  service,
  characteristic,
  onFrame,
  onReject = () => {},
  onStatus = () => {},
}: CreateBluetoothReaderOptions) {
  if (!service || !characteristic) throw TypeError('Declare the instrument service and characteristic.');
  let handle: RegisteredSensorHandle | null = null;
  let closing = false, disposed = false;
  const stop = (): void => handle?.unregister();
  const hidden = (): void => { if (document?.visibilityState !== 'visible') stop(); };
  document?.addEventListener('visibilitychange', hidden);
  return {
    async start(event: { isTrusted: boolean }): Promise<void> {
      trusted(event);
      if (disposed || handle || closing) throw Error('Disconnect the current instrument before another connection.');
      if (document?.visibilityState !== 'visible' || !bluetooth?.requestDevice) throw Error('Bluetooth is unavailable here. Use a recorded log.');
      let device: BluetoothDevice | undefined;
      let connecting: Promise<GattServer> | undefined;
      let notifications: Promise<unknown> | undefined;
      let value: Characteristic | undefined;
      let failure: unknown = null;
      const framer = createLineFramer(onFrame, { onReject });
      const changed = (event: Event): void => {
        if (current.signal.aborted) return;
        const data = (event.target as Characteristic | null)?.value;
        if (data instanceof DataView) {
          try { framer.push(new Uint8Array(data.buffer, data.byteOffset, data.byteLength)); }
          catch (error) { failure = error; current.unregister(); }
        }
      };
      const disconnected = (): void => {
        if (!current.signal.aborted) { failure = Error('Instrument disconnected.'); current.unregister(); }
      };
      const current = tendril.sensors.register({
        kind: 'bluetooth',
        label: 'Read-only Bluetooth instrument',
        state: 'pending',
        async stop() {
          closing = true;
          if (handle === current) handle = null;
          onStatus('stopping');
          try {
            await connecting?.catch(() => {});
            await notifications?.catch(() => {});
            value?.removeEventListener('characteristicvaluechanged', changed);
            device?.removeEventListener('gattserverdisconnected', disconnected);
            try { if (value && device?.gatt?.connected) await value.stopNotifications(); }
            finally { device?.gatt?.disconnect(); }
            onStatus(failure ? 'failed' : 'stopped');
          } finally { closing = false; framer.reset(); }
        },
      });
      handle = current;
      onStatus('requesting');
      try {
        device = await bluetooth.requestDevice({ filters: [{ services: [service] }] });
        if (current.signal.aborted) { device.gatt?.disconnect(); current.signal.throwIfAborted(); }
        device.addEventListener('gattserverdisconnected', disconnected);
        connecting = device.gatt.connect();
        const server = await connecting;
        current.signal.throwIfAborted();
        const selected = await server.getPrimaryService(service);
        current.signal.throwIfAborted();
        value = await selected.getCharacteristic(characteristic);
        current.signal.throwIfAborted();
        value.addEventListener('characteristicvaluechanged', changed);
        notifications = value.startNotifications();
        await notifications;
        current.signal.throwIfAborted();
        current.setState('active');
        onStatus('active');
      } catch (error) {
        if (!current.signal.aborted) failure = error;
        current.unregister();
        // A characteristic lookup may resolve after cleanup. It has no listener
        // until the abort check above and the already-owned GATT server is closed.
        throw error;
      }
    },
    stop,
    dispose(): void {
      if (disposed) return;
      stop();
      disposed = true;
      document?.removeEventListener('visibilitychange', hidden);
    },
  };
}
