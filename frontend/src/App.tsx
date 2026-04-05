import { useEffect } from "react";
import { importPlantUml } from "./api/client";
import { CodePanel } from "./components/CodePanel";
import { DiagramCanvas } from "./components/DiagramCanvas";
import { EditorSidebar } from "./components/EditorSidebar";
import { PreviewPanel } from "./components/PreviewPanel";
import { Toolbar } from "./components/Toolbar";
import { useCollaboration } from "./hooks/useCollaboration";
import { usePlantUmlSync } from "./hooks/usePlantUmlSync";
import { useDiagramStore } from "./store/diagramStore";
import { isEmbedMode, loadPluginSession, notifyModuleReady } from "./utils/embed";

function isTextInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  const tagName = target.tagName.toLowerCase();
  return tagName === "input" || tagName === "textarea" || target.isContentEditable || Boolean(target.closest(".monaco-editor"));
}

export default function App() {
  const setSnapshot = useDiagramStore((state) => state.setSnapshot);
  const setImportedPlantuml = useDiagramStore((state) => state.setImportedPlantuml);
  const embedMode = isEmbedMode();

  usePlantUmlSync();
  useCollaboration();

  useEffect(() => {
    if (useDiagramStore.getState().nodes.length === 0) {
      setSnapshot(
        {
          name: "Новая диаграмма",
          direction: "LR",
          nodes: [
            {
              id: "package1",
              type: "package",
              position: { x: 90, y: 120 },
              width: 420,
              height: 280,
              data: { label: "Клиентский слой", kind: "package", width: 420, height: 280 }
            },
            {
              id: "person1",
              type: "component",
              parentId: "package1",
              extent: "parent",
              position: { x: 28, y: 92 },
              data: { label: "Пользователь", kind: "c4-person" }
            },
            {
              id: "system1",
              type: "component",
              position: { x: 600, y: 180 },
              data: { label: "Платформа", kind: "c4-system" }
            },
            {
              id: "container1",
              type: "component",
              position: { x: 920, y: 180 },
              data: { label: "Web API", kind: "c4-container" }
            }
          ],
          edges: [
            {
              id: "p-s",
              source: "person1",
              target: "system1",
              label: "Использует"
            },
            {
              id: "s-c",
              source: "system1",
              target: "container1",
              label: "Вызывает"
            }
          ]
        },
        false
      );
    }
  }, [setSnapshot]);

  useEffect(() => {
    if (!embedMode) {
      return;
    }

    let disposed = false;
    notifyModuleReady();

    async function loadInitialPluginSession() {
      try {
        const session = await loadPluginSession();
        const source = typeof session?.source === "string" ? session.source.trim() : "";
        if (!source) {
          return;
        }
        const imported = await importPlantUml(source);
        if (disposed) {
          return;
        }
        setSnapshot(
          {
            name: "PlantUML block",
            direction: imported.direction || "LR",
            nodes: imported.nodes,
            edges: imported.edges
          },
          false
        );
        setImportedPlantuml(source, true);
      } catch (error) {
        console.error("Failed to import initial PlantUML for plugin mode", error);
      }
    }

    void loadInitialPluginSession();
    return () => {
      disposed = true;
    };
  }, [embedMode, setImportedPlantuml, setSnapshot]);
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (isTextInput(event.target)) {
        return;
      }

      const modifierPressed = event.ctrlKey || event.metaKey;
      const isCopy = modifierPressed && event.code === "KeyC";
      const isPaste = modifierPressed && event.code === "KeyV";

      if (isCopy) {
        const copied = useDiagramStore.getState().copySelection();
        if (copied) {
          event.preventDefault();
        }
      }

      if (isPaste) {
        const pasted = useDiagramStore.getState().pasteClipboard();
        if (pasted) {
          event.preventDefault();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <div className={`app-shell${embedMode ? " app-shell--embed" : ""}`}>
      {!embedMode ? (
        <header className="app-header">
          <div>
            <h1>Визуальный редактор PlantUML</h1>
            <p>Собирайте схему мышкой, включая C4-блоки, а код PlantUML будет формироваться автоматически.</p>
          </div>
        </header>
      ) : null}
      <Toolbar embedMode={embedMode} />
      <main className="workspace">
        <section className="workspace__left workspace__left--editor">
          <EditorSidebar />
          <DiagramCanvas />
        </section>
        <section className="workspace__right">
          <PreviewPanel />
          <CodePanel />
        </section>
      </main>
    </div>
  );
}

