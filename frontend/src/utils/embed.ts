type PluginSession = {
  id: string;
  moduleId: string;
  source: string;
  revision: number;
  status: string;
  updatedAt: number;
};

function getParams(): URLSearchParams {
  if (typeof window === "undefined") {
    return new URLSearchParams();
  }
  return new URLSearchParams(window.location.search);
}

function getWikiOrigin(): string {
  return getParams().get("wikiOrigin") || "";
}

export function isEmbedMode(): boolean {
  const params = getParams();
  return params.get("mode") === "plugin" && Boolean(params.get("session"));
}

export function notifyModuleReady(): void {
  // Plugin mode is session-based, so no handshake back to the wiki window is required.
}

export async function loadPluginSession(): Promise<PluginSession | null> {
  if (!isEmbedMode()) {
    return null;
  }

  const wikiOrigin = getWikiOrigin();
  const sessionId = getParams().get("session");
  if (!wikiOrigin || !sessionId) {
    return null;
  }

  const url = new URL("/api/plugin-session", wikiOrigin);
  url.searchParams.set("id", sessionId);
  const response = await fetch(url.toString());
  if (!response.ok) {
    throw new Error(await response.text());
  }
  return (await response.json()) as PluginSession;
}

export async function notifyModuleSave(source: string): Promise<void> {
  if (!isEmbedMode()) {
    return;
  }

  const wikiOrigin = getWikiOrigin();
  const sessionId = getParams().get("session");
  if (!wikiOrigin || !sessionId) {
    throw new Error("Plugin session is not configured");
  }

  const response = await fetch(new URL("/api/plugin-session/save", wikiOrigin).toString(), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      id: sessionId,
      source,
      status: "saved"
    })
  });

  if (!response.ok) {
    throw new Error(await response.text());
  }
}

export function notifyModuleCancel(): void {
  if (typeof window !== "undefined") {
    window.close();
  }
}
