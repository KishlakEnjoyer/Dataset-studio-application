import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Palette } from "../src/app/Palette";
import { PreviewTable } from "../src/components/PreviewTable";
import { ErrorState, Loading } from "../src/components/ui";
import { Welcome } from "../src/features/Welcome";

describe("workspace components", () => {
  it("opens the example only by explicit selection and disables imports offline", async () => {
    const props = {
      open: vi.fn(),
      example: vi.fn(),
      recent: vi.fn(),
      github: vi.fn(),
    };
    const { rerender } = render(<Welcome {...props} ready={false} />);
    expect(
      screen.getByRole("button", { name: /open example/i }),
    ).toBeDisabled();
    expect(props.example).not.toHaveBeenCalled();
    rerender(<Welcome {...props} ready />);
    await userEvent.click(
      screen.getByRole("button", { name: /open example/i }),
    );
    expect(props.example).toHaveBeenCalledOnce();
  });
  it("supports fuzzy matching and keyboard execution", async () => {
    const run = vi.fn();
    const close = vi.fn();
    render(
      <Palette
        commands={[{ id: "data", label: "Open Data Explorer", run }]}
        close={close}
      />,
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Search commands" }),
      "dex{Enter}",
    );
    expect(close).toHaveBeenCalledOnce();
    expect(run).toHaveBeenCalledOnce();
  });
  it("renders headers for empty imports and visually distinct nulls", () => {
    const columns = [{ name: "quantity", kind: "integer" as const }];
    const { rerender } = render(<PreviewTable columns={columns} rows={[]} />);
    expect(
      screen.getByText("This table contains headers only."),
    ).toBeInTheDocument();
    rerender(<PreviewTable columns={columns} rows={[[null], [2]]} />);
    expect(screen.getByText("null")).toHaveClass("null-value");
    expect(screen.getAllByRole("row")).toHaveLength(3);
  });
  it("provides loading and retry announcements", async () => {
    const retry = vi.fn();
    const { rerender } = render(<Loading label="Loading rows" />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading rows");
    rerender(<ErrorState message="File unavailable" retry={retry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("File unavailable");
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
