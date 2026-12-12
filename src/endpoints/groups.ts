import { AudioLines, ChartColumn, Image, KeyRound, Layers, MessageSquareText, Plug, Server, type LucideIcon } from "lucide-react";

/** One icon per capability group, for the sidebar and the command menu. */
export const GROUP_ICONS: Record<string, LucideIcon> = {
  text: MessageSquareText,
  batches: Layers,
  media: Image,
  voice: AudioLines,
  openai: Plug,
  spend: ChartColumn,
  access: KeyRound,
  service: Server,
};
