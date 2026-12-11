import { generateTableReference } from "./generateTableReference";

const labels = {
  columns: "| Name | Type | Description",
  relations: "Relations:",
  noDescription: "No description",
};

const tables = [
  {
    name: "shop.order",
    note: "An order",
    x: 0,
    y: 0,
    fields: [
      {
        name: "id",
        type: { type_name: "uuid", is_enum: false },
        is_relation: false,
        note: "Primary key",
      },
    ],
    indexes: [],
  },
];

const refs = [
  {
    endpoints: [
      { relation: "1", tableName: "shop.order", fieldNames: ["id"] },
      {
        relation: "*",
        tableName: "shop.order_item",
        fieldNames: ["order_id"],
      },
    ],
  },
];

test("matches the export's format, title included", () => {
  expect(
    generateTableReference(tables as never, refs as never, {
      labels,
      title: "Table reference",
    }),
  ).toBe(
    "== Table reference\n" +
      "=== shop.order\n" +
      '[cols="1,1,1", options="header"]\n' +
      ".An order\n" +
      "|===\n" +
      "| Name | Type | Description\n" +
      "| id | uuid | Primary key\n" +
      "|===\n" +
      "==== Relations:\n" +
      "- id -> shop.order_item.order_id\n" +
      "\n---\n\n",
  );
});

test("without a title it starts at the first table, for a page section", () => {
  const out = generateTableReference(tables, refs as never, { labels });

  expect(out.startsWith("=== shop.order\n")).toBe(true);
  expect(out).not.toContain("== Table reference");
});

test("escapes a pipe in a cell and collapses newlines in notes", () => {
  const broken = [
    {
      ...tables[0],
      note: "An\norder",
      fields: [{ ...tables[0].fields[0], note: "a | b\nc" }],
    },
  ];

  const out = generateTableReference(broken, [], { labels });

  expect(out).toContain(".An order\n");
  expect(out).toContain("| id | uuid | a \\| b c\n");
  expect(out).not.toContain("a | b c");
});

test("escapes table delimiters in field names and types", () => {
  const field = {
    ...tables[0].fields[0],
    name: "order|number",
    type: { type_name: "custom|type", is_enum: false },
  };
  const out = generateTableReference([{ ...tables[0], fields: [field] }], [], {
    labels,
  });

  expect(out).toContain("| order\\|number | custom\\|type | Primary key\n");
});

test.each(["", " \n "])(
  "uses a fallback caption for a blank note %p",
  (note) => {
    const out = generateTableReference([{ ...tables[0], note }], [], {
      labels,
    });

    expect(out).toContain(".No description\n|===\n");
  },
);
