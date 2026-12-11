import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import {
  diagramHtml,
  errorHtml,
  FRAME_DIR,
  frameSrc,
  hostAssetsHtml,
  MODELS_DIR,
  pageId,
  parseHeight,
  parseTables,
  parseTheme,
  resolveModel,
} from "./block";
import {
  describeValue,
  readConfig,
  type DbmlConfig,
  type Theme,
} from "./config";
import { createDescriber } from "./describe";
import {
  findingMessage,
  runValidator,
  type CollectedBlock,
} from "./validation";

// The few parts of Antora and Asciidoctor.js this file touches, typed here:
// neither ships types for its extension API.
interface Logger {
  warn: (message: string) => void;
  error: (message: string) => void;
}
interface SiteFile {
  contents: Buffer;
  out: { path: string };
}
interface Vars {
  playbook: { dir?: string };
  siteAsciiDocConfig: { extensions?: unknown[] };
  siteCatalog: { addFile: (file: SiteFile) => void };
}
export interface AntoraContext {
  getLogger: (name: string) => Logger;
  once: (event: "beforeProcess", listener: (vars: Vars) => void) => void;
  on: (event: "documentsConverted", listener: (vars: Vars) => void) => void;
}
interface PageFile {
  src: { component: string; version: string; module: string; relative: string };
  out?: { rootPath: string };
}
interface SourceCursor {
  getLineNumber: () => number;
}
interface DocumentNode extends AsciiDocNode {
  isNested: () => boolean;
  getReader: () => {
    getCursor: () => SourceCursor;
    pushInclude: (
      lines: string[],
      file: undefined,
      path: undefined,
      line: number,
      attrs: Record<string, unknown>,
    ) => unknown;
  };
}
interface AsciiDocNode {
  getContext: () => string;
  getDocument: () => DocumentNode;
  getBlocks: () => AsciiDocNode[];
  getSourceLines?: () => string[];
  getSourceLocation: () => SourceCursor | undefined;
}
interface MacroDsl {
  named: (name: string) => void;
  parseContentAs: (type: "raw") => void;
  parseAttributes: (
    parent: AsciiDocNode,
    source: string,
    options: { sub_attributes: true },
  ) => Record<string, unknown>;
  process: (
    fn: (
      parent: AsciiDocNode,
      target: string,
      attrs: Record<string, unknown>,
    ) => unknown,
  ) => void;
  createBlock: (
    parent: AsciiDocNode,
    context: "pass" | "paragraph",
    source: string,
  ) => unknown;
}
interface TreeProcessorDsl {
  process: (fn: (doc: DocumentNode) => DocumentNode) => void;
}
interface Registry {
  blockMacro: (definition: (this: MacroDsl) => void) => void;
  treeProcessor: (definition: (this: TreeProcessorDsl) => void) => void;
}

const isSectionContainer = (node: AsciiDocNode): boolean =>
  ["document", "preamble", "section"].includes(node.getContext());

const LOGGER = "antora-dbml";

/** Every file under `dir`, as paths relative to it with `/` separators. */
const filesUnder = (dir: string, prefix = ""): string[] =>
  readdirSync(path.join(dir, prefix), { withFileTypes: true }).flatMap(
    (entry) => {
      const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
      return entry.isDirectory() ? filesUnder(dir, relative) : [relative];
    },
  );

/**
 * The extension, with the folder its frame, host script and validator are
 * read from. `src/index.ts` binds the package's own `vendor/`; the build test
 * binds a fake one.
 *
 * `register` destructures `{ config }` in its parameter list on purpose:
 * that is how Antora knows to call it with the variables object and the
 * generator as `this` (see tsconfig.build.json on why the target matters).
 */
export const createExtension = (vendorDir: string) =>
  function register(
    this: AntoraContext,
    { config }: { config: Record<string, unknown> },
  ) {
    const logger = this.getLogger(LOGGER);
    let settings: DbmlConfig | null = null;
    // Every use is after `beforeProcess`, which sets it or stops the build.
    const loaded = (): DbmlConfig => {
      if (settings === null)
        throw new Error("antora-dbml: used before its settings were read");
      return settings;
    };
    const blocks = new Map<string, CollectedBlock>();
    // Path inside the models folder → absolute file.
    const models = new Map<string, string>();
    // Path inside the models folder → its text, so a model named on many pages
    // is read once.
    const texts = new Map<string, string>();
    // Blocks that ended as an in-page error; `validate: error` counts them.
    let unresolved = 0;
    // The same, for dbml-tables:: directives. They never enter `blocks`: a
    // description that generated was already parsed and filtered.
    let descriptionProblems = 0;
    let missingDescriptionModels = 0;

    const isFile = (file: string): boolean => {
      try {
        return statSync(file).isFile();
      } catch {
        return false;
      }
    };

    const drawBlock = (
      file: PageFile,
      index: number,
      target: string,
      attrs: Record<string, unknown>,
      first: boolean,
    ): string => {
      const current = loaded();
      const page = pageId(file.src);
      const where = `${page}, block ${index}`;
      const rootPath = file.out?.rootPath ?? ".";

      const resolved = resolveModel(target);
      if (!resolved.ok) {
        unresolved += 1;
        logger.error(`${where}: ${resolved.problem}`);
        return errorHtml(resolved.problem);
      }
      const modelFile = path.join(current.modelsDir, resolved.relative);
      if (!isFile(modelFile)) {
        const problem = `no model ${resolved.relative} in the models folder`;
        unresolved += 1;
        logger.error(`${where}: ${problem}`);
        return errorHtml(problem);
      }

      let height = current.height;
      if (attrs.height !== undefined) {
        const parsed = parseHeight(attrs.height);
        if (parsed === null) {
          logger.warn(
            `${where}: height must be a positive whole number, not ${describeValue(attrs.height)}`,
          );
        } else {
          height = parsed;
        }
      }
      let blockTheme: Theme | null = null;
      if (attrs.theme !== undefined) {
        blockTheme = parseTheme(attrs.theme);
        if (blockTheme === null) {
          logger.warn(
            `${where}: theme must be light or dark, not ${describeValue(attrs.theme)}`,
          );
        }
      }
      const theme = blockTheme ?? current.theme ?? "light";
      const tables = parseTables(attrs.tables);

      models.set(resolved.relative, modelFile);
      let text = texts.get(resolved.relative);
      if (text === undefined) {
        text = readFileSync(modelFile, "utf8");
        texts.set(resolved.relative, text);
      }
      const id = `${page}#${index}`;
      blocks.set(id, {
        id,
        page,
        index,
        model: resolved.relative,
        text,
        tables,
      });

      return (
        (first ? hostAssetsHtml(rootPath) : "") +
        diagramHtml({
          src: frameSrc(rootPath, resolved.relative, tables, theme),
          height,
          title: target.trim(),
        })
      );
    };

    const describeBlock = (
      file: PageFile,
      index: number,
      target: string,
      tables: string[] | null,
      describe: ReturnType<typeof createDescriber>,
    ): string[] => {
      const current = loaded();
      const page = pageId(file.src);
      const where = `${page}, description block ${index}`;
      const resolved = resolveModel(target);

      if (!resolved.ok) {
        missingDescriptionModels += 1;
        logger.error(`${where}: ${resolved.problem}`);
        return [`CAUTION: ${resolved.problem}`];
      }

      const modelFile = path.join(current.modelsDir, resolved.relative);

      if (!isFile(modelFile)) {
        const problem = `no model ${resolved.relative} in the models folder`;
        missingDescriptionModels += 1;
        logger.error(`${where}: ${problem}`);
        return [`CAUTION: ${problem}`];
      }

      let text = texts.get(resolved.relative);
      if (text === undefined) {
        text = readFileSync(modelFile, "utf8");
        texts.set(resolved.relative, text);
      }

      const answer = describe({
        model: resolved.relative,
        text,
        tables,
      });

      if ("problem" in answer) {
        descriptionProblems += 1;

        if (current.validate === "error") {
          logger.error(`${where}: ${answer.problem}`);
        } else if (current.validate === "warn") {
          logger.warn(`${where}: ${answer.problem}`);
        }

        return [`CAUTION: ${answer.problem}`];
      }

      return answer.asciidoc.split("\n");
    };

    this.once("beforeProcess", ({ playbook, siteAsciiDocConfig }) => {
      // Throws ConfigError, which stops the build with its message.
      settings = readConfig(config, playbook.dir ?? process.cwd());
      // One describer per build, so the child process is not started again for
      // a model that a second page also describes.
      const describe = createDescriber(vendorDir, settings.language);

      siteAsciiDocConfig.extensions = [
        ...(siteAsciiDocConfig.extensions ?? []),
        {
          // Antora calls this once per document it loads, with that page.
          register: (registry: Registry, { file }: { file: PageFile }) => {
            let index = 0;
            let hostEmitted = false;
            registry.blockMacro(function () {
              this.named("dbml");
              this.process((parent, target, attrs) => {
                index += 1;
                const html = drawBlock(
                  file,
                  index,
                  target,
                  attrs,
                  !hostEmitted,
                );
                if (html.includes("<iframe")) hostEmitted = true;
                return this.createBlock(parent, "pass", html);
              });
            });

            const page = pageId(file.src);
            let descriptionIndex = 0;
            registry.blockMacro(function () {
              this.named("dbml-tables");
              // Keep the original attribute list for examples in compound blocks.
              this.parseContentAs("raw");
              this.process((parent, target, attrs) => {
                const attributes =
                  typeof attrs.text === "string" ? attrs.text : "";
                const doc = parent.getDocument();
                const source = `dbml-tables::${target}[${attributes}]`;

                // AsciiDoc table cells can have a nested document as their root.
                if (doc.isNested() || !isSectionContainer(parent)) {
                  return this.createBlock(parent, "paragraph", source);
                }

                descriptionIndex += 1;
                if (target.trim() === "") {
                  logger.warn(
                    `${page}, description block ${descriptionIndex}: malformed directive "${source}"`,
                  );
                  return this.createBlock(parent, "paragraph", source);
                }

                const parsed = this.parseAttributes(parent, attributes, {
                  sub_attributes: true,
                });
                const lines = describeBlock(
                  file,
                  descriptionIndex,
                  target,
                  parseTables(parsed.tables),
                  describe,
                );

                // The live reader lets the parser assign the same section IDs,
                // nesting and captions as for pasted text.
                const reader = doc.getReader();
                const line = reader.getCursor().getLineNumber();
                reader.pushInclude(
                  ["", ...lines, ""],
                  undefined,
                  undefined,
                  line,
                  {},
                );
                return parent;
              });
            });

            registry.treeProcessor(function () {
              this.process((doc) => {
                // Incomplete macro syntax is parsed as text. Warn only in the
                // ordinary document flow and leave the paragraph intact.
                const warnMalformed = (container: AsciiDocNode): void => {
                  for (const block of container.getBlocks()) {
                    if (isSectionContainer(block)) {
                      warnMalformed(block);
                    } else if (block.getContext() === "paragraph") {
                      const source = block.getSourceLines?.()[0];
                      if (
                        source !== undefined &&
                        source.startsWith("dbml-tables::") &&
                        (!source.includes("[") ||
                          !source.trimEnd().endsWith("]"))
                      ) {
                        const line = block.getSourceLocation()?.getLineNumber();
                        const where =
                          line === undefined ? page : `${page}, line ${line}`;
                        logger.warn(
                          `${where}: malformed directive "${source}"`,
                        );
                      }
                    }
                  }
                };
                if (!doc.isNested()) warnMalformed(doc);
                return doc;
              });
            });
          },
        },
      ];
    });

    this.on("documentsConverted", ({ siteCatalog }) => {
      const current = loaded();
      let problems = 0;

      if (current.validate !== "off" && blocks.size > 0) {
        const all = [...blocks.values()];
        const findings = runValidator(
          path.join(vendorDir, "validate.mjs"),
          all,
        );
        for (const finding of findings) {
          const block = blocks.get(finding.id);
          if (block === undefined) continue;
          const message = findingMessage(block, finding);
          if (current.validate === "error") logger.error(message);
          else logger.warn(message);
        }
        problems = findings.length;
      }

      // Checked before the early return below: a site whose only blocks are
      // broken must fail too. Antora's default failure level is `fatal`, so a
      // logged error alone would not fail the build that asked for exactly that.
      if (
        current.validate === "error" &&
        problems + unresolved + descriptionProblems + missingDescriptionModels >
          0
      ) {
        const parts: string[] = [];
        if (problems > 0) parts.push(`${problems} problem(s) in DBML models`);
        if (unresolved > 0)
          parts.push(`${unresolved} block(s) without a model`);
        if (descriptionProblems > 0)
          parts.push(`${descriptionProblems} problem(s) in DBML descriptions`);
        if (missingDescriptionModels > 0)
          parts.push(
            `${missingDescriptionModels} description block(s) without a model`,
          );
        throw new Error(
          `antora-dbml: ${parts.join(" and ")} (validate: error)`,
        );
      }

      if (blocks.size === 0) return;

      const add = (outPath: string, file: string): void => {
        siteCatalog.addFile({
          contents: readFileSync(file),
          out: { path: outPath },
        });
      };

      const frameDir = path.join(vendorDir, "frame");
      for (const relative of filesUnder(frameDir)) {
        add(`${FRAME_DIR}/${relative}`, path.join(frameDir, relative));
      }
      for (const name of ["frame-host.js", "frame-host.css"]) {
        add(`${FRAME_DIR}/${name}`, path.join(vendorDir, name));
      }
      for (const [relative, file] of models) {
        add(`${FRAME_DIR}/${MODELS_DIR}/${relative}`, file);
      }
    });
  };
