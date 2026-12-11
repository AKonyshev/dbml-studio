let input = "";
process.stdin.on("data", (chunk) => (input += String(chunk)));
process.stdin.on("end", () => {
  const job = JSON.parse(input);

  if (job.command === "describe") {
    if (String(job.text).includes("BROKEN")) {
      process.stdout.write(JSON.stringify({ problem: "the model is BROKEN" }));
      return;
    }

    if (String(job.tables).includes("ordre")) {
      process.stdout.write(
        JSON.stringify({ problem: "Table not found: ordre" }),
      );
      return;
    }

    const tables = [
      ["shop.order", "An order", "Primary key"],
      ["shop.order_item", "No description", ""],
    ];
    const lines = [];

    tables.forEach(([name, note, fieldNote], index) => {
      lines.push(
        `=== ${name}`,
        '[cols="1,1,1", options="header"]',
        `.${note}`,
        "|===",
        "| Name | Type | Description",
        `| id | uuid | ${fieldNote}`,
        "|===",
        "==== Relations:",
        `- id -> other_${index}.id`,
        "",
        "---",
        "",
      );
    });

    lines.push(`Language ${job.language}`);

    if (job.tables !== null) {
      lines.push(`Tables ${job.tables.join(",")}`);
    }

    process.stdout.write(JSON.stringify({ asciidoc: lines.join("\n") + "\n" }));
    return;
  }

  const { blocks } = job;
  const findings = blocks
    .filter((block) => String(block.text).includes("BROKEN"))
    .map((block) => ({
      id: block.id,
      model: block.model,
      problem: "the model is BROKEN",
    }));
  process.stdout.write(JSON.stringify({ findings }));
});
