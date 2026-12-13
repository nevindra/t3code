import { useGT } from "gt-react";
import { XIcon } from "lucide-react";
import { type ReactNode, use } from "react";
import { createPortal } from "react-dom";

import { ChatPaneContext } from "../../chatPanesStore";
import { Button } from "../ui/button";

/** Closes the chat card it sits in; renders nothing outside a row of cards. */
export function ChatPaneCloseButton() {
  const gt = useGT();
  const pane = use(ChatPaneContext);
  if (pane === null) return null;
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label={gt`Close pane`}
      title={gt`Close pane`}
      onClick={pane.onClose}
    >
      <XIcon />
    </Button>
  );
}

/** In a row of chat cards, moves its children to one of the row's slots; elsewhere they stay. */
export function ChatPanePortal(props: {
  readonly slot: HTMLElement | null;
  readonly inCards: boolean;
  readonly children: ReactNode;
}) {
  if (!props.inCards) return props.children;
  return props.slot === null ? null : createPortal(props.children, props.slot);
}
