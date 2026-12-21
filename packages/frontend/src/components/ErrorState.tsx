import { Alert, Button, Stack, Text } from "@mantine/core";

type ErrorStateProps = {
  message: string;
  onRetry: () => void;
};

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <Alert color="red" role="alert">
      <Stack gap="sm">
        <Text>{message}</Text>
        <Button type="button" variant="light" color="red" onClick={onRetry}>
          Повторить
        </Button>
      </Stack>
    </Alert>
  );
}
