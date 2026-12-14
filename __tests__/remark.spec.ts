import { describe, expect, it } from "vitest";
import { markdownItAnimarkEmbed, remarkAnimarkEmbed } from "../src/remark";

const DSL = 'flowchart\n\nnode a : "A <b> & C"\na -> a';
const tree = () => ({
  type: "root",
  children: [
    { type: "code", lang: "ts", value: "const a = 1;" },
    { type: "blockquote", children: [{ type: "code", lang: "animark", value: DSL }] },
  ],
});

describe("remarkAnimarkEmbed", () => {
  it("emits an MDX element (nested blocks included) and leaves other code alone", () => {
    const root = tree();
    remarkAnimarkEmbed({ theme: "dark" })(root);
    expect(root.children[0]).toEqual({ type: "code", lang: "ts", value: "const a = 1;" });
    expect(root.children[1].children?.[0]).toEqual({
      type: "mdxJsxFlowElement",
      name: "animark-diagram",
      attributes: [
        { type: "mdxJsxAttribute", name: "dsl", value: DSL },
        { type: "mdxJsxAttribute", name: "theme", value: "dark" },
      ],
      children: [],
    });
  });

  it('format "html" emits one escaped line', () => {
    const root = tree();
    remarkAnimarkEmbed({ format: "html", height: 300 })(root);
    const node = root.children[1].children?.[0] as { type: string; value: string };
    expect(node.type).toBe("html");
    expect(node.value).toBe('<animark-diagram dsl="flowchart&#10;&#10;node a : &quot;A &lt;b&gt; &amp; C&quot;&#10;a -&gt; a" height="300"></animark-diagram>');
  });

  it("markdown-it: converts animark fences and delegates the rest", () => {
    const md = { renderer: { rules: { fence: () => "<pre>other</pre>" } as Record<string, unknown> } };
    markdownItAnimarkEmbed(md);
    const fence = md.renderer.rules.fence as (tokens: { info: string; content: string }[], i: number) => string;
    expect(fence([{ info: "animark", content: "flowchart\n" }], 0)).toBe('<animark-diagram dsl="flowchart"></animark-diagram>\n');
    expect(fence([{ info: "ts", content: "x" }], 0)).toBe("<pre>other</pre>");
  });
});
