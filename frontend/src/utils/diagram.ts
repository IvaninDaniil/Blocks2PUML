import { MarkerType } from "@xyflow/react";
import type {
  DiagramEdge,
  DiagramEdgeRelation,
  DiagramNode,
  DiagramSnapshot,
  LayoutDirection,
  DiagramNodeKind
} from "../types/diagram";

export function createEmptyDiagram(): DiagramSnapshot {
  return {
    name: "Новая диаграмма",
    direction: "LR",
    nodes: [],
    edges: []
  };
}

export function createNodeLabel(index: number, kind: DiagramNodeKind): string {
  const labels: Record<DiagramNodeKind, string> = {
    component: "Компонент",
    package: "Пакет",
    node: "Узел",
    cloud: "Облако",
    folder: "Папка",
    database: "База данных",
    queue: "Очередь",
    interface: "Интерфейс",
    actor: "Актор",
    "c4-person": "Пользователь",
    "c4-system": "Система",
    "c4-system-db": "Система БД",
    "c4-container": "Контейнер",
    "c4-container-db": "Контейнер БД",
    "c4-component": "Компонент C4",
    "c4-component-db": "Компонент C4 БД"
  };

  return `${labels[kind]} ${index}`;
}

export function getDirectionLabel(direction: LayoutDirection): string {
  return direction === "LR" ? "Слева направо" : "Сверху вниз";
}

export function cloneNodes(nodes: DiagramNode[]): DiagramNode[] {
  return structuredClone(nodes);
}

export function cloneEdges(edges: DiagramEdge[]): DiagramEdge[] {
  return structuredClone(edges);
}

export function normalizeNodes(nodes: DiagramNode[]): DiagramNode[] {
  return nodes.map((node) => ({
    ...node,
    type: node.data.kind === "package" ? "package" : "component",
    extent: node.parentId ? "parent" : undefined,
    expandParent: Boolean(node.parentId),
    width: node.width ?? node.data.width,
    height: node.height ?? node.data.height,
    data: {
      ...node.data,
      width: node.width ?? node.data.width,
      height: node.height ?? node.data.height
    }
  }));
}

function relationStroke(relation: DiagramEdgeRelation | undefined, hidden: boolean): DiagramEdge["style"] {
  if (hidden) {
    return {
      stroke: "#64748b",
      strokeDasharray: "8 6",
      strokeWidth: 2
    };
  }

  if (relation === "dashed" || relation === "reverse-dashed" || relation === "bidirectional-dashed") {
    return {
      strokeDasharray: "8 6"
    };
  }

  return undefined;
}

function relationMarkers(
  relation: DiagramEdgeRelation | undefined,
  hidden: boolean
): Pick<DiagramEdge, "markerStart" | "markerEnd"> {
  if (hidden) {
    return {
      markerStart: undefined,
      markerEnd: undefined
    };
  }

  const arrow = { type: MarkerType.ArrowClosed };
  switch (relation) {
    case "reverse":
    case "reverse-dashed":
      return {
        markerStart: arrow,
        markerEnd: undefined
      };
    case "bidirectional":
    case "bidirectional-dashed":
      return {
        markerStart: arrow,
        markerEnd: arrow
      };
    default:
      return {
        markerStart: undefined,
        markerEnd: arrow
      };
  }
}

export function normalizeEdges(edges: DiagramEdge[]): DiagramEdge[] {
  return edges.map((edge) => {
    const relation = edge.data?.relation ?? edge.relation ?? "solid";
    const hidden = edge.data?.hidden ?? edge.hidden ?? false;

    return {
      ...edge,
      type: edge.type ?? "labeled",
      ...relationMarkers(relation, hidden),
      animated: edge.animated ?? false,
      style: {
        ...relationStroke(relation, hidden),
        ...edge.style
      },
      labelStyle: hidden
        ? {
            fill: "#94a3b8",
            fontSize: 11
          }
        : edge.labelStyle,
      data: {
        ...edge.data,
        hidden,
        relation
      },
      hidden,
      relation
    };
  });
}

export function normalizeSnapshot(snapshot: DiagramSnapshot): DiagramSnapshot {
  return {
    ...snapshot,
    nodes: normalizeNodes(snapshot.nodes),
    edges: normalizeEdges(snapshot.edges)
  };
}
