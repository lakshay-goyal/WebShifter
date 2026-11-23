import { DashboardPage } from "../plugin-dashboard/DashboardLayout";
import type { loader } from "./email-editor-draft-request-handlers.server";
/** Connect the email editor screen to authorized draft save, preview, import, publish and restore actions. */
import { useEffect, useRef } from "react";
import { useLoaderData } from "react-router";
export default function EmailTemplateAndSequenceEditorPage() {
  const state = useLoaderData<typeof loader>();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let disposed = false,
      editor: { destroy(): void } | undefined;
    void import("./email-template-and-sequence-visual-editor.mjs").then(
      ({ mountEmailTemplateAndSequenceEditor }) => {
        if (!disposed && root.current)
          editor = mountEmailTemplateAndSequenceEditor(
            root.current,
            state,
            window.location.pathname,
          );
      },
    );
    return () => {
      disposed = true;
      editor?.destroy();
    };
  }, [state]);
  return (
    <DashboardPage
      heading="Email marketing"
      description="Edit your emails and sequences, preview the result, then publish when you are ready."
    >
      <div ref={root} aria-label="Email marketing editor" />
    </DashboardPage>
  );
}
