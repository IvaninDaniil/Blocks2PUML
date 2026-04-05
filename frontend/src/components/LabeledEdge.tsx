import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, type EdgeProps } from "@xyflow/react";
import type { DiagramEdge } from "../types/diagram";

export function LabeledEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerStart,
  markerEnd,
  label,
  selected,
  style,
  data
}: EdgeProps<DiagramEdge>) {
  const isHidden = data?.hidden;
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition
  });

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerStart={markerStart}
        markerEnd={markerEnd}
        style={{
          stroke: isHidden ? "#64748b" : selected ? "#7dd3fc" : "#38bdf8",
          strokeWidth: selected ? 3 : 2.5,
          strokeDasharray: isHidden ? "8 6" : undefined,
          ...style
        }}
      />
      {label ? (
        <EdgeLabelRenderer>
          <div
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: "none",
              padding: "2px 8px",
              borderRadius: 999,
              background: "rgba(15, 23, 42, 0.9)",
              color: isHidden ? "#94a3b8" : "#e0f2fe",
              fontSize: 11,
              lineHeight: 1.2,
              whiteSpace: "pre-wrap",
              border: "1px solid rgba(148, 163, 184, 0.2)"
            }}
          >
            {String(label)}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

export default LabeledEdge;
