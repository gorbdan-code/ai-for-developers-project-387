import { MantineProvider } from "@mantine/core";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import OwnerPage from "./OwnerPage";

const { createMeetingTypeMock, listUpcomingMeetingsMock } = vi.hoisted(() => ({
  createMeetingTypeMock: vi.fn(),
  listUpcomingMeetingsMock: vi.fn(),
}));

vi.mock("../api/generated", () => ({
  createMeetingType: createMeetingTypeMock,
  listUpcomingMeetings: listUpcomingMeetingsMock,
}));

const okResponse = () => new Response(null, { status: 200 });

function renderOwnerPage() {
  return render(
    <MemoryRouter>
      <MantineProvider>
        <OwnerPage />
      </MantineProvider>
    </MemoryRouter>,
  );
}

function mockEmptyUpcomingMeetings() {
  listUpcomingMeetingsMock.mockResolvedValue({
    data: [],
    error: undefined,
    response: okResponse(),
  });
}

async function fillCreateForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Название"), "Знакомство");
  await user.type(screen.getByLabelText("Описание"), "Короткий созвон");
  await user.type(screen.getByLabelText("Длительность, минут"), "30");
}

describe("OwnerPage create meeting type", () => {
  beforeEach(() => {
    createMeetingTypeMock.mockReset();
    listUpcomingMeetingsMock.mockReset();
  });

  it("creates a meeting type, shows the success message and clears the form", async () => {
    const user = userEvent.setup();
    mockEmptyUpcomingMeetings();
    createMeetingTypeMock.mockResolvedValue({
      data: {
        id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
        name: "Знакомство",
        description: "Короткий созвон",
        durationMinutes: 30,
      },
      error: undefined,
      response: okResponse(),
    });
    renderOwnerPage();
    await fillCreateForm(user);

    await user.click(screen.getByRole("button", { name: "Создать" }));

    expect(createMeetingTypeMock).toHaveBeenCalledWith({
      body: {
        name: "Знакомство",
        description: "Короткий созвон",
        durationMinutes: 30,
      },
    });
    expect(await screen.findByText("Тип встречи создан")).toBeInTheDocument();
    expect(screen.getByText("Знакомство")).toBeInTheDocument();
    expect(screen.getByText("30 минут")).toBeInTheDocument();
    expect(screen.getByLabelText("Название")).toHaveValue("");
    expect(screen.getByLabelText("Описание")).toHaveValue("");
    expect(screen.getByLabelText("Длительность, минут")).toHaveValue(null);
  });

  it("shows the duplicate message under the form and keeps the entered values", async () => {
    const user = userEvent.setup();
    mockEmptyUpcomingMeetings();
    createMeetingTypeMock.mockResolvedValue({
      data: undefined,
      error: {
        code: "meeting_type_already_exists",
        message: "Такой тип встречи уже есть",
      },
      response: new Response(null, { status: 400 }),
    });
    renderOwnerPage();
    await fillCreateForm(user);

    await user.click(screen.getByRole("button", { name: "Создать" }));

    const form = screen.getByRole("form", { name: "Создать тип встречи" });
    expect(await within(form).findByText("Такой тип встречи уже есть")).toBeInTheDocument();
    expect(within(form).queryByText("Тип встречи создан")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Название")).toHaveValue("Знакомство");
    expect(screen.getByLabelText("Описание")).toHaveValue("Короткий созвон");
    expect(screen.getByLabelText("Длительность, минут")).toHaveValue(30);
  });

  it("shows validation_error details under the matching fields", async () => {
    const user = userEvent.setup();
    mockEmptyUpcomingMeetings();
    createMeetingTypeMock.mockResolvedValue({
      data: undefined,
      error: {
        code: "validation_error",
        message: "Запрос не прошёл проверку",
        details: [
          { field: "name", message: "Минимум 1 символ" },
          { field: "description", message: "Описание обязательно" },
          { field: "durationMinutes", message: "Длительность должна быть кратна 15 минутам" },
        ],
      },
      response: new Response(null, { status: 400 }),
    });
    renderOwnerPage();

    await user.click(screen.getByRole("button", { name: "Создать" }));

    expect(await screen.findByText("Минимум 1 символ")).toBeInTheDocument();
    expect(screen.getByText("Описание обязательно")).toBeInTheDocument();
    expect(screen.getByText("Длительность должна быть кратна 15 минутам")).toBeInTheDocument();
    expect(screen.getByLabelText("Название")).toBeInvalid();
    expect(screen.getByLabelText("Описание")).toBeInvalid();
    expect(screen.getByLabelText("Длительность, минут")).toBeInvalid();
    expect(screen.queryByText("Тип встречи создан")).not.toBeInTheDocument();
  });
});

describe("OwnerPage upcoming meetings", () => {
  beforeEach(() => {
    createMeetingTypeMock.mockReset();
    listUpcomingMeetingsMock.mockReset();
  });

  it("shows the empty list message when there are no upcoming meetings", async () => {
    listUpcomingMeetingsMock.mockResolvedValue({
      data: [],
      error: undefined,
      response: okResponse(),
    });
    renderOwnerPage();

    expect(await screen.findByText("Предстоящих встреч нет")).toBeInTheDocument();
  });

  it("shows a meeting with the Moscow date, time interval and guest details", async () => {
    listUpcomingMeetingsMock.mockResolvedValue({
      data: [
        {
          id: "9c1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
          meetingType: {
            id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
            name: "Знакомство",
            description: "Короткий созвон",
            durationMinutes: 30,
          },
          startsAt: "2026-12-21T10:00:00+03:00",
          guestName: "Иван Петров",
          guestEmail: "ivan@example.com",
        },
      ],
      error: undefined,
      response: okResponse(),
    });
    renderOwnerPage();

    expect(await screen.findByText("Знакомство")).toBeInTheDocument();
    expect(screen.getByText("21 декабря 2026, 10:00–10:30")).toBeInTheDocument();
    expect(screen.getByText("Иван Петров")).toBeInTheDocument();
    expect(screen.getByText("ivan@example.com")).toBeInTheDocument();
    expect(screen.queryByText("Предстоящих встреч нет")).not.toBeInTheDocument();
  });

  it("shows the shared read error with retry when upcoming meetings fail to load", async () => {
    listUpcomingMeetingsMock.mockResolvedValue({
      data: undefined,
      error: { code: "internal_error", message: "Скрытый текст сервера" },
      response: new Response(null, { status: 500 }),
    });
    renderOwnerPage();

    expect(await screen.findByText("Не удалось загрузить предстоящие встречи")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Повторить" })).toBeInTheDocument();
    expect(screen.queryByText("Скрытый текст сервера")).not.toBeInTheDocument();
  });
});
