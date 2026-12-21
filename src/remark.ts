// Turns ```animark fenced code blocks into <animark-diagram dsl="..."> elements.
// No dependencies: the node types are declared structurally. The page still has to load "@animark-org/embed" on the client.

export interface AnimarkMarkdownOptions {
  /**
   * "mdx" (default) emits an MDX JSX element: Docusaurus, Nextra, any MDX pipeline (Docusaurus compiles .md as MDX too).
   * "html" emits a raw HTML node: plain remark → rehype pipelines that allow raw HTML.
   */
  format?: "mdx" | "html";
  theme?: "light" | "dark" | "auto";
  locale?: "en" | "zh-CN";
  height?: number;
  baseUrl?: string;
}

interface MdastNode {
  type: string;
  lang?: string | null;
  value?: string;
  name?: string;
  attributes?: { type: "mdxJsxAttribute"; name: string; value: string }[];
  children?: MdastNode[];
}

const LANGUAGE = "animark";

function attributesOf(dsl: string, options: AnimarkMarkdownOptions): [string, string][] {
  const out: [string, string][] = [["dsl", dsl]];
  if (options.theme) out.push(["theme", options.theme]);
  if (options.locale) out.push(["locale", options.locale]);
  if (options.height) out.push(["height", String(options.height)]);
  if (options.baseUrl) out.push(["base-url", options.baseUrl]);
  return out;
}

const escapeAttribute = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\r\n|\r|\n/g, "&#10;");

/** Kept on one line: a blank line inside a raw HTML block would end the block */
function toHtml(dsl: string, options: AnimarkMarkdownOptions): string {
  const attributes = attributesOf(dsl, options).map(([name, value]) => `${name}="${escapeAttribute(value)}"`);
  return `<animark-diagram ${attributes.join(" ")}></animark-diagram>`;
}

function toNode(dsl: string, options: AnimarkMarkdownOptions): MdastNode {
  if (options.format === "html") return { type: "html", value: toHtml(dsl, options) };
  return {
    type: "mdxJsxFlowElement",
    name: "animark-diagram",
    attributes: attributesOf(dsl, options).map(([name, value]) => ({ type: "mdxJsxAttribute", name, value })),
    children: [],
  };
}

export function remarkAnimarkEmbed(options: AnimarkMarkdownOptions = {}) {
  const visit = (node: MdastNode): void => {
    const children = node.children;
    if (!children) return;
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (child.type === "code" && child.lang === LANGUAGE) children[i] = toNode(child.value ?? "", options);
      else visit(child);
    }
  };
  return (tree: object): void => visit(tree as MdastNode);
}

interface MarkdownItToken {
  info: string;
  content: string;
}
type FenceRule = (tokens: MarkdownItToken[], index: number, ...rest: unknown[]) => string;
interface MarkdownItLike {
  renderer: { rules: Record<string, unknown> };
}

/** The same conversion for markdown-it based sites (VitePress does not run remark) */
export function markdownItAnimarkEmbed(md: MarkdownItLike, options: AnimarkMarkdownOptions = {}): void {
  const fallback = md.renderer.rules.fence as FenceRule | undefined;
  const fence: FenceRule = (tokens, index, ...rest) => {
    const token = tokens[index];
    if (token.info.trim().split(/\s+/)[0] === LANGUAGE) return `${toHtml(token.content.replace(/\n$/, ""), options)}\n`;
    return fallback ? fallback(tokens, index, ...rest) : "";
  };
  md.renderer.rules.fence = fence;
}

export default remarkAnimarkEmbed;
