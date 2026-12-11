import { spawnSync } from "node:child_process";
import path from "node:path";

import { type Language } from "./config";

export interface DescribeInput {
  model: string;
  text: string;
  tables: string[] | null;
}

export type DescribeAnswer = { asciidoc: string } | { problem: string };

const isAnswer = (value: unknown): value is DescribeAnswer => {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const record = value as { asciidoc?: unknown; problem?: unknown };

  return (
    typeof record.asciidoc === "string" || typeof record.problem === "string"
  );
};

/**
 * The build's half of the describe job: one child process per distinct
 * `(model, tables)` per build, answered by the same vendored bundle the
 * validator runs. A model named on several pages is described once.
 */
export const createDescriber = (
  vendorDir: string,
  language: Language,
): ((input: DescribeInput) => DescribeAnswer) => {
  const cache = new Map<string, DescribeAnswer>();
  const script = path.join(vendorDir, "validate.mjs");

  return (input) => {
    const key = `${input.model}\u0000${JSON.stringify(input.tables)}`;
    const cached = cache.get(key);

    if (cached !== undefined) {
      return cached;
    }

    const result = spawnSync(process.execPath, [script], {
      input: JSON.stringify({
        command: "describe",
        model: input.model,
        text: input.text,
        tables: input.tables,
        language,
      }),
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });

    if (result.error !== undefined || result.status !== 0) {
      const said =
        result.error === undefined ? (result.stderr?.trim() ?? "") : "";
      const reason =
        result.error?.message ??
        (said === "" ? `exit code ${String(result.status)}` : said);

      throw new Error(
        `antora-dbml: the model describer could not run: ${reason}`,
      );
    }

    let answer: unknown;

    try {
      answer = JSON.parse(result.stdout);
    } catch {
      answer = null;
    }

    if (!isAnswer(answer)) {
      throw new Error(
        "antora-dbml: the model describer answered in a shape it does not use",
      );
    }

    cache.set(key, answer);

    return answer;
  };
};
