import type {
  DiagramSnapshot,
  GenerateResponse,
  ImportResponse,
  SavedDiagramSummary
} from "../types/diagram";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8080";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    },
    ...init
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || `Request failed: ${response.status}`);
  }

  return (await response.json()) as T;
}

export async function generatePlantUml(payload: DiagramSnapshot): Promise<GenerateResponse> {
  return request("/generate", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export async function importPlantUml(plantuml: string): Promise<ImportResponse> {
  return request("/import", {
    method: "POST",
    body: JSON.stringify({ plantuml })
  });
}

export async function saveDiagram(payload: DiagramSnapshot): Promise<{ id: string }> {
  return request("/save", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export async function listDiagrams(): Promise<SavedDiagramSummary[]> {
  return request("/diagrams");
}

export async function loadDiagram(id: string): Promise<DiagramSnapshot> {
  return request(`/diagram/${id}`);
}

export async function renderDiagram(
  plantuml: string,
  format: "svg" | "png"
): Promise<string> {
  const response = await fetch(`${API_BASE}/render/${format}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ plantuml })
  });

  if (!response.ok) {
    throw new Error(await response.text());
  }

  if (format === "svg") {
    return await response.text();
  }

  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

export function collaborationUrl(diagramId: string): string {
  const base = API_BASE.replace(/^http/, "ws");
  return `${base}/ws/${diagramId}`;
}
