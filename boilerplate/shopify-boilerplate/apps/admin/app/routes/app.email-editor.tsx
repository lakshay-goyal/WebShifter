import { useEffect, useRef } from "react";
import {
  data,
  useLoaderData,
  type LoaderFunctionArgs,
  type ActionFunctionArgs,
} from "react-router";
import { authenticate } from "../shopify.server";
import { requireMarketingAccess, sameOrigin } from "../lib/marketing.server";
import { requireSettingsOwner } from "../lib/settings.server";
import { EmailEditorStore } from "../lib/email-editor-store.server";
import { previewEmail } from "../lib/email-editor-model";
export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireMarketingAccess(session);
  return data(await new EmailEditorStore(session.shop).state(), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
export async function action({ request }: ActionFunctionArgs) {
  const { session } = await authenticate.admin(request);
  await requireMarketingAccess(session);
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    !request.headers.get("content-type")?.startsWith("application/json")
  )
    return Response.json(
      { error: "Use a same-origin JSON request" },
      { status: 403 },
    );
  try {
    const raw = await request.text();
    if (raw.length > 10000000) throw Error("Draft is too large");
    const input = JSON.parse(raw);
    const version = Number(input.version);
    if (!Number.isSafeInteger(version) || version < 0)
      throw Error("Invalid draft version");
    const store = new EmailEditorStore(session.shop);
    if (input.intent === "preview")
      return Response.json(
        { preview: previewEmail(input.document, String(input.emailId)) },
        { headers: { "Cache-Control": "no-store" } },
      );
    let result;
    if (input.intent === "reload") result = await store.state();
    else if (input.intent === "save-draft")
      result = await store.save(version, input.document);
    else if (input.intent === "publish") result = await store.publish(version);
    else if (input.intent === "restore")
      result = await store.restore(version, String(input.id));
    else if (input.intent === "import")
      result = await store.import(
        version,
        input.bundle,
        input.replace === true,
      );
    else throw Error("Unknown editor action");
    return Response.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
export default function EmailEditor() {
  const state = useLoaderData<typeof loader>();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let disposed = false,
      editor: { destroy(): void } | undefined;
    void import("../lib/email-editor/ui.mjs").then(({ mountEmailEditor }) => {
      if (!disposed && root.current)
        editor = mountEmailEditor(
          root.current,
          state,
          window.location.pathname,
        );
    });
    return () => {
      disposed = true;
      editor?.destroy();
    };
  }, [state]);
  return (
    <s-page heading="Email content, design and sequences">
      <s-section>
        <p>
          Edit a draft, preview it, then publish. The runtime reads the
          published package; draft edits do not affect live sending.
        </p>
        <a href="/app/email-automation">Sending activation and recent jobs</a>
      </s-section>
      <div ref={root} aria-label="Email marketing editor" />
    </s-page>
  );
}
