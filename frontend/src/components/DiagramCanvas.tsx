import { useCallback, useEffect, type DragEvent } from "react";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type Node,
  type EdgeMouseHandler,
  type NodeDragHandler,
  type NodeMouseHandler
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import ComponentNode from "./ComponentNode";
import LabeledEdge from "./LabeledEdge";
import { useDiagramStore } from "../store/diagramStore";
import type { DiagramNodeKind } from "../types/diagram";

const nodeTypes = {
  component: ComponentNode,
  package: ComponentNode
};

const edgeTypes = {
  labeled: LabeledEdge
};

function getPackageDimensions(node: Node): { width: number; height: number } {
  return {
    width: node.width ?? node.data?.width ?? 420,
    height: node.height ?? node.data?.height ?? 280
  };
}

export function DiagramCanvas() {
  const reactFlow = useReactFlow();
  const {
    nodes,
    edges,
    viewportRevision,
    addNode,
    onNodesChange,
    onEdgesChange,
    onConnect,
    moveNodeToPackage,
    updateNodeLabel,
    updateEdgeLabel,
    setSelectedEdgeId
  } = useDiagramStore();

  const findPackageAtPosition = useCallback(
    (position: { x: number; y: number }, excludedNodeId?: string) =>
      [...nodes]
        .filter((node) => node.data.kind === "package" && node.id !== excludedNodeId)
        .reverse()
        .find((node) => {
          const { width, height } = getPackageDimensions(node);
          return (
            position.x >= node.position.x &&
            position.x <= node.position.x + width &&
            position.y >= node.position.y &&
            position.y <= node.position.y + height
          );
        }),
    [nodes]
  );

  const handleNodeDoubleClick: NodeMouseHandler = (_, node) => {
    const next = window.prompt("Название блока", String(node.data.label));
    if (next !== null && next.trim()) {
      updateNodeLabel(node.id, next.trim());
    }
  };

  const handleEdgeDoubleClick: EdgeMouseHandler = (_, edge) => {
    const next = window.prompt("Название связи", String(edge.label ?? "Связь"));
    if (next !== null) {
      updateEdgeLabel(edge.id, next.trim());
    }
  };

  const handleEdgeClick: EdgeMouseHandler = (_, edge) => {
    setSelectedEdgeId(edge.id);
  };

  const handlePaneClick = useCallback(() => {
    setSelectedEdgeId(undefined);
  }, [setSelectedEdgeId]);

  const handleDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }, []);

  const handleDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      const kind = event.dataTransfer.getData("application/x-plantuml-node") as DiagramNodeKind;
      if (!kind) {
        return;
      }

      const position = reactFlow.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY
      });

      const parentPackage = kind === "package" ? undefined : findPackageAtPosition(position);
      addNode(position, kind, parentPackage?.id);
    },
    [addNode, findPackageAtPosition, reactFlow]
  );

  const handleNodeDragStop: NodeDragHandler = useCallback(
    (_, node) => {
      if (node.data.kind === "package") {
        return;
      }

      const absolutePosition = node.parentId
        ? {
            x: node.position.x + (nodes.find((item) => item.id === node.parentId)?.position.x ?? 0),
            y: node.position.y + (nodes.find((item) => item.id === node.parentId)?.position.y ?? 0)
          }
        : node.position;
      const packageNode = findPackageAtPosition(
        {
          x: absolutePosition.x + 32,
          y: absolutePosition.y + 32
        },
        node.id
      );

      if (packageNode?.id !== node.parentId) {
        moveNodeToPackage(node.id, packageNode?.id);
      }
    },
    [findPackageAtPosition, moveNodeToPackage, nodes]
  );

  useEffect(() => {
    if (nodes.length === 0) {
      return;
    }

    const animationFrame = window.requestAnimationFrame(() => {
      void reactFlow.fitView({ padding: 0.18, includeHiddenNodes: true });
    });

    return () => window.cancelAnimationFrame(animationFrame);
  }, [nodes.length, reactFlow, viewportRevision]);

  return (
    <div className="canvas-panel">
      <div className="canvas-panel__hint">Перетаскивайте блоки на большой холст, соединяйте увеличенные точки по бокам, а элементы внутри `Package` бросайте прямо в контейнер.</div>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onEdgeClick={handleEdgeClick}
        onEdgeDoubleClick={handleEdgeDoubleClick}
        onNodeDoubleClick={handleNodeDoubleClick}
        onNodeDragStop={handleNodeDragStop}
        onPaneClick={handlePaneClick}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        multiSelectionKeyCode={["Meta", "Control"]}
        deleteKeyCode={["Delete", "Backspace"]}
        connectionRadius={40}
        defaultViewport={{ x: 0, y: 0, zoom: 1 }}
        defaultEdgeOptions={{
          type: "labeled",
          zIndex: 1000,
          style: { stroke: "#38bdf8", strokeWidth: 2.5 }
        }}
      >
        <MiniMap />
        <Controls />
        <Background gap={24} size={1} />
      </ReactFlow>
    </div>
  );
}
