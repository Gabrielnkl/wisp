import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import App from "./App";

describe("Wisp landing interface", () => {
  it("introduces Wisp and provides an idea composer", () => {
    const markup = renderToStaticMarkup(<App />);
    expect(markup).toContain("What have you been");
    expect(markup).toContain("I’ve been thinking about…");
    expect(markup).toContain("IMAGINE IT. WANT IT. MAKE IT HAPPEN.");
  });
});
