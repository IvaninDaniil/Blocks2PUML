import type { DragEvent } from "react";
import { paletteBlocks } from "../utils/blockCatalog";

export function EditorSidebar() {
  function handleDragStart(event: DragEvent<HTMLDivElement>, kind: string) {
    event.dataTransfer.setData("application/x-plantuml-node", kind);
    event.dataTransfer.effectAllowed = "move";
  }

  return (
    <aside className="editor-sidebar">
      <div className="editor-sidebar__section">
        <h2>Палитра блоков</h2>
        <p>Перетащите нужный элемент на холст. Блоки C4 тоже сразу поддерживаются в генерации PlantUML, а `Package` можно использовать как визуальный контейнер.</p>
        <div className="palette-grid">
          {paletteBlocks.map((block) => (
            <div
              key={block.kind}
              className="palette-item"
              draggable
              onDragStart={(event) => handleDragStart(event, block.kind)}
              style={{ borderColor: `${block.accent}88` }}
            >
              <div className="palette-item__icon" style={{ backgroundColor: `${block.accent}22`, color: block.accent }}>
                []
              </div>
              <div>
                <strong>{block.title}</strong>
                <div className="palette-item__meta">{block.subtitle}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="editor-sidebar__section">
        <h2>Как работать</h2>
        <p>1. Перетащите блок на холст.</p>
        <p>2. Перемещайте блоки мышью, чтобы собрать схему.</p>
        <p>3. Чтобы вложить блок в `Package`, перетащите его внутрь контейнера.</p>
        <p>4. Соединяйте крупные боковые точки для создания связи.</p>
        <p>5. Двойной клик по блоку или связи откроет редактирование.</p>
      </div>
    </aside>
  );
}
