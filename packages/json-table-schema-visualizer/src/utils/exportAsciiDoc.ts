import { generateTableReference } from "dbml-to-json-table-schema/src/asciidoc/generateTableReference";

import type { JSONTableRef, JSONTableTable } from "shared/types/tableSchema";

import { t } from "@/i18n/t";

/**
 * The diagram's Export → AsciiDoc. The format itself lives in the shared
 * generator, because the Antora build renders the same section from the same
 * model and the two must not drift.
 */
export const generateAsciiDoc = (
  tables: JSONTableTable[],
  refs: JSONTableRef[],
): string =>
  generateTableReference(tables, refs, {
    title: t("adoc.title"),
    labels: {
      columns: t("adoc.columns"),
      relations: t("adoc.relations"),
      noDescription: t("adoc.noDescription"),
    },
  });
