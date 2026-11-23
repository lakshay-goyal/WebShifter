import type { LoaderFunctionArgs } from "react-router";
import { PremiumConversationFeedController } from "../features/whatsapp-agent-premium/premium-conversation-feed.server";
export const loader = ({ request }: LoaderFunctionArgs) =>
  new PremiumConversationFeedController().respondToAuthorizedFeedRequest(
    request,
  );
