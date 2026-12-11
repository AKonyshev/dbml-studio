import { Parser, type CompilerDiagnostic, type RawDatabase } from "@dbml/core";
import { DiagnosticError } from "shared/types/diagnostic";

import { applyMetaInfoToSchema, extractMetaInfo } from "./utils/metainfo";
import { dbmlSchemaToJSONTableSchema } from "./utils/transfomers/dbmlSchemaToJSONTableSchema";
import { validateSchema } from "./validators";

import type { JSONTableSchema } from "shared/types/tableSchema";

export { upsertMetaInfoInDbml } from "./utils/metainfo";
// The delimiters are part of the format, not an implementation detail: the web
// editor's grammar highlights the block and has to agree with the writer about
// where it begins and ends.
export { METAINFO_END, METAINFO_START } from "./utils/metainfo";
export type { TableCoordEntry } from "./utils/metainfo";

const parseRawSchema = (dbmlCode: string): RawDatabase => {
  try {
    return Parser.parseDBMLToJSON(dbmlCode);
  } catch (legacyError) {
    // The v2 grammar accepts PostgreSQL index methods such as GIN.
    try {
      return Parser.parseDBMLToJSONv2(dbmlCode);
    } catch {
      // Keep the existing editor diagnostic when both parsers reject the input.
      throw legacyError;
    }
  }
};

export const parseDBMLToJSON = (dbmlCode: string): JSONTableSchema => {
  try {
    const rawParsedSchema = parseRawSchema(dbmlCode);
    validateSchema(rawParsedSchema);
    const schema = dbmlSchemaToJSONTableSchema(rawParsedSchema);
    const metaInfo = extractMetaInfo(dbmlCode);
    if (metaInfo != null) {
      applyMetaInfoToSchema(schema, metaInfo);
    }
    return schema;
  } catch (error) {
    if ("location" in (error as any) && "message" in (error as any)) {
      const _error = error as CompilerDiagnostic;

      const locationEnd = _error.location.end;
      const locationStart = _error.location.start;

      if (locationEnd === undefined || locationStart === undefined) {
        throw error;
      }

      throw new DiagnosticError(
        {
          end: {
            column: locationEnd.column - 1,
            line: locationEnd.line - 1,
          },
          start: {
            column: locationStart.column - 1,
            line: locationStart.line - 1,
          },
        },
        _error.message,
      );
    }
    throw error;
  }
};
