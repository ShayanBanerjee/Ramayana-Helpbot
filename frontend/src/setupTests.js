import "@testing-library/jest-dom/vitest";
import { configure } from "@testing-library/react";

// Rooms are fetched when they are opened, which takes longer than the usual second on a busy computer.
configure({ asyncUtilTimeout: 4000 });
