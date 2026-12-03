import { Route, Switch } from "wouter";
import Index from "./pages/index";
import ProductsPage from "./pages/products";
import ProductDetailPage from "./pages/product";
import ProfilePage from "./pages/profile";
import BusinessQuotePage from "./pages/business-quote";
import CartPage from "./pages/cart";
import CheckoutPage from "./pages/checkout";
import OrdersPage from "./pages/orders";
import TrackPage from "./pages/track";
import AdminPage from "./pages/admin";
import ProcurementPage from "./pages/procurement";
import RiderPage from "./pages/rider";
import AuthPage from "./pages/auth";
import MealPlannerPage from "./pages/meal-planner";
import AiKitchenPage from "./pages/ai-kitchen";
import { Provider } from "./components/provider";
import { AgentFeedback } from "@runablehq/website-runtime";

function App() {
  return (
    <Provider>
      <Switch>
        <Route path="/" component={Index} />
        <Route path="/signup" component={AuthPage} />
        <Route path="/login" component={AuthPage} />
        <Route path="/products" component={ProductsPage} />
        <Route path="/products/:id" component={ProductDetailPage} />
        <Route path="/cart" component={CartPage} />
        <Route path="/checkout" component={CheckoutPage} />
        <Route path="/orders" component={OrdersPage} />
        <Route path="/profile" component={ProfilePage} />
        <Route path="/business-quote" component={BusinessQuotePage} />
        <Route path="/meal-planner" component={MealPlannerPage} />
        <Route path="/ai-kitchen" component={AiKitchenPage} />
        <Route path="/wishlist" component={ProfilePage} />
        <Route path="/track/:id" component={TrackPage} />
        <Route path="/admin" component={AdminPage} />
        <Route path="/admin/procurement" component={ProcurementPage} />
        <Route path="/rider" component={RiderPage} />
      </Switch>
      {import.meta.env.DEV && <AgentFeedback />}
    </Provider>
  );
}

export default App;
