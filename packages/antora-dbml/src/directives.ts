import { parseTables } from "./block";

export interface DescriptionDirective {
  lineIndex: number;
  /** The block target as written, trimmed; `.dbml` is resolved later. */
  target: string;
  /** `null` means the whole model. */
  tables: string[] | null;
}

export interface MalformedDirective {
  lineIndex: number;
  line: string;
}

export interface DirectiveScan {
  directives: DescriptionDirective[];
  malformed: MalformedDirective[];
}

const DIRECTIVE = /^dbml-tables::(.+?)\[(.*)\]$/;

/**
 * The AsciiDoc delimited blocks whose content is literal, so a
 * `dbml-tables::` line inside one is an example and must not be expanded.
 * `--` is the open block; the character runs need at least four characters. A
 * thematic break (`---`) is deliberately not one of them.
 *
 * A fenced code block is Asciidoctor's own exception: exactly three backticks,
 * optionally followed by an info string (` ```asciidoc `). Longer backtick
 * runs and `~~~` are not fences in Asciidoctor 2, so treating them as blocks
 * would swallow the rest of a page.
 */
const delimiterOf = (line: string): string | null => {
  const trimmed = line.trim();

  if (trimmed === "--") {
    return trimmed;
  }

  if (/^(?:-{4,}|\.{4,}|\+{4,}|\/{4,}|={4,}|\*{4,}|_{4,})$/.test(trimmed)) {
    return trimmed;
  }

  if (
    trimmed.startsWith("```") &&
    (trimmed.length === 3 || trimmed[3] !== "`")
  ) {
    return "```";
  }

  return null;
};

const tablesOf = (attributes: string): string[] | null => {
  const quoted = /tables\s*=\s*"([^"]*)"/.exec(attributes);

  if (quoted !== null) {
    return parseTables(quoted[1]);
  }

  const bare = /tables\s*=\s*([^,\]]+(?:,[^,\]]+)*)/.exec(attributes);

  return bare === null ? null : parseTables(bare[1]);
};

/**
 * The `dbml-tables::` lines of a page that are directives rather than prose.
 *
 * Lines inside a delimited block (listing, literal, example, sidebar, quote,
 * passthrough, comment, fences) are skipped: they are documentation examples,
 * not blocks to expand.
 */
export const scanDescriptionDirectives = (lines: string[]): DirectiveScan => {
  const directives: DescriptionDirective[] = [];
  const malformed: MalformedDirective[] = [];
  let open: string | null = null;

  lines.forEach((line, lineIndex) => {
    const delimiter = delimiterOf(line);

    if (open !== null) {
      if (line.trim() === open) {
        open = null;
      }
      return;
    }

    if (delimiter !== null) {
      open = delimiter;
      return;
    }

    if (!line.startsWith("dbml-tables::")) {
      return;
    }

    const match = DIRECTIVE.exec(line);

    if (match === null) {
      malformed.push({ lineIndex, line });
      return;
    }

    const target = match[1].trim();

    if (target === "") {
      malformed.push({ lineIndex, line });
      return;
    }

    directives.push({ lineIndex, target, tables: tablesOf(match[2]) });
  });

  return { directives, malformed };
};
