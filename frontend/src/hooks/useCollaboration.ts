import { useEffect } from "react";
import { collaborationUrl } from "../api/client";
import { useDiagramStore } from "../store/diagramStore";
import type { DiagramSnapshot } from "../types/diagram";

type CollaborationMessage = {
  type: "sync";
  payload: DiagramSnapshot;
};

export function useCollaboration(): void {
  const enabled = useDiagramStore((state) => state.collaborationEnabled);
  const activeDiagramId = useDiagramStore((state) => state.activeDiagramId);
  const setSnapshot = useDiagramStore((state) => state.setSnapshot);

  useEffect(() => {
    if (!enabled || !activeDiagramId) {
      return;
    }

    const socket = new WebSocket(collaborationUrl(activeDiagramId));
    let suppressNextOutbound = false;

    socket.addEventListener("message", (event) => {
      try {
        const parsed = JSON.parse(event.data) as CollaborationMessage;
        if (parsed.type === "sync") {
          suppressNextOutbound = true;
          setSnapshot(parsed.payload, false);
          queueMicrotask(() => {
            suppressNextOutbound = false;
          });
        }
      } catch {
        // Ignore malformed collaboration packets.
      }
    });

    const unsubscribe = useDiagramStore.subscribe((state) => {
      if (suppressNextOutbound || socket.readyState !== WebSocket.OPEN) {
        return;
      }

      socket.send(
        JSON.stringify({
          type: "sync",
          payload: state.exportSnapshot()
        } satisfies CollaborationMessage)
      );
    });

    return () => {
      unsubscribe();
      socket.close();
    };
  }, [activeDiagramId, enabled, setSnapshot]);
}
