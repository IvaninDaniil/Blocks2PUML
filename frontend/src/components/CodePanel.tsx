import { useEffect, useState } from "react";
import Editor from "@monaco-editor/react";
import { importPlantUml } from "../api/client";
import { useDiagramStore } from "../store/diagramStore";
import type { DiagramNode, ImportResponse, LayoutDirection } from "../types/diagram";

function mergeImportedNodes(importedNodes: DiagramNode[], currentNodes: DiagramNode[]): DiagramNode[] {
  const currentById = new Map(currentNodes.map((node) => [node.id, node]));
  const importedIds = new Set(importedNodes.map((node) => node.id));

  return importedNodes.map((node) => {
    const existing = currentById.get(node.id);
    if (!existing) {
      return node;
    }

    const nextParentId = existing.parentId && importedIds.has(existing.parentId)
      ? existing.parentId
      : node.parentId;

    return {
      ...node,
      parentId: nextParentId,
      extent: nextParentId ? existing.extent ?? "parent" : node.extent,
      position: { ...existing.position },
      width: existing.width ?? node.width,
      height: existing.height ?? node.height,
      data: {
        ...node.data,
        width: existing.data.width ?? node.data.width,
        height: existing.data.height ?? node.data.height
      }
    };
  });
}

function buildImportedSnapshot(
  imported: ImportResponse,
  currentNodes: DiagramNode[],
  name: string,
  direction: LayoutDirection
) {
  const hasMatchingNodes = imported.nodes.some((node) => currentNodes.some((current) => current.id === node.id));

  return {
    name,
    direction: hasMatchingNodes ? direction : imported.direction || direction,
    nodes: mergeImportedNodes(imported.nodes, currentNodes),
    edges: imported.edges
  };
}

export function CodePanel() {
  const plantuml = useDiagramStore((state) => state.plantuml);
  const name = useDiagramStore((state) => state.name);
  const direction = useDiagramStore((state) => state.direction);
  const currentNodes = useDiagramStore((state) => state.nodes);
  const setSnapshot = useDiagramStore((state) => state.setSnapshot);
  const setImportedPlantuml = useDiagramStore((state) => state.setImportedPlantuml);
  const [draft, setDraft] = useState(plantuml);
  const [isDirty, setIsDirty] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isDirty) {
      setDraft(plantuml);
    }
  }, [isDirty, plantuml]);

  useEffect(() => {
    setIsDirty(draft !== plantuml);
  }, [draft, plantuml]);

  useEffect(() => {
    if (!isDirty) {
      setError("");
      return;
    }

    const timeoutId = window.setTimeout(async () => {
      try {
        const imported = await importPlantUml(draft);
        setSnapshot(buildImportedSnapshot(imported, currentNodes, name, direction), false);
        setImportedPlantuml(draft.trim());
        setMessage("Canvas синхронизирован с кодом");
        setError("");
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Не удалось импортировать PlantUML");
      }
    }, 450);

    return () => window.clearTimeout(timeoutId);
  }, [currentNodes, direction, draft, isDirty, name, setImportedPlantuml, setSnapshot]);

  async function handleCopy() {
    await navigator.clipboard.writeText(draft);
    setMessage("Код скопирован как обычный текст");
  }

  async function handleApply() {
    const imported = await importPlantUml(draft);
    setSnapshot(buildImportedSnapshot(imported, currentNodes, name, direction), true);
    setImportedPlantuml(draft.trim());
    setIsDirty(false);
    setMessage("Изменения из кода применены к схеме");
    setError("");
  }

  function handleReset() {
    setDraft(plantuml);
    setIsDirty(false);
    setMessage("Изменения в коде отменены");
    setError("");
  }

  return (
    <section className="code-panel">
      <header className="panel-header">
        <h2>Код PlantUML</h2>
        <div className="panel-header__actions">
          <button onClick={handleApply} disabled={!isDirty}>Применить к схеме</button>
          <button onClick={handleReset} disabled={!isDirty}>Сбросить</button>
          <button onClick={handleCopy}>Копировать</button>
        </div>
      </header>
      {message ? <p className="code-panel__message">{message}</p> : null}
      {error ? <p className="code-panel__message code-panel__message--error">{error}</p> : null}
      <Editor
        height="100%"
        defaultLanguage="plaintext"
        value={draft}
        onChange={(value) => {
          setDraft(value ?? "");
          setMessage("");
          setError("");
        }}
        options={{
          readOnly: false,
          minimap: { enabled: false },
          fontSize: 13,
          wordWrap: "on",
          copyWithSyntaxHighlighting: false
        }}
        theme="vs-dark"
      />
    </section>
  );
}
