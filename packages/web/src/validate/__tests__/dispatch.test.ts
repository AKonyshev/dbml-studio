import { dispatchJob } from "../dispatch";

test("sends a job without a command to the validator", () => {
  expect(dispatchJob({ blocks: [] })).toEqual({ findings: [] });
});

test("sends command describe to the describer", () => {
  const out = dispatchJob({
    command: "describe",
    model: "a.dbml",
    text: "Table a {\n  id int\n}\n",
    tables: null,
    language: "en",
  });

  expect(out).toHaveProperty("asciidoc");
});
