import type { Edge, Node } from "@xyflow/react";

export type LayoutDirection = "LR" | "TB";

export type DiagramNodeKind =
  | "component"
  | "package"
  | "node"
  | "cloud"
  | "folder"
  | "database"
  | "queue"
  | "interface"
  | "actor"
  | "c4-person"
  | "c4-system"
  | "c4-system-db"
  | "c4-container"
  | "c4-container-db"
  | "c4-component"
  | "c4-component-db";

export type DiagramNodeData = {
  label: string;
  kind: DiagramNodeKind;
  width?: number;
  height?: number;
};

export type DiagramEdgeRelation =
  | "solid"
  | "dashed"
  | "reverse"
  | "reverse-dashed"
  | "bidirectional"
  | "bidirectional-dashed";

export type DiagramNode = Node<DiagramNodeData>;
export type DiagramEdgeData = {
  hidden?: boolean;
  relation?: DiagramEdgeRelation;
};
export type DiagramEdge = Edge<DiagramEdgeData> & {
  hidden?: boolean;
  relation?: DiagramEdgeRelation;
};

export type DiagramSnapshot = {
  id?: string;
  name: string;
  direction: LayoutDirection;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
};

export type SavedDiagramSummary = {
  id: string;
  name: string;
  updated_at: string;
};

export type GenerateResponse = {
  plantuml: string;
};

export type ImportResponse = {
  direction: LayoutDirection;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
};
