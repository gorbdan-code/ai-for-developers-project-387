import { expect, test, type APIRequestContext } from "@playwright/test";

type MeetingType = {
  id: string;
  name: string;
  description: string;
  durationMinutes: number;
};

type Meeting = {
  id: string;
  meetingType: MeetingType;
  startsAt: string;
  guestName: string;
  guestEmail: string;
};

const apiUrl = process.env.E2E_API_URL;
if (!apiUrl) {
  throw new Error("E2E_API_URL is required to run the browser scenario");
}

// Colors Mantine computes from the theme primary color (built-in green palette).
const PRIMARY_COLOR = "rgb(64, 192, 87)"; // green[6]: filled buttons, header link, input focus border
const LIGHT_BACKGROUND = "rgb(211, 249, 216)"; // green[1]: light buttons of days and slots
const LIGHT_TEXT = "rgb(43, 138, 62)"; // green[9]: text of light buttons

// Semantic colors that must not follow the primary color.
const ERROR_TEXT = "rgb(201, 42, 42)"; // red[9]: text of the error alert
const NEUTRAL_BACKGROUND = "rgb(255, 255, 255)"; // default button
const NEUTRAL_TEXT = "rgb(0, 0, 0)"; // default button text
const DISABLED_BACKGROUND = "rgb(233, 236, 239)"; // gray[2]: unavailable slot

const WEEKDAYS = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
const MONTHS_GENITIVE = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
];

function dayButtonLabel(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return `${weekday}, ${day} ${MONTHS_GENITIVE[month - 1]}`;
}

function timeLabel(startsAt: string): string {
  return startsAt.slice(11, 16);
}

// The scenario composes the expected interval itself from the slot start on the
// wire and the duration the API returned for the type, so the assertion does not
// repeat the interface implementation. The wire offset is always +03:00 and a
// meeting never crosses midnight, so plain wall-clock arithmetic is enough.
function intervalLabel(startsAt: string, durationMinutes: number): string {
  const [hours, minutes] = startsAt.slice(11, 16).split(":").map(Number);
  const startMinutes = hours * 60 + minutes;
  const endMinutes = startMinutes + durationMinutes;
  const clock = (totalMinutes: number) =>
    `${String(Math.floor(totalMinutes / 60)).padStart(2, "0")}:${String(totalMinutes % 60).padStart(2, "0")}`;
  return `${clock(startMinutes)}–${clock(endMinutes)}`;
}

// The scenario composes the expected words itself from the duration the API
// returned, so the assertion does not repeat the interface implementation.
function durationWords(durationMinutes: number): string {
  const pluralRules = new Intl.PluralRules("ru-RU");
  const parts: string[] = [];
  const hours = Math.floor(durationMinutes / 60);
  const minutes = durationMinutes % 60;
  if (hours > 0) {
    const category = pluralRules.select(hours);
    const word = category === "one" ? "час" : category === "few" ? "часа" : "часов";
    parts.push(`${hours} ${word}`);
  }
  if (minutes > 0) {
    const category = pluralRules.select(minutes);
    const word = category === "one" ? "минута" : category === "few" ? "минуты" : "минут";
    parts.push(`${minutes} ${word}`);
  }
  return parts.join(" ");
}

async function createMeetingType(
  request: APIRequestContext,
  name: string,
  durationMinutes: number,
): Promise<MeetingType> {
  const response = await request.post(`${apiUrl}/api/owner/meeting-types`, {
    data: {
      name,
      description: `Описание типа ${name}`,
      durationMinutes,
    },
  });
  expect(response.status()).toBe(200);
  return (await response.json()) as MeetingType;
}

test("guest books a meeting and sees slot conflict", async ({ page, request }) => {
  // Prepare both meeting types through the real API routes.
  const typeA = await createMeetingType(request, "Знакомство", 30);
  const typeB = await createMeetingType(request, "Консультация", 15);

  // The last day of the server booking window stays within the window and in the
  // future even if the run crosses midnight, so the scenario does not depend on "now".
  const daysResponse = await request.get(`${apiUrl}/api/days`);
  expect(daysResponse.status()).toBe(200);
  const days = (await daysResponse.json()) as string[];
  expect(days).toHaveLength(14);
  const day = days[days.length - 1];

  const slotsResponse = await request.post(`${apiUrl}/api/slots`, {
    data: { meetingTypeId: typeA.id, date: day },
  });
  expect(slotsResponse.status()).toBe(200);
  const slots = (await slotsResponse.json()) as string[];
  expect(slots.length).toBeGreaterThan(8);
  const firstSlot = slots[0];
  const competingSlot = slots[8];
  const firstTime = timeLabel(firstSlot);
  const competingTime = timeLabel(competingSlot);
  const dayLabel = dayButtonLabel(day);
  console.log(
    `[e2e] prepared types ${typeA.id}/${typeB.id}, day=${day} (${dayLabel}), free slots ${firstTime} and ${competingTime}`,
  );

  await page.goto("/booking");
  await expect(page.getByRole("heading", { name: "Запись на встречу" })).toBeVisible();

  // Colors are checked before every click: a click leaves the pointer on the
  // element, and the hover state would report a different shade.
  await expect(page.getByRole("link", { name: "Календарь звонков" })).toHaveCSS(
    "color",
    PRIMARY_COLOR,
  );

  // Step 1: choose the first meeting type.
  const cardA = page.getByRole("article", { name: "Знакомство" });
  await expect(cardA).toBeVisible();
  const chooseButtonA = cardA.getByRole("button", { name: "Выбрать" });
  await expect(chooseButtonA).toHaveCSS("background-color", PRIMARY_COLOR);
  await chooseButtonA.click();

  // Step 2: wait for availability of all days and open the chosen day.
  const dayButton = page.getByRole("button", { name: dayLabel });
  await expect(dayButton).toBeEnabled();
  await expect(dayButton).toHaveCSS("background-color", LIGHT_BACKGROUND);
  await expect(dayButton).toHaveCSS("color", LIGHT_TEXT);
  await dayButton.click();

  // Step 3: choose a free slot.
  const firstSlotButton = page.getByRole("button", { name: firstTime, exact: true });
  await expect(firstSlotButton).toBeEnabled();
  await expect(firstSlotButton).toHaveCSS("background-color", LIGHT_BACKGROUND);
  await expect(firstSlotButton).toHaveCSS("color", LIGHT_TEXT);
  await firstSlotButton.click();

  // Step 4: fill the form and submit it.
  await expect(page.getByText("Тип встречи: Знакомство")).toBeVisible();
  await expect(page.getByText(`Время: ${firstTime}`, { exact: true })).toBeVisible();
  await expect(page.getByText(/Длительность/)).toHaveCount(0);
  const nameInput = page.getByLabel("Имя");
  await nameInput.focus();
  await expect(nameInput).toHaveCSS("border-color", PRIMARY_COLOR);
  const backButton = page.getByRole("button", { name: "Назад" });
  await expect(backButton).toHaveCSS("background-color", NEUTRAL_BACKGROUND);
  await expect(backButton).toHaveCSS("color", NEUTRAL_TEXT);
  await nameInput.fill("Иван Петров");
  await page.getByLabel("Email").fill("ivan@example.com");
  const submitButton = page.getByRole("button", { name: "Записаться", exact: true });
  await expect(submitButton).toHaveCSS("background-color", PRIMARY_COLOR);
  await submitButton.click();

  // The result step lays out differently from the form, so the pointer left on the
  // submit button can rest over a result control and report its hover shade.
  await page.mouse.move(0, 0);

  // Step 5: booking result.
  const expectedInterval = intervalLabel(firstSlot, typeA.durationMinutes);
  await expect(page.getByRole("heading", { name: "Вы записаны" })).toBeVisible();
  await expect(page.getByText("Тип встречи: Знакомство")).toBeVisible();
  await expect(
    page.getByText(`Длительность: ${durationWords(typeA.durationMinutes)}`, { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(`Время: ${expectedInterval}`, { exact: true })).toBeVisible();
  await expect(page.getByText("Имя: Иван Петров")).toBeVisible();
  await expect(page.getByText("Email: ivan@example.com")).toBeVisible();
  console.log(`[e2e] UI shows "Вы записаны" for ${firstTime} (${expectedInterval}) on ${day}`);

  const ownerMeetingsResponse = await request.get(`${apiUrl}/api/owner/meetings`);
  expect(ownerMeetingsResponse.status()).toBe(200);
  const ownerMeetings = (await ownerMeetingsResponse.json()) as Meeting[];
  const bookedMeeting = ownerMeetings.find((meeting) => meeting.startsAt === firstSlot);
  expect(bookedMeeting).toBeDefined();
  expect(bookedMeeting?.meetingType.id).toBe(typeA.id);
  expect(bookedMeeting?.guestName).toBe("Иван Петров");
  expect(bookedMeeting?.guestEmail).toBe("ivan@example.com");
  console.log(`[e2e] booking visible in GET /api/owner/meetings as ${bookedMeeting?.id}`);

  // Start again with the other meeting type.
  const bookAgainButton = page.getByRole("button", { name: "Записаться ещё раз" });
  await expect(bookAgainButton).toHaveCSS("background-color", PRIMARY_COLOR);
  await bookAgainButton.click();
  const cardB = page.getByRole("article", { name: "Консультация" });
  await expect(cardB).toBeVisible();
  await cardB.getByRole("button", { name: "Выбрать" }).click();
  await expect(dayButton).toBeEnabled();
  await dayButton.click();

  // The slot booked by the first type is not offered for the second type either.
  const competingSlotButton = page.getByRole("button", {
    name: competingTime,
    exact: true,
  });
  await expect(competingSlotButton).toBeEnabled();
  await expect(page.getByRole("button", { name: firstTime, exact: true })).toHaveCount(0);
  const occupiedFirstSlot = page.getByRole("button", { name: `${firstTime} недоступно` });
  await expect(occupiedFirstSlot).toBeVisible();
  await expect(occupiedFirstSlot).toBeDisabled();
  await expect(occupiedFirstSlot).toHaveCSS("background-color", DISABLED_BACKGROUND);
  console.log(`[e2e] occupied start ${firstTime} is absent from the slot grid`);

  // Open the form, then occupy the chosen slot through the real API with the other type.
  await competingSlotButton.click();
  await expect(page.getByText("Тип встречи: Консультация")).toBeVisible();
  await page.getByLabel("Имя").fill("Пётр Смирнов");
  await page.getByLabel("Email").fill("petr@example.com");

  const competingResponse = await request.post(`${apiUrl}/api/meetings`, {
    data: {
      meetingTypeId: typeA.id,
      startsAt: competingSlot,
      guestName: "Анна Смирнова",
      guestEmail: "anna@example.com",
    },
  });
  expect(competingResponse.status()).toBe(200);
  const competingMeeting = (await competingResponse.json()) as Meeting;
  expect(competingMeeting.startsAt).toBe(competingSlot);
  console.log(`[e2e] competing meeting ${competingMeeting.id} booked at ${competingSlot}`);

  // Submitting the stale slot must reach the backend and return slot_taken.
  const bookingResponsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/meetings") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Записаться", exact: true }).click();
  const bookingResponse = await bookingResponsePromise;
  expect(bookingResponse.status()).toBe(400);
  const bookingError = (await bookingResponse.json()) as { code: string; message: string };
  expect(bookingError.code).toBe("slot_taken");

  await expect(page.getByRole("alert")).toContainText("Слот уже занят");
  await expect(page.getByRole("alert")).toHaveCSS("color", ERROR_TEXT);
  await expect(page.getByRole("button", { name: competingTime, exact: true })).toHaveCount(0);
  const occupiedCompetingSlot = page.getByRole("button", {
    name: `${competingTime} недоступно`,
  });
  await expect(occupiedCompetingSlot).toBeVisible();
  await expect(occupiedCompetingSlot).toBeDisabled();
  console.log(
    `[e2e] stale booking rejected: HTTP ${bookingResponse.status()} code=${bookingError.code}, UI shows "Слот уже занят"`,
  );

  // A direct repeat for the occupied time with the other type also gets slot_taken.
  const repeatResponse = await request.post(`${apiUrl}/api/meetings`, {
    data: {
      meetingTypeId: typeB.id,
      startsAt: competingSlot,
      guestName: "Пётр Смирнов",
      guestEmail: "petr@example.com",
    },
  });
  expect(repeatResponse.status()).toBe(400);
  expect(((await repeatResponse.json()) as { code: string }).code).toBe("slot_taken");
  console.log(`[e2e] direct repeat with another type rejected with slot_taken`);

  const finalMeetingsResponse = await request.get(`${apiUrl}/api/owner/meetings`);
  expect(finalMeetingsResponse.status()).toBe(200);
  const finalMeetings = (await finalMeetingsResponse.json()) as Meeting[];
  expect(finalMeetings).toHaveLength(2);
  expect(finalMeetings.map((meeting) => meeting.startsAt)).toEqual([firstSlot, competingSlot]);
  console.log(`[e2e] GET /api/owner/meetings contains ${finalMeetings.length} meetings`);
});
