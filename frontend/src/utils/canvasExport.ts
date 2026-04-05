import type { DiagramEdge, DiagramNode, DiagramSnapshot } from "../types/diagram";
import { paletteByKind } from "./blockCatalog";

const DEFAULT_NODE_WIDTH = 230;
const DEFAULT_NODE_HEIGHT = 120;
const DEFAULT_PACKAGE_WIDTH = 420;
const DEFAULT_PACKAGE_HEIGHT = 280;
const PADDING = 48;

type AbsoluteNode = DiagramNode & {
  absoluteX: number;
  absoluteY: number;
  boxWidth: number;
  boxHeight: number;
};

function getNodeSize(node: DiagramNode): { width: number; height: number } {
  if (node.data.kind === "package") {
    return {
      width: node.width ?? node.data.width ?? DEFAULT_PACKAGE_WIDTH,
      height: node.height ?? node.data.height ?? DEFAULT_PACKAGE_HEIGHT
    };
  }

  return {
    width: node.width ?? DEFAULT_NODE_WIDTH,
    height: node.height ?? DEFAULT_NODE_HEIGHT
  };
}

function buildAbsoluteNodes(nodes: DiagramNode[]): AbsoluteNode[] {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const cache = new Map<string, AbsoluteNode>();

  const resolve = (node: DiagramNode): AbsoluteNode => {
    const existing = cache.get(node.id);
    if (existing) {
      return existing;
    }

    const parent = node.parentId ? nodeMap.get(node.parentId) : undefined;
    const parentAbsolute = parent ? resolve(parent) : undefined;
    const size = getNodeSize(node);
    const absolute = {
      ...node,
      absoluteX: node.position.x + (parentAbsolute?.absoluteX ?? 0),
      absoluteY: node.position.y + (parentAbsolute?.absoluteY ?? 0),
      boxWidth: size.width,
      boxHeight: size.height
    };
    cache.set(node.id, absolute);
    return absolute;
  };

  return nodes.map(resolve);
}

function computeBounds(nodes: AbsoluteNode[]): { minX: number; minY: number; width: number; height: number } {
  if (nodes.length === 0) {
    return { minX: 0, minY: 0, width: 960, height: 540 };
  }

  const minX = Math.min(...nodes.map((node) => node.absoluteX)) - PADDING;
  const minY = Math.min(...nodes.map((node) => node.absoluteY)) - PADDING;
  const maxX = Math.max(...nodes.map((node) => node.absoluteX + node.boxWidth)) + PADDING;
  const maxY = Math.max(...nodes.map((node) => node.absoluteY + node.boxHeight)) + PADDING;

  return {
    minX,
    minY,
    width: Math.max(640, maxX - minX),
    height: Math.max(360, maxY - minY)
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function edgePath(source: AbsoluteNode, target: AbsoluteNode, offsetX: number, offsetY: number): string {
  const sourceOnLeft = source.absoluteX > target.absoluteX;
  const startX = sourceOnLeft ? source.absoluteX + offsetX : source.absoluteX + source.boxWidth + offsetX;
  const endX = sourceOnLeft ? target.absoluteX + target.boxWidth + offsetX : target.absoluteX + offsetX;
  const startY = source.absoluteY + source.boxHeight / 2 + offsetY;
  const endY = target.absoluteY + target.boxHeight / 2 + offsetY;
  const bend = Math.max(70, Math.abs(endX - startX) * 0.35);

  return `M ${startX} ${startY} C ${startX + (sourceOnLeft ? -bend : bend)} ${startY}, ${endX + (sourceOnLeft ? bend : -bend)} ${endY}, ${endX} ${endY}`;
}

function renderNode(node: AbsoluteNode, offsetX: number, offsetY: number): string {
  const block = paletteByKind[node.data.kind];
  const x = node.absoluteX + offsetX;
  const y = node.absoluteY + offsetY;
  const accent = block.accent;

  if (node.data.kind === "package") {
    return `
      <g>
        <rect x="${x}" y="${y}" width="${node.boxWidth}" height="${node.boxHeight}" rx="24" fill="rgba(15,23,42,0.72)" stroke="${accent}" stroke-width="2.2" />
        <rect x="${x + 18}" y="${y + 16}" width="${Math.min(node.boxWidth - 36, Math.max(140, node.data.label.length * 10.5))}" height="38" rx="12" fill="${accent}" fill-opacity="0.18" stroke="${accent}" stroke-opacity="0.42" />
        <text x="${x + 34}" y="${y + 41}" font-size="18" font-weight="700" fill="#f8fafc">${escapeXml(node.data.label)}</text>
        <text x="${x + 24}" y="${y + 76}" font-size="13" fill="#cbd5e1">Package</text>
      </g>
    `;
  }

  return `
    <g>
      <rect x="${x}" y="${y}" width="${node.boxWidth}" height="${node.boxHeight}" rx="18" fill="#0f172a" stroke="rgba(148,163,184,0.35)" stroke-width="1.5" />
      <rect x="${x + 18}" y="${y + 16}" width="${Math.min(node.boxWidth - 36, Math.max(96, block.title.length * 10.8))}" height="28" rx="14" fill="${accent}" fill-opacity="0.18" />
      <text x="${x + 30}" y="${y + 35}" font-size="13" font-weight="700" fill="${accent}">${escapeXml(block.title)}</text>
      <text x="${x + 18}" y="${y + 68}" font-size="19" font-weight="700" fill="#f8fafc">${escapeXml(node.data.label)}</text>
      <text x="${x + 18}" y="${y + 94}" font-size="13" fill="#cbd5e1">${escapeXml(block.subtitle)}</text>
    </g>
  `;
}

function renderEdge(
  edge: DiagramEdge,
  nodeMap: Map<string, AbsoluteNode>,
  offsetX: number,
  offsetY: number
): string {
  const source = nodeMap.get(edge.source);
  const target = nodeMap.get(edge.target);
  if (!source || !target) {
    return "";
  }

  const path = edgePath(source, target, offsetX, offsetY);
  const centerX = (source.absoluteX + target.absoluteX + source.boxWidth / 2 + target.boxWidth / 2) / 2 + offsetX;
  const centerY = (source.absoluteY + target.absoluteY + source.boxHeight / 2 + target.boxHeight / 2) / 2 + offsetY - 10;

  return `
    <g>
      <path d="${path}" fill="none" stroke="#38bdf8" stroke-width="3" marker-end="url(#arrowhead)" />
      ${edge.label ? `<text x="${centerX}" y="${centerY}" font-size="13" text-anchor="middle" fill="#dbeafe">${escapeXml(edge.label)}</text>` : ""}
    </g>
  `;
}

export function buildCanvasSvg(snapshot: DiagramSnapshot): string {
  const absoluteNodes = buildAbsoluteNodes(snapshot.nodes);
  const nodeMap = new Map(absoluteNodes.map((node) => [node.id, node]));
  const bounds = computeBounds(absoluteNodes);
  const offsetX = -bounds.minX;
  const offsetY = -bounds.minY;
  const packages = absoluteNodes.filter((node) => node.data.kind === "package");
  const regularNodes = absoluteNodes.filter((node) => node.data.kind !== "package");

  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${bounds.width}" height="${bounds.height}" viewBox="0 0 ${bounds.width} ${bounds.height}">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#0f172a" />
          <stop offset="100%" stop-color="#111827" />
        </linearGradient>
        <marker id="arrowhead" markerWidth="12" markerHeight="10" refX="10" refY="5" orient="auto">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#38bdf8" />
        </marker>
      </defs>
      <rect width="100%" height="100%" rx="28" fill="url(#bg)" />
      ${packages.map((node) => renderNode(node, offsetX, offsetY)).join("")}
      ${snapshot.edges.map((edge) => renderEdge(edge, nodeMap, offsetX, offsetY)).join("")}
      ${regularNodes.map((node) => renderNode(node, offsetX, offsetY)).join("")}
    </svg>
  `.trim();
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function downloadCanvasSvg(snapshot: DiagramSnapshot, name: string): void {
  const svg = buildCanvasSvg(snapshot);
  downloadBlob(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }), `${name || "diagram-blocks"}.svg`);
}

export async function downloadCanvasPng(snapshot: DiagramSnapshot, name: string): Promise<void> {
  const svg = buildCanvasSvg(snapshot);
  const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Не удалось подготовить изображение блоков"));
      img.src = url;
    });

    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;

    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Не удалось создать холст для экспорта");
    }

    context.drawImage(image, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) {
      throw new Error("Не удалось сохранить PNG");
    }

    downloadBlob(blob, `${name || "diagram-blocks"}.png`);
  } finally {
    URL.revokeObjectURL(url);
  }
}
