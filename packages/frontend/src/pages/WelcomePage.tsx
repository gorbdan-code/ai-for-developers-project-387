import { Button, Container, Stack, Text, Title } from "@mantine/core";
import { useNavigate } from "react-router";

export default function WelcomePage() {
  const navigate = useNavigate();

  return (
    <Container py="xl">
      <Stack>
        <Title order={1}>Календарь звонков</Title>
        <Text>
          Сервис записи гостей на встречи с владельцем календаря. Выберите тип встречи и свободный
          слот — регистрация не нужна.
        </Text>
        <Button onClick={() => navigate("/booking")}>Записаться на встречу</Button>
      </Stack>
    </Container>
  );
}
