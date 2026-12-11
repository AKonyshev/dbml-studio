import {
  type JSONTableRef,
  type JSONTableTable,
} from "shared/types/tableSchema";

/** The words a host supplies, so the build and the viewer cannot drift. */
export interface TableReferenceLabels {
  /** The whole header row, leading pipe included. */
  columns: string;
  /** The relations heading. */
  relations: string;
  /** The caption of a table that carries no note. */
  noDescription: string;
}

export interface TableReferenceOptions {
  labels: TableReferenceLabels;
  /** When present, emitted as a level-2 title before the first table. */
  title?: string;
}

const oneLine = (value: string): string =>
  value.replace(/\r\n|\r|\n/g, " ").trim();

// A pipe inside a table cell would end the cell; an escaped one is a literal.
const cellText = (value: string | undefined): string =>
  oneLine(value ?? "").replace(/\|/g, "\\|");

/**
 * The "Table reference" section, as AsciiDoc.
 *
 * Levels are fixed: the title is `==`, tables `===`, relations `====`. The
 * viewer's export and the Antora build differ only in whether the title is
 * passed, because a page already carries its own section heading.
 */
export const generateTableReference = (
  tables: JSONTableTable[],
  refs: JSONTableRef[],
  options: TableReferenceOptions,
): string => {
  const { labels, title } = options;
  let asciidoc = title === undefined ? "" : `== ${title}\n`;

  tables.forEach((table) => {
    asciidoc += `=== ${table.name}\n`;
    asciidoc += '[cols="1,1,1", options="header"]\n';
    const caption = oneLine(table.note ?? "");
    asciidoc += `.${caption === "" ? labels.noDescription : caption}\n`;
    asciidoc += "|===\n";
    asciidoc += `${labels.columns}\n`;

    table.fields.forEach((field) => {
      asciidoc += `| ${cellText(field.name)} | ${cellText(field.type.type_name)} | ${cellText(field.note)}\n`;
    });

    asciidoc += "|===\n";

    const tableRefs = refs.filter(
      (ref) =>
        ref.endpoints[0].tableName === table.name ||
        ref.endpoints[1].tableName === table.name,
    );

    if (tableRefs.length > 0) {
      asciidoc += `==== ${labels.relations}\n`;
      tableRefs.forEach((relation) => {
        asciidoc += `- ${relation.endpoints[0].fieldNames.join(", ")} -> ${relation.endpoints[1].tableName}.${relation.endpoints[1].fieldNames.join(", ")}\n`;
      });
    }

    asciidoc += "\n---\n\n";
  });

  return asciidoc;
};
