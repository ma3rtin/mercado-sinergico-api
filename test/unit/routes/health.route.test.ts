import express from "express";
import request from "supertest";

jest.mock("../../../src/prisma/client", () => ({
  prisma: {
    $queryRaw: jest.fn(),
  },
}));

import { crearHealthRouter } from "../../../src/routes/health.route";

describe("GET /health", () => {
  const originalGitSha = process.env.GIT_SHA;

  beforeEach(() => {
    process.env.GIT_SHA = "abc1234deadbeef";
  });

  afterEach(() => {
    if (originalGitSha === undefined) {
      delete process.env.GIT_SHA;
    } else {
      process.env.GIT_SHA = originalGitSha;
    }
  });

  it("responde 200 con db=ok y el SHA del build cuando la base responde", async () => {
    const verificarDb = jest.fn().mockResolvedValue(undefined);
    const alerta = { alertarCaidaServicio: jest.fn().mockResolvedValue(true) };

    const app = express();
    app.use("/health", crearHealthRouter({ verificarDb, alerta }));

    const res = await request(app).get("/health");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: "ok",
      db: "ok",
      sha: "abc1234deadbeef",
    });
    expect(typeof res.body.uptimeSeconds).toBe("number");
    expect(alerta.alertarCaidaServicio).not.toHaveBeenCalled();
  });

  it("responde 503 con db=error y dispara alerta de caída cuando falla la base", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const verificarDb = jest.fn().mockRejectedValue(new Error("Connection lost"));
    const alerta = { alertarCaidaServicio: jest.fn().mockResolvedValue(true) };

    const app = express();
    app.use("/health", crearHealthRouter({ verificarDb, alerta }));

    const res = await request(app).get("/health");

    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({
      status: "degraded",
      db: "error",
      sha: "abc1234deadbeef",
    });
    expect(alerta.alertarCaidaServicio).toHaveBeenCalledWith(
      expect.objectContaining({ motivo: "health_db_unreachable" })
    );
    errorSpy.mockRestore();
  });

  it("responde 503 shutting_down sin consultar la base durante el apagado ordenado", async () => {
    const verificarDb = jest.fn().mockResolvedValue(undefined);

    const app = express();
    app.use(
      "/health",
      crearHealthRouter({
        verificarDb,
        estaApagando: () => true,
      })
    );

    const res = await request(app).get("/health");

    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({
      status: "shutting_down",
      db: "skipped",
      sha: "abc1234deadbeef",
    });
    expect(verificarDb).not.toHaveBeenCalled();
  });

  it("reutiliza la verificación de la base dentro de la ventana de cache y la renueva al vencer", async () => {
    const nowSpy = jest.spyOn(Date, "now").mockReturnValue(1_000_000);
    const verificarDb = jest.fn().mockResolvedValue(undefined);

    const app = express();
    app.use("/health", crearHealthRouter({ verificarDb, dbCacheMs: 5_000 }));

    await request(app).get("/health");
    await request(app).get("/health");
    nowSpy.mockReturnValue(1_004_999);
    await request(app).get("/health");
    expect(verificarDb).toHaveBeenCalledTimes(1);

    nowSpy.mockReturnValue(1_005_000);
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(verificarDb).toHaveBeenCalledTimes(2);

    nowSpy.mockRestore();
  });
});
