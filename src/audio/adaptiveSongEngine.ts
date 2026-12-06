export const GARDEN_SONG_URL =
  '/assets/aistudio/wave_to_earth_-_______love.__ab445b76.mp3';

export type GardenLightingMood = 'morning' | 'golden' | 'moonlight';

export type OpenedGardenView =
  | 'envelope'
  | 'bouquet'
  | 'little-notes'
  | 'sticky-notes'
  | 'cherish-tree'
  | 'admin';

export interface MusicInteractionContext {
  kind:
    | 'view'
    | 'envelope-open'
    | 'flower'
    | 'paper'
    | 'note'
    | 'daily-word'
    | 'tree-section'
    | 'tree-photo';
  title?: string;
  snippet?: string;
  detail?: string;
}

export interface AdaptiveMusicProfile {
  moodLabel: string;
  targetVolume: number;
  lowpassHz: number;
  warmthDb: number;
  echoMix: number;
  playbackRate: number;
  reason: string;
}

export interface MusicProfileQuery {
  openedView: OpenedGardenView;
  lightingMood: GardenLightingMood;
  breezeOn: boolean;
  interaction?: MusicInteractionContext;
}

const clientProfileCache = new Map<string, AdaptiveMusicProfile>();
const MAX_CLIENT_CACHE = 80;

export async function requestAiMusicProfile(
  query: MusicProfileQuery,
  signal?: AbortSignal
): Promise<{ profile: AdaptiveMusicProfile; cached: boolean }> {
  const key = JSON.stringify(query);
  const hit = clientProfileCache.get(key);
  if (hit) {
    return { profile: hit, cached: true };
  }

  const res = await fetch('/api/ai/music-profile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(query),
    signal,
  });

  const payload = (await res.json().catch(() => ({}))) as {
    profile?: AdaptiveMusicProfile;
    cached?: boolean;
    error?: string;
  };

  if (!res.ok || !payload.profile) {
    throw new Error(
      payload.error || `Music AI request failed (${res.status}).`
    );
  }

  if (clientProfileCache.size >= MAX_CLIENT_CACHE) {
    const oldest = clientProfileCache.keys().next().value;
    if (oldest) clientProfileCache.delete(oldest);
  }
  clientProfileCache.set(key, payload.profile);

  return { profile: payload.profile, cached: Boolean(payload.cached) };
}

export class AdaptiveSongEngine {
  private audio: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private warmthFilter: BiquadFilterNode | null = null;
  private airFilter: BiquadFilterNode | null = null;
  private dryGain: GainNode | null = null;
  private echoDelay: DelayNode | null = null;
  private echoFeedback: GainNode | null = null;
  private echoWetFilter: BiquadFilterNode | null = null;
  private echoWetGain: GainNode | null = null;
  private masterGain: GainNode | null = null;

  private isPlaying = false;
  private pauseTimer: number | null = null;
  private currentProfile: AdaptiveMusicProfile = {
    moodLabel: 'Soft Paper Prelude',
    targetVolume: 0.65,
    lowpassHz: 14500,
    warmthDb: 1.4,
    echoMix: 0.1,
    playbackRate: 1.0,
    reason: 'Gentle default balance for wave to earth - love.',
  };

  private ensureGraph(): boolean {
    if (typeof window === 'undefined') return false;

    if (!this.audio) {
      const audio = new Audio(GARDEN_SONG_URL);
      audio.loop = true;
      audio.preload = 'auto';
      audio.crossOrigin = 'anonymous';
      if ('preservesPitch' in audio) {
        audio.preservesPitch = true;
      } else if (
        'webkitPreservesPitch' in
        (audio as unknown as { webkitPreservesPitch?: boolean })
      ) {
        (
          audio as unknown as { webkitPreservesPitch: boolean }
        ).webkitPreservesPitch = true;
      }
      this.audio = audio;
    }

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return false;

      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(this.audio);

      const warmthFilter = ctx.createBiquadFilter();
      warmthFilter.type = 'peaking';
      warmthFilter.frequency.value = 230;
      warmthFilter.Q.value = 0.85;
      warmthFilter.gain.value = this.currentProfile.warmthDb;

      const airFilter = ctx.createBiquadFilter();
      airFilter.type = 'lowpass';
      airFilter.frequency.value = this.currentProfile.lowpassHz;
      airFilter.Q.value = 0.7;

      const dryGain = ctx.createGain();
      dryGain.gain.value = 1.0;

      const echoDelay = ctx.createDelay(1.0);
      echoDelay.delayTime.value = 0.28;

      const echoFeedback = ctx.createGain();
      echoFeedback.gain.value = 0.28;

      const echoWetFilter = ctx.createBiquadFilter();
      echoWetFilter.type = 'lowpass';
      echoWetFilter.frequency.value = 2600;

      const echoWetGain = ctx.createGain();
      echoWetGain.gain.value = this.currentProfile.echoMix;

      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.0001;

      source.connect(warmthFilter);
      warmthFilter.connect(airFilter);

      // Dry branch
      airFilter.connect(dryGain);
      dryGain.connect(masterGain);

      // Warm ambient garden echo branch
      airFilter.connect(echoDelay);
      echoDelay.connect(echoWetFilter);
      echoWetFilter.connect(echoFeedback);
      echoFeedback.connect(echoDelay);
      echoWetFilter.connect(echoWetGain);
      echoWetGain.connect(masterGain);

      masterGain.connect(ctx.destination);

      this.ctx = ctx;
      this.sourceNode = source;
      this.warmthFilter = warmthFilter;
      this.airFilter = airFilter;
      this.dryGain = dryGain;
      this.echoDelay = echoDelay;
      this.echoFeedback = echoFeedback;
      this.echoWetFilter = echoWetFilter;
      this.echoWetGain = echoWetGain;
      this.masterGain = masterGain;
    }

    return true;
  }

  public async play(): Promise<void> {
    if (!this.ensureGraph() || !this.audio || !this.ctx || !this.masterGain) {
      throw new Error('Web Audio is not supported in this browser.');
    }

    if (this.pauseTimer !== null) {
      window.clearTimeout(this.pauseTimer);
      this.pauseTimer = null;
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    this.applyAudioParameters(0.6);
    await this.audio.play();
    this.isPlaying = true;

    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(
      Math.max(0.0001, this.masterGain.gain.value),
      now
    );
    this.masterGain.gain.setTargetAtTime(
      this.currentProfile.targetVolume,
      now,
      0.55
    );
  }

  public pause(): void {
    this.isPlaying = false;
    if (!this.audio) return;

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.14);
      if (this.pauseTimer !== null) {
        window.clearTimeout(this.pauseTimer);
      }
      this.pauseTimer = window.setTimeout(() => {
        if (!this.isPlaying && this.audio) {
          this.audio.pause();
        }
      }, 360);
    } else {
      this.audio.pause();
    }
  }

  public applyProfile(profile: AdaptiveMusicProfile): void {
    this.currentProfile = profile;
    if (this.isPlaying) {
      this.applyAudioParameters(0.85);
    }
  }

  public getPlaying(): boolean {
    return this.isPlaying;
  }

  private applyAudioParameters(timeConstant: number): void {
    if (this.audio) {
      this.audio.playbackRate = this.currentProfile.playbackRate;
    }
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    this.warmthFilter?.gain.setTargetAtTime(
      this.currentProfile.warmthDb,
      now,
      timeConstant
    );
    this.airFilter?.frequency.setTargetAtTime(
      this.currentProfile.lowpassHz,
      now,
      timeConstant
    );
    this.echoWetGain?.gain.setTargetAtTime(
      this.currentProfile.echoMix,
      now,
      timeConstant
    );
    if (this.isPlaying && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        this.currentProfile.targetVolume,
        now,
        timeConstant
      );
    }
  }

  public dispose(): void {
    this.isPlaying = false;
    if (this.pauseTimer !== null) {
      window.clearTimeout(this.pauseTimer);
      this.pauseTimer = null;
    }
    if (this.audio) {
      this.audio.pause();
      this.audio.src = '';
      this.audio = null;
    }
    this.sourceNode?.disconnect();
    this.warmthFilter?.disconnect();
    this.airFilter?.disconnect();
    this.dryGain?.disconnect();
    this.echoDelay?.disconnect();
    this.echoFeedback?.disconnect();
    this.echoWetFilter?.disconnect();
    this.echoWetGain?.disconnect();
    this.masterGain?.disconnect();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
