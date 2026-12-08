import Link from "next/link";

export default function EmptyCart() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-12 text-center">
      <svg
        viewBox="0 0 220 180"
        className="mb-6 h-44 w-56"
        role="img"
        aria-label="An empty shopping cart"
      >
        <circle cx="110" cy="92" r="70" fill="#FFF0C7" />
        <circle cx="168" cy="38" r="12" fill="#E0305A" opacity="0.9" />
        <circle cx="46" cy="52" r="6" fill="#13173A" opacity="0.85" />
        <path
          d="M52 62h20l14 62h72l12-44H80"
          fill="#fff"
          stroke="#13173A"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="98" cy="144" r="9" fill="#13173A" />
        <circle cx="150" cy="144" r="9" fill="#13173A" />
        <path
          d="M104 98h38"
          stroke="#FFB81C"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <path
          d="M178 108l4 9 9 4-9 4-4 9-4-9-9-4 9-4z"
          fill="#FFB81C"
        />
      </svg>
      <h2 className="text-2xl font-bold">Your cart is empty</h2>
      <p className="mt-2 text-ink-500">
        Add a few things you like and they will show up here.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex h-12 items-center rounded-full bg-marigold px-7 font-semibold text-ink transition hover:bg-marigold-600"
      >
        Start shopping
      </Link>
    </div>
  );
}
