import { HealthController } from "./health.controller";

describe("HealthController", () => {
  it("returns an API health response", () => {
    const controller = new HealthController();
    const result = controller.getHealth();
    expect(result.status).toBe("ok");
    expect(result.service).toBe("api");
    expect(Number.isNaN(Date.parse(result.timestamp))).toBe(false);
  });
});
