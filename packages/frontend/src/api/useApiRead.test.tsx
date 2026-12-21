import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorState } from "../components/ErrorState";
import { LoadingState } from "../components/LoadingState";
import type { MeetingType } from "./generated";
import { listMeetingTypes } from "./generated";
import { useApiRead } from "./useApiRead";

const { listMeetingTypesMock } = vi.hoisted(() => ({
  listMeetingTypesMock: vi.fn(),
}));

vi.mock("./generated", () => ({
  listMeetingTypes: listMeetingTypesMock,
}));

const meetingType: MeetingType = {
  id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
  name: "Знакомство",
  description: "Короткий созвон, чтобы познакомиться и обсудить задачу",
  durationMinutes: 30,
};

function MeetingTypesList() {
  const { status, data, retry } = useApiRead(() => listMeetingTypes());
  if (status === "loading") {
    return <LoadingState />;
  }
  if (status === "error") {
    return <ErrorState message="Не удалось загрузить типы встреч" onRetry={retry} />;
  }
  return (
    <ul aria-label="Типы встреч">
      {data.map((item) => (
        <li key={item.id}>{item.name}</li>
      ))}
    </ul>
  );
}

function renderMeetingTypesList() {
  return render(
    <MantineProvider>
      <MeetingTypesList />
    </MantineProvider>,
  );
}

const okResponse = () => new Response(null, { status: 200 });

describe("useApiRead common states", () => {
  beforeEach(() => {
    listMeetingTypesMock.mockReset();
  });

  it("shows the loading indicator in place of the list while the SDK call is pending", () => {
    listMeetingTypesMock.mockReturnValue(new Promise(() => {}));
    renderMeetingTypesList();

    expect(screen.getByRole("status", { name: "Загрузка" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Типы встреч" })).not.toBeInTheDocument();
  });

  it("shows the list after a successful SDK call", async () => {
    listMeetingTypesMock.mockResolvedValue({
      data: [meetingType],
      error: undefined,
      response: okResponse(),
    });
    renderMeetingTypesList();

    expect(await screen.findByRole("list", { name: "Типы встреч" })).toBeInTheDocument();
    expect(screen.getByText("Знакомство")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it.each([
    [
      "a 5xx ApiError",
      {
        data: undefined,
        error: { code: "internal_error", message: "Скрытый текст сервера" },
        response: new Response(null, { status: 500 }),
      },
    ],
    [
      "a network error",
      {
        data: undefined,
        error: new TypeError("Failed to fetch"),
      },
    ],
    [
      "a body that is not ApiError",
      {
        data: undefined,
        error: "<html>Bad Gateway</html>",
        response: new Response(null, { status: 502 }),
      },
    ],
    [
      "a code the interface cannot trigger",
      {
        data: undefined,
        error: { code: "meeting_type_not_found", message: "Скрытый текст сервера" },
        response: new Response(null, { status: 400 }),
      },
    ],
  ])("shows the common read error with retry for %s", async (_name, result) => {
    listMeetingTypesMock.mockResolvedValue(result);
    renderMeetingTypesList();

    expect(await screen.findByText("Не удалось загрузить типы встреч")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Повторить" })).toBeInTheDocument();
    expect(screen.queryByText("Скрытый текст сервера")).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Типы встреч" })).not.toBeInTheDocument();
  });

  it("retries the failed SDK call on 'Повторить' and shows the loaded list", async () => {
    const user = userEvent.setup();
    listMeetingTypesMock
      .mockResolvedValueOnce({
        data: undefined,
        error: { code: "internal_error", message: "Скрытый текст сервера" },
        response: new Response(null, { status: 500 }),
      })
      .mockResolvedValueOnce({
        data: [meetingType],
        error: undefined,
        response: okResponse(),
      });
    renderMeetingTypesList();

    expect(await screen.findByText("Не удалось загрузить типы встреч")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Повторить" }));

    expect(await screen.findByText("Знакомство")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(listMeetingTypesMock).toHaveBeenCalledTimes(2);
  });
});
