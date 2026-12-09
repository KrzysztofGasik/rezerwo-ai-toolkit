import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AdminPage from "../components/AdminPage";
describe("admin page", () => { it("shows the two manager screens", () => { render(<AdminPage />); expect(screen.getByRole("heading", { name: "Sale biura" })).toBeInTheDocument(); expect(screen.getByRole("heading", { name: "Rezerwacje biura" })).toBeInTheDocument(); }); });
