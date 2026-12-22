import { MantineProvider } from "@mantine/core";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MeetingType } from "../api/generated";
import BookingPage from "./BookingPage";

const { listMeetingTypesMock, listBookingDaysMock, listFreeSlotsMock, createMeetingMock } =
  vi.hoisted(() => ({
    listMeetingTypesMock: vi.fn(),
    listBookingDaysMock: vi.fn(),
    listFreeSlotsMock: vi.fn(),
    createMeetingMock: vi.fn(),
  }));

vi.mock("../api/generated", () => ({
  listMeetingTypes: listMeetingTypesMock,
  listBookingDays: listBookingDaysMock,
  listFreeSlots: listFreeSlotsMock,
  createMeeting: createMeetingMock,
}));

const meetingTypes: MeetingType[] = [
  {
    id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
    name: "Знакомство",
    description: "Короткий созвон, чтобы познакомиться и обсудить задачу",
    durationMinutes: 30,
  },
  {
    id: "3f2504e0-4f89-41d3-9a0c-0305e82c3302",
    name: "Консультация",
    description: "Разбор вопроса",
    durationMinutes: 90,
  },
];

const bookingDays = [
  "2026-12-15",
  "2026-12-16",
  "2026-12-17",
  "2026-12-18",
  "2026-12-19",
  "2026-12-20",
  "2026-12-21",
  "2026-12-22",
  "2026-12-23",
  "2026-12-24",
  "2026-12-25",
  "2026-12-26",
  "2026-12-27",
  "2026-12-28",
];

function slotAt(date: string, time: string): string {
  return `${date}T${time}:00+03:00`;
}

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
};

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolver) => {
    resolve = resolver;
  });
  return { promise, resolve };
}

const okResponse = () => new Response(null, { status: 200 });

function ok<T>(data: T) {
  return {
    data,
    error: undefined,
    request: new Request("http://localhost/api"),
    response: okResponse(),
  };
}

function apiError(
  code: string,
  message: string,
  details?: Array<{ field: string; message: string }>,
) {
  return {
    data: undefined,
    error: { code, message, details },
    request: new Request("http://localhost/api"),
    response: new Response(null, { status: 400 }),
  };
}

function renderBookingPage() {
  return render(
    <MantineProvider>
      <MemoryRouter initialEntries={["/booking"]}>
        <BookingPage />
      </MemoryRouter>
    </MantineProvider>,
  );
}

beforeEach(() => {
  listMeetingTypesMock.mockReset();
  listBookingDaysMock.mockReset();
  listFreeSlotsMock.mockReset();
  createMeetingMock.mockReset();
});

describe("BookingPage step 1: meeting type", () => {
  it("shows a loading indicator while meeting types are loading", () => {
    listMeetingTypesMock.mockReturnValue(new Promise(() => {}));
    renderBookingPage();

    expect(screen.getByRole("status", { name: "Загрузка" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Выбрать" })).not.toBeInTheDocument();
  });

  it("shows meeting type cards with name, description, duration words and choose button", async () => {
    listMeetingTypesMock.mockResolvedValue(ok(meetingTypes));
    renderBookingPage();

    const card = await screen.findByRole("article", { name: "Знакомство" });
    expect(card).toHaveTextContent("Короткий созвон, чтобы познакомиться и обсудить задачу");
    expect(card).toHaveTextContent("30 минут");
    expect(within(card).getByRole("button", { name: "Выбрать" })).toBeInTheDocument();

    const secondCard = screen.getByRole("article", { name: "Консультация" });
    expect(secondCard).toHaveTextContent("1 час 30 минут");
  });

  it("shows an empty message when there are no meeting types", async () => {
    listMeetingTypesMock.mockResolvedValue(ok([]));
    renderBookingPage();

    expect(await screen.findByText("Пока нет доступных типов встреч")).toBeInTheDocument();
  });

  it("opens the day step when a type is chosen", async () => {
    const user = userEvent.setup();
    listMeetingTypesMock.mockResolvedValue(ok(meetingTypes));
    listBookingDaysMock.mockResolvedValue(ok(bookingDays));
    listFreeSlotsMock.mockReturnValue(new Promise(() => {}));
    renderBookingPage();

    const card = await screen.findByRole("article", { name: "Знакомство" });
    await user.click(within(card).getByRole("button", { name: "Выбрать" }));

    expect(await screen.findByRole("button", { name: "Вт, 15 декабря" })).toBeInTheDocument();
    expect(listBookingDaysMock).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(listFreeSlotsMock).toHaveBeenCalledTimes(14));
    const bodies = listFreeSlotsMock.mock.calls.map(([options]) => options.body);
    expect(bodies).toEqual(
      bookingDays.map((date) => ({ meetingTypeId: meetingTypes[0].id, date })),
    );
  });

  it("shows the read error with retry and reloads meeting types", async () => {
    const user = userEvent.setup();
    listMeetingTypesMock
      .mockResolvedValueOnce({
        data: undefined,
        error: { code: "internal_error", message: "Скрытый текст сервера" },
        request: undefined,
        response: new Response(null, { status: 500 }),
      })
      .mockResolvedValueOnce(ok(meetingTypes));
    renderBookingPage();

    expect(await screen.findByText("Не удалось загрузить типы встреч")).toBeInTheDocument();
    expect(screen.queryByText("Скрытый текст сервера")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Повторить" }));

    expect(await screen.findByRole("article", { name: "Знакомство" })).toBeInTheDocument();
    expect(listMeetingTypesMock).toHaveBeenCalledTimes(2);
  });
});

async function openDayStep(user: ReturnType<typeof userEvent.setup>, typeName = "Знакомство") {
  const card = await screen.findByRole("article", { name: typeName });
  await user.click(within(card).getByRole("button", { name: "Выбрать" }));
}

describe("BookingPage step 2: day", () => {
  it("shows 14 ascending days without Today label, loading indicator and disabled buttons while the batch is pending", async () => {
    const user = userEvent.setup();
    listMeetingTypesMock.mockResolvedValue(ok(meetingTypes));
    listBookingDaysMock.mockResolvedValue(ok(bookingDays));
    listFreeSlotsMock.mockReturnValue(new Promise(() => {}));
    renderBookingPage();
    await openDayStep(user);

    const dayButtons = await screen.findAllByRole("button", { name: /^(Пн|Вт|Ср|Чт|Пт|Сб|Вс), / });
    expect(dayButtons).toHaveLength(14);
    expect(dayButtons.map((button) => button.textContent)).toEqual([
      "Вт, 15 декабря",
      "Ср, 16 декабря",
      "Чт, 17 декабря",
      "Пт, 18 декабря",
      "Сб, 19 декабря",
      "Вс, 20 декабря",
      "Пн, 21 декабря",
      "Вт, 22 декабря",
      "Ср, 23 декабря",
      "Чт, 24 декабря",
      "Пт, 25 декабря",
      "Сб, 26 декабря",
      "Вс, 27 декабря",
      "Пн, 28 декабря",
    ]);
    expect(screen.queryByText("Сегодня")).not.toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Загрузка" })).toBeInTheDocument();
    for (const button of dayButtons) {
      expect(button).toBeDisabled();
    }
  });

  it("marks days without free slots and enables day buttons after the package succeeds", async () => {
    const user = userEvent.setup();
    listMeetingTypesMock.mockResolvedValue(ok(meetingTypes));
    listBookingDaysMock.mockResolvedValue(ok(bookingDays));
    listFreeSlotsMock.mockImplementation(({ body }) =>
      Promise.resolve(ok(body.date === "2026-12-17" ? [] : [slotAt(body.date, "09:00")])),
    );
    renderBookingPage();
    await openDayStep(user);

    expect(await screen.findByText("нет мест")).toBeInTheDocument();
    await waitFor(() => {
      for (const button of screen.getAllByRole("button", { name: /^(Пн|Вт|Ср|Чт|Пт|Сб|Вс), / })) {
        expect(button).toBeEnabled();
      }
    });
    expect(screen.getAllByText("нет мест")).toHaveLength(1);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Чт, 17 декабря" }).textContent).not.toContain(
      "нет мест",
    );
  });

  it("retries only failed day requests and keeps received marks", async () => {
    const user = userEvent.setup();
    listMeetingTypesMock.mockResolvedValue(ok(meetingTypes));
    listBookingDaysMock.mockResolvedValue(ok(bookingDays));
    const retry17 = deferred<unknown>();
    let failedOnce = false;
    listFreeSlotsMock.mockImplementation(({ body }) => {
      if (body.date === "2026-12-17" && !failedOnce) {
        failedOnce = true;
        return Promise.resolve({
          data: undefined,
          error: { code: "internal_error", message: "Скрытый текст сервера" },
          request: undefined,
          response: new Response(null, { status: 500 }),
        });
      }
      if (body.date === "2026-12-17") {
        return retry17.promise;
      }
      if (body.date === "2026-12-16") {
        return Promise.resolve(ok([]));
      }
      return Promise.resolve(ok([slotAt(body.date, "09:00")]));
    });
    renderBookingPage();
    await openDayStep(user);

    expect(await screen.findByText("Не удалось загрузить доступность дней")).toBeInTheDocument();
    expect(screen.queryByText("Скрытый текст сервера")).not.toBeInTheDocument();
    expect(screen.getByText("нет мест")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Повторить" }));

    await waitFor(() => expect(listFreeSlotsMock).toHaveBeenCalledTimes(15));
    expect(listFreeSlotsMock.mock.calls[14]?.[0].body.date).toBe("2026-12-17");
    expect(
      listFreeSlotsMock.mock.calls.filter(([options]) => options.body.date === "2026-12-16"),
    ).toHaveLength(1);
    expect(screen.getByRole("status", { name: "Загрузка" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Чт, 17 декабря" })).toBeDisabled();
    expect(screen.getByText("нет мест")).toBeInTheDocument();

    await act(async () => {
      retry17.resolve(ok([]));
    });

    await waitFor(() => {
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });
    expect(screen.getAllByText("нет мест")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Чт, 17 декабря" })).toBeEnabled();
  });

  it("cancels the package on back to type and ignores responses for the previous type", async () => {
    const user = userEvent.setup();
    listMeetingTypesMock.mockResolvedValue(ok(meetingTypes));
    listBookingDaysMock.mockResolvedValue(ok(bookingDays));
    const oldRequests: Array<{ deferred: Deferred<unknown>; signal?: AbortSignal }> = [];
    const newRequests: Array<Deferred<unknown>> = [];
    listFreeSlotsMock.mockImplementation((options) => {
      const request = deferred<unknown>();
      if (options.body.meetingTypeId === meetingTypes[0].id) {
        oldRequests.push({ deferred: request, signal: options.signal });
      } else {
        newRequests.push(request);
      }
      return request.promise;
    });
    renderBookingPage();
    await openDayStep(user);
    await waitFor(() => expect(oldRequests).toHaveLength(14));

    await user.click(screen.getByRole("button", { name: "Назад" }));

    expect(await screen.findByRole("article", { name: "Знакомство" })).toBeInTheDocument();
    expect(oldRequests.every((request) => request.signal?.aborted === true)).toBe(true);

    await openDayStep(user, "Консультация");
    await waitFor(() => expect(newRequests).toHaveLength(14));

    await act(async () => {
      for (const request of oldRequests) {
        request.deferred.resolve(ok([]));
      }
      await Promise.resolve();
    });

    expect(screen.getByRole("status", { name: "Загрузка" })).toBeInTheDocument();
    expect(screen.queryByText("нет мест")).not.toBeInTheDocument();
    for (const button of screen.getAllByRole("button", { name: /^(Пн|Вт|Ср|Чт|Пт|Сб|Вс), / })) {
      expect(button).toBeDisabled();
    }
  });

  it("opens a marked day and refetches its slots", async () => {
    const user = userEvent.setup();
    listMeetingTypesMock.mockResolvedValue(ok(meetingTypes));
    listBookingDaysMock.mockResolvedValue(ok(bookingDays));
    const targetDate = "2026-12-21";
    let targetCalls = 0;
    listFreeSlotsMock.mockImplementation(({ body }) => {
      if (body.date === targetDate) {
        targetCalls += 1;
        return Promise.resolve(ok([]));
      }
      return Promise.resolve(ok([slotAt(body.date, "09:00")]));
    });
    renderBookingPage();
    await openDayStep(user);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Пн, 21 декабря" })).toBeEnabled(),
    );
    expect(screen.getByText("нет мест")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Пн, 21 декабря" }));

    expect(await screen.findByText("На этот день свободных слотов нет")).toBeInTheDocument();
    expect(targetCalls).toBe(2);
    const cells = screen.getAllByRole("button", { name: /^\d{2}:\d{2}/ });
    expect(cells).toHaveLength(36);
    for (const cell of cells) {
      expect(cell).toBeDisabled();
      expect(cell).toHaveTextContent(/недоступно/);
    }
  });

  it("retries loading booking days after a read error", async () => {
    const user = userEvent.setup();
    listMeetingTypesMock.mockResolvedValue(ok(meetingTypes));
    listBookingDaysMock
      .mockResolvedValueOnce({
        data: undefined,
        error: new TypeError("Failed to fetch"),
        request: undefined,
        response: undefined,
      })
      .mockResolvedValueOnce(ok(bookingDays));
    listFreeSlotsMock.mockResolvedValue(ok([slotAt("2026-12-15", "09:00")]));
    renderBookingPage();
    await openDayStep(user);

    expect(await screen.findByText("Не удалось загрузить доступность дней")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Повторить" }));

    expect(await screen.findByRole("button", { name: "Вт, 15 декабря" })).toBeInTheDocument();
    await waitFor(() => expect(listFreeSlotsMock).toHaveBeenCalledTimes(14));
    expect(listBookingDaysMock).toHaveBeenCalledTimes(2);
  });
});

async function openSlotStep(
  user: ReturnType<typeof userEvent.setup>,
  date = "2026-12-21",
  label = "Пн, 21 декабря",
) {
  listMeetingTypesMock.mockResolvedValue(ok(meetingTypes));
  listBookingDaysMock.mockResolvedValue(ok(bookingDays));
  const targetCalls: { count: number } = { count: 0 };
  const openDeferred = deferred<unknown>();
  listFreeSlotsMock.mockImplementation(({ body }) => {
    if (body.date === date) {
      targetCalls.count += 1;
      if (targetCalls.count === 1) {
        return Promise.resolve(ok([slotAt(date, "09:00")]));
      }
      return openDeferred.promise;
    }
    return Promise.resolve(ok([slotAt(body.date, "09:00")]));
  });
  renderBookingPage();
  await openDayStep(user);
  await waitFor(() => expect(screen.getByRole("button", { name: label })).toBeEnabled());
  await user.click(screen.getByRole("button", { name: label }));
  return { targetCalls, openDeferred };
}

describe("BookingPage step 3: slot", () => {
  it("shows loading while slots are fetched then a 36-cell grid with free and unavailable cells", async () => {
    const user = userEvent.setup();
    const { openDeferred } = await openSlotStep(user);

    expect(screen.getByRole("status", { name: "Загрузка" })).toBeInTheDocument();

    await act(async () => {
      openDeferred.resolve(ok([slotAt("2026-12-21", "10:00"), slotAt("2026-12-21", "15:30")]));
    });

    await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
    const cells = screen.getAllByRole("button", { name: /^\d{2}:\d{2}/ });
    expect(cells).toHaveLength(36);
    expect(cells[0]).toHaveTextContent("09:00");
    expect(cells[35]).toHaveTextContent("17:45");
    expect(screen.getByRole("button", { name: "10:00" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "15:30" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "09:00 недоступно" })).toBeDisabled();
    expect(screen.getAllByRole("button", { name: /недоступно/ })).toHaveLength(34);
    expect(screen.queryByText("На этот день свободных слотов нет")).not.toBeInTheDocument();
  });

  it("keeps the unavailable word out of sight and explains gray cells near the grid", async () => {
    const user = userEvent.setup();
    const { openDeferred } = await openSlotStep(user);

    await act(async () => {
      openDeferred.resolve(ok([slotAt("2026-12-21", "10:00")]));
    });

    await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
    expect(screen.getByText("Серые слоты недоступны")).toBeInTheDocument();
    const occupied = screen.getByRole("button", { name: "09:00 недоступно" });
    expect(occupied).toBeDisabled();
    expect(occupied).toHaveAccessibleName("09:00 недоступно");
    expect(within(occupied).getByText("недоступно")).toHaveClass("mantine-VisuallyHidden-root");
  });

  it("shows the slot read error with retry and reloads slots for the same day", async () => {
    const user = userEvent.setup();
    listMeetingTypesMock.mockResolvedValue(ok(meetingTypes));
    listBookingDaysMock.mockResolvedValue(ok(bookingDays));
    const date = "2026-12-21";
    let targetCalls = 0;
    listFreeSlotsMock.mockImplementation(({ body }) => {
      if (body.date === date) {
        targetCalls += 1;
        if (targetCalls === 2) {
          return Promise.resolve({
            data: undefined,
            error: { code: "internal_error", message: "Скрытый текст сервера" },
            request: undefined,
            response: new Response(null, { status: 500 }),
          });
        }
        return Promise.resolve(ok([slotAt(date, "09:00")]));
      }
      return Promise.resolve(ok([slotAt(body.date, "09:00")]));
    });
    renderBookingPage();
    await openDayStep(user);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Пн, 21 декабря" })).toBeEnabled(),
    );
    await user.click(screen.getByRole("button", { name: "Пн, 21 декабря" }));

    expect(await screen.findByText("Не удалось загрузить слоты")).toBeInTheDocument();
    expect(screen.queryByText("Скрытый текст сервера")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Повторить" }));

    expect(await screen.findByRole("button", { name: "09:00" })).toBeEnabled();
    expect(targetCalls).toBe(3);
    expect(screen.getAllByRole("button", { name: /^\d{2}:\d{2}/ })).toHaveLength(36);
  });

  it("returns to the day step on back, keeping the loaded days and marks", async () => {
    const user = userEvent.setup();
    listMeetingTypesMock.mockResolvedValue(ok(meetingTypes));
    listBookingDaysMock.mockResolvedValue(ok(bookingDays));
    const date = "2026-12-21";
    let targetCalls = 0;
    listFreeSlotsMock.mockImplementation(({ body }) => {
      if (body.date === date) {
        targetCalls += 1;
        return Promise.resolve(ok([slotAt(date, "09:00")]));
      }
      if (body.date === "2026-12-17") {
        return Promise.resolve(ok([]));
      }
      return Promise.resolve(ok([slotAt(body.date, "09:00")]));
    });
    renderBookingPage();
    await openDayStep(user);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Пн, 21 декабря" })).toBeEnabled(),
    );
    await user.click(screen.getByRole("button", { name: "Пн, 21 декабря" }));
    await screen.findByRole("button", { name: "09:00" });
    expect(screen.queryByText("нет мест")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Назад" }));

    expect(await screen.findByRole("button", { name: "Пн, 21 декабря" })).toBeEnabled();
    expect(screen.getByText("нет мест")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Чт, 17 декабря" })).toBeEnabled();
    expect(listBookingDaysMock).toHaveBeenCalledTimes(1);
    expect(targetCalls).toBe(2);
  });
});

async function openFormStep(user: ReturnType<typeof userEvent.setup>) {
  const { openDeferred, targetCalls } = await openSlotStep(user);
  await act(async () => {
    openDeferred.resolve(ok([slotAt("2026-12-21", "10:00")]));
  });
  const slotButton = await screen.findByRole("button", { name: "10:00" });
  await user.click(slotButton);
  return { targetCalls };
}

const meetingResult = {
  id: "9c1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  meetingType: meetingTypes[0],
  startsAt: slotAt("2026-12-21", "10:00"),
  guestName: "Иван Петров",
  guestEmail: "ivan@example.com",
};

async function openResultStep(user: ReturnType<typeof userEvent.setup>) {
  await openFormStep(user);
  await user.type(screen.getByLabelText("Имя"), "Иван Петров");
  await user.type(screen.getByLabelText("Email"), "ivan@example.com");
  await user.click(screen.getByRole("button", { name: "Записаться" }));
  await screen.findByRole("heading", { name: "Вы записаны" });
}

describe("BookingPage step 4: form", () => {
  it("shows the choice summary, guest fields and buttons", async () => {
    const user = userEvent.setup();
    await openFormStep(user);

    expect(screen.getByText(/Знакомство/)).toBeInTheDocument();
    expect(screen.getByText(/21 декабря 2026/)).toBeInTheDocument();
    expect(screen.getByText(/10:00/)).toBeInTheDocument();
    expect(screen.getByLabelText("Имя")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Записаться" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Назад" })).toBeInTheDocument();
  });

  it("keeps the confirmation summary start-only and without a duration row", async () => {
    const user = userEvent.setup();
    await openFormStep(user);

    expect(screen.getByText("Тип встречи: Знакомство")).toBeInTheDocument();
    expect(screen.getByText("Дата: 21 декабря 2026")).toBeInTheDocument();
    expect(screen.getByText("Время: 10:00")).toBeInTheDocument();
    expect(screen.queryByText(/Длительность/)).not.toBeInTheDocument();
    expect(screen.queryByText(/–/)).not.toBeInTheDocument();
  });

  it("blocks submit while the request is in flight and shows the result on success", async () => {
    const user = userEvent.setup();
    const submission = deferred<unknown>();
    createMeetingMock.mockReturnValue(submission.promise);
    await openFormStep(user);
    await user.type(screen.getByLabelText("Имя"), "Иван Петров");
    await user.type(screen.getByLabelText("Email"), "ivan@example.com");

    await user.click(screen.getByRole("button", { name: "Записаться" }));

    expect(createMeetingMock).toHaveBeenCalledTimes(1);
    expect(createMeetingMock).toHaveBeenCalledWith({
      body: {
        meetingTypeId: meetingTypes[0].id,
        startsAt: slotAt("2026-12-21", "10:00"),
        guestName: "Иван Петров",
        guestEmail: "ivan@example.com",
      },
    });
    expect(screen.getByRole("button", { name: "Записаться" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Записаться" }));
    expect(createMeetingMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      submission.resolve(ok(meetingResult));
    });

    expect(await screen.findByRole("heading", { name: "Вы записаны" })).toBeInTheDocument();
    expect(screen.getByText(/Знакомство/)).toBeInTheDocument();
    expect(screen.getByText(/21 декабря 2026/)).toBeInTheDocument();
    expect(screen.getByText(/10:00/)).toBeInTheDocument();
    expect(screen.getByText(/Иван Петров/)).toBeInTheDocument();
    expect(screen.getByText(/ivan@example.com/)).toBeInTheDocument();
  });

  it("shows validation errors under fields by details field with server text as is", async () => {
    const user = userEvent.setup();
    createMeetingMock.mockResolvedValue(
      apiError("validation_error", "Запрос не прошёл проверку", [
        { field: "guestName", message: "Минимум 1 символ" },
        { field: "guestEmail", message: "Некорректный email" },
      ]),
    );
    await openFormStep(user);
    await user.click(screen.getByRole("button", { name: "Записаться" }));

    expect(await screen.findByText("Минимум 1 символ")).toBeInTheDocument();
    expect(screen.getByText("Некорректный email")).toBeInTheDocument();
    expect(screen.getByLabelText("Имя")).toHaveAccessibleDescription("Минимум 1 символ");
    expect(screen.getByLabelText("Email")).toHaveAccessibleDescription("Некорректный email");
    expect(screen.queryByText("Запрос не прошёл проверку")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Имя")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Записаться" })).toBeEnabled();
  });

  it.each([
    ["slot_taken", "Слот уже занят"],
    ["slot_in_past", "Слот уже начался"],
  ])(
    "handles %s: returns to slot step with reload and keeps guest fields",
    async (code, message) => {
      const user = userEvent.setup();
      const { targetCalls } = await openFormStep(user);
      await user.type(screen.getByLabelText("Имя"), "Иван Петров");
      await user.type(screen.getByLabelText("Email"), "ivan@example.com");
      createMeetingMock.mockResolvedValue(apiError(code, "Скрытый текст сервера"));

      await user.click(screen.getByRole("button", { name: "Записаться" }));

      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(screen.queryByText("Скрытый текст сервера")).not.toBeInTheDocument();
      expect(screen.queryByLabelText("Имя")).not.toBeInTheDocument();
      expect(await screen.findByRole("button", { name: "10:00" })).toBeInTheDocument();
      await waitFor(() => expect(targetCalls.count).toBe(3));

      await user.click(screen.getByRole("button", { name: "10:00" }));

      expect(screen.getByLabelText("Имя")).toHaveValue("Иван Петров");
      expect(screen.getByLabelText("Email")).toHaveValue("ivan@example.com");
    },
  );

  it("shows a common error for a code the interface cannot trigger and stays on the form", async () => {
    const user = userEvent.setup();
    createMeetingMock.mockResolvedValue(apiError("slot_outside_window", "Скрытый текст сервера"));
    await openFormStep(user);
    await user.type(screen.getByLabelText("Имя"), "Иван Петров");
    await user.type(screen.getByLabelText("Email"), "ivan@example.com");

    await user.click(screen.getByRole("button", { name: "Записаться" }));

    expect(await screen.findByText("Не удалось записаться")).toBeInTheDocument();
    expect(screen.queryByText("Скрытый текст сервера")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Имя")).toHaveValue("Иван Петров");
    expect(screen.getByRole("button", { name: "Записаться" })).toBeEnabled();
  });

  it("returns to the slot step with fields kept and resets the chosen slot", async () => {
    const user = userEvent.setup();
    await openFormStep(user);
    await user.type(screen.getByLabelText("Имя"), "Иван Петров");
    await user.type(screen.getByLabelText("Email"), "ivan@example.com");

    await user.click(screen.getByRole("button", { name: "Назад" }));

    expect(screen.queryByLabelText("Имя")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "10:00" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "10:00" }));
    expect(screen.getByLabelText("Имя")).toHaveValue("Иван Петров");
    expect(screen.getByLabelText("Email")).toHaveValue("ivan@example.com");

    await user.click(screen.getByRole("button", { name: "Назад" }));
    await user.click(screen.getByRole("button", { name: "Назад" }));

    expect(await screen.findByRole("button", { name: "Пн, 21 декабря" })).toBeEnabled();
    expect(listBookingDaysMock).toHaveBeenCalledTimes(1);
    expect(listMeetingTypesMock).toHaveBeenCalledTimes(1);
  });
});

describe("BookingPage step 5: result", () => {
  it("returns to a clean step 1 after 'Записаться ещё раз'", async () => {
    const user = userEvent.setup();
    createMeetingMock.mockResolvedValue(ok(meetingResult));
    await openFormStep(user);
    await user.type(screen.getByLabelText("Имя"), "Иван Петров");
    await user.type(screen.getByLabelText("Email"), "ivan@example.com");
    await user.click(screen.getByRole("button", { name: "Записаться" }));

    expect(await screen.findByRole("heading", { name: "Вы записаны" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Записаться ещё раз" }));

    const card = await screen.findByRole("article", { name: "Знакомство" });
    expect(screen.queryByRole("heading", { name: "Вы записаны" })).not.toBeInTheDocument();

    await user.click(within(card).getByRole("button", { name: "Выбрать" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Пн, 21 декабря" })).toBeEnabled(),
    );
    await user.click(screen.getByRole("button", { name: "Пн, 21 декабря" }));
    await user.click(await screen.findByRole("button", { name: "10:00" }));

    expect(screen.getByLabelText("Имя")).toHaveValue("");
    expect(screen.getByLabelText("Email")).toHaveValue("");
  });

  // The chosen card is «Знакомство» with 30 minutes, so a response type with another
  // duration shows that the row comes from the booking response, not from the form.
  it.each([
    [15, "15 минут"],
    [30, "30 минут"],
    [45, "45 минут"],
    [60, "1 час"],
    [90, "1 час 30 минут"],
  ])(
    "shows the duration of the meeting type from the booking response: %i",
    async (minutes, words) => {
      const user = userEvent.setup();
      createMeetingMock.mockResolvedValue(
        ok({ ...meetingResult, meetingType: { ...meetingTypes[0], durationMinutes: minutes } }),
      );
      await openResultStep(user);

      expect(screen.getByText(`Длительность: ${words}`)).toBeInTheDocument();
    },
  );

  it("keeps the meeting type row text unchanged", async () => {
    const user = userEvent.setup();
    createMeetingMock.mockResolvedValue(ok(meetingResult));
    await openResultStep(user);

    expect(screen.getByText("Тип встречи: Знакомство")).toBeInTheDocument();
  });

  it("lists the result rows in order: type, duration, date, time, name, email", async () => {
    const user = userEvent.setup();
    createMeetingMock.mockResolvedValue(ok(meetingResult));
    await openResultStep(user);

    const rows = screen.getAllByText(/^(Тип встречи|Длительность|Дата|Время|Имя|Email): /);
    expect(rows.map((row) => row.textContent)).toEqual([
      "Тип встречи: Знакомство",
      "Длительность: 30 минут",
      "Дата: 21 декабря 2026",
      "Время: 10:00–10:30",
      "Имя: Иван Петров",
      "Email: ivan@example.com",
    ]);
  });

  // The chosen card is «Знакомство» with 30 minutes at 10:00, so a response with
  // another start and duration shows that the interval comes from the booking
  // response and covers the hour rollover and the 18:00 schedule boundary.
  const intervalCases: Array<[string, number, string]> = [
    ["09:45", 30, "Время: 09:45–10:15"],
    ["17:30", 30, "Время: 17:30–18:00"],
    ["17:45", 15, "Время: 17:45–18:00"],
    ["09:00", 540, "Время: 09:00–18:00"],
  ];

  it.each(intervalCases)(
    "shows the interval for a booking response starting at %s lasting %i minutes",
    async (time, minutes, expected) => {
      const user = userEvent.setup();
      createMeetingMock.mockResolvedValue(
        ok({
          ...meetingResult,
          meetingType: { ...meetingTypes[0], durationMinutes: minutes },
          startsAt: slotAt("2026-12-21", time),
        }),
      );
      await openResultStep(user);

      expect(screen.getByText(expected)).toBeInTheDocument();
    },
  );

  // The run pins its time zone to UTC (vitest.config.ts), so an implementation
  // that used the local time of the device would show 07:00 for the Moscow
  // instant 10:00. The first assertion fails when that pin is lost, so the check
  // cannot silently pass on a machine in Europe/Moscow.
  it("shows the Moscow interval regardless of the local time zone", async () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe("UTC");
    const user = userEvent.setup();
    createMeetingMock.mockResolvedValue(ok(meetingResult));
    await openResultStep(user);

    expect(screen.getByText("Время: 10:00–10:30")).toBeInTheDocument();
    expect(screen.queryByText(/07:00/)).not.toBeInTheDocument();
  });
});
