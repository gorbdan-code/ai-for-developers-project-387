import {
  Alert,
  Button,
  Card,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
  VisuallyHidden,
} from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import { getHandledApiError } from "../api/errors";
import {
  createMeeting,
  listBookingDays,
  listFreeSlots,
  listMeetingTypes,
  type Meeting,
  type MeetingType,
} from "../api/generated";
import { useApiRead } from "../api/useApiRead";
import { AppLayout } from "../components/AppLayout";
import { ErrorState } from "../components/ErrorState";
import { LoadingState } from "../components/LoadingState";
import { formatDurationWords } from "../formatDuration";
import { formatMeetingInterval } from "../formatMeetingInterval";
import { formatDateLong, formatDayButton, formatTime, SLOT_TIMES } from "./booking/format";

type BookingStep = "type" | "day" | "slot" | "form" | "result";

type DayMark =
  | { status: "pending" }
  | { status: "ready"; hasSlots: boolean }
  | { status: "failed" };

type SlotsState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error" }
  | { status: "success"; slots: string[] };

type FieldErrors = {
  guestName?: string;
  guestEmail?: string;
};

type RunIdRef = { current: number };
type AbortRef = { current: AbortController | null };

function cancelRun(runIdRef: RunIdRef, abortRef: AbortRef): void {
  abortRef.current?.abort();
  abortRef.current = null;
  runIdRef.current += 1;
}

function beginRun(runIdRef: RunIdRef, abortRef: AbortRef): { runId: number; signal: AbortSignal } {
  cancelRun(runIdRef, abortRef);
  const controller = new AbortController();
  abortRef.current = controller;
  return { runId: runIdRef.current, signal: controller.signal };
}

function isRunCurrent(runIdRef: RunIdRef, runId: number): boolean {
  return runId === runIdRef.current;
}

function currentRun(
  runIdRef: RunIdRef,
  abortRef: AbortRef,
): { runId: number; signal: AbortSignal } | null {
  if (abortRef.current === null) return null;
  return { runId: runIdRef.current, signal: abortRef.current.signal };
}

export default function BookingPage() {
  const meetingTypes = useApiRead(() => listMeetingTypes());
  const [step, setStep] = useState<BookingStep>("type");
  const [selectedType, setSelectedType] = useState<MeetingType | null>(null);
  const [days, setDays] = useState<string[] | null>(null);
  const [daysListError, setDaysListError] = useState(false);
  const [dayMarks, setDayMarks] = useState<Record<string, DayMark>>({});
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [slotsState, setSlotsState] = useState<SlotsState>({ status: "idle" });
  const [slotMessage, setSlotMessage] = useState<string | null>(null);
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const dayRunIdRef = useRef(0);
  const dayAbortRef = useRef<AbortController | null>(null);
  const slotRunIdRef = useRef(0);
  const slotAbortRef = useRef<AbortController | null>(null);
  const formAttemptRef = useRef(0);

  useEffect(
    () => () => {
      cancelRun(dayRunIdRef, dayAbortRef);
      cancelRun(slotRunIdRef, slotAbortRef);
      formAttemptRef.current += 1;
    },
    [],
  );

  function loadDaySlots(type: MeetingType, date: string) {
    const { runId, signal } = beginRun(slotRunIdRef, slotAbortRef);
    setSlotsState({ status: "loading" });
    void (async () => {
      let result;
      try {
        result = await listFreeSlots({
          body: { meetingTypeId: type.id, date },
          signal,
        });
      } catch {
        if (isRunCurrent(slotRunIdRef, runId)) {
          setSlotsState({ status: "error" });
        }
        return;
      }
      if (!isRunCurrent(slotRunIdRef, runId)) {
        return;
      }
      if (result.error !== undefined || result.data === undefined) {
        setSlotsState({ status: "error" });
      } else {
        setSlotsState({ status: "success", slots: result.data });
      }
    })();
  }

  async function runDayBatch(
    type: MeetingType,
    dates: string[],
    runId: number,
    signal: AbortSignal,
  ) {
    setDayMarks((previous) => {
      const next = { ...previous };
      for (const date of dates) {
        next[date] = { status: "pending" };
      }
      return next;
    });
    await Promise.all(
      dates.map(async (date) => {
        let mark: DayMark;
        try {
          const result = await listFreeSlots({
            body: { meetingTypeId: type.id, date },
            signal,
          });
          if (!isRunCurrent(dayRunIdRef, runId)) {
            return;
          }
          if (result.error === undefined && result.data !== undefined) {
            mark = { status: "ready", hasSlots: result.data.length > 0 };
          } else {
            mark = { status: "failed" };
          }
        } catch {
          if (!isRunCurrent(dayRunIdRef, runId)) {
            return;
          }
          mark = { status: "failed" };
        }
        if (!isRunCurrent(dayRunIdRef, runId)) {
          return;
        }
        setDayMarks((previous) => ({ ...previous, [date]: mark }));
      }),
    );
  }

  function beginDayLoad(type: MeetingType) {
    const { runId, signal } = beginRun(dayRunIdRef, dayAbortRef);
    setDays(null);
    setDaysListError(false);
    setDayMarks({});
    void (async () => {
      let result;
      try {
        result = await listBookingDays({ signal });
      } catch {
        if (isRunCurrent(dayRunIdRef, runId)) {
          setDaysListError(true);
        }
        return;
      }
      if (!isRunCurrent(dayRunIdRef, runId)) {
        return;
      }
      if (result.error !== undefined || result.data === undefined) {
        setDaysListError(true);
        return;
      }
      const sortedDays = [...result.data].sort();
      const initialMarks: Record<string, DayMark> = {};
      for (const date of sortedDays) {
        initialMarks[date] = { status: "pending" };
      }
      setDays(sortedDays);
      setDayMarks(initialMarks);
      await runDayBatch(type, sortedDays, runId, signal);
    })();
  }

  function handleChooseType(type: MeetingType) {
    cancelRun(slotRunIdRef, slotAbortRef);
    setSelectedType(type);
    setSelectedDay(null);
    setSelectedSlot(null);
    setSlotsState({ status: "idle" });
    setSlotMessage(null);
    setFieldErrors({});
    setFormError(null);
    setStep("day");
    beginDayLoad(type);
  }

  function handleRetryDays() {
    if (selectedType) {
      beginDayLoad(selectedType);
    }
  }

  function handleRetryDayBatch() {
    const run = currentRun(dayRunIdRef, dayAbortRef);
    if (selectedType === null || days === null || run === null) {
      return;
    }
    const failedDates = days.filter((date) => dayMarks[date]?.status === "failed");
    if (failedDates.length === 0) {
      return;
    }
    void runDayBatch(selectedType, failedDates, run.runId, run.signal);
  }

  function handleSelectDay(date: string) {
    if (selectedType === null || dayMarks[date]?.status !== "ready") {
      return;
    }
    setSelectedDay(date);
    setSelectedSlot(null);
    setSlotMessage(null);
    setStep("slot");
    loadDaySlots(selectedType, date);
  }

  function handleRetrySlots() {
    if (selectedType !== null && selectedDay !== null) {
      loadDaySlots(selectedType, selectedDay);
    }
  }

  function handleSelectSlot(startsAt: string) {
    setSelectedSlot(startsAt);
    setSlotMessage(null);
    setFieldErrors({});
    setFormError(null);
    setStep("form");
  }

  async function handleSubmit() {
    if (submitting || selectedType === null || selectedSlot === null) {
      return;
    }
    const attempt = formAttemptRef.current + 1;
    formAttemptRef.current = attempt;
    setSubmitting(true);
    setFieldErrors({});
    setFormError(null);
    try {
      const result = await createMeeting({
        body: {
          meetingTypeId: selectedType.id,
          startsAt: selectedSlot,
          guestName,
          guestEmail,
        },
      });
      if (attempt !== formAttemptRef.current) {
        return;
      }
      if (result.error === undefined && result.data !== undefined) {
        setMeeting(result.data);
        setStep("result");
        return;
      }
      const failure = getHandledApiError(result.error, result.response, [
        "validation_error",
        "slot_taken",
        "slot_in_past",
      ]);
      if (failure === null) {
        setFormError("Не удалось записаться");
        return;
      }
      if (failure.code === "validation_error") {
        const errors: FieldErrors = {};
        let hasKnownField = false;
        for (const detail of failure.details ?? []) {
          if (detail.field === "guestName" || detail.field === "guestEmail") {
            const previous = errors[detail.field];
            errors[detail.field] = previous ? `${previous} ${detail.message}` : detail.message;
            hasKnownField = true;
          }
        }
        if (hasKnownField) {
          setFieldErrors(errors);
        } else {
          setFormError("Не удалось записаться");
        }
        return;
      }
      if (failure.code === "slot_taken" || failure.code === "slot_in_past") {
        setSlotMessage(failure.code === "slot_taken" ? "Слот уже занят" : "Слот уже начался");
        setSelectedSlot(null);
        setFieldErrors({});
        setStep("slot");
        if (selectedDay !== null) {
          loadDaySlots(selectedType, selectedDay);
        }
        return;
      }
      setFormError("Не удалось записаться");
    } catch {
      if (attempt === formAttemptRef.current) {
        setFormError("Не удалось записаться");
      }
    } finally {
      setSubmitting(false);
    }
  }

  function handleBackToDay() {
    cancelRun(slotRunIdRef, slotAbortRef);
    formAttemptRef.current += 1;
    setSelectedSlot(null);
    setSlotMessage(null);
    setSlotsState({ status: "idle" });
    setFieldErrors({});
    setFormError(null);
    setStep("day");
  }

  function handleBackToSlot() {
    formAttemptRef.current += 1;
    setSelectedSlot(null);
    setFieldErrors({});
    setFormError(null);
    setStep("slot");
  }

  function resetBookingFlow(clearGuestDetails: boolean) {
    cancelRun(dayRunIdRef, dayAbortRef);
    cancelRun(slotRunIdRef, slotAbortRef);
    formAttemptRef.current += 1;
    setStep("type");
    setSelectedType(null);
    setDays(null);
    setDaysListError(false);
    setDayMarks({});
    setSelectedDay(null);
    setSelectedSlot(null);
    setSlotsState({ status: "idle" });
    setSlotMessage(null);
    setFieldErrors({});
    setFormError(null);
    if (clearGuestDetails) {
      setGuestName("");
      setGuestEmail("");
      setSubmitting(false);
      setMeeting(null);
    }
  }

  function handleBackToType() {
    resetBookingFlow(false);
  }

  function handleBookAgain() {
    resetBookingFlow(true);
  }

  return (
    <AppLayout>
      <Stack gap="lg">
        <Title order={1}>Запись на встречу</Title>
        {step === "type" ? (
          <>
            {meetingTypes.status === "loading" ? <LoadingState /> : null}
            {meetingTypes.status === "error" ? (
              <ErrorState message="Не удалось загрузить типы встреч" onRetry={meetingTypes.retry} />
            ) : null}
            {meetingTypes.status === "success" ? (
              <MeetingTypesStep types={meetingTypes.data} onChoose={handleChooseType} />
            ) : null}
          </>
        ) : null}
        {step === "day" ? (
          <DaysStep
            days={days}
            daysListError={daysListError}
            dayMarks={dayMarks}
            onRetryDays={handleRetryDays}
            onRetryBatch={handleRetryDayBatch}
            onSelectDay={handleSelectDay}
            onBack={handleBackToType}
          />
        ) : null}
        {step === "slot" ? (
          <SlotStep
            state={slotsState}
            message={slotMessage}
            onRetry={handleRetrySlots}
            onSelect={handleSelectSlot}
            onBack={handleBackToDay}
          />
        ) : null}
        {step === "form" &&
        selectedType !== null &&
        selectedDay !== null &&
        selectedSlot !== null ? (
          <FormStep
            type={selectedType}
            date={selectedDay}
            startsAt={selectedSlot}
            guestName={guestName}
            guestEmail={guestEmail}
            fieldErrors={fieldErrors}
            formError={formError}
            submitting={submitting}
            onNameChange={setGuestName}
            onEmailChange={setGuestEmail}
            onSubmit={handleSubmit}
            onBack={handleBackToSlot}
          />
        ) : null}
        {step === "result" && meeting !== null ? (
          <ResultStep meeting={meeting} onBookAgain={handleBookAgain} />
        ) : null}
      </Stack>
    </AppLayout>
  );
}

function MeetingTypesStep({
  types,
  onChoose,
}: {
  types: MeetingType[];
  onChoose: (type: MeetingType) => void;
}) {
  if (types.length === 0) {
    return <Text>Пока нет доступных типов встреч</Text>;
  }

  return (
    <Stack gap="md">
      {types.map((type) => (
        <Card key={type.id} component="article" aria-label={type.name} withBorder padding="md">
          <Stack gap="sm">
            <Title order={2}>{type.name}</Title>
            <Text>{type.description}</Text>
            <Text>{formatDurationWords(type.durationMinutes)}</Text>
            <Button type="button" onClick={() => onChoose(type)}>
              Выбрать
            </Button>
          </Stack>
        </Card>
      ))}
    </Stack>
  );
}

function DaysStep({
  days,
  daysListError,
  dayMarks,
  onRetryDays,
  onRetryBatch,
  onSelectDay,
  onBack,
}: {
  days: string[] | null;
  daysListError: boolean;
  dayMarks: Record<string, DayMark>;
  onRetryDays: () => void;
  onRetryBatch: () => void;
  onSelectDay: (date: string) => void;
  onBack: () => void;
}) {
  if (daysListError) {
    return (
      <Stack gap="md">
        <Button type="button" variant="default" onClick={onBack}>
          Назад
        </Button>
        <ErrorState message="Не удалось загрузить доступность дней" onRetry={onRetryDays} />
      </Stack>
    );
  }

  if (days === null) {
    return (
      <Stack gap="md">
        <Button type="button" variant="default" onClick={onBack}>
          Назад
        </Button>
        <LoadingState />
      </Stack>
    );
  }

  const pending = days.some((date) => (dayMarks[date]?.status ?? "pending") === "pending");
  const failed = days.some((date) => dayMarks[date]?.status === "failed");
  const batchReady = days.length > 0 && days.every((date) => dayMarks[date]?.status === "ready");

  return (
    <Stack gap="md">
      <Button type="button" variant="default" onClick={onBack}>
        Назад
      </Button>
      {failed ? (
        <ErrorState message="Не удалось загрузить доступность дней" onRetry={onRetryBatch} />
      ) : null}
      {pending ? <LoadingState /> : null}
      <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
        {days.map((date) => {
          const mark = dayMarks[date];
          const noSlots = mark?.status === "ready" && !mark.hasSlots;
          return (
            <Stack key={date} gap={4}>
              <Button
                type="button"
                variant="light"
                disabled={!batchReady}
                onClick={() => onSelectDay(date)}
              >
                {formatDayButton(date)}
              </Button>
              {noSlots ? <Text size="sm">нет мест</Text> : null}
            </Stack>
          );
        })}
      </SimpleGrid>
    </Stack>
  );
}

function SlotStep({
  state,
  message,
  onRetry,
  onSelect,
  onBack,
}: {
  state: SlotsState;
  message: string | null;
  onRetry: () => void;
  onSelect: (startsAt: string) => void;
  onBack: () => void;
}) {
  return (
    <Stack gap="md">
      <Button type="button" variant="default" onClick={onBack}>
        Назад
      </Button>
      {message !== null ? (
        <Alert color="red" role="alert">
          <Text>{message}</Text>
        </Alert>
      ) : null}
      {state.status === "loading" ? <LoadingState /> : null}
      {state.status === "error" ? (
        <ErrorState message="Не удалось загрузить слоты" onRetry={onRetry} />
      ) : null}
      {state.status === "success" ? (
        <>
          {state.slots.length === 0 ? <Text>На этот день свободных слотов нет</Text> : null}
          {/* The word "недоступно" does not fit into a cell on a narrow screen, so it
              stays in the button for assistive technology only, and the legend near
              the grid explains the gray cells. */}
          <Text size="sm" c="dimmed">
            Серые слоты недоступны
          </Text>
          <SimpleGrid cols={{ base: 3, sm: 6 }} spacing="xs">
            {SLOT_TIMES.map((time) => {
              const startsAt = state.slots.find((slot) => formatTime(slot) === time);
              if (startsAt !== undefined) {
                return (
                  <Button
                    key={time}
                    type="button"
                    variant="light"
                    onClick={() => onSelect(startsAt)}
                  >
                    {time}
                  </Button>
                );
              }
              return (
                <Button key={time} type="button" variant="default" disabled>
                  {time} <VisuallyHidden>недоступно</VisuallyHidden>
                </Button>
              );
            })}
          </SimpleGrid>
        </>
      ) : null}
    </Stack>
  );
}

function SelectionSummary({
  type,
  date,
  startsAt,
  durationMinutes,
}: {
  type: MeetingType;
  date: string;
  startsAt: string;
  durationMinutes?: number;
}) {
  // The booked meeting comes with its duration, so its summary shows the duration
  // row and the whole interval; the confirmation form keeps the start only.
  const timeText =
    durationMinutes === undefined
      ? formatTime(startsAt)
      : formatMeetingInterval(startsAt, durationMinutes);
  return (
    <Stack gap={4}>
      <Text>Тип встречи: {type.name}</Text>
      {durationMinutes === undefined ? null : (
        <Text>Длительность: {formatDurationWords(durationMinutes)}</Text>
      )}
      <Text>Дата: {formatDateLong(date)}</Text>
      <Text>Время: {timeText}</Text>
    </Stack>
  );
}

function FormStep({
  type,
  date,
  startsAt,
  guestName,
  guestEmail,
  fieldErrors,
  formError,
  submitting,
  onNameChange,
  onEmailChange,
  onSubmit,
  onBack,
}: {
  type: MeetingType;
  date: string;
  startsAt: string;
  guestName: string;
  guestEmail: string;
  fieldErrors: FieldErrors;
  formError: string | null;
  submitting: boolean;
  onNameChange: (value: string) => void;
  onEmailChange: (value: string) => void;
  onSubmit: () => Promise<void>;
  onBack: () => void;
}) {
  return (
    <Stack gap="md">
      <SelectionSummary type={type} date={date} startsAt={startsAt} />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void onSubmit();
        }}
      >
        <Stack gap="md">
          <TextInput
            id="guest-name"
            label="Имя"
            value={guestName}
            error={fieldErrors.guestName}
            onChange={(event) => onNameChange(event.currentTarget.value)}
          />
          <TextInput
            id="guest-email"
            label="Email"
            value={guestEmail}
            error={fieldErrors.guestEmail}
            onChange={(event) => onEmailChange(event.currentTarget.value)}
          />
          {formError !== null ? (
            <Alert color="red" role="alert">
              <Text>{formError}</Text>
            </Alert>
          ) : null}
          <Stack gap="sm">
            <Button type="submit" disabled={submitting}>
              Записаться
            </Button>
            <Button type="button" variant="default" onClick={onBack}>
              Назад
            </Button>
          </Stack>
        </Stack>
      </form>
    </Stack>
  );
}

function ResultStep({ meeting, onBookAgain }: { meeting: Meeting; onBookAgain: () => void }) {
  return (
    <Stack gap="md">
      <Title order={2}>Вы записаны</Title>
      <SelectionSummary
        type={meeting.meetingType}
        date={meeting.startsAt.slice(0, 10)}
        startsAt={meeting.startsAt}
        durationMinutes={meeting.meetingType.durationMinutes}
      />
      <Text>Имя: {meeting.guestName}</Text>
      <Text>Email: {meeting.guestEmail}</Text>
      <Button type="button" onClick={onBookAgain}>
        Записаться ещё раз
      </Button>
    </Stack>
  );
}
