import { useEffect, useMemo } from "react";
import { generatePlantUml, renderDiagram } from "../api/client";
import { useDiagramStore } from "../store/diagramStore";

export function usePlantUmlSync(): void {
  const name = useDiagramStore((state) => state.name);
  const direction = useDiagramStore((state) => state.direction);
  const nodes = useDiagramStore((state) => state.nodes);
  const edges = useDiagramStore((state) => state.edges);
  const importedPlantuml = useDiagramStore((state) => state.importedPlantuml);
  const preserveImportedSource = useDiagramStore((state) => state.preserveImportedSource);
  const setPlantuml = useDiagramStore((state) => state.setPlantuml);
  const setPreviewSvg = useDiagramStore((state) => state.setPreviewSvg);

  const snapshot = useMemo(
    () => ({
      name,
      direction,
      nodes,
      edges
    }),
    [direction, edges, name, nodes]
  );

  useEffect(() => {
    let cancelled = false;

    async function sync() {
      try {
        if (preserveImportedSource && importedPlantuml) {
          setPlantuml(importedPlantuml);
          const svg = await renderDiagram(importedPlantuml, "svg");
          if (!cancelled) {
            setPreviewSvg(svg);
          }
          return;
        }

        const generated = await generatePlantUml(snapshot);
        if (cancelled) {
          return;
        }

        setPlantuml(generated.plantuml);
        const svg = await renderDiagram(generated.plantuml, "svg");
        if (!cancelled) {
          setPreviewSvg(svg);
        }
      } catch (error) {
        if (!cancelled) {
          setPreviewSvg(`<pre>${String(error)}</pre>`);
        }
      }
    }

    void sync();

    return () => {
      cancelled = true;
    };
  }, [importedPlantuml, preserveImportedSource, setPlantuml, setPreviewSvg, snapshot]);
}
