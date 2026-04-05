import { useDiagramStore } from "../store/diagramStore";

export function PreviewPanel() {
  const previewSvg = useDiagramStore((state) => state.previewSvg);

  return (
    <section className="preview-panel">
      <header className="panel-header">
        <h2>Предпросмотр</h2>
      </header>
      <div className="preview-panel__content" dangerouslySetInnerHTML={{ __html: previewSvg }} />
    </section>
  );
}
