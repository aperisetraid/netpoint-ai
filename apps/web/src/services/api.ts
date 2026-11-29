import type { MeasuredCourtColors } from '../lib/courtColors.ts'

export interface ProcessMatchRequest {
  sourceUrl: string
  title?: string
  matchId?: string
}

export interface ProcessMatchResponse {
  matchId: string
  status: 'completed'
  telemetry: MatchTelemetry
}

export interface DetectionTelemetry {
  class: 'player' | 'ball'
  confidence: number
  bbox: [number, number, number, number]
  x_meters: number | null
  y_meters: number | null
  /** Ball height from the 3D flight fit; null when it could not be reconstructed. */
  z_meters?: number | null
  carried_forward?: boolean
  /** Ball position estimated from its trajectory in a frame where it was not detected. */
  interpolated?: boolean
  source?: 'yolo' | 'yolo_court' | 'color' | 'motion' | 'interpolated' | 'flight3d'
}

export interface FrameTelemetry {
  frame_index: number
  timestamp_seconds: number
  detections: DetectionTelemetry[]
  court_corners?: [number, number][] | null
}

export type PlayerSide = 'far' | 'near'
export type ShotType = 'serve' | 'volley' | 'forehand' | 'backhand'

export interface BounceEvent {
  timestamp_seconds: number
  frame_index: number
  x_meters: number
  y_meters: number
  side: PlayerSide
  confidence: number
  method: 'fit3d' | 'image2d'
}

export interface HitEvent {
  timestamp_seconds: number
  frame_index: number
  player: PlayerSide
  type: ShotType
  speed_kmh: number | null
  point_index: number
  ball: { x: number | null; y: number | null; z: number | null }
  player_position: { x: number; y: number }
  confidence: number
}

export interface MatchTelemetry {
  version: number
  video: { fps: number | null; width: number; height: number; frame_count: number }
  court: {
    length_meters: number
    width_meters: number
    calibrated: boolean
    /** Colours measured on the video; absent for videos the vision service could not read them from. */
    colors?: MeasuredCourtColors
  }
  frames: FrameTelemetry[]
  events: { bounces: BounceEvent[]; hits: HitEvent[] }
}

export interface MatchTelemetryResponse {
  matchId: string
  telemetry: MatchTelemetry
}

const defaultApiBaseUrl = 'http://localhost:3000'

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || defaultApiBaseUrl).replace(/\/$/, '')
const visionBaseUrl = (import.meta.env.VITE_VISION_BASE_URL || 'http://localhost:8000').replace(/\/$/, '')

export function getMatchFrameUrl(matchId: string, frameIndex: number): string {
  return `${visionBaseUrl}/matches/${encodeURIComponent(matchId)}/frames/${frameIndex}`
}

export function getLibraryThumbnailUrl(matchId: string): string {
  return `${visionBaseUrl}/library/matches/${encodeURIComponent(matchId)}/thumbnail`
}

/**
 * Nudges the vision service awake straight from the browser. On the free demo hosting the API's own calls to
 * a sleeping vision service fail at once without waking it, so retrying through the API alone can wait
 * forever; a direct request from the browser does start it. The answer is opaque and ignored: only the wake
 * matters. Resolves when the request settles, never rejects.
 */
export async function pingVisionService(timeoutMs: number): Promise<void> {
  try {
    await fetch(`${visionBaseUrl}/library/matches`, {
      mode: 'no-cors',
      cache: 'no-store',
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch {
    // Still asleep or unreachable: the next attempt pings again.
  }
}

export function getMatchVideoUrl(matchId: string): string {
  return `${visionBaseUrl}/matches/${encodeURIComponent(matchId)}/video`
}

export class ApiError extends Error {
  readonly status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function readErrorMessage(response: Response): Promise<string> {
  const contentType = response.headers.get('content-type')
  const text = await response.text()

  if (contentType?.includes('application/json') && text) {
    try {
      const payload = JSON.parse(text) as { message?: string }
      if (payload.message) {
        return payload.message
      }
    } catch {
      return text || `La API respondió con estado ${response.status}.`
    }
  }

  return text || `La API respondió con estado ${response.status}.`
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response

  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    })
  } catch {
    throw new ApiError('No se pudo conectar con el backend local. Verificá que el servidor esté activo.')
  }

  if (!response.ok) {
    throw new ApiError(await readErrorMessage(response), response.status)
  }

  return (await response.json()) as T
}

export async function processMatch(payload: ProcessMatchRequest): Promise<ProcessMatchResponse> {
  return requestJson<ProcessMatchResponse>('/api/v1/matches/process', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function getMatchTelemetry(matchId: string): Promise<MatchTelemetryResponse> {
  return requestJson<MatchTelemetryResponse>(`/api/v1/matches/${matchId}/telemetry`, {
    method: 'GET',
  })
}

export async function uploadMatchVideo(
  file: File,
  title?: string,
  matchId?: string,
): Promise<ProcessMatchResponse> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/octet-stream',
    'X-Video-Filename': encodeURIComponent(file.name),
  }
  if (title) {
    headers['X-Title'] = encodeURIComponent(title)
  }
  if (matchId) {
    headers['X-Match-Id'] = matchId
  }
  return requestJson<ProcessMatchResponse>('/api/v1/matches/upload', {
    method: 'POST',
    body: file,
    headers,
  })
}

export interface MatchProgressResponse {
  processedFrames: number
  totalFrames: number | null
}

export async function getMatchProgress(matchId: string): Promise<MatchProgressResponse> {
  return requestJson<MatchProgressResponse>(`/api/v1/matches/${encodeURIComponent(matchId)}/progress`, {
    method: 'GET',
  })
}

/** Summary of an analysis already stored by the backend. */
export interface LibraryMatch {
  id: string
  title: string
  createdAt: string
  source: 'url' | 'upload' | null
  videoFilename: string | null
  hasVideo: boolean
  fps: number | null
  width: number | null
  height: number | null
  frameCount: number
  durationSeconds: number | null
  calibrated: boolean
  hitCount: number
  bounceCount: number
  maxSpeedKmh: number | null
}

export interface LibraryMatchResponse extends MatchTelemetryResponse {
  title: string
}

/** One attempt only: `timeoutMs` aborts a request that hangs while the demo wakes, so the caller can retry. */
export async function listLibraryMatches(timeoutMs?: number): Promise<LibraryMatch[]> {
  return requestJson<LibraryMatch[]>('/api/v1/matches', {
    method: 'GET',
    signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined,
  })
}

export async function getLibraryMatch(matchId: string): Promise<LibraryMatchResponse> {
  return requestJson<LibraryMatchResponse>(`/api/v1/matches/${encodeURIComponent(matchId)}`, { method: 'GET' })
}
