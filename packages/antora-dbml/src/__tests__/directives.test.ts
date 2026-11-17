import { scanDescriptionDirectives } from "../directives";

describe("scanDescriptionDirectives", () => {
  it("finds a plain directive", () => {
    expect(scanDescriptionDirectives(["dbml-tables::shop[]"])).toEqual({
      directives: [{ lineIndex: 0, target: "shop", tables: null }],
      malformed: [],
    });
  });

  it("reads a quoted tables list", () => {
    expect(
      scanDescriptionDirectives(['dbml-tables::shop[tables="well, bore"]']),
    ).toEqual({
      directives: [{ lineIndex: 0, target: "shop", tables: ["well", "bore"] }],
      malformed: [],
    });
  });

  it("reads an unquoted tables list", () => {
    expect(
      scanDescriptionDirectives(["dbml-tables::shop[tables=a,b]"]),
    ).toEqual({
      directives: [{ lineIndex: 0, target: "shop", tables: ["a", "b"] }],
      malformed: [],
    });
  });

  it("ignores an attribute it does not know", () => {
    expect(
      scanDescriptionDirectives(["dbml-tables::shop[height=600]"]),
    ).toEqual({
      directives: [{ lineIndex: 0, target: "shop", tables: null }],
      malformed: [],
    });
  });

  it("finds several directives and keeps their lines", () => {
    const scan = scanDescriptionDirectives([
      "= Title",
      "",
      "dbml-tables::a[]",
      "",
      "text",
      "dbml-tables::b[]",
    ]);

    expect(scan.directives).toEqual([
      { lineIndex: 2, target: "a", tables: null },
      { lineIndex: 5, target: "b", tables: null },
    ]);
  });

  it("reports a line with no closing bracket", () => {
    const line = "dbml-tables::shop";

    expect(scanDescriptionDirectives([line])).toEqual({
      directives: [],
      malformed: [{ lineIndex: 0, line }],
    });
  });

  it("reports an empty target", () => {
    expect(scanDescriptionDirectives(["dbml-tables::[]"])).toEqual({
      directives: [],
      malformed: [{ lineIndex: 0, line: "dbml-tables::[]" }],
    });
  });

  it("ignores an indented line", () => {
    expect(scanDescriptionDirectives(["  dbml-tables::shop[]"])).toEqual({
      directives: [],
      malformed: [],
    });
  });

  it.each([
    ["----", "----"],
    ["....", "...."],
    ["++++", "++++"],
    ["////", "////"],
    ["====", "===="],
    ["****", "****"],
    ["____", "____"],
    ["--", "--"],
    ["```", "```"],
    ["```asciidoc", "```"],
  ])("does not see a directive inside a %p block", (open, close) => {
    expect(
      scanDescriptionDirectives([open, "dbml-tables::shop[]", close])
        .directives,
    ).toEqual([]);
  });

  it("sees a directive after a language-tagged fence", () => {
    expect(
      scanDescriptionDirectives([
        "```asciidoc",
        "text",
        "```",
        "dbml-tables::shop[]",
      ]),
    ).toEqual({
      directives: [{ lineIndex: 3, target: "shop", tables: null }],
      malformed: [],
    });
  });

  it("does not treat a tilde run as a block", () => {
    expect(
      scanDescriptionDirectives(["~~~", "dbml-tables::shop[]", "~~~"])
        .directives,
    ).toEqual([{ lineIndex: 1, target: "shop", tables: null }]);
  });

  it("does not treat a thematic break as a block", () => {
    expect(
      scanDescriptionDirectives(["---", "dbml-tables::shop[]", "---"])
        .directives,
    ).toEqual([{ lineIndex: 1, target: "shop", tables: null }]);
  });

  it("sees a directive after a closed block", () => {
    expect(
      scanDescriptionDirectives([
        "----",
        "code",
        "----",
        "dbml-tables::shop[]",
      ]),
    ).toEqual({
      directives: [{ lineIndex: 3, target: "shop", tables: null }],
      malformed: [],
    });
  });
});
