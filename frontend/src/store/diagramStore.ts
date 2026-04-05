import { addEdge, applyEdgeChanges, applyNodeChanges, type Connection, type EdgeChange, type NodeChange, type XYPosition } from "@xyflow/react";
import { create } from "zustand";
import { nanoid } from "nanoid";
import {
  cloneEdges,
  cloneNodes,
  createEmptyDiagram,
  createNodeLabel,
  normalizeEdges,
  normalizeNodes,
  normalizeSnapshot
} from "../utils/diagram";
import type {
  DiagramEdge,
  DiagramEdgeRelation,
  DiagramNode,
  DiagramNodeKind,
  DiagramSnapshot,
  LayoutDirection
} from "../types/diagram";

type HistoryState = {
  past: DiagramSnapshot[];
  future: DiagramSnapshot[];
};

type ClipboardState = {
  nodes: DiagramNode[];
  edges: DiagramEdge[];
};

const DEFAULT_PACKAGE_SIZE = {
  width: 420,
  height: 280
};
const DEFAULT_NODE_SIZE = {
  width: 220,
  height: 112
};
const PACKAGE_INSET_X = 36;
const PACKAGE_INSET_Y = 96;

type DiagramStore = DiagramSnapshot &
  HistoryState & {
    viewportRevision: number;
    selectedNodeIds: string[];
    selectedEdgeId?: string;
    clipboard?: ClipboardState;
    plantuml: string;
    previewSvg: string;
    previewPngUrl?: string;
    importedPlantuml?: string;
    preserveImportedSource: boolean;
    activeDiagramId?: string;
    collaborationEnabled: boolean;
    setName: (name: string) => void;
    setDirection: (direction: LayoutDirection) => void;
    setPlantuml: (plantuml: string) => void;
    setPreviewSvg: (svg: string) => void;
    setPreviewPngUrl: (url?: string) => void;
    setImportedPlantuml: (plantuml?: string, preserve?: boolean) => void;
    setActiveDiagramId: (id?: string) => void;
    setCollaborationEnabled: (enabled: boolean) => void;
    setSnapshot: (snapshot: DiagramSnapshot, trackHistory?: boolean) => void;
    addNode: (position?: XYPosition, kind?: DiagramNodeKind, parentId?: string) => void;
    updateNodeLabel: (nodeId: string, label: string) => void;
    updateEdgeLabel: (edgeId: string, label: string) => void;
    updateEdgeRelation: (edgeId: string, relation: DiagramEdgeRelation) => void;
    moveNodeToPackage: (nodeId: string, packageId?: string) => void;
    setSelectedEdgeId: (edgeId?: string) => void;
    copySelection: () => boolean;
    pasteClipboard: () => boolean;
    deleteSelection: () => void;
    onNodesChange: (changes: NodeChange<DiagramNode>[]) => void;
    onEdgesChange: (changes: EdgeChange<DiagramEdge>[]) => void;
    onConnect: (connection: Connection) => void;
    undo: () => void;
    redo: () => void;
    exportSnapshot: () => DiagramSnapshot;
  };

function currentSnapshot(state: DiagramStore): DiagramSnapshot {
  return {
    id: state.id,
    name: state.name,
    direction: state.direction,
    nodes: cloneNodes(normalizeNodes(state.nodes)),
    edges: cloneEdges(normalizeEdges(state.edges))
  };
}

function pushHistory(state: DiagramStore): HistoryState {
  return {
    past: [...state.past, currentSnapshot(state)],
    future: []
  };
}

function clearImportedSource(state: DiagramStore) {
  return state.preserveImportedSource || state.importedPlantuml
    ? {
        importedPlantuml: undefined,
        preserveImportedSource: false
      }
    : {};
}

function shouldClearImportedSourceForNodeChanges(changes: NodeChange<DiagramNode>[]): boolean {
  return changes.some((change) => {
    switch (change.type) {
      case "position":
      case "remove":
      case "replace":
      case "add":
        return true;
      default:
        return false;
    }
  });
}

function shouldClearImportedSourceForEdgeChanges(changes: EdgeChange<DiagramEdge>[]): boolean {
  return changes.some((change) => {
    switch (change.type) {
      case "remove":
      case "replace":
      case "add":
        return true;
      default:
        return false;
    }
  });
}

function nextSelectedEdgeId(
  changes: EdgeChange<DiagramEdge>[],
  currentSelectedEdgeId?: string
): string | undefined {
  for (const change of changes) {
    if (change.type === "remove") {
      if ("id" in change && change.id === currentSelectedEdgeId) {
        return undefined;
      }
      continue;
    }

    if (change.type === "select" && "id" in change) {
      return change.selected ? change.id : undefined;
    }
  }

  return currentSelectedEdgeId;
}

function duplicateSelection(state: DiagramStore): { nodes: DiagramNode[]; edges: DiagramEdge[] } | undefined {
  const selectedNodeIds = new Set(state.nodes.filter((node) => node.selected).map((node) => node.id));
  if (selectedNodeIds.size === 0) {
    return undefined;
  }

  const nodes = state.nodes
    .filter((node) => selectedNodeIds.has(node.id))
    .map((node) => ({
      ...node,
      data: { ...node.data },
      position: { ...node.position }
    }));

  const edges = state.edges
    .filter((edge) => selectedNodeIds.has(edge.source) && selectedNodeIds.has(edge.target))
    .map((edge) => ({ ...edge }));

  return { nodes, edges };
}

export const useDiagramStore = create<DiagramStore>((set, get) => ({
  ...createEmptyDiagram(),
  past: [],
  future: [],
  viewportRevision: 0,
  selectedNodeIds: [],
  selectedEdgeId: undefined,
  clipboard: undefined,
  plantuml: "",
  previewSvg: "",
  previewPngUrl: undefined,
  importedPlantuml: undefined,
  preserveImportedSource: false,
  activeDiagramId: undefined,
  collaborationEnabled: false,
  setName: (name) => set({ name }),
  setDirection: (direction) =>
    set((state) => ({
      ...pushHistory(state),
      ...clearImportedSource(state),
      direction
    })),
  setPlantuml: (plantuml) => set({ plantuml }),
  setPreviewSvg: (previewSvg) => set({ previewSvg }),
  setPreviewPngUrl: (previewPngUrl) => set({ previewPngUrl }),
  setImportedPlantuml: (importedPlantuml, preserve = Boolean(importedPlantuml)) =>
    set({
      importedPlantuml,
      preserveImportedSource: preserve && Boolean(importedPlantuml)
    }),
  setActiveDiagramId: (activeDiagramId) => set({ activeDiagramId }),
  setCollaborationEnabled: (collaborationEnabled) => set({ collaborationEnabled }),
  setSnapshot: (snapshot, trackHistory = true) =>
    set((state) => {
      const normalized = normalizeSnapshot(snapshot);
      return {
        ...(trackHistory ? pushHistory(state) : { past: state.past, future: state.future }),
        id: normalized.id,
        name: normalized.name,
        direction: normalized.direction,
        nodes: cloneNodes(normalized.nodes),
        edges: cloneEdges(normalized.edges),
        viewportRevision: state.viewportRevision + 1,
        selectedNodeIds: [],
        selectedEdgeId: undefined
      };
    }),
  addNode: (position = { x: 120, y: 120 }, kind = "component", parentId) =>
    set((state) => {
      const parent = parentId ? state.nodes.find((node) => node.id === parentId) : undefined;
      const isPackage = kind === "package";
      const packageSize = isPackage ? DEFAULT_PACKAGE_SIZE : undefined;

      return {
        ...pushHistory(state),
        ...clearImportedSource(state),
        nodes: [
          ...state.nodes,
          {
            id: nanoid(8),
            type: isPackage ? "package" : "component",
            parentId,
            extent: parent ? "parent" : undefined,
            expandParent: Boolean(parent),
            position: parent
              ? {
                  x: Math.max(PACKAGE_INSET_X, position.x - parent.position.x),
                  y: Math.max(PACKAGE_INSET_Y, position.y - parent.position.y)
                }
              : position,
            width: packageSize?.width ?? DEFAULT_NODE_SIZE.width,
            height: packageSize?.height ?? DEFAULT_NODE_SIZE.height,
            data: {
              kind,
              label: createNodeLabel(state.nodes.length + 1, kind),
              width: packageSize?.width ?? DEFAULT_NODE_SIZE.width,
              height: packageSize?.height ?? DEFAULT_NODE_SIZE.height
            }
          }
        ]
      };
    }),
  updateNodeLabel: (nodeId, label) =>
    set((state) => ({
      ...pushHistory(state),
      ...clearImportedSource(state),
      nodes: state.nodes.map((node) =>
        node.id === nodeId
          ? {
              ...node,
              data: { ...node.data, label }
            }
          : node
      )
    })),
  updateEdgeLabel: (edgeId, label) =>
    set((state) => ({
      ...pushHistory(state),
      ...clearImportedSource(state),
      edges: state.edges.map((edge) =>
        edge.id === edgeId
          ? {
              ...edge,
              label
            }
          : edge
      )
    })),
  updateEdgeRelation: (edgeId, relation) =>
    set((state) => ({
      ...pushHistory(state),
      ...clearImportedSource(state),
      edges: state.edges.map((edge) =>
        edge.id === edgeId
          ? {
              ...edge,
              relation,
              data: {
                ...edge.data,
                relation
              }
            }
          : edge
      )
    })),
  moveNodeToPackage: (nodeId, packageId) =>
    set((state) => {
      const node = state.nodes.find((item) => item.id === nodeId);
      if (!node || node.data.kind === "package") {
        return state;
      }

      const targetPackage = packageId ? state.nodes.find((item) => item.id === packageId) : undefined;
      const currentParent = node.parentId ? state.nodes.find((item) => item.id === node.parentId) : undefined;

      const absolutePosition = {
        x: node.position.x + (currentParent?.position.x ?? 0),
        y: node.position.y + (currentParent?.position.y ?? 0)
      };

      const nextPosition = targetPackage
        ? {
            x: Math.max(PACKAGE_INSET_X, absolutePosition.x - targetPackage.position.x),
            y: Math.max(PACKAGE_INSET_Y, absolutePosition.y - targetPackage.position.y)
          }
        : absolutePosition;

      return {
        ...pushHistory(state),
        ...clearImportedSource(state),
        nodes: state.nodes.map((item) =>
          item.id === nodeId
            ? {
                ...item,
                parentId: targetPackage?.id,
                extent: targetPackage ? "parent" : undefined,
                expandParent: Boolean(targetPackage),
                position: nextPosition
              }
            : item
        )
      };
    }),
  setSelectedEdgeId: (selectedEdgeId) => set({ selectedEdgeId }),
  copySelection: () => {
    const copied = duplicateSelection(get());
    if (!copied) {
      return false;
    }
    set({ clipboard: copied });
    return true;
  },
  pasteClipboard: () => {
    const state = get();
    if (!state.clipboard || state.clipboard.nodes.length === 0) {
      return false;
    }

    const idMap = new Map<string, string>();
    const pastedNodes = state.clipboard.nodes.map((node) => {
      const id = nanoid(8);
      idMap.set(node.id, id);
      return {
        ...node,
        id,
        selected: true,
        position: {
          x: node.position.x + 48,
          y: node.position.y + 48
        },
        data: { ...node.data }
      };
    });

    const pastedEdges = state.clipboard.edges.map((edge) => ({
      ...edge,
      id: nanoid(8),
      source: idMap.get(edge.source) ?? edge.source,
      target: idMap.get(edge.target) ?? edge.target,
      selected: false
    }));

    set((current) => ({
      ...pushHistory(current),
      ...clearImportedSource(current),
      nodes: current.nodes.map((node) => ({ ...node, selected: false })).concat(pastedNodes),
      edges: current.edges.concat(pastedEdges),
      selectedNodeIds: pastedNodes.map((node) => node.id),
      selectedEdgeId: undefined,
      clipboard: {
        nodes: pastedNodes.map((node) => ({
          ...node,
          selected: false,
          position: {
            x: node.position.x,
            y: node.position.y
          },
          data: { ...node.data }
        })),
        edges: pastedEdges.map((edge) => ({ ...edge }))
      }
    }));

    return true;
  },
  deleteSelection: () =>
    set((state) => {
      const selectedIds = new Set(state.nodes.filter((node) => node.selected).map((node) => node.id));
      const hasNodeSelection = selectedIds.size > 0;
      const hasEdgeSelection = Boolean(state.selectedEdgeId);

      if (!hasNodeSelection && !hasEdgeSelection) {
        return state;
      }

      return {
        ...pushHistory(state),
        ...clearImportedSource(state),
        nodes: state.nodes.filter((node) => !selectedIds.has(node.id)),
        edges: state.edges.filter((edge) => {
          if (state.selectedEdgeId && edge.id === state.selectedEdgeId) {
            return false;
          }
          return !selectedIds.has(edge.source) && !selectedIds.has(edge.target);
        }),
        selectedNodeIds: [],
        selectedEdgeId: undefined
      };
    }),
  onNodesChange: (changes) =>
    set((state) => {
      const updatedNodes = applyNodeChanges(changes, state.nodes);
      const normalizedNodes = updatedNodes.map((node) => ({
        ...node,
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
      return {
        ...pushHistory(state),
        ...(shouldClearImportedSourceForNodeChanges(changes) ? clearImportedSource(state) : {}),
        nodes: normalizedNodes,
        selectedNodeIds: normalizedNodes.filter((node) => node.selected).map((node) => node.id)
      };
    }),
  onEdgesChange: (changes) =>
    set((state) => ({
      ...pushHistory(state),
      ...(shouldClearImportedSourceForEdgeChanges(changes) ? clearImportedSource(state) : {}),
      edges: applyEdgeChanges(changes, state.edges),
      selectedEdgeId: nextSelectedEdgeId(changes, state.selectedEdgeId)
    })),
  onConnect: (connection) =>
    set((state) => ({
      ...pushHistory(state),
      ...clearImportedSource(state),
      edges: addEdge(
        {
          ...connection,
          id: nanoid(8),
          type: "labeled",
          label: "Связь",
          relation: "solid",
          data: {
            relation: "solid"
          }
        },
        state.edges
      )
    })),
  undo: () =>
    set((state) => {
      const previous = state.past[state.past.length - 1];
      if (!previous) {
        return state;
      }

      return {
        ...state,
        ...previous,
        past: state.past.slice(0, -1),
        future: [currentSnapshot(state), ...state.future],
        selectedNodeIds: [],
        selectedEdgeId: undefined,
        importedPlantuml: undefined,
        preserveImportedSource: false
      };
    }),
  redo: () =>
    set((state) => {
      const [next, ...remaining] = state.future;
      if (!next) {
        return state;
      }

      return {
        ...state,
        ...next,
        past: [...state.past, currentSnapshot(state)],
        future: remaining,
        selectedNodeIds: [],
        selectedEdgeId: undefined,
        importedPlantuml: undefined,
        preserveImportedSource: false
      };
    }),
  exportSnapshot: () => currentSnapshot(get())
}));
