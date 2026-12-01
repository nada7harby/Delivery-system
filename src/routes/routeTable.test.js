import { describe, it, expect, beforeEach } from "vitest";
import {
  ROUTE_TABLE,
  isPathAllowedForRole,
  getSafeRedirect,
  getBackTarget,
  rememberInAppLocation,
  resetInAppLocations,
  toInternalPath,
} from "@/routes/routeTable";

describe("route access table", () => {
  it.each([
    ["/admin", "admin"],
    ["/admin/orders", "admin"],
    ["/vendor/menu", "vendor"],
    ["/driver/orders", "driver"],
    ["/driver/profile", "driver"],
    ["/order/ORD-DEMO-A6", "customer"],
  ])("%s is open to %s only", (path, role) => {
    expect(isPathAllowedForRole(path, role)).toBe(true);
    for (const other of ["admin", "vendor", "driver", "customer"]) {
      if (other !== role) expect(isPathAllowedForRole(path, other)).toBe(false);
    }
    expect(isPathAllowedForRole(path, null)).toBe(false);
  });

  it("registers a driver profile route (sidebar link target)", () => {
    expect(ROUTE_TABLE.some((r) => r.path === "/driver/profile")).toBe(true);
  });

  it("treats unknown paths as not allowed for anyone", () => {
    expect(isPathAllowedForRole("/nope", "admin")).toBe(false);
    expect(isPathAllowedForRole("/admin/nope/deeper", "admin")).toBe(false);
  });

  it("keeps login/register for signed-out visitors", () => {
    expect(isPathAllowedForRole("/login", null)).toBe(true);
    expect(isPathAllowedForRole("/login", "admin")).toBe(false);
  });
});

describe("post-login redirect validation", () => {
  it("returns to the requested route when the role may open it", () => {
    expect(getSafeRedirect("/admin/orders?q=A10", "admin")).toBe(
      "/admin/orders?q=A10",
    );
  });

  it("falls back to the role home for another role's route", () => {
    expect(getSafeRedirect("/admin", "customer")).toBe("/");
    expect(getSafeRedirect("/vendor/menu", "driver")).toBe("/driver");
  });

  it.each([
    "https://evil.example/admin",
    "//evil.example/admin",
    "/\\evil.example",
    "javascript:alert(1)",
    "admin",
    undefined,
    null,
    42,
  ])("rejects non-internal target %s", (target) => {
    expect(toInternalPath(target)).toBeNull();
    expect(getSafeRedirect(target, "admin")).toBe("/admin");
  });
});

describe("404 'Go back' target", () => {
  beforeEach(resetInAppLocations);

  it.each([
    ["admin", "/admin"],
    ["vendor", "/vendor"],
    ["driver", "/driver"],
    ["customer", "/"],
    [null, "/login"],
  ])("falls back for %s to %s when there is no previous page", (role, home) => {
    expect(getBackTarget(role, "/missing")).toBe(home);
  });

  it("returns to the previous valid page for the role", () => {
    rememberInAppLocation("/driver/earnings");
    expect(getBackTarget("driver", "/driver/nope")).toBe("/driver/earnings");
  });

  it("never sends a driver to the customer storefront", () => {
    rememberInAppLocation("/");
    expect(getBackTarget("driver", "/driver/nope")).toBe("/driver");
  });

  it("skips the current page when a 403 renders on a matched route", () => {
    rememberInAppLocation("/vendor/orders");
    rememberInAppLocation("/vendor/order/ORD-OTHER");
    expect(getBackTarget("vendor", "/vendor/order/ORD-OTHER")).toBe(
      "/vendor/orders",
    );
  });
});
