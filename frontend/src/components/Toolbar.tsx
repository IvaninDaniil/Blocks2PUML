import { useEffect, useState } from "react";
import { importPlantUml, listDiagrams, loadDiagram, renderDiagram, saveDiagram } from "../api/client";
import { useDiagramStore } from "../store/diagramStore";
import { downloadCanvasPng, downloadCanvasSvg } from "../utils/canvasExport";
import { getDirectionLabel } from "../utils/diagram";
import { isEmbedMode, notifyModuleCancel, notifyModuleSave } from "../utils/embed";
import type { DiagramEdgeRelation, SavedDiagramSummary } from "../types/diagram";

type DialogMode = "none" | "import" | "load";

type ToolbarProps = {
  embedMode?: boolean;
};

export function Toolbar({ embedMode = isEmbedMode() }: ToolbarProps) {
  const [importText, setImportText] = useState("");
  const [savedDiagrams, setSavedDiagrams] = useState<SavedDiagramSummary[]>([]);
  const [message, setMessage] = useState("");
  const [dialogMode, setDialogMode] = useState<DialogMode>("none");
  const {
    name,
    direction,
    edges,
    selectedEdgeId,
    plantuml,
    previewPngUrl,
    setName,
    setDirection,
    undo,
    redo,
    exportSnapshot,
    setSnapshot,
    setImportedPlantuml,
    setActiveDiagramId,
    setPreviewPngUrl,
    updateEdgeRelation,
    collaborationEnabled,
    setCollaborationEnabled
  } = useDiagramStore();
  const selectedEdge = selectedEdgeId ? edges.find((edge) => edge.id === selectedEdgeId) : undefined;

  function getRelationLabel(relation: DiagramEdgeRelation): string {
    switch (relation) {
      case "dashed":
        return "Пунктир ->";
      case "reverse":
        return "<-";
      case "reverse-dashed":
        return "Пунктир <-";
      case "bidirectional":
        return "<->";
      case "bidirectional-dashed":
        return "Пунктир <->";
      default:
        return "Стрелка ->";
    }
  }

  useEffect(() => {
    if (dialogMode === "load") {
      void refreshDiagrams();
    }
  }, [dialogMode]);

  async function handleSave() {
    const result = await saveDiagram(exportSnapshot());
    setActiveDiagramId(result.id);
    setMessage(`Диаграмма сохранена: ${result.id}`);
    if (dialogMode === "load") {
      await refreshDiagrams();
    }
  }

  async function handleLoad(id: string) {
    const diagram = await loadDiagram(id);
    setSnapshot(diagram, false);
    setImportedPlantuml(undefined, false);
    setActiveDiagramId(id);
    setDialogMode("none");
    setMessage(`Диаграмма загружена: ${id}`);
  }

  async function handleImport() {
    const imported = await importPlantUml(importText);
    setSnapshot(
      {
        name,
        direction: imported.direction,
        nodes: imported.nodes,
        edges: imported.edges
      },
      true
    );
    setImportedPlantuml(importText.trim());
    setDialogMode("none");
    setImportText("");
    setMessage("PlantUML импортирован");
  }

  async function handleExportPng() {
    const pngUrl = await renderDiagram(plantuml, "png");
    setPreviewPngUrl(pngUrl);
    const link = document.createElement("a");
    link.href = pngUrl;
    link.download = `${name || "diagram"}.png`;
    link.click();
  }

  async function handleExportBlocksPng() {
    await downloadCanvasPng(exportSnapshot(), `${name || "diagram"}-blocks`);
    setMessage("PNG блоков сохранён");
  }

  function handleExportBlocksSvg() {
    downloadCanvasSvg(exportSnapshot(), `${name || "diagram"}-blocks`);
    setMessage("SVG блоков сохранён");
  }

  function handleExportCode() {
    const blob = new Blob([plantuml], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${name || "diagram"}.puml`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleEmbedSave() {
    await notifyModuleSave(plantuml);
    setMessage("Версия отправлена в Wiki");
  }
  function handleEmbedCancel() {
    notifyModuleCancel();
  }

  async function refreshDiagrams() {
    setSavedDiagrams(await listDiagrams());
  }

  if (embedMode) {
    return (
      <section className="toolbar toolbar--grid toolbar--embed">
        <div className="toolbar-group toolbar-group--title">
          <label className="field field--grow">
            <span>Название</span>
            <input
              className="text-input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Название диаграммы"
            />
          </label>
          <label className="field field--compact">
            <span>Направление</span>
            <select value={direction} onChange={(event) => setDirection(event.target.value as typeof direction)}>
              <option value="LR">{getDirectionLabel("LR")}</option>
              <option value="TB">{getDirectionLabel("TB")}</option>
            </select>
          </label>
        </div>

        <div className="toolbar-group">
          <span className="toolbar-group__label">В Wiki</span>
          <div className="toolbar-actions">
            <button onClick={() => void handleEmbedSave()}>Сохранить в wiki</button>
            <button onClick={handleEmbedCancel}>Закрыть</button>
          </div>
        </div>

        <div className="toolbar-group">
          <span className="toolbar-group__label">Правка</span>
          <div className="toolbar-actions">
            <button onClick={undo}>Отменить</button>
            <button onClick={redo}>Повторить</button>
          </div>
        </div>

        {selectedEdge ? (
          <div className="toolbar-group">
            <span className="toolbar-group__label">Связь</span>
            <label className="field field--compact">
              <span>Тип стрелки</span>
              <select
                value={selectedEdge.relation ?? selectedEdge.data?.relation ?? "solid"}
                onChange={(event) => updateEdgeRelation(selectedEdge.id, event.target.value as DiagramEdgeRelation)}
              >
                {(
                  [
                    "solid",
                    "dashed",
                    "reverse",
                    "reverse-dashed",
                    "bidirectional",
                    "bidirectional-dashed"
                  ] as DiagramEdgeRelation[]
                ).map((relation) => (
                  <option key={relation} value={relation}>
                    {getRelationLabel(relation)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : null}

        {message ? <p className="toolbar__message">{message}</p> : null}
      </section>
    );
  }

  return (
    <>
      <section className="toolbar toolbar--grid">
        <div className="toolbar-group toolbar-group--title">
          <label className="field field--grow">
            <span>Название диаграммы</span>
            <input
              className="text-input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Название диаграммы"
            />
          </label>
          <label className="field field--compact">
            <span>Направление</span>
            <select value={direction} onChange={(event) => setDirection(event.target.value as typeof direction)}>
              <option value="LR">{getDirectionLabel("LR")}</option>
              <option value="TB">{getDirectionLabel("TB")}</option>
            </select>
          </label>
        </div>

        <div className="toolbar-group">
          <span className="toolbar-group__label">Файл</span>
          <div className="toolbar-actions">
            <button onClick={handleSave}>Сохранить</button>
            <button onClick={() => setDialogMode("load")}>Открыть</button>
            <button onClick={() => setDialogMode("import")}>Импорт</button>
          </div>
        </div>

        <div className="toolbar-group">
          <span className="toolbar-group__label">Экспорт</span>
          <div className="toolbar-actions">
            <button onClick={handleExportPng}>PNG PlantUML</button>
            <button onClick={() => void handleExportBlocksPng()}>PNG блоков</button>
            <button onClick={handleExportBlocksSvg}>SVG блоков</button>
            <button onClick={handleExportCode}>PlantUML</button>
          </div>
        </div>

        <div className="toolbar-group">
          <span className="toolbar-group__label">Правка</span>
          <div className="toolbar-actions">
            <button onClick={undo}>Отменить</button>
            <button onClick={redo}>Повторить</button>
          </div>
        </div>

        <div className="toolbar-group toolbar-group--toggle">
          <span className="toolbar-group__label">Режим</span>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={collaborationEnabled}
              onChange={(event) => setCollaborationEnabled(event.target.checked)}
            />
            Совместное редактирование
          </label>
        </div>

        {selectedEdge ? (
          <div className="toolbar-group">
            <span className="toolbar-group__label">Связь</span>
            <label className="field field--compact">
              <span>Тип стрелки</span>
              <select
                value={selectedEdge.relation ?? selectedEdge.data?.relation ?? "solid"}
                onChange={(event) => updateEdgeRelation(selectedEdge.id, event.target.value as DiagramEdgeRelation)}
              >
                {(
                  [
                    "solid",
                    "dashed",
                    "reverse",
                    "reverse-dashed",
                    "bidirectional",
                    "bidirectional-dashed"
                  ] as DiagramEdgeRelation[]
                ).map((relation) => (
                  <option key={relation} value={relation}>
                    {getRelationLabel(relation)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : null}

        <div className="toolbar-hints">
          <span>`Delete` удаляет выделение</span>
          <span>`Ctrl/Cmd+C` копирует блоки</span>
          <span>`Ctrl/Cmd+V` вставляет блоки</span>
        </div>

        {message ? <p className="toolbar__message">{message}</p> : null}
        {previewPngUrl ? <p className="toolbar__message">PNG подготовлен и скачан.</p> : null}
      </section>

      {dialogMode === "import" ? (
        <div className="dialog-backdrop" onClick={() => setDialogMode("none")}>
          <div className="dialog" onClick={(event) => event.stopPropagation()}>
            <div className="dialog__header">
              <h3>Импорт PlantUML</h3>
              <button onClick={() => setDialogMode("none")}>Закрыть</button>
            </div>
            <textarea
              className="code-input dialog__textarea"
              value={importText}
              onChange={(event) => setImportText(event.target.value)}
              placeholder="Вставьте код PlantUML"
            />
            <div className="dialog__actions">
              <button onClick={handleImport}>Импортировать</button>
            </div>
          </div>
        </div>
      ) : null}

      {dialogMode === "load" ? (
        <div className="dialog-backdrop" onClick={() => setDialogMode("none")}>
          <div className="dialog" onClick={(event) => event.stopPropagation()}>
            <div className="dialog__header">
              <h3>Сохранённые диаграммы</h3>
              <button onClick={() => setDialogMode("none")}>Закрыть</button>
            </div>
            <div className="saved-list saved-list--modal">
              {savedDiagrams.length === 0 ? (
                <p className="dialog__empty">Пока нет сохранённых диаграмм.</p>
              ) : (
                savedDiagrams.map((diagram) => (
                  <button key={diagram.id} onClick={() => handleLoad(diagram.id)}>
                    {diagram.name} ({new Date(diagram.updated_at).toLocaleString("ru-RU")})
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}



