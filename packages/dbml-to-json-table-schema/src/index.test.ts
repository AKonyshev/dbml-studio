import { DiagnosticError } from "shared/types/diagnostic";

import { parseDBMLToJSON } from "./index";

test("preserves PostgreSQL GIN indexes in the visualization schema", () => {
  const { tables } = parseDBMLToJSON(`
Table documents {
  tags jsonb

  Indexes {
    tags [type: gin, name: "documents_tags_gin"]
  }
}
`);

  expect(tables[0].indexes).toMatchObject([
    { name: "documents_tags_gin", type: "gin" },
  ]);
});

test("reports a source location when neither parser can read the DBML", () => {
  expect(() => parseDBMLToJSON("Table documents {")).toThrow(DiagnosticError);
});
