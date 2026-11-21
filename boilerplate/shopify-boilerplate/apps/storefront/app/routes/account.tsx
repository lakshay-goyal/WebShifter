import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Price,
} from "@agency/components";
import { gql } from "@shopify/hydrogen/customer-account";
import { useNavigation } from "react-router";

import { ButtonAnchor, ButtonLink, PageContainer } from "~/components/ui";
import { resolveCustomerSession } from "~/lib/auth";
import { recordAuthenticatedEmailEvent } from "~/lib/email-automation";
import { envContext } from "~/lib/env";
import { customerAccountContext } from "~/lib/customer-account";
import { formatPrice } from "~/lib/money";

import type { Route } from "./+types/account";

const ORDERS_PAGE_SIZE = 10;

const ACCOUNT_QUERY = gql(`
  query AccountPage($first: Int, $after: String, $last: Int, $before: String) {
    customer {
      id
      firstName
      lastName
      emailAddress {
        emailAddress
      }
      orders(
        first: $first
        after: $after
        last: $last
        before: $before
        sortKey: PROCESSED_AT
        reverse: true
      ) {
        nodes {
          id
          name
          processedAt
          financialStatus
          statusPageUrl
          totalPrice {
            amount
            currencyCode
          }
        }
        pageInfo {
          hasNextPage
          hasPreviousPage
          startCursor
          endCursor
        }
      }
    }
  }
`);

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

export function meta({}: Route.MetaArgs) {
  return [{ title: "Account · CORE" }];
}

export async function loader({ context, request }: Route.LoaderArgs) {
  const customerAccount = context.get(customerAccountContext);
  const sessionState = await resolveCustomerSession(customerAccount, request);
  if (sessionState.status !== "signed-in") return sessionState;
  if (!customerAccount) return { status: "unavailable" } as const;

  const { client } = customerAccount;
  // Reading the token marks the response as personalized, so it is never cached.
  const accessToken = sessionState.accessToken;
  const searchParams = new URL(request.url).searchParams;

  const before = searchParams.get("before");
  const variables = before
    ? { last: ORDERS_PAGE_SIZE, before }
    : { first: ORDERS_PAGE_SIZE, after: searchParams.get("after") };

  try {
    const { data, errors } = await client.graphql(ACCOUNT_QUERY, { accessToken, variables });
    if (errors || !data.customer) {
      return { status: "error", message: errors?.[0]?.message ?? "Customer not found." } as const;
    }
    context.waitUntil(recordAuthenticatedEmailEvent(context.get(envContext), data.customer.id).catch(() => undefined));
    return { status: "signed-in", customer: data.customer } as const;
  } catch {
    return {
      status: "error",
      message: "We couldn't load your account. Try again later.",
    } as const;
  }
}

export default function AccountRoute({ loaderData }: Route.ComponentProps) {
  return (
    <main id="main-content" tabIndex={-1} className="flex-1">
      <PageContainer className="py-12">
        <h1 className="type-display text-on-surface mb-8">Account</h1>
        {loaderData.status === "unavailable" ? <Unavailable /> : null}
        {loaderData.status === "signed-out" ? <SignIn loginFailed={loaderData.loginFailed} /> : null}
        {loaderData.status === "error" ? (
          <>
            <Alert variant="soft" tone="danger" description={loaderData.message} />
            <LogoutForm />
          </>
        ) : null}
        {loaderData.status === "signed-in" ? <Customer customer={loaderData.customer} /> : null}
      </PageContainer>
    </main>
  );
}

function Unavailable() {
  return (
    <Card aria-labelledby="unavailable-heading">
      <CardHeader>
        <CardTitle as="h2" id="unavailable-heading">
          Customer Accounts aren&apos;t set up
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-on-surface-secondary m-0 max-w-xl">
          Customer Accounts need a real store, <code>SHOP_ID</code>,{" "}
          <code>PUBLIC_CUSTOMER_ACCOUNT_API_CLIENT_ID</code>, <code>SESSION_SECRET</code>, and HTTPS
          (use <code>npm run dev:https</code> locally).
        </p>
      </CardContent>
    </Card>
  );
}

function SignIn({ loginFailed }: { loginFailed: boolean }) {
  return (
    <Card aria-labelledby="sign-in-heading">
      <CardHeader>
        <CardTitle as="h2" id="sign-in-heading">
          Sign in
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <p className="text-on-surface-secondary m-0 max-w-xl">Sign in to see your orders.</p>
        {loginFailed ? (
          <Alert variant="soft" tone="danger" description="We couldn't sign you in. Try again." />
        ) : null}
        <div>
          <ButtonAnchor href="/account/login" variant="primary" size="md">
            Sign in
          </ButtonAnchor>
        </div>
      </CardContent>
    </Card>
  );
}

function LogoutForm() {
  return (
    <form method="post" action="/account/logout" className="mt-6">
      <Button
        type="submit"
        variant="outline"
        className="border-2 border-[var(--ui-primary)] text-[var(--ui-primary)]"
      >
        Log out
      </Button>
    </form>
  );
}

type Customer = Extract<Route.ComponentProps["loaderData"], { status: "signed-in" }>["customer"];

function Customer({ customer }: { customer: Customer }) {
  const name = [customer.firstName, customer.lastName].filter(Boolean).join(" ");

  return (
    <div className="grid gap-12 lg:grid-cols-[1fr_2fr]">
      <section aria-labelledby="profile-heading">
        <h2 id="profile-heading" className="type-heading-md text-on-surface mb-3">
          {name || "Your account"}
        </h2>
        {customer.emailAddress?.emailAddress ? (
          <p className="text-on-surface-secondary">{customer.emailAddress.emailAddress}</p>
        ) : null}
        <p><a href="/account/whatsapp-link">Link WhatsApp support history</a></p>
        <LogoutForm />
      </section>
      <Orders orders={customer.orders} />
    </div>
  );
}

function Orders({ orders }: { orders: Customer["orders"] }) {
  const navigation = useNavigation();
  const isPaging = navigation.state === "loading" && navigation.location?.pathname === "/account";
  const { pageInfo } = orders;

  return (
    <section aria-labelledby="orders-heading">
      <h2 id="orders-heading" className="type-heading-md text-on-surface mb-4">
        Orders
      </h2>
      {orders.nodes.length === 0 ? (
        <EmptyState
          variant="panel"
          title="No orders yet"
          description="You haven't placed any orders yet."
          actions={
            <ButtonLink to="/collections" variant="primary">
              Start shopping
            </ButtonLink>
          }
        />
      ) : (
        <ul
          role="list"
          aria-busy={isPaging}
          className={`divide-border divide-y ${isPaging ? "opacity-50" : ""}`}
        >
          {orders.nodes.map((order) => (
            <li key={order.id} className="flex flex-wrap items-baseline gap-x-6 gap-y-1 py-4">
              <ButtonAnchor
                href={order.statusPageUrl}
                variant="link"
                className="p-0 text-sm font-medium"
              >
                Order {order.name}
              </ButtonAnchor>
              <time dateTime={order.processedAt} className="text-on-surface-secondary text-sm">
                {dateFormat.format(new Date(order.processedAt))}
              </time>
              <OrderStatus status={order.financialStatus} />
              <Price
                variant="compact"
                amount={Number.parseFloat(order.totalPrice.amount)}
                formatted={formatPrice(order.totalPrice)}
                className="text-on-surface ms-auto"
              />
            </li>
          ))}
        </ul>
      )}
      {pageInfo.hasPreviousPage || pageInfo.hasNextPage ? (
        <nav aria-label="Orders pagination" className="mt-6 flex justify-between gap-4">
          {pageInfo.hasPreviousPage && pageInfo.startCursor ? (
            <ButtonLink
              to={`?before=${encodeURIComponent(pageInfo.startCursor)}`}
              preventScrollReset
              variant="outline"
              className="border-2 border-[var(--ui-primary)] text-[var(--ui-primary)]"
            >
              Newer orders
            </ButtonLink>
          ) : (
            <span />
          )}
          {pageInfo.hasNextPage && pageInfo.endCursor ? (
            <ButtonLink
              to={`?after=${encodeURIComponent(pageInfo.endCursor)}`}
              preventScrollReset
              variant="outline"
              className="border-2 border-[var(--ui-primary)] text-[var(--ui-primary)]"
            >
              Older orders
            </ButtonLink>
          ) : null}
        </nav>
      ) : null}
    </section>
  );
}

function OrderStatus({ status }: { status: string | null | undefined }) {
  if (!status) return null;
  const text = status.toLowerCase().replaceAll("_", " ");
  const label = text.charAt(0).toUpperCase() + text.slice(1);
  const tone =
    status === "PAID" || status === "FULFILLED"
      ? "success"
      : status === "PENDING" || status === "AUTHORIZED"
        ? "warning"
        : status === "REFUNDED" || status === "VOIDED"
          ? "danger"
          : "neutral";

  return (
    <Badge variant="soft" tone={tone} size="sm">
      {label}
    </Badge>
  );
}
