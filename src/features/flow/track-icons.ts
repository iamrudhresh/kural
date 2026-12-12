import { GraduationCap, Landmark, Stethoscope, Store, Users } from 'lucide-react';
import type { Track } from '@kural/skills';

export const TRACK_ICON: Record<Track, typeof Store> = {
  'small-business': Store,
  civic: Landmark,
  healthcare: Stethoscope,
  education: GraduationCap,
  everyday: Users,
};
