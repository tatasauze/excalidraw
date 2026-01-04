import { markdownToHTML } from "./markdown";

describe("markdownToHTML", () => {
  it("should convert bold text", () => {
    const markdown = "**bold**";
    const html = markdownToHTML(markdown);
    expect(html).toContain("<strong>bold</strong>");
  });

  it("should convert italic text", () => {
    const markdown = "*italic*";
    const html = markdownToHTML(markdown);
    expect(html).toContain("<em>italic</em>");
  });

  it("should render inline math with katex", () => {
    const markdown = "$E=mc^2$";
    const html = markdownToHTML(markdown);
    expect(html).toContain("katex");
  });

  it("should render block math with katex", () => {
    const markdown = "$$\n\\sum_{i=1}^n i\n$$";
    const html = markdownToHTML(markdown);
    expect(html).toContain("katex-display");
  });

  it("should sanitize dangerous HTML", () => {
    const markdown = "<script>alert('xss')</script>";
    const html = markdownToHTML(markdown);
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("alert('xss')");
  });
});
