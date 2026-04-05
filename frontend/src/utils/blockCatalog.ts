import type { DiagramNodeKind } from "../types/diagram";

export type PaletteBlock = {
  kind: DiagramNodeKind;
  title: string;
  subtitle: string;
  accent: string;
};

export const paletteBlocks: PaletteBlock[] = [
  { kind: "component", title: "Компонент", subtitle: "Обычный блок", accent: "#38bdf8" },
  { kind: "package", title: "Package", subtitle: "Контейнер для группировки", accent: "#f97316" },
  { kind: "node", title: "Node", subtitle: "Узел или сервер", accent: "#818cf8" },
  { kind: "cloud", title: "Cloud", subtitle: "Облако или внешний контур", accent: "#06b6d4" },
  { kind: "folder", title: "Folder", subtitle: "Папка или модуль", accent: "#eab308" },
  { kind: "database", title: "База данных", subtitle: "Хранилище данных", accent: "#22c55e" },
  { kind: "queue", title: "Очередь", subtitle: "Шина или брокер", accent: "#f59e0b" },
  { kind: "interface", title: "Интерфейс", subtitle: "Входная точка", accent: "#a78bfa" },
  { kind: "actor", title: "Актор", subtitle: "Пользователь или роль", accent: "#fb7185" },
  { kind: "c4-person", title: "C4 Person", subtitle: "Человек", accent: "#f97316" },
  { kind: "c4-system", title: "C4 System", subtitle: "Система", accent: "#06b6d4" },
  { kind: "c4-system-db", title: "C4 SystemDb", subtitle: "Система с БД", accent: "#14b8a6" },
  { kind: "c4-container", title: "C4 Container", subtitle: "Контейнер", accent: "#0ea5e9" },
  { kind: "c4-container-db", title: "C4 ContainerDb", subtitle: "Контейнер с БД", accent: "#10b981" },
  { kind: "c4-component", title: "C4 Component", subtitle: "Компонент C4", accent: "#8b5cf6" },
  { kind: "c4-component-db", title: "C4 ComponentDb", subtitle: "Компонент с БД", accent: "#ec4899" }
];

export const paletteByKind = Object.fromEntries(
  paletteBlocks.map((block) => [block.kind, block])
) as Record<DiagramNodeKind, PaletteBlock>;
