import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BrowserRouter } from "react-router-dom";
import { beforeAll, describe, expect, it } from "vitest";
import App from "../App";
import { AuthProvider } from "../context/AuthContext";
import { ThemeProvider } from "../context/ThemeContext";
import { ToastProvider } from "../context/ToastContext";

const suffix = Math.random().toString(36).slice(2, 8);
const wait = { timeout: 15000 };

function mount(path) {
  window.history.pushState({}, "", path);
  return render(
    <BrowserRouter>
      <AuthProvider>
        <ThemeProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </ThemeProvider>
      </AuthProvider>
    </BrowserRouter>,
  );
}

describe("HabitFlow UI against the live API", () => {
  beforeAll(() => localStorage.clear());

  it("redirects anonymous visitors to the login page", async () => {
    mount("/habits");
    expect(await screen.findByRole("heading", { name: /welcome back/i }, wait)).toBeTruthy();
  });

  it("registers, creates a habit, completes it and sees it on the calendar", async () => {
    const user = userEvent.setup();
    const view = mount("/register");

    // --- registration ---
    await screen.findByRole("heading", { name: /create your account/i });
    await user.type(screen.getByLabelText(/first name/i), "Maya");
    await user.type(screen.getByLabelText(/^username/i), `ui_${suffix}`);
    await user.type(screen.getByLabelText(/^email/i), `ui_${suffix}@example.com`);
    await user.type(screen.getByLabelText(/^password/i), "Violet-Sky-2026!");
    await user.type(screen.getByLabelText(/confirm password/i), "Violet-Sky-2026!");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    // --- empty dashboard, personalised from the API ---
    expect(await screen.findByText(/start with one habit/i, {}, wait)).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/maya/i);

    // --- create a habit through the form ---
    await user.click(screen.getAllByRole("link", { name: /my habits/i })[0]);
    await user.click(await screen.findByRole("button", { name: /new habit/i }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText(/habit name/i), "Read 20 pages");
    await user.click(within(dialog).getByRole("button", { name: /create habit/i }));
    expect(await screen.findByRole("heading", { name: "Read 20 pages" }, wait)).toBeTruthy();

    // a duplicate name is rejected with a field error from the server
    await user.click(screen.getByRole("button", { name: /new habit/i }));
    const again = await screen.findByRole("dialog");
    await user.type(within(again).getByLabelText(/habit name/i), "read 20 PAGES");
    await user.click(within(again).getByRole("button", { name: /create habit/i }));
    expect(await within(again).findByText(/already have a habit/i, {}, wait)).toBeTruthy();
    await user.click(within(again).getByRole("button", { name: /cancel/i }));

    // --- tick it off on the dashboard ---
    await user.click(screen.getAllByRole("link", { name: /dashboard/i })[0]);
    const box = await screen.findByRole("checkbox", { name: /mark done: read 20 pages/i }, wait);
    await user.click(box);
    await waitFor(() => expect(screen.getByRole("checkbox", { name: /mark not done: read 20 pages/i }).getAttribute("aria-checked")).toBe("true"), wait);
    expect(await screen.findByText(/all done for today/i, {}, wait)).toBeTruthy();
    expect(screen.getAllByText("100%").length).toBeGreaterThan(0);

    // --- streak calendar reflects the completion ---
    await user.click(screen.getAllByRole("link", { name: /streak calendar/i })[0]);
    expect(await screen.findByRole("heading", { name: /streak calendar/i }, wait)).toBeTruthy();
    const heatmap = await screen.findByRole("img", { name: /activity calendar for \d{4}/i }, wait);
    expect(heatmap.querySelectorAll("div[title]").length).toBeGreaterThanOrEqual(365);
    expect(heatmap.querySelectorAll(".heat-4").length).toBe(1); // exactly one fully-done day
    await waitFor(() => expect(screen.getByText("Active days").parentElement.textContent).toMatch(/1/), wait);

    // --- analytics + goals + reminders + profile pages all render real data without crashing ---
    await user.click(screen.getAllByRole("link", { name: /analytics/i })[0]);
    expect(await screen.findByText(/overall completion/i, {}, wait)).toBeTruthy();
    await user.click(screen.getAllByRole("link", { name: /weekly goals/i })[0]);
    expect(await screen.findByText(/set your first weekly goal/i, {}, wait)).toBeTruthy();
    await user.click(screen.getAllByRole("link", { name: /reminders/i })[0]);
    expect(await screen.findByText(/reminders only work while habitflow is open/i, {}, wait)).toBeTruthy();
    await user.click(screen.getAllByRole("link", { name: /profile & settings/i })[0]);
    expect(await screen.findByRole("heading", { name: /profile & settings/i }, wait)).toBeTruthy();

    // --- dark mode toggles the theme class ---
    await user.click(screen.getByRole("radio", { name: /dark/i }));
    await waitFor(() => expect(document.documentElement.classList.contains("dark")).toBe(true));

    // --- logout returns to login and revokes access ---
    await user.click(screen.getAllByRole("button", { name: /log out/i })[0]);
    expect(await screen.findByRole("heading", { name: /welcome back/i }, wait)).toBeTruthy();
    expect(localStorage.getItem("habitflow.token")).toBeNull();
    view.unmount();
  });

  it("shows a readable error for wrong credentials", async () => {
    const user = userEvent.setup();
    mount("/login");
    await user.type(await screen.findByLabelText(/username or email/i), "nobody_here");
    await user.type(screen.getByLabelText(/^password/i), "wrong-password-1");
    await user.click(screen.getByRole("button", { name: /log in/i }));
    expect(await screen.findByText(/incorrect username or password/i, {}, wait)).toBeTruthy();
  });
});
