import { marked } from "marked";
import katex from "katex";
import DOMPurify from "dompurify";
import { ExcalidrawTextElement } from "./types";
import { getFontString } from "@excalidraw/common";
import { getLineHeightInPx } from "./textMeasurements";

// Add default CSS for Katex
const KATEX_CSS = `
.katex { font: normal 1.21em KaTeX_Main, Times New Roman, serif; line-height: 1.2; white-space: nowrap; text-indent: 0; }
.katex .katex-html { display: inline-block; }
.katex .katex-mathml { position: absolute; clip: rect(1px, 1px, 1px, 1px); padding: 0; border: 0; height: 1px; width: 1px; overflow: hidden; }
.katex .base { position: relative; white-space: nowrap; width: min-content; }
.katex .strut { display: inline-block; height: 1em; vertical-align: -0.5em; }
`;

// Configure marked to handle LaTeX
const renderer = new marked.Renderer();

// Custom tokenizer/renderer for block math $$...$$
const mathBlockRule = {
  name: 'mathBlock',
  level: 'block',
  start(src: string) { return src.match(/\$\$/)?.index; },
  tokenizer(src: string) {
    const rule = /^\$\$([^$]+)\$\$/;
    const match = rule.exec(src);
    if (match) {
      return {
        type: 'mathBlock',
        raw: match[0],
        text: match[1].trim()
      };
    }
    return undefined;
  },
  renderer(token: any) {
    try {
      return katex.renderToString(token.text, { displayMode: true, output: "html" });
    } catch (e) {
      return token.text;
    }
  }
};

// Custom tokenizer/renderer for inline math $...$
const mathInlineRule = {
  name: 'mathInline',
  level: 'inline',
  start(src: string) { return src.match(/\$/)?.index; },
  tokenizer(src: string) {
    const rule = /^\$([^$]+)\$/;
    const match = rule.exec(src);
    if (match) {
      return {
        type: 'mathInline',
        raw: match[0],
        text: match[1].trim()
      };
    }
    return undefined;
  },
  renderer(token: any) {
    try {
      return katex.renderToString(token.text, { displayMode: false, output: "html" });
    } catch (e) {
      return token.text;
    }
  }
};

marked.use({ extensions: [mathBlockRule, mathInlineRule] });

export const markdownToHTML = (text: string): string => {
  // 1. Process LaTeX manually first if marked plugins are tricky,
  // but here we used extensions.
  // We need to ensure we don't double escape.

  const html = marked.parse(text) as string;
  return DOMPurify.sanitize(html);
};

const MARKDOWN_IMAGE_CACHE = new WeakMap<ExcalidrawTextElement, {
  image: HTMLImageElement;
  version: number;
  width: number;
  height: number;
}>();

export const getMarkdownImage = (element: ExcalidrawTextElement): HTMLImageElement | null => {
  const cached = MARKDOWN_IMAGE_CACHE.get(element);
  if (cached && cached.version === element.version) {
    return cached.image;
  }
  return null;
};

export const generateMarkdownImage = async (
  element: ExcalidrawTextElement
): Promise<{ image: HTMLImageElement; width: number; height: number }> => {
  const html = markdownToHTML(element.originalText);

  // Create a container to measure dimensions
  const container = document.createElement("div");
  container.style.position = "absolute";
  container.style.left = "-9999px";
  container.style.top = "-9999px";
  container.style.width = "max-content";
  // Apply font styles to match Excalidraw
  container.style.fontFamily = getFontString(element);
  container.style.fontSize = `${element.fontSize}px`;
  container.style.lineHeight = `${getLineHeightInPx(element.fontSize, element.lineHeight)}px`;
  container.style.color = element.strokeColor;
  container.style.textAlign = element.textAlign;
  container.innerHTML = html;

  // Add some basic markdown styles
  const style = document.createElement("style");
  style.textContent = `
    p { margin: 0; }
    ul, ol { margin: 0; padding-left: 1.5em; }
    h1, h2, h3, h4, h5, h6 { margin: 0.5em 0; font-weight: bold; }
    code { font-family: monospace; background: rgba(0,0,0,0.1); padding: 0.2em; border-radius: 3px; }
    pre { background: rgba(0,0,0,0.1); padding: 0.5em; border-radius: 5px; }
    blockquote { border-left: 3px solid #ccc; margin: 0; padding-left: 1em; color: #666; }
    ${KATEX_CSS}
  `;
  container.appendChild(style);

  document.body.appendChild(container);

  // Measure
  const width = container.offsetWidth;
  const height = container.offsetHeight;

  // Create SVG
  // We use XMLSerializer to serialize the DOM content into the foreignObject
  const serializer = new XMLSerializer();
  const content = serializer.serializeToString(container);

  document.body.removeChild(container);

  // Wrap in foreignObject
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <foreignObject width="100%" height="100%">
        <div xmlns="http://www.w3.org/1999/xhtml" style="font-family: ${element.fontFamily}, sans-serif; font-size: ${element.fontSize}px; color: ${element.strokeColor}; text-align: ${element.textAlign};">
           ${html}
           ${style.outerHTML}
        </div>
      </foreignObject>
    </svg>
  `;

  const img = new Image();
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  return new Promise((resolve, reject) => {
    img.onload = () => {
      URL.revokeObjectURL(url);
      MARKDOWN_IMAGE_CACHE.set(element, { image: img, version: element.version, width, height });
      resolve({ image: img, width, height });
    };
    img.onerror = reject;
    img.src = url;
  });
};
