import { memo } from "react";
import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { paletteByKind } from "../utils/blockCatalog";
import type { DiagramNode } from "../types/diagram";

function ComponentNode({ data, selected }: NodeProps<DiagramNode>) {
  const block = paletteByKind[data.kind];
  const isPackage = data.kind === "package";
  const minWidth = isPackage ? 360 : 180;
  const minHeight = isPackage ? 260 : 92;

  return (
    <div className={`component-node component-node--${data.kind} ${selected ? "selected" : ""}`}>
      <NodeResizer
        isVisible={selected}
        minWidth={minWidth}
        minHeight={minHeight}
        lineStyle={{ borderColor: block.accent }}
        handleStyle={{ width: 10, height: 10, borderRadius: 999, borderColor: block.accent, background: "#0f172a" }}
      />
      {!isPackage ? <Handle className="component-node__handle" type="target" position={Position.Left} /> : null}
      <div className="component-node__badge" style={{ backgroundColor: `${block.accent}22`, color: block.accent }}>
        {block.title}
      </div>
      <div className="component-node__title">{data.label}</div>
      <div className="component-node__meta">{block.subtitle}</div>
      {!isPackage ? <Handle className="component-node__handle" type="source" position={Position.Right} /> : null}
    </div>
  );
}

export default memo(ComponentNode);
