import { Anchor, AppShell, Container, Group } from "@mantine/core";
import type { ReactNode } from "react";
import { Link } from "react-router";

export function AppHeader() {
  return (
    <AppShell.Header>
      <Group h="100%" px="md">
        <Anchor component={Link} to="/" fw={700} size="h4">
          Календарь звонков
        </Anchor>
      </Group>
    </AppShell.Header>
  );
}

export function AppLayout({ children }: { children: ReactNode }) {
  return (
    <AppShell header={{ height: 60 }} padding="md">
      <AppHeader />
      <AppShell.Main>
        <Container>{children}</Container>
      </AppShell.Main>
    </AppShell>
  );
}
