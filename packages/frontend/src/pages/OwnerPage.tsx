import { Alert, Button, List, Stack, Text, Textarea, TextInput, Title } from "@mantine/core";
import { useState } from "react";
import type { FormEvent } from "react";
import { getHandledApiError } from "../api/errors";
import { createMeetingType, listUpcomingMeetings } from "../api/generated";
import type { MeetingType } from "../api/generated";
import { useApiRead } from "../api/useApiRead";
import { AppLayout } from "../components/AppLayout";
import { ErrorState } from "../components/ErrorState";
import { LoadingState } from "../components/LoadingState";
import { formatDurationWords } from "../formatDuration";
import { formatMeetingTime } from "./ownerFormat";

type FormField = "name" | "description" | "durationMinutes";

type FieldErrors = Partial<Record<FormField, string[]>>;

function isFormField(field: string): field is FormField {
  return field === "name" || field === "description" || field === "durationMinutes";
}

function CreateMeetingTypeForm() {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<MeetingType | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setSuccess(null);
    setFormError(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      const result = await createMeetingType({
        body: {
          name,
          description,
          durationMinutes: Number(durationMinutes),
        },
      });
      if (result.error === undefined && result.data !== undefined) {
        setSuccess(result.data);
        setName("");
        setDescription("");
        setDurationMinutes("");
        return;
      }
      const handled = getHandledApiError(result.error, result.response, [
        "validation_error",
        "meeting_type_already_exists",
      ]);
      if (handled?.code === "meeting_type_already_exists") {
        setFormError(handled.message);
        return;
      }
      if (handled?.code === "validation_error") {
        const nextFieldErrors: FieldErrors = {};
        const formMessages: string[] = [];
        const details = handled.details ?? [];
        if (details.length === 0) {
          formMessages.push(handled.message);
        }
        for (const detail of details) {
          if (isFormField(detail.field)) {
            const messages = nextFieldErrors[detail.field] ?? [];
            messages.push(detail.message);
            nextFieldErrors[detail.field] = messages;
          } else {
            formMessages.push(detail.message);
          }
        }
        setFieldErrors(nextFieldErrors);
        if (formMessages.length > 0) {
          setFormError(formMessages.join(" "));
        }
        return;
      }
      setFormError("Не удалось создать тип встречи");
    } catch {
      setFormError("Не удалось создать тип встречи");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="Создать тип встречи">
      <Stack>
        <TextInput
          label="Название"
          value={name}
          error={fieldErrors.name?.join(" ")}
          onChange={(event) => setName(event.currentTarget.value)}
        />
        <Textarea
          label="Описание"
          value={description}
          error={fieldErrors.description?.join(" ")}
          onChange={(event) => setDescription(event.currentTarget.value)}
        />
        <TextInput
          label="Длительность, минут"
          type="number"
          value={durationMinutes}
          error={fieldErrors.durationMinutes?.join(" ")}
          onChange={(event) => setDurationMinutes(event.currentTarget.value)}
        />
        <Button type="submit" disabled={submitting}>
          Создать
        </Button>
        {formError ? (
          <Alert color="red" role="alert">
            {formError}
          </Alert>
        ) : null}
        {success ? (
          <Alert color="green">
            <Stack gap={2}>
              <Text fw={600}>Тип встречи создан</Text>
              <Text>{success.name}</Text>
              <Text>{formatDurationWords(success.durationMinutes)}</Text>
            </Stack>
          </Alert>
        ) : null}
      </Stack>
    </form>
  );
}

function UpcomingMeetings() {
  const { status, data, retry } = useApiRead(() => listUpcomingMeetings());

  if (status === "loading") {
    return <LoadingState />;
  }
  if (status === "error") {
    return <ErrorState message="Не удалось загрузить предстоящие встречи" onRetry={retry} />;
  }
  if (data.length === 0) {
    return <Text>Предстоящих встреч нет</Text>;
  }
  return (
    <List aria-label="Предстоящие встречи" spacing="sm">
      {data.map((meeting) => (
        <List.Item key={meeting.id}>
          <Stack gap={2}>
            <Text fw={600}>{meeting.meetingType.name}</Text>
            <Text>{formatMeetingTime(meeting.startsAt, meeting.meetingType.durationMinutes)}</Text>
            <Text>{meeting.guestName}</Text>
            <Text>{meeting.guestEmail}</Text>
          </Stack>
        </List.Item>
      ))}
    </List>
  );
}

export default function OwnerPage() {
  return (
    <AppLayout>
      <Stack gap="xl">
        <Title order={1}>Страница владельца</Title>
        <section aria-labelledby="owner-create-heading">
          <Title order={2} id="owner-create-heading" mb="md">
            Создать тип встречи
          </Title>
          <CreateMeetingTypeForm />
        </section>
        <section aria-labelledby="owner-meetings-heading">
          <Title order={2} id="owner-meetings-heading" mb="md">
            Предстоящие встречи
          </Title>
          <UpcomingMeetings />
        </section>
      </Stack>
    </AppLayout>
  );
}
