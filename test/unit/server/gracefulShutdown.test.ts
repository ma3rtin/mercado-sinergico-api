import { AddressInfo } from "node:net";
import { Router } from "express";

jest.mock("../../../src/prisma/client", () => ({
  prisma: {
    $queryRaw: jest.fn().mockResolvedValue([{ 1: 1 }]),
    $disconnect: jest.fn().mockResolvedValue(undefined),
  },
}));

import { crearControladorApagado } from "../../../src/server/gracefulShutdown";
import { Server } from "../../../src/server/server";

describe("gracefulShutdown (SIGTERM / SIGINT)", () => {
  let logSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    logSpy = jest.spyOn(console, "log").mockImplementation(() => {});
    warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
    warnSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it("ante SIGTERM drena HTTP y cron en curso antes de desconectar DB y salir con código 0", async () => {
    const orden: string[] = [];

    const marcarApagando = jest.fn(() => orden.push("marcarApagando"));
    const cerrarServidorHttp = jest.fn(async () => {
      await new Promise((r) => setTimeout(r, 15));
      orden.push("httpCerrado");
    });
    const detenerTareas = jest.fn(async () => {
      await new Promise((r) => setTimeout(r, 15));
      orden.push("cronDetenido");
    });
    const desconectarDb = jest.fn(async () => {
      orden.push("dbDesconectada");
    });
    const salir = jest.fn((code: number) => orden.push(`exit:${code}`));

    const controlador = crearControladorApagado({
      marcarApagando,
      cerrarServidorHttp,
      detenerTareas,
      desconectarDb,
      salir,
      timeoutMs: 5_000,
    });

    // Dos señales simultáneas: la segunda debe ignorarse
    await Promise.all([controlador.apagar("SIGTERM"), controlador.apagar("SIGTERM")]);

    expect(orden).toEqual([
      "marcarApagando",
      "httpCerrado",
      "cronDetenido",
      "dbDesconectada",
      "exit:0",
    ]);
    expect(salir).toHaveBeenCalledTimes(1);
    expect(salir).toHaveBeenCalledWith(0);
  });

  it("sale con código 1 si falla el cierre ordenado pero no omite el exit", async () => {
    const salir = jest.fn();
    const controlador = crearControladorApagado({
      marcarApagando: jest.fn(),
      cerrarServidorHttp: jest.fn().mockRejectedValue(new Error("socket error")),
      detenerTareas: jest.fn().mockResolvedValue(undefined),
      desconectarDb: jest.fn().mockResolvedValue(undefined),
      salir,
      timeoutMs: 5_000,
    });

    await controlador.apagar("SIGTERM");

    expect(salir).toHaveBeenCalledWith(1);
  });

  it("sale con código 1 cuando el apagado se dispara por uncaughtException aunque el cierre sea limpio", async () => {
    const salir = jest.fn();
    const controlador = crearControladorApagado({
      marcarApagando: jest.fn(),
      cerrarServidorHttp: jest.fn().mockResolvedValue(undefined),
      detenerTareas: jest.fn().mockResolvedValue(undefined),
      desconectarDb: jest.fn().mockResolvedValue(undefined),
      salir,
      timeoutMs: 5_000,
    });

    await controlador.apagar("uncaughtException", 1);

    expect(salir).toHaveBeenCalledWith(1);
  });

  it("permite terminar una request HTTP real en curso ante SIGTERM antes de desconectar DB", async () => {
    const orden: string[] = [];
    let liberarRequest!: () => void;
    let requestRecibida!: () => void;
    const promesaRecibida = new Promise<void>((r) => {
      requestRecibida = r;
    });

    const router = Router();
    router.get("/api/lenta", async (_req, res) => {
      orden.push("request_iniciada");
      requestRecibida();
      await new Promise<void>((r) => {
        liberarRequest = r;
      });
      orden.push("request_completada");
      res.status(200).json({ ok: true });
    });

    const server = new Server({ port: 0, routes: router });
    const httpServer = server.start();
    if (!httpServer.listening) {
      await new Promise<void>((resolve) => httpServer.once("listening", resolve));
    }
    const { port } = httpServer.address() as AddressInfo;

    const controlador = crearControladorApagado({
      marcarApagando: () => server.marcarApagando(),
      cerrarServidorHttp: () => server.close(),
      detenerTareas: async () => {
        orden.push("cron_detenido");
      },
      desconectarDb: async () => {
        orden.push("db_desconectada");
      },
      salir: (code) => orden.push(`exit:${code}`),
      timeoutMs: 5_000,
    });

    // 1. Disparamos una operación lenta que queda en curso
    const reqEnCurso = fetch(`http://127.0.0.1:${port}/api/lenta`);
    await promesaRecibida;

    // 2. Llega SIGTERM mientras la request todavía está ejecutándose
    const apagadoPromesa = controlador.apagar("SIGTERM");

    // 3. Liberamos la operación en curso y comprobamos que termina 200 OK ANTES de cerrar DB
    liberarRequest();
    const respuesta = await reqEnCurso;
    await apagadoPromesa;

    expect(respuesta.status).toBe(200);
    expect(await respuesta.json()).toEqual({ ok: true });
    expect(orden).toEqual([
      "request_iniciada",
      "request_completada",
      "cron_detenido",
      "db_desconectada",
      "exit:0",
    ]);
  });
});
