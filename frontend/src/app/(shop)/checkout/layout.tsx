import PrivateRouter from "../../../components/PrivateRouter";

export default function CheckoutLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <PrivateRouter>{children}</PrivateRouter>;
}
