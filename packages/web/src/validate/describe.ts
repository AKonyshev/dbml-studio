import {
  generateTableReference,
  type TableReferenceLabels,
} from "dbml-to-json-table-schema/src/asciidoc/generateTableReference";
import { initI18n } from "json-table-schema-visualizer/src/i18n/initI18n";
import { MESSAGES_RU } from "json-table-schema-visualizer/src/i18n/locales/ru";
import { MESSAGES_ZH_CN } from "json-table-schema-visualizer/src/i18n/locales/zh-cn";
import { MESSAGES_EN } from "json-table-schema-visualizer/src/i18n/messages";
import { type SupportedLocale } from "json-table-schema-visualizer/src/i18n/resolveLocale";

import { parseDbmlText } from "../document/parseDbmlText";
import { embedErrorText } from "../embed/embedError";
import { filterSchema } from "../embed/filterSchema";

/** One AsciiDoc section body, as the Antora build asks for it. */
export interface DescribeJob {
  command: "describe";
  model: string;
  text: string;
  tables: string[] | null;
  language: SupportedLocale;
}

export type DescribeResult = { asciidoc: string } | { problem: string };

const labelsFor = (locale: SupportedLocale): TableReferenceLabels => {
  const catalog =
    locale === "ru"
      ? MESSAGES_RU
      : locale === "zh-cn"
        ? MESSAGES_ZH_CN
        : MESSAGES_EN;

  return {
    columns: catalog["adoc.columns"],
    relations: catalog["adoc.relations"],
    noDescription: catalog["adoc.noDescription"],
  };
};

/**
 * The description text the frame's Export → AsciiDoc would produce, rendered
 * by the build instead of by a browser. It runs the same parser and filter the
 * validator does, so a model that generates is a model the frame can draw.
 */
export const runDescribe = (job: DescribeJob): DescribeResult => {
  // Registers the RU/ZH catalogs and sets the locale; the filter's messages
  // come from the same catalogs the labels do.
  initI18n(job.language);

  const parsed = parseDbmlText(job.text);

  if (parsed.schema === null) {
    return { problem: parsed.errorMessage ?? "the model could not be parsed" };
  }

  const filtered = filterSchema(parsed.schema, job.tables);

  if (!filtered.ok) {
    return { problem: embedErrorText(filtered.error) };
  }

  return {
    asciidoc: generateTableReference(
      filtered.schema.tables,
      filtered.schema.refs,
      { labels: labelsFor(job.language) },
    ),
  };
};
