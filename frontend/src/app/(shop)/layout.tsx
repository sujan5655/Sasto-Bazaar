import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import ShoppingAssistant from "../../components/assistant/ShoppingAssistant";

// The customer-facing shell. The admin area (/admin) has its own layout.
export default function ShopLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
      <ShoppingAssistant />
    </div>
  );
}
