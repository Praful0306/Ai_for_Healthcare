/* Minimal typings for browser APIs that TypeScript's DOM lib does not ship yet.
   Only the members this app touches are declared. */

interface SpeechRecognitionAlternative { readonly transcript: string; readonly confidence: number }
interface SpeechRecognitionResult { readonly isFinal: boolean; readonly length: number; [index: number]: SpeechRecognitionAlternative }
interface SpeechRecognitionResultList { readonly length: number; [index: number]: SpeechRecognitionResult }
interface SpeechRecognitionEvent extends Event { readonly resultIndex: number; readonly results: SpeechRecognitionResultList }
interface SpeechRecognitionErrorEvent extends Event { readonly error: string; readonly message: string }
interface SpeechRecognition extends EventTarget {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: SpeechRecognitionEvent) => void) | null
  onerror: ((e: SpeechRecognitionErrorEvent) => void) | null
  onend: ((e: Event) => void) | null
  onstart: ((e: Event) => void) | null
  start(): void
  stop(): void
  abort(): void
}

interface BluetoothRemoteGATTCharacteristic extends EventTarget {
  readonly value?: DataView
  readonly uuid?: string
  readonly properties: { notify?: boolean; read?: boolean; write?: boolean; indicate?: boolean }
  startNotifications(): Promise<BluetoothRemoteGATTCharacteristic>
  stopNotifications(): Promise<BluetoothRemoteGATTCharacteristic>
  readValue(): Promise<DataView>
}
interface BluetoothRemoteGATTService {
  getCharacteristic(c: string | number): Promise<BluetoothRemoteGATTCharacteristic>
  getCharacteristics(c?: string | number): Promise<BluetoothRemoteGATTCharacteristic[]>
}
interface BluetoothRemoteGATTServer {
  readonly connected: boolean
  connect(): Promise<BluetoothRemoteGATTServer>
  disconnect(): void
  getPrimaryService(s: string | number): Promise<BluetoothRemoteGATTService>
}
interface BluetoothDevice extends EventTarget { readonly id: string; readonly name?: string; readonly gatt?: BluetoothRemoteGATTServer }
interface Bluetooth {
  requestDevice(options: { filters?: unknown[]; optionalServices?: (string | number)[]; acceptAllDevices?: boolean }): Promise<BluetoothDevice>
  getAvailability?(): Promise<boolean>
}
interface Navigator { readonly bluetooth?: Bluetooth }
