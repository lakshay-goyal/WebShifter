import { Link } from "react-router";
import { authenticate } from "../shopify.server";
import type { LoaderFunctionArgs } from "react-router";
export async function loader({ request }: LoaderFunctionArgs) {
  await authenticate.admin(request);
  return null;
}
export default function Home() {
  return (
    <s-page heading="Store management">
      <s-section heading="Published storefront">
        <p>
          Manage the content, design and business settings shared by your
          storefront and native app.
        </p>
        <Link to="/app/settings">Edit storefront settings</Link>
        <p><Link to="/app/email-automation">Email automation</Link></p>
      </s-section>
    </s-page>
  );
}
