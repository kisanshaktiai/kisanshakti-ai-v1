import { Bug, CalendarCheck, Droplets, Eye, FlaskConical, Scissors, Shovel, Sprout, Wheat, type LucideIcon } from 'lucide-react';

/** A picture for each kind of work, by schedule_tasks.task_type; an unknown kind gets the plain "work" picture. */
const ICONS: Record<string, LucideIcon> = {
  irrigation: Droplets, nutrition: FlaskConical, monitoring: Eye, harvest: Wheat, sowing: Sprout, nursery: Sprout, transplanting: Sprout,
  land_preparation: Shovel, intercultural: Shovel, weed_management: Scissors, pest_management: Bug, disease_management: Bug,
};
export const taskIcon = (type: string | null | undefined): LucideIcon => ICONS[String(type ?? '')] ?? CalendarCheck;
