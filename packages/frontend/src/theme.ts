import { createTheme } from "@mantine/core";

// The accent of the whole app lives here: Mantine computes the color of filled
// and light buttons, links, loaders, input focus borders and focus rings from
// the primary color, so components do not set colors themselves.
export const theme = createTheme({
  primaryColor: "green",
});
