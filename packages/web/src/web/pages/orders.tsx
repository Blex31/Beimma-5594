import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import { Layout } from "../components/Layout";
import { OrderHistory } from "../components/OrderHistory";

export default function OrdersPage() {
  return (
    <Layout>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/products"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#23676A] hover:underline mb-2"
          >
            <ArrowLeft size={15} /> Continue shopping
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">My Orders</h1>
          <p className="mt-1 text-sm text-slate-500">
            Track active deliveries, review past order totals, and reorder your essentials.
          </p>
        </div>
      </div>

      <OrderHistory />
    </Layout>
  );
}
