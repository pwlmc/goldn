export type OrderStatus = "unpaid" | "paid" | "failed";

export type Order = {
  readonly id: string;
  readonly totalCents: number;
  readonly status: OrderStatus;
};

export type PaymentOutcome = "approved" | "declined";

export const newOrder = (id: string, totalCents: number): Order => ({
  id,
  totalCents,
  status: "unpaid",
});

export const processPayment = (order: Order, outcome: PaymentOutcome): Order =>
  order.status !== "unpaid"
    ? order
    : { ...order, status: outcome === "approved" ? "paid" : "failed" };

export const formatTotal = (order: Order): string =>
  `$${(order.totalCents / 100).toFixed(2)}`;
