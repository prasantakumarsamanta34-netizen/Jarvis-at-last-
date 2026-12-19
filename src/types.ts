export interface LogMessage {
  id: string;
  timestamp: string;
  source: 'SYSTEM' | 'USER' | 'AI';
  message: string;
}

export enum ConnectionState {
  DISCONNECTED = 'DISCONNECTED',
  CONNECTING = 'CONNECTING',
  CONNECTED = 'CONNECTED',
  ERROR = 'ERROR',
}

export interface AudioVisualizerData {
  frequencyData: Uint8Array;
}

export type CameraFacing = 'environment' | 'user';

export interface DetectedObject {
  label: string;
  confidence: number;
  box: [number, number, number, number]; // [ymin, xmin, ymax, xmax] normalized 0-1000
}

export interface VisionScanResult {
  sceneSummary: string;
  objects: DetectedObject[];
  timestamp: number;
}

