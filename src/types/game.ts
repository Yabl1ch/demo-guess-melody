export type PointValue = 100 | 200 | 300 | 500;

export type SynthPreset = 'cinematic' | 'rock' | 'dance' | 'chiptune' | 'lofi';

export type CategoryIconName = 'film' | 'guitar' | 'disc' | 'gamepad' | 'sparkles';

export interface NoteEvent {
  note: string;
  start: number;
  duration: number;
  gain?: number;
  role?: 'lead' | 'bass' | 'chord';
}

export interface MelodyPattern {
  id: string;
  bpm: number;
  totalBeats: number;
  preset: SynthPreset;
  notes: NoteEvent[];
}

export interface RoundItem {
  id: string;
  categoryId: string;
  points: PointValue;
  title: string;
  artist: string;
  year: string;
  hint: string;
  played: boolean;
  awardedTeamId: string | null;
  patternId: string;
  customAudioUrl?: string;
  customAudioName?: string;
}

export interface Category {
  id: string;
  name: string;
  subtitle: string;
  icon: CategoryIconName;
  rounds: RoundItem[];
}

export interface Team {
  id: string;
  name: string;
  score: number;
  accent: string;
}

export interface GameState {
  categories: Category[];
  teams: Team[];
}
