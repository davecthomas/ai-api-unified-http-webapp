// The structure of an endpoint declaration. Each tab declares its fields and
// the form is built from them. A new field is a line in the registry rather
// than new form code.

import type { ComponentType, ReactNode } from "react";

export type Method = "GET" | "POST" | "PUT" | "DELETE" | "WS";

export type FieldType =
  | "text"
  | "textarea"
  | "json"
  | "lines"
  | "number"
  | "date"
  | "select"
  | "checkbox"
  | "engine"
  | "model"
  | "file"
  /** The model's built-in tools, as cards with their options; held as JSON until the body is built. */
  | "builtin_tools"
  /** Named options with a description each, as rows to edit; held as JSON until the body is built. */
  | "pairs"
  /** A script for several voices: who says what, and which voice each speaker has; held as JSON until the body is built. */
  | "dialogue"
  /** One voice or several: whether a speech form takes a text or a script. */
  | "speakers";

export type Option = string | readonly [value: string, label: string];

export interface Suggestion {
  value: string;
  label?: string;
}

/**
 * One value a picker offers, described for a person: a name, what it means,
 * and short marks such as a price or "default". A choice that cannot be
 * picked right now holds the reason instead of disappearing.
 */
export interface Choice {
  value: string;
  label: string;
  description?: string;
  badges?: readonly string[];
  group?: string;
  disabled?: string | null;
  /** Other fields of the same form to set when this is picked. */
  fills?: Record<string, string>;
  /** Free-form facts a specialised picker reads (a voice's locale). */
  meta?: Record<string, string>;
  /** The API's own name for the choice, shown small beside the label when the label is a friendlier one. */
  code?: string;
}

/** A catalogue a picker reads its choices from, loaded and cached once. */
export type SourceName =
  | "voices"
  | "voice-models"
  | "audio-formats"
  | "locales"
  | "transcription-engines"
  | "recent-artifacts"
  | "recent-batches"
  | "recent-videos"
  | "recent-runs"
  | "recent-users"
  | "recent-profiles"
  | "customers"
  | "projects";

/**
 * A control the deployment's capabilities can rule out, with the reason.
 * Voice gates read the catalogue for the model the form has chosen, since
 * each speech model reports its own capabilities.
 */
export interface Gate {
  /** voice-capabilities: a flag in the catalogue's capabilities; voice-catalogue: a top-level flag. */
  source: "voice-capabilities" | "voice-catalogue";
  /** The flag that must be true. */
  flag: string;
  /** Why, with {engine} and {model} filled in. */
  reason: string;
  /** Leave the control out entirely while the gate is shut: a choice the deployment does not offer. */
  hide?: boolean;
  /**
   * Leave the control usable and warn instead of disabling it. Typing your
   * own value and seeing the gateway refuse it is part of exploring.
   */
  warn?: boolean;
}

/** A field that belongs to a request only while another field of the form holds a matching value. */
export interface When {
  field: string;
  test: RegExp;
}

export interface Template {
  label: string;
  value: string;
  description?: string;
  /** Other fields of the same form to set with it, so a template is a working whole. */
  fills?: Record<string, string>;
}

export interface FileData {
  mime_type: string;
  data: string; // base64, no data: prefix
  filename: string;
  size: number;
}

export interface FieldSpec {
  name: string;
  type: FieldType;
  /** What a person calls it; defaults to the API name made readable. */
  label?: string;
  value?: unknown;
  optional?: boolean;
  /** Under the collapsed "More options". */
  more?: boolean;
  hint?: string;
  placeholder?: string;
  options?: readonly Option[];
  /** model fields: which field names the engine (default "engine"). */
  engineField?: string;
  /**
   * An engine field the provider switch sets. A batch lookup's engine does
   * not follow it, since it must name the engine the batch ran on.
   */
  followsProvider?: boolean;
  /**
   * The engine a model field's default value belongs to. Under a provider
   * without that engine the field starts empty: the engine's own default.
   */
  defaultFor?: string;
  /** A fixed engine for a model field with no engine field. */
  engine?: string;
  /**
   * model fields: offer the catalogue's models for this capability, such as
   * "embeddings". Without it the choices are the engine's completions models.
   */
  capability?: string;
  /** Emptied when this field changes: a voice belongs to its engine. */
  follows?: string;
  /** Drawn and sent only while each of these holds. */
  when?: readonly When[];
  /** pairs fields: the two keys of each row, and the fewest rows. */
  pair?: { keys: readonly [string, string]; labels: readonly [string, string]; min: number; ordered?: boolean };
  /** Capability a speech model must report to be picked here. */
  needs?: string;
  /** Another capability it must report instead, while a sibling field matches. */
  needsWhile?: When & { needs: string };
  /** Fills the field's suggestions: voices, formats, model ids. */
  suggest?: () => Promise<Suggestion[]>;
  /** A fixed list of described values; the field becomes a picker. */
  choices?: readonly Choice[];
  /** A live catalogue to pick from; the field becomes a picker. */
  source?: SourceName;
  /** How a picker draws: buttons in a row, described cards, or a searchable list. */
  display?: "segmented" | "cards" | "list" | "voices";
  /** Whether a picker also takes a value it does not list. Default: true for lists. */
  custom?: boolean;
  /** A number field drawn as a slider over this range. */
  range?: { min: number; max: number; step: number; unit?: string };
  /** Capabilities in the voice catalogue that narrow the range for the chosen model. */
  rangeFrom?: { min: string; max: string };
  /** One-click values offered beside a text or number field. */
  quick?: readonly Option[];
  /** Ready-made values for a long text or JSON field. */
  templates?: readonly Template[];
  /** Disabled, with the reason, where the deployment lacks the capability. */
  gate?: Gate;
  /** Addresses the resource (path or query), never sent in the body. */
  pathOnly?: boolean;
  step?: number | string;
  rows?: number;
  accept?: string;
  multiple?: boolean;
}

export type Values = Record<string, unknown>;
export type Body = Record<string, unknown>;

export interface AfterContext {
  values: Values;
  request: Body | null;
}

export interface ScreenProps {
  endpoint: EndpointSpec;
}

export interface Preset {
  label: string;
  values: Record<string, unknown>;
}

export interface GenerateSpec {
  field: string;
  ask: string;
}

export interface EndpointSpec {
  id: string;
  group: string;
  label: string;
  method?: Method;
  path?: (values: Values) => string;
  fields?: FieldSpec[];
  note?: string;
  /** Send the Acting-as tags in the body, or as OpenAI metadata. */
  tags?: boolean | "metadata";
  /** The route takes X-Model-Profile. */
  profile?: boolean;
  /** Sent with no credential, to show the route is public. */
  anonymous?: boolean;
  /** Sent with the admin key. */
  admin?: boolean;
  /** Always sent with the API key, even while a minted credential is held. */
  issuer?: boolean;
  /** How a 2xx body is drawn. */
  media?: "image" | "video" | "speech" | "fetch";
  /** A custom screen in place of the generic form. */
  screen?: ComponentType<ScreenProps>;
  /**
   * The screen shows its own results (a chat, a live session, a report). On a
   * narrow screen, sending stays on it instead of moving to the response.
   */
  drawsInPlace?: boolean;
  /** Something richer than JSON after a 2xx, or after a streamed answer's done event. */
  after?: (body: Body, ctx: AfterContext) => ReactNode | void;
  /** Draw `after` for an error body too, when it carries what the call did before failing. */
  afterErrors?: boolean;
  /** Why the form can't be sent as it stands, or null. Checked before the request is built. */
  validate?: (values: Values) => string | null;
  /** Something drawn after generated media has downloaded. */
  afterMedia?: (payload: Body, clip: { blob?: Blob; mime?: string; values: Values }) => ReactNode | void;
  /** Takes the Acting-as tags but no `purpose`. */
  noPurpose?: boolean;
  /** A button that has a model write a sample input. */
  generate?: GenerateSpec;
  /** Reads an SSE body in a format other than the gateway's own. */
  streamRender?: (response: Response, started: number, ctx: { request: Body | null; stop: () => void }) => Promise<Body | null>;
  /** The form's values can move the request to another route, so the header shows the one it goes to now. */
  movesRoute?: boolean;
  /** Shapes the request body from the form's values. */
  build?: (values: Values, body: Body) => Body;
  presets?: Preset[];
}

export interface Group {
  id: string;
  label: string;
}
