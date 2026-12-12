// The shape of an endpoint declaration. Each tab declares its fields and the
// form is built from them, so a new field is a line in the registry rather
// than new form code.

import type { ComponentType, ReactNode } from "react";

export type Method = "GET" | "POST" | "PUT" | "DELETE" | "WS";

export type FieldType = "text" | "textarea" | "json" | "lines" | "number" | "select" | "checkbox" | "engine" | "model" | "file";

export type Option = string | readonly [value: string, label: string];

export interface Suggestion {
  value: string;
  label?: string;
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
  /** A fixed engine for a model field with no engine field. */
  engine?: string;
  /** Fills the field's suggestions: voices, formats, model ids. */
  suggest?: () => Promise<Suggestion[]>;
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
  /** Something richer than JSON after a 2xx. */
  after?: (body: Body, ctx: AfterContext) => ReactNode | void;
  /** Something drawn after generated media has downloaded. */
  afterMedia?: (payload: Body, clip: { blob?: Blob; mime?: string; values: Values }) => ReactNode | void;
  /** A button that has a model write a sample input. */
  generate?: GenerateSpec;
  /** Reads an SSE body in a format other than the gateway's own. */
  streamRender?: (response: Response, started: number, ctx: { request: Body | null }) => Promise<Body | null>;
  /** Shapes the request body from the form's values. */
  build?: (values: Values, body: Body) => Body;
  presets?: Preset[];
}

export interface Group {
  id: string;
  label: string;
}
