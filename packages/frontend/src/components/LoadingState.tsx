import { Group, Loader } from "@mantine/core";

export function LoadingState() {
  return (
    <Group role="status" aria-label="Загрузка" justify="center" py="md">
      <Loader aria-hidden="true" />
    </Group>
  );
}
