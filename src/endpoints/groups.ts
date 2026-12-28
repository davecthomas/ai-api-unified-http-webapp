import {
  AudioLines,
  ChartColumn,
  Image,
  KeyRound,
  Layers,
  ListChecks,
  MessageSquareText,
  Plug,
  Server,
  Waypoints,
  type LucideIcon,
} from "lucide-react";

/** One icon per capability group, for the sidebar and the command menu. */
export const GROUP_ICONS: Record<string, LucideIcon> = {
  text: MessageSquareText,
  embed: Waypoints,
  decide: ListChecks,
  batches: Layers,
  media: Image,
  voice: AudioLines,
  openai: Plug,
  spend: ChartColumn,
  access: KeyRound,
  service: Server,
};
