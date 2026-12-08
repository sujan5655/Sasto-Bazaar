"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

function Signup() {
  const BASE = process.env.NEXT_PUBLIC_DJANGO_BASE_URL;
  const router = useRouter();

  const [form, setForm] = useState({
    username: "",
    email: "",
    password: "",
    password2: "",
  });

  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [isError, setIsError] = useState(false);

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMsg("");
    setIsError(false);

    if (form.password !== form.password2) {
      setMsg("Passwords do not match.");
      setIsError(true);
      return;
    }

    setLoading(true);

    try {
      const res = await fetch(`${BASE}/api/register/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
      });

      const data = await res.json();

      if (res.ok) {
        setMsg("Account created successfully! Redirecting to login...");
        setIsError(false);

        setTimeout(() => {
          router.push("/login");
        }, 1200);
      } else {
        const errorMessage =
          data.username?.[0] ||
          data.email?.[0] ||
          data.password?.[0] ||
          data.password2?.[0] ||
          data.detail ||
          JSON.stringify(data);

        setMsg(errorMessage);
        setIsError(true);
      }
    } catch (error) {
      console.error("Signup error:", error);
      setMsg("Signup failed. Please check your backend connection.");
      setIsError(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-paper px-4 py-8">
      <div className="w-full max-w-md rounded-[2rem] bg-white p-8 sm:p-10">
        <h1 className="mb-2 text-center text-3xl font-bold text-ink">
          Create Account
        </h1>

        <p className="mb-6 text-center text-ink-500">Sign up to get started</p>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="username"
              className="mb-1 block text-sm font-medium text-ink"
            >
              Username
            </label>

            <input
              id="username"
              type="text"
              name="username"
              placeholder="Enter your username"
              value={form.username}
              onChange={handleChange}
              required
              autoComplete="username"
              className="w-full rounded-xl border border-ink-200 px-4 py-3 outline-none transition focus:border-ink focus:ring-2 focus:ring-marigold/60"
            />
          </div>

          <div>
            <label
              htmlFor="email"
              className="mb-1 block text-sm font-medium text-ink"
            >
              Email
            </label>

            <input
              id="email"
              type="email"
              name="email"
              placeholder="Enter your email"
              value={form.email}
              onChange={handleChange}
              required
              autoComplete="email"
              className="w-full rounded-xl border border-ink-200 px-4 py-3 outline-none transition focus:border-ink focus:ring-2 focus:ring-marigold/60"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1 block text-sm font-medium text-ink"
            >
              Password
            </label>

            <input
              id="password"
              type="password"
              name="password"
              placeholder="Enter your password"
              value={form.password}
              onChange={handleChange}
              required
              minLength={8}
              autoComplete="new-password"
              className="w-full rounded-xl border border-ink-200 px-4 py-3 outline-none transition focus:border-ink focus:ring-2 focus:ring-marigold/60"
            />
          </div>

          <div>
            <label
              htmlFor="password2"
              className="mb-1 block text-sm font-medium text-ink"
            >
              Confirm Password
            </label>

            <input
              id="password2"
              type="password"
              name="password2"
              placeholder="Confirm your password"
              value={form.password2}
              onChange={handleChange}
              required
              minLength={8}
              autoComplete="new-password"
              className="w-full rounded-xl border border-ink-200 px-4 py-3 outline-none transition focus:border-ink focus:ring-2 focus:ring-marigold/60"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-ink py-3 font-semibold text-white transition hover:bg-ink-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Creating Account..." : "Sign Up"}
          </button>
        </form>

        {msg && (
          <p
            role="alert"
            className={`mt-4 text-center text-sm ${
              isError ? "text-rhodo" : "text-ink"
            }`}
          >
            {msg}
          </p>
        )}

        <p className="mt-6 text-center text-sm text-ink-500">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-ink hover:text-ink-700 hover:underline"
          >
            Login
          </Link>
        </p>
      </div>
    </div>
  );
}

export default Signup;
