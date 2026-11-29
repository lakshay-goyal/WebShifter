/**
 * Contract between /app/agent-packages (shared infrastructure, every tier) and the one-time plugins that own each
 * package kind. A plugin contributes an `AgentPackageKindProvider` as the `agentPackageKind` hook in its
 * one-time-plugin-integration.server.ts; a client without that plugin simply lists no packages of that kind.
 */
import type { AgentPackageKind } from "./agent-starter-packages.server";

export type AgentPackageFieldError = { path: string; message: string };

export class AgentPackageInputError extends Error {
  constructor(
    message: string,
    readonly errors: AgentPackageFieldError[],
  ) {
    super(message);
  }
}

export const agentPackageErrorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));
export const isAgentPackageObject = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === "object" && !Array.isArray(x);
const errorMessage = agentPackageErrorMessage;

/** Run a validator; the error message, or null when it passes. */
export const tryAgentPackageValidation = (fn: () => unknown): string | null => {
  try {
    fn();
    return null;
  } catch (error) {
    return errorMessage(error);
  }
};

/* ---------------------------------------------------------------- JSON syntax errors with line:column */

/** Offset of the first JSON syntax error, or -1. Used when the engine's message carries no position. */
function scanJsonSyntaxErrorOffset(text: string): number {
  let i = 0;
  const fail = (): never => {
    throw i;
  };
  const ws = () => {
    while (i < text.length && " \t\n\r".includes(text[i])) i++;
  };
  const literal = (word: string) => {
    if (text.startsWith(word, i)) i += word.length;
    else fail();
  };
  const string = () => {
    i++;
    for (;;) {
      if (i >= text.length) fail();
      const c = text[i];
      if (c === '"') return void i++;
      if (c === "\\") {
        const e = text[i + 1];
        if (e === "u") {
          if (!/^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) (i += 1), fail();
          i += 6;
        } else if (e !== undefined && '"\\/bfnrt'.includes(e)) i += 2;
        else (i += 1), fail();
      } else if (c < " ") fail();
      else i++;
    }
  };
  const number = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
  const value = (): void => {
    ws();
    const c = text[i];
    if (c === "{") {
      i++;
      ws();
      if (text[i] === "}") return void i++;
      for (;;) {
        ws();
        if (text[i] !== '"') fail();
        string();
        ws();
        if (text[i] !== ":") fail();
        i++;
        value();
        ws();
        if (text[i] === ",") i++;
        else if (text[i] === "}") return void i++;
        else fail();
      }
    }
    if (c === "[") {
      i++;
      ws();
      if (text[i] === "]") return void i++;
      for (;;) {
        value();
        ws();
        if (text[i] === ",") i++;
        else if (text[i] === "]") return void i++;
        else fail();
      }
    }
    if (c === '"') return string();
    if (c === "t") return literal("true");
    if (c === "f") return literal("false");
    if (c === "n") return literal("null");
    number.lastIndex = i;
    if (number.test(text)) return void (i = number.lastIndex);
    fail();
  };
  try {
    value();
    ws();
    return i < text.length ? i : -1;
  } catch (offset) {
    return typeof offset === "number" ? offset : 0;
  }
}

export function lineAndColumnAt(text: string, offset: number) {
  const before = text.slice(0, Math.max(0, Math.min(offset, text.length)));
  const lines = before.split("\n");
  return { line: lines.length, column: lines[lines.length - 1].length + 1 };
}

/** Parse JSON or throw an AgentPackageInputError whose path is `line L:column C`. */
export function parseJsonWithPosition(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    const message = errorMessage(error);
    const reported = /position (\d+)/i.exec(message);
    const offset = reported ? Number(reported[1]) : scanJsonSyntaxErrorOffset(text);
    const { line, column } = lineAndColumnAt(text, offset < 0 ? text.length : offset);
    const detail = message.replace(/\s*(?:in JSON )?at position \d+.*$/i, "").replace(/^JSON Parse error:\s*/i, "");
    throw new AgentPackageInputError(`The JSON is not valid (line ${line}, column ${column}).`, [
      { path: `line ${line}:column ${column}`, message: detail || "Invalid JSON" },
    ]);
  }
}

export type EmailAgentPackageState = {
  version: number;
  text: string;
  sequences: number;
  publishedRevision: string | null;
  active: boolean;
};
export type WhatsAppAgentPackageState = {
  etag: string;
  hasDraft: boolean;
  text: string;
  publishedRevision: { id: string; packageRevision: string | null; publishedAt: number } | null;
};

type AgentPackageKindProviderFor<K extends AgentPackageKind, State> = {
  kind: K;
  /** True when an uploaded JSON document is a package of this kind. */
  detect(bundle: unknown): boolean;
  loadState(shop: string): Promise<State>;
  /** The download named `name` (e.g. "email-draft"), a Response for an expected failure, or null if not this kind's. */
  download(shop: string, name: string): Promise<{ filename: string; body: unknown } | Response | null>;
  /** Validate and import a package as the DRAFT (never published). `draft` names it, `review` says where to publish. */
  importAsDraft(
    shop: string,
    bundle: unknown,
    options: { replace: boolean; source: string },
  ): Promise<{ draft: string; review: string }>;
  /** Save the raw JSON editor text for this kind; resolves to the success message. */
  saveRawDraft(shop: string, text: string, form: FormData): Promise<string>;
};
export type EmailAgentPackageKindProvider = AgentPackageKindProviderFor<"email", EmailAgentPackageState>;
export type WhatsAppAgentPackageKindProvider = AgentPackageKindProviderFor<"whatsapp", WhatsAppAgentPackageState>;
export type AgentPackageKindProvider = EmailAgentPackageKindProvider | WhatsAppAgentPackageKindProvider;
