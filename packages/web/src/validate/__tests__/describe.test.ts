import { MESSAGES_EN } from "json-table-schema-visualizer/src/i18n/messages";
import { MESSAGES_RU } from "json-table-schema-visualizer/src/i18n/locales/ru";

import { runDescribe } from "../describe";

const MODEL = `
Table "shop"."order" {
  id uuid [pk, note: 'Primary key']
  Note: 'An order'
}
Table "shop"."order_item" {
  id uuid [pk]
  order_id uuid [note: 'The order']
}
Ref: "shop"."order"."id" < "shop"."order_item"."order_id"
`;

test("renders the section body with the configured labels", () => {
  const result = runDescribe({
    command: "describe",
    model: "shop.dbml",
    text: MODEL,
    tables: null,
    language: "ru",
  });

  expect(result).toHaveProperty("asciidoc");
  const { asciidoc } = result as { asciidoc: string };

  expect(asciidoc.startsWith("=== shop.order\n")).toBe(true);
  expect(asciidoc).not.toContain("== Table reference");
  expect(asciidoc).toContain(MESSAGES_RU["adoc.columns"]);
  expect(asciidoc).toContain(".An order");
  expect(asciidoc).toContain(`==== ${MESSAGES_RU["adoc.relations"]}`);
});

test("uses the English labels for the English job", () => {
  const result = runDescribe({
    command: "describe",
    model: "shop.dbml",
    text: MODEL,
    tables: null,
    language: "en",
  });

  const { asciidoc } = result as { asciidoc: string };

  expect(asciidoc).toContain(MESSAGES_EN["adoc.columns"]);
  expect(asciidoc).toContain(`==== ${MESSAGES_EN["adoc.relations"]}`);
});

test("reports a parse error as a problem instead of throwing", () => {
  expect(
    runDescribe({
      command: "describe",
      model: "bad.dbml",
      text: "Table {",
      tables: null,
      language: "en",
    }),
  ).toEqual({ problem: expect.any(String) });
});

test("reports an unresolved tables= name in the job language", () => {
  const result = runDescribe({
    command: "describe",
    model: "shop.dbml",
    text: MODEL,
    tables: ["ordre"],
    language: "ru",
  });

  expect((result as { problem: string }).problem).toContain("ordre");
});

test("draws only the tables= slice and the relations between them", () => {
  const result = runDescribe({
    command: "describe",
    model: "shop.dbml",
    text: MODEL,
    tables: ["order"],
    language: "en",
  });

  const { asciidoc } = result as { asciidoc: string };

  expect(asciidoc).toContain("=== shop.order");
  expect(asciidoc).not.toContain("shop.order_item");
  expect(asciidoc).not.toContain("order_item.order_id");
});
