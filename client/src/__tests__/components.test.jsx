// Components render the right things for the user's permissions.
import { describe, expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import RequestCard from "../components/RequestCard.jsx";
import { RequestBadges } from "../components/Badges.jsx";
import { EmptyState, ErrorState } from "../components/States.jsx";

const base = {
  id: "abc", code: "REQ-1004", title: "Sparking socket near study desks", category: "Electrical",
  building: "Library", room: "L2 Reading Hall", priority: "Urgent", status: "Assigned", safety: true,
  description: "Wall socket by desk 14 sparked.", reporter: { id: "u1", name: "Farhan Sajid" },
  assignee: { id: "t1", name: "Bilal Ahmed" }, affectedCount: 1, photoCount: 2, commentCount: 0,
  createdDate: "2026-12-22", dueDate: "2026-12-23", daysLeft: -1, isOverdue: true,
  permissions: { isMine: true, isAssignedToMe: false, isAffected: false, actions: [] }
};

describe("RequestCard", () => {
  test("shows the code, the assignee, overdue and the counts", () => {
    render(<MemoryRouter><RequestCard request={base} /></MemoryRouter>);
    expect(screen.getByText("REQ-1004")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: base.title })).toHaveAttribute("href", "/requests/abc");
    expect(screen.getByText("Bilal Ahmed")).toBeInTheDocument();
    expect(screen.getByText(/overdue by 1 day/)).toBeInTheDocument();
    expect(screen.getByText("2 people affected")).toBeInTheDocument();
    expect(screen.getByText("2 photos")).toBeInTheDocument();
  });
});

describe("RequestBadges", () => {
  test("labels status and ownership in words, not only colour", () => {
    render(<RequestBadges request={base} />);
    for (const label of ["Urgent", "Assigned", "Safety", "Yours"]) expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.queryByText("Your job")).not.toBeInTheDocument();
  });

  test("a technician sees 'Your job' on work assigned to them", () => {
    render(<RequestBadges request={{ ...base, permissions: { ...base.permissions, isMine: false, isAssignedToMe: true } }} />);
    expect(screen.getByText("Your job")).toBeInTheDocument();
  });
});

describe("States", () => {
  test("error state offers Try again; empty state shows its hint", () => {
    render(<><ErrorState message="Could not reach the server." onRetry={() => {}} /><EmptyState title="No requests yet." hint="Report the first one." /></>);
    expect(screen.getByRole("alert")).toHaveTextContent("Could not reach the server.");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.getByText("Report the first one.")).toBeInTheDocument();
  });
});
