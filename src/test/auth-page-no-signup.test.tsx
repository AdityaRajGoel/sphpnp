import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: {} } }));

import AuthPage from "@/pages/AuthPage";

afterEach(cleanup);

// New accounts are switched off on the server (DISABLE_SIGNUP=true, Dec 2026): the
// only account is staff, so the login page must not offer a sign-up form that fails.
describe("auth page with signup off", () => {
  it("offers sign-in and password reset, but no way to create an account", () => {
    render(
      <HelmetProvider>
        <MemoryRouter initialEntries={["/auth"]}>
          <AuthPage />
        </MemoryRouter>
      </HelmetProvider>,
    );
    expect(screen.getByRole("button", { name: /sign in/i })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /sign up/i })).toBeNull();
    expect(screen.queryByText(/don't have an account/i)).toBeNull();
    expect(screen.queryByText(/create account/i)).toBeNull();
  });
});
