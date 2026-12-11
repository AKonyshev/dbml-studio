import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createDescriber } from "../describe";

let dir = "";

const validator = (source: string): string => {
  writeFileSync(path.join(dir, "validate.mjs"), source);
  return dir;
};

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "antora-dbml-describe-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("createDescriber", () => {
  it("sends the describe job with the configured language", () => {
    const vendorDir = validator(`
      let input = "";
      process.stdin.on("data", (chunk) => (input += chunk));
      process.stdin.on("end", () => {
        process.stdout.write(JSON.stringify({ asciidoc: input }));
      });
    `);

    const answer = createDescriber(
      vendorDir,
      "ru",
    )({
      model: "shop.dbml",
      text: "Table a { id int }",
      tables: ["a"],
    });

    expect(answer).toHaveProperty("asciidoc");
    expect(JSON.parse((answer as { asciidoc: string }).asciidoc)).toEqual({
      command: "describe",
      model: "shop.dbml",
      text: "Table a { id int }",
      tables: ["a"],
      language: "ru",
    });
  });

  it("runs the job once per model and table slice", () => {
    const log = path.join(dir, "runs.log");
    const vendorDir = validator(`
      import fs from "node:fs";
      let input = "";
      process.stdin.on("data", (chunk) => (input += chunk));
      process.stdin.on("end", () => {
        fs.appendFileSync(${JSON.stringify(log)}, input + "\\n");
        process.stdout.write(JSON.stringify({ asciidoc: "=== a\\n" }));
      });
    `);
    const describe = createDescriber(vendorDir, "en");
    const input = {
      model: "shop.dbml",
      text: "Table a { id int }",
      tables: null,
    };

    describe(input);
    describe(input);
    describe({ ...input, tables: ["a"] });

    expect(readFileSync(log, "utf8").trim().split("\n")).toHaveLength(2);
  });

  it("throws when the job exits non-zero, with what it said", () => {
    const vendorDir = validator(`console.error("boom"); process.exit(3);`);

    expect(() =>
      createDescriber(
        vendorDir,
        "en",
      )({
        model: "shop.dbml",
        text: "",
        tables: null,
      }),
    ).toThrow(/boom/);
  });

  it("throws on an answer in a shape it does not use", () => {
    const vendorDir = validator(
      `process.stdin.resume(); process.stdin.on("end", () => process.stdout.write("ok"));`,
    );

    expect(() =>
      createDescriber(
        vendorDir,
        "en",
      )({
        model: "shop.dbml",
        text: "",
        tables: null,
      }),
    ).toThrow(/shape it does not use/);
  });
});
