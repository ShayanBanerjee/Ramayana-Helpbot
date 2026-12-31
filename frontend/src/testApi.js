import { vi } from "vitest";

/** The whole of api.js with every request replaced by a mock that answers with nothing. Addresses stay real. */
export async function mockApi(original) {
  const real = (await original()).default;
  const mocks = Object.entries(real).map(([name, value]) =>
    [name, typeof value === "function" && !/Url$/.test(name) ? vi.fn().mockResolvedValue({ data: {} }) : value]);
  return { default: { ...Object.fromEntries(mocks), realChat: real.chat } };
}
